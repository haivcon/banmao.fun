"use client";

import {useEffect,useState} from "react";
import {parseAbi,decodeFunctionData,formatEther,formatUnits,erc20Abi,erc721Abi,parseEventLogs,zeroAddress,type Address,type Hex,type PublicClient,type TransactionReceipt} from "viem";
import {useReadContract} from "wagmi";
import {CheckCircle2,Clock3,Copy,ExternalLink,FileDown,Printer,TriangleAlert} from "lucide-react";
import {abi} from "./abi";
import {metadata} from "./snapshot";
import {label,type Asset} from "./Assets";
import s from "./quantum.module.css";

type Text=(en:string,vi:string)=>string;
export type Ticket={effect?:import("./effects").Cue;token?:string;hash:Hex;action:string;start:number;receipt?:TransactionReceipt;unknown?:boolean;replaced?:boolean};
const root="https://web3.okx.com/vi/explorer/x-layer/evm/";
function okb(v:bigint){return formatEther(v)+" OKB"}
export function CopyValue({value,t}:{value:string;t:Text}){
 const [result,set]=useState("");
 return <span className={s.copyLine}><code>{value}</code><button type="button" title={t("Copy","Sao chép")} aria-label={t("Copy ","Sao chép ")+value} onClick={async()=>{
   try{await navigator.clipboard.writeText(value);set("✓")}catch{set(t("Select manually","Chọn thủ công"))}
   setTimeout(()=>set(""),2100)
 }}>{result||<Copy size={15}/>}</button></span>
}

export function AssetReview({asset:a,chain,t,owner,spender}:{asset:Asset;chain:number;t:Text;owner?:Address;spender?:Address}){
 const opts={chainId:chain,address:a.token};
 const enabled=a.kind===1;
 const decimals=useReadContract({...opts,abi:erc20Abi,functionName:"decimals",query:{enabled}}).data;
 const symbol=useReadContract({...opts,abi:erc20Abi,functionName:"symbol",query:{enabled:a.kind===1||a.kind===2}}).data;
 const check=!!owner&&!!spender&&a.kind!==0;
 const query={enabled:check,refetchInterval:12000};
 const allowance=useReadContract({...opts,abi:erc20Abi,functionName:"allowance",args:[owner??zeroAddress,spender??zeroAddress],query:{...query,enabled:check&&enabled}}).data;
 const all=useReadContract({...opts,abi:erc721Abi,functionName:"isApprovedForAll",args:[owner??zeroAddress,spender??zeroAddress],query:{...query,enabled:check&&a.kind>=2}}).data;
 const single=useReadContract({...opts,abi:erc721Abi,functionName:"getApproved",args:[a.tokenId],query:{...query,enabled:check&&a.kind===2}}).data;
 const allowed=enabled?allowance!==undefined&&allowance>=a.amount:all||a.kind===2&&single?.toLowerCase()===spender?.toLowerCase();
 return <div className={s.assetReview}><b>{["OKB","ERC-20","ERC-721","ERC-1155"][a.kind]} {symbol?.slice(0,20)} {a.kind>=2?"#"+a.tokenId:""}</b>
 <strong>{a.kind===0?okb(a.amount):enabled&&decimals!==undefined?formatUnits(a.amount,decimals):String(a.amount)}</strong>
 {a.kind!==0&&<div><CopyValue value={a.token} t={t}/> <a target="_blank" rel="noreferrer" href={root+"address/"+a.token}>Explorer ↗</a>
 {enabled&&<span> · {t("Raw","Đơn vị gốc")} {String(a.amount)}</span>}
 {check&&<span> · {allowed?t("Approved","Đã cấp quyền"):t("Check approval","Kiểm tra quyền chi")}</span>}</div>}</div>
}

type Props={ticket:Ticket;chain:number;collection:Address;client:PublicClient;t:Text;retry:()=>void;close:()=>void;open:(id:string)=>void};
export function Confirmation({ticket,chain,client,collection,t,retry,close,open}:Props){
 const {receipt:r,hash,start,action,unknown,replaced}=ticket;
 const [seconds,tick]=useState(0),[version,reload]=useState(0);
 const [extra,set]=useState<{time?:string;assets?:readonly Asset[];value?:bigint;vault?:Address;image?:string;unlock?:string;recipient?:string;tokenId?:string;guardian?:string;release?:boolean;independent?:boolean;partner?:string;shareBps?:number;loaded?:boolean}>({});
 const success=r?.status==="success"&&!replaced;
 const logs=r?.logs.filter(x=>x.address.toLowerCase()===collection.toLowerCase())??[];
 const seal=success?parseEventLogs({abi,logs,eventName:"Sealed"})[0]?.args:undefined;
 const fee=success?parseEventLogs({abi,logs,eventName:"SealFeePaid"})[0]?.args.amount:undefined;
 const burned=success?parseEventLogs({abi:erc721Abi,logs,eventName:"Transfer"}).find(e=>e.args.to===zeroAddress)?.args.tokenId:undefined;
 const id=burned?.toString()||seal?.id.toString()||extra.tokenId;
 const gas=r?.gasUsed!=null&&r.effectiveGasPrice!=null?r.gasUsed*r.effectiveGasPrice:undefined;
 useEffect(()=>{
   if(r)return;
   const update=()=>tick(Math.max(0,Math.floor((Date.now()-start)/1000)));
   update();const timer=setInterval(update,1000);return()=>clearInterval(timer)
 },[r,start]);
 useEffect(()=>{
   if(!r)return;
   let active=true;
   const patch=(v:typeof extra)=>{if(active)set(old=>({...old,...v}))};
   async function enrich(){
     try{
       void client.getBlock({blockNumber:r!.blockNumber}).then(b=>patch({time:new Date(Number(b.timestamp)*1000).toISOString()})).catch(()=>{});
       if(burned!==undefined)return;
       const tx=await client.getTransaction({hash});
       patch({value:tx.value});
       if(tx.to?.toLowerCase()!==collection.toLowerCase()||!success)return;
       const call=decodeFunctionData({abi,data:tx.input});
       let token=seal?.id;
       if(call.functionName==="seal"){
         const [terms,assets]=call.args;
         patch({assets,guardian:["Personal","Gift","Shared","Legacy"][terms.guardian],release:terms.keyRelease,independent:terms.independent,partner:terms.partner===zeroAddress?undefined:terms.partner,shareBps:terms.partnerBps,unlock:terms.unlock?String(terms.unlock):"0",recipient:terms.recipient})
       }else if(call.functionName==="deposit"){token=call.args[0];patch({assets:call.args[2]})}
       else if(call.functionName==="execute")token=call.args[0].id;
       else if(call.functionName==="safeTransferFrom")token=call.args[2];
       else if(typeof call.args?.[0]==="bigint")token=call.args[0];
       if(!token)return;
       patch({tokenId:String(token)});
       const base={authorizationList:undefined,address:collection,abi,args:[token] as const,blockNumber:r!.blockNumber};
       await Promise.allSettled([
        client.readContract({...base,functionName:"vault"}).then(v=>patch({vault:v[2]})),
        client.readContract({...base,abi:parseAbi(["function tokenURI(uint256) view returns(string)"]),functionName:"tokenURI"}).then(uri=>patch({image:metadata(uri).image}))
       ]);
     }catch{/* The receipt remains authoritative if enrichment fails. */}
     finally{patch({loaded:true})}
   }
   void enrich();return()=>{active=false}
 },[r,hash,client,collection,version,success,seal?.id,burned]);
 const status=burned!==undefined?t("BURNED · NFT permanently destroyed","BURNED · Đã đốt NFT vĩnh viễn"):replaced?t("Transaction replaced","Giao dịch gốc đã bị thay thế"):success?t("Confirmed on chain","Blockchain đã xác nhận"):r?t("Transaction reverted","Giao dịch thất bại"):unknown?t("Confirmation unknown","Chưa xác định kết quả"):t("Waiting for confirmation","Đang chờ blockchain xác nhận");
 const link=root+"tx/"+hash;
 const nftUrl=id?"https://web3.okx.com/nft/asset/xlayer/"+collection.toLowerCase()+"/"+id:"";
 const date=extra.unlock?extra.unlock==="0"?t("Immediate","Ngay lập tức"):Number(extra.unlock)<8640000000000?new Date(Number(extra.unlock)*1000).toLocaleString():extra.unlock+" Unix":undefined;
 const fields=[
 [t("Purpose","Mục đích"),extra.guardian],
 [t("Opening","Quyền mở"),extra.release===undefined?undefined:extra.release?"Key Release":"Dual Consent"],
 [t("Transfer","Chuyển NFT"),extra.independent===undefined?undefined:extra.independent?"Independent":"Protected"],
 [t("Partner","Đối tác"),extra.partner],[t("Partner share","Tỷ lệ đối tác"),extra.shareBps?extra.shareBps/100+"%":undefined],
 [t("Transaction","Mã giao dịch"),hash],["Block",r?.blockNumber?.toString()],[t("Timestamp","Thời điểm"),extra.time],
 [t("Sender","Ví gửi"),r?.from],[t("Contract called","Hợp đồng được gọi"),r?.to],[t("NFT collection","Hợp đồng NFT"),collection],
 [t("Recipient","Ví nhận NFT"),seal?.recipient??extra.recipient],["Vault",extra.vault],["ML-DSA-65",seal?.key],[t("Unlock","Mở từ"),date],
 [t("Gas used","Gas đã dùng"),r?.gasUsed?.toString()],[t("Gas price","Giá gas"),r?.effectiveGasPrice!=null?r.effectiveGasPrice+" wei":undefined],
 [t("Creation fee","Phí tạo"),fee!=null?okb(fee):undefined],
 [t("Deposited","OKB vào rương"),success&&extra.assets?okb(extra.assets.find(a=>a.kind===0)?.amount??0n):undefined],
 [t("Gas cost","Phí gas"),gas!=null?okb(gas):undefined],
 [t("Value sent + gas","OKB gửi đi + gas"),gas!=null&&extra.value!=null&&!replaced?okb((success?extra.value:0n)+gas):undefined]
 ];
 function save(){
   const data={chain,collection,hash,action,status:replaced?"replaced":r?.status,replaced,block:r?.blockNumber,from:r?.from,to:r?.to,gasUsed:r?.gasUsed,gasPrice:r?.effectiveGasPrice,gasCostWei:gas,feeWei:fee,id,keyFingerprint:seal?.key,...extra,image:undefined,explorer:link};
   const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data,(_,x)=>typeof x==="bigint"?String(x):x,2)],{type:"application/json"}));a.download="Quantum-"+hash+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 return <section className={s.receipt} data-state={success?"ok":r?"failed":"pending"} tabIndex={-1} id="quantum-receipt">
 {success&&ticket.effect&&<div className={s.reward} aria-hidden="true" data-effect={ticket.effect}>
   <i/><i/><i/><i/><i/><i/><i/><i/><i/>
 </div>}
 <div className={s.receiptTitle}>{success?<CheckCircle2/>:unknown||r?<TriangleAlert/>:<Clock3/>}<div><small>X Layer · {chain} / {action}</small><h2 role="status">{status}{id?" · #"+id:""}</h2></div></div>
 {!r&&<p>{seconds}s · {t("Keep this hash. Do not resend while pending.","Giữ lại mã giao dịch. Đừng gửi lại khi chưa rõ kết quả.")}</p>}
 {replaced&&<p>{t("Check the replacement hash below before retrying.","Kiểm tra giao dịch thay thế bên dưới trước khi thử lại.")}</p>}
 <div className={s.paper}>
 {extra.image&&<img src={extra.image} alt={"BanmaoBoxQuantum #"+id}/>}
 <dl>{fields.map(([name,v])=>v?<div key={name}><dt>{name}</dt><dd>{v.startsWith("0x")?<CopyValue value={v} t={t}/>:v}</dd></div>:null)}</dl></div>
 {extra.assets&&<h3>{t("Assets in this transaction","Tài sản trong giao dịch này")}</h3>}
 {extra.assets?.map(a=><AssetReview key={label(a)} asset={a} chain={chain} t={t}/>)}
 {r&&burned===undefined&&(!extra.loaded||extra.value===undefined||id&&!extra.image)&&<p>{!extra.loaded?t("Reading transaction details…","Đang đọc chi tiết giao dịch…"):t("Some details or artwork are unavailable. Receipt status is unchanged.","Chưa đọc đủ dữ liệu hoặc hình ảnh. Kết quả giao dịch vẫn giữ nguyên.")}</p>}
 <div className={s.choices}>
 <a href={link} target="_blank" rel="noreferrer">OKX Explorer <ExternalLink size={14}/></a>
 {unknown&&<button onClick={retry}>{t("Check again","Kiểm tra lại")}</button>}
 {r&&<><button onClick={()=>reload(version+1)}>{t("Reload details","Tải lại chi tiết")}</button>
 <button onClick={save}><FileDown size={15}/> JSON</button><button onClick={()=>window.print()}><Printer size={15}/> {t("Print / PDF","In / PDF")}</button>
 {id&&extra.vault&&<><button onClick={()=>open(id)}>{t("View chest","Xem rương")}</button><a href={nftUrl} target="_blank" rel="noreferrer">OKX NFT ↗</a><span>{t("Share NFT","Chia sẻ NFT")}</span><CopyValue value={nftUrl} t={t}/></>}
 <button onClick={close}>{t("Close receipt","Đóng biên nhận")}</button></>}
 </div></section>
}
