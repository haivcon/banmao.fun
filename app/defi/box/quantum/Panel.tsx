"use client";

import { useEffect,useState,useRef } from "react";
import { useAccount,usePublicClient } from "wagmi";
import type {Address} from "viem";
import {getEntries,historyKey,type Entry,readEvents,type EventRow} from "./history";
import {cue,restoreSound,setSound,restoreVolume,setVolume} from "./effects";
import s from "./quantum.module.css";
import {ChevronDown,Vault,Plus,KeyRound,Users,ShieldCheck,Volume2,VolumeX,History,Gift,LockKeyhole,TreePine,ArrowUpRight,ArrowLeft,ArrowRight,Shield} from "lucide-react";

import Governance from "./Governance";
import Workbench from "./Workbench";

import {collections,mainnet,explorer} from "./deployment";

export default function Panel({vi,chain,onBusy}:{vi:boolean;chain:number;onBusy:(value:boolean)=>void}) {
  const {address} = useAccount();
  const wallet=address?.toLowerCase();
  const [session,change]=useState({wallet,epoch:0});
  // Preserve guest drafts on first connection. Never carry a wallet's state into another session.
  if(session.wallet!==wallet)change({wallet,epoch:session.epoch+(session.wallet?1:0)});
  return <Content key={chain+"-"+session.epoch} vi={vi} chain={chain} onBusy={onBusy}/>;
}

function Content({vi,chain,onBusy}:{vi:boolean;chain:number;onBusy:(value:boolean)=>void}) {
  const t=(en:string,vn:string)=>vi?vn:en;
  const collection=collections[chain];
  const [audio,toggleAudio]=useState<boolean>();
  const [volume,adjust]=useState(70);
  useEffect(()=>{adjust(restoreVolume());toggleAudio(restoreSound())},[]);
  const [quick,fast]=useState(false);

  const [busy,setBusy]=useState(false);
  const active=useRef(true);
  useEffect(()=>{
    active.current=true;
    return ()=>{active.current=false;onBusy(false)};
  },[onBusy]);
  function lock(value:boolean){if(active.current){setBusy(value);onBusy(value)}}
  const [view,show]=useState(-2);
  const [step,setStep]=useState(0);
  const {address}=useAccount();
  const [lookup,setLookup]=useState(0);
  const [sample,setSample]=useState(false);
  const [home,setHome]=useState(0);
  const [remote,setRemote]=useState(false);
  function jump(){requestAnimationFrame(()=>document.getElementById("quantum-tabs")?.scrollIntoView({block:"start"}))}
  function advance(n:number){
    if(n===0||quick&&n===1){fast(false);setStep(0)}else setStep(n);
    jump()
  }
  const sections=[
    {i:-2,name:t("My chests","Rương của tôi"),icon:Vault},
    {i:16,name:t("History","Lịch sử"),icon:History},

    {i:10,name:t("Keys","Chìa khóa"),icon:KeyRound},
    {i:11,name:t("Partner","Đối tác"),icon:Users},
    {i:12,name:t("Safety","An toàn"),icon:ShieldCheck}
  ];
  function go(i:number){
    if(busy)return;
    if(i===-1){fast(false);setStep(0)}
    show(i);
    if(i===-2||i===15){setSample(false);setLookup(0)}
    if(i===-2&&!address&&(sample||lookup))requestAnimationFrame(()=>document.querySelector("#quantum-home")?.scrollIntoView({block:"start"}));else jump();
  }
  const [mode,setMode]=useState(0);
  const [release,setRelease]=useState(false);
  const [independent,setIndependent]=useState(false);
  const modes=[
    [t("Personal","Cá nhân"),t("Keep the NFT in your wallet and the key backup on a separate device. Both are needed to open.","Giữ NFT trong ví và sao lưu khóa trên thiết bị khác. Cần cả hai để mở rương.")],
    [t("Gift","Tặng quà"),t("Send the NFT and its own encrypted key separately. The recipient may keep the original or forge a new key with their wallet and the old key. Copies work until the change is confirmed.","Trao NFT và tệp khóa riêng của rương qua hai kênh. Người nhận có thể giữ khóa gốc hoặc dùng ví và khóa cũ để đúc khóa mới. Mọi bản sao cũ còn hiệu lực đến khi đổi thành công.")],
    [t("Shared","Đồng quản lý"),t("One person funds the chest. The other creates and keeps the key, sharing only a signature for the agreed terms. Choose a fixed payout split if both should receive tokens.","Một bên nạp tiền, bên kia tạo và giữ khóa, chỉ gửi chữ ký cho điều khoản đã thống nhất. Chọn tỷ lệ chia cố định nếu cả hai cùng nhận token.")],
    [t("Legacy","Kế thừa"),t("Pass the NFT and the encrypted key down separate family lines. Both sides must cooperate to open or transfer under Protected. Plan wallet succession before sealing. The contract cannot identify heirs or guarantee future chain availability.","Hai bên truyền lại NFT và khóa mã hóa riêng cho con cháu. Ở chế độ Protected, hai bên phải cùng mở hoặc chuyển. Hãy lập kế hoạch kế thừa ví trước khi tạo rương. Hợp đồng không xác định người thừa kế hay đảm bảo mạng còn hoạt động nhiều năm sau.")]
  ];
  const titles=[t("Purpose","Mục đích"),t("Custody","Quyền giữ"),t("Assets","Tài sản"),t("Duration","Thời hạn"),t("Key","Chìa khóa"),t("Review","Xác nhận")];
  const descriptions=[t("Lock up savings","Cất giữ tài sản"),t("Send a sealed gift","Trao quà có thời hạn"),t("Keep the keys apart","Hai người cùng mở"),t("Plan for the next generation","Để lại cho thế hệ sau")];
  function choose(i:number,short=false){
    fast(short);if(short)setHome(n=>n+1);
    setMode(i);setRemote(i>=2);setRelease(false);setIndependent(false);
    show(-1);setStep(short?2:1);jump();
  }
  const purposes=<div className={s.purposes}>{[Shield,Gift,Users,TreePine].map((Icon,i)=>
    <button key={i} disabled={busy} onClick={()=>choose(i)}><Icon/><span><b>{modes[i][0]}</b><small>{descriptions[i]}</small></span><ArrowUpRight/></button>)}</div>;
  const [count,setCount]=useState<bigint>();
  const [selected,selectChest]=useState(false);
  const [preference,prefer]=useState<boolean>();
  const bannerKey="banmao.quantum.banner";
  useEffect(()=>{
    try{
      const stored=window.localStorage.getItem(bannerKey);
      if(stored==="small"||stored==="large")prefer(stored==="small");
    }catch{/* Keep the default on browsers without storage. */}
  },[]);
  const welcome=view===-2&&!sample&&!lookup&&!selected;
  const compact=preference??!!address;
  function toggleBanner(){
    prefer(!compact);
    try{window.localStorage.setItem(bannerKey,compact?"large":"small")}catch{/* Use the in-memory choice. */}
  }
  function myChests(){
    if(busy)return;
    setHome(n=>n+1);
    go(-2);
    requestAnimationFrame(()=>document.getElementById("quantum-tabs")?.scrollIntoView({block:"start"}));
  }
  return <section onClickCapture={e=>{
    const button=(e.target as Element).closest("button");
    if(button&&!button.disabled&&!button.hasAttribute("data-audio"))void cue("tap");
  }} id="quantum-home" className={s.panel} lang={vi?"vi":"en"}>
    <div className={s.vaultBar}>
      {!welcome&&<span role="img" aria-label="Banmao" className={s.brandCat}/>}
      <strong className={s.productName}>BanmaoBoxQuantum</strong>
      <span className={s.chainBadge}>X Layer · {chain}{chain!==196&&t(" · Preview"," · Xem trước")}</span>
      <button type="button" data-audio="" disabled={audio===undefined} aria-pressed={audio} title={audio?t("Mute","Tắt âm thanh"):t("Enable sound","Bật âm thanh")} aria-label={t("Sound","Âm thanh")} onClick={()=>{setSound(!audio);toggleAudio(!audio)}}>{audio?<Volume2/>:<VolumeX/>}</button>
      {audio&&<label className={s.volume}>{t("Volume","Âm lượng")} <input type="range" min="0" max="100" value={volume} onChange={e=>{adjust(+e.target.value);setVolume(+e.target.value)}} onPointerUp={()=>void cue("tap")} onKeyUp={()=>void cue("tap")}/> {volume}%</label>}
      {(compact||!welcome)&&view!==-1&&<button className={s.gold} disabled={busy} onClick={()=>go(-1)}><Plus/>{t("Create","Tạo rương")}</button>}
    </div>
    {welcome&&<div className={s.banner} data-compact={compact}>
      <button type="button" className={s.fold} aria-expanded={!compact} aria-controls="quantum-banner" onClick={toggleBanner}>
        {compact?t("Expand","Mở rộng"):t("Collapse","Thu gọn")} <ChevronDown size={15}/>
      </button>
      {compact&&<div className={s.compactHead}>
        <div role="img" aria-label="Banmao" className={s.mini}/>
        <div><strong>{address?t("My vault","Kho rương của tôi"):t("Your treasure.","Kho báu của bạn.")}</strong>
          <small>{address?address.slice(0,6)+"…"+address.slice(-4):"X Layer · "+chain}{address&&count!==undefined&&<span className={s.total}> · {String(count)}{t(count===1n?" chest":" chests"," rương")}</span>}</small>
        </div>
      </div>}
      {compact&&<div className={s.walletTools}>
      <button className={s.linkBtn} disabled={busy} onClick={()=>{setLookup(v=>v+1);jump()}}><Gift/>{t("Receive a chest","Nhận rương")}</button>
      <button className={s.linkBtn} disabled={busy} onClick={()=>{setSample(true);jump()}}>{t("Explore sample chests","Khám phá rương mẫu")} <ArrowRight/></button>
    </div>}
    <div id="quantum-banner" hidden={compact}>{!compact&&<div className={s.landing}>
      <div className={s.intro}>
        <span className={s.eyebrow}><i/> X LAYER · {chain===196?"MAINNET":t("PREVIEW","XEM TRƯỚC")}</span>
        <h1>{t("Your treasure.","Kho báu của bạn.")}<br/><em>{t("Yours to protect.","Chỉ bạn nắm giữ.")}</em></h1>
        <p>{t("Store OKB, tokens and NFTs for the future. Protect your treasure with your wallet and a separate ML-DSA-65 key.","Cất giữ OKB, token và NFT cho tương lai. Bảo vệ kho báu bằng ví của bạn và chìa khóa ML-DSA-65 riêng.")}</p>
        <div className={s.ctas}>

        <button className={s.gold} disabled={busy} onClick={()=>go(-1)}><Plus/>{t("Create a chest","Tạo rương mới")}</button>
        <button disabled={busy} onClick={()=>{setLookup(v=>v+1);jump()}}><Gift/>{t("Receive a chest","Nhận rương")}</button></div>
        <button className={s.linkBtn} disabled={busy} onClick={()=>{setSample(true);jump()}}>{t("Explore sample chests","Khám phá rương mẫu")} <ArrowRight/></button>
      </div>
      <div className={s.sky} aria-hidden="true"><div className={s.orbit}/><div className={s.guardian}><i/><i/><i/><i/><i/></div></div>
    </div>}</div>
    </div>}

    <div id="quantum-tabs" className={s.anchor}/>
    {(view===-1||sample||lookup>0)&&<button type="button" className={s.linkBtn} disabled={busy} onClick={()=>{
      if(view===-1&&step>0){advance(step-1);return}
      setHome(n=>n+1);go(-2);
      requestAnimationFrame(()=>document.getElementById("quantum-home")?.scrollIntoView({block:"start"}))
    }}><ArrowLeft aria-hidden="true"/>{view===-1&&step>0?t("Previous step","Bước trước"):t("Back to BanmaoBoxQuantum","Về BanmaoBoxQuantum")}</button>}
    {view!==-1&&<nav className={s.nav} aria-label="BanmaoBoxQuantum">
      {sections.map(({i,name,icon:Icon})=><button key={i} disabled={busy} aria-pressed={view===i||(i===-2&&view>=0&&(view<=9||view>=13&&view<=15))} onClick={()=>i===-2?myChests():go(i)} aria-label={name}><Icon/><span className={s.fullNav}>{name}</span><span className={s.shortNav}>{i===-2?t("Vault","Rương"):i===10?t("Keys","Khóa"):name}</span></button>)}
    </nav>}
    {chain===196&&collection&&address&&(view===-2||view===15||view===16)&&<Governance chain={chain} collection={collection} control={mainnet.QuantumGovernance} t={t} lock={lock} busy={busy}/>}
    {view===16&&<Activity {...{chain,collection,t}} wallet={address}/>}
    {!collection&&<p className={s.notice}>{t("Preview only · deposits disabled","Bản xem trước · chưa mở nạp")}</p>}
    {view===-1&&<div className={s.steps} data-quick={quick}>{titles.map((title,i)=>quick&&i<2?null:<button key={i} disabled={busy||i>step} onClick={()=>advance(i)} aria-pressed={step===i}><b>{i<step?"✓":quick?i-1:i+1}</b>{title}</button>)}</div>}
    {view===-1&&step===0&&<section className={s.pick}>
      <div className={s.fast}>
        <div><h2>{t("Quick setup","Tạo nhanh")}</h2>
        <p>{t("Personal · 4 steps. Your wallet funds and receives the NFT. No partner. Starting quick setup clears the current draft.","Cá nhân · 4 bước. Ví của bạn nạp và nhận NFT, không chia cho đối tác. Tạo nhanh sẽ xóa bản nháp hiện tại.")}</p>
        {!address&&<p>{t("Connect your wallet first.","Kết nối ví để tạo nhanh.")}</p>}</div>
        <button className={s.gold} disabled={!address||busy} onClick={()=>choose(0,true)}>{t("Quick create","Tạo nhanh")} →</button>
      </div>
      <span className={s.kicker}>{t("Advanced · 6 steps","Nâng cao · 6 bước")}</span><h2>{t("What is this chest for?","Bạn muốn tạo rương để làm gì?")}</h2>
      <p>{t("Choose a starting setup. You can review who can open the chest before you sign.","Chọn mục đích để điền trước cấu hình. Bạn sẽ kiểm tra lại quyền mở trước khi ký.")}</p>{purposes}</section>}
    {view===-1&&(step===1||quick&&step===2)&&<div className={s.dual}>
      <span><Vault/>{release?t("NFT owner receives payout","Chủ NFT nhận tài sản"):t("NFT owner’s wallet","Ví chủ NFT")}</span>
      <b>{release?"←":"+"}</b><span><KeyRound/>{t("Quantum signature","Chữ ký Quantum")}</span>
      <p>{release?t("After unlock, a key holder can trigger payout without the wallet.","Sau hạn khóa, người có khóa có thể kích hoạt trả tài sản mà không cần ví ký."):t("Withdrawal requires both after unlock. Keep the encrypted key separate from the wallet.","Sau hạn khóa, cần cả hai để rút. Lưu tệp khóa mã hóa riêng với ví.")}</p>
    </div>}
    {view===-1&&step===1&&<section className={s.pick}>
      <h2>{modes[mode][0]} · {t("Who holds the key?","Ai giữ chìa khóa?")}</h2>
      <p>{modes[mode][1]}</p>
      <div className={s.choices}>
      <button aria-pressed={!release&&!remote} onClick={()=>{setRemote(false);setRelease(false);setIndependent(false)}}>{mode===1?t("Hand over the key","Trao khóa cho người nhận"):t("I manage the key","Tôi quản lý khóa")}</button>
      <button aria-pressed={remote&&!release} onClick={()=>{setRemote(true);setRelease(false);setIndependent(false)}}>{t("Separate key holder","Hai người cùng mở")}</button>
      <button aria-pressed={release} onClick={()=>{setRemote(false);setRelease(true);setIndependent(false)}}>{t("Key holder can release","Người giữ khóa có thể kích hoạt mở")}</button>
      </div>
      {remote&&<p className={s.warning}>{t("One party holds the NFT, the other signs separately. Do not share the key. Losing either part may lock assets forever.","Một bên giữ NFT, bên kia ký riêng. Không trao tệp khóa. Thiếu một bên có thể khiến tài sản bị khóa vĩnh viễn.")}</p>}
      {mode===1&&<p>{t("Key delivery is manual. A successful rekey invalidates every copy of the previous key.","Bạn cần tự bàn giao khóa qua kênh riêng. Khi đổi khóa thành công, mọi bản sao khóa cũ hết hiệu lực.")}</p>}
      <details><summary>{t("Advanced permissions","Quyền nâng cao")}</summary>
        <div className={s.policy}>
          <label>{t("Opening","Quyền mở")}<select disabled={busy} value={Number(release)} onChange={e=>{setRelease(e.target.value==="1");setRemote(false);if(e.target.value==="1")setIndependent(false)}}>
            <option value="0">{t("Dual Consent","Ví và khóa cùng ký")}</option><option value="1">{t("Key Release","Cho phép khóa kích hoạt mở")}</option>
          </select></label>
          <label>{t("NFT transfer","Chuyển NFT")}<select disabled={busy||release} value={Number(independent)} onChange={e=>setIndependent(e.target.value==="1")}>
            <option value="0">{t("Protected","Chuyển bằng ví và khóa")}</option><option value="1">{t("Independent","Chuyển chỉ bằng ví")}</option>
          </select></label>
        </div>
        {release&&<p className={s.notice}>{t("Key Release requires Protected transfers. Resolve the return option before the key holder can finalize deposits.","Key Release chỉ dùng với Protected. Cần xử lý quyền trả trước khi người giữ khóa chốt nạp.")}</p>}
      </details>
        <p>{release?t("Any key holder, including the sender, can trigger payment after unlock without the owner. The owner receives their share. The partner claims separately.","Bất kỳ ai có khóa, kể cả người tặng, đều có thể kích hoạt trả tiền sau hạn mà không cần chủ NFT. Chủ NFT nhận phần của mình, đối tác tự rút phần đã chia."):t("The current NFT owner and the key must authorize each withdrawal after unlock.","Mỗi lần rút sau hạn đều cần chủ NFT hiện tại và chữ ký Quantum.")}</p>
        <p>{independent?t("The owner alone can transfer the NFT. A stolen wallet can separate the chest from its key.","Chủ ví tự chuyển được NFT. Nếu ví bị chiếm, rương có thể bị tách khỏi khóa."):t("Ordinary transfers require both signatures. The return exception below applies. Standard marketplace approvals are disabled.","Chuyển thường cần cả hai chữ ký. Trả về người gửi là ngoại lệ. Không hỗ trợ ủy quyền cho sàn NFT.")}</p>
    </section>}
    {view===12&&<aside><strong>{t("Before you seal","Trước khi niêm phong")}</strong>
      <ul>
        <li>{t("No reset, admin recovery or early opening. Losing a required key, wallet or password, or refusal to cooperate can lock assets forever.","Không đặt lại khóa, không admin cứu hộ, không mở sớm. Mất khóa, ví, mật khẩu cần thiết hoặc một bên từ chối hợp tác có thể chôn vùi tài sản vĩnh viễn.")}</li>
        <li>{t("While return is available, only the owner can deposit. The wallet alone may return the chest even in Protected mode. For shared custody or inheritance, waive return after verifying the sender. Owner deposits, rekeying or releasing assets also ends this right.","Khi còn quyền trả, chỉ chủ rương được nạp. Chỉ cần ví để trả rương dù ở chế độ Protected. Với rương đồng giữ hoặc thừa kế, hãy kiểm tra người gửi rồi bỏ quyền trả. Chủ rương nạp thêm, đổi khóa hoặc giải ngân cũng chấm dứt quyền này.")}</li>
        <li>{t("Ordinary transfers preserve the key, deadline and payout terms. A new key requires the owner, old key and new key. Never reuse a wallet seed or an Airdrop key.","Chuyển thường giữ nguyên khóa, thời hạn và tỷ lệ chia. Đúc khóa cần chủ NFT, khóa cũ và khóa mới. Không dùng seed ví hay khóa Airdrop.")}</li>
        <li>{t("Balances are public. Only use standard assets with exact transfers. Freezes, transfer fees, changing balances or loss of network support can prevent withdrawals. An empty NFT stays until explicitly retired.","Số dư công khai. Chỉ dùng tài sản chuyển đúng số lượng. Token bị đóng băng, thu phí, tự đổi số dư hoặc mạng ngừng hỗ trợ có thể khiến bạn không rút được. Rút hết vẫn giữ NFT đến khi chủ động hủy.")}</li>
        <li>{t("Verify the chain, collection, vault, owner and token addresses on chain. Artwork can change until frozen and may be cached. It is not proof of a balance.","Đối chiếu mạng, hợp đồng, vault, chủ rương và địa chỉ token trên chuỗi. Hình có thể thay đổi trước khi đóng băng hoặc bị lưu đệm. Không dùng hình làm bằng chứng số dư.")}</li>
      </ul>
      <details><summary>{t("Recovery Kit and inheritance","Recovery Kit và thừa kế")}</summary>
        <p>{t("Archive OfflineSigner.html and WalletBridge.html with their checksums, the chain, collection, chest ID and current key fingerprint. Keep the encrypted .bmq and password separate. Test restoration after each key change.","Lưu OfflineSigner.html và WalletBridge.html cùng mã kiểm tra, mạng, địa chỉ collection, ID rương và mã khóa hiện tại. Cất .bmq và mật khẩu riêng. Thử khôi phục sau mỗi lần đổi khóa.")}</p>
        <p>{t("Only enter your .bmq and password on the disconnected signer. The owner wallet must still confirm withdrawals. Long locks depend on X Layer, ML-DSA support and access to both keys.","Chỉ nhập .bmq và mật khẩu trên máy ký đã ngắt mạng. Ví chủ NFT vẫn phải xác nhận rút. Rương dài hạn phụ thuộc X Layer, hỗ trợ ML-DSA và khả năng sử dụng cả hai khóa.")}</p>
        <p>{t("The NFT owner alone may permanently close deposits, even in shared custody.","Kể cả khi đồng giữ, chủ NFT có thể tự đóng nạp vĩnh viễn.")}</p>
      </details>

      <details><summary>{t("Gas, fees and large withdrawals","Gas, phí và rút nhiều mục")}</summary>
        <p>{t("OKB principal stays in the vault. The one-time fee goes to the protocol. Admin fee changes require 48 hours. Network gas and token approvals are separate. A failed transaction can still cost gas.","OKB gửi vào vault tách biệt với phí tạo rương một lần. Admin đổi phí sau thời gian chờ 48 giờ. Gas mạng và giao dịch cấp quyền tính riêng. Giao dịch thất bại vẫn có thể tốn gas.")}</p>
        <p>{t("An earlier local build used about 1.19M gas to seal four mixed positions and 3.82M for 20 ERC-1155 IDs. These are examples with simulated signature checks. Check the wallet estimate and try smaller batches first.","Bản thử nghiệm cục bộ trước đây dùng khoảng 1,19 triệu gas cho 4 mục hỗn hợp và 3,82 triệu cho 20 ID ERC-1155 khi tạo rương. Đây là ví dụ với xác minh chữ ký mô phỏng. Hãy kiểm tra ước tính trong ví và thử từng đợt nhỏ trước.")}</p>
      </details>
      <details><summary>{t("Receiving wallets and recovery limits","Ví nhận và giới hạn khôi phục")}</summary>
        <p>{t("Check that contract wallets can initiate claims and accept OKB and the relevant NFT standards. A refusing receiver can block withdrawals. A fixed partner cannot be replaced. Each selected position is released in full.","Kiểm tra ví hợp đồng có thể gọi lệnh rút, nhận OKB và các chuẩn NFT tương ứng. Ví từ chối nhận có thể chặn rút. Không đổi được đối tác cố định. Mỗi mục đã chọn được rút toàn bộ.")}</p>
        <p>{t("Never send directly. Check stray tokens before burning. A burned chest cannot recover stray deposits. Accrued partner claims remain available in that vault.","Không gửi thẳng vào địa chỉ vault. Kiểm tra token gửi nhầm trước khi đốt. Khi rương đã đốt không thể lấy lại tài sản gửi nhầm. Đối tác vẫn có thể nhận phần đã ghi nhận tại vault đó.")}</p>
      </details>
    </aside>}
    <Workbench onCount={setCount} onSelected={selectChest} quick={quick} key={home} view={view} go={go} step={step} setStep={advance} sample={sample} lookup={lookup} remote={remote} onBusy={lock} {...{t,chain,release,independent}} guardian={mode}  collection={collection}/>
    {chain===196&&<details className={s.contracts}>
      <summary>{t("Mainnet contracts","Hợp đồng mainnet")} · {mainnet.BanmaoBoxQuantum.slice(0,6)}…{mainnet.BanmaoBoxQuantum.slice(-6)}</summary>
      <p>{t("Deployment addresses. Approve assets only for QuantumVaultFactory. Use Create or Deposit to fund a chest. Never send assets directly to these addresses.","Địa chỉ lúc triển khai. Chỉ cấp quyền tài sản cho QuantumVaultFactory. Dùng Tạo rương hoặc Nạp thêm, không gửi trực tiếp đến các địa chỉ này.")}</p>
      {Object.entries(mainnet).map(([name,address])=><a key={name} href={explorer+address} target="_blank" rel="noopener noreferrer"><b>{name}</b><code>{address} ↗</code></a>)}
      <a href={"https://repo.sourcify.dev/196/"+mainnet.BanmaoBoxQuantum+"/"} target="_blank" rel="noopener noreferrer">Sourcify ↗</a>
    </details>}
    <div className={s.footnote}>{collection?"X Layer · 196 · Mainnet · "+t("Real assets","Tài sản thật"):"X Layer · "+chain}　/　UNIVERSAL VAULT</div>
  </section>;
}

function Activity({chain,collection,wallet,t}:{chain:number;collection?:Address;wallet?:Address;t:(en:string,vi:string)=>string}){
  const storage=historyKey(chain,collection,wallet);
  const [items,update]=useState<Entry[]>([]);
  const [filter,setFilter]=useState("");
  useEffect(()=>{
    const reload=()=>update(getEntries(storage));
    reload();window.addEventListener("storage",reload);
    return ()=>window.removeEventListener("storage",reload);
  },[storage]);
  const filtered=items.filter(x=>!filter||(/^#?\d+$/.test(filter)?x.token===filter.replace(/^#/,""):x.hash.toLowerCase().includes(filter.toLowerCase())));
  return <section className={s.activity}>
    <div className={s.command}><h2>{t("Transaction history","Lịch sử giao dịch")}</h2>
      <button onClick={()=>update(getEntries(storage))}>{t("Refresh","Làm mới")}</button></div>
    <p>{t("Last 100 receipts recorded by this browser for this wallet and collection. Verify the transaction on Explorer.","Tối đa 100 biên nhận ghi trên trình duyệt này theo ví và hợp đồng. Đối chiếu giao dịch trên Explorer.")}</p>
    {wallet&&<label>{t("Search by #ID or transaction hash","Tìm theo #ID hoặc mã giao dịch")}<input type="search" value={filter} onChange={e=>setFilter(e.target.value.trim())}/></label>}
    {wallet&&collection&&<ChainActivity {...{wallet,collection,chain,t,filter}}/>}
    {collection&&<a href={explorer+collection} target="_blank" rel="noreferrer">{t("Collection on Explorer","Hợp đồng trên Explorer")} ↗</a>}
    {wallet&&<h3>{t("On this device","Trên thiết bị này")}</h3>}
    {!wallet?<p>{t("Connect your wallet to view its history.","Kết nối ví để xem lịch sử.")}</p>:<>

      {!filtered.length&&<p>{t("No matching receipts on this device.","Không có biên nhận phù hợp trên thiết bị này.")}</p>}
      {filtered.map(x=><article key={x.hash}>
        <div><strong>{x.action}{x.token?" · #"+x.token:""}</strong><small>{new Date(x.start).toLocaleString()} · {t("Block","Khối")} {x.block}</small></div>
        <span data-result={x.status}>{x.status==="success"?t("Confirmed","Đã xác nhận"):x.status==="replaced"?t("Replaced","Đã thay thế"):t("Reverted","Thất bại")}</span>
        <a target="_blank" rel="noreferrer" href={"https://web3.okx.com/vi/explorer/x-layer/evm/tx/"+x.hash}>{x.hash.slice(0,8)}…{x.hash.slice(-6)} ↗</a>
      </article>)}
    </>}
  </section>
}

function ChainActivity({wallet,collection,chain,t,filter}:{wallet:Address;collection:Address;chain:number;t:(en:string,vi:string)=>string;filter:string}){
  const client=usePublicClient({chainId:chain});
  const [page,setPage]=useState<{from:bigint;to:bigint;rows:EventRow[]}>();
  const [loading,wait]=useState(false);
  const [failed,fail]=useState(false);
  const first=80127893n;
  const [end,enter]=useState("");
  const validEnd=!end||(/^\d{1,15}$/.test(end)&&BigInt(end)>=first);
  async function load(older=false){
    if(!client||loading||(!older&&!validEnd))return;
    wait(true);fail(false);
    try{
      const latest=older&&page?page.from-1n:await client.getBlockNumber();
      const to=!older&&end&&BigInt(end)<latest?BigInt(end):latest;
      if(to<first)throw Error();
      const from=to-first>=99n?to-99n:first;
      const rows=await readEvents(client,collection,wallet,from,to);
      setPage({from,to,rows:older&&page?[...page.rows,...rows]:rows});
    }catch{fail(true)}finally{wait(false)}
  }
  const rows=page?.rows.filter(x=>!filter||(/^#?\d+$/.test(filter)?x.token===filter.replace(/^#/,""):x.hash.toLowerCase().includes(filter.toLowerCase())));
  return <section className={s.events}>
    <h3>{t("On-chain activity","Lịch sử on-chain")}</h3>
    <p>{t("NFT transfers, mint, burn and deposits for this wallet. Scans up to 100 blocks at a time. Other actions may only appear in local receipts.","Chuyển, tạo, đốt NFT và nạp tài sản của ví này. Mỗi lần đọc tối đa 100 khối. Các thao tác khác có thể chỉ có trong biên nhận trên máy.")}</p>
    <label>{t("End block · blank for latest","Khối cuối · để trống để xem mới nhất")}
      <input inputMode="numeric" value={end} onChange={e=>enter(e.target.value.trim())} placeholder="80127893…" aria-invalid={!validEnd}/>
    </label>
    {!validEnd&&<p role="alert">{t("Enter a block number from 80127893.","Nhập số khối từ 80127893.")}</p>}
    <div className={s.choices}>
      <button disabled={loading||!client||!validEnd} onClick={()=>load()}>{loading?t("Reading…","Đang đọc…"):end?t("Read range","Tra cứu khối"):t("Read latest blocks","Đọc khối mới nhất")}</button>
      {page&&page.from>first&&<button disabled={loading} onClick={()=>load(true)}>{t("Load earlier blocks","Đọc khối trước")}</button>}
    </div>
    {failed&&<p role="alert">{t("RPC could not read this range. Retry or check Explorer.","RPC không đọc được khoảng này. Hãy thử lại hoặc kiểm tra Explorer.")}</p>}
    {page&&<p role="status">{t("Blocks","Khối")} {String(page.from)} – {String(page.to)} · {rows?.length} {t("matching events","sự kiện phù hợp")}</p>}
    {rows?.map(x=><article key={x.hash+x.index}><div><strong>{[t("Created","Tạo rương"),t("Received","Nhận"),t("Sent","Gửi"),t("Burned","Đốt"),t("Deposited","Nạp"),t("Created for another wallet","Tạo cho ví khác")][x.kind]} · #{x.token}</strong><small>{t("Block","Khối")} {String(x.block)}</small></div>
      <a target="_blank" rel="noreferrer" href={"https://web3.okx.com/vi/explorer/x-layer/evm/tx/"+x.hash}>{x.hash.slice(0,8)}…{x.hash.slice(-6)} ↗</a></article>)}
  </section>
}
