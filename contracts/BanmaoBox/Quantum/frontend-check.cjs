// Read and transpile trusted workspace components. Mock wallet hooks for preview-only rendering.
const fs=require("fs"),path=require("path"),assert=require("assert/strict"),base=path.resolve(__dirname,"../../../app/defi/box/quantum"),dep=path.resolve(process.argv[2]);
const ts=require(dep+"/typescript"),React=require(dep+"/react"),dom=require(dep+"/react-dom/server"),viem=require(dep+"/viem");
function view(file,overrides={}){
 const src=fs.readFileSync(path.join(base,file),"utf8"),exports={};
 const code=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const req=x=>overrides[x]??(x==="./Confirmation"?view("Confirmation.tsx",overrides):undefined)??(x.endsWith(".css")?{default:{}}:x.startsWith("./")?view(x+".ts"):require(dep+"/"+x));
 new Function("require","exports",code)(req,exports);
 return exports;
}
const hooks={useBalance:()=>({}),useAccount:()=>({}),usePublicClient:()=>null,useWriteContract:()=>({}),useSignMessage:()=>({}),useReadContract:()=>({})};
const overrides={wagmi:hooks,"./snapshot":{useChest:()=>({})},"./Governance":view("Governance.tsx",{wagmi:hooks}),"./key":{},"../../../components/wallet/WalletConnection":{}};
const assets=view("Assets.tsx",overrides);
const overview=view("Overview.tsx",{...overrides,"./Assets":assets});
const work=view("Workbench.tsx",{...overrides,"./Assets":assets,"./Overview":overview});
const connected=view("Workbench.tsx",{...overrides,wagmi:{...hooks,usePublicClient:()=>({})},"../../../components/wallet/WalletConnection":{ConnectButton:()=>null},"./Assets":assets,"./Overview":overview});
const panel=view("Panel.tsx",{...overrides,"./Workbench":connected});
const walletPanel=view("Panel.tsx",{...overrides,"./Workbench":connected,wagmi:{...hooks,useAccount:()=>({address:viem.zeroAddress})}});
const t=(a,b)=>b;
for(const vi of [true,false]){
 const main=dom.renderToStaticMarkup(React.createElement(panel.default,{vi,chain:196,onBusy:()=>{}}));
 const walletHome=dom.renderToStaticMarkup(React.createElement(walletPanel.default,{vi,chain:196,onBusy:()=>{}}));
 assert(main.includes(vi?"Kho báu của bạn.":"Your treasure.")&&main.includes(vi?"Nhận rương":"Receive a chest"));
 assert(!walletHome.includes(vi?"Kho báu của bạn.":"Your treasure."));
 for(const page of [main,walletHome]){
   assert(page.includes(vi?"Lịch sử":"History"));
   assert(page.includes(vi?"Âm thanh":"Sound"));
   assert(!page.includes(vi?"Đồng quản lý":"Keep the keys apart"));
 }
 const {mainnet,collections}=view("deployment.ts");
 assert.equal(mainnet.BanmaoBoxQuantum,"0x6D6d25c252B992502Cf325AB98103B22aE1e6666");
 assert.equal(collections[196],mainnet.BanmaoBoxQuantum);
 assert(main.includes("BanmaoBoxQuantum")&&!/quantum=v|BanmaoBoxQuantum V[12]|0x4cB0dd1E4cd17F44fab25eF2824E2158c7666666/i.test(main));
 assert(main.includes("Mainnet")&&main.includes(vi?"Tạo rương mới":"Create a chest"));
 assert(main.includes(vi?"Tra cứu hoặc nhận theo ID":"Find or receive by ID")&&!main.includes(vi?"chưa mở nạp":"deposits disabled"));
 for(const address of Object.values(mainnet))assert(viem.isAddress(address)&&main.includes(address));
 const html=dom.renderToStaticMarkup(React.createElement(panel.default,{vi,chain:1952,onBusy:()=>{}}));
 assert(!html.includes(mainnet.BanmaoBoxQuantum));
 assert(html.includes("UNIVERSAL VAULT")&&html.includes("data:image/svg+xml")&&html.includes("ITEMS%20%26%23183")&&html.includes(vi?"Hướng dẫn an toàn":"Safety guide")&&!html.includes(vi?"Nạp thêm":"Deposit"));
 assert(html.includes(vi?"chưa mở nạp":"deposits disabled"));
 assert(html.includes("BanmaoBoxQuantum")&&html.includes("BanmaoKing"));
 for(const viewId of [-1,0,1,2,3,4,5,6,7,8,9,10,11,13,14]){
   for(let step=0;step<(viewId===-1?6:1);step++){
     const form=dom.renderToStaticMarkup(React.createElement(work.default,{t:vi?t:(x)=>x,chain:196,view:viewId,step,guardian:0,release:false,independent:false}));
     assert(form.includes("fieldset")&&!form.includes("undefined"));
     if(viewId===7)assert(form.includes("ERC-1155")&&!form.includes('<div hidden=""'));
     if(viewId===-1&&step===2)assert(form.includes("ERC-1155"));
     if(viewId===-1&&step===4){
       assert(form.includes(vi?"Người khác giữ khóa":"Separate key holder"));
       assert(form.includes(vi?"Đã có tệp .bmq":"I have a .bmq"));
     }
     assert.equal(form.includes(vi?"Ví nhận phần chủ rương":"Owner payout address"),[0,1,9].includes(viewId));
     if(viewId===14){
       assert(form.includes(vi?"Đốt NFT vĩnh viễn":"Permanent burn"));
       assert(form.includes("retire-review"));
     }
     if(viewId===13)assert(form.includes(vi?"Chốt nạp bằng khóa":"Finalize with key"));
     if(viewId===11)assert(form.includes(vi?"Nhận phần đối tác":"Partner payouts"));
   }
 }
 for(const canReturn of [true,false]){
   const owner="0x"+"12".repeat(20),sender="0x"+"34".repeat(20);
   const data={vault:[owner,{createdAt:1n,generation:1,terms:{guardian:3,unlock:2n,keyRelease:false,partnerBps:0}},owner],sender:canReturn?sender:viem.zeroAddress,counts:0n,page:[],opened:true,blockNumber:41n,at:1,time:5};
   const live=view("Overview.tsx",{...overrides,wagmi:{...hooks,useAccount:()=>({address:owner})},"./Assets":assets,"./snapshot":{useChest:()=>({snapshot:data})}});
   const record=dom.renderToStaticMarkup(React.createElement(live.default,{t:vi?t:x=>x,chain:196,collection:owner,id:"1"}));
   assert(record.includes(vi?"Đọc lại từ blockchain":"Reload from chain"));
   assert(record.includes("#41"));
   assert.equal(record.includes(vi?"Xác nhận giữ rương":"Review keeping"),canReturn);
 }
 console.log("Preview SSR passed",vi?"vi":"en",html.length);
}
const token="0x"+"12".repeat(20);
const rows=[0,1,2,3].map(kind=>({kind,amount:kind?"123":"0.23",token,tokenId:"127"}));
const mixed=assets.batch(rows);
assert.equal(mixed.principal,230000000000000000n);
assert.equal(mixed.assets[2].amount,1n);
assert.throws(()=>assets.batch([rows[2],rows[2]]));
const data=viem.encodeFunctionData({abi:view("abi.ts").abi,functionName:"deposit",args:[2n,token,mixed.assets]});
const decoded=viem.decodeFunctionData({abi:view("abi.ts").abi,data});
assert.deepEqual(decoded.args[2],mixed.assets);
assert.equal(new Set(mixed.assets.map(assets.position)).size,4);
console.log("Mixed deposit encoded and decoded");
(async()=>{
const snapshot=view("snapshot.ts",overrides);
const blocks=[];
const client={getBlock:async()=>({number:77n,timestamp:120n}),readContract:async({functionName,blockNumber,args})=>{
 blocks.push(blockNumber);
 if(functionName==="tokenURI")throw Error("Simulated renderer outage");
 if(functionName==="page")assert.equal(args[0],0n);
 return {vault:[token,{},token],opened:true,returnAddress:token,counts:1n,page:[]}[functionName];
}};
const dataAtBlock=await snapshot.readChest(client,token,1n,40n);
assert.equal(dataAtBlock.start,0n);
assert.equal(dataAtBlock.art,undefined);
assert.equal(dataAtBlock.time,120);
assert.deepEqual(blocks,Array(6).fill(77n));
await assert.rejects(snapshot.readChest({...client,getBlock:async()=>{throw Error("Offline")}},token,1n,0n));
for(const assigned of [token,viem.zeroAddress]){
 const missing={...client,readContract:async args=>{
   if(args.functionName==="vault")throw Error("0x7e273289");
   if(args.functionName==="vaultOf")return assigned;
   return client.readContract(args);
 }};
 await assert.rejects(snapshot.readChest(missing,token,1n,0n),e=>(e instanceof snapshot.RetiredChest)===(assigned===token));
}
console.log("Pinned reads, page reset, renderer and RPC failure checks passed");
if(process.argv[3]){
 const {JSDOM}=require(path.resolve(process.argv[3],"jsdom"));
 const win=new JSDOM("").window;
 global.DOMParser=win.DOMParser;
 const uri=svg=>"data:application/json;base64,"+Buffer.from(JSON.stringify({image:"data:image/svg+xml;base64,"+Buffer.from(svg).toString("base64")})).toString("base64");
 const {chest}=view("chest.ts");
 for(let i=0;i<4;i++)for(const pct of [0,6,78,97,100])for(const n of [0n,7n+(1n<<64n)+(1n<<128n)]){
   const svg=chest(i,pct,8,99,1888888888,n,0,pct===100);
   assert.equal(snapshot.metadata(uri(svg)).svg,svg);
 }
 for(const invalid of ['<script/>','<image href="https://invalid.invalid"/>','<use href="x"/>','<g onclick="x"/>','<path fill="url(https://invalid.invalid)"/>','<animate attributeName="href"/>','<g>'])
   assert.throws(()=>snapshot.metadata(uri('<svg xmlns="http://www.w3.org/2000/svg">'+invalid+'</svg>')));
 console.log("40 valid images and rejected unsafe or malformed SVGs passed");
 win.close();
}
const keys=view("key.ts",{"xlayer-pqc/ml-dsa":await import(require('url').pathToFileURL(dep+"/xlayer-pqc/ml-dsa/index.js"))});
const pass=crypto.randomUUID();
const file=await keys.newFile(pass);
const k=await keys.unlockFile(file,pass);
assert.equal(k.hash,JSON.parse(file).hash);
k.seed.fill(0);
await assert.rejects(keys.unlockFile(file,crypto.randomUUID()));
const data=JSON.parse(file);
data.cipher=data.cipher.slice(0,-1)+(data.cipher.endsWith('0')?'1':'0');
await assert.rejects(keys.unlockFile(JSON.stringify(data),pass));
await assert.rejects(keys.unlockFile(file.slice(0,-3),pass));
console.log("Ephemeral backup restore and invalid input checks passed");
if(process.argv[3]){
 const {JSDOM}=require(path.resolve(process.argv[3],"jsdom"));
 const win=new JSDOM('<main></main>',{url:"http://localhost"}).window;
 global.window=win;global.document=win.document;
 const {createRoot}=require(dep+"/react-dom/client");
 const {flushSync}=require(dep+"/react-dom");
 const root=createRoot(document.querySelector("main"));
 const sdk=await import(require('url').pathToFileURL(dep+"/xlayer-pqc/ml-dsa/index.js"));
 const kview=view("Workbench.tsx",{...overrides,"./key":keys,"xlayer-pqc/ml-dsa":sdk,"./Assets":assets,"./Overview":overview});
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const button=text=>[...document.querySelectorAll("button")].find(b=>b.textContent.includes(text));
 const click=async text=>{const b=button(text);assert(b&&!b.disabled,text);flushSync(()=>b.click());await wait(10)};
 function input(node,value){
   Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,"value").set.call(node,value);
   flushSync(()=>node.dispatchEvent(new win.Event("input",{bubbles:true})));
 }
 {
   const {mainnet}=view("deployment.ts"),collection=mainnet.BanmaoBoxQuantum,control=mainnet.QuantumGovernance;
   const admin=viem.getAddress("0x"+"ab".repeat(20)),candidate="0x"+"11".repeat(20);
   let account=collection,network=196,request,submitted=0;
   const rates=Array(9).fill(1n);
   const state={governance:control,admin,pendingAdmin:candidate,adminReadyAt:1n,renderer:mainnet.QuantumRenderer,
     fallbackRenderer:mainnet.QuantumRenderer,pendingRenderer:viem.zeroAddress,rendererReadyAt:0n,rendererFrozen:false,
     accruedFees:viem.parseEther("0.125"),feeSchedule:[rates,rates],feeCaps:rates,feeReadyAt:0n,freezeReadyAt:0n,feesFrozen:false};
   const client={getBlock:async()=>({number:1n,timestamp:100n}),readContract:async x=>state[x.functionName],
     simulateContract:async x=>({request:x}),waitForTransactionReceipt:async()=>({status:"success"})};
   const gov=view("Governance.tsx",{wagmi:{useAccount:()=>({address:account,isConnected:!!account,chainId:network}),
     useReadContract:x=>({isSuccess:true,data:state[x.functionName],refetch:()=>{}}),usePublicClient:()=>client,
     useWriteContract:()=>({writeContractAsync:async x=>{request=x;submitted++;return "0x123"}})}}).default;
   const render=()=>flushSync(()=>root.render(React.createElement(gov,{key:String(account)+network,collection,control,chain:196,t,lock:()=>{},busy:false})));
   for(const a of [undefined,collection,admin]){account=a;network=a===admin?1:196;render();assert(!document.querySelector("details"))}
   network=196;account=admin.toLowerCase();render();
   assert(!document.querySelector("details").open);
   document.querySelector("summary").click();await wait(80);
   assert(document.body.textContent.includes("0.125 OKB"));assert(button("Rút toàn bộ phí").disabled);
   assert(button("Hẹn đổi phí")&&button("Hẹn đổi renderer")&&button("Hủy bàn giao"));
   await click("Dùng ví admin");win.confirm=()=>false;await click("Rút toàn bộ phí");assert.equal(submitted,0);
   win.confirm=()=>true;await click("Rút toàn bộ phí");assert.equal(submitted,1);
   assert.equal(request.address,collection);assert.equal(request.functionName,"withdrawFees");assert.deepEqual(request.args,[admin]);
   account=candidate;render();document.querySelector("summary").click();await wait(80);
   assert(button("Nhận quyền quản trị")&&!button("Rút toàn bộ phí")&&!button("Hẹn đổi phí"));
   console.log("Quantum governance visibility, candidate isolation and simulated fee withdrawal passed");
 }
 {
   const wallet="0x"+"45".repeat(20),store="0x"+"67".repeat(20);
   const vault=[wallet,{createdAt:1n,generation:1,nonce:0n,key:k.hash,transfers:0,depositsClosed:false,terms:{policy:1,guardian:0,unlock:2n,keyRelease:false,partnerBps:0}},store];
   const data={vault,sender:viem.zeroAddress,counts:0n,page:[],opened:true,blockNumber:41n,at:1,time:5};
   const fields={requestDigest:viem.keccak256(viem.toHex("disposable retirement")),balanceOf:1n,tokenOfOwnerByIndex:42n,vault,returnAddress:viem.zeroAddress,surplus:0n,size:0n,page:[],history:viem.zeroHash,opened:true};
   let writes=0;
   const burnHash=viem.keccak256(viem.toHex("test receipt"));
   const client={getBlock:async()=>({number:41n,timestamp:BigInt(Math.floor(Date.now()/1000))}),readContract:async x=>fields[x.functionName],
     simulateContract:async request=>({request}),
     waitForTransactionReceipt:async()=>({transactionHash:burnHash,from:wallet,to:token,status:"success",blockNumber:41n,
       logs:writes===2?[{address:token,topics:[viem.keccak256(viem.toHex("Transfer(address,address,uint256)")),viem.pad(wallet),viem.pad(viem.zeroAddress),viem.toHex(42n,{size:32})],data:"0x"}]:[]})};
   const wagmi={...hooks,useAccount:()=>({address:wallet,chainId:196}),usePublicClient:()=>client,useWriteContract:()=>({writeContractAsync:async req=>{
     assert.equal(req.address,token);assert.equal(req.chainId,196);assert.equal(req.account,wallet);
     if(!writes){assert.equal(req.functionName,"closeDeposits");vault[1].depositsClosed=true;vault[1].nonce++}
     else{
       assert.equal(req.functionName,"execute");const [r,proof,payload]=req.args;
       assert.equal(r.id,42n);assert.equal(r.action,7);assert.equal(r.target,viem.zeroAddress);assert.equal(payload,"0x");
       assert(r.deadline<=BigInt(Math.floor(Date.now()/1000))+900n);
       assert(sdk.verifyInput(viem.hexToBytes(viem.concatHex([proof,fields.requestDigest]))));
     }
     writes++;return burnHash;
   }})};
   const record=view("Overview.tsx",{...overrides,wagmi,"./Assets":assets,"./snapshot":{readChest:async()=>data,useChest:()=>({snapshot:data})}});
   const app=view("Workbench.tsx",{...overrides,wagmi,"./key":keys,"xlayer-pqc/ml-dsa":sdk,"./Assets":assets,"./Overview":record});
   function EmptyTest(){
     const [view,go]=React.useState(15);
     return React.createElement(app.default,{view,go,t,collection:token,chain:196,onBusy:()=>{},guardian:0});
   }
   flushSync(()=>root.render(React.createElement(EmptyTest)));await wait(100);
   input(document.getElementById("chest-id"),"41");await click("Xem rương");await wait(40);
   const rail=document.querySelector("aside button");
   assert.equal(rail?.textContent,"#42");flushSync(()=>rail.click());await wait(40);
   assert.equal(document.getElementById("chest-id").value,"42");
   assert.equal(rail.getAttribute("aria-pressed"),"true");
   await click("← Danh sách");await wait(100);
   await click("Giữ làm kỷ niệm");assert(document.body.textContent.includes("NFT vẫn trong ví"));
   await click("Đốt NFT vĩnh viễn");await wait(70);
   assert(document.getElementById("retire-review"));assert(!button("Hủy vĩnh viễn"));assert(button("Tiếp tục").disabled);
   await click("Giữ NFT");await wait(40);
   assert(button("Đốt NFT vĩnh viễn"));assert.equal(writes,0);
   await click("Đốt NFT vĩnh viễn");await wait(50);
   win.confirm=()=>false;await click("Đóng nạp trước");assert.equal(writes,0);
   win.confirm=()=>true;await click("Đóng nạp trước");await wait(60);assert.equal(writes,1);
   const dialog=()=>document.getElementById("retire-review");
   flushSync(()=>dialog().querySelector("input[type=checkbox]").click());
   await click("Tiếp tục");
   const upload=dialog().querySelector("input[type=file]");
   Object.defineProperty(upload,"files",{value:[new Blob([file])]});
   flushSync(()=>upload.dispatchEvent(new win.Event("change",{bubbles:true})));
   input(dialog().querySelector("input[type=password]"),pass+"x");
   await click("Ký yêu cầu");
   for(let n=0;n<160&&dialog().querySelector("fieldset").disabled;n++)await wait(25);
   assert(dialog().textContent.includes("Không giải mã được"));assert.equal(writes,1);
   input(dialog().querySelector("input[type=password]"),pass);
   const rightKey=vault[1].key;vault[1].key=viem.zeroHash;
   await click("Ký yêu cầu");
   for(let n=0;n<160&&dialog().querySelector("fieldset").disabled;n++)await wait(25);
   assert(dialog().textContent.includes("Khóa không khớp"));assert.equal(writes,1);
   vault[1].key=rightKey;
   assert(!button("Ký yêu cầu").disabled);
   await click("Ký yêu cầu");
   for(let n=0;n<160&&!button("Hủy vĩnh viễn");n++)await wait(25);
   assert(button("Hủy vĩnh viễn")?.disabled,dialog()?.textContent.slice(-260));
   const repeat=dialog().querySelector("input[inputmode=numeric]");
   flushSync(()=>dialog().querySelector("input[type=checkbox]").click());
   input(repeat,"43");assert(button("Hủy vĩnh viễn").disabled);
   input(repeat,"#42");assert(!button("Hủy vĩnh viễn").disabled);
   assert.equal(writes,1);
   fields.surplus=1n;
   await click("Hủy vĩnh viễn");await wait(50);
   assert.equal(writes,1);assert(!button("Hủy vĩnh viễn"));assert(dialog().textContent.includes("Phần dư đã đổi"));
   await click("Kiểm tra lại");await wait(60);
   assert(!button("Đóng nạp trước"));assert(button("Tiếp tục").disabled);
   flushSync(()=>dialog().querySelector("input[type=checkbox]").click());
   await click("Tiếp tục");
   const second=dialog().querySelector("input[type=file]");
   Object.defineProperty(second,"files",{value:[new Blob([file])]});
   flushSync(()=>second.dispatchEvent(new win.Event("change",{bubbles:true})));
   input(dialog().querySelector("input[type=password]"),pass);
   await click("Ký yêu cầu");
   for(let n=0;n<160&&!button("Hủy vĩnh viễn");n++)await wait(25);
   input(dialog().querySelector("input[inputmode=numeric]"),"42");
   assert(button("Hủy vĩnh viễn").disabled);
   flushSync(()=>dialog().querySelector("input[type=checkbox]").click());
   await click("Hủy vĩnh viễn");await wait(100);
   assert.equal(writes,2);assert(document.body.textContent.includes("BURNED"));
   const ledger=view("history.ts");
   const entries=ledger.getEntries(ledger.historyKey(196,token,wallet));
   assert.equal(entries.length,1);assert.equal(entries[0].token,"42");
   assert.equal(ledger.getEntries(ledger.historyKey(196,store,wallet)).length,0);
   assert(!JSON.stringify(entries).includes(pass));assert(!dialog());
   for(const [owner,counts] of [[store,0n],[wallet,1n],[wallet,0n]]){
     data.vault[0]=owner;data.counts=counts;
     const html=dom.renderToStaticMarkup(React.createElement(record.default,{t:x=>x,id:"42",chain:196,collection:token}));
     assert.equal(html.includes("Burn NFT permanently"),owner===wallet&&counts===0n);
   }
   for(const [unlock,opened,counts] of [[100n,false,3n],[2n,false,3n],[2n,true,1n],[2n,true,0n]]){
     vault[1].terms.unlock=unlock;data.opened=opened;data.counts=counts;
     const html=dom.renderToStaticMarkup(React.createElement(record.default,{t:x=>x,id:"42",chain:196,collection:token}));
     assert.equal(html.includes("Withdraw all"),unlock<=5n&&counts>0n);
     assert.equal(html.includes("Burn NFT permanently"),counts===0n);
     assert.equal(html.includes("Withdraw &amp; burn"),opened&&counts>0n);
   }
   console.log("Wrong password/key, changed surplus, locked, ready, opened and empty passed");
   console.log("EMPTY gallery, detail, owner checks, management and signed burn, ID gate and simulated receipt passed");
 }
 let saved;
 win.HTMLAnchorElement.prototype.click=function(){saved=this.href};
 const timer=global.setTimeout;
 global.setTimeout=(fn,ms,...args)=>{const t=timer(fn,ms,...args);if(ms===30000)t.unref();return t};
 global.requestAnimationFrame=()=>0;
 flushSync(()=>root.render(React.createElement(panel.default,{vi:true,chain:196,onBusy:()=>{}})));
 await click("Tạo rương mới");await click("Đồng quản lý");
 assert.equal(button("Hai người cùng mở").getAttribute("aria-pressed"),"true");
 await click("Quay lại");
 await click("Tặng quà");
 assert.equal(button("Trao khóa cho người nhận").getAttribute("aria-pressed"),"true");
 delete global.requestAnimationFrame;
 console.log("Shared and gift presets passed");
 flushSync(()=>root.render(React.createElement(kview.default,{t,chain:196,view:-1,step:4,guardian:0,release:false,independent:false,onBusy:()=>{}})));
 await wait(10);
 const pw=document.querySelectorAll("input[type=password]");
 input(pw[0],pass);input(pw[1],pass+"x");
 assert(button("Tạo và tải").disabled);
 input(pw[1],pass);
 await click("Tạo và tải");
 async function idle(){for(let n=0;n<200&&document.querySelector("fieldset").disabled;n++)await wait(25)}
 await idle();
 assert(saved,"missing backup");
 const backup=await (await fetch(saved)).blob();URL.revokeObjectURL(saved);
 const fileInput=document.querySelector("input[type=file]");
 Object.defineProperty(fileInput,"files",{value:[backup]});
 flushSync(()=>fileInput.dispatchEvent(new win.Event("change",{bubbles:true})));
 input(pw[2],pass);await click("Kiểm tra tệp và ký thử");await idle();
 assert(document.body.textContent.includes("Đã kiểm tra bản sao lưu"),"backup verification");
 await click("Người khác giữ khóa");
 assert(!document.querySelector('input[type=password]'));
 assert(document.body.textContent.includes("Mã khóa cần đối chiếu"));
 // Walk the creation flow through a simulated receipt, with real local ML-DSA signing.
 const hash=viem.keccak256(viem.toHex("disposable seal digest"));
 const wallet="0x"+"32".repeat(20);
 let sent=0,txInput;
 const mock={
  chain:{id:196},
  getBlock:async()=>({number:1n,timestamp:BigInt(Math.floor(Date.now()/1000))}),
  readContract:async({functionName,args})=>{
    if(functionName==="usedKeys")return false;
    if(functionName==="quoteFee")return [1n,1000n];
    if(functionName==="creationNonce")return 0n;
    if(functionName==="sealDigest"){
      const [,terms,assets,expiry]=viem.getAbiItem({abi:view("abi.ts").abi,name:"sealDigest"}).inputs;
      const types=["string","uint256","address","address","uint256"].map(type=>({type}));
      return viem.keccak256(viem.encodeAbiParameters([...types,terms,assets,expiry,{type:"uint256"}],["BMQ.seal.v3",196,token,args[0],0n,...args.slice(1),1000n]));
    }
    throw Error(functionName);
  },
  getTransaction:async()=>({to:token,input:txInput,value:1000000000000001000n}),
  simulateContract:async request=>{txInput=viem.encodeFunctionData(request);assert.equal(request.functionName,"seal");assert.equal(request.value,1000000000000001000n);return {request}},
  waitForTransactionReceipt:async()=>({status:"success",transactionHash:hash,from:wallet,to:token,gasUsed:12345n,effectiveGasPrice:100n,blockNumber:345n,logs:[{address:token,topics:[viem.keccak256(viem.toHex("Sealed(uint256,address,address,bytes32)")),viem.toHex(128n,{size:32}),viem.pad(wallet),viem.pad(wallet)],data:hash}]})
 };
 const liveHooks={...hooks,usePublicClient:()=>mock,useAccount:()=>({address:wallet,chainId:196}),
   useReadContract:({functionName})=>({data:functionName==="quoteFee"?[1n,1000n]:undefined}),
   useWriteContract:()=>({writeContractAsync:async req=>{sent++;assert.equal(req.functionName,"seal");return hash}})};
 const liveWork=view("Workbench.tsx",{...overrides,wagmi:liveHooks,"./key":keys,"xlayer-pqc/ml-dsa":sdk,"./Assets":assets,"./Overview":overview,"../../../components/wallet/WalletConnection":{ConnectButton:()=>null}});
 {
   const {readEvents}=view("history.ts");
   const blockNumber=80129999n,log={blockNumber,transactionHash:hash};
   const events=await readEvents({getLogs:async({event,args,address,fromBlock,toBlock})=>{
     assert.equal(address,token);assert.equal(toBlock-fromBlock,99n);
     if(event.name==="Deposited")return [{...log,logIndex:3,args:{id:90n}}];
     if(event.name==="Sealed")return [{...log,logIndex:4,args:{recipient:wallet,id:42n}},{...log,logIndex:5,args:{recipient:token,id:55n}}];
     const self={...log,logIndex:2,args:{from:wallet,to:wallet,tokenId:1n}};
     return args.to?[self,{...log,logIndex:0,args:{from:viem.zeroAddress,tokenId:42n}}]:[self,{...log,logIndex:1,args:{to:viem.zeroAddress,tokenId:12n}}];
   }},token,wallet,blockNumber-99n,blockNumber);
   assert.deepEqual(events.map(e=>e.kind),[5,4,1,3,0]);
   await assert.rejects(readEvents({getLogs:async()=>{throw Error("RPC")}},token,wallet,1n,2n));
   const ranges=[];
   mock.getBlockNumber=async()=>blockNumber;
   mock.getLogs=async x=>{ranges.push([x.fromBlock,x.toBlock]);return []};
   {
     let connectedAddress;
     const sessionHooks={...liveHooks,useAccount:()=>({address:connectedAddress,chainId:196})};
     const sessionWork=view("Workbench.tsx",{...overrides,wagmi:sessionHooks,"./key":keys,"xlayer-pqc/ml-dsa":sdk,"./Assets":assets,"./Overview":overview,"../../../components/wallet/WalletConnection":{ConnectButton:()=>null}});
     const sessionPanel=view("Panel.tsx",{...overrides,wagmi:sessionHooks,"./Workbench":sessionWork,"./Governance":{default:()=>null}});
     global.requestAnimationFrame=()=>0;
     const renderSession=async()=>{flushSync(()=>root.render(React.createElement(sessionPanel.default,{vi:true,chain:196,onBusy:()=>{}})));await wait(30)};
     await renderSession();
     await click("Tạo rương mới");await click("Tặng quà");
     const recipient=()=>document.querySelector('input[placeholder="0x…"]');
     input(recipient(),token);
     connectedAddress=wallet;await renderSession();
     assert.equal(recipient().value,token);
     assert.equal([...document.querySelectorAll("label")].find(e=>e.textContent.includes("Ví nạp tiền")).querySelector("input").value,wallet);
     await click("Tiếp tục");assert(document.body.textContent.includes("Tài sản trong rương"));
     connectedAddress=token;await renderSession();
     assert(!recipient());assert(button("Mở rộng"),"Connected wallet should have compact banner");assert(document.querySelector('[aria-label="Banmao"]'));
     await click("Mở rộng");assert(button("Thu gọn"));await click("Thu gọn");
     connectedAddress=undefined;await renderSession();assert(button("Mở rộng"),"Lost compact preference on disconnect");
     await click("Mở rộng");await click("Chìa khóa");
     connectedAddress=wallet;await renderSession();
     assert.equal(button("Chìa khóa").getAttribute("aria-pressed"),"true");
     connectedAddress=undefined;await renderSession();assert(button("Thu gọn"));
     win.localStorage.removeItem("banmao.quantum.banner");
     console.log("First connection kept gift recipient and active tab, wallet switch reset draft, banner preference persisted");
   }
   const livePanel=view("Panel.tsx",{...overrides,wagmi:liveHooks,"./Workbench":liveWork,"./Governance":{default:()=>null}});
   global.requestAnimationFrame=()=>0;
   flushSync(()=>root.render(React.createElement(livePanel.default,{vi:true,chain:196,onBusy:()=>{}})));
   await wait(30);await click("Lịch sử");await click("Đọc khối mới nhất");await click("Đọc khối trước");
   assert.equal(ranges[0][1]-ranges[0][0],99n);assert.equal(ranges.length,8);assert.equal(ranges[4][1]+1n,ranges[0][0]);
   const end=document.querySelector('input[placeholder="80127893…"]');
   input(end,"42");assert(button("Tra cứu khối").disabled);
   input(end,"80127895");await click("Tra cứu khối");
   assert.deepEqual(ranges[8],[80127893n,80127895n]);
   await click("Tạo rương");await click("Tạo nhanh");await wait(30);
   assert.equal(document.querySelectorAll('[data-quick=true] button').length,4);
   assert(document.body.textContent.includes("Ví nạp và nhận NFT"));
   const asset=document.querySelector("select");asset.value="0";flushSync(()=>asset.dispatchEvent(new win.Event("change",{bubbles:true})));
   input(document.querySelector('input[inputmode="decimal"]'),"1");
   await click("Tiếp tục");await click("Tiếp tục");
   assert.equal(button("Tạo khóa mới").getAttribute("aria-pressed"),"true");
   assert(button("Tiếp tục").disabled);
   await click("Bước trước");await click("Bước trước");await click("Bước trước");
   assert(button("Đồng quản lý"));assert.equal(sent,0);
   delete global.requestAnimationFrame;
   console.log("Wallet event filters, deduplication, range pagination, RPC failure and quick setup key gate passed");
 }
 function Wizard(){
   const [step,setStep]=React.useState(1);
   return React.createElement(liveWork.default,{t,chain:196,collection:token,step,setStep,view:-1,guardian:0,release:false,independent:false,onBusy:()=>{}});
 }
 flushSync(()=>root.render(React.createElement(Wizard)));await wait(30);
 await click("Nhận bằng ví của tôi");await click("Tiếp tục");
 const select=document.querySelector("select");
 select.value="0";flushSync(()=>select.dispatchEvent(new win.Event("change",{bubbles:true})));
 input(document.querySelector('input[inputmode="decimal"]'),"1");
 await click("Tiếp tục");await click("Tiếp tục");
 assert.equal(button("Tạo khóa mới").getAttribute("aria-pressed"),"true");
 const savedFile=document.querySelector("input[type=file]");
 Object.defineProperty(savedFile,"files",{value:[backup]});
 flushSync(()=>savedFile.dispatchEvent(new win.Event("change",{bubbles:true})));
 input(document.querySelectorAll("input[type=password]")[2],pass);
 await click("Kiểm tra tệp và ký thử");await idle();await click("Tiếp tục");
 for(const box of document.querySelectorAll('input[type=checkbox]'))flushSync(()=>box.click());
 await click("Ký trên thiết bị");await idle();
 assert.equal(document.querySelector("textarea").value.length,10524);
 assert(document.body.textContent.includes("Đã ký ML-DSA-65 trên thiết bị"));
 await click("Tải chữ ký");await idle();
 const response=await (await fetch(saved)).json();
 assert.equal(response.p.kind,"seal");
 assert.equal(response.proof,document.querySelector("textarea").value);
 assert(!JSON.stringify(response).includes(pass));
 assert.equal(sent,0);
 console.log("Portable seal signature downloaded without wallet submission");
 await click("Kiểm tra trong ví");await idle();
 assert.equal(sent,1);assert(button("Xem NFT mới cập nhật #128"));await wait(60);
 assert(document.body.textContent.includes("Blockchain đã xác nhận"));
 assert(document.getElementById("quantum-receipt").textContent.includes("12345"));
 assert(document.getElementById("quantum-receipt").textContent.includes("1 OKB"));
 await click("JSON");
 const exported=await (await fetch(saved)).json();
 assert.equal(exported.id,"128");assert.equal(exported.gasCostWei,"1234500");assert(!JSON.stringify(exported).includes(pass));
 const storeKey=["quantum-pending",196,token,wallet].join(":").toLowerCase();
 assert.equal(win.localStorage.getItem(storeKey),null);
 win.localStorage.setItem(storeKey,JSON.stringify({hash,start:Date.now()}));
 flushSync(()=>root.render(React.createElement(Wizard,{key:"recovery"})));await wait(40);
 assert(document.body.textContent.includes("Chưa xác định kết quả"));
 await click("Kiểm tra lại");await idle();await wait(40);
 assert.equal(sent,1);assert.equal(win.localStorage.getItem(storeKey),null);
 assert(document.body.textContent.includes("Blockchain đã xác nhận"));
 console.log("Pending receipt recovery without resending passed");
 console.log("New tab direct file selection and receipt export passed");
 console.log("Six-step seal wizard, signed payload and simulated NFT #128 passed");
 flushSync(()=>root.unmount());win.close();global.setTimeout=timer;
 console.log("Interactive key wizard passed: confirmation, download, reimport, local signature and separate custody");
}
})().catch(e=>{console.error(e.message,e.stack?.split("\n")[1]);process.exitCode=1});
