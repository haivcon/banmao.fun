// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {checkNetwork} from "./DeployProbe.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC1271} from "@openzeppelin/contracts/interfaces/IERC1271.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {QuantumAssetVault,QuantumVaultFactory,Asset,AssetKind} from "./QuantumAssetVault.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {QuantumRenderer, quantumTier} from "./QuantumRenderer.sol";
import {RendererControl} from "./RendererControl.sol";

contract BanmaoBoxQuantum is ERC721Enumerable, ReentrancyGuard, RendererControl {
    QuantumVaultFactory public immutable vaultFactory;
    enum Action { Open, Partial, Forge, Transfer, TransferAndRekey, Surplus, Finalize, Retire }
    enum DepositPolicy { SealedOnly, Owner, Open }
    enum Guardian { Personal, Gift, Shared, Legacy }
    struct Terms {
        address recipient;
        uint64 unlock;
        bool keyRelease;
        bool independent;
        address partner;
        uint16 partnerBps;
        Guardian guardian;
        DepositPolicy policy;
    }
    struct State {
        Terms terms;
        bytes32 key;
        uint256 nonce;
        uint256 generation;
        uint256 transfers;
        uint64 createdAt;
        bool depositsClosed;
    }
    struct Request {
        Action action;
        uint256 id;
        address target;
        bytes32 nextKey;
        uint64 deadline;
    }
    mapping(uint256 => State) private states;
    mapping(uint256 => QuantumAssetVault) public vaultOf;
    mapping(uint256 => address) public returnAddress;
    event Deposited(uint256 indexed id,address indexed payer);
    event DepositsClosed(uint256 indexed id);
    event Returned(uint256 indexed id,address indexed sender,address indexed recipient);
    event Committed(uint256 indexed id);
    mapping(bytes32 => bool) public usedKeys;
    mapping(address => uint256) public creationNonce;

    address public constant ML_DSA = 0x786C617965720000000000000000000000000100;
    event Sealed(uint256 indexed id, address indexed creator, address indexed recipient, bytes32 key);
    event Forged(uint256 indexed id, bytes32 key);
    event MetadataUpdate(uint256 tokenId);

    constructor(QuantumRenderer art,address admin)
        ERC721("BanmaoBoxQuantum","BanmaoBoxQuantum") RendererControl(art,admin) { checkNetwork(ML_DSA); vaultFactory = new QuantumVaultFactory(); }

    // Native OKB fees only. No authority over the ERC-20 vault balances.
    uint256 public accruedFees;
    event SealFeePaid(uint256 indexed id,uint256 level,uint256 amount);
    event FeesWithdrawn(address indexed recipient,uint256 amount);
    function quoteFee(uint64 unlock) public view returns(uint256 level,uint256 amount) {
        uint256 index=quantumTier(unlock>block.timestamp?unlock-block.timestamp:0);
        return (index+1,governance.price(index));
    }
    function withdrawFees(address payable to) external nonReentrant {
        require(msg.sender==rendererAdmin() && to!=address(0) && to!=address(this));
        uint256 amount = accruedFees;
        require(amount != 0);
        accruedFees = 0;
        (bool ok,) = to.call{value:amount}("");
        require(ok,"OKB transfer failed");
        emit FeesWithdrawn(to,amount);
    }

    function supportsInterface(bytes4 id) public view override returns(bool) {
        return id == 0x49064906 || super.supportsInterface(id);
    }

    function vault(uint256 id) external view returns (address, State memory, QuantumAssetVault) {
        return (ownerOf(id), states[id], vaultOf[id]);
    }

    function _verify(bytes32 digest, bytes calldata proof) internal view virtual returns(bytes32) {
        require(proof.length == 5261, "Proof length");
        (bool ok, bytes memory result) = ML_DSA.staticcall(abi.encodePacked(proof, digest));
        require(ok && result.length == 32 && abi.decode(result,(uint256)) == 1, "Invalid ML-DSA");
        return keccak256(proof[:1952]);
    }

    function _fresh(uint64 deadline) private view {
        require(block.timestamp <= deadline, "Signature expired");
        require(deadline <= block.timestamp + 30 days, "Deadline too far");
    }

    function sealDigest(address creator, Terms calldata terms, Asset[] calldata assets, uint64 deadline)
        public view returns(bytes32) {
        (,uint256 amount) = quoteFee(terms.unlock);
        return keccak256(abi.encode("BMQ.seal.v3",block.chainid,address(this),creator,
            creationNonce[creator],terms,assets,deadline,amount));
    }

    function seal(Terms calldata terms, Asset[] calldata assets, uint64 deadline, bytes calldata proof)
        external payable nonReentrant returns(uint256 id) {
        (uint256 level,uint256 fee) = quoteFee(terms.unlock);
        require(msg.value >= fee,"Incorrect OKB fee");
        _fresh(deadline);
        require(!terms.keyRelease || !terms.independent);
        require(assets.length > 0 && assets.length <= 20 && terms.recipient != address(this));
        require(terms.partnerBps < 10000 && (terms.partner == address(0)) == (terms.partnerBps == 0)
            && terms.partner != address(governance) && terms.partner != address(renderer) && terms.partner != address(this));
        bytes32 key = _verify(sealDigest(msg.sender, terms, assets, deadline), proof);
        require(!usedKeys[key], "Use a fresh key");
        usedKeys[key] = true;
        creationNonce[msg.sender]++;
        id = ++minted;
        accruedFees += fee;
        emit SealFeePaid(id,level,fee);
        states[id] = State(terms,key,0,1,0,uint64(block.timestamp),terms.policy==DepositPolicy.SealedOnly);
        QuantumAssetVault store=vaultFactory.create(id,terms.partner,terms.partnerBps);
        vaultOf[id]=store;
        store.deposit{value:msg.value-fee}(msg.sender,assets);
        if(terms.recipient != msg.sender) returnAddress[id] = msg.sender;
        _safeMint(terms.recipient,id);
        emit Sealed(id,msg.sender,terms.recipient,key);
        refreshMetadata(id);
    }

    /// @notice Signal an ERC-4906 refresh for an existing NFT.
    function refreshMetadata(uint256 tokenId) public {
        _requireOwned(tokenId);
        emit MetadataUpdate(tokenId);
    }

    /// @notice Inclusive minted range. Indexers skip any burned IDs within it.
    function refreshMetadataBatch(uint256 fromId, uint256 toId) external {
        require(msg.sender == rendererAdmin());
        require(fromId != 0 && fromId <= toId && toId <= minted);
        emit BatchMetadataUpdate(fromId, toId);
    }

    function deposit(uint256 id,address expectedOwner,Asset[] calldata assets) external payable nonReentrant {
        State storage s=states[id];
        require(ownerOf(id)==expectedOwner && !s.depositsClosed);
        require(msg.sender==expectedOwner || (s.terms.policy==DepositPolicy.Open && returnAddress[id]==address(0)));
        vaultOf[id].deposit{value:msg.value}(msg.sender,assets);
        if(msg.sender==expectedOwner && returnAddress[id]!=address(0)){
            delete returnAddress[id];
            emit Committed(id);
        }
        s.nonce++;
        emit Deposited(id,msg.sender);
        emit MetadataUpdate(id);
    }

    function closeDeposits(uint256 id) external nonReentrant {
        State storage s=states[id];
        require(ownerOf(id)==msg.sender && !s.depositsClosed);
        s.depositsClosed=true;
        s.nonce++;
        emit DepositsClosed(id);
        emit MetadataUpdate(id);
    }

    function requestDigest(Request calldata r) public view returns(bytes32) {
        if(r.action==Action.Finalize){
            State storage s=states[r.id];
            return keccak256(abi.encode("BMQ.finalize.v1",block.chainid,address(this),r,
                ownerOf(r.id),s.generation,s.key,s.transfers));
        }
        return keccak256(abi.encode("BMQ.request.v4",block.chainid,address(this),r,
            ownerOf(r.id),states[r.id],vaultOf[r.id].history()));
    }

    function acceptanceDigest(Request calldata r) public view returns(bytes32) {
        return keccak256(abi.encode("BMQ.accept.v2",requestDigest(r)));
    }

    function _consent(address recipient,bytes32 digest,bytes calldata signature) private view returns(bool) {
        if(recipient.code.length == 0) return ECDSA.recover(digest,signature) == recipient;
        return IERC1271(recipient).isValidSignature(digest,signature) == IERC1271.isValidSignature.selector;
    }

    function handoverMessage(Request calldata r) public view returns(string memory) {
        return string.concat("BanmaoBoxQuantum: accept NFT #",Strings.toString(r.id),
            " and new key. Request: ",Strings.toHexString(uint256(requestDigest(r)),32));
    }

    function keepPermanently(uint256 id,uint256 expectedNonce) external nonReentrant {
        require(ownerOf(id) == msg.sender && returnAddress[id] != address(0) && states[id].nonce == expectedNonce);
        delete returnAddress[id];
        states[id].nonce++;
        emit Committed(id);
        emit MetadataUpdate(id);
    }

    function returnToSender(uint256 id,address expectedSender,uint256 expectedNonce) external nonReentrant {
        require(ownerOf(id) == msg.sender && expectedSender != address(0) &&
            returnAddress[id] == expectedSender && states[id].nonce == expectedNonce);
        // Only the initiating sender can receive this return. A receiver hook cannot veto it.
        _transfer(msg.sender,expectedSender,id);
        delete returnAddress[id];
        emit Returned(id,msg.sender,expectedSender);
    }

    function execute(Request calldata r, bytes calldata proof, bytes calldata acceptance) external nonReentrant {
        _fresh(r.deadline);
        address owner = ownerOf(r.id);
        State storage s = states[r.id];
        bool payout = r.action == Action.Open || r.action == Action.Partial;
        require(owner == msg.sender || ((payout || r.action==Action.Finalize) && s.terms.keyRelease), "Owner required");
        require(_verify(requestDigest(r),proof) == s.key, "Wrong key");
        address destination=owner;
        if(r.target!=address(0) && (payout || r.action==Action.Surplus || r.action==Action.Retire)){
            destination=r.target;
            require(msg.sender==owner && destination!=address(this)
                && destination!=address(vaultFactory) && destination!=vaultFactory.implementation()
                && !vaultFactory.isVault(destination) && destination!=address(governance));
        }
        if(r.action==Action.Finalize || r.action==Action.Retire){
            require(r.nextKey==0 && acceptance.length==0 && block.timestamp>=s.terms.unlock);
            if(r.action==Action.Finalize){
                require(r.target==address(0) && s.terms.keyRelease && !s.depositsClosed && returnAddress[r.id]==address(0));
                s.depositsClosed=true;
                s.nonce++;
                emit DepositsClosed(r.id);
                emit MetadataUpdate(r.id);
            } else {
                QuantumAssetVault store=vaultOf[r.id];
                require(s.depositsClosed && store.opened(),"Close deposits and withdraw first");
                if(store.size()!=0) store.release(destination,new bytes32[](0));
                Asset memory extra=Asset(AssetKind.Native,address(0),0,0);
                extra.amount=store.surplus(extra);
                if(extra.amount!=0) store.releaseSurplus(destination,extra);
                delete returnAddress[r.id];
                _burn(r.id);
                delete states[r.id];
            }
            return;
        }
        bool handover = r.action == Action.TransferAndRekey;
        if (r.action == Action.Forge || handover) {
            require(!usedKeys[r.nextKey] && r.nextKey != bytes32(0));
            if(handover) {
                require(r.target != address(0) && acceptance.length > 5261);
                require(_consent(r.target,
                    MessageHashUtils.toEthSignedMessageHash(bytes(handoverMessage(r))),acceptance[5261:]),
                    "Recipient consent required");
            } else require(r.target == address(0) && acceptance.length == 5261);
            require(_verify(acceptanceDigest(r),acceptance[:5261]) == r.nextKey);
            usedKeys[r.nextKey] = true;
            s.key = r.nextKey;
            s.generation++;
            emit Forged(r.id,r.nextKey);
            if(handover) {
                _safeTransfer(owner,r.target,r.id,"");
                delete returnAddress[r.id];
                return;
            }
        } else if(r.action==Action.Surplus) {
            require(block.timestamp>=s.terms.unlock && keccak256(acceptance)==r.nextKey);
            vaultOf[r.id].releaseSurplus(destination,abi.decode(acceptance,(Asset)));
        } else {
            if(r.action!=Action.Partial) require(r.nextKey == bytes32(0) && acceptance.length == 0);
            if (r.action == Action.Transfer) {
                _safeTransfer(owner,r.target,r.id,"");
                return;
            }
            delete returnAddress[r.id];
            require(block.timestamp >= s.terms.unlock,"Time seal");
            bytes32[] memory selected;
            if(r.action==Action.Partial) {
                // The signed nextKey field commits to the ordered position keys on partial exit.
                require(keccak256(acceptance)==r.nextKey);
                selected=abi.decode(acceptance,(bytes32[]));
                require(selected.length>0 && selected.length<=20);
            } else selected=new bytes32[](0);
            vaultOf[r.id].release(destination,selected);
        }
        delete returnAddress[r.id];
        s.nonce++;
        emit MetadataUpdate(r.id);
    }

    // ERC-721 public transfers use auth != 0. Internal mint, burn and verified moves use zero.
    function _update(address to,uint256 id,address auth) internal override returns(address from) {
        require(to != address(this) && to!=address(vaultFactory) && to!=vaultFactory.implementation() && !vaultFactory.isVault(to));
        from = _ownerOf(id);
        if(auth != address(0)) {
            require(!_reentrancyGuardEntered() && states[id].terms.independent && auth == from,"Owner transfer only");
        }
        if(from != address(0) && to != address(0)) {
            require(from != to,"Self transfer disabled");
            returnAddress[id] = from;
            states[id].nonce++;
            states[id].transfers++;
            emit MetadataUpdate(id);
        }
        return super._update(to,id,auth);
    }

    function approve(address,uint256) public pure override(ERC721, IERC721) { revert("No operators"); }
    function setApprovalForAll(address,bool) public pure override(ERC721, IERC721) { revert("No operators"); }

    function tokenURI(uint256 id) public view override returns(string memory) {
        _requireOwned(id);
        State storage s = states[id];
        return _render(abi.encodeCall(QuantumRenderer.uri,(id,s.generation,s.transfers,
            s.terms.unlock,s.terms.keyRelease,s.terms.independent,vaultOf[id].counts() | (vaultOf[id].opened()?1<<255:0),
            uint8(s.terms.guardian),s.createdAt)));
    }
}

