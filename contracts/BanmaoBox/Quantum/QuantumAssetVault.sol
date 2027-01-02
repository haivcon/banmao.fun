// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IChestOwner {function ownerOf(uint256 id) external view returns(address);}
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC1155} from "@openzeppelin/contracts/token/ERC1155/IERC1155.sol";
import {SafeERC20, IERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

enum AssetKind { Native, Token, NFT, Item }
struct Asset { AssetKind kind; address token; uint256 tokenId; uint256 amount; }

/// The collection is the only entry point for funding. No arbitrary call or allowance setter.
contract QuantumVaultFactory {
    using SafeERC20 for IERC20;
    address public immutable collection = msg.sender;
    address public immutable implementation;
    mapping(address => bool) public isVault;
    event Created(uint256 indexed chest,address indexed vault);

    constructor() { implementation = address(new QuantumAssetVault(msg.sender)); }

    function create(uint256 chest,address partner,uint16 bps) external returns(QuantumAssetVault v) {
        require(msg.sender == collection);
        v = QuantumAssetVault(Clones.clone(implementation));
        isVault[address(v)] = true;
        require(partner!=address(this) && partner!=implementation && partner != address(v) && !isVault[partner]);
        v.init(chest,partner,bps);
        emit Created(chest,address(v));
    }

    // Only registered clones can request a pull, only while executing a collection deposit.
    function pull(address payer,Asset calldata a) external {
        require(isVault[msg.sender] && a.token != collection && !isVault[a.token]);
        if(a.kind == AssetKind.Token) {
            // ERC-721 shares transferFrom and balanceOf selectors with ERC-20.
            (bool ok,bytes memory data) = a.token.staticcall{gas:30000}(
                abi.encodeWithSignature("supportsInterface(bytes4)",type(IERC721).interfaceId));
            require(!ok || data.length < 32 || !abi.decode(data,(bool)));
            IERC20(a.token).safeTransferFrom(payer,msg.sender,a.amount);
        } else if(a.kind == AssetKind.NFT) {
            IERC721(a.token).safeTransferFrom(payer,msg.sender,a.tokenId);
        } else {
            IERC1155(a.token).safeTransferFrom(payer,msg.sender,a.tokenId,a.amount,"");
        }
    }
}

contract QuantumAssetVault {
    using SafeERC20 for IERC20;
    address private immutable controller;
    QuantumVaultFactory private immutable router;
    bool private funded;
    uint256 private chestId;
    address public partner;
    uint16 private shareBps;
    bool private busy;
    bytes32 private receiving;
    bytes32[] private keys;
    mapping(bytes32 => uint256) private positions;
    mapping(bytes32 => Asset) private inventory;
    mapping(bytes32 => Asset) public claims;
    // Three 64-bit lanes: fungible positions (including OKB), ERC-721s, ERC-1155 IDs.
    uint256 public counts;
    bool public opened;
    mapping(bytes32 => uint256) public remainder;
    bytes32 public history;
    event Added(bytes32 indexed key,address indexed payer,Asset asset);
    event Released(bytes32 indexed key,address indexed recipient,uint256 paid,uint256 reserved);
    event Claimed(bytes32 indexed key,address indexed recipient,uint256 amount);

    constructor(address box) { controller = box; router = QuantumVaultFactory(msg.sender); }
    modifier guarded() { require(!busy); busy=true; _; busy=false; }
    modifier onlyBox() { require(msg.sender == controller); _; }
    function init(uint256 id,address who,uint16 bps) external {
        require(msg.sender == address(router));
        chestId=id;
        partner=who;
        shareBps=bps;
    }
    function size() external view returns(uint256) { return keys.length; }
    function page(uint256 start) external view returns(Asset[] memory result) {
        require(start <= keys.length);
        uint256 n=keys.length-start;
        result=new Asset[](n>20?20:n);
        for(uint256 i; i<result.length; ++i) result[i]=inventory[keys[start+i]];
    }
    function _key(Asset memory a) private pure returns(bytes32) {
        return keccak256(abi.encode(a.kind,a.token,a.tokenId));
    }
    function _lane(AssetKind k) private pure returns(uint256) {
        return k==AssetKind.NFT ? 1<<64 : k==AssetKind.Item ? 1<<128 : 1;
    }
    function _balance(Asset memory a,address who) private view returns(uint256) {
        if(a.kind==AssetKind.Native) return who.balance;
        if(a.kind==AssetKind.Token) return IERC20(a.token).balanceOf(who);
        if(a.kind==AssetKind.NFT) return IERC721(a.token).ownerOf(a.tokenId)==who ? 1 : 0;
        return IERC1155(a.token).balanceOf(who,a.tokenId);
    }
    function deposit(address payer,Asset[] calldata batch) external payable onlyBox guarded {
        require(batch.length!=0 && batch.length<=20);
        uint256 native;
        for(uint256 i; i<batch.length; ++i){
            Asset calldata a=batch[i];
            require(a.amount!=0);
            bytes32 key=_key(a);
            if(a.kind==AssetKind.Native){
                require(a.token==address(0) && a.tokenId==0);
                native+=a.amount;
            } else {
                require(a.token.code.length!=0 && (a.kind!=AssetKind.Token || a.tokenId==0));
                if(a.kind==AssetKind.NFT) require(a.amount==1 && IERC721(a.token).ownerOf(a.tokenId)==payer);
                uint256 beforeBal=_balance(a,address(this));
                if(a.kind!=AssetKind.Token) receiving=keccak256(abi.encode(key,payer,a.amount));
                router.pull(payer,a);
                require(receiving==0 && _balance(a,address(this))==beforeBal+a.amount,"Inexact deposit");
            }
            if(positions[key]==0){
                require(!funded || IChestOwner(controller).ownerOf(chestId)==payer,"Existing positions only");
                keys.push(key);
                positions[key]=keys.length;
                inventory[key]=a;
                counts+=_lane(a.kind);
            } else inventory[key].amount+=a.amount;
            emit Added(key,payer,a);
        }
        funded=true;
        require(native==msg.value,"OKB principal");
        history=keccak256(abi.encode(history,payer,batch));
    }
    function _receive(AssetKind k,address operator,address payer,uint256 id,uint256 amount) private {
        bytes32 key=keccak256(abi.encode(k,msg.sender,id));
        require(operator==address(router) && receiving==keccak256(abi.encode(key,payer,amount)));
        receiving=0;
    }
    function onERC721Received(address op,address from,uint256 id,bytes calldata) external returns(bytes4) {
        _receive(AssetKind.NFT,op,from,id,1);
        return this.onERC721Received.selector;
    }
    function onERC1155Received(address op,address from,uint256 id,uint256 n,bytes calldata) external returns(bytes4) {
        _receive(AssetKind.Item,op,from,id,n);
        return this.onERC1155Received.selector;
    }
    function supportsInterface(bytes4 i) external pure returns(bool) {
        return i==0x01ffc9a7 || i==0x4e2312e0 || i==0x150b7a02;
    }
    function onERC1155BatchReceived(address,address,uint256[] calldata,uint256[] calldata,bytes calldata)
        external pure returns(bytes4) { revert(); }

    function _send(Asset memory a,address to,uint256 n,uint256 reserved) private {
        uint256 held=_balance(a,address(this));
        require(held>=n+reserved,"Isolated deficit");
        if(a.kind==AssetKind.Native){
            (bool ok,)=payable(to).call{value:n}("");
            require(ok);
        } else {
            uint256 beforeBal=_balance(a,to);
            if(a.kind==AssetKind.Token) IERC20(a.token).safeTransfer(to,n);
            else if(a.kind==AssetKind.NFT) IERC721(a.token).safeTransferFrom(address(this),to,a.tokenId);
            else IERC1155(a.token).safeTransferFrom(address(this),to,a.tokenId,n,"");
            require(_balance(a,to)==beforeBal+n && _balance(a,address(this))==held-n);
        }
    }
    function _release(bytes32 key,address owner) private {
        uint256 p=positions[key];
        require(p!=0,"Missing position");
        Asset memory a=inventory[key];
        bytes32 last=keys[keys.length-1];
        keys[p-1]=last;
        positions[last]=p;
        keys.pop();
        delete positions[key];
        delete inventory[key];
        counts-=_lane(a.kind);
        _payout(key,a,owner);
    }
    // Unsolicited transfers are not inventory. Only the collection can release the
    // signed excess, never the registered amount or an outstanding partner claim.
    function surplus(Asset calldata a) public view returns(uint256) {
        if(a.kind==AssetKind.Native) require(a.token==address(0) && a.tokenId==0);
        else {
            require(a.token.code.length!=0 && a.token!=controller && !router.isVault(a.token));
            if(a.kind==AssetKind.Token) require(a.tokenId==0);
        }
        bytes32 k=_key(a);
        uint256 accounted=inventory[k].amount+claims[k].amount;
        uint256 actual=_balance(a,address(this));
        return actual>accounted ? actual-accounted : 0;
    }
    function releaseSurplus(address owner,Asset calldata a) external onlyBox guarded {
        require(a.amount>0 && a.amount<=surplus(a));
        _payout(_key(a),a,owner);
        history=keccak256(abi.encode(history,owner,a));
    }
    function _payout(bytes32 key,Asset memory a,address owner) private {
        uint256 part;
        if(a.kind!=AssetKind.NFT && shareBps!=0){
            uint256 fraction=(a.amount%10000)*shareBps+remainder[key];
            part=a.amount/10000*shareBps + fraction/10000;
            remainder[key]=fraction%10000;
        }
        if(part!=0){
            uint256 total=claims[key].amount+part;
            claims[key]=Asset(a.kind,a.token,a.tokenId,total);
        }
        if(part<a.amount) _send(a,owner,a.amount-part,claims[key].amount+inventory[key].amount);
        else require(_balance(a,address(this))>=claims[key].amount+inventory[key].amount);
        emit Released(key,owner,a.amount-part,part);
    }
    function release(address owner,bytes32[] calldata selected) external onlyBox guarded returns(bool) {
        uint256 n=selected.length;
        if(n==0) n=keys.length;
        require(n>0 && n<=20,"Use batches");
        for(uint256 i;i<n;++i) _release(selected.length==0 ? keys[keys.length-1] : selected[i],owner);
        opened=true;
        history=keccak256(abi.encode(history,owner,selected));
        return keys.length==0;
    }
    function claimPartner(bytes32 key,address to) external guarded {
        require(to!=address(0) && to!=address(this));
        Asset memory a=claims[key];
        require(msg.sender==partner && a.amount!=0);
        delete claims[key];
        _send(a,to,a.amount,inventory[key].amount);
        emit Claimed(key,to,a.amount);
    }
}
