// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Chest, QuantumScene, QuantumBackground} from "./Chest.sol";

function quantumTier(uint256 duration) pure returns(uint256 index) {
        uint256[8] memory limits = [uint256(90),365,1095,1825,3650,9125,18250,36500];
        while(index < limits.length && duration / 1 days >= limits[index]) ++index;
    }

contract QuantumRenderer {
    QuantumScene public immutable scene;
    QuantumBackground public immutable background;

    constructor(QuantumScene scene_, QuantumBackground background_) {
        require(address(scene_).code.length > 0 && address(background_).code.length > 0);
        scene = scene_;
        background = background_;
    }

    function _remaining(uint256 unlock) private view returns (string memory) {
        if(unlock == 0) return "NO TIME LOCK";
        if(unlock <= block.timestamp) return "READY TO OPEN";
        uint256 n = unlock - block.timestamp;
        if(n >= 365 days) return string.concat((n/365 days).toString(),"Y ",(n/1 days%365).toString(),"D LEFT");
        if(n >= 1 days) return string.concat((n/1 days).toString(),"D ",(n/1 hours%24).toString(),"H LEFT");
        if(n >= 1 hours) return string.concat((n/1 hours).toString(),"H ",(n/1 minutes%60).toString(),"M LEFT");
        return string.concat(((n+59)/60).toString(),"M LEFT");
    }
    using Strings for uint256;
    function _two(uint256 n) private pure returns(string memory) {
        return n < 10 ? string.concat("0", n.toString()) : n.toString();
    }

    // Gregorian civil date from Unix days using March-based 400-year cycles.
    function _date(uint256 timestamp) private pure returns(string memory) {
        if (timestamp == 0) return "NO TIME LOCK";
        uint256 daysSinceMarch = timestamp / 1 days + 719468;
        uint256 d = daysSinceMarch % 146097;
        uint256 y = (d - d/1460 + d/36524 - d/146096) / 365;
        uint256 dayOfYear = d - (365*y + y/4 - y/100);
        uint256 m = (5*dayOfYear+2)/153;
        uint256 day = dayOfYear - (153*m+2)/5 + 1;
        uint256 year = y + daysSinceMarch / 146097 * 400 + (m >= 10 ? 1 : 0);
        return string.concat(year.toString(),"-",_two(m < 10 ? m+3 : m-9),"-",_two(day)," ",_two(timestamp/3600%24),":",_two(timestamp/60%60));
    }



    function uri(uint256 id,uint256 generation,uint256 transfers,uint256 unlock,bool release,bool independent,uint256 count,uint8 style,uint256 created)
        external view returns(string memory) {
        uint256 duration = unlock > created ? unlock - created : 0;
        uint256 pct = duration == 0 || block.timestamp >= unlock ? 100 :
            block.timestamp <= created ? 0 : (block.timestamp-created)*100/duration;
        uint256 phase = pct < 5 ? 0 : pct < 75 ? 1 : pct < 95 ? 2 : pct < 100 ? 3 : 4;
        // The collection reserves bit 255 for a successful inventory withdrawal.
        if(count>>255!=0) phase=5;
        count=uint192(count);

        uint256 tier = quantumTier(duration);
        string memory kind = style == 0 ? "Personal" : style == 1 ? "Gift" : style == 2 ? "Shared" : "Legacy";
        bool raised = phase==5 || count==0;
        string memory opened = raised ? string.concat(scene.treasure(count),background.hardware(uint64(count)>0)) : "";
        bytes memory svg = abi.encodePacked(
            scene.start(phase,tier),background.paint(style,id,pct),
            Chest.finish(style,phase,tier,opened),background.footer(id,tier,pct,phase,count,_date(unlock),raised?"UNLOCKED":_remaining(unlock))
        );
        bytes memory traits = abi.encodePacked(
            '{"trait_type":"Guardian","value":"',kind,
            '"},{"trait_type":"Time seal","value":"',pct < 100 ? "Locked" : "Ready",'"},',
            '{"trait_type":"Tier","value":"',Chest.tierName(tier),'"},',
            '{"trait_type":"Expression","value":"',count==0?"EMPTY":Chest.phaseName(phase),'"},',
            '{"trait_type":"Elapsed percent","value":',pct.toString(),'},',
            '{"trait_type":"Tokens","value":',uint256(uint64(count)).toString(),'},',
            '{"trait_type":"NFTs","value":',uint256(uint64(count>>64)).toString(),'},',
            '{"trait_type":"Item IDs","value":',(count>>128).toString(),'},',
            '{"display_type":"date","trait_type":"Created","value":',created.toString(),'},',
            '{"trait_type":"Opening","value":"',release ? "Key Release" : "Dual Consent",
            '"},{"trait_type":"Transfer","value":"',independent ? "Independent" : "Protected",
            '"},{"trait_type":"Key generation","value":',generation.toString(),
            '},{"trait_type":"Transfers","value":',transfers.toString(),
            '},{"display_type":"date","trait_type":"Unlock","value":',unlock.toString(),'}');
        return string.concat("data:application/json;base64,",Base64.encode(abi.encodePacked(
            '{"name":"BanmaoBoxQuantum #',id.toString(),'","attributes":[',traits,
            '],"image":"data:image/svg+xml;base64,',Base64.encode(svg),'"}')));
    }
}
