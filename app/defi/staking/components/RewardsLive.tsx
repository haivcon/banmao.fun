import {useState,useEffect,useRef} from "react";
import {formatEther} from "viem";
import {Count} from "./StakingMotion";

export function rewardSample(base:bigint, rate:bigint, bucket:bigint, elapsed:number){
    const growing=elapsed>=0 && elapsed<=35 && rate>0n && bucket>base+rate*BigInt(elapsed);
    return {growing,value:growing?base+rate*BigInt(elapsed):base};
}

export function RewardsLive({base,stamp,rate,bucket,locale,day}:{
    base:bigint; stamp:number; rate:bigint; bucket:bigint; locale:string; day:string;
}) {
    const node=useRef<HTMLDivElement>(null);
    const [tick,setTick]=useState(0);
    useEffect(()=>{
        if(!rate || !stamp || !node.current) return;
        let timer:number | undefined;
        let visible=false;
        const run=()=>{
            clearInterval(timer);
            if(!visible || document.hidden) return;
            const update=()=>{
                const elapsed=Math.floor((Date.now()-stamp)/1000);
                setTick(elapsed>35 ? -1 : Math.max(0,elapsed));
                if(elapsed>35) clearInterval(timer);
            };
            timer=window.setInterval(update,1000);
            update();
        };
        const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;run()});
        observer.observe(node.current);
        document.addEventListener("visibilitychange",run);
        return ()=>{clearInterval(timer);observer.disconnect();document.removeEventListener("visibilitychange",run)};
    },[rate,stamp]);
    const elapsed=stamp ? Math.min(Math.max(0,tick),Math.max(0,Math.floor((Date.now()-stamp)/1000))) : 0;
    const {growing,value}=rewardSample(base,rate,bucket,tick<0?-1:elapsed);
    const fmt=(n:bigint)=>Number(formatEther(n)).toLocaleString(locale,{maximumSignificantDigits:5});
    const group=rate<1000000000000n ? 5 : 1;
    return <div className="live-balance" ref={node}>
        <strong>{growing && elapsed>0 && "≈ "}<Count locale={locale} value={Number(formatEther(value))} digits={8}/></strong>
        {growing && elapsed>0 && elapsed%group===0 && <i key={elapsed} aria-hidden="true">+{fmt(rate*BigInt(group))}</i>}
        <small>BANMAO</small>
        {growing && <small>≈ +{fmt(rate)}/s · +{fmt(rate*86400n)}/{day}</small>}
    </div>
}
