import assert from "node:assert/strict";
import ganache from "ganache";
import { ethers } from "ethers";
import { concatHex, keccak256, hexToBytes, zeroHash, zeroAddress, toHex } from "viem";
import * as sdk from "xlayer-pqc/ml-dsa";
import { compile } from "./build.mjs";
import { makeChunks, digest, authorize, openArgs, batchArgs } from "../../app/defi/airdrop/distributor/plan.ts";

const { artifact, contracts } = compile({
    "Fixtures.sol": {
        content: `
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract Asset is ERC20 {
    bool public taxed;
    constructor(address sender) ERC20("Test","T") { _mint(sender,100000); }
    function toggleTax() external { taxed = !taxed; }
    function _update(address from, address to, uint256 v) internal override {
        if (taxed && v > 0) { super._update(from,address(0),1); v--; }
        super._update(from,to,v);
    }
}
// Minimal ERC-20 interface without symbol, decimals or a transferFrom return value.
contract ClassicAsset {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    address public blocked;
    constructor(address sender) { balanceOf[sender] = 1000; }
    function setBlocked(address target) external { blocked = target; }
    function approve(address spender, uint256 value) external { allowance[msg.sender][spender] = value; }
    function transferFrom(address sender, address recipient, uint256 value) external {
        require(recipient != blocked);
        allowance[sender][msg.sender] -= value;
        balanceOf[sender] -= value;
        balanceOf[recipient] += value;
    }
}
contract ReturnsFalse {
    uint256 public writes;
    function transferFrom(address,address,uint256) external returns (bool) { writes++; return false; }
}
contract RoundingAsset is ERC20 {
    constructor(address sender) ERC20("Shares","SH") { _mint(sender,100000); }
    function _update(address from, address to, uint256 v) internal override {
        super._update(from,to,from == address(0) ? v : v - v % 2);
    }
}
// Local EVM has no ML-DSA support. Accept only the exact SDK-verified public test vector.
contract Fixture {
    bytes32 immutable valid;
    constructor(bytes32 hash) {valid=hash;}
    fallback(bytes calldata data) external returns (bytes memory) {
        return abi.encode(keccak256(data)==valid);
    }
}`,
    },
});
const rpc = ganache.provider({ chain: { chainId: 196, hardfork: "shanghai" }, logging: { quiet: true } });
const provider = new ethers.providers.Web3Provider(rpc);
const [admin, sender, a, b, c, treasury] = await provider.listAccounts();
const deploy = async (input, ...args) => {
    const factory = new ethers.ContractFactory(input.abi, input.evm.bytecode.object, provider.getSigner(admin));
    return (await factory.deploy(...args)).deployed();
};
const send = async (p) => (await p).wait();
const fail = async (p) => assert.rejects(p, /revert|CALL_EXCEPTION|UNPREDICTABLE_GAS_LIMIT/);
try {
    const d = await deploy(artifact, admin, treasury);
    const user = d.connect(provider.getSigner(sender));
    const token = await deploy(contracts["Fixtures.sol"].Asset, sender);
    const entries = [a, b, c].map((address, i) => ({ address, amount: String(i + 10) }));
    const plan = makeChunks(sender, token.address, d.address, 0, entries, 2);
    assert.throws(() => makeChunks(sender, token.address, d.address, 0, [entries[0], entries[0]], 2));
    assert.throws(() => makeChunks(sender, token.address, d.address, 0, [{ address: a, amount: "1.2" }], 2));
    const deadline = BigInt((await provider.getBlock("latest")).timestamp) + 1800n;
    const base = { sender, token: token.address, contract: d.address, deadline, flexible: false, ...plan };
    const campaign = async (n, quantum, unitFee) => {
        const m = { ...base, id: toHex(n, { size: 32 }), quantum, unitFee };
        return { ...m, ...(await authorize(m)) };
    };
    assert.equal((await d.quote(sender, false, 200)).toString(), "0");
    await fail(user.setFees(true, 1, 1));
    await fail(user.setTreasury(a));
    await fail(d.setTreasury(zeroAddress));
    await fail(d.setFees(true, 100000000000001n, 1));
    await send(d.setFees(true, 10, 20));
    await send(d.setExempt(a, true));
    assert.equal((await d.quote(a, true, 1)).toString(), "0");
    const standard = await campaign(1, false, 10n);
    await fail(user.open(...openArgs({ ...standard, budget: 2n })));
    await fail(user.open(...openArgs({ ...standard, unitFee: 0n })));
    await send(user.open(...openArgs(standard)));
    await fail(user.open(...openArgs(standard)));
    await send(d.setFees(true, 11, 20));
    const first = batchArgs(standard, 0);
    await fail(user.distribute(...first, { value: 20 }));
    await send(token.connect(provider.getSigner(sender)).approve(d.address, 66));
    await fail(user.distribute(...first, { value: 19 }));
    await fail(user.distribute(...first, { value: 21 }));
    await fail(user.distribute(...batchArgs(standard, 1), { value: 10 }));
    await fail(user.distribute(...first.map((v, i) => (i === 2 ? [b, a] : v)), { value: 20 }));
    assert.equal(String(await d.collected()), "0");
    await send(d.setPaused(true));
    await fail(user.distribute(...first, { value: 20 }));
    await send(d.setPaused(false));
    await send(token.toggleTax());
    const taxed = await send(user.distribute(...first, { value: 20 }));
    const record = taxed.events.find(e => e.event === "Distributed").args;
    assert.equal(String(record.amount), "21");
    assert.equal(String(record.fee), "20");
    assert.equal(String(await token.balanceOf(a)), "9");
    assert.equal(String(await token.balanceOf(b)), "10");
    assert.equal(String(await token.balanceOf(d.address)), "0");
    assert.equal(String(await provider.getBalance(d.address)), "20");
    await send(token.toggleTax());
    await fail(user.distribute(...first, { value: 20 }));
    await send(user.distribute(...batchArgs(standard, 1), { value: 10 }));
    await fail(user.distribute(...batchArgs(standard, 1), { value: 10 }));
    assert.equal(String(await d.collected()), "30");
    console.log("PASS standard, exact fees, quote lock, replay, order, tax, pause, exemption");
    const pq = await campaign(2, true, 20n);
    const input = concatHex([pq.pk, pq.signature, digest(pq)]);
    assert(sdk.verifyInput(hexToBytes(input)));
    assert(!sdk.verifyInput(hexToBytes(concatHex([pq.pk, pq.signature, zeroHash]))));
    await send(user.open(...openArgs(pq)));
    const signed = batchArgs(pq, 0);
    await fail(user.distribute(...signed, { value: 40 }));
    if (process.argv.includes("--xlayer")) {
        for (const msg of [digest(pq), zeroHash]) {
            const response = await fetch("https://xlayerrpc.okx.com", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: 1,
                    method: "eth_call",
                    params: [
                        { to: sdk.ML_DSA_PRECOMPILE_ADDRESS_HEX, data: concatHex([pq.pk, pq.signature, msg]) },
                        "latest",
                    ],
                }),
            });
            assert.equal(sdk.decodeOutput((await response.json()).result), msg !== zeroHash);
        }
        console.log("PASS X Layer read-only ML-DSA valid and altered public messages");
    }
    const stub = await deploy(contracts["Fixtures.sol"].Fixture, keccak256(input));
    await provider.send("evm_setAccountCode", [
        sdk.ML_DSA_PRECOMPILE_ADDRESS_HEX,
        await provider.getCode(stub.address),
    ]);
    await fail(user.distribute(...signed.map((v, i) => (i === 2 ? [b, a] : v)), { value: 40 }));
    await fail(user.distribute(...signed.map((v, i) => (i === 5 ? "0x" : v)), { value: 40 }));
    await send(token.toggleTax());
    await send(user.distribute(...signed, { value: 40 }));
    assert.equal(String(await token.balanceOf(a)), "18");
    await send(token.toggleTax());
    await send(user.distribute(...batchArgs(pq, 1), { value: 20 }));
    assert.equal(String(await d.collected()), "90");
    assert.equal(String(await d.completed()), "2");
    assert.equal(String(await d.quantumCompleted()), "1");
    assert.equal(String(await d.deliveries()), "6");
    assert.equal(String(await token.balanceOf(c)), "24");
    await fail(user.withdrawFees(1));
    await fail(d.withdrawFees(91));
    const before = await provider.getBalance(treasury);
    await send(d.withdrawFees(45));
    await send(d.withdrawFees(45));
    assert.equal(String((await provider.getBalance(treasury)).sub(before)), "90");
    await fail(d.withdrawFees(1));
    await send(token.connect(provider.getSigner(sender)).approve(d.address, 1000));
    const many = Array.from({ length: 200 }, (_, i) => ({
        address: toHex(100000 + i, { size: 20 }),
        amount: "1",
    }));
    const full = {
        ...(await campaign(4, false, 11n)),
        ...makeChunks(sender, token.address, d.address, 0, many, 200),
    };
    await send(user.open(...openArgs(full)));
    const maxReceipt = await send(user.distribute(...batchArgs(full, 0), { value: 2200 }));
    assert.equal(String(await d.deliveries()), "206");
    console.log("PASS 200 recipients in one batch on local EVM, gas used", String(maxReceipt.gasUsed));
    const legacy = await deploy(contracts["Fixtures.sol"].ClassicAsset, sender);
    const failed = await deploy(contracts["Fixtures.sol"].ReturnsFalse);
    const rounding = await deploy(contracts["Fixtures.sol"].RoundingAsset, sender);
    const beforeExtra = await d.collected();
    const custom = async (id, asset) => {
        const m = { ...(await campaign(id, false, 11n)), token: asset.address };
        await send(user.open(...openArgs(m)));
        return batchArgs(m, 0);
    };
    const falseBatch = await custom(5, failed);
    await fail(user.distribute(...falseBatch, {value: 22}));
    const classicBatch = await custom(6, legacy);
    await send(legacy.connect(provider.getSigner(sender)).approve(d.address, 33));
    await send(legacy.setBlocked(b));
    // Submit a real locally reverted transaction, rather than an estimate only.
    await assert.rejects(send(user.distribute(...classicBatch, {value: 22, gasLimit: 500000})), /CALL_EXCEPTION/);
    assert.equal(String(await legacy.balanceOf(a)), "0");
    assert.equal(String(await legacy.allowance(sender, d.address)), "33");
    assert.equal(String(await d.collected()), String(beforeExtra));
    assert.equal(String((await d.campaigns(sender, classicBatch[0])).batchIndex), "0");
    await send(legacy.setBlocked(zeroAddress));
    await send(user.distribute(...classicBatch, {value: 22}));
    assert.equal(String(await legacy.balanceOf(a)), "10");
    const rounded = await custom(7, rounding);
    await send(rounding.connect(provider.getSigner(sender)).approve(d.address, 33));
    await send(user.distribute(...rounded, {value: 22}));
    assert.equal(String(await rounding.balanceOf(b)), "10");
    assert.equal(String(await rounding.balanceOf(sender)), "99980");
    assert.equal(String((await d.collected()).sub(beforeExtra)), "44");
    console.log("PASS no-return, false return, rounding, atomic rollback, retry and native fees");
    const flex = { ...(await campaign(8, false, 11n)), flexible: true, token: legacy.address };
    await fail(user.open(...openArgs({...flex, deadline: deadline + 86400n})));
    await fail(user.setMaintenance(true));
    await fail(user.attempt(token.address, sender, a, 1));
    await send(user.open(...openArgs({...flex, deadline: deadline + 43200n})));
    await send(d.setMaintenance(true));
    await fail(user.open(...openArgs(await campaign(9, false, 11n))));
    await send(legacy.connect(provider.getSigner(sender)).approve(d.address, 33));
    await send(legacy.setBlocked(b));
    const start = await d.collected();
    assert.equal(String(await user.callStatic.distribute(...batchArgs(flex, 0), {value: 22})), "2");
    const partial = await send(user.distribute(...batchArgs(flex, 0), {value: 22}));
    assert.equal(partial.events.find(e => e.event === "Skipped").args.recipient, b);
    const log = partial.events.find(e => e.event === "Distributed").args;
    assert.deepEqual([log.count, log.amount, log.fee].map(String), ["1","10","11"]);
    assert.equal(String(await d.skippedMask(sender, flex.id, 0)), "2");
    await send(user.distribute(...batchArgs(flex, 1), {value: 11}));
    assert.equal(String((await d.campaigns(sender, flex.id)).skipped), "1");
    assert.equal(String(await legacy.balanceOf(c)), "12");
    await send(d.setMaintenance(false));
    const none = {...(await campaign(9, false, 11n)), flexible: true, token: failed.address};
    await send(user.open(...openArgs(none)));
    await send(user.distribute(...batchArgs(none, 0), {value: 22}));
    assert.equal(String(await failed.writes()), "0");
    assert.equal(String((await d.collected()).sub(start)), "22");
    assert.equal(String(await d.pendingRefunds()), "33");
    assert.equal(String(await d.refunds(sender)), "33");
    await fail(d.claimRefund());
    await fail(d.rescueExcessOKB());
    const revenue = (await d.collected()).sub(await d.withdrawn());
    await fail(d.withdrawFees(revenue.add(1)));
    await send(d.withdrawFees(revenue));
    await provider.send("evm_setAccountBalance", [d.address, "0x28"]);
    assert.equal(String(await d.excessOKB()), "7");
    await fail(user.rescueExcessOKB());
    await send(d.rescueExcessOKB());
    assert.equal(String(await provider.getBalance(d.address)), "33");
    await send(token.connect(provider.getSigner(sender)).transfer(d.address, 5));
    await fail(user.rescueERC20(token.address, 5));
    await send(d.rescueERC20(token.address, 5));
    assert.equal(String(await token.balanceOf(treasury)), "5");
    await send(d.setPaused(true));
    await send(user.claimRefund());
    await fail(user.claimRefund());
    assert.equal(String(await d.pendingRefunds()), "0");
    assert.equal(String(await provider.getBalance(d.address)), "0");
    await send(d.setPaused(false));
    const signedFlex = {...pq, flexible: true};
    assert(!sdk.verifyInput(hexToBytes(concatHex([pq.pk, pq.signature, digest(signedFlex)]))));
    const manifest = {...(await campaign(10, false, 20n)), quantum: true, flexible: true, token: legacy.address};
    const flexPQ = {...manifest, ...(await authorize(manifest))};
    const vector = concatHex([flexPQ.pk, flexPQ.signature, digest(flexPQ)]);
    assert(sdk.verifyInput(hexToBytes(vector)));
    const verifier = await deploy(contracts["Fixtures.sol"].Fixture, keccak256(vector));
    await provider.send("evm_setAccountCode", [sdk.ML_DSA_PRECOMPILE_ADDRESS_HEX, await provider.getCode(verifier.address)]);
    await send(legacy.connect(provider.getSigner(sender)).approve(d.address, 33));
    await send(user.open(...openArgs(flexPQ)));
    await send(user.distribute(...batchArgs(flexPQ, 0), {value:40}));
    assert.equal(String(await d.refunds(sender)), "20");
    console.log("PASS flexible skips, continuation, refund isolation, maintenance, recovery, signed mode");
    await send(user.open(...openArgs(await campaign(3, false, 11n))));
    await provider.send("evm_increaseTime", [3601]);
    await provider.send("evm_mine", []);
    await fail(user.distribute(...batchArgs(await campaign(3, false, 11n), 0), { value: 22 }));
    await send(d.transferOwnership(sender));
    await fail(user.setPaused(true));
    await send(user.acceptOwnership());
    await send(user.setPaused(true));
    console.log("PASS PQ commitment fixture, receipt totals, treasury withdrawal, expiry, ownership");
} finally {
    await rpc.disconnect();
}
