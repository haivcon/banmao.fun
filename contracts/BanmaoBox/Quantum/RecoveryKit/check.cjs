// Run the shipped HTML scripts against disposable Ganache via an in-memory DOM adapter.
const fs=require("fs"),assert=require("node:assert/strict"),crypto=require("node:crypto");
function page(name,wallet){
 const html=fs.readFileSync(__dirname+"/"+name+".html","utf8"),code=html.split("<script>")[1].split("</script>")[0];
 assert(html.includes("sha256-"+crypto.createHash("sha256").update(code).digest("base64")));
 const fields={};let blob;
 const el=id=>fields[id]??=( {value:""} );
 const document={getElementById:el,createElement:()=>({click(){}})};
 new Function("window","document","URL","setTimeout",code)({ethereum:wallet},document,{createObjectURL:x=>{blob=x;return "blob:local"}},()=>{});
 return {el,click:async id=>{blob=null;await el(id).onclick();return blob?.text()},file:(id,text)=>{el(id).files=[new Blob([text])];el(id).onchange?.()}};
}
module.exports=async({sdk,keys,seal,provider,a,q,t,deps,e})=>{
 const ts=require(deps+"/typescript"),source=fs.readFileSync(__dirname+"/../../../../app/defi/box/quantum/key.ts","utf8"),mod={};
 new Function("require","exports",ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(x=>x==="viem"?require(deps+"/viem"):sdk,mod);
 const pass=crypto.randomUUID(),file=await mod.newFile(pass),key=await mod.unlockFile(file,pass);
 keys[1]=sdk.keygenFromSeed(key.seed);key.seed.fill(0);
 await seal(1,false,false);
 const wallet={request:async({method,params})=>{
   if(method==="eth_requestAccounts")return [a];
   if(method==="eth_sendTransaction"){
     assert.equal(params[0].to,q.address);assert.equal(params[0].value,"0x0");
     const [r,proof]=q.interface.decodeFunctionData("execute",params[0].data);
     assert.equal(r.action,1);assert.equal(r.target,e.constants.AddressZero);
     assert(sdk.verifyInput(e.utils.concat([proof,await q.requestDigest(r)])));
     const tx=await provider.getSigner(a).sendTransaction({to:q.address,data:params[0].data});
     await tx.wait();return tx.hash;
   }
   return provider.send(method,params);
 }};
 const on=page("WalletBridge",wallet),off=page("OfflineSigner");
 for(const [field,value] of Object.entries({address:q.address,id:"2",start:"0",limit:"1"}))on.el(field).value=value;
 const request=await on.click("prepare");assert(request,on.el("status").textContent);
 off.file("key",file);off.el("password").value=pass;await off.click("inspect");
 assert(off.el("status").textContent.includes(key.hash));
 const packet={},viem=require(deps+"/viem"),abi=require("./ContractABI.json");
 const code=fs.readFileSync(__dirname+"/../../../../app/defi/box/quantum/packet.ts","utf8");
 new Function("require","exports",ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(x=>x==="viem"?viem:{abi},packet);
 const {owner,state,history,deadline,items}=JSON.parse(request);
 const addr=q.address,zero=viem.zeroAddress;
 const terms={...state.terms,recipient:a};
 const nonce=BigInt(await q.creationNonce(a)),fee=BigInt((await q.quoteFee(terms.unlock))[1]);
 const sealArgs=[a,terms,items,deadline];
 const createPacket=packet.sealPacket(196,addr,key.hash,await q.sealDigest(...sealArgs),sealArgs,nonce,fee);
 assert(packet.inspectPacket(createPacket).args);
 for(const action of [0,1,2,3,4,5,6,7]){
   const x=items[0];
   const pos=e.utils.keccak256(e.utils.defaultAbiCoder.encode(["uint8","address","uint256"],[x.kind,x.token,x.tokenId]));
   const nextKey=action===1?e.utils.keccak256(e.utils.defaultAbiCoder.encode(["bytes32[]"],[[pos]])):action===5?e.utils.keccak256(e.utils.defaultAbiCoder.encode(["uint8","address","uint256","uint256"],[x.kind,x.token,x.tokenId,x.amount])):[2,4].includes(action)?key.hash:viem.zeroHash;
   const r={action,id:2n,target:zero,nextKey,deadline:BigInt(deadline)};
   const p=packet.actionPacket(196,addr,await q.requestDigest(r),r,owner,state,history,[1,5].includes(action)?items:[]);
   assert.equal(packet.inspectPacket(p).r.action,action);
   assert.throws(()=>packet.inspectPacket({...p,chain:1952}));
   if(action===1)assert.throws(()=>packet.inspectPacket({...p,items:[{...x,tokenId:"123456"}]}));
   if(action!==0)continue;
   off.file("input",packet.stringify(p));await off.click("review");assert(off.el("details").textContent.includes("OPEN ALL"));
   off.el("approve").checked=true;off.el("password").value=pass;
   const reply=JSON.parse(await off.click("sign"));
   packet.verifyPacket(reply.p,reply.proof,sdk.verifyInput);
   assert.throws(()=>packet.verifyPacket(reply.p,"0x",sdk.verifyInput));
 }
 console.log("Portal requests match Solidity for seal and eight actions. Offline signature verified.");
 off.file("input",JSON.stringify({...JSON.parse(request),chain:1952}));await off.click("review");
 assert.equal(off.el("details").textContent,"");
 off.file("input",request);await off.click("review");off.el("approve").checked=true;
 off.el("password").value="wrong";assert.equal(await off.click("sign"),undefined);
 off.el("password").value=pass;const signed=await off.click("sign");assert(signed,off.el("status").textContent);
 const damaged=JSON.parse(signed);damaged.proof=damaged.proof.slice(0,-2)+(damaged.proof.endsWith("00")?"01":"00");
 on.file("input",JSON.stringify(damaged));await on.click("review");assert.equal(on.el("details").textContent,"");
 on.file("input",signed);await on.click("review");assert(on.el("details").textContent.includes(key.hash));
 on.el("approve").checked=true;
 const old=await t.balanceOf(a);await on.click("send");
 assert((await t.balanceOf(a)).eq(old.add(75)),on.el("status").textContent);
 await on.click("review");assert.equal(on.el("details").textContent,"");
 console.log("Recovery round trip passed: offline key, digest, chain, password, proof, owner payout, stale state");
};
