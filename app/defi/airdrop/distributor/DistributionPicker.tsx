"use client";

import { formatEther, zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import { configured, distributor, explorer, useDistributor } from "./network";
import { chainId } from "./multi";
import { abi } from "./multiAbi";
import { Zap, ShieldCheck } from "lucide-react";
import styles from "./distributor.module.css";

const modes = ["standard", "quantum"] as const;
type Mode = (typeof modes)[number];

export function DistributionPicker({
    mode,
    locked,
    t,
    onSelect,
}: {
    mode: Mode;
    locked: boolean;
    t: (key: string) => string;
    onSelect: (mode: Mode) => void;
}) {
    const { ready, address, error } = useDistributor();
    const quote = useReadContract({
        chainId,
        address: distributor,
        abi,
        functionName: "quote",
        args: [address ?? zeroAddress, mode === "quantum", 1n],
        query: { enabled: ready && !!address, refetchInterval: 30_000 },
    });
    return (
        <section data-distributor-picker className={styles.picker} aria-label={t("protocolLabel")}>
            <div className={styles.row}>
                <strong>{t("protocolLabel")}</strong>
                {configured ? (
                    <a
                        href={explorer + "/address/" + distributor}
                        target="_blank"
                        rel="noreferrer"
                        title={distributor}
                    >
                        MultiSender <code>{distributor}</code>
                    </a>
                ) : (
                    t("distributorDemo")
                )}
            </div>
            <div className={styles.choices}>
                {modes.map((choice, i) => (
                    <button
                        type="button"
                        key={choice}
                        aria-pressed={choice === mode}
                        disabled={locked}
                        onClick={() => onSelect(choice)}
                    >
                        {i === 0 ? <Zap size={16} /> : <ShieldCheck size={16} />} {["Standard", "Quantum"][i]}
                    </button>
                ))}
            </div>
            <span>{t(mode + "Hint")}</span>
            {configured && (
                <span role="status" className={styles.rates}>
                    {error || quote.isError ? (
                        t("networkCheckFailed")
                    ) : !ready ? (
                        t("checkingDistributor")
                    ) : quote.data !== undefined ? (
                        <>
                            {t("unitFeeDistributor")} <b>{formatEther(quote.data)} OKB</b>
                        </>
                    ) : (
                        t("walletFeeDistributor")
                    )}
                </span>
            )}
        </section>
    );
}
