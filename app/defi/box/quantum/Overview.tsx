"use client";

import {useState,useRef,useEffect} from "react";
import {ChevronLeft,ChevronRight,ShieldCheck,LockKeyhole,Clock3,KeyRound,Box,Layers,ArrowDownToLine,ArrowUpFromLine,Send,Copy,Check,Image as Picture,Coins} from "lucide-react";
import {useAccount,usePublicClient,useReadContract} from "wagmi";
import {cue} from "./effects";
import {readChest,useChest} from "./snapshot";
import {zeroAddress,erc20Abi,formatUnits,formatEther, type Address} from "viem";

import {chest,tierDays,tiers} from "./chest";
import {standards} from "./Assets";
import s from "./quantum.module.css";

type Text=(en:string,vn:string)=>string;
const tierColors=["#eca879","#cfdef5","#ffd27d","#c2fff5","#59e8da","#ba9df9","#ffa557","#acbcff","#fff1bb"];
function Amount({address,chain,raw,t}:{address:Address;chain:number;raw:string;t:Text}){
  const opts={address,chainId:chain,abi:erc20Abi};
  const {data:digits}=useReadContract({...opts,functionName:"decimals"});
  const {data:symbol}=useReadContract({...opts,functionName:"symbol"});
  return <b title={raw}>{digits===undefined?raw+" "+t("raw","gốc"):formatUnits(BigInt(raw),digits)} {symbol?.slice(0,12)}</b>
}
const samples=[
  {id:128,style:0,level:2,pct:36,until:"2028-07-16T08:00:00Z",duration:730},
  {id:246,style:1,level:1,pct:100,until:"2026-12-01T15:00:00Z",duration:180},
  {id:512,style:2,level:4,pct:82,until:"2028-03-24T09:30:00Z",duration:2190},
  {id:888,style:3,level:8,pct:2,until:"2127-01-01T00:00:00Z",duration:37230},
  {id:999,style:0,level:2,pct:100,until:"2026-10-01T00:00:00Z",duration:365}
];
const demo=[
  ["OKB","100",0],["USDT","10,000",1],["BANMAO","1,250,000",1],
  ["BanmaoKing","#128",2],["BanmaoKing","#999",2],["Crystal · #87","× 10",3]
] as const;
function AddressValue({value,t}:{value:string;t:Text}){
  const [copied,set]=useState(false);
  return <button className={s.address} title={value} aria-label={t("Copy ","Sao chép ")+value} onClick={async()=>{
    try{await navigator.clipboard.writeText(value);set(true);setTimeout(()=>set(false),1500)}catch{window.prompt(t("Copy address","Sao chép địa chỉ"),value)}
  }}>{value.slice(0,7)}…{value.slice(-5)}{copied?<Check/>:<Copy/>}</button>;
}
export function EmptyChoices({id,t,closed,review,compact=false,leave}:{id:string;t:Text;closed:boolean;review:()=>void;compact?:boolean;leave?:()=>void}){
  const [kept,keep]=useState(false);
  return <div className={s.keepsake} role="group" aria-label={t("Empty chest","Rương trống")+" #"+id}>
    <strong>EMPTY · #{id}</strong>
    <p>{t("Keep the NFT in your wallet for free. No signature or change to return rights.","Giữ NFT trong ví, không cần ký, không tốn gas và không đổi quyền trả rương.")}</p>
    <div className={s.keepButtons}>
      <button type="button" onClick={()=>{keep(true);leave?.()}}>{t("Keep as a souvenir","Giữ làm kỷ niệm")}</button>
      <button type="button" className={s.burnChoice} onClick={()=>{keep(false);review()}}>{t("Burn NFT permanently","Đốt NFT vĩnh viễn")}</button>
    </div>
    {kept&&<p role="status">{t("NFT kept. You can still burn it later.","NFT vẫn trong ví. Bạn có thể đốt sau nếu muốn.")}</p>}
    <p>{t("Burning cannot be undone. Check for unlisted tokens first. This button opens a review only.","Đốt không thể hoàn tác. Kiểm tra token gửi nhầm trước. Nút đốt chỉ mở bước kiểm tra.")}</p>
    {!compact&&<p>{closed?t("Deposits are closed.","Đã đóng nạp."):t("Close deposits permanently before burning.","Cần đóng nạp vĩnh viễn trước khi đốt.")} {t("The owner needs the current Quantum key and gas. After burning, tokens left in or sent to the vault may be lost forever.","Chủ NFT cần khóa Quantum hiện tại và phí gas. Sau khi đốt, token còn sót hoặc gửi tiếp vào vault có thể mất vĩnh viễn.")}</p>}
  </div>;
}

export default function Overview({t,chain,collection,id,action,guide}:{t:Text;chain:number;collection?:Address;id:string;action:(op:number)=>void;guide:()=>void}){
  const {address}=useAccount();
  const [index,setIndex]=useState(0),[tab,setTab]=useState(0),[start,setStart]=useState(0n);
  const [artMode,setArtMode]=useState<number|null>(null);
  const mode=artMode??(index===1?1:index===4?2:0);
  function selectSample(i:number){setIndex(i);setArtMode(null)}
  const example=samples[index],preview=!collection||!id;
  const valid=/^[1-9]\d{0,75}$/.test(id);
  const {snapshot,retired,error,pending,refresh}=useChest(chain,collection,valid?id:"",start);
  const dialog=useRef<HTMLDialogElement>(null);
  const [previewVersion,restart]=useState(0);
  const [failedImage,setFailedImage]=useState("");
  useEffect(()=>{if(snapshot&&snapshot.start===0n&&start>0n&&snapshot.counts===0n)setStart(0n)},[snapshot,start]);
  const existing=snapshot?.vault;
  const mine=!!address&&existing?.[0].toLowerCase()===address.toLowerCase();
  const wasLocked=useRef(false);
  useEffect(()=>{
    if(!snapshot||error)return;
    const locked=Number(snapshot.vault[1].terms.unlock)>snapshot.time;
    if(wasLocked.current&&!locked&&snapshot.counts>0n)void cue("cat");
    wasLocked.current=locked;
  },[snapshot,error]);
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{
    setElapsed(0);
    if(!snapshot||Number(snapshot.vault[1].terms.unlock)<=snapshot.time)return;
    const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-snapshot.at)/1000)),1000);
    return ()=>clearInterval(timer);
  },[snapshot]);
  if(!preview&&retired)return <div className={s.notes}>
    <h2>BURNED · #{id}</h2>
    <p>{t("This NFT was burned. Never send assets to its former vault. Existing partner claims remain available.","NFT này đã bị đốt. Không gửi tài sản vào vault cũ. Đối tác vẫn có thể nhận phần đã ghi nhận.")}</p>
    <a className={s.notice} href={"https://web3.okx.com/vi/explorer/x-layer/evm/address/"+retired} target="_blank" rel="noreferrer">{t("Vault history","Lịch sử vault")} ↗</a>
  </div>;
  const hasOpened=preview?mode!==0:snapshot?.opened===true;
  if(!preview&&(!valid||!snapshot))return <div role="status">{!valid?t("Select a chest or enter its ID.","Chọn rương hoặc nhập ID để xem."):error?t("Cannot read this NFT. Check its ID and network.","Không đọc được NFT. Kiểm tra ID và mạng."):t("Loading…","Đang tải…")}
    {valid&&<button disabled={pending} onClick={refresh}>{t("Reload from chain","Đọc lại từ blockchain")}</button>}</div>;
  const state=existing?.[1],terms=state?.terms;
  const token=existing?Number(id):example.id;
  const style=terms?.guardian??example.style;
  const unlock=terms?Number(terms.unlock):Date.parse(example.until)/1000;
  const duration=state?Math.max(0,unlock-Number(state.createdAt)):example.duration*86400;
  const left=state?Math.max(0,unlock-snapshot!.time):mode?0:Math.floor(duration*(100-example.pct)/100);
  const remaining=Math.max(0,left-elapsed);
  const pct=state?duration?Math.min(100,Math.max(0,Math.floor((duration-left)*100/duration))):100:mode?100:example.pct;
  const level=state?Math.max(0,tierDays.filter(n=>duration>=n*86400).length-1):example.level;
  const packed=preview?mode===2?0n:3n+(2n<<64n)+(1n<<128n):snapshot?.counts;
  const total=packed===undefined?0n:BigInt.asUintN(64,packed)+BigInt.asUintN(64,packed>>64n)+(packed>>128n);
  const until=!unlock?t("No time lock","Không khóa thời gian"):unlock>8640000000000?String(unlock)+" Unix":new Date(unlock*1000).toLocaleString(t("en-US","vi-VN"),{dateStyle:"medium",timeStyle:"long"});
  const names=[t("Personal","Cá nhân"),t("Gift","Tặng quà"),t("Shared","Đồng quản lý"),t("Legacy","Kế thừa")];
  const release=terms?terms.keyRelease:style===1;
  const icon=[Coins,Coins,Picture,Layers];
  const rows=preview?mode===2?[]:demo.map(([name,amount,kind])=>({name,amount,kind,token:""})):
    (snapshot?.page??[]).map(a=>({kind:a.kind,name:standards[a.kind]+(a.kind>=2?" #"+a.tokenId:""),amount:a.kind===0?formatEther(a.amount):String(a.amount),token:a.kind?a.token:""}));
  const local=packed!==undefined&&Number.isSafeInteger(token)&&unlock<=8640000000000?chest(style,pct,level,token,unlock,packed,left,hasOpened):"";
  const original=snapshot?.art&&failedImage!==snapshot.art.image?snapshot.art:undefined;
  const src=original?.image||(local?"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(local):"");
  const art=src?<img key={previewVersion} alt={names[style]+" #"+token} src={src} onError={()=>{if(original)setFailedImage(original.image)}}/>:<p>{t("Image unavailable","Không có hình")}</p>;
  const source=error?t("Cached · read failed","Bản cũ · lỗi đọc"):original?"On-chain SVG":preview?t("Sample SVG","SVG mẫu"):t("Local fallback","Minh họa dự phòng");
  const explorer=chain===196?"https://web3.okx.com/vi/explorer/x-layer/evm":"https://www.okx.com/web3/explorer/xlayer-test";
  return <div className={s.dashboard} style={{"--tier":tierColors[level]} as React.CSSProperties}>
    <div className={s.showcase}>
      <div className={s.arthead}>
        <span>{preview?t("SAMPLE","MẪU"):"NFT"} · #{preview?token:id}</span>
        {preview&&<div>{[ChevronLeft,ChevronRight].map((Icon,i)=><button key={i} aria-label={i?t("Next chest","Rương sau"):t("Previous chest","Rương trước")} onClick={()=>selectSample((index+(i?1:samples.length-1))%samples.length)}><Icon/></button>)}</div>}
      </div>
      <div className={s.illustration}>{art}</div>
      <div className={s.sync}><strong>{source}</strong>
      {snapshot&&<span>{t("Block","Khối")} #{String(snapshot.blockNumber)} · {new Date(snapshot.at).toLocaleTimeString()}</span>}</div>
      <div className={s.tools}>
        {preview&&<button onClick={()=>restart(n=>n+1)}>{t("↻ Replay sample","↻ Phát lại mẫu")}</button>}
        {!preview&&<button disabled={pending} onClick={()=>{setFailedImage("");refresh()}}>{pending?t("Syncing…","Đang đồng bộ…"):t("↻ Reload from chain","↻ Đọc lại từ blockchain")}</button>}
        {src&&<><button onClick={()=>dialog.current?.showModal()}>{t("Expand","Phóng to")}</button>
        <a download={"BanmaoBoxQuantum-"+token+(original?"":"-preview")+".svg"} href={src}>{original?t("Save SVG","Tải SVG"):t("Save preview","Tải mẫu")}</a></>}
        {existing&&<a href={explorer+"/address/"+collection} target="_blank" rel="noopener noreferrer">Explorer ↗</a>}
      </div>
      <dialog ref={dialog} className={s.zoom}><button onClick={()=>dialog.current?.close()}>{t("Close","Đóng")} ×</button>{art}</dialog>
      {original&&<details className={s.json}><summary>Metadata JSON</summary><pre>{JSON.stringify(JSON.parse(original.raw),null,2)}</pre></details>}
      {preview&&<div className={s.artModes}>{[t("Closed","Đóng"),t("Open","Đã mở"),t("Empty","Trống")].map((name,i)=><button type="button" key={i} aria-pressed={mode===i} onClick={()=>setArtMode(i)}>{name}</button>)}</div>}
      {preview&&<div className={s.dots}>{samples.map((a,i)=><button key={a.id} aria-label={names[i]??"Empty"} aria-pressed={index===i} onClick={()=>selectSample(i)}/>)}</div>}
      <p>{preview?t("Sample data · no real balances","Dữ liệu mẫu · không phải số dư thật"):original?t("Refresh reads the chain. External wallets may cache artwork.","Đọc trực tiếp blockchain. Ví khác có thể vẫn lưu ảnh cũ."):t("Original image unavailable. Verify holdings on chain.","Không đọc được ảnh gốc. Kiểm tra tài sản trên chuỗi.")}</p>
    </div>
    <div className={s.record}>
      <div className={s.arthead}><span className={s.rank}>LV.{level+1} · {tiers[level]}</span><span className={s.pill}><LockKeyhole/>{packed===0n?t("Empty","Trống"):hasOpened?t("Opened","Đã mở"):pct===100?t("Time elapsed","Đã đến hạn"):t("Locked","Đang khóa")}</span></div>
      <h2>{names[style]} <span>#{preview?token:id}</span></h2>
      <div className={s.duration}><span>{t("Unlock progress","Tiến độ mở khóa")}</span><b>{pct}%</b>
        <progress max={100} value={pct} aria-label={t("Unlock progress","Tiến độ mở khóa")}/></div>
      <div className={s.infoGrid}>
        <div><small><ShieldCheck/>{t("Opening","Quyền mở")}</small><b>{release?t("Key Release","Khóa kích hoạt mở"):t("Dual Consent","Ví và khóa cùng ký")}</b></div>
        <div><small><KeyRound/>{t("Transfer","Chuyển NFT")}</small><b>{terms?.independent?t("Independent","Chỉ cần ví"):t("Protected","Cần cả hai")}</b></div>
        <div><small><Clock3/>{t("Unlock","Hạn mở")}</small><b>{until}</b></div>
        <div><small><Box/>{t("Positions","Mục tài sản")}</small><b>{packed===undefined?"—":String(total)} · {t("Isolated vault","Vault riêng")}</b></div>
      </div>
      {state&&<div className={s.sync}><span>{state.depositsClosed?t("Deposits closed","Đã đóng nạp"):state.terms.policy===2&&snapshot?.sender===zeroAddress?t("Open contributions","Nạp công khai"):t("Owner deposits","Chủ rương nạp")}</span><span>{t("Key generation","Đời khóa")} {String(state.generation)}</span>
        {state.terms.partnerBps>0&&<span>Partner {state.terms.partnerBps/100}% · <AddressValue value={state.terms.partner} t={t}/></span>}</div>}
      {existing&&<div className={s.choices}>{t("Owner","Chủ NFT")} <AddressValue value={existing[0]} t={t}/> Vault <AddressValue value={existing[2]} t={t}/></div>}
      {!preview&&!error&&existing&&snapshot?.counts===0n&&address?.toLowerCase()===existing[0].toLowerCase()&&
        <EmptyChoices id={id} t={t} closed={existing[1].depositsClosed} review={()=>action(14)}/>}
      {mine&&existing&&snapshot?.sender&&snapshot?.sender!==zeroAddress&&<div className={s.warning}>
        <strong>{t("Return option active","Rương vẫn có thể trả lại")}</strong>
        <p>{t("Previous sender","Người gửi trước")} <AddressValue value={snapshot?.sender} t={t}/></p>
        <p>{t("Outside deposits and Finalize are blocked. Only the current owner can choose. Keeping waives return for this ownership period. Check the key before committing.","Đang chặn nạp bên ngoài và Finalize. Chỉ chủ NFT hiện tại được chọn. Hãy kiểm tra khóa trước khi từ bỏ quyền trả trong lần sở hữu này.")}</p>
        <div className={s.choices}><button onClick={()=>action(6)}>{t("Review keeping","Xác nhận giữ rương")}</button><button onClick={()=>action(5)}>{t("Review return","Xem cách trả rương")}</button></div>
      </div>}
      <div className={s.subnav}>{[t("Assets","Tài sản"),t("Activity","Hoạt động"),t("Security","Bảo mật"),t("Inheritance","Kế thừa")].map((x,i)=><button key={i} aria-pressed={i===tab} onClick={()=>setTab(i)}>{x}</button>)}</div>
      {tab===0?<div>
        <div className={s.assetTitle}><span>{t("Asset","Tài sản")}</span><span>{preview?t("Sample amount","Số lượng mẫu"):t("Balance","Số dư")}</span></div>
        {!preview&&error&&<p role="alert">{t("Inventory unavailable. Refresh before signing.","Không thể đọc danh mục. Hãy tải lại trước khi ký.")}</p>}
        {packed===0n&&<p>{t("Empty keepsake. Check surplus before retiring.","Rương trống lưu niệm. Kiểm tra phần dư trước khi hủy.")}</p>}
        {rows.map(({kind,name,token,amount},i)=>{const Icon=icon[kind];return <div className={s.assetRow} key={i}>
          <span data-kind={kind}><Icon/></span><div><b>{name}</b>{token&&<AddressValue t={t} value={token}/>}</div>
          <small>{kind?standards[kind]:"Native"}</small>{!preview&&kind===1&&token?<Amount address={token as Address} chain={chain} raw={amount} t={t}/>:<b>{amount}</b>}
        </div>})}
        {!preview&&total>20n&&<div className={s.choices}><button disabled={pending||!snapshot?.start} onClick={()=>setStart(snapshot!.start-20n)}>←</button>{String((snapshot?.start??0n)+1n)} / {String(total)}<button disabled={pending||(snapshot?.start??0n)+20n>=total} onClick={()=>setStart(snapshot!.start+20n)}>→</button></div>}
      </div>:tab===1?<div className={s.notes}>
        <h3>{t("Chest activity","Hoạt động của rương")}</h3>
        <p>{t("Sealed","Niêm phong")} · {new Date((state?Number(state.createdAt):unlock-duration)*1000).toISOString().slice(0,16).replace("T"," ")} UTC</p>
        <p>{t("Transfers","Lượt chuyển")} · {String(state?.transfers??(style===1?1:0))}</p>
        <p>{t("Key generation","Đời khóa")} · {String(state?.generation??1)}</p>
        <p>{t("Deposits","Nạp thêm")} · {(state?state.depositsClosed:style!==0)?t("Closed","Đã đóng"):t("Open","Đang mở")}</p>
        {existing&&<a className={s.notice} href={"https://www.okx.com/web3/explorer/"+(chain===196?"xlayer":"xlayer-test")+"/address/"+existing[2]} target="_blank" rel="noopener noreferrer">{t("Vault transactions","Giao dịch của vault")} ↗</a>}
      </div>:tab===2?<div className={s.notes}>
        <h3>ML-DSA-65 · {release?"Key Release":"Dual Consent"}</h3>
        <p>{release?t("After unlock the key holder can trigger payment without the owner's approval.","Sau hạn mở, người giữ khóa có thể kích hoạt chi trả mà không cần chủ NFT."):t("Opening requires the NFT owner's wallet and the current quantum key.","Cần ví chủ NFT và khóa Quantum hiện tại để mở.")}</p>
        {state&&<p>{t("Key fingerprint","Mã khóa")} · {state.key}</p>}
        <p>{t("A transfer preserves the old key unless you also rekey. No admin can restore a lost key.","Chuyển thường giữ khóa cũ. Muốn thu hồi khóa cũ, hãy đổi khóa. Admin không thể khôi phục khóa bị mất.")}</p>
        <button onClick={guide}>{t("Safety checklist","Kiểm tra an toàn")}</button>
      </div>:<div className={s.notes}><h3>{t("Plan the handover","Chuẩn bị bàn giao")}</h3>
        <p>{t("Store the wallet and encrypted key separately. Test the backup with the intended holders. The contract cannot identify heirs.","Lưu ví và khóa mã hóa ở hai nơi riêng. Kiểm tra bản sao lưu với người kế thừa. Hợp đồng không xác định người thừa kế.")}</p>
        <p>{t("Check the return address and waive return before adding family assets. Fixed recipients cannot be changed.","Kiểm tra địa chỉ nhận lại và bỏ quyền trả trước khi nạp tài sản gia đình. Không thể thay đổi đối tác cố định.")}</p><button onClick={guide}>{t("Read safeguards","Xem lưu ý")}</button></div>}
      {preview?<div className={s.choices}><button onClick={()=>action(-1)}>{t("Create a chest","Tạo rương mới")}</button><button onClick={guide}>{t("Safety guide","Hướng dẫn an toàn")}</button></div>:
      <div className={s.vaultActions}>
        {left>0&&<p>{t("Unlocks in","Còn")} {Math.floor(remaining/86400)}d {Math.floor(remaining%86400/3600)}h {Math.floor(remaining%3600/60)}m {remaining%60}s {remaining===0&&t("Reload to verify unlock","Tải lại để kiểm tra hạn mở")}</p>}
        {error?<p role="alert">{t("Reload before managing this chest.","Tải lại dữ liệu trước khi quản lý.")}</p>:state&&<>
          <div className={s.choices}>
            {left===0&&total>0n&&(mine||release)&&<>
              {total<=20n&&<button className={s.gold} onClick={()=>action(0)}><ArrowUpFromLine/>{t("Withdraw all","Rút toàn bộ")}</button>}
              <button onClick={()=>action(1)}>{t("Withdraw selected","Rút một phần")}</button>
            </>}
            {!state.depositsClosed&&(mine||terms?.policy===2&&snapshot?.sender===zeroAddress&&total>0n)&&<button onClick={()=>action(7)}><ArrowDownToLine/>{t("Deposit","Nạp thêm")}</button>}
            {mine&&total>0n&&<button onClick={()=>action(3)}><Send/>{t("Transfer","Chuyển NFT")}</button>}
            {mine&&left===0&&<button onClick={()=>action(9)}>{t("Check surplus","Kiểm tra phần dư")}</button>}
            {release&&!state.depositsClosed&&!left&&snapshot?.sender===zeroAddress&&<button onClick={()=>action(13)}>{t("Finalize with key","Chốt nạp bằng khóa")}</button>}
          </div>
          {mine&&<details><summary>{t("Ownership and advanced actions","Chủ sở hữu và thao tác nâng cao")}</summary>
            <div className={s.choices}>
              <button onClick={()=>action(2)}>{t("Change key","Đổi khóa")}</button>
              {total===0n&&<button onClick={()=>action(3)}>{t("Transfer","Chuyển NFT")}</button>}
              <button onClick={()=>action(4)}>{t("Transfer & rekey","Chuyển và đổi khóa")}</button>
              {!state.depositsClosed&&<button onClick={()=>action(8)}>{t("Close deposits","Đóng nạp")}</button>}
              {hasOpened&&!left&&total>0n&&total<=20n&&<button onClick={()=>action(14)}>{t("Withdraw & burn","Rút hết và đốt NFT")}</button>}
            </div>
          </details>}
        </>}
      </div>}
      {!collection&&<small>{t("Explore the forms. Wallet transactions are disabled.","Bạn có thể xem biểu mẫu. Giao dịch ví đang tắt.")}</small>}
    </div>
  </div>;
}

type RecordData=Awaited<ReturnType<typeof readChest>>;
export function Gallery({ids,chain,collection,select,t,owner}:{ids:readonly bigint[];chain:number;collection:Address;select:(id:string,burn?:boolean,withdraw?:boolean)=>void;t:Text;owner:Address}){
  const client=usePublicClient({chainId:chain});
  const [records,update]=useState<Record<string,RecordData|null>>({});
  const [filter,choose]=useState(0);
  const [tick,refresh]=useState(0);
  const storage=["quantum.names",chain,collection,owner].join(".");
  const [names,rename]=useState<Record<string,string>>({});
  const [notice,note]=useState("");
  function clean(raw:unknown){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error();
    return Object.fromEntries(Object.entries(raw).filter(([k,v])=>/^[1-9]\d{0,76}$/.test(k)&&typeof v==="string"&&v.length<=60)) as Record<string,string>;
  }
  useEffect(()=>{try{rename(clean(JSON.parse(localStorage.getItem(storage)||"{}")))}catch{note(t("Local storage unavailable","Không đọc được tên trên máy"))}},[storage]);
  function save(next:Record<string,string>){
    try{localStorage.setItem(storage,JSON.stringify(next));rename(next);note(t("Saved locally","Đã lưu trên thiết bị"))}catch{note(t("Could not save names","Không lưu được tên"))}
  }
  useEffect(()=>{
    if(!client)return;
    let active=true;
    update({});
    async function load(){
      for(let i=0;active&&i<ids.length;i+=3){
        await Promise.all(ids.slice(i,i+3).map(async n=>{
          const data=await readChest(client!,collection,n,0n).catch(()=>null);
          if(active)update(old=>({...old,[String(n)]:data}));
        }));
      }
    }
    void load();
    return ()=>{active=false};
  },[client,ids,collection,tick]);
  const labels=[t("All","Tất cả"),t("Locked","Đang khóa"),t("Ready","Có thể mở"),t("Opened","Đã mở"),t("Empty","Trống")];
  function status(r:RecordData){return r.counts===0n?4:r.opened?3:Number(r.vault[1].terms.unlock)<=r.time?2:1}
  const items=ids.map(String);
  const loaded=items.filter(k=>records[k]).length;
  const failed=items.filter(k=>records[k]===null).length;
  const count=(i:number)=>items.filter(k=>!i||records[k]&&status(records[k])===i).length;
  return <>
    <div className={s.counters}>
      {labels.map((label,i)=><button key={i} aria-pressed={filter===i} onClick={()=>choose(i)}><span>{i===0?t("All chests","Tất cả rương"):label}</span>
        <b>{i&&loaded+failed<items.length?"…":count(i)}</b></button>)}
    </div>
    {failed>0&&<p role="alert">{failed} {t("unreadable chests. Counts exclude unreadable states.","rương chưa đọc được. Thống kê trạng thái chưa gồm các rương này.")} <button onClick={()=>refresh(tick+1)}>{t("Retry","Thử lại")}</button></p>}
    {!count(filter)&&loaded+failed===items.length&&<p>{t("No chests match this filter.","Không có rương phù hợp bộ lọc.")}</p>}
    <div className={s.gallery}>{items.map(k=>{
      const r=records[k];if(filter&&(!r||status(r)!==filter))return null;
      const end=r&&Number(r.vault[1].terms.unlock);
      const canOpen=r&&status(r)===2&&owner.toLowerCase()===r.vault[0].toLowerCase()&&
        BigInt.asUintN(64,r.counts)+BigInt.asUintN(64,r.counts>>64n)+(r.counts>>128n)<=20n;
      const duration=r&&end?Math.max(0,end-Number(r.vault[1].createdAt)):0;
      const level=Math.max(0,tierDays.filter(d=>duration>=d*86400).length-1);
      return <article key={k} style={{"--tier":tierColors[level]} as React.CSSProperties} data-phase={r?status(r):0}>
        <button onClick={()=>select(k)}>
          {r?.art?<img loading="lazy" src={r.art.image} alt={"NFT #"+k}/>:<Box/>}
          <b>#{k} {names[k]}</b>
          {r&&<span className={s.level}>{tiers[level]} · LV.{level+1}</span>}
          <small>{r?labels[status(r)]:r===null?t("Read failed","Lỗi đọc"):t("Loading…","Đang tải…")}</small>
          {r&&!!end&&<span>{new Date(end*1000).toLocaleDateString(t("en-US","vi-VN"))} · {end>r.time?Math.ceil((end-r.time)/86400)+t(" days left"," ngày nữa"):t("Time elapsed","Đã đến hạn")}</span>}
          {r&&r.sender!==zeroAddress&&<strong>{t("Return available","Có thể trả lại")}</strong>}
        </button>
        {r&&r.counts>0n&&<button className={s.cardAction} onClick={()=>select(k,false,!!canOpen)}>
          {canOpen?t("Open now","Mở ngay"):t("Details","Chi tiết")} ↗</button>}
        {r?.counts===0n&&r.vault[0].toLowerCase()===owner.toLowerCase()&&
          <EmptyChoices compact id={k} t={t} closed={r.vault[1].depositsClosed} review={()=>select(k,true)}/>}
        <details><summary>{t("Local name","Đặt tên trên máy")}</summary><input aria-label={"#"+k} maxLength={60} defaultValue={names[k]} key={names[k]} onBlur={e=>save({...names,[k]:e.target.value.trim()})} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur()}}/></details>
      </article>
    })}</div>
    <details><summary>{t("Back up local names","Sao lưu tên rương")}</summary>
      <p>{t("Names are only stored on this device. Imported names replace matching entries.","Tên chỉ lưu trên thiết bị này. Tên nhập vào sẽ thay thế các mục trùng ID.")}</p>
      <a download="quantum-names.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify({storage,names}))}>{t("Download names","Tải danh sách tên")}</a>
      <input type="file" accept=".json" aria-label={t("Import names","Nhập tên")} onChange={async e=>{try{const f=e.target.files?.[0];if(!f||f.size>500000)throw Error();const v=JSON.parse(await f.text());if(v.storage!==storage)throw Error();save({...names,...clean(v.names)})}catch{note(t("Check file, wallet and network","Kiểm tra tệp, ví và mạng"))}}}/>
    </details><small role="status">{notice}</small>
  </>
}
