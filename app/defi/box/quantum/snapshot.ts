import {useEffect,useState} from "react";
import {usePublicClient} from "wagmi";
import {zeroAddress,parseAbi,type Address,type PublicClient} from "viem";
import {abi} from "./abi";
import {vaultAbi} from "./vaultAbi";

const metadataAbi=parseAbi(["function tokenURI(uint256 id) view returns (string)"]);
const tags=new Set("svg defs g path text ellipse circle rect use animate animateMotion animateTransform linearGradient radialGradient stop clipPath".split(" "));
const attrs=new Set("xmlns path additive attributeName begin clip-path color cx cy d dur fill fill-opacity font-family font-size font-weight from height href id keyTimes letter-spacing offset opacity r repeatCount rx ry stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-width text-anchor to transform type values viewBox width x x2 y y2".split(" "));
function decode(data:string,prefix:string){
 if(!data.startsWith(prefix)||data.length>131072)throw Error();
 return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(data.slice(prefix.length)),c=>c.charCodeAt(0)));
}
export function metadata(uri:string){
 const raw=decode(uri,"data:application/json;base64,");
 const {image}=JSON.parse(raw);
 const svg=decode(image,"data:image/svg+xml;base64,");
 if(/<\?|<!|\\|\/\*/.test(svg))throw Error();
 const doc=new DOMParser().parseFromString(svg,"image/svg+xml");
 if(doc.documentElement.localName!=="svg"||doc.getElementsByTagName("*").length>1800)throw Error();
 for(const node of Array.from(doc.getElementsByTagName("*"))){
   if(node.namespaceURI!=="http://www.w3.org/2000/svg"||!tags.has(node.tagName))throw Error();
   for(const {name,value} of Array.from(node.attributes)){
     if(!attrs.has(name)||/url\s*\(/i.test(value)&&!/^url\(#[\w-]+\)$/.test(value))throw Error();
     if(name==="href"&&!/^#[\w-]+$/.test(value))throw Error();
     if(name==="attributeName"&&!/^(transform|opacity|r|stroke-dashoffset|cy|cx|y|x|fill-opacity)$/.test(value))throw Error();
   }
 }
 return {raw,image:image as string,svg};
}

export class RetiredChest extends Error { constructor(readonly store:Address){super("Retired chest")} }

export async function readChest(client:PublicClient,address:Address,id:bigint,offset:bigint){
 const block=await client.getBlock({blockTag:"latest"});
 const blockNumber=block.number;
 const base={authorizationList:undefined,address,abi,blockNumber,args:[id] as const};
 const [vault,sender,art]=await Promise.all([
   client.readContract({...base,functionName:"vault"}).catch(async error=>{
     // A missing ERC-721 ID alone does not establish that it was ever minted.
     if(/ERC721NonexistentToken|0x7e273289/i.test(String(error))){
       const store=await client.readContract({...base,functionName:"vaultOf"});
       if(store!==zeroAddress)throw new RetiredChest(store);
     }
     throw error;
   }),
   client.readContract({...base,functionName:"returnAddress"}),
   client.readContract({...base,abi:metadataAbi,functionName:"tokenURI"}).then(metadata).catch(()=>undefined)
 ]);
 const store={authorizationList:undefined,address:vault[2],abi:vaultAbi,blockNumber};
 const [counts,opened]=await Promise.all([
   client.readContract({...store,functionName:"counts"}),
   client.readContract({...store,functionName:"opened"})
 ]);
 const size=BigInt.asUintN(64,counts)+BigInt.asUintN(64,counts>>64n)+(counts>>128n);
 const start=offset<size?offset:0n;
 const page=await client.readContract({...store,functionName:"page",args:[start]});
 return {vault,sender,art,counts,opened,page,start,blockNumber,time:Number(block.timestamp),at:Date.now()};
}
export function useChest(chain:number,collection:Address|undefined,id:string,offset:bigint){
 const client=usePublicClient({chainId:chain});
 const [snapshot,set]=useState<Awaited<ReturnType<typeof readChest>>>();
 const [retired,setRetired]=useState<Address>();
 const [error,fail]=useState(false),[pending,wait]=useState(false),[version,bump]=useState(0);
 useEffect(()=>{
   if(!client||!collection||!id)return;
   let active=true,running=false;
   async function load(){
     if(running)return;
     running=true;wait(true);
     try{
       const data=await readChest(client! as PublicClient,collection!,BigInt(id),offset);
       if(active){setRetired(undefined);set(data);fail(false)}
     }catch(error){if(active){if(error instanceof RetiredChest){setRetired(error.store);set(undefined)}fail(true)}}
     finally{running=false;if(active)wait(false)}
   }
   void load();
   const timer=setInterval(()=>{if(!document.hidden)void load()},30000);
   const focus=()=>{if(!document.hidden)void load()};
   document.addEventListener("visibilitychange",focus);
   return ()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",focus)};
 },[client,collection,id,offset,version]);
 return {snapshot,retired,error,pending,refresh:()=>bump(v=>v+1)};
}
