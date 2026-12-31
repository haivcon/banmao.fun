// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @notice Non-custodial ERC-20 distribution on X Layer. Holds native fees and pending refunds.
/// A campaign pins either the ordered batch commitment or an ML-DSA-65 public key.
/// The token owner sends every transaction. A campaign key cannot move funds by itself.
contract BanmaoDistributor is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    uint256 public constant MAX_BATCH_SIZE = 200;
    uint256 public constant MAX_UNIT_FEE = 0.0001 ether; // OKB uses 18 decimals
    address public constant ML_DSA = 0x786C617965720000000000000000000000000100;
    bytes32 public constant DOMAIN = keccak256("BanmaoDistributor.v2");

    struct Campaign {
        address token;
        uint64 deadline;
        uint32 remaining;
        uint32 batchIndex;
        uint128 unitFee;
        bool quantum;
        bool flexible;
        uint32 skipped;
        uint256 budget;
        bytes32 commitment;
    }

    mapping(address => mapping(bytes32 => Campaign)) public campaigns;
    mapping(address => bool) public feeExempt;
    mapping(address => uint256) public refunds;
    mapping(address => mapping(bytes32 => mapping(uint32 => uint256))) public skippedMask;
    uint256 public pendingRefunds;
    bool public maintenance;
    address payable public treasury;
    bool public feesEnabled;
    uint128 public standardFee;
    uint128 public quantumFee;
    uint256 public collected;
    uint256 public withdrawn;
    uint256 public batches;
    uint256 public deliveries;
    uint256 public completed;
    uint256 public quantumCompleted;

    event FeesSet(bool enabled, uint128 standard, uint128 quantum);
    event ExemptionSet(address indexed sender, bool exempt);
    event TreasurySet(address indexed treasury);
    event FeesWithdrawn(address indexed treasury, uint256 amount);
    event Opened(address indexed sender, bytes32 indexed id, address indexed token, uint64 deadline,
        uint32 count, uint256 budget, uint128 unitFee, bool quantum, bool flexible, bytes32 commitment);
    event MaintenanceSet(bool enabled);
    event Skipped(address indexed sender, bytes32 indexed id, address indexed recipient,
        uint32 batchIndex, uint256 position, uint256 amount, uint256 refund);
    event Refunded(address indexed sender, uint256 amount);
    event Recovered(address indexed asset, address indexed recipient, uint256 amount);
    error InsufficientBatchGas();
    /// @dev amount is the sum requested from transferFrom, not a guarantee of net receipts.
    /// fee is native OKB in base units. The distributor never takes a share of the ERC-20.
    event Distributed(address indexed sender, bytes32 indexed id, address indexed token, uint32 batchIndex,
        bytes32 batchHash, uint256 count, uint256 amount, uint256 fee, bool quantum, bool complete);

    error InvalidParameters();
    error WrongFee();
    error InactiveCampaign();
    error InvalidApproval();
    error WrongBatch();
    error WithdrawalFailed();

    constructor(address initialOwner, address payable initialTreasury) Ownable(initialOwner) {
        _setTreasury(initialTreasury);
    }

    function setFees(bool enabled, uint128 standard, uint128 quantum) external onlyOwner {
        if (standard > MAX_UNIT_FEE || quantum > MAX_UNIT_FEE) revert WrongFee();
        feesEnabled = enabled;
        standardFee = standard;
        quantumFee = quantum;
        emit FeesSet(enabled, standard, quantum);
    }

    function setExempt(address sender, bool exempt) external onlyOwner {
        if (sender == address(0)) revert InvalidParameters();
        feeExempt[sender] = exempt;
        emit ExemptionSet(sender, exempt);
    }

    function setTreasury(address payable recipient) external onlyOwner { _setTreasury(recipient); }

    function _setTreasury(address payable recipient) private {
        if (recipient == address(0) || recipient == address(this)) revert InvalidParameters();
        treasury = recipient;
        emit TreasurySet(recipient);
    }

    function setPaused(bool stop) external onlyOwner { if (stop) _pause(); else _unpause(); }

    function setMaintenance(bool enabled) external onlyOwner {
        maintenance = enabled;
        emit MaintenanceSet(enabled);
    }

    function claimRefund() external nonReentrant {
        uint256 amount = refunds[msg.sender];
        if (amount == 0) revert InvalidParameters();
        delete refunds[msg.sender];
        pendingRefunds -= amount;
        (bool ok,) = payable(msg.sender).call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
        emit Refunded(msg.sender, amount);
    }

    function rescueERC20(IERC20 token, uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert InvalidParameters();
        address recipient = treasury;
        token.safeTransfer(recipient, amount);
        emit Recovered(address(token), recipient, amount);
    }

    function excessOKB() public view returns (uint256) {
        return address(this).balance - (collected - withdrawn) - pendingRefunds;
    }

    function rescueExcessOKB() external onlyOwner nonReentrant {
        uint256 amount = excessOKB();
        if (amount == 0) revert InvalidParameters();
        address payable recipient = treasury;
        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
        emit Recovered(address(0), recipient, amount);
    }

    // Avoid accidentally making revenue and the pause switch permanently inaccessible.
    function renounceOwnership() public pure override { revert InvalidParameters(); }

    function withdrawFees(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0 || amount > collected - withdrawn) revert InvalidParameters();
        address payable recipient = treasury;
        withdrawn += amount;
        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert WithdrawalFailed();
        emit FeesWithdrawn(recipient, amount);
    }

    function quote(address sender, bool quantum, uint256 count) public view returns (uint256) {
        return !feesEnabled || feeExempt[sender] ? 0 : count * (quantum ? quantumFee : standardFee);
    }

    /// @dev The quote is locked for at most 24 hours. IDs are never recycled, even after expiry.
    function open(bytes32 id, address token, uint64 deadline, uint32 count, uint256 budget,
        uint128 unitFee, bool quantum, bool flexible, bytes32 commitment) external whenNotPaused nonReentrant {
        Campaign storage c = campaigns[msg.sender][id];
        if (maintenance || id == 0 || c.token != address(0) || token.code.length == 0 || count == 0 || budget < count
            || deadline <= block.timestamp || deadline > block.timestamp + 24 hours || commitment == 0)
            revert InvalidParameters();
        if (unitFee != quote(msg.sender, quantum, 1)) revert WrongFee();
        campaigns[msg.sender][id] = Campaign({
            token: token, deadline: deadline, remaining: count, batchIndex: 0, unitFee: unitFee,
            quantum: quantum, flexible: flexible, skipped: 0, budget: budget, commitment: commitment
        });
        emit Opened(msg.sender, id, token, deadline, count, budget, unitFee, quantum, flexible, commitment);
    }

    function _authorize(Campaign storage c, bytes32 id, bytes32 root, bytes calldata pk,
        bytes calldata signature) private view {
        if (pk.length != 1952 || signature.length != 3309 || keccak256(pk) != c.commitment)
            revert InvalidApproval();
        bytes32 digest = keccak256(abi.encode(DOMAIN, block.chainid, address(this), msg.sender,
            id, c.token, c.deadline, c.remaining, c.budget, c.unitFee, c.flexible, root));
        (bool ok, bytes memory result) = ML_DSA.staticcall(abi.encodePacked(pk, signature, digest));
        if (!ok || result.length != 32 || abi.decode(result, (uint256)) != 1) revert InvalidApproval();
    }

    /// @dev Isolate each optional transfer so false returns also undo token state changes.
    function attempt(IERC20 token, address sender, address to, uint256 amount) external {
        if (msg.sender != address(this)) revert InvalidParameters();
        token.safeTransferFrom(sender, to, amount);
    }

    /// @notice Execute in order. Only the first PQ batch needs a signature over the entire list.
    /// next is the commitment to all remaining batches, zero at the end.
    function distribute(bytes32 id, uint32 index, address[] calldata recipients, uint256[] calldata amounts,
        bytes32 next, bytes calldata pk, bytes calldata signature) external payable whenNotPaused nonReentrant returns (uint256 mask) {
        Campaign storage c = campaigns[msg.sender][id];
        if (c.remaining == 0 || block.timestamp > c.deadline) revert InactiveCampaign();
        uint256 n = recipients.length;
        if (index != c.batchIndex || n == 0 || n > MAX_BATCH_SIZE || n > c.remaining ||
            amounts.length != n || (next == 0) != (n == c.remaining)) revert WrongBatch();
        if (msg.value != n * c.unitFee) revert WrongFee();
        bytes32 root = keccak256(abi.encode(recipients, amounts, next));
        if (c.quantum && index == 0) _authorize(c, id, root, pk, signature);
        else if (root != c.commitment || pk.length != 0 || signature.length != 0) revert WrongBatch();

        uint256 total;
        for (uint256 i; i < n; ++i) {
            address to = recipients[i];
            if (to == address(0) || to == msg.sender || to == address(this) || amounts[i] == 0)
                revert InvalidParameters();
            total += amounts[i];
        }
        if (total > c.budget || c.budget - total < c.remaining - n ||
            (total == c.budget) != (next == 0)) revert WrongBatch();
        c.remaining -= uint32(n);
        c.batchIndex++;
        c.budget -= total;
        c.commitment = next;
        uint256 failed;
        IERC20 token = IERC20(c.token);
        for (uint256 i; i < n; ++i) {
            if (!c.flexible) {
                token.safeTransferFrom(msg.sender, recipients[i], amounts[i]);
                continue;
            }
            // Guarantee the full per-attempt gas limit even under EIP-150 during estimation.
            if (gasleft() < 170_000) revert InsufficientBatchGas();
            try this.attempt{gas: 150_000}(token, msg.sender, recipients[i], amounts[i]) {}
            catch {
                mask |= uint256(1) << i;
                ++failed;
                total -= amounts[i];
                emit Skipped(msg.sender, id, recipients[i], index, i, amounts[i], c.unitFee);
            }
        }
        uint256 refund = failed * c.unitFee;
        if (failed != 0) {
            c.skipped += uint32(failed);
            skippedMask[msg.sender][id][index] = mask;
            if (refund != 0) {
                refunds[msg.sender] += refund;
                pendingRefunds += refund;
            }
        }
        batches++;
        deliveries += n - failed;
        collected += msg.value - refund;
        if (next == 0) {
            completed++;
            if (c.quantum) quantumCompleted++;
        }
        emit Distributed(msg.sender, id, c.token, index, root, n - failed, total,
            msg.value - refund, c.quantum, next == 0);
    }
}
