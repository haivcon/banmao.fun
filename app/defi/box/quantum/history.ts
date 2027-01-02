import {parseAbiItem,zeroAddress,type PublicClient} from "viem";
import type {Address,Hex} from "viem";
export type Entry={hash:Hex;action:string;start:number;status:"success"|"reverted"|"replaced";block:string;token?:string};
export function historyKey(chain:number,collection?:Address,wallet?:Address){
  return ["quantum.history.v1",chain,collection,wallet].join(":").toLowerCase();
}
export function getEntries(storage:string):Entry[]{
  try{
    const entries=JSON.parse(window.localStorage.getItem(storage)||"[]");
    if(!Array.isArray(entries))return [];
    return entries.filter(x=>x&&/^0x[\da-f]{64}$/i.test(x.hash)&&typeof x.action==="string"&&Number.isFinite(x.start)
      &&typeof x.block==="string"&&["success","reverted","replaced"].includes(x.status)&&(!x.token||typeof x.token==="string")).slice(0,100);
  }catch{return []}
}
export function record(storage:string,item:Entry){
  try{
    if(!/^0x[\da-f]{64}$/i.test(item.hash))return;
    const items=getEntries(storage).filter(x=>x.hash!==item.hash);
    window.localStorage.setItem(storage,JSON.stringify([item,...items].slice(0,100)));
  }catch{/* A receipt remains usable when device storage is disabled. */}
}

export type EventRow={block:bigint;index:number;hash:Hex;token:string;kind:number};
const transfer=parseAbiItem("event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)");
const deposit=parseAbiItem("event Deposited(uint256 indexed id,address indexed payer)");
const sealed=parseAbiItem("event Sealed(uint256 indexed id,address indexed creator,address indexed recipient,bytes32 key)");
export async function readEvents(client:Pick<PublicClient,"getLogs">,address:Address,wallet:Address,fromBlock:bigint,toBlock:bigint){
  const range={address,fromBlock,toBlock,strict:true} as const;
  const [incoming,outgoing,paid,gifts]=await Promise.all([
    client.getLogs({...range,event:transfer,args:{to:wallet}}),
    client.getLogs({...range,event:transfer,args:{from:wallet}}),
    client.getLogs({...range,event:deposit,args:{payer:wallet}}),
    client.getLogs({...range,event:sealed,args:{creator:wallet}})
  ]);
  const result=new Map<string,EventRow>();
  function add(log:{transactionHash:Hex;logIndex:number;blockNumber:bigint},token:bigint,kind:number){
    result.set(log.transactionHash+log.logIndex,{block:log.blockNumber,index:log.logIndex,hash:log.transactionHash,token:String(token),kind});
  }
  for(const log of outgoing)add(log,log.args.tokenId,log.args.to===zeroAddress?3:2);
  for(const log of incoming)add(log,log.args.tokenId,log.args.from===zeroAddress?0:1);
  for(const log of paid)add(log,log.args.id,4);
  for(const log of gifts)if(log.args.recipient.toLowerCase()!==wallet.toLowerCase())add(log,log.args.id,5);
  return [...result.values()].sort((a,b)=>Number(b.block-a.block)||b.index-a.index);
}
