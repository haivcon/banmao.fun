import {inspectPacket,verifyPacket} from "./packet";
import {encodeAbiParameters as enc,encodeFunctionData,decodeFunctionResult,keccak256,getAddress,zeroAddress,hexToBytes,concatHex,toHex} from "viem";
import {keygenFromSeed,sign,verifyInput} from "xlayer-pqc/ml-dsa";
import {unlockFile} from "./key";
import {abi} from "./abi";
import {vaultAbi} from "./vaultAbi";
const json=x=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v,2);
const param=type=>({type});
const req=abi.find(x=>x.name==="requestDigest").inputs[0],state=abi.find(x=>x.name==="vault").outputs[1];
function check(ok){if(!ok)throw Error("Invalid recovery data")}
const position=a=>keccak256(enc(["uint8","address","uint256"].map(param),[a.kind,a.token,a.tokenId]));
const now=()=>Math.floor(Date.now()/1000);
function build(p){
 check(p.version===4&&[196,1952].includes(p.chain)&&typeof p.id==="string"&&/^[1-9][0-9]{0,77}$/.test(p.id));
 check(Number.isSafeInteger(p.deadline)&&now()<p.deadline&&p.deadline<=now()+86400);
 check(p.items.length>0&&p.items.length<=20&&p.items.every(a=>Number.isInteger(a.kind)&&a.kind>=0&&a.kind<=3&&/^\d+$/.test(a.tokenId)&&/^\d+$/.test(a.amount)&&BigInt(a.amount)>0n));
 const keys=p.items.map(position);
 check(new Set(keys).size===keys.length);
 const aux=enc([param("bytes32[]")],[keys]);
 const r={action:1,id:BigInt(p.id),target:zeroAddress,nextKey:keccak256(aux),deadline:p.deadline};
 const owner=getAddress(p.owner),collection=getAddress(p.collection);
 check(owner!==zeroAddress&&collection!==zeroAddress&&BigInt(p.state.terms.unlock)<=BigInt(now()));
 const digest=keccak256(enc([param("string"),param("uint256"),param("address"),req,param("address"),state,param("bytes32")],["BMQ.request.v4",p.chain,collection,r,owner,p.state,p.history]));
 return {digest,r,aux,collection,owner};
}
function calldata(p,proof){
 const {digest,r,aux}=build(p);
 check(digest===p.digest&&/^0x[0-9a-f]{10522}$/i.test(proof)&&keccak256(proof.slice(0,3906))===p.state.key&&verifyInput(hexToBytes(concatHex([proof,digest]))));
 return encodeFunctionData({abi,functionName:"execute",args:[r,proof,aux]});
}
function describe(p){
 const {digest,owner,collection}=build(p),t=p.state.terms;check(p.digest===digest);
 return ["RÚT VỀ CHỦ NFT • Không đốt NFT","X Layer "+p.chain+" • #"+p.id,"Collection "+collection,"Chủ NFT "+owner,"Partner "+getAddress(t.partner)+" • "+Number(t.partnerBps)/100+"% (trừ ERC-721)","ML-DSA "+p.state.key,"Hết hạn "+new Date(p.deadline*1000).toISOString(),"Digest "+digest,"Số lượng tham khảo theo đơn vị gốc. Ký rút toàn bộ từng mục, không cố định số lượng.",...p.items.map(a=>["OKB","ERC-20","ERC-721","ERC-1155"][a.kind]+" "+getAddress(a.token)+" #"+BigInt(a.tokenId)+" × "+BigInt(a.amount))].join("\n");
}
const el=id=>document.getElementById(id);
function status(s){el("status").textContent=s}
function save(name,data){
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([json(data)],{type:"application/json"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
async function read(id,max=65536){
 const file=el(id).files[0];check(file&&file.size<=max);return file.text();
}
function bind(id,fn){
 el(id).onclick=async()=>{el(id).disabled=true;status("Đang kiểm tra…");try{await fn()}catch{status("Không thể hoàn tất. Kiểm tra tệp, khóa, mạng, thời hạn và trạng thái rương.")}finally{el(id).disabled=false}};
}
async function withKey(fn){
 const password=el("password").value;el("password").value="";
 const {seed,hash}=await unlockFile(await read("key",2048),password);
 try{return await fn(seed,hash)}finally{seed.fill(0)}
}
let reviewed;
function reset(){reviewed=null;el("details").textContent="";el("approve").checked=false}
el("input").onchange=reset;
if(OFFLINE){
 bind("inspect",()=>withKey((_,hash)=>status("Đã mở bản sao lưu. Đối chiếu mã khóa với rương.\n"+hash)));
 bind("review",async()=>{
   reset();const p=JSON.parse(await read("input"));
   el("details").textContent=p.version===5?["Đối chiếu địa chỉ collection, ví nhận, hành động và tài sản qua nguồn độc lập. Số lượng dùng đơn vị gốc. OPEN ALL và BURN áp dụng cho toàn bộ kho. Kiểm tra lịch sử trên máy có mạng.",...inspectPacket(p).lines,p.digest].join("\n"):describe(p);reviewed=p;status("Đối chiếu thông tin với hồ sơ độc lập trước khi ký.");
 });
 bind("sign",async()=>{
   const p=reviewed;check(p&&el("approve").checked);
   const packet=await withKey((seed,hash)=>{
     check(hash===(p.version===5?p.key:p.state.key));
     const digest=p.version===5?(inspectPacket(p),p.digest):build(p).digest,pair=keygenFromSeed(seed);
     try{
       const proof=concatHex([toHex(pair.publicKey),toHex(sign(pair.secretKey,hexToBytes(digest)))]);
       if(p.version===5)verifyPacket(p,proof,verifyInput);else calldata(p,proof);return {p,proof};
     }finally{pair.secretKey.fill(0)}
   });
   save("signed-"+(p.id||p.digest.slice(2,14))+".bmqsig",packet);reset();status("Đã xác minh chữ ký. Chỉ chuyển tệp signed sang máy có ví.");
 });
}else{
 const rpc=(method,...params)=>window.ethereum.request({method,params});
 async function prepare(deadline){
   const chain=Number(await rpc("eth_chainId")),collection=getAddress(el("address").value.trim()),id=el("id").value;
   check([196,1952].includes(chain)&&/^[1-9]\d*$/.test(id));
   const block=await rpc("eth_blockNumber");
   async function call(to,abi,functionName,...args){
     const data=encodeFunctionData({abi,functionName,args});
     return decodeFunctionResult({abi,functionName,data:await rpc("eth_call",{to,data},block)});
   }
   const [owner,state,store]=await call(collection,abi,"vault",BigInt(id));
   const start=BigInt(el("start").value),limit=Number(el("limit").value);
   check(start>=0n&&Number.isInteger(limit)&&limit>=1&&limit<=20);
   const items=(await call(store,vaultAbi,"page",start)).slice(0,limit);
   const history=await call(store,vaultAbi,"history");
   const p=JSON.parse(json({version:4,chain,collection,id,owner,state,store,history,items,deadline}));
   const {r,digest}=build(p);p.digest=await call(collection,abi,"requestDigest",r);
   check(digest===p.digest);return p;
 }
 bind("prepare",async()=>{
   reset();const p=await prepare(now()+3600);el("details").textContent=describe(p);
   save("request-"+p.id+".bmqreq",p);status("Đã xuất yêu cầu, hiệu lực 1 giờ. Chuyển sang máy ngoại tuyến.");
 });
 async function verify(){
   const {p,proof}=JSON.parse(await read("input"));
   const fresh=await prepare(p.deadline);check(json(fresh)===json(p));
   const data=calldata(fresh,proof);return {p:fresh,data};
 }
 bind("review",async()=>{reset();const tx=await verify();el("details").textContent=describe(tx.p);reviewed=tx.data;status("Đã đối chiếu với hợp đồng và kiểm tra chữ ký.");});
 bind("send",async()=>{
   check(reviewed&&el("approve").checked);
   const [from]=await rpc("eth_requestAccounts");
   const {p,data}=await verify();check(data===reviewed&&getAddress(from)===p.owner);
   const tx={from,to:p.collection,data,value:"0x0",chainId:toHex(p.chain)};
   await rpc("eth_call",tx,"latest");check(Number(await rpc("eth_chainId"))===p.chain);
   const hash=await rpc("eth_sendTransaction",tx);
   reset();status("Đã gửi. Kiểm tra biên nhận trong ví trước khi tiếp tục.\n"+hash);
 });
}
