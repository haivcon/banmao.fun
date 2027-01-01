import {useEffect,useRef,useState} from "react";
import Image from "next/image";
import smile from "../happy-smile.webp";
import heart from "../heart.webp";
import salute from "../salute.webp";
import {useStakingTranslations} from "../i18n";

const tips={
vi:["Kết nối ví trên X Layer. Chuẩn bị OKB cho phí mạng. Hướng dẫn không yêu cầu ký.","TVL là tổng BANMAO đang stake. Max APR là ước tính năm sau phí ở hệ số cao nhất.","Nhập thử số lượng để xem dự tính. Kiểm tra hạn mức cấp quyền trong ví trước khi ký.","Chọn kỳ hạn. Hệ số nhân tăng trọng số nhận thưởng, không nhân số vốn.","Thưởng mỗi giây ≈ tốc độ quỹ × cổ phần của bạn / tổng cổ phần. Số có dấu ≈ là ước tính trước phí.","Claim chuyển thưởng về ví. Compound đưa thưởng vào stake. Kiểm tra phí và kỳ hạn trước khi xác nhận.","Chọn vị thế để xem ngày mở khóa. Rút sớm có thể bị phạt. Kiểm tra số thực nhận.","Ủng hộ là chuyển trực tiếp vào quỹ, không hoàn lại. Kiểm tra địa chỉ hợp đồng trên Explorer."],
en:["Connect on X Layer and keep OKB for gas. This tour never requests a signature.","TVL is staked BANMAO. Max APR estimates the annual rate after fees at the highest multiplier.","Try an amount to preview rewards. Review token allowances before signing.","A longer lock can increase your reward weight, not your principal.","Rewards per second ≈ pool rate × your shares / total shares. Live estimates are before fees.","Claim sends rewards to your wallet. Compound restakes them. Check fees and lock terms.","Check each unlock date and net amount. Early withdrawal may incur a penalty.","Donations go to the pool and cannot be refunded. Check the contract on Explorer."],
zh:["连接 X Layer 钱包并准备 OKB 支付燃气费。教程无需签名。","TVL 是质押总额。最高 APR 为最高倍数下的预估年化净收益率。","输入数量预览收益，签名前检查授权额度。","锁定倍数影响奖励权重，不增加本金。","每秒奖励约等于发放速率乘以个人份额占比。实时估算未扣费。","领取到钱包或复投。请检查费用和锁定期。","查看解锁时间和到账数量，提前退出可能有罚金。","捐赠直接进入奖励池，不可退款。请核对合约地址。"],
ko:["X Layer 지갑을 연결하고 수수료용 OKB를 준비하세요. 서명은 필요 없습니다.","TVL은 총 예치량, 최대 APR은 최고 배율의 예상 순연이율입니다.","수량을 입력하고 서명 전 승인 한도를 확인하세요.","배율은 원금이 아닌 보상 가중치에 적용됩니다.","초당 보상 ≈ 지급률 × 내 지분율. 실시간 추정치는 수수료 차감 전입니다.","보상을 지갑으로 받거나 재예치하세요. 수수료와 기간을 확인하세요.","해제일과 실수령액을 확인하세요. 조기 출금 시 위약금이 발생할 수 있습니다.","후원금은 환불되지 않습니다. 계약 주소를 확인하세요."],
ru:["Подключите кошелёк X Layer. Оставьте OKB для газа. Подпись не нужна.","TVL — сумма вкладов. Max APR — оценка годовой ставки после комиссий при максимальном множителе.","Введите сумму и проверьте лимит разрешения до подписи.","Множитель меняет вес наград, а не вклад.","Награда в секунду ≈ скорость выплат × ваша доля. Оценка до комиссий.","Получите награду или вложите снова. Проверьте комиссию и срок.","Проверьте дату разблокировки и сумму. За ранний вывод возможен штраф.","Взнос безвозвратный. Проверьте адрес контракта."],
id:["Hubungkan dompet X Layer dan siapkan OKB untuk gas. Panduan tidak meminta tanda tangan.","TVL adalah total staking. APR maks. adalah estimasi tahunan bersih pada pengali tertinggi.","Masukkan jumlah dan periksa batas izin sebelum tanda tangan.","Pengali meningkatkan bobot imbalan, bukan modal.","Imbalan per detik ≈ laju distribusi × porsi Anda, sebelum biaya.","Klaim ke dompet atau investasikan kembali. Periksa biaya dan durasi.","Periksa tanggal buka dan jumlah bersih. Penarikan awal bisa kena penalti.","Donasi langsung ke pool dan tidak bisa dikembalikan. Periksa alamat kontrak."]
};
const start={en:"Start tour",vi:"Bắt đầu hướng dẫn",zh:"开始引导",ko:"가이드 시작",ru:"Начать обзор",id:"Mulai panduan"};
const resume={en:"Resume",vi:"Tiếp tục",zh:"继续",ko:"계속",ru:"Продолжить",id:"Lanjutkan"};
const targets=[".banmao-wallet-button",".desk-summary",".amount-section",".lock-grid",".live-balance, .desk-position strong:last-of-type",".claim-primary",".position-actions",".desk-community > nav"];
const key="banmao.guide.staking.v2";
export default function Guide({close,show}:{close:()=>void;show:(i:number)=>void}) {
    const {lang,t}=useStakingTranslations();
    const [step,set]=useState(-1);
    const [saved]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}});
    const ref=useRef<HTMLDialogElement>(null);
    const labels=[t("tourConnectTitle"),"TVL · APR",t("stakeAmount"),t("selectLockDuration"),t("pendingRewards"),t("orbClaim")+" / "+t("orbCompound"),t("orbUnstake"),t("supportPoolTitle")];
    const go=(i:number)=>{
        try{localStorage.setItem(key,String(i%8))}catch{}
        if(i===8)return close();
        set(i);show(i);
    };
    useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[]);
    useEffect(()=>{
        if(step<0)return;
        const dialog=ref.current!;
        const el=Array.from(document.querySelectorAll<HTMLElement>(targets[step])).find(e=>e.offsetWidth);
        if(!el)return;
        el.classList.add("guide-focus");
        const position=()=>{
            el.scrollIntoView({block:"center",behavior:"instant"});
            const box=el.getBoundingClientRect();
            dialog.dataset.place=box.top+Math.min(box.height,120)/2>innerHeight/2?"top":"bottom";
        };
        position();
        window.addEventListener("resize",position);
        return ()=>{el.classList.remove("guide-focus");window.removeEventListener("resize",position)};
    },[step]);
    return <dialog className="bm-guide" ref={ref} onCancel={close}>
        <header><Image alt="" unoptimized src={step===7?heart:step<0?smile:salute} height={62}/><b>BANMAO Guide {step>=0 && (step+1)+"/8"}</b><button onClick={close} aria-label={t("tourSkip")}>×</button></header>
        {step<0 ? <><button className="guide-start" onClick={()=>go(saved>=0&&saved<8&&Number.isInteger(saved)?saved:0)}>▶ {saved?resume[lang]:start[lang]} · {saved+1}/8</button>
            {labels.map((l,i)=><button key={i} onClick={()=>go(i)}>{i+1}. {l} ›</button>)}</> :
            <><progress value={step+1} max={8}/><b>{labels[step]}</b><p>{tips[lang][step]}</p>
            <footer><button onClick={close}>{t("tourSkip")}</button><button onClick={()=>step?go(step-1):set(-1)}>{t("tourBack")}</button><button className="guide-start" onClick={()=>go(step+1)}>{step===7?t("tourComplete"):t("tourNext")}</button></footer></>}
    </dialog>
}
