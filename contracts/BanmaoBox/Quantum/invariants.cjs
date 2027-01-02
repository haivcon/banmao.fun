// Seeded, disposable custody model. All figures are in raw token units.
const assert=require("node:assert/strict");
module.exports=async ({provider,q,a,c,e,z,h,sign,deadline,t,one,key,vault})=>{
 const mine=async tx=>(await tx).wait();
 let seed=0x51a7;
 const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
 const start=Number(await t.balanceOf(a)),before=String(await t.balanceOf(one.address));
 const k=key(1,t.address),fee=(await q.quoteFee(0)).amount;
 const asset=n=>[[1,t.address,0,n]];
 const cases=[];
 for(const bps of [1,3333,9999]){
   const terms=[a,0,false,false,c,bps,2,1],i=cases.length+1,id=i+1;
   const proof=sign(i,await q.sealDigest(a,terms,asset(1),deadline));
   await mine(q.seal(terms,asset(1),deadline,proof,{value:fee}));
   cases.push({id,i,bps,v:await vault(id),held:1,released:0,claimed:0});
 }
 async function check(){
   let total=Number(await t.balanceOf(a))+Number(await t.balanceOf(c));
   for(const x of cases){
     const due=Math.floor(x.released*x.bps/10000)-x.claimed;
     const actual=Number(await t.balanceOf(x.v.address));
     assert.equal(actual,x.held+due);
     assert.equal(Number((await x.v.claims(k)).amount),due);
     assert.equal(Number(await x.v.remainder(k)),x.released*x.bps%10000);
     assert.equal(Number(await x.v.size()),Number(x.held>0));
     assert.equal(Number((await x.v.page(0))[0]?.amount??0),x.held);
     total+=actual;
   }
   assert.equal(total,start);
   assert.equal(String(await t.balanceOf(one.address)),before);
 }
 async function release(x){
   const r=[0,x.id,z,h,deadline];
   await mine(q.execute(r,sign(x.i,await q.requestDigest(r)),"0x"));
   x.released+=x.held;x.held=0;
 }
 async function claim(x){
   const due=Math.floor(x.released*x.bps/10000)-x.claimed;
   if(due){await mine(x.v.connect(provider.getSigner(c)).claimPartner(k,c));x.claimed+=due;}
 }
 await check();
 for(let j=0;j<48;j++){
   const x=cases[random(3)],n=1+random(61);
   if(!x.held||random(3)===0){await mine(q.deposit(x.id,a,asset(n)));x.held+=n;}
   else if(random(4)===0)await claim(x);
   else await release(x);
   await check();
 }
 for(const x of cases){
   if(x.held)await release(x);
   await mine(q.closeDeposits(x.id));
   const r=[7,x.id,z,h,deadline];
   await mine(q.execute(r,sign(x.i,await q.requestDigest(r)),"0x"));
   await assert.rejects(q.ownerOf(x.id));
   await claim(x);await check();
   assert.equal(Number(await t.balanceOf(x.v.address)),0);
 }
 console.log("48 seeded steps, three isolated vaults, split carry, post-burn claims and conservation passed");
};
