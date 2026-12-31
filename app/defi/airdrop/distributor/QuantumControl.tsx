"use client";
import { translator } from "./locale";
import { ShieldCheck, Plus, Download, Upload } from "lucide-react";
import { compact } from "./compact";

import { useRef, useState } from "react";
import { zeroHash, type Hex, encodeFunctionData } from "viem";
import { useDistributor, distributor } from "./network";
import { abi } from "./multiAbi";
import { keyDigest, signDigest } from "./multi";
import { newFile, unlockFile } from "./keyFile";
import styles from "./distributor.module.css";

export type LocalKey = { seed: Uint8Array; hash: Hex; encrypted: string; created?: boolean };
type Props = {
    personal: boolean;
    setPersonal: (v: boolean) => void;
    network: ReturnType<typeof useDistributor>;
    pinned: Hex;
    current?: LocalKey;
    onKey: (key?: LocalKey) => void;
    refresh: (height: bigint) => Promise<void>;
    disabled: boolean;
    lang: string;
    validity: number;
    setValidity: (seconds: number) => void;
};

export function QuantumControl({
    personal,
    setPersonal,
    network,
    pinned,
    current,
    onKey,
    refresh,
    disabled,
    lang,
    validity,
    setValidity,
}: Props) {
    const { client, address, connected, busy, run, submit } = network;
    const t = translator(lang);
    const password = useRef<HTMLInputElement>(null);
    const [next, setNext] = useState<Hex>();
    const fixed = pinned !== zeroHash;
    const unlocked = current?.hash === pinned;
    const [shown, show] = useState(false);
    const [length, setLength] = useState(0);
    const [backup, ack] = useState(false);
    const [creating, setCreating] = useState(true);
    const [expanded, setExpanded] = useState(false);
    const [notice, setNotice] = useState("");
    const [working, setWorking] = useState("");
    const [localError, setLocalError] = useState("");
    const [makeReplacement, setMakeReplacement] = useState(false);
    const [replacement, setReplacement] = useState<Hex>();
    const [downloadable, setDownloadable] = useState<string>();
    const confirmation = useRef<HTMLInputElement>(null);
    const locked = fixed && !unlocked;
    const durations = [
        [600, t("10 phút", "10 min")],
        [3600, t("1 giờ", "1 hour")],
        [86400, t("24 giờ", "24 hours")],
        [604800, t("7 ngày", "7 days")],
    ] as const;
    const duration = durations.find(([seconds]) => seconds === validity)?.[1];
    const clearPassword = () => {
        show(false);
        setLength(0);
        ack(false);
        if (password.current) password.current.value = "";
        if (confirmation.current) confirmation.current.value = "";
    };
    const download = (text: string) => {
        const file = JSON.parse(text);
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const a = document.createElement("a");
        a.download = "banmao-quantum-" + file.hash.slice(2, 14) + ".json";
        a.href = url;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    };
    const task = (label: string, action: () => Promise<void>) =>
        run(async () => {
            setWorking(label);
            setNotice("");
            setLocalError("");
            try {
                await action();
            } catch (err) {
                setLocalError(
                    err instanceof Error ? err.message : t("Không thể xử lý khóa.", "Could not process key."),
                );
            } finally {
                setWorking("");
            }
        });
    const create = (forRotation = false) =>
        task(t("Đang tạo khóa…", "Creating key…"), async () => {
            const pass = password.current?.value ?? "";
            if (pass.length < 12) throw Error(t("Mật khẩu cần ít nhất 12 ký tự.", "Use at least 12 characters."));
            if (pass !== confirmation.current?.value)
                throw Error(t("Hai mật khẩu chưa khớp.", "Passwords do not match."));
            clearPassword();
            const encrypted = await newFile(pass);
            if (forRotation) {
                setReplacement(JSON.parse(encrypted).hash);
                setMakeReplacement(false);
                setNext(undefined);
                setDownloadable(encrypted);
                setNotice(
                    t(
                        "Mở lại tệp vừa tải bằng mật khẩu mới để xác nhận trước khi đổi khóa.",
                        "Reopen the downloaded file with its password before rotating.",
                    ),
                );
            } else {
                const key = await unlockFile(encrypted, pass);
                onKey({ ...key, encrypted, created: true });
                setNotice(
                    t(
                        "Khóa mới đã sẵn sàng ký. Kiểm tra tệp JSON trong thư mục tải xuống và sao lưu.",
                        "Your new key is ready to sign. Check Downloads and back up the JSON file.",
                    ),
                );
            }
            download(encrypted);
        });
    const load = (file: File, forRotation = false) =>
        task(t("Đang mở khóa…", "Unlocking…"), async () => {
            if (forRotation) setNext(undefined);
            if (file.size > 2048) throw Error(t("Tệp khóa không hợp lệ.", "Invalid key file."));
            const pass = password.current?.value ?? "";
            if (!pass)
                throw Error(
                    t("Nhập mật khẩu tệp trước khi chọn tệp.", "Enter the file password before choosing a file."),
                );
            clearPassword();
            const encrypted = await file.text();
            let key;
            try {
                key = await unlockFile(encrypted, pass);
            } catch {
                throw Error(t("Sai mật khẩu hoặc tệp khóa không hợp lệ.", "Wrong password or invalid key file."));
            }
            if (forRotation) {
                key.seed.fill(0);
                if (key.hash === pinned)
                    throw Error(t("Đây là khóa đang liên kết. Hãy chọn khóa khác.", "Choose a different key."));
                if (replacement && key.hash !== replacement)
                    throw Error(
                        t(
                            "Tệp không khớp với khóa thay thế vừa tạo.",
                            "This file does not match the new replacement key.",
                        ),
                    );
                setNext(key.hash);
                setNotice(
                    t(
                        "Đã kiểm tra tệp thay thế. Xác nhận trong ví để đổi khóa.",
                        "Replacement verified. Confirm in your wallet to rotate.",
                    ),
                );
            } else {
                if (fixed && key.hash !== pinned) {
                    key.seed.fill(0);
                    throw Error(
                        t(
                            "Tệp này không khớp với khóa đã liên kết của ví.",
                            "This key does not match the wallet's pinned key.",
                        ),
                    );
                }
                onKey({ ...key, encrypted });
                setNotice(
                    t(
                        "Đã mở tệp. Khóa này sẽ ký lô tiếp theo.",
                        "File unlocked. This key will sign the next batch.",
                    ),
                );
            }
        });
    const change = (target: Hex) =>
        task(t("Đang chờ xác nhận trong ví…", "Waiting for wallet confirmation…"), async () => {
            if (!address || !client || !connected || !current || (fixed && !unlocked))
                throw Error(t("Kết nối ví và mở khóa trước.", "Connect your wallet and unlock the key first."));
            if (
                !window.confirm(
                    (target === zeroHash
                        ? t("Gỡ liên kết khóa", "Unpin key")
                        : fixed
                          ? t("Đổi khóa đã liên kết", "Rotate pinned key")
                          : t("Liên kết khóa", "Pin key")) +
                        "\n" +
                        address +
                        "\n" +
                        target,
                )
            )
                return;
            const nonce = await client.readContract({
                abi,
                address: distributor,
                functionName: "nonces",
                args: [address],
                authorizationList: undefined,
            });
            const deadline = (await client.getBlock()).timestamp + BigInt(validity);
            const { proof } = await signDigest(
                keyDigest(distributor, address, nonce, deadline, pinned, target),
                current.seed,
            );
            const data = fixed
                ? encodeFunctionData({ abi, functionName: "rotateQuantumKey", args: [target, deadline, proof] })
                : encodeFunctionData({ abi, functionName: "registerQuantumKey", args: [deadline, proof] });
            const receipt = await submit(data);
            if (receipt) {
                if (target !== current.hash) onKey();
                setNext(undefined);
                setReplacement(undefined);
                setMakeReplacement(false);
                setDownloadable(undefined);
                clearPassword();
                await refresh(receipt.blockNumber);
                setNotice(t("Đã cập nhật liên kết trên X Layer.", "Wallet binding updated on X Layer."));
            }
        });
    const mode = disabled
        ? t("Chờ kiểm tra", "Checking")
        : locked || (personal && !current)
          ? t("Cần mở khóa", "Unlock required")
          : fixed
            ? t("Đã liên kết", "Pinned")
            : current
              ? t("Đã mở khóa", "Unlocked")
              : t("Khóa tạm", "Temporary");
    const filePicker = (rotate: boolean) => (
        <label className={styles.filePick}>
            <Upload size={16} aria-hidden />
            {rotate
                ? t("Mở tệp thay thế", "Open replacement file")
                : t("Chọn tệp JSON để mở khóa", "Unlock with a JSON file")}
            <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void load(file, rotate);
                }}
            />
        </label>
    );
    const passwordFields = (confirm: boolean) => (
        <div className={styles.passwords}>
            <label>
                {confirm ? t("Mật khẩu mới", "New password") : t("Mật khẩu tệp khóa", "Key file password")}
                <input
                    type={shown ? "text" : "password"}
                    ref={password}
                    onChange={(e) => setLength(e.currentTarget.value.length)}
                    autoComplete={confirm ? "new-password" : "current-password"}
                    placeholder={
                        confirm
                            ? t("Ít nhất 12 ký tự", "At least 12 characters")
                            : t("Nhập mật khẩu của tệp", "Enter file password")
                    }
                />
            </label>
            {confirm && (
                <label>
                    {t("Xác nhận mật khẩu", "Confirm password")}
                    <input
                        type={shown ? "text" : "password"}
                        ref={confirmation}
                        autoComplete="new-password"
                        placeholder={t("Nhập lại mật khẩu", "Repeat password")}
                    />
                </label>
            )}
            <div className={styles.passTools}>
                <label>
                    <input type="checkbox" checked={shown} onChange={(e) => show(e.target.checked)} />
                    {t("Hiện mật khẩu", "Show password")}
                </label>
                {confirm && (
                    <span aria-live="polite">
                        <meter min={0} max={20} low={12} high={16} optimum={20} value={Math.min(20, length)} />{" "}
                        {length < 12
                            ? t("Tối thiểu 12 ký tự", "Minimum 12 characters")
                            : length < 16
                              ? t("Đủ độ dài", "Length OK")
                              : t("16 ký tự trở lên", "16+ characters")}
                    </span>
                )}
            </div>
        </div>
    );
    return (
        <details
            className={styles.disclosure}
            open={expanded || locked}
            onToggle={(e) => setExpanded(e.currentTarget.open)}
        >
            <summary>
                <ShieldCheck size={18} aria-hidden />
                <span>{t("Khóa Quantum và thời hạn ký", "Quantum key and signature lifetime")}</span>
                <small>{duration}</small>
                <Plus size={17} aria-hidden />
            </summary>
            <fieldset disabled={busy || disabled} className={styles.keyControls}>
                <div className={styles.keySection}>
                    <b>{t("Thời hạn chữ ký", "Signature lifetime")}</b>
                    <div
                        className={styles.options}
                        role="group"
                        aria-label={t("Thời hạn chữ ký", "Signature lifetime")}
                    >
                        {durations.map(([seconds, label]) => (
                            <button
                                type="button"
                                key={seconds}
                                aria-pressed={validity === seconds}
                                onClick={() => setValidity(seconds)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <p>
                        {t(
                            "Thời hạn tính từ lúc ký từng lô. Tệp khóa không hết hạn theo chữ ký.",
                            "Lifetime starts when each batch is signed. It does not expire the key file.",
                        )}
                    </p>
                </div>
                <div className={styles.keySection}>
                    <div className={styles.row}>
                        <b>{t("Khóa ký lô tiếp theo", "Key for the next batch")}</b>
                        <span className={styles.badge} data-ok={!!current && !locked}>
                            {mode}
                        </span>
                    </div>
                    {!fixed && (
                        <div className={styles.options}>
                            <button
                                type="button"
                                aria-pressed={!personal && !current}
                                onClick={() => {
                                    clearPassword();
                                    onKey();
                                    setPersonal(false);
                                    setLocalError("");
                                    setNotice("");
                                }}
                            >
                                {t("Khóa tự động", "Automatic key")}
                            </button>
                            <button
                                type="button"
                                aria-pressed={personal || !!current}
                                onClick={() => setPersonal(true)}
                            >
                                {t("Khóa cá nhân", "Personal key")}
                            </button>
                        </div>
                    )}
                    {disabled ? (
                        <p>
                            {t(
                                "Kết nối ví trên X Layer và chờ kiểm tra trạng thái khóa.",
                                "Connect on X Layer and wait for the key check.",
                            )}
                        </p>
                    ) : locked ? (
                        <p>
                            {t(
                                "Ví này đã liên kết khóa. Nhập mật khẩu và chọn đúng tệp đã lưu để gửi Quantum.",
                                "Enter the password and open this wallet’s pinned key file to send with Quantum.",
                            )}
                        </p>
                    ) : personal && !current ? (
                        <p>
                            {t(
                                "Tạo tệp mới hoặc mở tệp đã lưu để ký.",
                                "Create a file or open your saved key to sign.",
                            )}
                        </p>
                    ) : !current ? (
                        <p>
                            {t(
                                "Bạn có thể gửi ngay với khóa tạm riêng cho từng lô. Nếu muốn dùng lại khóa, hãy tạo hoặc mở tệp trước khi gửi.",
                                "Send immediately with a temporary key for each batch. To reuse a key, create or unlock a file before sending.",
                            )}
                        </p>
                    ) : (
                        <p>
                            {t(
                                "Khóa đang mở chỉ được dùng trong phiên xác nhận này. Lần sau hãy mở lại tệp.",
                                "This key is unlocked for this review only. Open its file again next time.",
                            )}
                        </p>
                    )}
                    {(fixed || current) && (
                        <code className={styles.fingerprint}>
                            {t("Mã nhận diện", "Key ID")} · {fixed ? pinned : current?.hash}
                        </code>
                    )}
                    {!fixed && !personal && !current ? null : !current || locked ? (
                        <>
                            {!fixed && (
                                <div className={styles.options}>
                                    {[true, false].map((value) => (
                                        <button
                                            key={String(value)}
                                            type="button"
                                            aria-pressed={creating === value}
                                            onClick={() => {
                                                clearPassword();
                                                setCreating(value);
                                                setNotice("");
                                                setLocalError("");
                                            }}
                                        >
                                            {value
                                                ? t("Tạo khóa mới", "Create key")
                                                : t("Mở khóa đã lưu", "Open saved key")}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {passwordFields(!fixed && creating)}
                            {!fixed && creating ? (
                                <button type="button" className={styles.primary} onClick={() => create()}>
                                    <Download size={16} />{" "}
                                    {t("Tạo, tải và dùng khóa", "Create, download and use key")}
                                </button>
                            ) : (
                                filePicker(false)
                            )}
                            <p>
                                {t(
                                    "Tệp JSON được mã hóa trên thiết bị. Dùng mật khẩu riêng, không nhập cụm từ khôi phục của ví.",
                                    "JSON is encrypted on this device. Use a separate password, never your wallet recovery phrase.",
                                )}
                            </p>
                        </>
                    ) : (
                        <>
                            <div className={styles.keyActions}>
                                <button type="button" onClick={() => download(current.encrypted)}>
                                    <Download size={16} /> {t("Tải lại tệp khóa", "Download key again")}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        clearPassword();
                                        onKey();
                                        setNext(undefined);
                                        setCreating(false);
                                        setNotice("");
                                        setLocalError("");
                                        setMakeReplacement(false);
                                        setReplacement(undefined);
                                        setDownloadable(undefined);
                                    }}
                                >
                                    {t("Khóa lại", "Lock")}
                                </button>
                            </div>
                            {!fixed && (
                                <label className={styles.ack}>
                                    <input
                                        type="checkbox"
                                        checked={backup}
                                        onChange={(e) => ack(e.target.checked)}
                                    />
                                    {t(
                                        "Tôi đã sao lưu tệp khóa và lưu mật khẩu riêng.",
                                        "I backed up the key file and stored the password separately.",
                                    )}
                                </label>
                            )}
                            <details className={styles.manageKey}>
                                <summary>{t("Quản lý liên kết với ví", "Manage wallet binding")}</summary>
                                <p>
                                    {t(
                                        "Liên kết là tùy chọn và cần giao dịch trong ví. Sau khi liên kết, mọi lần gửi Quantum phải dùng đúng khóa. Mất tệp hoặc mật khẩu sẽ không thể đổi hay gỡ khóa. Standard vẫn dùng được.",
                                        "Binding is optional and requires a wallet transaction. Quantum then requires this key. Losing the file or password prevents rotation and removal. Standard remains available.",
                                    )}
                                </p>
                                {!fixed ? (
                                    current.created ? (
                                        <p>
                                            {t(
                                                "Để liên kết, chọn Khóa lại rồi mở lại tệp vừa tải để kiểm tra bản sao lưu.",
                                                "To bind, lock and reopen the downloaded file to verify your backup.",
                                            )}
                                        </p>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={!connected || !backup}
                                            onClick={() => change(current.hash)}
                                        >
                                            {t("Liên kết khóa với ví", "Pin key to wallet")}
                                        </button>
                                    )
                                ) : (
                                    <>
                                        <p>
                                            {t(
                                                "Để đổi khóa, mở tệp thay thế bằng mật khẩu của tệp đó hoặc tạo tệp mới.",
                                                "To rotate, unlock a replacement file with its own password or create a new file.",
                                            )}
                                        </p>
                                        {!replacement && (
                                            <div className={styles.options}>
                                                {[false, true].map((make) => (
                                                    <button
                                                        type="button"
                                                        key={String(make)}
                                                        aria-pressed={makeReplacement === make}
                                                        onClick={() => {
                                                            clearPassword();
                                                            setMakeReplacement(make);
                                                            setNext(undefined);
                                                            setNotice("");
                                                            setLocalError("");
                                                        }}
                                                    >
                                                        {make
                                                            ? t("Tạo khóa thay thế", "New replacement")
                                                            : t("Dùng tệp có sẵn", "Existing file")}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        {passwordFields(makeReplacement)}
                                        {makeReplacement && (
                                            <button type="button" onClick={() => create(true)}>
                                                {t("Tạo và tải khóa thay thế", "Create and download replacement")}
                                            </button>
                                        )}
                                        {downloadable && (
                                            <button type="button" onClick={() => download(downloadable)}>
                                                {t("Tải lại khóa thay thế", "Download replacement again")}
                                            </button>
                                        )}
                                        {!makeReplacement && filePicker(true)}
                                        {next && next !== pinned && (
                                            <button
                                                type="button"
                                                disabled={!connected}
                                                onClick={() => change(next)}
                                            >
                                                {t("Đổi khóa", "Rotate key")} · {compact(next)}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={!connected}
                                            onClick={() => change(zeroHash)}
                                        >
                                            {t("Gỡ liên kết", "Unpin key")}
                                        </button>
                                    </>
                                )}
                            </details>
                        </>
                    )}
                    {(working || notice) && <p role="status">{working || notice}</p>}
                    {localError && <p role="alert">{localError}</p>}
                </div>
            </fieldset>
        </details>
    );
}
