// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC1155} from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";

/// @notice Atomic push distribution. Only the caller can spend their own approvals.
contract BanmaoMultiSender is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    uint256 public constant MAX_BATCH_SIZE = 200;
    uint256 public constant MAX_UNIT_FEE = 0.0001 ether;
    address public constant ML_DSA = 0x786C617965720000000000000000000000000100;
    bytes32 public constant DOMAIN = keccak256("BanmaoMultiSender.batch");

    uint256 public constant PAYOUT_GAS = 50_000;
    uint256 public constant MAX_VALIDITY = 7 days;
    bytes32 private constant KEY_DOMAIN = keccak256("BanmaoMultiSender.key");
    mapping(address => bytes32) public quantumKeyHash;
    event QuantumVerified(address indexed sender, bytes32 indexed publicKeyHash, bytes32 indexed digest, uint256 nonce);
    event QuantumKeyChanged(address indexed sender, bytes32 indexed previous, bytes32 indexed current);
    event NFTRecovered(address indexed asset, address indexed recipient, uint256 indexed id, uint256 amount);

    enum Kind { ERC20, Native, ERC721, ERC1155 }
    struct Batch {
        Kind kind;
        address asset;
        address[] recipients;
        uint256[] amounts; // singleton for equal amounts, empty for ERC721
        uint256[] ids; // one per NFT, shared ID also allowed for ERC1155
        uint256 gasPerRecipient; // native OKB paid alongside tokens
    }

    address payable public treasury;
    bool public feesEnabled;
    uint128 public standardFee;
    uint128 public quantumFee;
    mapping(address => bool) public feeExempt;
    mapping(address => uint256) public nonces;
    uint256 public collected;
    uint256 public withdrawn;

    error InvalidParameters();
    error WrongFee();
    error NativeTransferFailed(address recipient);
    error InvalidProof();
    event FeesSet(bool enabled, uint128 standard, uint128 quantum);
    event ExemptionSet(address indexed sender, bool exempt);
    event TreasurySet(address indexed treasury);
    event FeesWithdrawn(address indexed treasury, uint256 amount);
    event Recovered(address indexed asset, address indexed recipient, uint256 amount);
    /// @dev total means nominal units requested, or item count for ERC721.
    event Sent(address indexed sender, address indexed asset, Kind indexed kind,
        uint256 count, uint256 total, uint256 gasPerRecipient, uint256 fee, bytes32 proofDigest);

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
    function renounceOwnership() public pure override { revert InvalidParameters(); }

    function withdrawFees(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0 || amount > collected - withdrawn) revert InvalidParameters();
        address recipient = treasury;
        withdrawn += amount;
        _payTreasury(recipient, amount);
        emit FeesWithdrawn(recipient, amount);
    }

    function rescueERC20(IERC20 token, uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert InvalidParameters();
        address recipient = treasury;
        token.safeTransfer(recipient, amount);
        emit Recovered(address(token), recipient, amount);
    }

    function rescueERC721(IERC721 token, uint256 id) external onlyOwner nonReentrant {
        address recipient = treasury;
        token.safeTransferFrom(address(this), recipient, id);
        emit NFTRecovered(address(token), recipient, id, 1);
    }

    function rescueERC1155(IERC1155 token, uint256 id, uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert InvalidParameters();
        address recipient = treasury;
        token.safeTransferFrom(address(this), recipient, id, amount, "");
        emit NFTRecovered(address(token), recipient, id, amount);
    }

    function excessOKB() public view returns (uint256) {
        return address(this).balance - (collected - withdrawn);
    }

    function rescueExcessOKB() external onlyOwner nonReentrant {
        uint256 amount = excessOKB();
        if (amount == 0) revert InvalidParameters();
        address recipient = treasury;
        _payTreasury(recipient, amount);
        emit Recovered(address(0), recipient, amount);
    }

    function quote(address sender, bool quantum, uint256 count) public view returns (uint256) {
        return !feesEnabled || feeExempt[sender] ? 0 : count * (quantum ? quantumFee : standardFee);
    }

    function _pay(address recipient, uint256 amount) private {
        bool ok;
        // No output buffer and no return data copy, including on revert.
        assembly ("memory-safe") {
            ok := call(PAYOUT_GAS, recipient, amount, 0, 0, 0, 0)
        }
        if (!ok) revert NativeTransferFailed(recipient);
    }

    function _payTreasury(address recipient, uint256 amount) private {
        bool ok;
        assembly ("memory-safe") {
            ok := call(gas(), recipient, amount, 0, 0, 0, 0)
        }
        if (!ok) revert NativeTransferFailed(recipient);
    }

    function _validate(bytes calldata proof, uint64 deadline, bytes32 digest) private view returns (bytes32) {
        if (proof.length != 1952 + 3309 || deadline < block.timestamp || deadline > block.timestamp + MAX_VALIDITY)
            revert InvalidProof();
        (bool ok, bytes memory out) = ML_DSA.staticcall(abi.encodePacked(proof, digest));
        if (!ok || out.length != 32 || abi.decode(out, (uint256)) != 1) revert InvalidProof();
        return keccak256(proof[:1952]);
    }

    /// @notice Optional pin for Quantum batches only. Standard remains available.
    function registerQuantumKey(uint64 deadline, bytes calldata proof) external nonReentrant whenNotPaused {
        if (quantumKeyHash[msg.sender] != bytes32(0) || proof.length != 5261) revert InvalidProof();
        _changeKey(bytes32(0), keccak256(proof[:1952]), deadline, proof);
    }

    /// @notice Authorize with the currently pinned key. Set next to zero to unpin.
    function rotateQuantumKey(bytes32 next, uint64 deadline, bytes calldata proof) external nonReentrant whenNotPaused {
        bytes32 previous = quantumKeyHash[msg.sender];
        if (previous == bytes32(0) || previous == next) revert InvalidProof();
        _changeKey(previous, next, deadline, proof);
    }

    function _changeKey(bytes32 previous, bytes32 next, uint64 deadline, bytes calldata proof) private {
        bytes32 digest = keccak256(abi.encode(KEY_DOMAIN, block.chainid, address(this), msg.sender,
            nonces[msg.sender]++, deadline, previous, next));
        if (_validate(proof, deadline, digest) != (previous == bytes32(0) ? next : previous)) revert InvalidProof();
        quantumKeyHash[msg.sender] = next;
        emit QuantumKeyChanged(msg.sender, previous, next);
    }

    function _verify(Batch calldata b, uint256 fee, uint64 deadline, bytes calldata proof)
        private returns (bytes32 digest)
    {
        uint256 nonce = nonces[msg.sender]++;
        digest = keccak256(abi.encode(DOMAIN, block.chainid, address(this), msg.sender,
            nonce, deadline, fee, keccak256(abi.encode(b))));
        bytes32 key = _validate(proof, deadline, digest);
        bytes32 pinned = quantumKeyHash[msg.sender];
        if (pinned != bytes32(0) && pinned != key) revert InvalidProof();
        emit QuantumVerified(msg.sender, key, digest, nonce);
    }

    /// @notice Provide empty proof and deadline zero for Standard, or pk || signature for ML-DSA-65.
    /// msg.value must cover exactly the quoted fee plus the OKB delivered to recipients.
    function sendBatch(Batch calldata b, uint256 fee, uint64 deadline, bytes calldata proof)
        external payable nonReentrant whenNotPaused
    {
        uint256 n = b.recipients.length;
        Kind kind = b.kind;
        address asset = b.asset;
        uint256 topUp = b.gasPerRecipient;
        if (n == 0 || n > MAX_BATCH_SIZE) revert InvalidParameters();
        if (kind == Kind.Native) {
            if (asset != address(0) || topUp != 0) revert InvalidParameters();
        } else if (asset.code.length == 0 || asset == address(this)) revert InvalidParameters();

        bool equal = b.amounts.length == 1;
        if (kind == Kind.ERC721) {
            if (b.amounts.length != 0 || b.ids.length != n ||
                !IERC721(asset).supportsInterface(type(IERC721).interfaceId)) revert InvalidParameters();
        } else {
            if (!equal && b.amounts.length != n) revert InvalidParameters();
            if (kind == Kind.ERC1155) {
                if ((b.ids.length != 1 && b.ids.length != n) ||
                    !IERC1155(asset).supportsInterface(type(IERC1155).interfaceId)) revert InvalidParameters();
            } else if (b.ids.length != 0) revert InvalidParameters();
        }

        bool quantum = proof.length != 0;
        if (fee != quote(msg.sender, quantum, n)) revert WrongFee();
        uint256 nativeValue = n * topUp;
        if (kind == Kind.Native) {
            if (equal) nativeValue = b.amounts[0] * n;
            else for (uint256 i; i < n; ++i) nativeValue += b.amounts[i];
        }
        if (msg.value != fee + nativeValue) revert WrongFee();
        bytes32 digest;
        if (quantum) digest = _verify(b, fee, deadline, proof);
        else if (deadline != 0) revert InvalidProof();

        // Common path: load the amount once and avoid per-recipient dispatch and addition.
        if (kind == Kind.ERC20 && equal && topUp == 0) {
            uint256 each = b.amounts[0];
            if (each == 0) revert InvalidParameters();
            address[] calldata recipients = b.recipients;
            for (uint256 i; i < n; ++i) {
                address recipient = recipients[i];
                if (recipient == address(0) || recipient == msg.sender || recipient == address(this))
                    revert InvalidParameters();
                IERC20(asset).safeTransferFrom(msg.sender, recipient, each);
            }
            if (fee != 0) collected += fee;
            emit Sent(msg.sender, asset, kind, n, each * n, 0, fee, digest);
            return;
        }
        uint256 total;
        for (uint256 i; i < n; ++i) {
            address to = b.recipients[i];
            uint256 amount = kind == Kind.ERC721 ? 1 : b.amounts[equal ? 0 : i];
            if (to == address(0) || to == msg.sender || to == address(this) || amount == 0)
                revert InvalidParameters();
            total += amount;
            if (kind == Kind.ERC20) IERC20(asset).safeTransferFrom(msg.sender, to, amount);
            else if (kind == Kind.Native) _pay(to, amount);
            else if (kind == Kind.ERC721) IERC721(asset).safeTransferFrom(msg.sender, to, b.ids[i]);
            else IERC1155(asset).safeTransferFrom(msg.sender, to, b.ids[b.ids.length == 1 ? 0 : i], amount, "");
            if (topUp != 0) _pay(to, topUp);
        }
        if (fee != 0) collected += fee;
        emit Sent(msg.sender, asset, kind, n, total, topUp, fee, digest);
    }
}
