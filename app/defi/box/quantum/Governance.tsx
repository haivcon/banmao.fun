"use client";
import {useEffect,useState} from "react";
import {useAccount,useReadContract,usePublicClient,useWriteContract} from "wagmi";
import {isAddress,formatEther,parseEther,parseAbi,zeroAddress,type Address,type PublicClient,type Abi} from "viem";
import {Settings2} from "lucide-react";
import {record,historyKey} from "./history";
import {cue} from "./effects";
import s from "./quantum.module.css";

const core=parseAbi([
 "function governance() view returns (address)","function renderer() view returns (address)",
 "function fallbackRenderer() view returns (address)","function rendererFrozen() view returns (bool)",
 "function pendingRenderer() view returns (address)","function rendererReadyAt() view returns (uint256)",
 "function accruedFees() view returns (uint256)","function withdrawFees(address to)",
 "function scheduleRenderer(address target)","function scheduleFreeze()","function setRenderer(address target)",
 "function cancelRendererChange()","function freezeRenderer()"
]);
const governance=parseAbi([
 "function admin() view returns (address)","function pendingAdmin() view returns (address)",
 "function adminReadyAt() view returns (uint256)","function feesFrozen() view returns (bool)",
 "function freezeReadyAt() view returns (uint256)","function feeReadyAt() view returns (uint256)",
 "function feeCaps() pure returns (uint128[9])","function feeSchedule() view returns (uint128[9],uint128[9])",
 "function scheduleFeeUpdate(uint128[9] amounts)","function executeFeeUpdate()","function cancelFeeUpdate()",
 "function scheduleFeeFreeze()","function freezeFees()","function proposeAdmin(address candidate)",
 "function cancelAdminTransfer()","function acceptAdmin()"
]);
async function read(client:PublicClient,address:Address){
 const {number:blockNumber,timestamp}=await client.getBlock();
 const box={address,abi:core,blockNumber,authorizationList:undefined};
 const [gov,renderer,fallback,frozen,pending,ready,fees]=await Promise.all([
   client.readContract({...box,functionName:"governance"}),client.readContract({...box,functionName:"renderer"}),
   client.readContract({...box,functionName:"fallbackRenderer"}),client.readContract({...box,functionName:"rendererFrozen"}),
   client.readContract({...box,functionName:"pendingRenderer"}),client.readContract({...box,functionName:"rendererReadyAt"}),
   client.readContract({...box,functionName:"accruedFees"})
 ]);
 const control={...box,address:gov,abi:governance};
 const [admin,candidate,acceptAt,locked,freezeAt,feeAt,caps,[current,proposed]]=await Promise.all([
   client.readContract({...control,functionName:"admin"}),client.readContract({...control,functionName:"pendingAdmin"}),
   client.readContract({...control,functionName:"adminReadyAt"}),client.readContract({...control,functionName:"feesFrozen"}),
   client.readContract({...control,functionName:"freezeReadyAt"}),client.readContract({...control,functionName:"feeReadyAt"}),
   client.readContract({...control,functionName:"feeCaps"}),client.readContract({...control,functionName:"feeSchedule"})
 ]);
 return {gov,renderer,fallback,frozen,pending,ready,fees,admin,candidate,acceptAt,locked,freezeAt,feeAt,caps,current,proposed,timestamp};
}
const when=(n:bigint)=>new Date(Number(n)*1000).toLocaleString();
type Text=(en:string,vi:string)=>string;
type Props={chain:number;collection:Address;control:Address;t:Text;lock:(busy:boolean)=>void;busy:boolean};
export default function Governance(props:Props){
 const {chain,collection,control,t}=props;
 const {address,chainId,isConnected}=useAccount();
 const enabled=isConnected&&!!address&&chainId===chain&&address!==zeroAddress;
 const query={enabled,refetchInterval:15000,refetchOnMount:"always" as const};
 const admin=useReadContract({address:control,chainId:chain,abi:governance,functionName:"admin",query});
 const pending=useReadContract({address:control,chainId:chain,abi:governance,functionName:"pendingAdmin",query});
 const [open,toggle]=useState(false);
 if(!enabled||!admin.isSuccess||admin.isRefetchError)return null;
 const owner=address.toLowerCase()===admin.data?.toLowerCase();
 const nominated=pending.isSuccess&&!pending.isRefetchError&&address.toLowerCase()===pending.data?.toLowerCase();
 if(!owner&&!nominated)return null;
 return <details className={s.manage} onToggle={e=>toggle(e.currentTarget.open)}>
   <summary><Settings2 size={16} aria-hidden="true"/> {owner?t("Contract administration","Quản trị hợp đồng"):t("Accept nomination","Nhận quyền quản trị")} · BanmaoBoxQuantum <code>{collection.slice(0,6)}…{collection.slice(-6)}</code></summary>
   {(open||props.busy)&&<Controls key={address+collection+owner} {...props} owner={owner} reload={()=>{void admin.refetch();void pending.refetch()}}/>}
 </details>;
}

function Controls({chain,collection,control,t,lock,busy:blocked,owner,reload}:Props & {owner:boolean;reload:()=>void}){
 const client=usePublicClient({chainId:chain});
 const {address,chainId}=useAccount();
 const {writeContractAsync}=useWriteContract();
 const [info,set]=useState<Awaited<ReturnType<typeof read>>>();
 const [tick,refresh]=useState(0),[error,fail]=useState(false),[busy,wait]=useState(false);
 const [message,note]=useState(""),[rates,edit]=useState<string[]>([]);
 const [recipient,pay]=useState(""),[artist,art]=useState(""),[successor,nominate]=useState("");
 useEffect(()=>{
   if(!client)return;
   let active=true;
   set(undefined);fail(false);
   read(client as PublicClient,collection).then(data=>{if(active){set(data);edit(data.current.map(n=>formatEther(n)))}}).catch(()=>{if(active)fail(true)});
   return ()=>{active=false};
 },[client,collection,tick]);
 const d=info;
 const isAdmin=owner&&address?.toLowerCase()===d?.admin.toLowerCase()&&chainId===chain;
 const canAccept=!owner&&address?.toLowerCase()===d?.candidate.toLowerCase()&&chainId===chain;
 const matches=d&&d.gov.toLowerCase()===control.toLowerCase()&&(isAdmin||canAccept);
 async function send(onBox:boolean,fn:string,values:unknown[]=[],details=""){
   if(!d||!matches||!client||!address||blocked||busy||!(fn==="acceptAdmin"?canAccept:isAdmin))return;
   const target=onBox?collection:d.gov;
   try{
     wait(true);lock(true);note("");
     const frozen=fn==="freezeFees"||fn==="freezeRenderer";
     const review=[fn,collection,"X Layer "+chain,target,details,t("Review the wallet request before confirming.","Kiểm tra lại yêu cầu trong ví trước khi xác nhận.")].join("\n");
     if(frozen?window.prompt(review+"\n"+t("Permanent. Type FREEZE","Vĩnh viễn. Nhập FREEZE"))!=="FREEZE":!window.confirm(review))return;
     const current=await read(client as PublicClient,collection);
     const fingerprint=({timestamp,...state}:typeof current)=>JSON.stringify(state,(_,v)=>typeof v==="bigint"?String(v):v);
     if(fingerprint(current)!==fingerprint(d)){note(t("State changed. Review again.","Dữ liệu đã đổi. Hãy kiểm tra lại."));reload();refresh(n=>n+1);return}
     const {request}=await client.simulateContract({address:target,abi:(onBox?core:governance) as Abi,functionName:fn,args:values,account:address});
     const hash=await writeContractAsync({...request,chainId:chain});note(hash);
     const receipt=await client.waitForTransactionReceipt({hash});
     record(historyKey(chain,collection,address),{action:fn,hash:receipt.transactionHash||hash,start:Date.now(),block:String(receipt.blockNumber),status:receipt.status});
     if(receipt.status==="success"&&receipt.transactionHash===hash)void cue("ok");
     note(receipt.status+" · "+hash);reload();refresh(n=>n+1);
   }catch{note(t("Check wallet, role, values and delay.","Kiểm tra ví, quyền, giá trị và thời gian chờ."))}
   finally{wait(false);lock(false)}
 }
 function action(label:string,fn:string,box=false,ready=true,params:unknown[]=[],description=""){
   return <button disabled={!ready} onClick={()=>send(box,fn,params,description)}>{label}</button>
 }
 function valid(v:string){try{return isAddress(v)&&![zeroAddress,collection,control].some(a=>a.toLowerCase()===v.toLowerCase())}catch{return false}}
 const amounts=rates.map(v=>/^\d{1,5}(\.\d{1,18})?$/.test(v)?parseEther(v):-1n);
 return <fieldset disabled={busy||blocked} className={s.controls}>
   <p>X Layer · {chain} · {collection}</p>
   <button onClick={()=>{reload();refresh(n=>n+1)}}>{t("Refresh governance","Đồng bộ quản trị")}</button>
   {error&&<p role="alert">{t("Read failed","Không đọc được hợp đồng")}</p>}
   {!d&&!error&&<p>{t("Reading contract…","Đang đọc hợp đồng…")}</p>}
   {d&&!matches&&<p role="alert">{t("Check contract and wallet permissions.","Kiểm tra lại hợp đồng và quyền của ví.")}</p>}
   {matches&&d&&isAdmin&&<>
   <div className={s.balance}><span>{t("Available fees","Phí có thể rút")}</span><strong>{formatEther(d.fees)} OKB</strong></div>
   <p>{t("Withdraw all creation fees from this collection immediately. The recipient must accept OKB. Chest assets and partner balances stay in their vaults.","Rút ngay toàn bộ phí tạo rương của hợp đồng này. Ví nhận phải nhận được OKB. Tài sản trong rương và phần của đối tác vẫn nằm trong vault.")}</p>
   <label>{t("Fee recipient","Ví nhận phí")}<input placeholder="0x…" autoComplete="off" value={recipient} onChange={e=>pay(e.target.value.trim())}/></label>
   {recipient&&!valid(recipient)&&<p role="alert">{t("Enter a valid recipient wallet.","Nhập địa chỉ ví nhận hợp lệ.")}</p>}
   <div className={s.choices}><button onClick={()=>pay(d.admin)}>{t("Use admin wallet","Dùng ví admin")}</button>
   {action(t("Withdraw all fees","Rút toàn bộ phí"),"withdrawFees",true,d.fees>0n&&valid(recipient),[recipient],formatEther(d.fees)+" OKB → "+recipient)}</div>
   <p>Admin · {d.admin}<br/>Governance · {d.gov}</p>
   <details><summary>Renderer · {d.frozen?t("Frozen","Đã đóng băng"):t("Mutable","Có thể đổi")}</summary>
   <p>Renderer · {d.renderer}<br/>Fallback · {d.fallback}</p>
   <p>{t("The renderer generates NFT artwork and metadata. Schedule a compatible contract, then apply it after 48 hours. Restoring the original immediately cancels any pending renderer proposal.","Renderer tạo ảnh và metadata NFT. Hẹn đổi sang hợp đồng tương thích, sau 48 giờ bấm áp dụng. Khôi phục bản gốc có hiệu lực ngay và hủy đề xuất renderer đang chờ.")}</p>
   {!d.frozen&&<p>{t("Freezing takes a second transaction after 48 hours and permanently disables changes and restoration.","Đóng băng cần xác nhận lần hai sau 48 giờ và khóa vĩnh viễn cả đổi lẫn khôi phục renderer.")}</p>}
   {d.pending!==zeroAddress&&<p>{d.pending===d.renderer?t("Freeze","Đóng băng"):d.pending} · {when(d.ready)}</p>}
   {isAdmin&&!d.frozen&&<>
   {d.pending===zeroAddress?<><label>Renderer<input value={artist} onChange={e=>art(e.target.value.trim())}/></label>
   {action(t("Schedule renderer","Hẹn đổi renderer"),"scheduleRenderer",true,valid(artist)&&![d.renderer,d.fallback].some(a=>a.toLowerCase()===artist.toLowerCase()),[artist],artist)}
   {action(t("Schedule freeze","Hẹn đóng băng hình ảnh"),"scheduleFreeze",true)}</>:<>
   {action(t("Cancel proposal","Hủy đề xuất"),"cancelRendererChange",true)}
   {d.pending===d.renderer?action(t("Freeze renderer","Đóng băng renderer"),"freezeRenderer",true,d.timestamp>=d.ready,[],d.renderer):action(t("Apply renderer","Đổi renderer"),"setRenderer",true,d.timestamp>=d.ready,[d.pending],d.pending)}</>}
   {d.renderer!==d.fallback&&action(t("Restore fallback now","Khôi phục ngay bản dự phòng"),"setRenderer",true,true,[d.fallback],d.fallback)}
   </>}
   </details>
   <details><summary>{t("Creation fees","Phí tạo rương")} · OKB {d.locked&&t("· Frozen","· Đã đóng băng")}</summary>
   <p>{t("The nine rates apply to new chests only. Enter OKB up to the cap shown for each level. Schedule all nine together, then refresh and apply after 48 hours. Cancel before execution to discard a proposal.","Chín mức phí chỉ áp dụng cho rương mới. Nhập OKB theo giới hạn từng cấp. Hẹn cả 9 mức cùng lúc, sau 48 giờ đồng bộ và áp dụng. Có thể hủy trước khi thực thi.")}</p>
   <p>{t("Confirming a fee freeze after 48 hours permanently locks these rates. Withdrawals remain available.","Xác nhận đóng băng sau 48 giờ sẽ cố định biểu phí vĩnh viễn. Admin vẫn rút được phí.")}</p>
   <div className={s.fees}>{d.current.map((n,i)=><label key={i}>Lv.{i+1} · {formatEther(n)}{d.feeAt>0n?" → "+formatEther(d.proposed[i]):""}
   {isAdmin&&!d.locked&&!d.feeAt&&!d.freezeAt&&<><input inputMode="decimal" value={rates[i]} onChange={e=>edit(rates.map((r,j)=>i===j?e.target.value:r))}/><small>{t("Max","Tối đa")} {formatEther(d.caps[i])}</small></>}</label>)}</div>
   {(d.feeAt||d.freezeAt)>0n&&<p>{d.freezeAt?t("Freeze fees","Đóng băng phí"):t("Apply fees","Áp dụng phí")} · {when(d.feeAt||d.freezeAt)}</p>}
   {isAdmin&&!d.locked&&<div className={s.choices}>{d.feeAt||d.freezeAt?<>{action(t("Cancel","Hủy đề xuất"),"cancelFeeUpdate")}
   {d.feeAt?action(t("Apply fees","Áp dụng phí"),"executeFeeUpdate",false,d.timestamp>=d.feeAt,[],d.proposed.map(n=>formatEther(n)).join(" / ")):action(t("Freeze fees","Đóng băng phí"),"freezeFees",false,d.timestamp>=d.freezeAt)}</>:<>
   {action(t("Schedule fees","Hẹn đổi phí"),"scheduleFeeUpdate",false,amounts.length===9&&amounts.some((n,i)=>n!==d.current[i])&&amounts.every((n,i)=>n>=0n&&n<=d.caps[i]),[amounts],rates.join(" / ")+" OKB")}
   {action(t("Schedule fee freeze","Hẹn đóng băng phí"),"scheduleFeeFreeze")}</>}</div>}
   </details>
   <details><summary>{t("Transfer administration","Bàn giao quản trị")}</summary>
   <p>{t("Nominate a wallet you control or trust. It must accept after 48 hours. You may cancel until acceptance. The new admin controls fees, withdrawals and artwork. Pending fee and renderer proposals are cleared.","Đề cử ví tin cậy. Sau 48 giờ ví đó phải tự nhận quyền. Bạn có thể hủy trước khi ví nhận quyền. Admin mới có quyền quản lý phí, rút phí và đổi hình ảnh. Các đề xuất phí và renderer đang chờ sẽ bị hủy.")}</p>
   {d.candidate===zeroAddress?<><label>{t("Successor","Ví kế nhiệm")}<input value={successor} onChange={e=>nominate(e.target.value.trim())}/></label>{action(t("Nominate","Đề cử"),"proposeAdmin",false,valid(successor)&&successor.toLowerCase()!==d.admin.toLowerCase(),[successor],successor)}</>:action(t("Cancel transfer","Hủy bàn giao"),"cancelAdminTransfer")}
   {d.candidate!==zeroAddress&&<p>{d.candidate} · {when(d.acceptAt)}</p>}
   </details></>}
   {matches&&d&&canAccept&&<>
   {d.candidate!==zeroAddress&&<p>{d.candidate} · {when(d.acceptAt)}</p>}
   {action(t("Accept administration","Nhận quyền quản trị"),"acceptAdmin",false,d.timestamp>=d.acceptAt,[],t("Pending proposals will be cleared.","Các đề xuất đang chờ sẽ bị hủy."))}
   </>}
   <p role="status">{message}</p>
 </fieldset>;
}
