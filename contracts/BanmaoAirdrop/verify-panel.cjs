// Render the actual review components with controlled wallet and RPC query states.
// Does not connect to wallets, a browser, or a live network.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { zeroHash } = require("viem");

const directory = path.resolve(__dirname, "../../app/defi/airdrop/distributor");
const address = "0x" + "1".repeat(40);
const recipient = "0x" + "2".repeat(40);
const other = "0x" + "3".repeat(40);
const wallet = { address, client: {}, connected: true, busy: false };
const network = {
    configured: true,
    distributor: "0x" + "4".repeat(40),
    explorer: "https://example.invalid",
    useDistributor: () => wallet,
    message: (e) => e.message,
};
const state = { allowance: 0n, balance: 100n, pinned: zeroHash, fee: 2n, okb: 10n ** 19n, operator: false };
const preflight = {};
const mocks = {
    "./network": network,
    "./distributor.module.css": {},
    wagmi: {
        useAccount: () => ({ isConnected: true, chainId: 196, ...wallet }),
        useSwitchChain: () => ({}),
        useReadContract: () => ({ data: 1000000000000n }),
    },
    "../../../components/wallet/WalletConnection": { useWalletModal: () => ({}) },
    "@tanstack/react-query": {
        useQueryClient: () => ({}),
        useQuery(options) {
            if (options.queryKey[0] === "distributor-admin") return { data: adminState };
            if (options.queryKey[0] === "multi-exemption") return {};

            if (options.queryKey[0] === "multisender-status") return { data: state };
            assert.equal(options.queryKey[0], "multi-preflight");
            preflight.enabled = options.enabled;
            return preflight;
        },
    },
};
function load(name) {
    if (name === "./words.json") return require(path.join(directory, "words.json"));
    if (name in mocks) return mocks[name];
    if (!name.startsWith(".")) return require(name);
    const base = path.join(directory, name);
    const file = base + (fs.existsSync(base + ".tsx") ? ".tsx" : ".ts");
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        fileName: file,
        compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.CommonJS,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
        },
    }).outputText;
    const output = {};
    new Function("exports", "require", code)(output, load);
    mocks[name] = output;
    return output;
}

const { defaults, match } = load("./ScanTools");
const candidate = {address, balances: {OKB: "0.01"}, observedBlock: 90, checkedToken:other};
function matches(options, row = candidate, usd = "12") {
    return match(row, {...defaults, ...options}, new Set([address]), usd, 100, other);
}
assert(matches({okb:".01", usd:"12", blocks:"11"}));
assert(!matches({okb:"0.010000000000000001"}));
assert(!matches({usd:"13"}));
assert(!matches({blocks:"10"}));
assert(!matches({excludePrior:true}));
assert(!matches({}, {...candidate,hasToken:true}));
assert(matches({holders:true}, {...candidate,hasToken:true}));
assert(!matches({}, {...candidate,isContract:true}));
assert(matches({contracts:true, contractsOnly:true}, {...candidate,isContract:true}));
assert(!matches({contracts:true, contractsOnly:true}));
const { SendPanel } = load("./SendPanel");
const props = {
    lang: "vi",
    stepLabels: ["Nhập", "Xem trước", "Đang gửi", "Hoàn tất"],
    newAirdrop: () => {},
    kind: 0,
    token: "0x" + "5".repeat(40),
    symbol: "TEST",
    decimals: 0,
    entries: [
        { address: recipient, amount: "5" },
        { address: other, amount: "7" },
    ],
    raw: "",
    topUp: "",
    quantum: false,
    blacklist: new Set(),
};
function render(overrides = {}) {
    return renderToStaticMarkup(React.createElement(SendPanel, { ...props, ...overrides }));
}
function checkSend(html, enabled) {
    const button = html.match(/<button data-action="send"([^>]*)>/);
    assert(button, "Send button must remain visible");
    assert.equal(!button[1].includes("disabled"), enabled);
}
wallet.connected = false;
wallet.isConnected = false;
assert.match(render(), /Kết nối ví/);
wallet.isConnected = true;
wallet.chainId = 1;
assert.match(render(), /Chuyển sang X Layer/);
wallet.chainId = 196;
wallet.connected = true;
wallet.ready = true;
const { Estimate } = load("./TransferUI");
const estimate = renderToStaticMarkup(React.createElement(Estimate, { ...props, topUp: "0.001" }));
assert.match(estimate, /0.002002 OKB/);
assert.match(estimate, /12 TEST/);
let html = render();
assert.match(html, /Smart Preflight/);
for (const entry of props.entries) {
    assert.ok(html.includes("/address/" + entry.address + '"'));
    assert.ok(html.includes("<code>" + entry.address + "</code>"));
}
assert.ok(html.includes("<code>" + props.token + "</code>"));
const keyUI = render({ quantum: true });
assert.match(keyUI, /Khóa tự động/);
assert.match(keyUI, /Khóa cá nhân/);
assert.doesNotMatch(keyUI, /type="password"/);
assert.match(keyUI, /10 phút/);
assert.match(keyUI, /Số liệu chính xác/);
assert.match(keyUI, /Mô phỏng cả lô/);
assert(keyUI.includes("/address/" + recipient));
for (const [lang,label] of [["en","Personal key"],["zh","个人密钥"],["ko","개인용 키"],["ru","Личный ключ"],["id","Kunci pribadi"]]) {
    assert(render({quantum:true,lang}).includes(label));
}
assert.match(keyUI, /7 ngày/);
assert.doesNotMatch(keyUI, /<select/);
assert.match(html, /Phê duyệt/);
assert.equal(preflight.enabled, false);
checkSend(html, false);
state.allowance = 12n;
preflight.isFetching = true;
html = render();
assert.equal(preflight.enabled, true);
assert.match(html, /Đã duyệt/);
checkSend(html, false);
preflight.isFetching = false;
preflight.data = { ok: true, failures: [] };
checkSend(render(), true);
assert.match(render(), /Gửi đến 2 ví/);
preflight.data.gas = 100000000000n;
assert.match(render(), /0.000000100000000002 OKB/);
state.okb = 10n;
checkSend(render(), false);
state.okb = 10n ** 19n;
preflight.data = { ok: false, failures: [1] };
html = render();
assert(html.includes(other));
assert.match(html, /Loại dòng lỗi/);
checkSend(html, false);
preflight.data = { ok: true, failures: [] };
preflight.error = Error("RPC");
checkSend(render(), false);
preflight.error = null;
checkSend(render({ quantum: true }), true);
state.pinned = "0x" + "6".repeat(64);
checkSend(render({ quantum: true }), false);
state.pinned = zeroHash;
state.allowance = 0n;
html = render({ kind: 1, symbol: "OKB", decimals: 18, raw: recipient + ",0.1" });
assert.doesNotMatch(html, /Phê duyệt/);
checkSend(html, true);
state.operator = true;
checkSend(render({ kind: 2, symbol: "ERC-721", raw: recipient + ",0" }), true);
checkSend(render({ kind: 3, symbol: "ERC-1155", raw: recipient + ",0,2" }), true);
const lastHash = "0x" + "a".repeat(64);
global.sessionStorage = {
    getItem: () =>
        JSON.stringify({
            index: 1,
            last: lastHash,
            verified: true,
            receipts: [{ hash: lastHash, fee: "123456789", gas: "234567890", verified: true }],
        }),
};
const finished = render({ quantum: true });
assert.match(finished, /0.000000000123456789 OKB/);
assert.match(finished, /0.00000000023456789 OKB/);
assert.match(finished, /Tải kết quả CSV/);
assert.match(finished, /Tạo airdrop mới/);
assert.match(finished,/Biên nhận PNG/);
assert.match(finished,/t.me\/share/);
assert.match(finished, /Đã xác minh Quantum/);
delete global.sessionStorage;
network.configured = false;
checkSend(render({ quantum: true }), false);
assert.match(render({ entries: [props.entries[0], props.entries[0]] }), /Dòng 2 · Trùng/);
assert.match(render({ lang: "en", entries: [props.entries[0], props.entries[0]] }), /Duplicate/);
assert.match(render({ kind: 1, raw: recipient + ",1,2" }), /Dòng 1 · Số cột/);
assert.match(render(), /MultiSender/);
console.log("MultiSender review panel state tests passed");

network.configured = true;
const { zeroAddress, parseEther } = require("viem");
const adminState = {
    owner: address,
    treasury: recipient,
    pending: zeroAddress,
    blockNumber: 123n,
    paused: false,
    enabled: true,
    standard: parseEther("0.000001"),
    quantum: parseEther("0.000002"),
    cap: parseEther("0.0001"),
    collected: 0n,
    withdrawn: 0n,
    available: 0n,
    excess: 0n,
    rates: "current",
};
const Admin = load("./OwnerPanel").default;
const adminMarkup = () =>
    renderToStaticMarkup(React.createElement(Admin, { lang: "vi", reloadRoles: async () => {} }));
const ownerView = adminMarkup();
for (const full of [address, recipient]) {
    assert.ok(ownerView.includes("<code>" + full + "</code>"));
    assert.ok(ownerView.includes('title="' + full + '"'));
    assert.ok(ownerView.includes("/address/" + full));
}
assert.match(ownerView, /Công cụ quản trị/);
assert.match(ownerView, /rescueERC1155/);
assert.match(ownerView, /0.000022 OKB/);
assert.match(ownerView, /0.000044 OKB/);
assert.match(ownerView, /Điền ví dụ/);
assert.match(ownerView, /setTreasury/);
assert.match(ownerView, /Chưa có phí để rút/);
adminState.owner = other;
assert.equal(adminMarkup(), "");
adminState.pending = address;
assert.match(adminMarkup(), /Nhận quyền quản trị/);
assert.doesNotMatch(adminMarkup(), /setFees/);
console.log("MultiSender admin panel role and fee examples passed");
