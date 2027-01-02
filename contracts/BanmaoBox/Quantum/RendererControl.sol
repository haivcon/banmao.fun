// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {QuantumGovernance} from "./QuantumGovernance.sol";
import {QuantumRenderer} from "./QuantumRenderer.sol";

/// Only the collection's metadata read path uses these addresses.
abstract contract RendererControl {
    QuantumGovernance public immutable governance;
    uint256 public minted;
    function rendererAdmin() public view returns(address){ return governance.admin(); }
    QuantumRenderer public immutable fallbackRenderer;
    QuantumRenderer public renderer;
    bool public rendererFrozen;
    uint256 public constant RENDERER_DELAY = 48 hours;
    address public pendingRenderer;
    uint256 public rendererReadyAt;
    bytes32 private pendingCodeHash;
    bytes32 private activeCodeHash;

    event RendererScheduled(address indexed target, bool freeze, uint256 readyAt);
    event RendererCancelled(address indexed target);
    event RendererUpdated(address indexed previous, address indexed current);
    event RendererFrozen(address indexed current);
    event BatchMetadataUpdate(uint256 _fromTokenId, uint256 _toTokenId);

    modifier mutableByAdmin() {
        require(msg.sender == rendererAdmin(), "Renderer admin only");
        require(!rendererFrozen, "Renderer frozen");
        _;
    }

    constructor(QuantumRenderer original, address admin) {
        require(admin != address(0) && address(original).code.length != 0);
        _checkRenderer(address(original));
        governance = new QuantumGovernance(admin);
        fallbackRenderer = original;
        renderer = original;
        activeCodeHash = address(original).codehash;
    }

    function scheduleRenderer(address target) external mutableByAdmin {
        require(target != address(renderer) && target != address(fallbackRenderer));
        _schedule(target, false);
    }

    function scheduleFreeze() external mutableByAdmin {
        _schedule(address(renderer), true);
    }

    function _schedule(address target, bool freeze) private {
        require(target.code.length > 0 && pendingRenderer == address(0), "Invalid or pending");
        pendingRenderer = target;
        pendingCodeHash = target.codehash;
        rendererReadyAt = block.timestamp + RENDERER_DELAY;
        emit RendererScheduled(target, freeze, rendererReadyAt);
    }

    function cancelRendererChange() external mutableByAdmin {
        require(pendingRenderer != address(0));
        emit RendererCancelled(pendingRenderer);
        _clear();
    }

    function resetRendererProposal() external {
        require(msg.sender==address(governance));
        if(pendingRenderer!=address(0)){
            emit RendererCancelled(pendingRenderer);
            _clear();
        }
    }


    function _clear() private {
        delete pendingRenderer;
        delete pendingCodeHash;
        delete rendererReadyAt;
    }

    function _consume(address target) private {
        require(target != address(0) && target == pendingRenderer && block.timestamp >= rendererReadyAt,
            "Not ready");
        require(target.codehash == pendingCodeHash, "Code changed");
        _checkRenderer(target);
        _clear();
    }

    function _checkRenderer(address target) private view {
        bytes memory probe = abi.encodeCall(QuantumRenderer.uri,
            (1,1,0,0,false,false,1,0,block.timestamp));
        require(bytes(_read(target, probe)).length != 0, "Invalid renderer");
    }

    function setRenderer(address target) external mutableByAdmin {
        require(target != address(renderer));
        if (target == address(fallbackRenderer)) {
            if (pendingRenderer != address(0)) emit RendererCancelled(pendingRenderer);
            _clear();
        } else {
            _consume(target);
        }
        emit RendererUpdated(address(renderer),target);
        renderer = QuantumRenderer(target);
        activeCodeHash = target.codehash;
        if(minted!=0) emit BatchMetadataUpdate(1,minted);
    }

    function freezeRenderer() external mutableByAdmin {
        require(address(renderer).codehash == activeCodeHash);
        _consume(address(renderer));
        rendererFrozen = true;
        emit RendererFrozen(address(renderer));
    }

    function _render(bytes memory input) internal view returns (string memory) {
        address active = address(renderer);
        if (active != address(fallbackRenderer) && active.codehash == activeCodeHash) {
            string memory result = _read(active,input);
            if (bytes(result).length != 0) return result;
        }
        // Forward the same arguments only to the original immutable renderer.
        (bool ok, bytes memory data) = address(fallbackRenderer).staticcall(input);
        require(ok, "Original renderer failed");
        return abi.decode(data,(string));
    }

    // Reserve gas for fallback. Inspect ABI framing before copying any dynamic result.
    function _read(address target, bytes memory input) private view returns (string memory) {
        uint256 size;
        uint256 offset;
        uint256 length;
        bool ok;
        assembly ("memory-safe") {
            ok := staticcall(div(gas(),2),target,add(input,32),mload(input),0,64)
            size := returndatasize()
            offset := mload(0)
            length := mload(32)
        }
        if (!ok || size < 128 || size > 131136 || offset != 32 ||
            length <= 32 || length > 131072 || size != 64 + ((length + 31) / 32) * 32) return "";
        bytes memory output = new bytes(length);
        assembly ("memory-safe") {
            returndatacopy(add(output,32),64,length)
        }
        if (bytes29(output) != bytes29("data:application/json;base64,") ||
            (length - 29) % 4 != 0) return "";
        return string(output);
    }
}
