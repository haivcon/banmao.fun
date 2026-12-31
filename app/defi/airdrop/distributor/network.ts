"use client";

import { useState } from "react";
import { useAccount, usePublicClient, useSendTransaction } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { type Address, type Hex, type Hash, zeroAddress } from "viem";
import { multiSenderAddress } from "./deployment";
import { chainId } from "./multi";
import { executableHash, runtimeHash } from "./multiAbi";
import { matchesRuntime } from "./runtime";

export const configured = !!multiSenderAddress;
export const distributor: Address = multiSenderAddress ?? zeroAddress;
export const explorer = "https://web3.okx.com/vi/explorer/x-layer/evm";
export function message(e: unknown) {
    if (e && typeof e === "object" && "shortMessage" in e) return String(e.shortMessage).slice(0, 220);
    return (e instanceof Error ? e.message : String(e)).slice(0, 220);
}

export function useDistributor() {
    const { address, chainId: walletChain, isConnected } = useAccount();
    const client = usePublicClient({ chainId });
    const wallet = useSendTransaction();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [hash, setHash] = useState<Hash>();
    const check = async () => {
        if (!client || distributor === zeroAddress || (await client.getChainId()) !== chainId)
            throw Error("Check the X Layer network and distributor address.");
        const code = await client.getCode({ address: distributor });
        if (!matchesRuntime(code, runtimeHash, executableHash))
            throw Error("Unverified BanmaoMultiSender deployment.");
        return true;
    };
    const verification = useQuery({
        queryKey: ["banmao-runtime", chainId, distributor, runtimeHash],
        queryFn: check,
        enabled: !!client && configured,
        retry: false,
        staleTime: 60_000,
    });
    const ready = !!verification.data && !verification.error;
    const connected = ready && isConnected && walletChain === chainId && !!address;
    const run = async (fn: () => Promise<void>) => {
        if (busy) return;
        setError("");
        setBusy(true);
        try {
            await fn();
        } catch (e) {
            setError(message(e));
        } finally {
            setBusy(false);
        }
    };
    const submit = async (data: Hex, value = 0n, to: Address = distributor, review?: (result: Hex) => boolean, onHash?: (hash: Hash) => void) => {
        if (!connected || !address || !client) throw Error("Connect on X Layer (196)");
        await check();
        const req = { account: address, to, data, value };
        const simulation = await client.call(req);
        if (review && !review(simulation.data ?? "0x")) return;
        const gas = ((await client.estimateGas(req)) * 125n) / 100n;
        const tx = await wallet.sendTransactionAsync({ ...req, gas, chainId });
        setHash(tx);
        onHash?.(tx);
        const receipt = await client.waitForTransactionReceipt({ hash: tx, timeout: 120_000 });
        if (receipt.status !== "success" || receipt.transactionHash !== tx)
            throw Error("Check the transaction on Explorer before continuing.");
        return receipt;
    };
    return {
        address,
        client,
        connected,
        ready,
        submit,
        run,
        busy,
        hash,
        error: error || (verification.error ? message(verification.error) : ""),
    };
}
