import { adminData, parseOKB, parseRaw, validTarget } from "../../app/defi/airdrop/distributor/admin.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import ganache from "ganache";
import { ethers } from "ethers";
import { abi, runtimeHash } from "../../app/defi/airdrop/distributor/multiAbi.ts";
import { encodeFunctionData, concatHex, hexToBytes, keccak256, zeroAddress } from "viem";
import * as sdk from "xlayer-pqc/ml-dsa";
import { compile } from "./build.mjs";
import { diagnose, pickRows, rowRevert } from "../../app/defi/airdrop/distributor/preflight.ts";
import { newFile, unlockFile } from "../../app/defi/airdrop/distributor/keyFile.ts";
import { zeroHash, createPublicClient, custom } from "viem";
import {
    keyDigest,
    signDigest,
    prepare,
    parseRows,
    totalOf,
    nativeValue,
    signBatch,
} from "../../app/defi/airdrop/distributor/multi.ts";

const { artifact, contracts } = compile({
    "Old.sol": { content: fs.readFileSync(new URL("BanmaoAirdrop.sol", import.meta.url), "utf8") },
    "Test.sol": {
        content: `
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
contract Coin is ERC20 { constructor() ERC20("Coin","C") {_mint(msg.sender,100000);} }
contract Art is ERC721 { constructor() ERC721("Art","A") {_mint(msg.sender,0);_mint(msg.sender,3);_mint(msg.sender,8);} }
contract Items is ERC1155 { function balanceFixture(address to) external { _update(address(0),to,_one(7),_one(9)); } function _one(uint256 v) private pure returns(uint256[] memory a){a=new uint256[](1);a[0]=v;} constructor() ERC1155("") {_mint(msg.sender,5,12,"");} }
contract Classic {
 mapping(address=>mapping(address=>uint256)) public allowance;
 mapping(address=>uint256) public balanceOf;
 constructor(){balanceOf[msg.sender]=200;}
 function approve(address spender,uint256 amount) external {allowance[msg.sender][spender]=amount;}
 function transferFrom(address sender,address to,uint256 amount) external {
  allowance[sender][msg.sender]-=amount;
  balanceOf[sender]-=amount;
  balanceOf[to]+=amount-1;
 }
}
contract Reject {function transferFrom(address,address,uint256) external pure returns(bool){return false;}}
contract Receiver {
 uint256 public total;
 receive() external payable {total+=msg.value;}
}
contract Heavy {
 receive() external payable {assembly {for {} 1 {} {} }}
}
contract LargeReturn {
 fallback() external payable {assembly {return(0,65536)}}
}
contract Check {
 bytes32 immutable valid;
 constructor(bytes32 hash){valid=hash;}
 fallback(bytes calldata data) external returns(bytes memory){return abi.encode(keccak256(data)==valid);}
}
`,
    },
});
const rpc = ganache.provider({ chain: { chainId: 196, hardfork: "shanghai" }, logging: { quiet: true } });
const p = new ethers.providers.Web3Provider(rpc);
p.pollingInterval = 40;
const [from, a, b, treasury] = await p.listAccounts();
async function deploy(c, ...args) {
    return (
        await new ethers.ContractFactory(c.abi, c.evm.bytecode.object, p.getSigner(from)).deploy(...args)
    ).deployed();
}
async function mine(tx) {
    return (await tx).wait();
}
try {
    const m = await deploy(artifact, from, treasury);
    assert.equal(keccak256(await p.getCode(m.address)), runtimeHash);
    const old = await deploy(contracts["Old.sol"].BanmaoAirdrop);
    const coin = await deploy(contracts["Test.sol"].Coin);
    const art = await deploy(contracts["Test.sol"].Art);
    const items = await deploy(contracts["Test.sol"].Items);
    const batch = (kind, asset, text, top = "") =>
        prepare(kind, asset, 0, parseRows(kind, text), top, 200, from, m.address)[0];
    const send = (x, f = 0n, d = 0n, s = "0x") =>
        mine(m.sendBatch(x, f, d, s, { value: nativeValue(x, f), gasLimit: 14000000 }));
    const receiver = await deploy(contracts["Test.sol"].Receiver);
    const heavy = await deploy(contracts["Test.sol"].Heavy);
    const large = await deploy(contracts["Test.sol"].LargeReturn);
    const native = batch(1, zeroAddress, receiver.address + ",0.01\n" + large.address + ",0.02");
    await send(native);
    assert((await receiver.total()).eq(ethers.utils.parseEther("0.01")));
    const invalid = { ...native, recipients: [receiver.address, heavy.address] };
    await assert.rejects(
        m.callStatic.sendBatch(invalid, 0, 0, "0x", { value: nativeValue(invalid, 0n), gasLimit: 250000 }),
        /NativeTransferFailed|revert/,
    );
    assert((await receiver.total()).eq(ethers.utils.parseEther("0.01")));
    const client = createPublicClient({ transport: custom(rpc) });
    const simulate = async (part) => {
        try {
            await client.simulateContract({
                address: m.address,
                account: from,
                abi,
                functionName: "sendBatch",
                args: [part, 0n, 0n, "0x"],
                value: nativeValue(part, 0n),
            });
            return true;
        } catch (e) {
            if (!rowRevert(e)) throw e;
            return false;
        }
    };
    await assert.rejects(simulate({ ...invalid, recipients: [from], amounts: [1n] }));
    assert.equal(rowRevert(new Error("network")), false);
    const diagnosis = await diagnose(invalid, simulate);
    assert.deepEqual(diagnosis.failures, [1]);
    assert((await diagnose(pickRows(invalid, [0]), simulate)).ok);
    assert((await diagnose(native, async (part) => part.recipients.length === 1)).incomplete);
    assert((await diagnose(native, async () => false, 1)).incomplete);
    await assert.rejects(
        diagnose(native, async () => {
            throw Error("network");
        }),
        /network/,
    );
    await mine(art.transferFrom(from, m.address, 8));
    await assert.rejects(m.connect(p.getSigner(a)).rescueERC721(art.address, 8));
    await mine(m.rescueERC721(art.address, 8));
    assert.equal(await art.ownerOf(8), treasury);
    await mine(items.balanceFixture(m.address));
    await assert.rejects(m.connect(p.getSigner(a)).rescueERC1155(items.address, 7, 9));
    await mine(m.rescueERC1155(items.address, 7, 9));
    assert((await items.balanceOf(treasury, 7)).eq(9));
    const classic = await deploy(contracts["Test.sol"].Classic);
    const reject = await deploy(contracts["Test.sol"].Reject);
    const even = prepare(
        0,
        classic.address,
        0,
        [a, b].map((address) => ({ address, amount: "4" })),
        "",
        200,
        from,
        m.address,
    )[0];
    const data = encodeFunctionData({ abi, functionName: "sendBatch", args: [even, 0n, 0n, "0x"] });
    const req = { from, to: m.address, data };
    await assert.rejects(p.estimateGas(req));
    await mine(classic.approve(m.address, 8));
    assert((await classic.allowance(from, m.address)).eq(8));
    const gasLimit = (await p.estimateGas(req)).mul(125).div(100);
    await mine(p.getSigner(from).sendTransaction({ ...req, gasLimit }));
    assert((await classic.balanceOf(b)).eq(3));
    assert((await classic.allowance(from, m.address)).isZero());
    await assert.rejects(send({ ...even, asset: reject.address }));
    await assert.rejects(send({ ...even, recipients: Array(201).fill(a) }));
    await assert.rejects(send({ ...even, recipients: [from] }));
    await mine(coin.approve(old.address, 10000));
    await mine(coin.approve(m.address, 10000));
    for (const n of [10, 100, 200]) {
        const recipients = Array.from({ length: n }, (_, i) =>
            ethers.utils.getAddress(ethers.utils.hexZeroPad(ethers.utils.hexlify(i + 10000), 20)),
        );
        const plan = prepare(
            0,
            coin.address,
            0,
            recipients.map((address) => ({ address, amount: "2" })),
            "",
            200,
            from,
            m.address,
        )[0];
        assert.equal(plan.amounts.length, 1);
        const snap = await p.send("evm_snapshot", []);
        const before = await mine(old.batchTransferEqual(coin.address, recipients, 2, { gasLimit: 14000000 }));
        await p.send("evm_revert", [snap]);
        const snap2 = await p.send("evm_snapshot", []);
        const after = await send(plan);
        await p.send("evm_revert", [snap2]);
        console.log(n, "old / multi", String(before.gasUsed), String(after.gasUsed));
    }
    await assert.rejects(m.connect(p.getSigner(a)).setFees(true, 1, 1));
    await mine(m.setFees(true, 2, 5));
    const x = prepare(
        0,
        coin.address,
        0,
        [
            { address: a, amount: "3" },
            { address: b, amount: "7" },
        ],
        "0.000000000000000009",
        200,
        from,
        m.address,
    )[0];
    assert.equal(totalOf(x), 10n);
    assert.equal(nativeValue(x, 4n), 22n);
    for (const value of [21, 23]) await assert.rejects(m.callStatic.sendBatch(x, 4, 0, "0x", { value }));
    await assert.rejects(send(x, 2n));
    const balance = await p.getBalance(a);
    await send(x, 4n);
    assert((await p.getBalance(a)).sub(balance).eq(9));
    assert((await coin.balanceOf(b)).eq(7));
    await assert.rejects(send({ ...x, recipients: [a, coin.address] }, 4n));
    assert((await coin.balanceOf(a)).eq(3));
    assert((await m.collected()).eq(4));
    const okb = batch(1, zeroAddress, a + ",1\n" + b + ",2");
    await send(okb, 4n);
    assert((await p.getBalance(a)).sub(balance).eq(ethers.utils.parseEther("1").add(9)));
    await mine(art.setApprovalForAll(m.address, true));
    await mine(items.setApprovalForAll(m.address, true));
    await send(batch(2, art.address, "address,id\n" + a + ",0\n" + b + ",3", "0.001"), 4n);
    assert.equal(await art.ownerOf(0), a);
    const nft = batch(3, items.address, a + ",5,2\n" + b + ",5,4");
    assert.deepEqual(nft.ids, [5n]);
    await send(nft, 4n);
    assert((await items.balanceOf(b, 5)).eq(4));
    assert.throws(() => batch(2, art.address, a + ",1\n" + b + ",1"));
    assert.throws(() => batch(1, zeroAddress, a + ",0.0000000000000000001"));
    const deadline = BigInt((await p.getBlock("latest")).timestamp) + 600n;
    const { proof, digest } = await signBatch(x, m.address, from, 0n, deadline, 10n);
    const vector = concatHex([proof, digest]);
    assert(sdk.verifyInput(hexToBytes(vector)));
    const stub = await deploy(contracts["Test.sol"].Check, keccak256(vector));
    await p.send("evm_setAccountCode", [sdk.ML_DSA_PRECOMPILE_ADDRESS_HEX, await p.getCode(stub.address)]);
    await assert.rejects(send({ ...x, amounts: [2n] }, 10n, deadline, proof));
    const signedReceipt = await send(x, 10n, deadline, proof);
    const event = signedReceipt.events.find((e) => e.event === "QuantumVerified");
    assert.equal(event.args.publicKeyHash, keccak256(hexToBytes(proof).slice(0, 1952)));
    assert.equal(event.args.digest, digest);
    await assert.rejects(send(x, 10n, deadline, proof));
    assert((await m.nonces(from)).eq(1));
    await assert.rejects(m.setFees(true, ethers.utils.parseEther("0.001"), 0));
    await mine(m.setExempt(from, true));
    assert((await m.quote(from, true, 2)).eq(0));
    const password = "sample-test-passphrase";
    const encrypted = await newFile(password);
    await assert.rejects(unlockFile(encrypted, "wrong"));
    const first = await unlockFile(encrypted, password);
    const second = await unlockFile(await newFile(password), password);
    const expiry = BigInt((await p.getBlock("latest")).timestamp) + 6n * 86400n;
    async function install(signed) {
        const v = concatHex([signed.proof, signed.digest]);
        assert(sdk.verifyInput(hexToBytes(v)));
        const checker = await deploy(contracts["Test.sol"].Check, keccak256(v));
        await p.send("evm_setAccountCode", [sdk.ML_DSA_PRECOMPILE_ADDRESS_HEX, await p.getCode(checker.address)]);
        return signed.proof;
    }
    const register = await install(
        await signDigest(keyDigest(m.address, from, 1n, expiry, zeroHash, first.hash), first.seed),
    );
    await mine(m.registerQuantumKey(expiry, register, { gasLimit: 1000000 }));
    assert.equal(await m.quantumKeyHash(from), first.hash);
    await assert.rejects(m.registerQuantumKey(expiry, register));
    const wrongKey = await install(await signBatch(x, m.address, from, 2n, expiry, 0n, second.seed));
    await assert.rejects(send(x, 0n, expiry, wrongKey));
    const late = expiry + 2n * 86400n;
    await assert.rejects(
        send(x, 0n, late, await install(await signBatch(x, m.address, from, 2n, late, 0n, first.seed))),
    );
    await send(x, 0n, expiry, await install(await signBatch(x, m.address, from, 2n, expiry, 0n, first.seed)));
    const rotation = keyDigest(m.address, from, 3n, expiry, first.hash, second.hash);
    await assert.rejects(
        m.rotateQuantumKey(second.hash, expiry, await install(await signDigest(rotation, second.seed))),
    );
    await mine(
        m.rotateQuantumKey(second.hash, expiry, await install(await signDigest(rotation, first.seed)), {
            gasLimit: 1000000,
        }),
    );
    assert.equal(await m.quantumKeyHash(from), second.hash);
    const clear = keyDigest(m.address, from, 4n, expiry, second.hash, zeroHash);
    await mine(
        m.rotateQuantumKey(zeroHash, expiry, await install(await signDigest(clear, second.seed)), {
            gasLimit: 1000000,
        }),
    );
    assert.equal(await m.quantumKeyHash(from), zeroHash);
    first.seed.fill(0);
    second.seed.fill(0);
    await mine(m.setPaused(true));
    await assert.rejects(send(x));
    await mine(m.setPaused(false));
    await send(x);
    const start = await p.getBalance(treasury);
    await assert.rejects(m.connect(p.getSigner(a)).withdrawFees(1));
    await mine(m.withdrawFees(26));
    assert((await p.getBalance(treasury)).sub(start).eq(26));
    assert((await p.getBalance(m.address)).isZero());
    // Exercise the frontend command encoder against a local deployment only.
    const command = (action, as = from) =>
        mine(p.getSigner(as).sendTransaction({ to: m.address, data: adminData(abi, action), gasLimit: 600000 }));
    const rate = parseOKB("0,000001");
    assert.equal(rate, 1000000000000n);
    assert.equal(rate, parseOKB("0.000001"));
    for (const invalid of ["-1", "1e-6", "0.0000000000000000001", "1,2,3", ""])
        assert.equal(parseOKB(invalid), undefined);
    assert.equal(parseRaw("0"), 0n);
    assert.equal(parseRaw("1.1"), undefined);
    assert.equal(validTarget(m.address, m.address), undefined);
    assert.equal(validTarget(zeroAddress, m.address), undefined);
    await command({ method: "setExempt", target: from, exempt: false });
    await command({ method: "setFees", enabled: true, standard: rate, quantum: rate * 2n });
    assert((await m.quote(from, false, 22)).eq(parseOKB("0.000022")));
    assert((await m.quote(from, true, 100)).eq(parseOKB("0.0002")));
    await command({ method: "setExempt", target: b, exempt: true });
    assert((await m.quote(b, true, 100)).isZero());
    await command({ method: "setTreasury", target: b });
    await send(x, rate * 2n);
    const startB = await p.getBalance(b);
    await command({ method: "withdrawFees", amount: rate * 2n });
    assert((await p.getBalance(b)).sub(startB).eq(rate * 2n));
    await command({ method: "setFees", enabled: false, standard: rate, quantum: rate * 2n });
    assert((await m.quote(from, false, 1)).isZero());
    assert((await m.standardFee()).eq(rate));
    await command({ method: "setPaused", paused: true });
    await assert.rejects(send(x));
    await command({ method: "setPaused", paused: false });
    await mine(coin.transfer(m.address, 9));
    await command({ method: "rescueERC20", token: coin.address, amount: 9n });
    assert((await coin.balanceOf(m.address)).isZero());
    const extraArt = await deploy(contracts["Test.sol"].Art);
    await mine(extraArt.transferFrom(from, m.address, 0));
    await command({ method: "rescueERC721", token: extraArt.address, id: 0n });
    assert.equal(await extraArt.ownerOf(0), b);
    await mine(items.balanceFixture(m.address));
    await command({ method: "rescueERC1155", token: items.address, id: 7n, amount: 9n });
    assert((await items.balanceOf(b, 7)).eq(9));
    await p.send("evm_setAccountBalance", [m.address, "0x1f"]);
    assert((await m.excessOKB()).eq(31));
    await command({ method: "rescueExcessOKB" });
    assert((await m.excessOKB()).isZero());
    await command({ method: "transferOwnership", target: a });
    assert.equal(await m.pendingOwner(), a);
    await command({ method: "transferOwnership", target: zeroAddress });
    await assert.rejects(command({ method: "acceptOwnership" }, a));
    await command({ method: "transferOwnership", target: a });
    await assert.rejects(command({ method: "acceptOwnership" }, b));
    await command({ method: "acceptOwnership" }, a);
    assert.equal(await m.owner(), a);
    await assert.rejects(command({ method: "setPaused", paused: true }));
    await command({ method: "setPaused", paused: true }, a);
    console.log("MultiSender admin commands and ownership passed");
    console.log("MultiSender tests passed");
} finally {
    await rpc.disconnect();
}
