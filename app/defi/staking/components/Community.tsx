import Image from "next/image";
import {useState} from "react";
import {formatEther,parseAbiItem} from "viem";
import {usePublicClient} from "wagmi";
import {useStakingTranslations} from "../i18n";
import {STAKING_CONTRACT_ADDRESS, XLAYER_CHAIN_ID} from "../contracts";
import smile from "../happy-smile.webp";
import wave from "../salute.webp";
import love from "../heart.webp";
import spark from "../spark.webp";
import cheer from "../cheer.webp";
import {Count} from "./StakingMotion";

const copy={
vi:["Cùng nuôi quỹ thưởng","Cây chuối cộng đồng","Mục tiêu","Ủng hộ không hoàn lại. Kiểm tra số lượng và hợp đồng trước khi ký.","Cấp quyền","Cảm ơn bạn!","Gần đây · 1.000 khối","Chia sẻ trên X","Đã đóng góp","Quỹ dự kiến","Thời gian tăng thêm","Chọn mạng X Layer","Giao dịch chưa được xác nhận","Không tải được dữ liệu"],
en:["Grow the reward pool","Community tree","Goal","Donations are non-refundable. Check the amount and contract before signing.","Approve","Thank you!","Latest · 1,000 blocks","Share on X","Contributed","Projected pool","Added duration","Switch to X Layer","Transaction not confirmed","Data unavailable"],
zh:["一起壮大奖励池","社区香蕉树","目标","捐赠不可退还。签名前请核对金额和合约。","授权","谢谢！","最近 1,000 个区块","分享到 X","累计捐赠","预计奖池","延长时间","切换到 X Layer","交易未确认","数据不可用"],
ko:["보상 풀 키우기","커뮤니티 나무","목표","후원금은 환불되지 않습니다. 금액과 계약을 확인하세요.","승인","감사합니다!","최근 1,000 블록","X에 공유","누적 후원","예상 풀","추가 기간","X Layer 전환","거래 미확인","데이터 없음"],
ru:["Пополнить пул","Дерево сообщества","Цель","Взносы невозвратны. Проверьте сумму и контракт.","Разрешить","Спасибо!","Последние 1 000 блоков","Поделиться в X","Внесено","Прогноз пула","Доп. время","Выберите X Layer","Транзакция не подтверждена","Нет данных"],
id:["Dukung pool hadiah","Pohon komunitas","Target","Donasi tidak bisa dikembalikan. Periksa jumlah dan kontrak.","Izinkan","Terima kasih!","1.000 blok terakhir","Bagikan di X","Donasi","Estimasi pool","Tambahan waktu","Pilih X Layer","Transaksi belum dikonfirmasi","Data tidak tersedia"]
};
export function badge(amount:bigint){
    const levels=[[1000000,"🌟 Founder"],[100000,"👑 Legend"],[10000,"💎 Champion"],[1000,"💜 Guardian"],[100,"🌱 Supporter"],[1,"🍌 Friend"]] as const;
    return levels.find(([n])=>amount>=BigInt(n)*10n**18n)?.[1] ?? "♡";
}
export function useCommunityCopy(){
    const {lang}=useStakingTranslations();
    return copy[lang];
}
export function Garden({sum,pool,amount,rate,busy,thanks}:{sum?:bigint;pool?:bigint;amount:bigint;rate?:bigint;busy:boolean;thanks:boolean}){
    const {lang,t}=useStakingTranslations();
    const c=copy[lang];
    const n=(v:bigint)=>Number(formatEther(v));
    const fmt=(v:bigint)=>n(v).toLocaleString(lang,{maximumFractionDigits:2});
    const level=[100000,500000,1000000,3000000].filter(m=>sum!==undefined && n(sum)>=m).length;
    const pose=thanks?cheer:busy?smile:n(amount)>=10000?spark:n(amount)>=1000?love:amount>0n?wave:smile;
    const seconds=rate && rate>0n ? Number(amount/rate) : 0;
    return <div className="garden">
        <div className="grove" data-thanks={thanks}>
            <Image src={pose} key={pose.src} alt="BANMAO" height={96} unoptimized/>
            <svg viewBox="0 0 110 112" width="104" role="img" aria-label={c[1]}>
                <ellipse cx="55" cy="103" rx="41" ry="6" fill="#38bd912b"/>
                <g transform={"translate(55 103) scale("+(.48+.13*level)+")"}>
                    <path d="M-9 0 Q1 -22 -3 -66 L4 -66 Q2 -29 9 0" fill="#ad773e"/>
                    {[-1,1].map(side=><g key={side} transform={"scale("+side+" 1)"}>
                        <path d="M0 -62 Q30 -89 50 -49 Q23 -62 0 -62" fill="#249c72"/>
                        {level>=1 && <path d="M0 -61 Q32 -65 34 -26 Q14 -53 0 -61" fill="#56c767"/>}
                        {level>=2 && <path d="M0 -63 Q0 -92 32 -97 Q25 -75 0 -63" fill="#81cf56"/>}
                        {level>=3 && (side===1 || level===4) && [0,1,2].map(k=><path key={k} d="M7 -54 Q8 -34 20 -42" transform={"translate("+k*3+" "+k*5+")"} fill="none" stroke="#ffbb26" strokeWidth="5" strokeLinecap="round"/>)}
                    </g>)}
                </g>
            </svg>
        </div>
        <b>{c[0]}</b>
        <small>{c[1]} · {sum===undefined?"—":"Lv "+level+" / 4"}</small>
        <small>{c[8]} · {sum===undefined?"—":fmt(sum)} BANMAO</small>
        <details><summary>🌱 100K · 500K · 1M · 3M</summary>
            {[1,100,1000,10000,100000,1000000].map(v=><small key={v}>{badge(BigInt(v)*10n**18n)} · {v.toLocaleString(lang)}</small>)}
        </details>
        <div className="pool-value">{t("rewardPool")} <Count locale={lang} value={pool===undefined?undefined:n(pool)}/></div>
        <progress max={3000000} value={pool===undefined?undefined:Math.min(3000000,n(pool))}/>
        <small>{c[2]} · {(3000000).toLocaleString(lang)} BANMAO {pool!==undefined && "· "+(n(pool)/30000).toLocaleString(lang,{maximumFractionDigits:1})+"%"}</small>
        {amount>0n && pool!==undefined && <div className="impact">{c[9]} ≈ {fmt(pool+amount)} BANMAO
            {!!rate && rate>0n && <small>{c[10]} ≈ {Math.floor(seconds/3600)}h {Math.floor(seconds/60)%60}m {seconds%60}s</small>}
            <small>{t("estimateDisclaimer")}</small></div>}
    </div>
}

export function Recent(){
    const client=usePublicClient({chainId:XLAYER_CHAIN_ID});
    const {t,lang}=useStakingTranslations();
    const c=copy[lang];
    const [list,set]=useState<{hash:string;amount:bigint;donor:string}[]>();
    const [failed,fail]=useState(false);
    async function load(){
        if(!client||list)return;
        fail(false);
        try{
            const end=await client.getBlockNumber();
            const logs=await client.getLogs({address:STAKING_CONTRACT_ADDRESS,event:parseAbiItem("event Donated(address indexed donor, uint256 amount)"),fromBlock:end-999n,toBlock:end,strict:true});
            set(logs.reverse().slice(0,8).map(l=>({hash:l.transactionHash,amount:l.args.amount,donor:l.args.donor})));
        }catch{fail(true)}
    }
    return <details onToggle={e=>{if(e.currentTarget.open)void load()}}><summary>{c[6]}</summary>
        {failed?c[13]:!list?t("loading"):!list.length?t("noTransactions"):list.map((v,i)=><a key={i} target="_blank" rel="noopener noreferrer" href={"https://web3.okx.com/explorer/x-layer/tx/"+v.hash}>{v.donor.slice(0,6)}… · +{formatEther(v.amount)} BANMAO</a>)}
    </details>
}
