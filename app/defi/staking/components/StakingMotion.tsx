import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import smile from "../happy-smile.webp";

function limitedMotion() {
    const device = navigator as Navigator & {deviceMemory?: number; connection?: {saveData?: boolean}};
    return matchMedia("(prefers-reduced-motion: reduce)").matches || !!device.connection?.saveData ||
        (device.deviceMemory ?? 8) <= 4 || navigator.hardwareConcurrency <= 4;
}

export function useDeskMotion(ready:boolean) {
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const desk = root.current;
        if (!ready || !desk) return;
        const stage = desk.querySelector(".mascot-stage");
        const visibility = new IntersectionObserver(([entry]) => {
            stage?.toggleAttribute("data-away", !entry.isIntersecting);
        });
        if (stage) visibility.observe(stage);
        const preference = matchMedia("(prefers-reduced-motion: reduce)");
        const update = () => {
            desk.dataset.motion = limitedMotion() || document.hidden ? "off" : "on";
        };
        update();
        preference.addEventListener("change", update);
        document.addEventListener("visibilitychange", update);
        const fine = matchMedia("(hover:hover) and (pointer:fine)");
        let frame = 0;
        const move = (event: PointerEvent) => {
            if (!fine.matches || desk.dataset.motion !== "on" || frame) return;
            const card = (event.target as Element).closest<HTMLElement>(".desk-columns > *");
            if (!card) return;
            frame = requestAnimationFrame(() => {
                const box = card.getBoundingClientRect();
                card.style.setProperty("--mx", event.clientX - box.left + "px");
                card.style.setProperty("--my", event.clientY - box.top + "px");
                frame = 0;
            });
        };
        desk.addEventListener("pointermove", move);
        return () => {
            visibility.disconnect();
            cancelAnimationFrame(frame);
            desk.removeEventListener("pointermove", move);
            preference.removeEventListener("change", update);
            document.removeEventListener("visibilitychange", update);
        };
    }, [ready]);
    return root;
}

export function Count({value, locale, digits = 2, suffix = "", fixed = false}: {
    value?: number; locale?: string; digits?: number; suffix?: string; fixed?: boolean;
}) {
    const el = useRef<HTMLSpanElement>(null);
    const previous = useRef<number | undefined>(undefined);
    const format = new Intl.NumberFormat(locale, {maximumFractionDigits:digits, minimumFractionDigits:fixed ? digits : 0});
    const final = value === undefined ? "—" : format.format(value) + suffix;
    useEffect(() => {
        const node = el.current;
        const from = previous.current ?? 0;
        previous.current = value;
        if (!node || value === undefined || limitedMotion() || document.hidden || from === value) return;
        node.animate([{color:"var(--energy)"},{color:"inherit"}],{duration:550});
        const start = performance.now();
        const formatter = new Intl.NumberFormat(locale, {maximumFractionDigits:digits, minimumFractionDigits:fixed ? digits : 0});
        let frame = 0;
        function tick(now: number) {
            const t = Math.min(1, Math.max(0, (now - start) / 300));
            node!.textContent = t === 1 ? final : formatter.format(from + (value! - from) * (1 - (1-t)**3)) + suffix;
            if (t < 1) frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
        return () => {cancelAnimationFrame(frame); node.textContent = final};
    }, [value, locale, digits, suffix, fixed, final]);
    return <span ref={el} aria-label={final}>{final}</span>;
}

export function Metric({label, hint, value, locale, percent, sample}: {
    label: ReactNode; hint:string; value?: number; locale:string; percent?:boolean; sample:number;
}) {
    const [points,setPoints] = useState<number[]>([]);
    const last = useRef(0);
    useEffect(() => {
        if (!sample || value === undefined || sample - last.current < 10000) return;
        last.current = sample;
        setPoints(old => [...old.slice(-15),value]);
    }, [value,sample]);
    const low = Math.min(...points), range = Math.max(...points) - low;
    return <div className="pool-metric">
        <button type="button" aria-label={hint}>{label}</button>
        <span className="metric-hint" role="tooltip">{hint}</span>
        <b><Count value={value} locale={locale} fixed={percent} suffix={percent ? "%" : ""}/></b>
        {points.length >= 3 && value !== undefined && <svg className="trend" viewBox="0 0 72 20" aria-hidden="true">
            <polyline fill="none" stroke="currentColor" strokeWidth="2" points={points.map((v,i) =>
                [1 + 70*i/(points.length-1), range ? 18 - 16*(v-low)/range : 10].join(",")).join(" ")}/>
        </svg>}
    </div>;
}

export function Mascot({small = false}: {small?:boolean}) {
    const [enabled,setEnabled]=useState(false);
    useEffect(()=>{
        const pref=matchMedia("(prefers-reduced-motion: reduce)");
        const sync=()=>setEnabled(!pref.matches);
        const toggle=()=>setEnabled(v=>!v);
        sync();
        window.addEventListener("banmao:orb-toggle",toggle);
        pref.addEventListener("change",sync);
        return ()=>{window.removeEventListener("banmao:orb-toggle",toggle);pref.removeEventListener("change",sync)};
    },[]);
    return <div data-lights={enabled} className={small ? "mini-mascot" : "mascot-stage"}>
        {!small && <button type="button" className="orb-toggle" aria-label="Orb FX" aria-pressed={enabled} onClick={()=>window.dispatchEvent(new Event("banmao:orb-toggle"))}>✦ FX {enabled?"✓":"+"}</button>}
        <i className="orbit" aria-hidden="true"/>
        <div className="orb-depth">
            <Image src={smile} unoptimized alt={small ? "" : "BANMAO"} width={small ? 44 : 192}/>
            {(small ? [0] : [0,1]).map(track => (
                <div className="orb-track" key={track} aria-hidden="true">
                    {[0,1,2,3,4,5].map(i => <i key={i} style={{animationDelay: -(i * (track ? 1.43 : 1.08) + track) + "s"}}/>)}
                </div>
            ))}
        </div>
    </div>;
}

export function Celebration({action}: {action?:string}) {
    const burst = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!action || !burst.current || limitedMotion() || document.hidden) return;
        const small = matchMedia("(max-width:768px)").matches;
        const target = document.querySelector(".banmao-wallet-button.is-account, .banmao-wallet-button.is-avatar");
        const wallet = target?.getBoundingClientRect();
        const stage = document.querySelector(small ? ".mini-mascot" : ".mascot-stage");
        const box = stage?.getBoundingClientRect();
        const onscreen = box && box.bottom > 0 && box.top < innerHeight;
        const x = onscreen ? box.left + box.width/2 : innerWidth/2;
        const y = onscreen ? box.top + box.height/2 : innerHeight/2;
        const animations = Array.from(burst.current.children, (coin,i) => {
            const claim = action === "claimReward";
            const dx = claim ? (wallet ? wallet.left + wallet.width/2 : innerWidth-70) - x : (i-2)*(small ? 12 : 36);
            const dy = claim ? (wallet ? wallet.top + wallet.height/2 : 32) - y : -55;
            return coin.animate([
                {transform:"translate("+x+"px,"+y+"px) scale(.3)",opacity:0},
                {transform:"translate("+(x+dx*.4+(i-2)*12)+"px,"+(y+dy*.4-(small?12:65))+"px)",opacity:1,offset:.4},
                {transform:"translate("+(x+dx)+"px,"+(y+dy)+"px) scale(.6)",opacity:0}
            ], {duration:850,delay:i*65,easing:"ease-out"});
        });
        return () => animations.forEach(a=>a.cancel());
    }, [action]);
    return <div ref={burst} className="coin-flight" aria-hidden="true"><i/><i/><i/><i/><i/></div>;
}
