import {encodeAbiParameters as enc,decodeAbiParameters as dec,getAbiItem,getAddress,keccak256,zeroAddress,zeroHash,concatHex,hexToBytes,type Address,type Hex,type ContractFunctionArgs,type ContractFunctionReturnType} from "viem";
import {abi} from "./abi";

type Args=ContractFunctionArgs<typeof abi,"view","sealDigest">;
type State=ContractFunctionReturnType<typeof abi,"view","vault">[1];
type Req=ContractFunctionArgs<typeof abi,"view","requestDigest">[0];
type Item=Args[2][number];
export type Packet={version:5;chain:number;collection:Address;key:Hex;digest:Hex;body:Hex;kind:"seal"|"execute"|"finalize";items:readonly Item[]};
const u={type:"uint256"} as const,addr={type:"address"} as const,h={type:"bytes32"} as const;
const prefix=[{type:"string"},u,addr] as const;
const [,terms,assets,deadline]=getAbiItem({abi,name:"sealDigest"}).inputs;
const [request]=getAbiItem({abi,name:"requestDigest"}).inputs;
const state=getAbiItem({abi,name:"vault"}).outputs[1];
const sealTypes=[...prefix,addr,u,terms,assets,deadline,u] as const;
const execTypes=[...prefix,request,addr,state,h] as const;
const finalTypes=[...prefix,request,addr,u,h,u] as const;
function check(ok:unknown):asserts ok{if(!ok)throw Error("BMQ_PACKET")}
export const stringify=(x:unknown)=>JSON.stringify(x,(_,v)=>typeof v==="bigint"?String(v):v,2);
export function sealPacket(chain:number,collection:Address,key:Hex,digest:Hex,args:Args,nonce:bigint,fee:bigint):Packet{
 const [creator,t,a,d]=args;
 const body=enc(sealTypes,["BMQ.seal.v3",BigInt(chain),collection,creator,nonce,t,a,d,fee]);
 check(keccak256(body)===digest);
 return {version:5,kind:"seal",chain,collection,key,digest,body,items:[]}
}
export function actionPacket(chain:number,collection:Address,digest:Hex,r:Req,owner:Address,s:State,history:Hex,items:readonly Item[]):Packet{
 const final=r.action===6;
 const body=final?enc(finalTypes,["BMQ.finalize.v1",BigInt(chain),collection,r,owner,s.generation,s.key,s.transfers]):enc(execTypes,["BMQ.request.v4",BigInt(chain),collection,r,owner,s,history]);
 check(keccak256(body)===digest);
 return {version:5,kind:final?"finalize":"execute",chain,collection,key:s.key,digest,body,items}
}
function units(a:Item){return enc([{type:"uint8"},addr,u,u],[a.kind,a.token,a.tokenId,a.amount])}
function item(a:Item){return [a.kind===0?"OKB":a.kind===1?"ERC-20":a.kind===2?"ERC-721":"ERC-1155",getAddress(a.token),"#"+BigInt(a.tokenId),"×",BigInt(a.amount)].join(" ")}
export function inspectPacket(p:Packet){
 check(p?.version===5&&[196,1952].includes(p.chain)&&/^0x[\da-f]{64}$/i.test(p.key)&&p.key!==zeroHash&&getAddress(p.collection)!==zeroAddress);
 check(typeof p.key==="string"&&typeof p.digest==="string");
 check(typeof p.body==="string"&&/^0x[\da-f]+$/i.test(p.body)&&p.body.length<24000&&keccak256(p.body)===p.digest&&Array.isArray(p.items)&&p.items.length<=20);
 const heading=["X Layer "+p.chain,getAddress(p.collection),"ML-DSA "+p.key,"Digest "+p.digest];
 const lines:string[]=[];
 const now=BigInt(Math.floor(Date.now()/1000));
 function validate(domain:string,chain:bigint,collection:Address,d:bigint){
   check(chain===BigInt(p.chain)&&getAddress(collection)===getAddress(p.collection)&&d>now&&d<=now+2592000n);
   heading.push(domain,"UTC "+new Date(Number(d)*1000).toISOString());
 }
 function policy(t:Args[1]){
   check(t.guardian<=3&&t.policy<=2);
   lines.push("Unlock (Unix) "+t.unlock,(t.keyRelease?"KEY RELEASE":"Dual Consent")+" / "+(t.independent?"Independent":"Protected"),"Partner "+t.partner+" · "+t.partnerBps+" bps","Deposits "+["Closed","Owner","Open"][t.policy]);
 }
 if(p.kind==="seal"){
   const v=dec(sealTypes,p.body);
   check(enc(sealTypes,v)===p.body);
   const [domain,chain,collection,creator,nonce,t,a,d,fee]=v;
   check(domain==="BMQ.seal.v3"&&a.length>0&&a.length<=20&&!p.items.length);
   validate(domain,chain,collection,d);policy(t);
   lines.unshift("TẠO RƯƠNG / CREATE","From "+creator+" · nonce "+nonce,"NFT → "+t.recipient,"Fee (wei) "+fee);
   lines.push(...a.map(item));
   return {lines:[...heading,...lines],deadline:d,args:[creator,t,a,d] as Args}
 }
 const final=p.kind==="finalize";
 check(final||p.kind==="execute");
 const v=final?dec(finalTypes,p.body):dec(execTypes,p.body);
 const [domain,chain,collection,r,owner]=v;
 if(final){
   const f=dec(finalTypes,p.body);
   check(enc(finalTypes,f)===p.body&&domain==="BMQ.finalize.v1"&&f[6]===p.key&&r.action===6);
 }else{
   const e=dec(execTypes,p.body);
   check(enc(execTypes,e)===p.body&&domain==="BMQ.request.v4"&&e[5].key===p.key&&r.action!==6);
   policy(e[5].terms);lines.push("Nonce "+e[5].nonce,"History "+e[6])
 }
 validate(domain,chain,collection,r.deadline);
 check(r.id>0n&&r.action<=7);
 const names=["MỞ HẾT / OPEN ALL","RÚT MỤC / WITHDRAW","ĐỔI KHÓA / REKEY","CHUYỂN NFT / TRANSFER","CHUYỂN VÀ ĐỔI KHÓA / HANDOVER","RÚT DƯ / SURPLUS","ĐÓNG NẠP VĨNH VIỄN / FINALIZE","RÚT VÀ ĐỐT NFT / BURN"];
 lines.unshift(names[r.action]+" #"+r.id,"Owner "+owner,"Target "+(r.target===zeroAddress?owner:r.target));
 if(r.action===1||r.action===5){
   check(p.items.length>0);
   const keys=p.items.map(a=>{
     check(Number.isInteger(a.kind)&&a.kind>=0&&a.kind<=3&&BigInt(a.amount)>0n);
     return keccak256(enc([{type:"uint8"},addr,u],[a.kind,a.token,a.tokenId]))
   });
   check(new Set(keys).size===keys.length);
   const aux=r.action===1?enc([{type:"bytes32[]"}],[keys.sort()]):units(p.items[0]);
   check((r.action===1||keys.length===1)&&keccak256(aux)===r.nextKey);
   if(r.action===1)lines.push("FULL positions · số lượng tham khảo");
   lines.push(...p.items.map(item))
 }else{
   check(!p.items.length);
   if(r.action===2||r.action===4)lines.push("NEW KEY "+r.nextKey);
   else check(r.nextKey===zeroHash)
 }
 return {lines:[...heading,...lines],deadline:r.deadline,r}
}
export function verifyPacket(p:Packet,proof:Hex,verify:(bytes:Uint8Array)=>boolean){
 inspectPacket(p);
 check(/^0x[0-9a-f]{10522}$/i.test(proof)&&keccak256(proof.slice(0,3906) as Hex)===p.key.toLowerCase()&&verify(hexToBytes(concatHex([proof,p.digest]))))
}
