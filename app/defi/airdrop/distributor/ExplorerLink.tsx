"use client";
import {translator} from "./locale";
import { compact } from "./compact";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { explorer } from "./network";
import styles from "./distributor.module.css";

export function ExplorerLink({
    value,
    label,
    lang,
    tx = false, token = false,
}: {
    value: string;
    label: string;
    lang: string;
    tx?: boolean; token?:boolean;
}) {
    const [copied, setCopied] = useState("");
    const [fallback, setFallback] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(value);
            setTimeout(() => setCopied(""), 1800);
        } catch {
            setFallback(true);
        }
    };
    return (
        <div className={styles.reference}>
            <span>{label}</span>
            <a
                href={explorer + (tx ? "/tx/" : token ? "/token/" : "/address/") + value}
                title={value}
                target="_blank"
                rel="noreferrer"
            >
                <code>{tx ? compact(value) : value}</code>
            </a>
            <button
                type="button"
                onClick={copy}
                aria-label={(translator(lang)("Sao chép ","Copy ")) + label}
                title={translator(lang)("Sao chép","Copy")}
            >
                {copied === value ? <Check size={16} /> : <Copy size={16} />}
            </button>
            {fallback && <code>{value}</code>}
        </div>
    );
}
