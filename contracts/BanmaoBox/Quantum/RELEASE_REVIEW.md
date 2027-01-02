> **Historical review before the governance and EMPTY release.** Gas, bytecode, administration, funding and burn behavior below describe the prior build. Use DEPLOY.md and README.md for the current deployment. Repeat the release checks before activation.

# BanmaoBoxQuantum pre-deployment review

**Decision: hold mainnet funding.** This is an engineering review and local regression baseline, not independent assurance. No deployment, wallet connection, published transaction or live asset movement was performed. Treat the unaudited UI as a preview.

## Scope and trust model

The collection controls ERC-721 ownership, fee accounting, lock dates, key fingerprints and signature policy. The router is the approval spender. An immutable implementation is shared by per-chest clones with independent balances and storage. Deployed artwork is replaceable under a separate policy. Neither artwork nor the local clock establishes ownership, available balance or release authority. Signing devices, wallet confirmations, supported token behavior, RPC integrity and the native verifier are external dependencies.

Reviewed the collection, vault/router, deployment probe, renderer control, renderer and SVG generation, generated client ABI, wallet actions, key backup code, and local policy and mixed-asset fixtures. This pass does not certify third-party tokens, production hosting, wallet firmware, network upgrades, cryptographic implementations or other Banmao collections.

## Findings and release gates

| Priority | Observation | Required control |
|---|---|---|
| Blocker | Local policy tests substitute the verifier. Passing SDK tests and two live calls do not establish end-to-end signature enforcement. | Verify positive and rejected requests against a real X Layer deployment with disposable assets. Include distinct wallets, expiration, stale nonce, different chain/contract, rotated key, wrong recipient, withdrawal selection, and handover. |
| Blocker | No verified Quantum deployment is configured. A cloned vault and a renderer cannot be upgraded in the same way. | Independently review the custody and signing paths. Pin compiler and dependency versions. Match deployed code, constructor arguments, router, clone implementation, renderer graph and permanent admin before enabling the per-chain address. |
| High | A wallet alone may return the entire NFT even under Protected, including subsequent deposits. Depositing does not end return rights. An inaccessible sender contract may strand the NFT. | Review returnAddress and waive return before funding shared or inherited positions. Test recipient contract compatibility. Return uses no receiver callback. Consider an explicit policy decision on requiring commitment before third-party additions. |
| High | Key Release allows signed payout submission without a current wallet action. Independent permits owner-only movement. Long-term recovery is unavailable. | Default to dual authorization, retain offline backups and verify a restore. Review each policy, share and recipient before signing. Confirm that no legal or operational recovery requirement conflicts with irreversible custody. |
| High | Public funding changes the signed state and can introduce unavailable assets. A reverting asset can block Open. An unpayable last position has no discard path. | Start sealed. Close funding before coordinating signatures. Use selected releases. Do not promise arbitrary token compatibility or an unconditional burn. |
| High | Direct transfers are unindexed. Surplus recovery requires a live NFT, current owner, ML-DSA, unlock and exact excess. The last release burns the NFT even with undiscovered excess. | Use only the supported deposit flow. Check direct transfers and recover before final exit. Do not fund retired vaults. Existing partner credits remain payable. |
| High | Exact accounting depends on standard balance behavior. Negative rebases, freezes, taxes and refusing recipients may block a position. A shared implementation error could affect all clones. | Review supported assets and smart-wallet receive hooks. Test each intended asset on the target chain. Separate balances limit the scope of a deficit but do not ensure solvency. |
| Medium | ERC-1155 grants collection-wide operator rights. Partner payouts round down on every release and ERC-721 is indivisible. | Verify vaultFactory() before approval, revoke after use, confirm partner can call the clone. Review per-release rounding for small units. |
| Medium | The fee administrator can change all fee tiers after 48 hours without a policy cap. Renderer freeze does not freeze fees. | Use a multisig that can receive OKB. Verify quoteFee at signing. Monitor fee changes, metadata and admin events. Confirm the governance administrator. |
| Medium | Replacement metadata can be syntactically valid but wrong. The immutable fallback can also fail if RPC gas is insufficient. | Review representative tokenURI calls on independent RPCs and validate output. Do not accept metadata as a vault ledger. Avoid upgradeable renderer dependencies. |
| Medium | RPC availability affects inventory and transaction history. Each ownership page reads a single block, but subsequent pages may represent a later block. | Keep a separate record of collection, chain, ID, vault, key fingerprint and receipts. Refresh after ownership changes. Test paging on a real wallet before broad rollout. |

## Verification evidence

Local regression tests passed for clone custody and position isolation, public and restricted deposits, partial batches, unsolicited excess, delayed fee changes, renderer fallback/freeze, returns, atomic rekey, expiry, SDK signing, and generated SVG comparisons. The local frontend check server-renders the English and Vietnamese preview with mocked wallet hooks, round-trips the four asset standards through the ABI, restores a temporary backup, and rejects a wrong password, modified ciphertext and truncated JSON. These checks do not exercise interactive wallet, browser extension or RPC failure behavior.

## Gas baseline

Run from the module root with the same dependency path as README.md.

```
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules --benchmark
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/frontend-check.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/network-check.cjs
```

Ganache 7.9.2, Shanghai, chain ID 196, solc 0.8.30, viaIR, optimizer 200, OpenZeppelin 5.4.0, xlayer-pqc 0.1.0. Values are single successful receipt gasUsed samples. Each case starts from a disposable snapshot. The first mint includes the clone. Add creates new positions in a vault with one unrelated ERC-1155 ID. Open burns the NFT. Selected releases the indicated batch and leaves one unrelated ID. A mixed batch contains OKB, ERC-20, ERC-721 and one ERC-1155 ID. Split rows reserve 25% for a partner except for ERC-721. Future partner claims are separate transactions.

| Assets | Seal | Add | Open | Selected |
|---|---:|---:|---:|---:|
| OKB | 705475 | 164646 | 222044 | 191078 |
| ERC-20 | 767193 | 230864 | 235048 | 197817 |
| ERC-721 | 794280 | 257903 | 244495 | 204926 |
| ERC-1155 | 789072 | 252611 | 239774 | 200119 |
| Mixed 4 | 1189642 | 652256 | 359004 | 320288 |
| Mixed 4 with split | 1209998 | 652256 | 454308 | 427417 |
| 5 ERC-1155 IDs | 1427831 | 889908 | 414241 | 375685 |
| 10 ERC-1155 IDs | 2226374 | 1686592 | 632263 | 595250 |
| 20 ERC-1155 IDs | 3823610 | 3280168 | 1068475 | 1034177 |
| 20 ERC-1155 IDs with split | 3843714 | 3280168 | 2099209 | 2095557 |

Adding to an existing position consumed 90154 gas for OKB, 99848 for ERC-20 and 117242 for ERC-1155. Approvals consumed 46318, 48662 and 46149 gas for ERC-20, ERC-721 and ERC-1155 respectively. Deployment receipts for Scene, Background and Renderer used 2104823, 2980350 and 4079950 gas.

The native verifier is simulated locally. SDK estimateGas(32) reports 9006 gas per check, subject to network changes. Do not treat this as an exact correction. Signatures, gas refunds, token logic, receiver callbacks and chain fee accounting can change the result. Receipt gasUsed is not a safe gas limit. Re-estimate each transaction with the wallet. Protocol fees, deposited principal and approval transactions are excluded from the gas units for individual operations.

The public read-only mainnet probe at block 80100554 on chain 196 returned the expected 32-byte words for the supplied valid and changed-message fixtures. The RPC suggested 20000001 wei per gas and reported a block gas limit of 210000000. These are historical observations, not transaction caps or guaranteed prices. No production withdrawal was tested.

## Size and operations

Runtime bytes: collection 22889, renderer 18587, background 13537, scene 9487, vault implementation 7912, router 1723, clone 45. Collection headroom is 1687 bytes. Preserve the build size gates.

Before activation, test the production build on mobile and desktop, two separate devices, a smart wallet, paid approval cancellation, account/network changes, close deposits, key rotation, return, partner claim after burn, blocked payouts, fallback rendering, and a real round trip with low-value assets. Verify ABI and contract hashes independently. Restrict initial funding to controlled trials. If checks fail, disable new funding in the UI and publish read/exit instructions. Hiding a UI does not pause immutable contracts or move assets.

References: [X Layer network](https://web3.okx.com/onchainos/dev-docs/xlayer/developer/build-on-xlayer/network-information), [ERC-1155 approvals](https://docs.openzeppelin.com/contracts/5.x/api/token/erc1155), [EIP-170](https://eips.ethereum.org/EIPS/eip-170), [EIP-3860](https://eips.ethereum.org/EIPS/eip-3860).
