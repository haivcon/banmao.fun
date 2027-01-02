// Local measurements only. No private keys or RPC endpoint required.
const assert=require("node:assert/strict");
const fs=require("node:fs");
module.exports=async ({provider,q,a,c,z,h,sign,deadline,e,deploy,deps,sdk,scene,backdrop,art})=>{
    const solc=require(deps+"/solc");
    const source=`
        pragma solidity ^0.8.24;
        import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
        import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
        import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
        contract Coin is ERC20 {
            constructor() ERC20("Coin","COIN") { _mint(msg.sender,1000000); }
        }
        contract Art is ERC721 {
            constructor() ERC721("Art","ART") { for(uint i=1;i<=21;++i)_mint(msg.sender,i); }
        }
        contract Game is ERC1155 {
            constructor() ERC1155("") { for(uint i=1;i<=40;++i)_mint(msg.sender,i,100,""); }
        }`;
    const result=JSON.parse(solc.compile(JSON.stringify({language:"Solidity",sources:{"Fixtures.sol":{content:source}},
        settings:{evmVersion:"shanghai",optimizer:{enabled:true,runs:200},outputSelection:{"*":{"*":["abi","evm.bytecode.object"]}}}
    }),{import:name=>({contents:fs.readFileSync(deps+"/"+name,"utf8")})}));
    assert(result.contracts,JSON.stringify(result.errors));
    const {Coin,Art,Game}=result.contracts["Fixtures.sol"];
    const coin=await deploy(Coin), nft=await deploy(Art), game=await deploy(Game);
    const spender=await q.vaultFactory(), fee=(await q.quoteFee(0)).amount;
    const gasLimit=24000000;
    console.log("Solidity",solc.version(),"SDK estimate per verify",sdk.estimateGas(32));
    const measure=async p=>{
        const tx=await p, receipt=await tx.wait();
        assert.equal(receipt.status,1);
        return receipt.gasUsed.toNumber();
    };
    for(const [label,contract] of Object.entries({scene,backdrop,art,collection:q}))
        console.log(label,await measure(contract.deployTransaction));
    console.log("approve",await measure(coin.approve(spender,2000)),await measure(nft.approve(spender,1)),await measure(game.setApprovalForAll(spender,true)));
    const okb=[0,z,0,e.utils.parseEther("0.1")],erc=[1,coin.address,0,1000];
    const artAt=i=>[2,nft.address,i,1],items=(n,start=1)=>Array.from({length:n},(_,i)=>[3,game.address,start+i,10]);
    const mixed=[okb,erc,artAt(1),...items(1)];
    const value=assets=>assets.find(x=>x[0]===0)?.[3]??0;
    const seal=async(assets,split)=>{
        const terms=[a,0,false,false,split?c:z,split?2500:0,0,1];
        const sig=sign(0,await q.sealDigest(a,terms,assets,deadline));
        return measure(q.seal(terms,assets,deadline,sig,{value:fee.add(value(assets)),gasLimit}));
    };
    const release=async(selected=[])=>{
        const positions=selected.map(x=>e.utils.keccak256(e.utils.defaultAbiCoder.encode(["uint8","address","uint256"],x.slice(0,3))));
        const aux=positions.length?e.utils.defaultAbiCoder.encode(["bytes32[]"],[positions]):"0x";
        const r=[positions.length?1:0,1,z,positions.length?e.utils.keccak256(aux):h,deadline];
        const proof=sign(0,await q.requestDigest(r));
        return measure(q.execute(r,proof,aux,{gasLimit}));
    };
    const deposit=async assets=>measure(q.deposit(1,a,assets,{gasLimit,value:value(assets)}));
    const restore=async f=>{
        const snapshot=await provider.send("evm_snapshot",[]);
        try{return await f()}finally{assert(await provider.send("evm_revert",[snapshot]))}
    };
    console.log("case: seal / add new / open and retain / partial");
    for(const [name,list,share] of [["OKB",[okb]],["ERC20",[erc]],["ERC721",[artAt(1)]],["ERC1155",items(1)],
        ["mixed",mixed],["mixed25",mixed,true],["5",items(5)],["10",items(10)],["20",items(20)],["20split",items(20),true]]){
        const [creation,full]=await restore(async()=>[await seal(list,share),await release()]);
        const [addition,partial]=await restore(async()=>{
            await seal(items(1,40),share);
            const add=await deposit(list);
            return [add,await release(list)];
        });
        console.log(name,creation,addition,full,partial);
    }
    await restore(async()=>{
        await seal([okb,erc,...items(1)],false);
        console.log("merge OKB/ERC20/ERC1155",await deposit([okb]),await deposit([erc]),await deposit(items(1)));
    });
};
