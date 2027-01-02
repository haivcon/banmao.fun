// Disposable Ganache tests. The SDK signs each request; Ganache mocks the precompile.
const assert=require("node:assert/strict");
module.exports=async ({provider,q,one,a,b,c,e,z,h,sign,deadline,Alice,Bob,t,u,vault,key,deploy,deps})=>{
    const snap=await provider.send("evm_snapshot",[]);
    const mine=async tx=>(await tx).wait();
    const solc=require(deps+"/solc");
    const result=JSON.parse(solc.compile(JSON.stringify({
        language:"Solidity",sources:{"Fixtures.sol":{content:`
        pragma solidity ^0.8.24;
        import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
        import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
        contract Art is ERC721 {
            constructor() ERC721("Test","ART") { _mint(msg.sender,1); _mint(msg.sender,7); }
        }
        contract Items is ERC1155 {
            constructor() ERC1155("") { for(uint i=0;i<24;i++) _mint(msg.sender,i,10,""); }
        }`}},settings:{evmVersion:"shanghai",optimizer:{enabled:true},outputSelection:{"*":{"*":["abi","evm.bytecode.object"]}}}
    }),{import:name=>({contents:require("node:fs").readFileSync(deps+"/"+name,"utf8")})}));
    if(!result.contracts)throw Error(result.errors.map(x=>x.formattedMessage).join("\n"));
    const {Art,Items}=result.contracts["Fixtures.sol"];
    const art=await deploy(Art),items=await deploy(Items);
    const router=await q.vaultFactory();
    await mine(art.approve(router,7));
    await mine(items.setApprovalForAll(router,true));
    const batch=[[0,z,0,1000],[1,t.address,0,100],[2,art.address,7,1],[3,items.address,0,10]];
    const fee=(await q.quoteFee(0)).amount;
    const terms=[a,0,true,false,c,2500,2,1];
    async function seal(i,terms,assets,principal=0){
        const sig=sign(i,await q.sealDigest(a,terms,assets,deadline));
        return mine(q.seal(terms,assets,deadline,sig,{value:fee.add(principal)}));
    }
    await assert.rejects(seal(1,terms,batch,999));
    await seal(1,terms,batch,1000);
    const two=await vault(2);
    assert.notEqual(one.address,two.address);
    assert.equal((await provider.getCode(two.address)).length,92);
    assert.equal(await art.ownerOf(7),two.address);
    assert.equal((await provider.getBalance(two.address)).toString(),"1000");
    assert((await provider.getBalance(q.address)).eq(fee.mul(2)));
    assert.equal((await two.page(0)).length,4);
    const uri=JSON.parse(Buffer.from((await q.tokenURI(2)).split(",")[1],"base64").toString());
    for(const [name,n] of [["Tokens",2],["NFTs",1],["Item IDs",1]])
        assert.equal(uri.attributes.find(t=>t.trait_type===name).value,n);
    const svg=Buffer.from(uri.image.split(",")[1],"base64").toString();
    assert.match(svg,/TOKENS &#183; 2/);
    assert.match(svg,/NFTs &#183; 1/);
    assert.match(svg,/ITEMS &#183; 1/);
    await assert.rejects(q.transferFrom(a,one.address,2));
    await assert.rejects(q.deposit(2,a,[[2,q.address,1,1]]));
    await assert.rejects(q.deposit(2,a,[[1,art.address,0,1]]));
    await assert.rejects(art["safeTransferFrom(address,address,uint256)"](a,two.address,1));
    await assert.rejects(two.release(a,[]));
    await assert.rejects(two.deposit(a,batch));
    await assert.rejects(q.deposit(1,a,[[0,z,0,1]],{value:1}));
    await assert.rejects(q.connect(Bob).deposit(2,a,[[0,z,0,1]],{value:1}));
    const open=[0,2,z,h,deadline],d=await q.requestDigest(open);
    const more=Array.from({length:21},(_,i)=>[3,items.address,i+1,4]);
    await assert.rejects(q.deposit(2,a,more));
    await mine(q.deposit(2,a,more.slice(0,20),{gasLimit:18000000}));
    assert.notEqual(await q.requestDigest(open),d);
    assert.equal((await two.page(20)).length,4);
    const exit=async (r,i,aux="0x")=>mine(q.execute(r,sign(i,await q.requestDigest(r)),aux));
    await assert.rejects(exit(open,1));
    // Unsolicited ERC-20 excess requires owner plus key even if key release is enabled.
    const extra=n=>e.utils.defaultAbiCoder.encode(["uint8","address","uint256","uint256"],[1,t.address,0,n]);
    const recovery=n=>[5,2,z,e.utils.keccak256(extra(n)),deadline];
    await mine(t.transfer(two.address,12));
    assert((await two.surplus([1,t.address,0,0])).eq(12));
    await assert.rejects(exit(recovery(112),1,extra(112)));
    await assert.rejects(exit(recovery(12),1,extra(11)));
    await assert.rejects(exit(recovery(12),0,extra(12)));
    const recover=recovery(12);recover[2]=b;
    await assert.rejects(q.connect(Bob).execute(recover,sign(1,await q.requestDigest(recover)),extra(12)));
    await mine(t.transfer(two.address,1));
    const oldBob=await t.balanceOf(b);
    await exit(recover,1,extra(12));
    assert((await t.balanceOf(b)).eq(oldBob.add(9)));
    assert((await two.surplus([1,t.address,0,0])).eq(1));
    await exit(recovery(1),1,extra(1));
    assert((await two.size()).eq(24));
    assert((await two.claims(key(1,t.address))).amount.eq(3));
    await mine(two.connect(provider.getSigner(c)).claimPartner(key(1,t.address),b));
    assert((await t.balanceOf(two.address)).eq(100));
    const packed=keys=>e.utils.defaultAbiCoder.encode(["bytes32[]"],[keys]);
    const pick=more.slice(0,20).map(x=>key(...x));
    const p=packed(pick);
    const partial=[1,2,z,e.utils.keccak256(p),deadline];
    await assert.rejects(exit(partial,1,packed(pick.slice(1))));
    await exit(partial,1,p);
    assert((await two.size()).eq(4));
    // Simulate a balance reduction using the disposable token fixture.
    await mine(t.transferFrom(one.address,a,1));
    await assert.rejects(exit([0,1,z,h,deadline],0));
    await exit(open,1);
    assert.equal(await q.ownerOf(2),a);
    assert.equal(await art.ownerOf(7),a);
    assert((await t.balanceOf(two.address)).eq(25));
    assert((await items.balanceOf(two.address,0)).eq(2));
    assert((await provider.getBalance(two.address)).eq(250));
    const partner=two.connect(provider.getSigner(c));
    for(const k of [key(0,z),key(1,t.address),key(3,items.address)])
        await mine(partner.claimPartner(k,c));
    assert((await provider.getBalance(two.address)).isZero());
    assert((await items.balanceOf(c,0)).eq(2));
    await seal(2,[...terms.slice(0,7),2],[[0,z,0,10]],10);
    const finalize=[6,3,z,h,deadline];
    const cert=sign(2,await q.requestDigest(finalize));
    await assert.rejects(q.connect(Bob).deposit(3,a,[[1,u.address,0,1]]));
    await mine(q.connect(Bob).deposit(3,a,[[0,z,0,5]],{value:5}));
    assert.equal((await (await vault(3)).page(0))[0].amount.toString(),"15");
    await assert.rejects(q.connect(Bob).closeDeposits(3));
    await mine(q.connect(Bob).execute(finalize,cert,"0x"));
    await assert.rejects(q.connect(Bob).execute(finalize,cert,"0x"));
    await seal(3,[b,...terms.slice(1)],[[0,z,0,2]],2);
    assert.equal(await q.returnAddress(4),a);
    await mine(q.connect(Bob).deposit(4,b,[[0,z,0,1]],{value:1}));
    assert.equal(await q.returnAddress(4),z);
    await seal(4,[b,...terms.slice(1,7),2],[[0,z,0,2]],2);
    const closeGift=[6,5,z,h,deadline];
    const contribute=()=>q.deposit(5,b,[[0,z,0,3]],{value:3});
    await assert.rejects(contribute());
    await assert.rejects(exit(closeGift,4));
    assert.equal(await q.returnAddress(5),a);
    await mine(q.connect(Bob).keepPermanently(5,0));
    await mine(contribute());
    await exit(closeGift,4);
    await assert.rejects(q.connect(Bob).returnToSender(5,a,3));
    await assert.rejects(q.connect(Bob).transferFrom(b,a,5));
    await assert.rejects(q.deposit(3,a,[[0,z,0,5]],{value:5}));
    assert(await provider.send("evm_revert",[snap]));
    console.log("Universal custody, isolation, pagination, mixed exits and partner claims passed");
};
