"use client";

import {ArrowDownToLine,LockKeyholeOpen,ArrowUpFromLine,KeyRound,Send,Search,ShieldCheck,ChevronRight,RefreshCw} from "lucide-react";
import {useEffect,useState,useRef} from "react";
import {useAccount,useSignMessage,useReadContract,usePublicClient,useWriteContract} from "wagmi";
import {parseEventLogs,parseAbi,isAddress,concatHex,encodeAbiParameters,erc721Abi,erc20Abi,formatUnits,getAddress,hexToBytes,keccak256,toHex,zeroAddress,zeroHash,type Address,type Hex} from "viem";
import {actionPacket,sealPacket,stringify,inspectPacket,verifyPacket,type Packet} from "./packet";
import {ConnectButton} from "../../../components/wallet/WalletConnection";
import {newFile,unlockFile} from "./key";
import {Fields,DepositRows,Partner,batch,emptyRow,label,parseRow,position,type Asset} from "./Assets";
import {mainnet} from "./deployment";
import {vaultAbi} from "./vaultAbi";
import {cue,type Cue} from "./effects";
import {historyKey,record} from "./history";
import Overview,{Gallery,EmptyChoices} from "./Overview";
import {abi} from "./abi";
import {chest,guardianReceipt,tierDays} from "./chest";
import {FileKey2} from "lucide-react";
import {Confirmation,CopyValue,AssetReview,type Ticket} from "./Confirmation";
import s from "./quantum.module.css";

type Text=(en:string,vn:string)=>string;
function Countdown({until,t,blockTime}:{until:number;t:Text;blockTime:number}){
  const [now,setNow]=useState(blockTime);
  useEffect(()=>{
    const start=performance.now();setNow(blockTime);
    const timer=setInterval(()=>setNow(blockTime+Math.floor((performance.now()-start)/1000)),1000);
    return ()=>clearInterval(timer);
  },[blockTime]);
  const left=Math.max(0,until-now);
  const clock=[3600,60,1].map(unit=>String(Math.floor(left/unit)%(unit===3600?24:60)).padStart(2,"0")).join(":");
  return <p>{t("Local time","Giờ thiết bị")} · {new Date(until*1000).toLocaleString()}<br/>
    {t("Estimated time left","Ước tính còn lại")} · {Math.floor(left/86400)} {t("days","ngày")} {clock}</p>;
}
type KeyInput={file:File|null;password:string};
const empty:KeyInput={file:null,password:""};
function download(text:string,name:string) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type:"application/octet-stream"}));
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

async function sign(input:KeyInput,digest:Hex) {
  if(!input.file || input.file.size>2048) throw Error();
  const sdk=await import("xlayer-pqc/ml-dsa");
  const {seed,hash}=await unlockFile(await input.file.text(),input.password);
  try {
    const {publicKey,secretKey}=sdk.keygenFromSeed(seed);
    try {
      const message=hexToBytes(digest);
      const sig=sdk.sign(secretKey,message);
      if(!sdk.verify(publicKey,message,sig)) throw Error();
      return {hash,proof:concatHex([toHex(publicKey),toHex(sig)])};
    } finally {secretKey.fill(0)}
  } finally {seed.fill(0)}
}

function KeyFields({t,value,change,title}:{t:Text;value:KeyInput;change:(v:KeyInput)=>void;title:string}){
  const [error,note]=useState("");
  function pick(file?:File){
    if(!file)return;
    if((file.name&&!/\.bmq$/i.test(file.name))||file.size===0||file.size>2048){
      change(empty);note(t("Select a valid .bmq file up to 2 KB.","Chọn tệp .bmq hợp lệ, tối đa 2 KB."));return
    }
    note("");change({file,password:""})
  }
  return <div><label className={s.drop} onDragOver={e=>e.preventDefault()} onDrop={e=>{
    e.preventDefault();if(!e.currentTarget.querySelector("input")?.matches(":disabled"))pick(e.dataTransfer.files[0])
  }}>
    <FileKey2 aria-hidden="true"/><strong>{title}</strong>
    <span>{value.file?(value.file.name||".bmq")+" · "+value.file.size+" B":t("Click here or drop your .bmq file","Bấm để chọn hoặc kéo tệp .bmq vào đây")}</span>
    <input type="file" accept=".bmq" onChange={e=>{pick(e.currentTarget.files?.[0]);e.currentTarget.value=""}}/>
  </label>
  {error&&<p role="alert">{error}</p>}
  {value.file&&<button type="button" onClick={()=>change(empty)}>{t("Remove file","Bỏ tệp")}</button>}
  <label>{t("File password","Mật khẩu tệp")}<input type="password" autoComplete="off" value={value.password} onChange={e=>change({...value,password:e.target.value})}/></label></div>;
}

export default function Workbench({onCount,onSelected,quick=false,view,go,step,setStep,t,chain,collection,release,independent,guardian,sample=false,lookup=0,remote=false,onBusy}:{onCount?:(n:bigint|undefined)=>void;onSelected?:(chosen:boolean)=>void;quick?:boolean;view:number;go:(v:number)=>void;step:number;setStep:(n:number)=>void;onBusy:(value:boolean)=>void;t:Text;chain:number;collection?:Address;release:boolean;independent:boolean;guardian:number;sample?:boolean;lookup?:number;remote?:boolean}){
  const [guide,teach]=useState(0);
  const [reveal,showPassword]=useState(false);
  const [search,setSearch]=useState("");
  const {address,chainId}=useAccount();
  const client=usePublicClient({chainId:chain});
  const {writeContractAsync}=useWriteContract();
  const {signMessageAsync}=useSignMessage();
  const [sender,setSender]=useState<Address>(zeroAddress);
  const [extra,setExtra]=useState(emptyRow);
  const [found,setFound]=useState<Asset>();
  const [storeAddress,setStoreAddress]=useState<Address>();
  const [finalizeIdentity,setFinalizeIdentity]=useState("");
  const [opened,setOpened]=useState(false);
  const [partnerProof,setPartnerProof]=useState("");
  const [retireId,setRetireId]=useState("");
  const [keyRelease,setKeyRelease]=useState(false);
  const [policy,setPolicy]=useState(0);
  const [page,setPage]=useState<readonly Asset[]>([]);
  const [offset,setOffset]=useState(0n),[size,setSize]=useState(0n);
  const [chosen,setChosen]=useState<Asset[]>([]);
  const [publicFunding,setPublicFunding]=useState(false);
  const [closed,setClosed]=useState(true);
  const [chestOwner,setChestOwner]=useState<Address>(zeroAddress);
  const policies=[t("Sealed · no additions","Niêm phong · không nạp thêm"),t("Owner deposits","Chỉ chủ rương nạp"),t("Open contributions","Mọi người cùng nạp")];
  const [key,setKey]=useState(empty),[next,setNext]=useState(empty);
  const [verified,verify]=useState<Hex>();
  const [keyRoute,route]=useState<"new"|"import"|"remote">("new");
  const [repeat,setRepeat]=useState("");
  const [expected,expect]=useState("");
  const [lastId,setLastId]=useState("");
  const [blockTime,setBlockTime]=useState(0);
  const [anchor,clock]=useState<{time:number;start:number}>();
  const chainNow=()=>anchor?anchor.time+Math.floor((performance.now()-anchor.start)/1000):Math.floor(Date.now()/1000);
  useEffect(()=>{
    if(!client||!collection)return;
    let live=true;
    async function syncClock(){
      try{
        const block=await client!.getBlock();
        if(live)clock({time:Number(block.timestamp),start:performance.now()});
      }catch{/* The transaction path checks block time again before signing. */}
    }
    void syncClock();
    const timer=setInterval(syncClock,60000);
    return ()=>{live=false;clearInterval(timer)};
  },[client,collection]);
  const [password,setPassword]=useState(""), [created,setCreated]=useState("");
  const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const [celebration,setCelebration]=useState<number|null>(null);
  const op=view;
  const [id,setId]=useState(""),[target,setTarget]=useState("");
  const [creator,setCreator]=useState(address??"");
  const [rows,setRows]=useState([emptyRow]);
  const [unlock,setUnlock]=useState(""),[partner,setPartner]=useState(""),[bps,setBps]=useState("0");
  const [expires,setExpires]=useState(()=>Math.floor(Date.now()/1000)+3600);
  const [proof,setProof]=useState(""),[acceptance,setAcceptance]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [detail,setDetail]=useState(""),[owned,setOwned]=useState<{ids:readonly bigint[];count:bigint;start:bigint}>();
  const [unlockAt,setUnlockAt]=useState(0);

  const [contractSender,setContractSender]=useState(false);
  const [returnChecked,setReturnChecked]=useState(false);
  const [extraOKB,setExtraOKB]=useState(0n);
  const [matured,setMatured]=useState(false);
  const [reviewedNonce,setReviewedNonce]=useState<bigint>();
  const [independentMove,setIndependentMove]=useState(false);
  const payoutAction=op===0||op===1||op===9||op===14;
  const isOwner=address?.toLowerCase()===chestOwner.toLowerCase();
  const depositBlocked=op===7&&(closed||(!isOwner&&(!publicFunding||sender!==zeroAddress)));
  const invalidPayout=payoutAction&&!!target&&(!isAddress(target)||target===zeroAddress||target.toLowerCase()===storeAddress?.toLowerCase()||target.toLowerCase()===collection?.toLowerCase());
  const create=op===-1;
  const live=!!collection && !!client;
  const unlockSeconds=unlock?Math.floor(Date.parse(unlock)/1000):0;
  const {data:quote,isError:feeError}=useReadContract({
    address:collection,abi,functionName:"quoteFee",chainId:chain,args:[BigInt(unlockSeconds||0)],
    query:{enabled:create&&live,refetchInterval:30000}
  });
  const fee=live&&!feeError?quote?.[1]:undefined;
  const level=quote?.[0];
  useEffect(()=>{if(create){setConfirmed(false);setProof("")}},[create,fee,level,unlock,collection,chain]);
  const {data:router}=useReadContract({address:collection,abi,chainId:chain,functionName:"vaultFactory",query:{enabled:live}});
  const isMainnetCollection=chain===196&&collection===mainnet.BanmaoBoxQuantum;
  const mismatch=chain===196&&!!router&&router.toLowerCase()!==mainnet.QuantumVaultFactory.toLowerCase();
  const [fromId,setFrom]=useState(""),[toId,setTo]=useState("");
  const {data:admin}=useReadContract({address:collection,abi,chainId:chain,functionName:"rendererAdmin",query:{enabled:isMainnetCollection}});
  const spender=mismatch?undefined:router;
  const partnerText=["BanmaoBoxQuantum partner",chain,collection,creator,target,partner,bps].join(" / ");
  const canSend=live && !!address && chain===chainId;
  const external=create&&keyRoute==="remote";
  const keyOK=external?/^0x[0-9a-fA-F]{64}$/.test(expected):!!verified;
  const termsOK=isAddress(creator)&&creator!==zeroAddress&&isAddress(target)&&target!==zeroAddress&&(!partner?Number(bps)===0:isAddress(partner)&&partner!==zeroAddress&&Number.isInteger(Number(bps))&&Number(bps)>0&&Number(bps)<10000);
  const ready=canSend && confirmed && (create?keyOK&&termsOK&&address?.toLowerCase()===creator.toLowerCase():!!detail);
  const [ticket,showTicket]=useState<Ticket>();
  const [sealed,setSealed]=useState(false);
  const [phase,setPhase]=useState("");
  const [estimate,quoteGas]=useState<bigint>();
  const [localProof,markLocal]=useState("");
  const [ack,acknowledge]=useState(false);
  const pending=!!ticket&&!ticket.receipt;
  const [burnStep,advanceBurn]=useState(0);
  const [burnNow,tickBurn]=useState(0);
  const [burnedId,setBurnedId]=useState("");
  const [ackSurplus,acknowledgeSurplus]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const dashboard=view===-2||view===15;
  const retiring=view===14;
  const burnBlocked=!detail||!isOwner||!opened||!closed||!matured||size>20n||offset!==0n||invalidPayout;
  const burnApproved=confirmed&&retireId===id&&ackSurplus&&!!id;
  const burnExpired=burnNow>=expires;
  const [checkedProof,markChecked]=useState("");
  const burnSigned=!!proof&&(proof===localProof||proof===checkedProof);
  const canReviewBurn=retiring&&!burnBlocked&&canSend&&ackSurplus;
  const burnReason=!live?t("No configured collection.","Chưa kết nối hợp đồng."):
    !detail?t("Check the chest ID.","Kiểm tra ID rương."):
    !isOwner?t("Connect the NFT owner's wallet.","Kết nối ví chủ NFT."):
    !canSend?t("Switch to X Layer.","Chuyển ví sang X Layer."):
    !opened?t("Withdraw at least one position.","Cần rút ít nhất một mục trước."):
    !matured?t("Reload after unlock.","Tải lại sau hạn mở."):
    size>20n?t("Withdraw in batches until 20 or fewer remain.","Rút theo lô đến khi còn tối đa 20 mục."):
    !closed?t("Close deposits first.","Cần đóng nạp trước."):
    invalidPayout?t("Check the payout wallet.","Kiểm tra ví nhận."):
    !ackSurplus?t("Confirm you checked for unlisted tokens.","Xác nhận đã kiểm tra token gửi nhầm."):"";
  function restartBurn(){
    reset();setBurnedId("");advanceBurn(0);setRetireId("");acknowledgeSurplus(false);setKey(empty);verify(undefined);
  }
  function startSigning(){
    reset();setRetireId("");setExpires(chainNow()+900);tickBurn(chainNow());advanceBurn(1);
  }
  useEffect(()=>{
    if(!retiring)return;
    restartBurn();
  },[view,id]);
  useEffect(()=>{
    if(!retiring||burnStep===0)return;
    const timer=setInterval(()=>tickBurn(chainNow()),1000);
    return ()=>clearInterval(timer);
  },[retiring,burnStep,anchor]);
  useEffect(()=>{
    if(!retiring||!burnSigned||burnStep!==1)return;
    setKey(empty);setConfirmed(false);setRetireId("");advanceBurn(2);
  },[retiring,burnSigned,burnStep]);
  useEffect(()=>{
    if(!retiring||pending||burnedId)return;
    const node=dialog.current;
    if(node&&!node.open){if(node.showModal)node.showModal();else node.setAttribute("open","")}
    if(node)node.scrollTop=0;
    return ()=>{if(node?.open)node.close?.()};
  },[retiring,pending,burnedId,burnStep]);
  async function closeForBurn(){
    if(!client||!collection||!address||!canSend||!isOwner||closed||!detail)return;
    if(!window.confirm(t("Permanently close deposits for NFT #","Đóng nạp vĩnh viễn cho NFT #")+id+"?"))return;
    setPhase(t("Confirm closing deposits in the wallet","Xác nhận đóng nạp trong ví"));
    const {request}=await client.simulateContract({address:collection,abi,functionName:"closeDeposits",account:address,args:[BigInt(id)]});
    const receipt=await track(entry(await writeContractAsync({...request,chainId:chain}),t("Close deposits","Đóng nạp"),"ok",id));
    if(receipt.status!=="success")throw Error("reverted");
    restartBurn();await inspect();
    setMessage("");
  }

  const storage=["quantum-pending",chain,collection,address].join(":").toLowerCase();
  function revealReceipt(){
    setTimeout(()=>document.getElementById("quantum-receipt")?.focus(),0)
  }
  function persist(record:Ticket){
    showTicket(record);
    try{
      if(record.receipt){if(JSON.parse(window.localStorage.getItem(storage)||"null")?.hash===record.hash)window.localStorage.removeItem(storage)}
      else window.localStorage.setItem(storage,JSON.stringify({hash:record.hash,start:record.start,action:record.action,replaced:record.replaced}))
    }catch{/* Storage can be unavailable in private browsing. */}
  }
  async function track(entry:Ticket,restored=false){
    if(!client)throw Error();
    let current={...entry,unknown:false};
    persist(current);revealReceipt();
    try{
      const receipt=await client.waitForTransactionReceipt({hash:entry.hash,timeout:restored?20000:90000,onReplaced:change=>{
        current={...current,hash:change.transaction.hash,replaced:change.reason!=="repriced"};
        persist(current)
      }});
      if(restored&&receipt.from?.toLowerCase()!==address?.toLowerCase())throw Error();
      persist({...current,hash:receipt.transactionHash||current.hash,receipt});revealReceipt();
      if(receipt.from?.toLowerCase()===address?.toLowerCase()&&address&&collection){
        const created=parseEventLogs({abi,logs:receipt.logs.filter(x=>x.address.toLowerCase()===collection.toLowerCase()),eventName:"Sealed"})[0]?.args.id;
        record(historyKey(chain,collection,address),{hash:receipt.transactionHash||current.hash,start:current.start,
          action:current.action,block:String(receipt.blockNumber),status:current.replaced?"replaced":receipt.status,
          token:created?.toString()??current.token});
      }
      if(current.replaced)throw Error("REPLACED");
      if(receipt.status==="success"&&!restored)void cue(current.effect??"ok");
      return receipt
    }catch(error){
      if(current.replaced&&error instanceof Error&&error.message==="REPLACED")throw error;
      persist({...current,unknown:true});throw Error("PENDING")
    }
  }
  useEffect(()=>{
    if(!client||!collection||!address)return;
    try{
      const entry=JSON.parse(window.localStorage.getItem(storage)||"null");
      if(/^0x[a-f0-9]{64}$/i.test(entry?.hash)&&Number.isFinite(entry.start)){
        showTicket({hash:entry.hash,start:entry.start,replaced:entry.replaced===true,action:t("Recovered transaction","Giao dịch đã lưu"),unknown:true});
      }
    }catch{/* Ignore invalid local data. */}
  },[storage,!!client]);
  function entry(hash:Hex,action:string,effect:Cue="ok",token?:string){return {hash,action,start:Date.now(),effect,token}}
  function explain(error:unknown){
    const reason=error instanceof Error?error.message:String(error);
    if(/PENDING/.test(reason))return t("Check the saved hash before retrying.","Kiểm tra mã giao dịch đã lưu trước khi thử lại.");
    if(/REPLACED/.test(reason))return t("Transaction replaced.","Giao dịch đã bị thay thế.");
    if(/User rejected|user denied|4001/i.test(reason))return t("Wallet request cancelled.","Bạn đã từ chối yêu cầu trong ví.");
    if(/insufficient funds|exceeds balance/i.test(reason))return t("Check the asset balance and OKB for fees and gas.","Kiểm tra số dư tài sản và OKB cho phí tạo, gas.");
    if(/allowance|insufficientapproval|not approved/i.test(reason))return t("Check token approval and amount.","Kiểm tra quyền chi và số lượng token.");
    if(/Invalid key file|SyntaxError|JSON|FORMAT/i.test(reason)||error instanceof SyntaxError)return t("Invalid or damaged .bmq file.","Tệp .bmq sai định dạng hoặc đã hỏng.");
    if(reason.includes("BMQ_PACKET"))return t("Wrong request, signature, key, expiry or chain state. Export a fresh request.","Yêu cầu, khóa, thời hạn, chữ ký hoặc trạng thái rương không khớp. Xuất lại yêu cầu.");
    if(reason.startsWith("EXPIRY "))return t("Set signature expiry to Unix ","Đặt hạn ký theo giây Unix bằng ")+reason.slice(7);
    if(reason==="WRONG_KEY")return t("Choose the current .bmq for this NFT.","Khóa không khớp. Chọn tệp .bmq hiện tại của NFT này.");
    if((error instanceof Error&&error.name==="OperationError")||/OperationError/i.test(String(error)))return t("Cannot decrypt. Check the password and file.","Không giải mã được. Kiểm tra mật khẩu và tệp.");
    if(/reverted|execution revert/i.test(reason))return t("Contract rejected the request. Check the terms and balances.","Hợp đồng từ chối yêu cầu. Kiểm tra điều khoản và số dư.");
    if(/network|fetch|timeout|rpc/i.test(reason))return t("RPC unavailable. Check your network.","Không kết nối được RPC. Kiểm tra mạng.");
    return t("Check the file, password, terms and wallet.","Kiểm tra tệp, mật khẩu, điều khoản và ví.")
  }
  const [separate,chooseSeparate]=useState(false);

  const [reviewedPacket,reviewPacket]=useState<Packet>();
  const [centerInfo,setCenterInfo]=useState<string[]>([]);
  const [centerOK,acceptCenter]=useState(false);
  const [centerKey,chooseCenterKey]=useState(empty);
  const [centerProof,setCenterProof]=useState<Hex>();
  async function verifyLive(p:Packet){
    if(!client||!collection||chain!==p.chain||getAddress(p.collection)!==getAddress(collection))throw Error("BMQ_PACKET");
    const info=inspectPacket(p);
    const block=await client.getBlock();
    const base={authorizationList:undefined,address:collection,abi,blockNumber:block.number};
    if(info.deadline<=block.timestamp||info.deadline>block.timestamp+2592000n)throw Error("BMQ_PACKET");
    if(info.args){
      const digest=await client.readContract({...base,functionName:"sealDigest",args:info.args});
      if(digest!==p.digest||await used(p.key))throw Error("BMQ_PACKET");
    }else if(info.r){
      const digest=await client.readContract({...base,functionName:"requestDigest",args:[info.r]});
      if(digest!==p.digest)throw Error("BMQ_PACKET");
    }else throw Error("BMQ_PACKET");
    return info
  }
  async function loadPacket(f:File){
    if(!f.size||f.size>65536)throw Error("BMQ_PACKET");
    const raw=JSON.parse(await f.text());
    const p:Packet=raw.p??raw;
    const info=await verifyLive(p);
    const signature:Hex|undefined=raw.proof;
    if(signature!==undefined)verifyPacket(p,signature,(await import("xlayer-pqc/ml-dsa")).verifyInput);
    return {p,signature,info}
  }
  async function centerLoad(f:File){
    reviewPacket(undefined);setCenterProof(undefined);setCenterInfo([]);acceptCenter(false);chooseCenterKey(empty);
    const {p,signature,info}=await loadPacket(f);
    setCenterInfo(info.lines);reviewPacket(p);setCenterProof(signature);
  }
  async function centerSign(){
    const p=reviewedPacket;
    if(!p||!centerOK)throw Error("BMQ_PACKET");
    await verifyLive(p);
    const signed=await sign(centerKey,p.digest);
    if(signed.hash!==p.key)throw Error("WRONG_KEY");
    verifyPacket(p,signed.proof,(await import("xlayer-pqc/ml-dsa")).verifyInput);
    chooseCenterKey(empty);setCenterProof(signed.proof);
    savePacket(p,signed.proof);
  }
  function savePacket(p:Packet,signature?:Hex){
    const info=inspectPacket(p);
    const stem=info.r?String(info.r.id)+"-"+info.r.action:"Seal";
    download(stringify(signature?{p,proof:signature}:p),"BanmaoBoxQuantum-"+stem+"-"+p.digest.slice(2,12)+(signature?".bmqsig":".bmqreq"));
    setMessage(signature?t("Signed file exported. Send privately to the intended wallet.","Đã xuất chữ ký. Chỉ trao riêng cho người gửi giao dịch."):t("Request exported. Keep the exact deadline.","Đã xuất yêu cầu. Giữ nguyên hạn ký."))
  }
  async function importProof(file:File){
    markChecked("");setProof("");markLocal("");
    const {p,signature,info}=await loadPacket(file);
    if(!signature)throw Error("BMQ_PACKET");
    if(Number(info.deadline)!==expires)throw Error("EXPIRY "+info.deadline);
    await act(false,false,"check",{p,signature});
  }
  function acceptProof(digest:Hex,fingerprint:Hex,signature:Hex,packet?:Packet){
    if(packet&&(packet.digest!==digest||packet.key!==fingerprint))throw Error("BMQ_PACKET");
    void cue("verify");markChecked(signature);setProof(signature);setMessage(t("Signature matches current terms.","Chữ ký hợp lệ với điều khoản hiện tại."))
  }
  function reset(){markChecked("");setConfirmed(false);acknowledge(false);quoteGas(undefined);markLocal("");setProof("");setAcceptance("");setMessage("");setCelebration(null)}
  useEffect(()=>{chooseSeparate(false);reviewPacket(undefined);chooseCenterKey(empty);setCenterProof(undefined);acceptCenter(false)},[view]);
  useEffect(()=>{reset();setChosen([]);setFound(undefined);setIndependentMove(false);setDetail("");setSender(zeroAddress);setTarget("");setNext(empty);setKey(empty);setPassword("");setCreated("");setRepeat("");verify(undefined);expect("");route("new");showPassword(false);setSealed(false);if(view===-1){setRows([emptyRow]);setPartner("");setBps("0");setPolicy(0);setUnlock("");setPartnerProof("");setCreator(address??"")}},[view]);
  useEffect(()=>{onCount?.(owned?.count)},[owned?.count,onCount]);
  useEffect(()=>{onSelected?.(!!id)},[id,onSelected]);
  useEffect(()=>{if(create)setTarget(guardian===0&&address?address:"")},[create,guardian]);
  useEffect(()=>{
    if(!create||!address)return;
    setCreator(value=>value||address);
    if(guardian===0)setTarget(value=>value||address);
  },[create,guardian,address]);
  useEffect(()=>{if(create)changeRoute(remote?"remote":"new")},[create,guardian,remote]);
  useEffect(()=>{if(lookup){setId("");setSearch("");document.getElementById("chest-id")?.focus({preventScroll:true})}},[lookup]);
  useEffect(()=>{if(dashboard&&live&&address&&!id&&!sample)void list().catch(()=>setMessage(t("Unable to load chests. Retry.","Không tải được rương. Vui lòng thử lại.")))},[view,live,address,id,sample,collection]);
  useEffect(()=>{setReturnChecked(false);setRetireId("");setDetail("");reset()},[id,view,chain,address,collection]);
  useEffect(()=>{reset()},[guardian,release,independent]);
  // Refresh the selected chest on entry, never while the user is typing a new ID.
  useEffect(()=>{
    if(((view>=0&&view<=9)||view===13||view===14)&&live&&/^[1-9]\d{0,75}$/.test(id))void run(()=>inspect());
  },[view]);
  async function run(task:()=>Promise<void>){
    if(busy)return;
    setBusy(true);onBusy(true);setMessage("");
    try{await task()}catch(error){setMessage(explain(error))}
    finally{setPhase("");setBusy(false);onBusy(false)}
  }
  function changeRoute(v:typeof keyRoute){
    if(v===keyRoute)return;
    reset();route(v);setCreated("");setKey(empty);verify(undefined);setPassword("");setRepeat("");expect("");
  }
  async function used(hash:Hex){
    if(collection&&!client)throw Error("RPC unavailable");
    if(!client||!collection)return false;
    return client.readContract({authorizationList:undefined,address:collection,abi:parseAbi(["function usedKeys(bytes32) view returns (bool)"]),functionName:"usedKeys",args:[hash]});
  }
  async function generate(){
    if(password!==repeat)return;
    setPhase(t("Encrypting backup…","Đang mã hóa tệp…"));setCreated("");reset();verify(undefined);setKey(empty);setRepeat("");
    const text=await newFile(password);
    const hash=JSON.parse(text).hash;
    download(text,"BanmaoBoxQuantum-"+hash.slice(2,14)+".bmq");
    setCreated(hash);setPassword("");
    setMessage(t("Reopen the downloaded file below to verify it.","Nhập lại tệp vừa tải để kiểm tra."));
    setTimeout(()=>document.getElementById("quantum-restore")?.scrollIntoView?.({block:"center"}),0);
  }
  async function check(){
    verify(undefined);setPhase(t("Testing backup…","Đang kiểm tra tệp…"));
    const {hash}=await sign(key,keccak256(toHex("BMQ.local.backup.check")));
    if((create||view===10)&&created&&hash!==created){setMessage(t("Different backup. Choose the file just downloaded.","Sai tệp. Hãy chọn đúng tệp vừa tải."));return}
    if(create&&await used(hash)){setMessage(t("Already used. Create a fresh key.","Khóa đã dùng. Hãy tạo khóa mới."));return}
    if(!create && view!==10 && collection && client){
      const [,state]=await client.readContract({authorizationList:undefined,address:collection,abi,functionName:"vault",args:[BigInt(id)]});
      if(state.key!==hash) throw Error("WRONG_KEY");
    }
    void cue("verify");verify(hash);
    setMessage(t("ML-DSA-65 verified locally · ","Đã kiểm tra chữ ký ML-DSA-65 trên thiết bị · ")+hash);
  }
  async function inspect(start=0n){
    if(!collection||!client) return;
    reset();setDetail("");
    const {number:blockNumber,timestamp}=await client.getBlock();
    const [owner,state,store]=await client.readContract({authorizationList:undefined,address:collection,abi,functionName:"vault",args:[BigInt(id)],blockNumber});
    const previous=await client.readContract({authorizationList:undefined,address:collection,abi,functionName:"returnAddress",args:[BigInt(id)],blockNumber});
    setSender(previous);setReturnChecked(false);
    setBlockTime(Number(timestamp));setMatured(timestamp>=state.terms.unlock);
    setContractSender(op===5&&previous!==zeroAddress&&!!(await client.getCode({address:previous,blockNumber})));
    const source={address:store,abi:vaultAbi,authorizationList:undefined,blockNumber};
    if(op===14)setExtraOKB(await client.readContract({...source,functionName:"surplus",args:[{kind:0,token:zeroAddress,tokenId:0n,amount:0n}]}));
    const [total,inventory,history,wasOpened]=await Promise.all([
      client.readContract({...source,functionName:"size"}),
      client.readContract({...source,functionName:"page",args:[start]}),
      client.readContract({...source,functionName:"history"}),
      client.readContract({...source,functionName:"opened"}),
    ]);
    if(!detail||reviewedNonce!==state.nonce)setChosen([]);
    setStoreAddress(store);setFound(undefined);
    setPublicFunding(state.terms.policy===2);setClosed(state.depositsClosed);setChestOwner(owner);
    setFinalizeIdentity([owner,state.key,state.generation,state.transfers].join("/"));
    setOpened(wasOpened);setRetireId("");setKeyRelease(state.terms.keyRelease);setOffset(start);setPage(inventory);setSize(total);
    const term=state.terms;
    setUnlockAt(Number(term.unlock));
    setReviewedNonce(state.nonce);
    setIndependentMove(term.independent);
    setDetail([t("Owner ","Chủ NFT ")+owner,
      t("Guardian · ","Banmao · ")+[t("Personal","Cá nhân"),t("Gift","Tặng quà"),t("Shared","Đồng quản lý"),t("Legacy","Kế thừa")][term.guardian],
      (term.keyRelease?"Key Release":"Dual Consent")+" / "+(term.independent?"Independent":"Protected"),
      t("Unlock ","Mở từ ")+(term.unlock?(term.unlock>8640000000000n?String(term.unlock)+" Unix":new Date(Number(term.unlock)*1000).toISOString()):"—"),
      t("Key generation ","Đời khóa ")+state.generation+" · "+state.key,
      t("Transfers ","Lượt chuyển ")+state.transfers,
      term.partnerBps?term.partner+" · "+term.partnerBps/100+"%":t("Owner receives 100%","Chủ NFT nhận 100%"),
      "Vault · "+store, state.depositsClosed?policies[0]:policies[term.policy],
      t("Inventory history · ","Lịch sử kho · ")+history].join("\n"));
  }
  async function list(start=0n){
    if(!collection||!client||!address) return;
    const {number:blockNumber}=await client.getBlock();
    const read={address:collection,abi,blockNumber,authorizationList:undefined};
    const count=await client.readContract({...read,functionName:"balanceOf",args:[address]});
    if(start>=count)start=0n;
    const ids=await Promise.all(Array.from({length:Math.min(20,Number(count-start))},(_,i)=>
      client.readContract({...read,functionName:"tokenOfOwnerByIndex",args:[address,start+BigInt(i)]})));
    setOwned({count,start,ids});
  }
  async function done(hash:Hex,partnerClaim=false){
    setPhase(t("Waiting for blockchain confirmation","Đang chờ blockchain xác nhận"));
    const effect:Cue=create?"seal":op===7?"deposit":op===0||op===1?"open":op===14?"burn":"ok";
    const receipt=await track(entry(hash,partnerClaim?t("Partner payout","Nhận phần đối tác"):create?t("Create chest","Tạo rương"):options[op>=13?op-3:op],effect,create||partnerClaim?undefined:id));
    reset();setDetail("");setOwned(undefined);
    if(receipt.status==="success"&&!partnerClaim){
      if(create){
        for(const log of receipt.logs){
          if(log.address.toLowerCase()!==collection?.toLowerCase())continue;
          const topics=(log as {topics?:Hex[]}).topics;
          if(topics?.[0]===keccak256(toHex("Sealed(uint256,address,address,bytes32)"))&&topics[1]){
            const minted=String(BigInt(topics[1]));
            setId(minted);setLastId(minted);setCelebration(-1);setSealed(true);
          }
        }
        route("new");setCreated("");setKey(empty);verify(undefined);expect("");setPassword("");setRepeat("");
      }else if(op!==14&&id){
        setLastId(id);
      }else if(op===14){
        setLastId("");
        const burned=parseEventLogs({abi:erc721Abi,logs:receipt.logs.filter(x=>x.address.toLowerCase()===collection?.toLowerCase()),eventName:"Transfer"})
          .some(e=>e.args.tokenId===BigInt(id)&&e.args.to===zeroAddress);
        if(burned)setBurnedId(id);
        else {restartBurn();setMessage(t("Burn event missing. Verify the receipt before retrying.","Chưa thấy sự kiện đốt. Kiểm tra biên nhận trước khi thử lại."))}
      }
    }
    if(retiring&&receipt.status!=="success"){restartBurn();setMessage(t("Burn reverted. Refresh and review.","Giao dịch đốt thất bại. Kiểm tra lại rương."))}
    if(!partnerClaim&&receipt.status==="success"&&!create){
      setNext(empty);setKey(empty);setCreated("");verify(undefined);setChosen([]);setFound(undefined);
      if(op!==14)await inspect().catch(()=>setDetail(""));
    }
    if(!partnerClaim && receipt.status==="success" && (op===0 || op===1 || op===2)) setCelebration(op);
    setMessage((receipt.status==="success"?t("Confirmed ","Đã xác nhận "):t("Reverted ","Giao dịch thất bại "))+hash);
  }
  async function approve(i:number,revoke:boolean){
    if(!spender||!canSend||!client) return;
    const row=rows[i];
    const base={account:address,chain:client.chain,address:getAddress(row.token),chainId:chain};
    const hash=row.kind===3
      ?await writeContractAsync({...base,abi:erc721Abi,functionName:"setApprovalForAll",args:[spender,!revoke]})
      :row.kind===2?await writeContractAsync({...base,abi:erc721Abi,functionName:"approve",args:[revoke?zeroAddress:spender,parseRow(row).tokenId]})
      :await writeContractAsync({...base,abi:erc20Abi,functionName:"approve",args:[spender,revoke?0n:parseRow(row).amount]});
    const result=await track(entry(hash,revoke?t("Revoke approval","Thu hồi quyền chi"):t("Approve asset","Cấp quyền chi")));
    if(result.status!=="success")throw Error();
    setMessage(hash);
  }
  async function act(send:boolean,receive=false,mode:"normal"|"request"|"export"|"check"="normal",imported?:{p:Packet;signature:Hex}){
    const signature=imported?.signature??(proof as Hex);
    setPhase(send?t("Checking terms · confirm in wallet when prompted","Đang kiểm tra · xác nhận trong ví khi có yêu cầu"):t("Signing locally…","Đang ký trên thiết bị…"));
    if(!collection||!client||(!retiring&&!confirmed)) return;
    const base={address:collection,abi};
    if(!Number.isSafeInteger(expires))return setMessage(t("Invalid signature expiry.","Hạn chữ ký không hợp lệ."));
    const deadline=BigInt(expires);
    const block=await client.getBlock();
    if(!noProof&&(deadline<=block.timestamp || deadline>block.timestamp+2592000n)){
      setMessage(t("Expiry must be in the next 30 days.","Hạn ký phải trong 30 ngày tới."));return;
    }
    if(create){
      const terms={recipient:getAddress(target),unlock:unlock?BigInt(Math.floor(Date.parse(unlock)/1000)):0n,keyRelease:release,independent,partner:partner?getAddress(partner):zeroAddress,partnerBps:Number(bps),guardian,policy};
      if(partner && partnerProof && !await client.verifyMessage({address:terms.partner,message:partnerText,signature:partnerProof as Hex})){
        setMessage(t("Invalid partner signature.","Chữ ký đối tác không hợp lệ."));return;
      }
      const {assets,principal}=batch(rows);
      const [currentLevel,currentFee]=await client.readContract({authorizationList:undefined,...base,functionName:"quoteFee",args:[terms.unlock],blockNumber:block.number});
      if(fee!==currentFee||level!==currentLevel){
        reset();
        setMessage(t("Fee changed. Refresh and sign again.","Phí đã thay đổi. Hãy tải lại và ký lại."));
        return;
      }
      const digest=await client.readContract({authorizationList:undefined,...base,functionName:"sealDigest",args:[getAddress(creator),terms,assets,deadline],blockNumber:block.number});
      if(!keyOK||!termsOK)return;
      const fingerprint=(external?expected.toLowerCase():verified) as Hex;
      if(mode==="request"||mode==="export"){
        const nonce=await client.readContract({authorizationList:undefined,address:collection,abi:parseAbi(["function creationNonce(address) view returns(uint256)"]),functionName:"creationNonce",args:[getAddress(creator)],blockNumber:block.number});
        const packet=sealPacket(chain,collection,fingerprint,digest,[getAddress(creator),terms,assets,deadline],nonce,currentFee);
        if(mode==="export")verifyPacket(packet,signature,(await import("xlayer-pqc/ml-dsa")).verifyInput);
        savePacket(packet,mode==="export"?signature:undefined);return
      }
      if(!send&&mode!=="check"){
        if(external)return;
        const local=await sign(key,digest);
        if(local.hash!==verified)throw Error();
        setProof(local.proof);markLocal(local.proof);void cue("verify");return;
      }
      if(!/^0x[0-9a-f]{10522}$/i.test(signature)||keccak256(signature.slice(0,3906) as Hex)!==fingerprint){
        setMessage(t("Signature does not match the verified key.","Chữ ký không khớp mã khóa đã xác nhận."));return;
      }
      if(await used(fingerprint as Hex)){setMessage(t("Key already in use.","Khóa đã được dùng."));return}
      const sdk=await import("xlayer-pqc/ml-dsa");
      if(!sdk.verifyInput(hexToBytes(concatHex([signature as Hex,digest])))){
        setMessage(t("Sign the current terms again.","Ký lại đúng thông tin và hạn ký hiện tại."));return;
      if(mode==="check"){acceptProof(digest,fingerprint,signature,imported?.p);return}
      }
      const {request}=await client.simulateContract({...base,account:address,functionName:"seal",value:currentFee+principal,args:[terms,assets,deadline,proof as Hex]});
      setPhase(t("Waiting for wallet confirmation","Chờ xác nhận trong ví"));
      return done(await writeContractAsync({...request,chainId:chain}));
    }
    if(!detail) throw Error();
    const [ownerNow,current,vaultAddress]=await client.readContract({authorizationList:undefined,...base,functionName:"vault",args:[BigInt(id)],blockNumber:block.number});
    if(invalidPayout||depositBlocked||(op===13&&sender!==zeroAddress))throw Error();
    if(send&&payoutAction&&target&&address?.toLowerCase()!==ownerNow.toLowerCase()) throw Error();
    if(op===14){
      if(!canReviewBurn||!storeAddress||vaultAddress.toLowerCase()!==storeAddress.toLowerCase()||
        ownerNow.toLowerCase()!==address?.toLowerCase()||(send&&(!burnApproved||!burnSigned)))throw Error();
      const latestSize=await client.readContract({authorizationList:undefined,address:storeAddress,abi:vaultAbi,functionName:"size",blockNumber:block.number});
      if(latestSize!==size){restartBurn();setDetail("");setMessage(t("Inventory changed. Refresh.","Danh mục đã đổi. Kiểm tra lại."));return}
      const currentExtra=await client.readContract({authorizationList:undefined,address:storeAddress,abi:vaultAbi,functionName:"surplus",args:[{kind:0,token:zeroAddress,tokenId:0n,amount:0n}],blockNumber:block.number});
      if(currentExtra!==extraOKB){restartBurn();setDetail("");setMessage(t("Surplus changed. Reload.","Phần dư đã đổi. Tải lại rương."));return}
    }
    if(op===13?current.depositsClosed||[ownerNow,current.key,current.generation,current.transfers].join("/")!==finalizeIdentity:current.nonce!==reviewedNonce){
      if(retiring)restartBurn();else reset();setDetail("");
      setMessage(t("Chest changed. Read and confirm the terms again.","Rương đã thay đổi. Hãy đọc và xác nhận lại điều khoản."));
      return;
    }
    if(op===7||op===8){
      if(!send||closed)throw Error();
      const wallet={...base,chainId:chain,chain:client.chain,account:address};
      if(op===8)return done(await writeContractAsync({...wallet,functionName:"closeDeposits",args:[BigInt(id)]}));
      const {assets,principal}=batch(rows);
      return done(await writeContractAsync({...wallet,functionName:"deposit",args:[BigInt(id),chestOwner,assets],value:principal}));
    }
    if(op===5||op===6){
      if(!send||sender===zeroAddress) throw Error();
      if(op===5&&await client.getCode({address:sender})&&(!contractSender||!returnChecked)){
        setContractSender(true);setMessage(t("Verify contract return first.","Kiểm tra địa chỉ hợp đồng nhận lại trước."));return;
      }
      const args=[BigInt(id),current.nonce] as const;
      const wallet={...base,account:address,chain:client.chain,chainId:chain};
      return done(op===5
        ? await writeContractAsync({...wallet,functionName:"returnToSender",args:[args[0],sender,args[1]]})
        : await writeContractAsync({...wallet,functionName:"keepPermanently",args}));
    }
    if(op===3 && independentMove && send){
      return done(await writeContractAsync({...base,chainId:chain,account:address,chain:client.chain,functionName:"safeTransferFrom",args:[address!,getAddress(target),BigInt(id)]}));
    }
    if(op===4&&!receive&&!/^0x[0-9a-f]{10524,}$/i.test(acceptance)) throw Error();
    if(op===1&&(!chosen.length||chosen.length>20))throw Error();
    if(op===9&&(!found||!found.amount))throw Error();
    if(op===9&&found&&storeAddress){
      const available=await client.readContract({authorizationList:undefined,address:storeAddress,abi:vaultAbi,functionName:"surplus",args:[found],blockNumber:block.number});
      if(found.amount>available)throw Error();
    }
    const selection=op===9&&found?encodeAbiParameters([{type:"uint8"},{type:"address"},{type:"uint256"},{type:"uint256"}],[found.kind,found.token,found.tokenId,found.amount]):encodeAbiParameters([{type:"bytes32[]"}],[chosen.map(position).sort()]);
    const nextKey=op===1||op===9?keccak256(selection):op===4&&!receive?keccak256(acceptance.slice(0,3906) as Hex):op===2||receive?(await sign(next,keccak256(toHex("BMQ.new.key.check")))).hash:zeroHash;
    if(op===2||receive){
      if(created&&created!==nextKey){setMessage(t("Select the new backup you just saved.","Chọn đúng tệp khóa mới vừa lưu."));return}
      if(await used(nextKey)){setMessage(t("The replacement key must be unused.","Khóa thay thế phải là khóa chưa dùng."));return}
    }
    const r={action:op===13?6:op===14?7:op===9?5:op,id:BigInt(id),target:op===3||op===4||(payoutAction&&target)?getAddress(target):zeroAddress,nextKey,deadline};
    if(receive){
      if(op!==4||!address||getAddress(address)!==r.target||!canSend) throw Error();
      const query={authorizationList:undefined,...base,args:[r] as const,blockNumber:block.number};
      const accept=await client.readContract({...query,functionName:"acceptanceDigest"});
      const message=await client.readContract({...query,functionName:"handoverMessage"});
      const fresh=await sign(next,accept);
      const consent=await signMessageAsync({account:address,message});
      setAcceptance(concatHex([fresh.proof,consent]));
      setProof("");
      return;
    }
    const digest=await client.readContract({authorizationList:undefined,...base,functionName:"requestDigest",args:[r],blockNumber:block.number});
    if(mode==="request"||mode==="export"){
      const history=op===13?zeroHash:await client.readContract({authorizationList:undefined,address:vaultAddress,abi:vaultAbi,functionName:"history",blockNumber:block.number});
      const packet=actionPacket(chain,collection,digest,r,ownerNow,current,history,op===1?chosen:op===9&&found?[found]:[]);
      if(op===2){
        const accept=await client.readContract({authorizationList:undefined,...base,functionName:"acceptanceDigest",args:[r],blockNumber:block.number});
        setAcceptance((await sign(next,accept)).proof)
      }
      if(mode==="export")verifyPacket(packet,signature,(await import("xlayer-pqc/ml-dsa")).verifyInput);
      savePacket(packet,mode==="export"?signature:undefined);return
    }
    if(send||mode==="check"){
      if(!/^0x[0-9a-f]{10522}$/i.test(signature)||keccak256(signature.slice(0,3906) as Hex)!==current.key||
        !(await import("xlayer-pqc/ml-dsa")).verifyInput(hexToBytes(concatHex([signature,digest]))))throw Error("BMQ_PACKET");
      if(mode==="check"){acceptProof(digest,current.key,signature,imported?.p);return}
    }
    if(!send){
      const signed=await sign(key,digest);
      if(signed.hash!==current.key)throw Error("WRONG_KEY");
      verify(signed.hash);
      if(op===2){
        const accept=await client.readContract({authorizationList:undefined,...base,functionName:"acceptanceDigest",args:[r],blockNumber:block.number});
        setAcceptance((await sign(next,accept)).proof);
      }
      setProof(signed.proof);markLocal(signed.proof);void cue("verify");return;
    }
    const {request}=await client.simulateContract({...base,account:address,functionName:"execute",args:[r,proof as Hex,op===1||op===9?selection:op===2||op===4?acceptance as Hex:"0x"]});
    await done(await writeContractAsync({...request,chainId:chain}));
  }
  const noProof=(op>=5&&op<=8)||(op===3 && independentMove);
  const manage=(view>=0&&view<=9)||view===13;
  const canGenerate=create||view===10||op===2||op===4;
  const otherSigner=external||(manage&&separate);
  const showKeys=view===10||(create&&step===4)||(manage&&!noProof&&!separate);
  const actionIssue=!manage||!detail?"":
    (op===0||op===1||op===9||op===13)&&!matured?t("Wait until unlock, then refresh.","Đợi đến hạn mở rồi cập nhật."):
    (op===0||op===1)&&size===0n?t("No registered assets to withdraw.","Không còn tài sản đã ghi nhận để rút."):
    op===0&&size>20n?t("Withdraw in batches of 20.","Rút từng lô tối đa 20 mục."):
    op===1&&!chosen.length?t("Choose assets first.","Chọn tài sản cần rút."):
    (op===3||op===4)&&(!isAddress(target)||target===zeroAddress||target.toLowerCase()===chestOwner.toLowerCase())?t("Enter a different recipient wallet.","Nhập ví nhận khác chủ rương."):
    op===9&&!found?t("Check surplus first.","Đọc phần dư trước."):
    op===8&&closed?t("Deposits already closed.","Rương đã đóng nạp."):
    op===13&&(closed||!keyRelease||sender!==zeroAddress)?t("Key finalization is unavailable.","Rương không đủ điều kiện chốt nạp bằng khóa."):
    depositBlocked?t("Check deposit permissions.","Kiểm tra quyền nạp."):
    invalidPayout?t("Check the payout wallet.","Kiểm tra ví nhận."):
    (op===5||op===6)&&sender===zeroAddress?t("No active return right.","Không có quyền trả rương."):
    op===5&&contractSender&&!returnChecked?t("Verify the receiving contract.","Xác nhận hợp đồng nhận rương."):"";
  const canPrepare=live&&!actionIssue&&confirmed&&(create?ack&&keyOK&&fee!==undefined:!!detail)&&!invalidPayout&&!depositBlocked&&!(op===1&&!chosen.length)&&!(op===4&&!acceptance);
  const reason=!live?t("Connect to a configured network.","Chọn mạng có hợp đồng."):manage&&!detail?t("Check the chest ID first.","Kiểm tra ID rương trước."):actionIssue?actionIssue:op===1&&!chosen.length?t("Choose positions to withdraw.","Chọn mục cần rút."):op===4&&!acceptance?t("Recipient consent required.","Cần chữ ký chấp thuận của người nhận."):!otherSigner&&(!key.file||!key.password)?t("Select your .bmq and enter its password.","Chọn .bmq và nhập mật khẩu tệp."):!confirmed||create&&!ack?t("Confirm the terms above.","Tích xác nhận các điều khoản phía trên."):!canPrepare?t("Check the amount, permissions and payout wallet.","Kiểm tra số lượng, quyền và ví nhận."):"";
  const review=create&&step===5;
  const options=[t("Create","Tạo"),t("Open all","Mở hết"),t("Withdraw selected","Rút mục đã chọn"),t("Forge new key","Đúc khóa mới"),t("Transfer","Chuyển NFT"),t("Transfer & rekey","Chuyển và đổi khóa"),t("Return","Trả rương"),t("Keep permanently","Bỏ quyền trả"),t("Add assets","Nạp thêm"),t("Close deposits","Đóng nạp"),t("Check surplus","Kiểm tra phần dư"),t("Finalize with key","Chốt nạp bằng khóa"),t("Withdraw & burn","Rút hết và đốt NFT")].slice(1);
  const modeName=[t("Personal","Cá nhân"),t("Gift","Tặng quà"),t("Shared","Đồng quản lý"),t("Legacy","Kế thừa")][guardian];
  let totals:ReturnType<typeof batch>|undefined;
  if(create){try{totals=batch(rows)}catch{/* Incomplete draft */}}
  const packed=totals?.assets.reduce((n,a)=>n+(a.kind===2?1n<<64n:a.kind===3?1n<<128n:1n),0n)??0n;
  const signed=!!proof&&localProof===proof;
  useEffect(()=>{if(sealed&&create&&!review){setSealed(false);setLastId("");reset()}},[sealed,create,review]);
  const progress=sealed?5:pending?4:busy&&signed?3:proof?2:confirmed&&ack?1:0;
  useEffect(()=>{
    let active=true;
    quoteGas(undefined);
    if(retiring&&burnStep===2&&burnSigned&&client&&collection&&address&&detail&&client.estimateContractGas&&client.getGasPrice){
      const r={action:7,id:BigInt(id),target:target?getAddress(target):zeroAddress,nextKey:zeroHash,deadline:BigInt(expires)};
      Promise.all([client.estimateContractGas({address:collection,abi,account:address,functionName:"execute",args:[r,proof as Hex,"0x"]}),client.getGasPrice()])
        .then(([gas,price])=>{if(active)quoteGas(gas*price)}).catch(()=>{});
    }
    if(review&&/^0x[0-9a-f]{10522}$/i.test(proof)&&Number.isSafeInteger(expires)&&client&&collection&&address&&fee!==undefined&&termsOK&&totals&&client.estimateContractGas){
      const terms={recipient:getAddress(target),unlock:BigInt(unlockSeconds||0),keyRelease:release,independent,partner:partner?getAddress(partner):zeroAddress,partnerBps:Number(bps),guardian,policy};
      Promise.all([client.estimateContractGas({address:collection,abi,account:address,functionName:"seal",value:totals.principal+fee,args:[terms,totals.assets,BigInt(expires),proof as Hex]}),client.getGasPrice()])
        .then(([gas,price])=>{if(active)quoteGas(gas*price)}).catch(()=>{});
    }
    return()=>{active=false}
  },[retiring,burnStep,burnSigned,id,detail,review,proof,client,collection,address,fee,expires,termsOK,rows,unlockSeconds,release,independent,partner,bps,guardian,policy,target]);
  return <>
    {ticket&&client&&collection&&<Confirmation key={ticket.hash} ticket={ticket} client={client} collection={collection} chain={chain} t={t}
      retry={()=>run(async()=>{
        const result=await track(ticket,true);
        reset();setDetail("");setOwned(undefined);
        if(retiring)restartBurn();
        if(result.status==="success"){
          const burn=parseEventLogs({abi:erc721Abi,logs:result.logs.filter(x=>x.address.toLowerCase()===collection.toLowerCase()),eventName:"Transfer"}).find(e=>e.args.to===zeroAddress);
          if(retiring&&burn)setBurnedId(String(burn.args.tokenId));
          const seal=parseEventLogs({abi,logs:result.logs.filter(x=>x.address.toLowerCase()===collection.toLowerCase()),eventName:"Sealed"})[0];
          if(seal){setLastId(String(seal.args.id));if(create){setSealed(true);setKey(empty);verify(undefined);setCreated("")}}
        }
      })} close={()=>showTicket(undefined)}
      open={n=>{if(!busy){setId(n);setSearch(n);showTicket(undefined);go(-2)}}}/>}
    {retiring&&!pending&&!burnedId&&<dialog ref={dialog} id="retire-review" className={s.retire} aria-labelledby="burn-title"
      onCancel={e=>{e.preventDefault();if(!busy)go(15)}}>
      <fieldset disabled={busy}>
        <header><small>QUANTUM · X LAYER {chain}</small>
          <h2 id="burn-title">{t("Permanent burn","Đốt NFT vĩnh viễn")} {id&&"#"+id}</h2>
          <code>{collection}</code>
        </header>
        <ol className={s.burnSteps}>{[t("Review","Kiểm tra"),t("Sign","Xác thực"),t("Confirm","Xác nhận")].map((v,i)=>
          <li key={i} aria-current={burnStep===i?"step":undefined}>{burnStep>i?"✓":i+1} · {v}</li>)}</ol>
        {(!address||chainId!==chain)&&live&&<ConnectButton targetChainId={chain} supportedChainIds={[chain]}/>}
        {burnStep===0&&<>
          <div className={s.finder}>
            <label>{t("Chest ID","ID rương")}<input inputMode="numeric" value={id} onChange={e=>{setDetail("");setTarget("");setId(e.target.value.trim())}}/></label>
            <button disabled={!live||!/^[1-9]\d{0,75}$/.test(id)} onClick={()=>run(async()=>{restartBurn();await inspect()})}>{t("Refresh","Kiểm tra lại")}</button>
          </div>
          {detail&&<>
            <ul className={s.burnList}>
              {[[isOwner,t("Owner wallet","Đúng ví chủ NFT")],[canSend,t("Wallet on X Layer","Ví trên X Layer")],[matured,t("Unlocked","Đã đến hạn mở")],[opened,t("Prior withdrawal","Đã từng rút tài sản")],[closed,t("Deposits closed","Đã đóng nạp")]].map(([ok,name])=>
                <li key={String(name)}><span>{name}</span><b data-ok={!!ok}>{ok?"✓":t("No","Chưa")}</b></li>)}
              <li>{t("Registered positions","Mục tài sản còn lại")}<b>{String(size)}</b></li>
              <li>{t("Excess OKB before split","OKB dư trước chia")}<b>{formatUnits(extraOKB,18)} OKB</b></li>
            </ul>
            {!closed&&isOwner&&<><p>{t("Closing permanently prevents new deposits. It requires a separate transaction.","Đóng nạp là vĩnh viễn và cần một giao dịch riêng. NFT vẫn còn sau khi đóng.")}</p>
              <button disabled={!canSend} onClick={()=>run(closeForBurn)}>{t("Close deposits first","Đóng nạp trước")}</button></>}
            {(!opened||size>20n)&&<button onClick={()=>go(1)}>{t("Withdraw selected","Rút một phần")}</button>}
            {page.map(a=><p key={position(a)}>{label(a)}</p>)}
            <p>Vault · {storeAddress}</p>
            <p className={s.warning}>{t("Recover unlisted tokens first. After burning, tokens left in or sent to this vault may be lost forever. Partner claims remain available.","Thu hồi token gửi nhầm trước. Sau khi đốt, token còn sót hoặc gửi tiếp vào vault có thể mất vĩnh viễn. Đối tác vẫn nhận được phần đã ghi nhận.")}</p>
            <button onClick={()=>go(9)}>{t("Check surplus by token","Kiểm tra phần dư theo token")}</button>
            <details><summary>{t("Payout wallet and terms","Ví nhận và điều khoản")}</summary>
              <p style={{whiteSpace:"pre-line"}}>{detail}</p>
              <label>{t("Payout address · blank for owner","Ví nhận · để trống để nhận về chủ NFT")}<input value={target} placeholder={chestOwner} onChange={e=>{setTarget(e.target.value.trim());acknowledgeSurplus(false)}}/></label>
            </details>
            <label><input type="checkbox" checked={ackSurplus} onChange={e=>acknowledgeSurplus(e.target.checked)}/>{t("I checked the vault for unregistered tokens.","Tôi đã kiểm tra token gửi nhầm tại vault.")}</label>
          </>}
        </>}
        {burnStep===1&&<>
          <h3>{t("Sign with the current Quantum key","Ký bằng chìa khóa Quantum hiện tại")}</h3>
          <p>{t("Local signature only. Your wallet will be asked in the final step.","Bước này chỉ ký yêu cầu. Ví sẽ xác nhận giao dịch ở bước cuối.")}</p>
          <div className={s.choices}>{[false,true].map(v=><button key={String(v)} aria-pressed={separate===v} onClick={()=>{chooseSeparate(v);setKey(empty);setMessage("")}}>{v?t("Separate signer","Người khác giữ khóa"):t("My key","Tôi giữ khóa")}</button>)}</div>
          {separate?<><p>{t("Send the request privately. Import the matching signature here.","Gửi riêng yêu cầu và nhập chữ ký đúng hạn bên dưới.")}</p>
            <button disabled={burnExpired} onClick={()=>run(()=>act(false,false,"request"))}>{t("Download request","Tải yêu cầu")} .bmqreq</button>
            <label>{t("Import signature","Nhập chữ ký")} .bmqsig<input type="file" accept=".bmqsig" disabled={burnExpired} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void run(()=>importProof(f))}}/></label></>:
            <KeyFields title={t("Current key · .bmq","Khóa hiện tại · .bmq")} t={t} value={key} change={v=>{setKey(v);setMessage("")}}/>}
        </>}
        {burnStep>0&&<><p>{t("Signature expires in","Hạn ký còn")} · {Math.floor(Math.max(0,expires-burnNow)/60)}:{String(Math.max(0,expires-burnNow)%60).padStart(2,"0")}</p>
          {burnExpired&&<button onClick={startSigning}>{t("Renew for 15 minutes and sign again","Gia hạn 15 phút và ký lại")}</button>}</>}
        {burnStep===2&&<>
          <p role="status">✓ {t("Signature verified for this chest","Đã xác thực chữ ký đúng rương")}</p>
          <p>{t("Positions to release","Mục sẽ rút")} · {String(size)} · {t("Excess","Phần dư")} {formatUnits(extraOKB,18)} OKB</p>
          {page.map(a=><p key={position(a)}>{label(a)}</p>)}
          <p>{t("Owner payout","Ví nhận phần chủ rương")} · {target||chestOwner}</p>
          {estimate!==undefined&&<p>{t("Estimated gas cost","Phí gas dự kiến")} · {formatUnits(estimate,18)} OKB</p>}
          <p>{t("The original partner split applies. Check gas in your wallet.","Áp dụng tỷ lệ chia gốc. Kiểm tra phí gas trong ví.")}</p>
          <details><summary>{t("Signature and terms","Chữ ký và điều khoản")}</summary><p style={{whiteSpace:"pre-line"}}>{detail}</p><textarea readOnly value={proof}/><button onClick={()=>run(()=>act(false,false,"export"))}>{t("Download signature","Tải chữ ký")}</button></details>
          <p className={s.warning}>{t("This permanently destroys the NFT and ends surplus recovery. If the payout fails, the burn reverts.","NFT sẽ bị hủy vĩnh viễn và không thể thu hồi phần dư sau đó. Nếu chi trả thất bại, NFT vẫn còn.")}</p>
          <label>{t("Enter chest ID","Nhập lại ID rương")} #{id}<input inputMode="numeric" placeholder={id} value={retireId} onChange={e=>setRetireId(e.target.value.trim().replace(/^#/,""))}/></label>
          <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t("I understand this burn cannot be undone.","Tôi hiểu việc đốt NFT không thể hoàn tác.")}</label>
        </>}
        <footer>
          <div role="status">{busy?phase||t("Working…","Đang xử lý…"):message||burnReason||(burnStep>0&&burnExpired?t("Signature expired.","Hết hạn ký."):burnStep===1&&!separate&&(!key.file||!key.password)?t("Choose your .bmq and enter its password.","Chọn tệp .bmq và nhập mật khẩu."):burnStep===2&&!burnApproved?retireId!==id?t("Enter the exact NFT ID.","Nhập đúng ID NFT."):t("Confirm permanent destruction.","Tích xác nhận hủy vĩnh viễn."):"")}</div>
          <div className={s.choices}>
            <button onClick={()=>go(15)}>{t("Keep NFT","Giữ NFT")}</button>
            {burnStep>0&&<button onClick={()=>run(async()=>{restartBurn();await inspect()})}>{t("Review again","Kiểm tra lại")}</button>}
            {burnStep===0&&<button className={s.gold} disabled={!canReviewBurn} onClick={startSigning}>{t("Continue","Tiếp tục")} →</button>}
            {burnStep===1&&!separate&&<button className={s.gold} disabled={!canReviewBurn||burnExpired||!key.file||!key.password} onClick={()=>run(()=>act(false))}>{t("Sign request","Ký yêu cầu")}</button>}
            {burnStep===2&&<button className={s.destroy} disabled={!burnApproved||!canReviewBurn||!burnSigned||burnExpired} onClick={()=>run(()=>act(true))}>{t("Permanently burn","Hủy vĩnh viễn")}</button>}
          </div>
        </footer>
      </fieldset>
    </dialog>}
    {retiring&&burnedId&&<div className={s.notes}><h3>BURNED · #{burnedId}</h3><p>{t("NFT permanently burned. Do not send assets to its vault.","NFT đã đốt vĩnh viễn. Không gửi tài sản vào vault này.")}</p><button onClick={()=>{setId("");setSearch("");go(15)}}>{t("My chests","Rương của tôi")}</button></div>}
    {!retiring&&<fieldset className={dashboard?s.overview:s.work} data-operation={op} disabled={busy||pending} hidden={view===12||view===16||create&&step===0}>
    {busy&&phase&&!pending&&<div className={s.phaseBanner} role="status">{phase}</div>}
    {live&&view!==16&&view!==12&&view!==-2&&(!address||chainId!==chain)&&<div className={s.wallet}>{create&&<p>{t("Connect before filling out your chest. Changing wallet or network clears this draft.","Kết nối trước khi nhập thông tin. Kết nối, đổi ví hoặc đổi mạng sẽ xóa bản nháp này.")}</p>}<ConnectButton targetChainId={chain} supportedChainIds={[chain]}/></div>}
    {dashboard&&<>
      {sample&&<p className={s.notice}>{t("Demo only · no real balances","Rương mẫu · không chứa tài sản thật")}</p>}
      {live&&!sample&&<>
        <div className={s.browse}>
          <div className={s.caption}><span className={s.kicker}><ShieldCheck/> X Layer · {address?address.slice(0,6)+"…"+address.slice(-4):"ERC-721"}</span>
          <h2>{lookup?t("Receive a chest","Nhận rương"):address?t("My vault","Kho rương của tôi"):view===15?t("Manage chests","Quản lý rương"):t("Find a chest","Tra cứu rương")}</h2>
          <p>{lookup?t("Enter the NFT ID to check the sender, return or change the key. Never share your password.","Nhập ID NFT để xem người gửi, trả rương hoặc đổi khóa. Không chia sẻ mật khẩu."):address&&owned?t("Chests in this wallet","Rương trong ví")+" · "+String(owned.count):t("View any public NFT by ID.","Xem rương công khai bằng ID NFT.")}</p></div>
          <div className={s.finder}>
          <label>{t("Find or receive by ID","Tra cứu hoặc nhận theo ID")}<input id="chest-id" inputMode="numeric" placeholder="123" value={search} onChange={e=>setSearch(e.target.value.trim())} onKeyDown={e=>{if(e.key==="Enter"&&/^[1-9]\d{0,75}$/.test(search))setId(search)}}/></label>
          <button disabled={!/^[1-9]\d{0,75}$/.test(search)} onClick={()=>setId(search)}><Search/>{t("View chest","Xem rương")}</button></div>
          {id&&<button onClick={()=>{setId("");setSearch("");}}>{t("← All chests","← Danh sách")}</button>}

          {address&&!id&&<button onClick={()=>run(()=>list(owned?.start??0n))}><RefreshCw/>{t("Reload wallet","Tải lại ví")}</button>}
        </div>
        {!lookup&&!id&&(!address||owned?.count===0n)&&<details className={s.tour}>
          <summary>{t("Your first chest · 3 tips","Rương đầu tiên · 3 điều cần biết")}</summary>
          <div className={s.choices}>{[t("1. Wallet","1. Ví"),t("2. Key","2. Khóa"),t("3. Unlock","3. Mở")].map((label,i)=><button key={i} aria-pressed={guide===i} onClick={()=>teach(i)}>{label}</button>)}</div>
          <p aria-live="polite">{[
            t("Your NFT lives in your wallet. Check the recipient and network before signing.","Ví giữ NFT đại diện cho rương. Kiểm tra đúng ví nhận và mạng trước khi ký."),
            t("Back up your encrypted .bmq file and test it. Store the password separately.","Sao lưu và thử mở lại tệp .bmq đã mã hóa. Cất mật khẩu ở nơi khác."),
            t("In personal mode, wait until unlock, then sign with the key and confirm with the NFT wallet.","Ở chế độ cá nhân, đợi đến hạn mở, ký bằng khóa rồi xác nhận bằng ví giữ NFT.")
          ][guide]}</p>
          <button onClick={()=>guide<2?teach(guide+1):go(-1)}>{guide<2?t("Next tip","Tiếp theo"):t("Start creating","Bắt đầu tạo")} →</button>
        </details>}
        {address&&!id&&owned&&collection&&<div>
          {owned.count===0n?<div className={s.empty}><div className={s.mini}/><h2>{t("No chests yet","Bạn chưa có rương nào")}</h2><p>{t("Create a chest for yourself or someone you trust.","Tạo rương cho bạn hoặc người bạn tin tưởng.")}</p><button className={s.gold} onClick={()=>go(-1)}>{t("Create your first chest","Tạo rương đầu tiên")}</button></div>:<>
          {owned.count>20n&&<p>{t("Total chests","Tổng rương")} · {String(owned.count)}　{t("This page","Trang này")} {String(owned.start+1n)}–{String(owned.start+BigInt(owned.ids.length))} · {t("Filters cover this page","Bộ lọc theo trang này")}</p>}
          <Gallery key={String(owned.start)} ids={owned.ids} chain={chain} owner={address} collection={collection} t={t} select={(k,burn,withdraw)=>{setId(k);setSearch(k);if(burn)go(14);else if(withdraw)go(0);else document.getElementById("quantum-tabs")?.scrollIntoView?.({block:"start"})}}/>
        {owned.count>20n&&<div className={s.choices}>
          <button disabled={!owned.start} onClick={()=>run(()=>list(owned.start-20n))}>{t("Previous","Trang trước")}</button>
          <button disabled={owned.start+20n>=owned.count} onClick={()=>run(()=>list(owned.start+20n))}>{t("Next","Trang sau")}</button>
        </div>}
          </>}
        </div>}
      </>}
      {(sample||!collection||!!id)&&<div className={s.split}>
        {!sample&&id&&owned&&owned.ids.length>0&&<aside className={s.rail}>
          <strong>{t("My chests","Rương của tôi")}</strong>
          {owned.ids.map(value=>{const k=String(value);return <button key={k} aria-pressed={k===id} onClick={()=>{setId(k);setSearch(k)}}>#{k}</button>})}
          {owned.count>20n&&<small>{t("Current page only","Chỉ trang hiện tại")}</small>}
        </aside>}
        <div className={s.focusChest}><Overview key={chain+"-"+collection+"-"+id+"-"+sample} t={t} chain={chain} collection={sample?undefined:collection} id={sample?"":id} action={go} guide={()=>go(12)}/></div></div>}
      {isMainnetCollection&&!sample&&collection&&client&&(!!id||!!address&&address.toLowerCase()===admin?.toLowerCase())&&<details className={s.notes}>
        <summary>{t("Notify marketplaces · on chain","Thông báo cho marketplace · on-chain")}</summary>
        <p>{t("Costs gas. Emits ERC-4906 without changing the chest. Marketplaces choose when to refresh.","Tốn gas. Phát ERC-4906, giữ nguyên rương. Thời điểm cập nhật tùy marketplace.")}</p>
        {id&&<button disabled={!canSend||!/^[1-9]\d{0,75}$/.test(id)} onClick={()=>run(async()=>{
          const {request}=await client.simulateContract({address:collection,abi,functionName:"refreshMetadata",args:[BigInt(id)],account:address});
          await track(entry(await writeContractAsync({...request,chainId:chain}),"Metadata #"+id))
        })}>{t("Send update","Gửi yêu cầu cập nhật")} #{id}</button>}
        {!id&&<p>{t("Select a chest above.","Chọn rương ở trên.")}</p>}
        {address&&address.toLowerCase()===admin?.toLowerCase()&&<>
          <label>{t("First ID","Từ ID")}<input value={fromId} inputMode="numeric" onChange={e=>setFrom(e.target.value)}/></label>
          <label>{t("Last ID","Đến ID")}<input value={toId} inputMode="numeric" onChange={e=>setTo(e.target.value)}/></label>
          <button disabled={!canSend||![fromId,toId].every(x=>/^[1-9]\d{0,75}$/.test(x))||BigInt(fromId)>BigInt(toId)} onClick={()=>run(async()=>{
            const {request}=await client.simulateContract({address:collection,abi,functionName:"refreshMetadataBatch",args:[BigInt(fromId),BigInt(toId)],account:address});
            await track(entry(await writeContractAsync({...request,chainId:chain}),"Metadata #"+fromId+"–"+toId))
          })}>{t("Send batch update","Cập nhật theo lô")}</button>
        </>}
      </details>}
    </>}
    {view===11&&<>
    <Partner collection={collection} address={canSend?address:undefined} chain={chain} t={t} send={(store,key,to)=>run(async()=>{
      if(!client||!canSend)return;
      await done(await writeContractAsync({address:store,abi:vaultAbi,chain:client.chain,chainId:chain,account:address,functionName:"claimPartner",args:[key,to]}),true);
    })}/>
    </>}
    {manage&&<>
      <div className={s.command}><div><span className={s.kicker}><ShieldCheck/> BanmaoBoxQuantum</span>
        <h2>{options[op>=13?op-3:op]} {id&&"#"+id}</h2></div>
        <button onClick={()=>{setId("");setSearch("");go(-2)}}>{t("My chests","Rương của tôi")} <ChevronRight/></button></div>
      <div className={s.choices}>
        <button onClick={()=>{setSearch(id);go(15)}}>← {t("Chest dashboard","Bảng quản lý rương")} {id&&"#"+id}</button>
        {op===9&&detail&&opened&&isOwner&&size>0n&&<button onClick={()=>go(14)}>{t("Review withdrawal and burn","Xem lại lệnh rút và đốt")}</button>}
      </div>
      {!live&&<p className={s.notice}>{t("This is a preview. Live inventory and transactions require a verified deployment.","Đây là bản xem trước. Cần triển khai và xác minh hợp đồng để đọc rương thật và giao dịch.")}</p>}
      <div className={s.inspect}>
        <div><h3>{t("Review the chest","Kiểm tra rương")}</h3><p>{t("Check the owner, unlock time and assets first.","Kiểm tra chủ rương, thời hạn và tài sản trước khi tiếp tục.")}</p></div>
        <div className={s.finder}>
          <label>{t("Chest ID","ID rương")}<input inputMode="numeric" placeholder="1" value={id} onChange={e=>{reset();setId(e.target.value.trim());setDetail("");setIndependentMove(false)}} onKeyDown={e=>{if(e.key==="Enter"&&live&&/^[1-9]\d{0,75}$/.test(id))void run(()=>inspect())}}/></label>
          <button className={s.gold} disabled={!live||!/^[1-9]\d{0,75}$/.test(id)} onClick={()=>run(()=>inspect())}><Search/>{detail?t("Refresh","Cập nhật"):t("Check chest","Kiểm tra rương")}</button>
        </div>
      </div>
      {detail&&isOwner&&size===0n&&<EmptyChoices key={id} id={id} t={t} closed={closed}
        leave={()=>{setSearch(id);go(-2)}}
        review={()=>go(14)}/>}
      {detail&&<ol className={s.opSteps}>
        {[t("Check","Kiểm tra"),...(noProof?[]:[t("Sign request","Ký yêu cầu")]),t("Wallet","Ví xác nhận")].map((name,index)=>
          <li key={name} data-active={index===(!confirmed||actionIssue?0:noProof||!proof?1:2)}>{index+1} · {name}</li>)}
      </ol>}
      {detail&&<div className={s.operationSummary}>
        <span>{t("Owner","Chủ NFT")} <code>{chestOwner}</code></span>
        <span>{t("Positions","Mục tài sản")} <b>{String(size)}</b></span>
        <span>{matured?t("Unlocked","Đã đến hạn"):t("Locked","Đang khóa")}</span>
        <details><summary>{t("Key, vault and terms","Khóa, vault và điều khoản")}</summary>
          <div className={s.facts}>{detail.split("\n").map((line,i)=><div key={i}>{line}</div>)}</div>
        </details>
      </div>}
    </>}
    <div className={s.stage} hidden={create&&sealed}>
    {create&&step===1&&<h2>{t("Who receives the NFT?","Ai nhận NFT?")}</h2>}
    {create&&quick&&step===2&&<p>{t("Funding and recipient wallet","Ví nạp và nhận NFT")} · <code>{address}</code></p>}
    {create&&step===2&&<h2>{t("Fund your chest","Tài sản trong rương")}</h2>}
    {review&&<>
      {!keyOK&&<button onClick={()=>setStep(4)}>{t("Verify the key first","Kiểm tra khóa trước")}</button>}
      <ol className={s.txSteps}>{[t("Review","Điều khoản"),t("Sign","Ký ML-DSA"),t("Submit","Gửi yêu cầu"),t("Wallet","Ví xác nhận"),t("Network","Blockchain"),t("Receipt","Biên nhận")].map((name,i)=><li key={name} aria-current={i===progress?"step":undefined}><b>{i<progress?"✓":i+1}</b>{name}</li>)}</ol>
      <h2>{t("Review before signing","Kiểm tra trước khi ký")}</h2>
      <div className={s.reviewGrid}>
        <div className={s.draftArt}>
          <small>{t("Preview · ID assigned after mint","Xem trước · ID sẽ cấp khi tạo")}</small>
          {totals&&level!==undefined&&Number.isFinite(unlockSeconds)&&<img alt={t("Preview chest","Rương minh họa")} src={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(chest(guardian,unlockSeconds?0:100,Math.max(0,Math.min(8,Number(level)-1)),0,unlockSeconds,packed,Math.max(0,unlockSeconds-chainNow())).replace(/#0(?=<)/g,"#…"))}/>}
        </div>
        <div className={s.notes}>
          <h3>{modeName} · {level!==undefined?"LV "+String(level):"—"}</h3>
          <strong>{release?"Key Release":"Dual Consent"} · {independent?"Independent":"Protected"}</strong>
          <p>{t("Funding wallet","Ví nạp tiền")}</p><CopyValue t={t} value={creator}/>
          <p>{t("NFT recipient","Ví nhận NFT")}</p><CopyValue t={t} value={target}/>
          <p>{t("Unlock","Mở từ")} · {unlock?new Date(unlock).toLocaleString():t("Immediate","Ngay lập tức")}<br/>{policies[policy]}</p>
          {partner&&<><p>{t("Partner","Đối tác")} · {Number(bps)/100}%</p><CopyValue t={t} value={partner}/></>}
        </div>
      </div>
      <h3>{t("Assets to seal","Tài sản đóng gói")} · {rows.length}</h3>
      {totals?totals.assets.map(a=><AssetReview key={position(a)} asset={a} chain={chain} t={t} owner={isAddress(creator)?creator:undefined} spender={spender}/>):<p role="alert">{t("Complete asset details in step 3.","Hoàn thành danh mục ở bước 3.")}</p>}
      <div className={s.reviewGrid}>
        <div className={s.notes}>
          <h3>ML-DSA-65 · {external?t("Separate holder","Người khác giữ khóa"):t("Local backup","Sao lưu trên máy")}</h3>
          <p>{external?t("Compare this fingerprint with the signer.","Đối chiếu mã khóa với người ký."):key.file?.name}</p>
          <CopyValue t={t} value={(external?expected:verified)||"—"}/>
        </div>
        <dl className={s.bill}>{[
          [t("Into the vault","Vào rương"),totals?.principal],
          [t("Creation fee","Phí tạo"),fee],
          [t("Estimated gas cost","Phí gas dự kiến"),estimate],
          [estimate===undefined?t("Total before gas","Tổng chưa gồm gas"):t("Estimated total","Tổng dự kiến"),totals&&fee!==undefined?totals.principal+fee+(estimate??0n):undefined]
        ].map(([name,n])=><div key={String(name)}><dt>{String(name)}</dt><dd>{typeof n==="bigint"?formatUnits(n,18)+" OKB":"—"}</dd></div>)}</dl>
      </div>
      <small>{t("Estimate after signing if available. Check the final fee in your wallet.","Ước tính sau khi ký nếu có dữ liệu. Kiểm tra phí cuối cùng trong ví.")}</small>
    </>}
    <div onChange={reset}>
    {(manage||(create&&step===1))&&<>
    {create&&<label>{t("Funding wallet","Ví nạp tiền")}<input value={creator} onChange={e=>setCreator(e.target.value)}/></label>}
    {!create&&detail&&<>
      <h3>{t("Registered positions","Danh mục đã ghi nhận")} · {String(size)}</h3>
      <small>{t("Amounts are in raw units except OKB. Verify every page before signing.","Số lượng theo đơn vị gốc, trừ OKB. Kiểm tra mọi trang trước khi ký.")}</small>
      {page.map(item=>{
        const k=position(item),checked=chosen.some(x=>position(x)===k);
        return <label className={s.position} key={k}>{op===1&&<input type="checkbox" checked={checked} disabled={!checked&&chosen.length>=20} onChange={()=>setChosen(checked?chosen.filter(x=>position(x)!==k):[...chosen,item])}/>}{label(item)}</label>
      })}
      {size>20n&&<div className={s.choices}>
        <button disabled={offset===0n} onClick={()=>run(()=>inspect(offset-20n))}>←</button>
        <p>{size===0n?"0":String(offset+1n)}–{String(offset+BigInt(page.length))} / {String(size)}</p>
        <button disabled={offset+20n>=size} onClick={()=>run(()=>inspect(offset+20n))}>→</button>
      </div>}
      {op===1&&<p>{t("Selected","Đã chọn")} · {chosen.length}/20 {chosen.map(item=><span key={position(item)}><br/>{label(item)}</span>)}</p>}
      {(op===0||op===1)&&<p>{t("Your NFT stays after the last withdrawal. Keep it for surplus recovery.","Sau khi rút hết, NFT vẫn còn. Giữ rương để rút phần dư sau này.")}</p>}
      {op===0&&size>20n&&<p>{t("Withdraw up to 20 positions per batch using Withdraw selected.","Hãy dùng Rút mục đã chọn cho từng đợt tối đa 20 mục.")}</p>}
      {op===8&&<p>{t("Permanently stop all new deposits. This cannot be reversed.","Ngừng mọi khoản nạp mới vĩnh viễn. Không thể hoàn tác.")}</p>}
    </>}
    {!create && detail && unlockAt>0 && <Countdown blockTime={blockTime} until={unlockAt} t={t}/>}
    {!create&&detail&&<p>{sender===zeroAddress?t("Return unavailable.","Không còn quyền trả rương."):t("Return address · ","Địa chỉ nhận lại · ")+sender}</p>}
    {detail&&sender!==zeroAddress&&(op===13||(op===7&&!isOwner))&&<div className={s.warning}>
      {t("Waiting for the NFT owner to waive return. Outside deposits and key finalization are blocked.","Chờ chủ NFT xác nhận giữ rương. Tạm chặn nạp từ bên ngoài và chốt nạp bằng khóa.")}
      {isOwner&&<button onClick={()=>go(6)}>{t("Review keeping","Xem xác nhận giữ rương")}</button>}
    </div>}
    {op===8&&detail&&<p className={s.warning}>{closed?t("Deposits are already closed.","Rương đã đóng nạp."):t("Closing deposits is permanent. It does not burn the NFT. After confirmation, choose Burn NFT permanently to continue.","Đóng nạp là vĩnh viễn. NFT vẫn còn trong ví. Sau khi giao dịch xác nhận, chọn Đốt NFT vĩnh viễn để tiếp tục.")}</p>}
    {op===13&&<p className={s.warning}>{t("Key Release only, after unlock. This signature permanently closes deposits even if new assets arrive. Review the inventory again before signing a payout.","Chỉ với Key Release sau hạn mở. Chữ ký này đóng nạp vĩnh viễn dù có khoản nạp mới. Đọc lại danh mục trước khi ký giải ngân.")}</p>}
    {op===9&&<>
      <p>{t("Before the chest burns, check an unregistered transfer by its exact token and ID. After unlock, the owner and current key may release the full excess with the original partner split. Unrelated transfers are never automatically listed.","Trước khi đốt rương, nhập đúng token và ID đã gửi nhầm. Sau hạn mở, chủ rương và khóa hiện tại có thể rút toàn bộ phần dư theo tỷ lệ chia gốc. Khoản gửi trực tiếp không tự hiện trong danh mục.")}</p>
      <Fields noAmount row={extra} set={r=>{setExtra(r);setFound(undefined);reset()}} t={t}/>
      <button disabled={!detail||!client||!storeAddress} onClick={()=>run(async()=>{
        reset();setFound(undefined);
        if(!client||!storeAddress)return;
        const a=parseRow({...extra,amount:"1"});
        const amount=await client.readContract({authorizationList:undefined,address:storeAddress,abi:vaultAbi,functionName:"surplus",args:[a]});
        if(amount===0n){setMessage(t("No surplus","Không có phần dư"));return}
        setFound({...a,amount});
      })}>{t("Read surplus","Đọc phần dư")}</button>
      {found&&<><p>{label(found)}</p>{found.kind!==2&&<label>{t("Signed amount in raw units (wei for OKB). Read again to restore maximum.","Số lượng ký theo đơn vị gốc (wei với OKB). Đọc lại để lấy mức tối đa.")}
        <input inputMode="numeric" value={found.amount.toString()} onChange={e=>{if(/^\d{0,77}$/.test(e.target.value)){reset();setFound({...found,amount:BigInt(e.target.value||"0")})}}}/></label>}</>}
    </>}
    {op===7&&detail&&<div className={s.warning} role="alert">
      <p>{matured?t("Already unlocked. New deposits can be released immediately with the required signatures. No new lock starts.","Đã đến hạn. Khoản nạp mới có thể được rút ngay khi đủ chữ ký. Thời gian khóa không bắt đầu lại."):t("This deposit follows the original deadline.","Khoản nạp này dùng chung hạn mở ban đầu.")}</p>
      <strong>{t("You give up control of this deposit.","Bạn không giữ quyền đòi lại khoản nạp.")}</strong>
      <p>{t("The NFT belongs to ","Chủ NFT là ")}{chestOwner}. {t("The current key, unlock date and split apply immediately. Check this address again in your wallet.","Khóa, hạn mở và tỷ lệ chia hiện tại áp dụng ngay. Kiểm tra lại địa chỉ này trong ví.")}</p>
      {address?.toLowerCase()===chestOwner.toLowerCase()&&sender!==zeroAddress?<p>{t("Funding your own chest permanently waives its current return right.","Khi chính chủ nạp thành công, quyền trả rương hiện tại sẽ bị hủy.")}</p>:null}
    </div>}
    {op===3&&<p className={s.notice}>{t("The old key still works after an ordinary transfer. Use Transfer & rekey to give exclusive key control to the recipient.","Chuyển thường vẫn giữ hiệu lực khóa cũ. Chọn Chuyển và đổi khóa để bàn giao quyền giữ khóa riêng cho người nhận.")}</p>}
    {op===5&&detail&&contractSender&&<div className={s.warning} role="alert"><strong>{t("Contract code detected at the return address","Phát hiện mã hợp đồng ở ví nhận lại")}</strong><p>{sender}</p><label><input type="checkbox" checked={returnChecked} onChange={e=>setReturnChecked(e.target.checked)}/>{t("I verified the recipient can manage this NFT. No receiver callback will run.","Tôi đã kiểm tra địa chỉ có thể quản lý NFT. Khi trả, hợp đồng không gọi hàm xác nhận nhận NFT.")}</label></div>}
    {op===5&&<p className={s.notice}>{t("Irreversible. Your wallet alone sends the entire NFT back, even before unlock. The sender may also hold the key. A contract sender may be unable to use a returned NFT.","Không thể hoàn tác. Chỉ cần ví để trả toàn bộ NFT dù chưa đến hạn. Người gửi có thể giữ cả khóa. Nếu địa chỉ nhận lại là hợp đồng, NFT có thể bị kẹt.")}</p>}
    {op===6&&<p>{t("Permanently waive return for this ownership period. The normal transfer and opening rules remain.","Từ bỏ vĩnh viễn quyền trả trong lần sở hữu này. Quy tắc chuyển và mở rương vẫn giữ nguyên.")}</p>}
    {invalidPayout&&<p role="alert">{t("Check the payout address. Leave blank for the owner.","Kiểm tra ví nhận. Để trống nếu nhận về chủ NFT.")}</p>}
    {payoutAction&&<label>{t("Owner payout address · blank for NFT owner. Only the owner with ML-DSA may redirect. Close public deposits before signing to avoid stale signatures.","Ví nhận phần chủ rương · để trống để trả về chủ NFT. Chỉ chủ rương có ML-DSA mới được đổi ví nhận. Nên đóng nạp công khai trước khi ký để tránh chữ ký hết hiệu lực.")}<input placeholder="0x…" value={target} onChange={e=>{reset();setRetireId("");setTarget(e.target.value.trim())}}/></label>}
    {create&&address&&<button onClick={()=>{reset();setTarget(address)}}>{t("Use my wallet as recipient","Nhận bằng ví của tôi")}</button>}
    {(create||op===3||op===4)&&<label>{t("NFT recipient","Ví nhận NFT")}<input placeholder="0x…" value={target} onChange={e=>setTarget(e.target.value)}/></label>}
    {create&&<>
      {policy===2&&<p>{t("Contributors may top up existing positions only after the recipient has waived return. An ordinary transfer renews this restriction.","Người ngoài chỉ được góp vào mục đã có sau khi người nhận bỏ quyền trả. Chuyển rương thông thường sẽ áp dụng lại giới hạn này.")}</p>}
      <label>{t("Future deposits","Chính sách nạp thêm")}<select value={policy} onChange={e=>setPolicy(Number(e.target.value))}>{policies.map((x,i)=><option key={i} value={i}>{x}</option>)}</select></label>
      {policy===2&&<p>{t("Others may only top up existing positions. Deposits invalidate pending payout signatures. The owner can close deposits permanently.","Người khác chỉ có thể góp vào mục đã có. Nạp thêm làm mất hiệu lực chữ ký giải ngân đang chờ. Chủ rương có thể đóng nạp vĩnh viễn.")}</p>}
      <details><summary>{t("Fixed partner split (optional)","Chia cho đối tác cố định (tùy chọn)")} · {Number(bps)/100}%</summary>
      <div className={s.policy}><label>{t("Fixed partner · optional","Ví nhận cố định · tùy chọn")}<input value={partner} onChange={e=>{reset();setPartnerProof("");setPartner(e.target.value.trim())}}/></label>
      <label>{t("Partner share (%)","Phần đối tác (%)")}<input type="number" min={0} max={99.99} step="0.01" value={Number(bps)/100} onChange={e=>{reset();setPartnerProof("");setBps(String(Math.round(Number(e.target.value)*100)))}}/></label></div>
      {partner&&<div className={s.warning}><p>{t("The partner cannot be replaced, even if their wallet is lost. Verify they can call claimPartner. Fractions carry forward per asset. Optional message signature verifies control in this interface only.","Không thể đổi đối tác kể cả khi mất ví. Với rương thừa kế, hãy kiểm tra kế hoạch bàn giao ví. Kiểm tra ví gọi được claimPartner. Phần lẻ được cộng dồn theo tài sản. Chữ ký tùy chọn chỉ xác minh quyền kiểm soát ví trên giao diện.")}</p><code style={{overflowWrap:"anywhere"}}>{partnerText}</code><label>{t("Partner signature (optional)","Chữ ký đối tác (tùy chọn)")}<input value={partnerProof} onChange={e=>{reset();setPartnerProof(e.target.value.trim())}}/></label></div>}
      <p>{t("The current owner receives the remainder. The fixed address and share cannot change, even after inheritance.","Chủ NFT hiện tại nhận phần còn lại. Ví cố định và tỷ lệ chia không đổi kể cả khi thừa kế.")}</p>
      </details>
    </>}
    </>}
    {create&&step===3&&<>
      <h2>{t("How long should it stay locked?","Bạn muốn khóa trong bao lâu?")}</h2>
      <label>{t("Unlock in local time · blank for immediate","Giờ mở theo thiết bị · để trống nếu không khóa thời gian")}<input type="datetime-local" value={unlock} onChange={e=>{setUnlock(e.target.value);reset()}}/></label>
      <div className={s.choices}><button aria-pressed={!unlock} onClick={()=>{setUnlock("");reset()}}>{t("No time lock","Không khóa")}</button>{tierDays.slice(1).map(days=><button key={days} onClick={()=>{
        const d=new Date((chainNow()+days*86400+3600)*1000);
        const local=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
        reset();setUnlock(local);
      }}>{days<365?days+t(" days"," ngày"):days/365+t(" years"," năm")}</button>)}</div>
      <small>{t("Presets include about one extra hour. Near tier boundaries the fee may change before confirmation. Check the exact unlock time and sign again if needed.","Mốc nhanh cộng khoảng một giờ. Sát ranh giới cấp, phí có thể thay đổi trước khi xác nhận. Kiểm tra giờ mở chính xác và ký lại nếu cần.")}</small>
      <p className={s.notice}>
        <strong>{t("One-time sealing fee","Phí tạo rương một lần")} · {fee!==undefined
          ? "Lv."+String(level)+" · "+formatUnits(fee,18)+" OKB"
          :live?(feeError?t("Quote unavailable","Không đọc được phí"):t("Loading…","Đang tải…")):t("Preview","Xem trước")}</strong><br/>
        {t("Gas is separate. The lock duration at mint determines the fee. If it changes, review and sign again.","Chưa gồm gas. Phí tính theo thời hạn khóa khi tạo rương. Nếu phí thay đổi, hãy kiểm tra và ký lại.")}
      </p>
      {!live&&<details><summary>{t("Initial OKB fees by level","Biểu phí OKB ban đầu theo cấp")}</summary>
        {["0.001","0.002","0.3","1","1.5","2","5","20","100"].map((amount,i)=><div key={amount}>Lv.{i+1} · {tierDays[i]}+ {t("days","ngày")} · {amount} OKB</div>)}
      </details>}
      {unlock&&<><p>{new Date(unlock).toLocaleString(undefined,{dateStyle:"full",timeStyle:"long"})+" · "+new Date(unlock).toUTCString()}</p><Countdown blockTime={chainNow()} until={Math.floor(Date.parse(unlock)/1000)} t={t}/></>}
    </>}
    {(manage||(create&&step===2))&&<>
    {(create||op===7)&&<>
      {mismatch&&<p role="alert">{t("Unexpected vault factory. Approvals disabled.","Địa chỉ VaultFactory không khớp. Đã tắt cấp quyền.")}</p>}
      {create&&<p className={s.notice}>{t("For tokens and NFTs, check the spender, confirm below, then approve each asset in your wallet. OKB needs no approval. Continue to back up your key.","Với token hoặc NFT, kiểm tra địa chỉ được cấp quyền, đánh dấu xác nhận bên dưới rồi cấp quyền từng mục trong ví. OKB không cần cấp quyền. Tiếp theo bạn sẽ sao lưu khóa.")}</p>}
      <p>{t("Partner splits apply to OKB, tokens and ERC-1155 units rounded down. ERC-721 goes to the owner. Deposits follow existing terms, even after unlock.","Chia phần đối tác cho OKB, token và ERC-1155, làm tròn xuống. ERC-721 về chủ rương. Tiền nạp thêm theo điều khoản cũ kể cả khi đã đến hạn.")}</p>
      <DepositRows chain={chain} account={address} rows={rows} t={t} spender={spender} fee={create?fee:0n} set={r=>{reset();setRows(r)}} enabled={!depositBlocked&&canSend&&confirmed&&(create||!!detail&&!closed)} approve={(i,revoke)=>run(()=>approve(i,revoke))}/>
    </>}
    </>}
    </div>
    {view===10&&<section className={s.notes}>
      <h2>{t("Quantum Key Center","Trung tâm ký Quantum")}</h2>
      <p>{t("Sign a request or check a signed file without connecting a wallet. Read the terms before loading a key.","Ký yêu cầu hoặc kiểm tra chữ ký mà không cần kết nối ví. Đọc điều khoản trước khi chọn khóa.")}</p>
      <label>{t("Request (.bmqreq) or signature (.bmqsig)","Yêu cầu (.bmqreq) hoặc chữ ký (.bmqsig)")}<input type="file" accept=".bmqreq,.bmqsig" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void run(()=>centerLoad(f))}}/></label>
      {reviewedPacket&&<>
        <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{centerInfo.join("\n")}</pre>
        <p className={s.warning}>{t("Raw amounts. Independently check the owner, partner split and assets. Open all and Burn cover all remaining items. Never sign an unexpected transfer or rekey.","Đơn vị gốc. Đối chiếu chủ NFT, tỷ lệ chia và tài sản qua kênh độc lập. Mở hết và Đốt áp dụng cho toàn bộ tài sản còn lại. Không ký chuyển hoặc đổi khóa ngoài dự kiến.")}</p>
        {centerProof?<><p role="status">✓ {t("Signature verified against the chain at last check","Chữ ký đã đối chiếu với blockchain ở lần kiểm tra gần nhất")}</p>
          <button onClick={()=>run(async()=>{await verifyLive(reviewedPacket);savePacket(reviewedPacket,centerProof)})}>{t("Download signature","Tải chữ ký")} .bmqsig</button></>:<>
          <KeyFields t={t} value={centerKey} change={chooseCenterKey} title={t("Signer backup","Tệp .bmq của người ký")}/>
          <label><input type="checkbox" checked={centerOK} onChange={e=>acceptCenter(e.target.checked)}/>{t("I checked and authorize this exact action.","Tôi đã đối chiếu và đồng ý đúng hành động này.")}</label>
          <button className={s.gold} disabled={!centerKey.file||!centerKey.password||!centerOK} onClick={()=>run(centerSign)}>{t("Sign and download","Ký và tải")} .bmqsig</button>
        </>}
      </>}
      <details><summary>Recovery Kit · {t("Inheritance","Kế thừa")}</summary><p>{t("On a disconnected device, inspect the request in OfflineSigner.html. Keep the .bmq file and password with the key holder. Return only the .bmqsig to the NFT owner. Record the collection, ID and fingerprint separately.","Trên máy ngắt mạng, kiểm tra yêu cầu bằng OfflineSigner.html. Người giữ khóa giữ riêng .bmq và mật khẩu. Chỉ gửi lại .bmqsig cho chủ NFT. Ghi riêng hợp đồng, ID và mã khóa cho người thừa kế.")}</p></details>
    </section>}
    {manage&&!noProof&&<div className={s.notes}><h3>{t("Who holds the current key?","Ai giữ chìa khóa hiện tại?")}</h3>
     <div className={s.choices}>{[false,true].map(v=><button key={String(v)} aria-pressed={separate===v} onClick={()=>{if(v!==separate){reset();chooseSeparate(v);setKey(empty);verify(undefined)}}}>{v?t("Separate signer","Người khác giữ khóa"):t("I hold the key","Tôi giữ chìa khóa")}</button>)}</div>
     <p>{separate?t("Export the request below. Ask the key holder to sign it in Keys or OfflineSigner. Import the signed file here.","Xuất yêu cầu bên dưới. Người giữ khóa ký ở tab Chìa khóa hoặc OfflineSigner. Nhập lại tệp chữ ký tại đây."):t("The file test is optional. Confirm the terms and sign below. The signature fills automatically.","Ký thử chỉ kiểm tra tệp. Xác nhận điều khoản rồi ký yêu cầu bên dưới. Chữ ký sẽ tự điền.")}</p>
    </div>}
    {showKeys&&<div className={create?s.keyLayout:s.notes}><div>
    <h2><span className={s.keyGem}>◆</span> ML-DSA-65 · {t("Quantum key","Chìa khóa Quantum")}</h2>
    {(create||view===10)&&<div className={s.choices}>
      <button aria-pressed={keyRoute==="new"} onClick={()=>changeRoute("new")}>{t("Create a key","Tạo khóa mới")}</button>
      <button aria-pressed={keyRoute==="import"} onClick={()=>changeRoute("import")}>{t("I have a .bmq","Đã có tệp .bmq")}</button>
      {create&&<button aria-pressed={external} onClick={()=>changeRoute("remote")}>{t("Separate key holder","Người khác giữ khóa")}</button>}
    </div>}
    {create&&<p className={s.notice}>{t("Step 5 of 6 · Save → reopen → verify → review. Test signatures do not create a chest or cost gas.","Bước 5/6 · Lưu tệp → mở lại → ký thử → kiểm tra. Ký thử không tạo rương và không tốn gas.")}</p>}
    {(create||view===10)&&<details><summary>{t("How do the two keys work?","Hai khóa hoạt động thế nào?")}</summary>
      <ol>
        <li>{t("The wallet pays and submits the transaction. The NFT recipient may differ.","Ví nạp trả tiền và gửi giao dịch. Ví nhận NFT có thể là ví khác.")}</li>
        <li>{t("Generate a separate ML-DSA key here or in Keys. Save the encrypted .bmq file and store its password elsewhere.","Tạo khóa ML-DSA riêng tại đây hoặc trong Chìa khóa. Lưu tệp .bmq đã mã hóa và cất mật khẩu ở nơi khác.")}</li>
        <li>{t("Load the saved file. Sign a test message locally, compare the fingerprint and keep an independent copy.","Mở tệp đã lưu, ký thử trên máy, đối chiếu mã khóa và giữ thêm một bản sao độc lập.")}</li>
        <li>{t("At review, verify terms and sign with ML-DSA before confirming in your wallet. If someone else signs, agree on the same expiry first.","Khi xác nhận, kiểm tra điều khoản và ký ML-DSA trước khi gửi qua ví. Nếu người khác ký, thống nhất hạn chữ ký trước.")}</li>
      </ol></details>}
    {external?<><p>{t("The key holder verifies their own backup in step 5, then signs identical terms in step 6. Obtain the fingerprint separately. Paste only the signature at review. Never request the password or file.","Người giữ khóa tự kiểm tra bản sao lưu ở bước 5, nhập cùng điều khoản và hạn ký ở bước 6 rồi ký trên máy của họ. Đối chiếu mã khóa qua kênh khác. Chỉ nhận chữ ký, không nhận tệp hay mật khẩu.")}</p>
      <label>{t("Expected key fingerprint","Mã khóa cần đối chiếu")}<input placeholder="0x…" value={expected} onChange={e=>{reset();expect(e.target.value.trim())}}/></label></>:<>
    {!live && <p className={s.notice}>{t("Preview on chain ","Bản xem trước trên mạng ")}{chain}{t(" · No Quantum deployment configured. Test a disposable key here. Deposits and wallet transactions are disabled."," · Chưa cấu hình hợp đồng Quantum. Có thể thử bằng khóa dùng thử. Không thể nạp tiền hoặc gửi giao dịch.")}</p>}
    <div className={s.keyHelp}>
      <p>{t("Use a fresh key per chest. Never enter a wallet seed or send your file to anyone.","Dùng khóa riêng cho từng rương. Không nhập seed ví hay gửi tệp cho người khác.")}</p>
      <details><summary>{t("Safe storage","Cách bảo quản khóa")}</summary>
    {canGenerate&&<p className={s.notice}>{t("Use a fresh key for every chest. Reopen your backup and verify its fingerprint before funding. Never upload a backup or password to a website you do not trust.","Dùng khóa mới cho mỗi rương. Nhập lại bản sao lưu và đối chiếu mã khóa trước khi nạp. Không đưa tệp khóa hoặc mật khẩu lên trang không tin cậy.")}</p>}
    {canGenerate&&<p>{t("Generate a separate encrypted .bmq file for each chest. Keep the file and password apart. Use only a trusted device. Keys stay in this browser tab until you leave.","Tạo tệp .bmq mã hóa riêng cho từng rương. Cất mật khẩu và tệp ở hai nơi. Chỉ dùng thiết bị tin cậy. Đóng tab sau khi dùng.")}</p>}
    <p>{t("Never use your wallet seed. A lost file or forgotten password cannot be recovered by an admin.","Không dùng cụm từ khôi phục ví. Admin không thể cấp lại tệp hoặc mật khẩu.")}</p>
      </details>
    </div>
    <div className={s.keySteps}>
      {canGenerate&&keyRoute==="new"&&<div><h3>01 · {t("Encrypt and save","Mã hóa và lưu")}</h3><label>{t("New password · 12+ characters","Mật khẩu mới · ít nhất 12 ký tự")}<input type={reveal?"text":"password"} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label>{t("Repeat password","Nhập lại mật khẩu")}<input type={reveal?"text":"password"} autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)}/></label>
      <button onClick={()=>showPassword(!reveal)}>{reveal?t("Hide password","Ẩn mật khẩu"):t("Show password","Hiện mật khẩu")}</button>
      <meter min="0" max="20" low={12} high={16} optimum={20} value={password.length} aria-label={t("Password length","Độ dài mật khẩu")}/>
      <p>{password.length<12?t("Use at least 12 characters","Cần ít nhất 12 ký tự"):t("Length OK. Use a unique passphrase.","Đủ độ dài. Hãy dùng mật khẩu riêng.")} · {password.length}/12</p>
      {repeat&&password!==repeat&&<p role="alert">{t("Passwords differ.","Hai mật khẩu chưa khớp.")}</p>}
      <button disabled={password.length<12||repeat!==password} onClick={()=>run(generate)}>{t("Generate & download key","Tạo và tải chìa khóa")}</button>
      {created&&<><p>{t("Download requested. Select that file below.","Đã yêu cầu tải. Chọn lại tệp vừa lưu ngay bên dưới.")}</p><CopyValue value={created} t={t}/></>}</div>}
      <div id="quantum-restore"><h3>{canGenerate&&keyRoute==="new"?"02":"01"} · {t("Restore and test","Mở lại và ký thử")}</h3>{keyRoute==="new"&&!created&&<p>{t("Already saved a fresh key? You can verify it here too.","Nếu đã lưu khóa mới, bạn có thể chọn tệp ngay tại đây.")}</p>}<KeyFields title={create||view===10?t("Choose the saved .bmq file","Chọn tệp .bmq đã lưu"):t("Current key","Khóa hiện tại")} t={t} value={key} change={v=>{if(manage&&v.file===key.file){markLocal("");markChecked("");setProof("");setMessage("")}else reset();verify(undefined);setKey(v)}}/>
      {message&&!verified&&<p role="status">{message}</p>}
      <button disabled={!key.file||!key.password} onClick={()=>run(check)}>{t("Verify file & test signature","Kiểm tra tệp và ký thử")}</button></div>
    </div>
    {verified&&<p className={s.notice}>✓ {t("Verified backup","Đã kiểm tra bản sao lưu")} · {verified} <button type="button" onClick={()=>run(async()=>{await navigator.clipboard.writeText(verified);setMessage(t("Fingerprint copied","Đã sao chép mã khóa"))})}>{t("Copy fingerprint","Sao chép mã khóa")}</button></p>}
    </>}
    </div>
    {create&&<div className={s.keySide} data-state={busy?"busy":verified?"verified":key.file?"file":created?"saved":"start"}>
      <div className={s.keyCat} aria-hidden="true"><i/></div>
      <h3>{t("Key checklist","Trạng thái chìa khóa")}</h3>
      {[[!!address&&chainId===chain,t("Wallet on X Layer","Ví trên X Layer")],...(external?[[keyOK,t("Fingerprint format","Đúng định dạng mã khóa")]]:[
      ...(keyRoute==="new"&&(created||!key.file)?[[!!created,t("Download requested","Đã yêu cầu tải tệp")]]:[]),
      [!!key.file,t("Backup selected","Đã chọn bản sao lưu")],
      [!!verified,t("Local signature verified","Ký thử hợp lệ")],
      ...(created?[[!!verified,t("Original key matches","Khớp khóa vừa tạo")]]:[]),
      ...(live?[[!!verified,t("Unused at last check","Chưa dùng khi kiểm tra")]]:[])
      ])].map(([yes,name])=><div key={String(name)}><b>{yes?"✓":"○"}</b> {name}</div>)}
      <p>{external?t("Exchange the fingerprint and signature only. Never exchange a password or backup.","Chỉ trao mã khóa và chữ ký. Không gửi mật khẩu hoặc tệp."):t("Keep the password and file in different places. Admin cannot restore them.","Lưu tệp và mật khẩu ở hai nơi. Admin không thể cấp lại.")}</p>
      <details><summary>Recovery Kit</summary><p>{t("Archive OfflineSigner.html and WalletBridge.html with their checksums. Keep the NFT ID, chain, collection and fingerprint. Test recovery on a disconnected device.","Lưu OfflineSigner.html và WalletBridge.html cùng mã kiểm tra, ID rương, mạng, hợp đồng và mã khóa. Thử phục hồi trên thiết bị ngắt mạng.")}</p></details>
    </div>}
    </div>}
    {(manage||review)&&<>
    <div onChange={reset}>
    {op===2 && <><p>{t("Generate and back up a second file above. Import both files. Every old copy stops working once confirmed.","Tạo và sao lưu tệp thứ hai ở trên. Nhập cả hai tệp. Khi giao dịch thành công, mọi bản sao cũ hết hiệu lực.")}</p><KeyFields t={t} title={t("New key","Khóa mới")} value={next} change={setNext}/></>}
    {!noProof&&<label>{t("Signature expiry · Unix seconds, up to 30 days","Hạn chữ ký · giây Unix, tối đa 30 ngày")}<input type="number" value={expires} onChange={e=>setExpires(Number(e.target.value))}/></label>}
    {!noProof&&Number.isFinite(expires)&&<Countdown until={expires} blockTime={chainNow()} t={t}/>}
    {!noProof&&<div className={s.choices}>{[15,60,1440,4320,10080,43200].map(m=><button key={m} onClick={()=>{reset();setExpires(chainNow()+60*m)}}>{m<60?"15 min":m<1440?"1 h":m/1440+t(" days"," ngày")}</button>)}</div>}
    {op===4&&<KeyFields t={t} title={t("Recipient only · new key","Chỉ người nhận · khóa mới")} value={next} change={setNext}/>}
    {!noProof&&<p>{t("Prefer short expiries. Changes to the chest can invalidate signatures. Share only the required signed data and verify the exact request on both devices.","Ưu tiên hạn ký ngắn. Thay đổi rương có thể làm chữ ký hết hiệu lực. Chỉ chia sẻ dữ liệu đã ký cần thiết và đối chiếu yêu cầu trên cả hai thiết bị.")}</p>}
    {create&&<p className={s.notice}>{t("Avoid rebase tokens. If the token balance falls, withdrawals can stop for that token in the affected vault. Partners claim separately after release.","Tránh token rebase. Nếu token tự giảm số dư, việc rút token đó trong vault bị thiếu có thể bị chặn. Đối tác tự nhận phần của mình sau khi giải ngân.")}</p>}
    </div>
    {create&&release&&<p className={s.warning}>{t("Key Release allows the key holder to trigger payout after unlock without the owner's wallet. Do not use this for strict two-party custody.","Key Release cho phép người giữ khóa kích hoạt giải ngân sau hạn mà không cần ví chủ rương. Không dùng nếu bắt buộc hai bên cùng đồng ý.")}</p>}
    </>}
    {(manage||review||(create&&step===2))&&<>
    <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{t("I checked the recipients, terms and backups. I accept the risk of permanent loss.","Tôi đã kiểm tra người nhận, điều khoản và bản sao lưu. Tôi chấp nhận nguy cơ mất tài sản vĩnh viễn.")}</label>
    {review&&<label><input type="checkbox" checked={ack} onChange={e=>acknowledge(e.target.checked)}/>{external?t("I confirmed the key holder’s fingerprint separately.","Tôi đã đối chiếu mã khóa riêng với người giữ khóa."):t("I have saved the file and password separately.","Tôi đã cất tệp và mật khẩu ở hai nơi riêng.")}</label>}
    </>}
    {(manage||review)&&<>
    {op===4&&<>
      <p className={s.notice}>{t("Use the same NFT, recipient and exact expiry on both devices. Recipient signs first with the new key and receiving wallet. Share only the resulting bundle. Sender checks the fingerprint, signs with the current key and submits. This commits the NFT without return rights and does not settle a sale.","Hai thiết bị nhập cùng ID, ví nhận và hạn ký chính xác. Người nhận ký trước bằng khóa mới và ví nhận, chỉ gửi gói chữ ký bên dưới. Người gửi đối chiếu mã khóa rồi ký bằng khóa hiện tại và gửi giao dịch. Rương không còn quyền trả sau khi đổi khóa. Giao dịch không bao gồm tiền mua bán.")}</p>
      <button disabled={!canSend||!confirmed||!detail||!next.file||target.toLowerCase()!==address?.toLowerCase()} onClick={()=>run(()=>act(false,true))}>{t("Recipient · sign acceptance","Người nhận · ký chấp thuận")}</button>
      <label>{t("Recipient signatures · copy or paste","Gói chữ ký người nhận · sao chép hoặc dán")}<textarea value={acceptance} onChange={e=>{setProof("");setConfirmed(false);setAcceptance(e.target.value.trim())}}/></label>
      {/^0x[0-9a-f]{10524,}$/i.test(acceptance)&&<p>{t("New key fingerprint","Mã khóa mới")} · {keccak256(acceptance.slice(0,3906) as Hex)}</p>}
    </>}
    {!noProof&&<>
      {reason&&<p className={s.notice}>{reason}</p>}
      {otherSigner&&<><p className={s.warning}>{t("Send only the request and signed file privately. A Key Release signature may be submitted by anyone.","Trao riêng tệp yêu cầu và chữ ký. Bất kỳ ai có chữ ký Key Release hợp lệ đều có thể gửi lệnh giải ngân.")}</p>
        <button disabled={!canPrepare} onClick={()=>run(()=>act(false,false,"request"))}>{t("Download request","Tải yêu cầu")} .bmqreq</button>
        <label>{t("Import signed file","Nhập chữ ký")} .bmqsig<input type="file" accept=".bmqsig" disabled={!canPrepare} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void run(()=>importProof(f))}}/></label>
      </>}
      {!otherSigner&&<button className={s.gold} disabled={!!reason||review&&!ack||invalidPayout||depositBlocked||(op===5&&contractSender&&!returnChecked)||(op===13&&(closed||!keyRelease||sender!==zeroAddress))||(op===9&&!found)||(op===0&&size>20n)||(op===1&&!chosen.length)||(create&&fee===undefined)||!live||!confirmed||(op===4&&!acceptance)||!key.file||(create&&(!keyOK||external))||(!create&&!detail)} onClick={()=>run(()=>act(false))}>{op===4?t("Sender · sign with current key","Người gửi · ký bằng khóa hiện tại"):manage?t("Sign request","Ký yêu cầu")+" · "+options[op>=13?op-3:op]:t("Sign locally","Ký trên thiết bị")}</button>}
      {proof&&!pending&&!busy&&<div role="status" className={s.signed}><strong>{signed?t("ML-DSA-65 signed locally","Đã ký ML-DSA-65 trên thiết bị"):checkedProof===proof?t("Signature verified","Đã kiểm tra chữ ký"):t("Signature entered · verification pending","Đã nhập chữ ký · chờ kiểm tra")}</strong>
        <p>{t("Nothing has been sent yet. Review and confirm in your wallet to submit.","Chưa gửi giao dịch. Hãy kiểm tra và xác nhận trong ví để gửi.")}</p>
        {review&&<CopyValue t={t} value={external?expected:verified||"—"}/>}
        <Countdown until={expires} blockTime={chainNow()} t={t}/></div>}
      {proof&&<div className={s.choices}>
      {proof&&<button onClick={()=>run(async()=>{await navigator.clipboard.writeText(proof);setMessage(t("Signature copied. Share only with the intended submitter.","Đã sao chép chữ ký. Chỉ chia sẻ với người gửi giao dịch đã thỏa thuận."))})}>{t("Copy signature","Sao chép chữ ký")}</button>}
        <button disabled={!canPrepare} onClick={()=>run(()=>act(false,false,"export"))}>{t("Download signature","Tải chữ ký")} .bmqsig</button>
        <button disabled={!canPrepare} onClick={()=>run(()=>act(false,false,"check"))}>{t("Verify signature","Kiểm tra chữ ký")}</button>
      </div>}
      <details open={otherSigner}><summary>{t("Advanced · signature data","Nâng cao · dữ liệu chữ ký")}</summary>
      <label>{t("ML-DSA proof · copy or paste","Chữ ký ML-DSA · sao chép hoặc dán")}<textarea readOnly={!otherSigner} value={proof} onChange={e=>{markLocal("");markChecked("");setProof(e.target.value.trim());setConfirmed(false)}}/></label>
      {create && /^0x[0-9a-f]{10522}$/i.test(proof) && <p>{t("Compare this key fingerprint with the backup holder before sealing. ","Đối chiếu mã khóa này với người giữ bản sao lưu trước khi niêm phong. ")}{keccak256(proof.slice(0,3906) as Hex)}</p>}
      </details>
    </>}
    <div className={s.submitBar}>
    {manage&&<span role="status">{!detail?t("Check the ID first","Kiểm tra ID rương trước"):actionIssue?actionIssue:!canSend?t("Connect the wallet on X Layer","Kết nối ví trên X Layer"):!confirmed?t("Confirm the terms","Xác nhận điều khoản"):!noProof&&!proof?t("Sign the request first","Ký yêu cầu trước"):!noProof&&!signed&&proof!==checkedProof?t("Verify the signature","Kiểm tra chữ ký"):t("Review the wallet prompt","Kiểm tra thông tin trong ví")}</span>}
    <button className={s.submit} disabled={!!actionIssue||review&&!ack||invalidPayout||depositBlocked||(op===5&&contractSender&&!returnChecked)||(op===13&&(closed||!keyRelease||sender!==zeroAddress))||(op===9&&!found)||((op===7||op===8)&&closed)||(op===0&&size>20n)||(op===1&&!chosen.length)||((op===5||op===6)&&sender===zeroAddress)||(op===4&&!acceptance)||(create&&fee===undefined)||!ready||(!noProof&&(!proof||!signed&&proof!==checkedProof))} onClick={()=>run(()=>act(true))}>{op===5?t("Return entire NFT","Trả toàn bộ NFT"):op===6?t("Waive return permanently","Xác nhận bỏ quyền trả"):t("Review in wallet","Kiểm tra trong ví")}</button></div>
    </>}
    </div>
    {live && celebration!==null && <div className={s.art}>
      <div aria-hidden="true" dangerouslySetInnerHTML={{__html:guardianReceipt(celebration===2)}}/>
      <strong>{celebration===-1?t("Chest sealed","Đã niêm phong rương"):celebration===2?t("New key forged","Đã đúc khóa mới"):t("Treasure released","Đã mở kho báu")}</strong>
    </div>}
    {lastId&&view!==-2&&<button onClick={()=>{setId(lastId);go(-2)}}>{t("View updated NFT","Xem NFT mới cập nhật")} #{lastId}</button>}
    {review&&!sealed&&!live&&<p className={s.warning}>{t("Preview only. Transaction signing starts after the collection is verified.","Đang xem thử. Chỉ mở ký giao dịch sau khi xác minh địa chỉ collection.")}</p>}
    {create&&step===1&&!termsOK&&<p>{t("Enter valid funding and recipient wallets. A partner requires both an address and a share.","Cần đúng ví nạp và ví nhận. Nếu chia tài sản, điền cả địa chỉ đối tác lẫn tỷ lệ.")}</p>}
    {create&&sealed&&<button onClick={()=>{setSealed(false);showTicket(undefined);setRows([emptyRow]);setPartner("");setBps("0");setPolicy(0);setUnlock("");setPartnerProof("");setCreator(address??"");setTarget("");setLastId("");setExpires(chainNow()+3600);reset();setStep(0)}}>{t("Create another chest","Tạo rương khác")}</button>}
    {create&&!sealed&&step>0&&<div className={s.stepButtons}>
      {step>0&&<button onClick={()=>{reset();setStep(step-1)}}>← {t("Back","Quay lại")}</button>}
      {step<5&&<button className={s.gold} disabled={step===1?!termsOK:step===2?!totals||quick&&!termsOK:step===3?!!unlock&&(!unlockSeconds||unlockSeconds<=chainNow()):!keyOK} onClick={()=>{reset();setStep(step+1)}}>{t("Continue","Tiếp tục")} →</button>}
    </div>}
    {(busy||message&&(!showKeys||verified||external))&&<p className={s.feedback} role="status">{busy?phase||t("Working…","Đang xử lý…"):message}</p>}
  </fieldset>}</>;
}
