"use client";

import Image from "next/image";
import Link from "next/link";
import { Box, MessageCircleMore } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { HomeShare } from "../../components/sharing/ShareProject";
import { aiText } from "../../lib/ai/client/i18n";
import { requestAIChatOpen } from "../../lib/ai/client/openContract";
import ThemeToggle from "../components/theme/ThemeToggle";
import { KawaiiSprite, type SpriteName } from "./KawaiiSprite";
import { Web2DLanguageMenu } from "./Web2DLanguageMenu";
import { Web2DIcon } from "./icons";
import { web2dFallbackCopies, web2dSceneCopies, type Language, type Web2DFallbackCard } from "./locals";

export type Web2DLandingProps = {
    reason?: string;
    manual?: boolean;
    active?: boolean;
    lang?: Language;
    onLanguageChange?: (lang: Language) => void;
    onSwitchTo3D?: () => void;
};

const ZONES = {
    gamefi: { icon: "gamepad", sprite: "mini_gamefi", href: "/gamefi" },
    defi: { icon: "diamond", sprite: "mini_defi", href: "/defi" },
    collection: { icon: "gallery", sprite: "mini_collection", href: "/collection" },
} satisfies Record<string, { icon: string; sprite: SpriteName; href: string }>;

const ZONE_TABS = ["gamefi", "defi", "collection"] as const;
type Zone = typeof ZONE_TABS[number];
const EXTRAS = [
    { key: "community", icon: "chat" },
    { key: "token", icon: "chart-bar" },
] as const;
const SPIRIT_SPRITES = ["spirit_humor", "spirit_unity", "spirit_create"] as const;

const SOCIAL_LINKS = [
    { href: "https://x.com/banmao_x", icon: "twitter", label: "X / Twitter" },
    { href: "https://t.me/banmaofun", icon: "telegram", label: "Telegram" },
];

const CONTRACT_ADDRESS = "0x16d91d1615fc55b76d5f92365bd60c069b46ef78";

function RouteLink({ card }: { card: Web2DFallbackCard }) {
    const external = card.href.startsWith("http");
    const unavailable = card.statusType === "soon";
    const content = (
        <>
            <span className="web2d-route__icon" aria-hidden="true"><Web2DIcon name={card.icon} /></span>
            <span className="web2d-route__label">
                <strong>{card.label}</strong>
                {unavailable && <small>{card.status}</small>}
            </span>
            {!unavailable && <Web2DIcon name={external ? "external-link" : "arrow-right"} />}
        </>
    );

    if (unavailable) return <div className="web2d-route web2d-route--soon">{content}</div>;

    const label = `${card.label} — ${card.desc}`;
    return external ? (
        <a className="web2d-route" href={card.href} aria-label={label} target="_blank" rel="noopener noreferrer">{content}</a>
    ) : (
        <Link className="web2d-route" href={card.href} aria-label={label} prefetch={false}>{content}</Link>
    );
}

export function Web2DLanding({
    reason,
    active = true,
    lang = "en",
    onLanguageChange,
    onSwitchTo3D,
}: Web2DLandingProps) {
    const [selection, setSelection] = useState<{ zone: Zone; cue: number }>({ zone: "gamefi", cue: 0 });
    const tabRefs = useRef<Partial<Record<Zone, HTMLButtonElement | null>>>({});
    const panelRef = useRef<HTMLDivElement>(null);

    const copy = web2dFallbackCopies[lang] ?? web2dFallbackCopies.en;
    const scene = web2dSceneCopies[lang] ?? web2dSceneCopies.en;
    const { zone, cue } = selection;

    function selectZone(nextZone: Zone, initiatedByPointer = false) {
        setSelection(({ cue }) => ({ zone: nextZone, cue: cue + 1 }));

        const panel = panelRef.current;
        if (!initiatedByPointer || !panel) return;

        const overflow = panel.getBoundingClientRect().top + 136 - window.innerHeight;
        if (overflow <= 0) return;
        // Reveal the first route while keeping the portal row in view.
        const scrollArea = panel.closest(".web3d-view-layer--2d") ?? window;
        scrollArea.scrollBy({ top: overflow + 12, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }

    function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, tab: Zone) {
        const index = ZONE_TABS.indexOf(tab);
        const last = ZONE_TABS.length - 1;
        let next = index;

        if (event.key === "ArrowRight") next = (index + 1) % ZONE_TABS.length;
        else if (event.key === "ArrowLeft") next = (index + last) % ZONE_TABS.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = last;
        else return;

        event.preventDefault();
        const nextTab = ZONE_TABS[next];
        selectZone(nextTab);
        tabRefs.current[nextTab]?.focus();
    }

    return (
        <div className="web2d" lang={lang} aria-label={copy.ariaLabels.experience}>
            <header className="web2d-topbar">
                <div className="web2d-topbar__inner web2d-container">
                    <Link className="web2d-logo" href="/" aria-label={copy.ariaLabels.home}>
                        <Image src="/branding/banmao_logo.png" alt="" width={34} height={34} />
                        <strong>BANMAO</strong>
                    </Link>
                    <div className="web2d-topbar__settings">
                        {onSwitchTo3D && (
                            <button
                                type="button"
                                className="web2d-topbar__control web2d-topbar__mode"
                                onClick={onSwitchTo3D}
                                aria-label={scene.switchTo3D}
                                title={scene.switchTo3D}
                            >
                                <Box aria-hidden="true" /><span>3D</span>
                            </button>
                        )}
                        <ThemeToggle label={scene.appearance} />
                        {onLanguageChange && (
                            <Web2DLanguageMenu language={lang} label={copy.ariaLabels.selectLanguage} onChange={onLanguageChange} />
                        )}
                    </div>
                </div>
            </header>

            <main className="web2d-main web2d-container">
                <section className="web2d-world" aria-labelledby="web2d-world-title" data-active={active}>
                    <div className="web2d-world__floor" aria-hidden="true" />
                    <div className="web2d-world__art" aria-hidden="true">
                        <div className="web2d-world__orbit" />
                        <div className="web2d-world__spark web2d-world__spark--top" />
                        <div className="web2d-world__spark web2d-world__spark--bottom" />
                        <KawaiiSprite
                            name="hero_eastwest"
                            mobileName="hero_eastwest_1"
                            enabled={active}
                            className="web2d-world__mascot"
                            eager
                        />
                        <KawaiiSprite
                            name="buddy_greet"
                            enabled={active}
                            className="web2d-world__buddy"
                        />
                    </div>
                    <div className="web2d-world__title">
                        <h1 id="web2d-world-title">BANMAO</h1>
                        <p>{scene.tagline}</p>
                        {reason && <small className="web2d-world__notice">{reason}</small>}
                    </div>
                    <div className="web2d-world__select" id="web2d-explore">
                        <h2 id="web2d-explore-title">{scene.chooseZone}</h2>
                        <div className="web2d-portals" role="tablist" aria-labelledby="web2d-explore-title">
                            {ZONE_TABS.map((tab) => (
                                <button
                                    key={tab}
                                    type="button"
                                    role="tab"
                                    id={`web2d-tab-${tab}`}
                                    className="web2d-portal"
                                    data-zone={tab}
                                    aria-selected={zone === tab}
                                    aria-controls="web2d-zone-panel"
                                    tabIndex={zone === tab ? 0 : -1}
                                    ref={(element) => { tabRefs.current[tab] = element; }}
                                    onClick={(event) => selectZone(tab, event.detail > 0)}
                                    onKeyDown={(event) => handleTabKey(event, tab)}
                                >
                                    <span className="web2d-portal__art" aria-hidden="true">
                                        <KawaiiSprite
                                            name={ZONES[tab].sprite}
                                            enabled={active}
                                            className="web2d-portal__mascot"
                                            idlePauseMs={650}
                                            playCue={zone === tab ? cue : 0}
                                        />
                                    </span>
                                    <span className="web2d-portal__caption">
                                        <Web2DIcon name={ZONES[tab].icon} />
                                        <strong>{scene.zones[tab]}</strong>
                                        <Web2DIcon name="chevron-down" />
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                <div
                    className="web2d-zone-panel"
                    data-zone={zone}
                    id="web2d-zone-panel"
                    ref={panelRef}
                    role="tabpanel"
                    aria-labelledby={`web2d-tab-${zone}`}
                >
                    <div className="web2d-zone-panel__heading">
                        <h2><Web2DIcon name={ZONES[zone].icon} />{copy.tabs[zone]}</h2>
                        <Link href={ZONES[zone].href} className="web2d-zone-panel__open" prefetch={false}>
                            {scene.openZone[zone]} <Web2DIcon name="arrow-right" />
                        </Link>
                    </div>
                    <ul className="web2d-zone-panel__routes" key={zone}>
                        {copy.cards[zone].filter(({ statusType }) => statusType === "live").map((card) => (
                            <li key={`${card.href}-${card.label}`}><RouteLink card={card} /></li>
                        ))}
                    </ul>
                </div>

                <div className="web2d-extras">
                    {EXTRAS.map(({ key, icon }) => (
                        <details className="web2d-extra" key={key}>
                            <summary><Web2DIcon name={icon} />{copy.tabs[key]}<Web2DIcon name="chevron-down" /></summary>
                            <ul className="web2d-extra__routes">
                                {copy.cards[key].map((card) => (
                                    <li key={`${card.href}-${card.label}`}><RouteLink card={card} /></li>
                                ))}
                            </ul>
                        </details>
                    ))}
                </div>

                <section className="web2d-spirit" aria-labelledby="web2d-spirit-title">
                    <h2 id="web2d-spirit-title">{scene.valuesTitle}</h2>
                    <div className="web2d-spirit__grid">
                        {SPIRIT_SPRITES.map((sprite, index) => (
                            <figure className="web2d-spirit__item" key={sprite}>
                                <KawaiiSprite name={sprite} enabled={active} className="web2d-spirit__mascot" />
                                <figcaption>{scene.values[index]}</figcaption>
                            </figure>
                        ))}
                    </div>
                </section>
            </main>

            <footer className="web2d-end">
                <div className="web2d-end__inner web2d-container">
                    <div className="web2d-end__brand">
                        <KawaiiSprite name="sleepy_footer" enabled={active} className="web2d-end__mascot" />
                        <span><strong>BANMAO</strong><small>© {new Date().getFullYear()} · X LAYER</small></span>
                    </div>
                    <nav className="web2d-end__social" aria-label={copy.tabs.community}>
                        {SOCIAL_LINKS.map((link) => (
                            <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.label}>
                                <Web2DIcon name={link.icon} />
                            </a>
                        ))}
                    </nav>
                    <div className="web2d-end__tools">
                        {active && <HomeShare language={lang} inline />}
                        <button
                            type="button"
                            className="web2d-end__assistant"
                            aria-haspopup="dialog"
                            aria-label={aiText(lang, "ask")}
                            onClick={() => requestAIChatOpen(window)}
                        >
                            <MessageCircleMore aria-hidden="true" /> BANMAO AI
                        </button>
                    </div>
                    <details className="web2d-end__contract">
                        <summary>{scene.contract}</summary>
                        <code>{CONTRACT_ADDRESS}</code>
                    </details>
                </div>
            </footer>
        </div>
    );
}
