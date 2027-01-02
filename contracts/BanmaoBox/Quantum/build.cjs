// Run from the module root with the host dependency directory as the argument.
const fs = require("node:fs"), path = require("node:path");
const deps = path.resolve(process.argv[2]);
const solc = require(path.join(deps, "solc"));
const ui = path.resolve(__dirname, "../../../app/defi/box/quantum");
const sourceArt = fs.readFileSync(path.join(ui,"chest.ts"),"utf8");
const fragments = Object.fromEntries([...sourceArt.matchAll(/const (\w+) = \x60([^\x60]+)\x60;/g)]
    .map(([,name,value])=>[name, value.replace(/[\r\n]/g,"")]));
function part(name) {
    const value=fragments[name];
    if (!value || /[^\x20-\x7e]|['\\]/.test(value)) throw Error("Bad SVG fragment: "+name);
    return "'"+value+"'";
}
function generate(name, value) {
    if (!fs.existsSync(name) || fs.readFileSync(name,"utf8").replaceAll("\r\n","\n") !== value)
        fs.writeFileSync(name, value);
}
generate(path.join(__dirname,"Chest.sol"), `// SPDX-License-Identifier: MIT
// Generated from chest.ts by build.cjs.
pragma solidity ^0.8.24;
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
contract QuantumBackground {
    function hardware(bool coins) external pure returns(string memory) {
        return string.concat(${part("openFace")},${part("clasps")},coins ? ${part("loose")} : "");
    }
    function paint(uint8 style,uint256 id,uint256 pct) external pure returns(string memory) {
        return string.concat(
            style == 0 ? ${part("cave")} : style == 1 ? ${part("gift")} : style == 2 ? ${part("shared")} : ${part("legacy")},
            ${part("stars")},Strings.toString(id % 47),${part("starsEnd")},
            ${part("orbit")},Strings.toString(pct * 1577 / 100),${part("tip")},Strings.toString(pct*360/100),${part("tipEnd")},${part("tail")}
        );
    }
    function footer(uint256 id,uint256 tier,uint256 pct,uint256 phase,uint256 count,string calldata date,string calldata left) external pure returns(string memory){
        string[9] memory badges = [${JSON.stringify(JSON.parse(sourceArt.match(/const badges = (\[.*\]);/)[1])).slice(1,-1)}];
        return string.concat(${part("foot")},Strings.toString(id),${part("plate")},badges[tier],
            ${part("tierLabel")},Chest.tierName(tier),${part("progressLabel")},Strings.toString(pct),
            ${part("phaseLabel")},count==0?"EMPTY":Chest.phaseName(phase),${part("dateLabel")},date,${part("leftLabel")},left,
            ${part("assetsLabel")},Strings.toString(uint64(count)),${part("nftLabel")},Strings.toString(uint64(count>>64)),${part("itemLabel")},Strings.toString(count>>128),${part("end")});
    }
}

// One SVG document. This layer opens the root, defines the guardian and paints the scene.
contract QuantumScene {
    function treasure(uint256 count) external pure returns(string memory) {
        return string.concat('</g>',${part("lidDefs")},${part("lid")},
            count==0 ? ${part("velvet")} : ${part("rays")},
            uint64(count)>0 ? ${part("bullion")} : "",
            uint64(count>>64)>0 ? ${part("portrait")} : "",
            count>>128>0 ? ${part("amethysts")} : "");
    }
    function start(uint256 phase, uint256 tier)
        external pure returns(string memory) {
        string[9] memory colors = ["#eca879","#cfdef5","#ffd164","#c2fff5","#68daff","#cf99ff","#ffa557","#acbcff","#fff1bb"];
        return string.concat(
            ${part("head")},
            phase == 1 || phase == 2 ? ${part("sleep")} : phase == 3 ? ${part("wink")} : ${part("awake")},
            ${part("sky")}, colors[tier], ${part("openColor")}
        );
    }
}

// Place the guardians and chest, then finish the same SVG with the asset labels.
library Chest {
    function finish(uint8 style, uint256 phase, uint256 tier, string memory opened)
        internal pure returns(string memory) {
        bool two = style >= 2;
        bool raised = bytes(opened).length!=0;
        string memory middle = string.concat(
            raised ? '<g transform="translate(0 -19)">' : "",
            two ? ${part("pair")} : ${part("solo")},
            phase == 1 ? ${part("zz")} : phase == 2 ? ${part("dream")} : "",
            tier >= 5 ? (two ? ${part("crowns")} : ${part("crown")}) : "",
            raised ? opened : ${part("box")}, !raised && phase == 4 ? ${part("ready")} : "",
            raised ? '<g transform="translate(0 -30)">' : "", two ? ${part("twins")} : ${part("paws")}, raised ? "</g>" : "",
            !raised && style == 1 ? ${part("bow")} : ""
        );
        return middle;
    }

    function tierName(uint256 index) internal pure returns(string memory) {
        string[9] memory names = ["BRONZE","SILVER","GOLD","PLATINUM","DIAMOND","LEGENDARY","MYTHIC","ETERNAL","GENESIS"];
        return names[index];
    }

    function phaseName(uint256 index) internal pure returns(string memory) {
        if(index==5) return "OPEN";
        string[5] memory phases = ["SEALED","SLEEPING","DREAMING","WAKING","READY"];
        return phases[index];
    }
}
`);
const source = "BanmaoBoxQuantum.sol";
const output = JSON.parse(solc.compile(JSON.stringify({
    language:"Solidity", sources:{[source]:{content:fs.readFileSync(path.join(__dirname, source),"utf8")}},
    settings:{optimizer:{enabled:true,runs:200},viaIR:true,evmVersion:"shanghai",
        outputSelection:{"*":{"*":["abi","evm.bytecode.object","evm.deployedBytecode.object"]}}}
}),{import:name=>({contents:fs.readFileSync(path.resolve(name.startsWith("@")?deps:__dirname,name),"utf8")})}));
for (const e of output.errors || []) console.log(e.formattedMessage);
if (!output.contracts || output.errors?.some(e=>e.severity==="error")) process.exit(1);
const box=output.contracts[source].BanmaoBoxQuantum, art=output.contracts["QuantumRenderer.sol"].QuantumRenderer;
const {QuantumVaultFactory:router,QuantumAssetVault:store}=output.contracts["QuantumAssetVault.sol"];
const gov=output.contracts["QuantumGovernance.sol"].QuantumGovernance;
const background=output.contracts["Chest.sol"].QuantumBackground;
const scene=output.contracts["Chest.sol"].QuantumScene;
for(const [name,contract] of Object.entries({box,art,scene,background,router,store,gov})) {
    const size=contract.evm.deployedBytecode.object.length/2;
    console.log(name,"runtime bytes",size);
    if (size>24576) throw Error("Runtime too large");
}
const initBytes=box.evm.bytecode.object.length/2;
console.log("Collection init bytes including both addresses",initBytes+64);
if(initBytes+64>49152) throw Error("Collection init code too large");
const api=box.abi.filter(e=>["seal","requestDigest","sealDigest","acceptanceDigest","execute","vault","safeTransferFrom","tokenOfOwnerByIndex","balanceOf","Sealed",
    "deposit","closeDeposits","vaultOf","vaultFactory","Deposited","DepositsClosed","returnAddress","returnToSender","keepPermanently","handoverMessage",
    "PartnerAccrued","PartnerClaimed","Returned","Committed","governance","quoteFee","feeSchedule","feeReadyAt","FEE_DELAY","accruedFees","scheduleFeeUpdate","cancelFeeUpdate","executeFeeUpdate","withdrawFees",
    "FeesScheduled","FeesCancelled","FeesUpdated","SealFeePaid","FeesWithdrawn","rendererAdmin","renderer","fallbackRenderer","pendingRenderer","rendererFrozen","rendererReadyAt","RENDERER_DELAY",
    "refreshMetadata","refreshMetadataBatch","MetadataUpdate",
    "scheduleRenderer","scheduleFreeze","cancelRendererChange","setRenderer","freezeRenderer",
    "RendererScheduled","RendererCancelled","RendererUpdated","RendererFrozen","BatchMetadataUpdate"].includes(e.name));
generate(path.join(ui,"abi.ts"),"// Generated by Quantum/build.cjs\nexport const abi = "+JSON.stringify(api)+" as const;\n");
generate(path.join(ui,"vaultAbi.ts"),"// Generated by Quantum/build.cjs\nexport const vaultAbi = "+JSON.stringify(store.abi)+" as const;\n");
module.exports = {box,art,scene,background,router,store,gov,deps};
