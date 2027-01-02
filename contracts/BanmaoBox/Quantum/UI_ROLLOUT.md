# BanmaoBox parallel UI rollout

## Implemented dashboard and custody flows

- In Create, proceed through terms, assets, key custody and review in order. The key holder tests a downloaded or imported .bmq on the device that holds it. For separate custody, communicate the expected fingerprint independently. Signers must use identical funding wallet, terms, ordered inventory and exact Unix expiry. Exchange only the seal proof. The funding client checks the public key hash, usedKeys status and the SDK signature against a fresh sealDigest before simulation.
- A receipt from the configured collection supplies the minted ID via Sealed. Refreshing an NFT reads the block, vault, return address, counts, opened status, inventory page and tokenURI at a common block. Only the NFT dashboard uses this snapshot. Requests are repeated every 30 seconds while visible and on tab return. The read-only refresh does not force marketplace invalidation. The preview has no on-chain data.
- Use Safety to inspect collection and governance settings. The connected administrator can manage fee and renderer proposals, withdrawals and succession. The candidate accepts after the delay. Use the proper wallet on the collection chain. Review actual calldata before submitting. Confirm permanent freezes only after independent checks.
- Re-run frontend-check.cjs with the host node_modules path followed by a separate node_modules path containing jsdom 26 to exercise the full disposable key flow. Pass the host node_modules path, --dashboard and the same separate node_modules path to test.cjs to compare administration selectors and read a local chest before and after withdrawal. No private files or live deployments are used. Real wallet, mobile, testnet verifier and multisig behavior remain release checks.

## Earlier design notes

## Current delivery

The Quantum dashboard now includes My chests, Create, Manage, Keys, Partner and Safety. The creation flow has four reviewable steps. The overview presents local illustrative art and the Assets, Activity, Security and Inheritance tabs. Activity summarizes on-chain state with a vault explorer link. Sample data is only used for unconfigured networks. Legacy defaults to Protected. Desktop uses a 5:7 split with stacked cards on smaller screens. Interactive testing on real phones and wallets remains a release gate.

- /defi/box opens Quantum. /defi/box?box=classic opens the existing collection. Switching changes the URL without submitting a transaction. The existing Classic explorer, admin, storage and contract addresses stay separate.
- Quantum shows a preview until its exact per-chain collection address is configured. Keep the mainnet entry empty through review. An NFT never migrates by changing tabs.
- The current bilingual workbench includes the SVG, policy selectors, approvals, signing controls, inventory, withdrawal selection, partner lookup and contextual warnings. Visible gas samples are local examples.
- The following layout is a staged design plan. Preserve compatibility with both existing collections throughout.

## Stage 1 — Separate navigation and data loading

Use one header with a return link, product name, network, connected account and the two version tabs. Give Quantum the first position. Label Classic links explicitly in Quantum. Keep the selected network visible above transaction actions. Open any legacy collection or reconciliation link in Classic. Do not reuse Classic ABI, transaction state, approvals or token IDs in Quantum. Split Classic data hooks into an independently mounted workspace to avoid unnecessary background calls when viewing Quantum. Keep the Classic render tree, wallet behavior and verification retries intact when active.

## Stage 2 — Desktop information architecture

```
[Back] BanmaoBox                         [Chain] [Wallet]
[ Quantum ] [ Classic ]                  [Classic Explorer]
[Status · verified collection · chain · copy address]
-----------------------------------------------------------
[ My chests ] [ Create ] [ Partner ] [ Backup guide ]
-----------------------------------------------------------
[Live chest SVG  40%] [Owner / vault / key fingerprint 60%]
[Unlock, tier, count] [Policy and return status             ]
                      [Inventory · filter · select · page  ]
                      [Primary action] [More actions       ]
-----------------------------------------------------------
[Signer review · asset totals · fees · gas · warnings]
[Pending transaction · receipt · verification link]
```

Use a 12-column grid with a 5-column artwork area and 7-column details area at desktop widths, 1180px maximum. Use the current graphite background, teal for Quantum selection, warm gold for Classic and amber for consequential warnings. Reserve red for blocking errors. Pair status color with text. Use body text at least 15px and monospace for addresses, hashes and raw units. Show complete addresses in final review, with copy buttons and an accessible success message.

## Stage 3 — Task flows

1. **My chests.** Show the connected wallet's positions, 20 NFTs per page, an ID search, and a direct vault link. Include an explicit loading, empty, wrong-network or read-error state. The current wallet list uses 20 IDs per page. Validate large wallets against production RPCs. Separate the sample artwork from a live, block-pinned inventory.
2. **Create.** Four steps: policy and participants, asset rows and permissions, backup and signature, then final wallet review. Default to Sealed, Protected and Dual Consent. Do not infer security policy from a decorative guardian. Summarize unlock in local time and UTC, current return status, partner rules, ERC-1155 permission scope, OKB principal, fee and gas separately.
3. **Manage.** Group actions under Deposit, Withdraw, Transfer, and Keys. Distinguish ordinary transfer from atomic transfer and rekey. Put return, waive return, close deposits and the final burn in separate confirmation dialogs. Require a fresh block and review after any state change. Highlight the previous sender and existing owner before a gift top-up.
4. **Partner.** Resolve vault by network, collection and chest ID even after burn. Show the fixed partner, claimable units and receiving address. Disable calls by other accounts. Link to the claim receipt.
5. **Key handover.** Separate the sender and recipient device steps. Compare the commitment, expiry and fingerprint before submitting. Never request seed phrases or upload .bmq files. Limit secret-bearing form lifetime and warn before discarding unsaved work.

## Stage 4 — Mobile and accessibility

Below 820px, stack the status, compact artwork, summary and task area. Below 540px, keep both collection tabs visible, collapse advanced actions and use a bottom review button above the safe area. Never place a destructive confirmation in the sticky bar. Use 44px minimum touch targets, full keyboard navigation, visible focus, screen-reader status updates, and a static artwork alternative for reduced motion. Test 360px, 390px, 768px, 1280px and 1440px in both languages. Verify full addresses and 256-bit token IDs wrap without horizontal scrolling.

## Stage 5 — Activation and rollback

1. Verify both deep links, reload behavior, wallet connect/disconnect and account switch. Confirm Classic creation, lookup, transfer and verification history with existing fixtures. Confirm no Quantum write in preview.
2. On an approved test deployment, test signed flows on two devices, 20+ positions, cancellation, stale data, partial exits, post-burn claims and recovery warnings. Confirm UI and on-chain values match.
3. Complete the gates in RELEASE_REVIEW.md. Enable only the reviewed chain/address pair. Start with low-value transactions and validate receipts. Publish an exit guide before any public funding.
4. If a release fails, put Classic first again and disable Quantum deposits while retaining read, withdrawal and claim routes for existing holders. A frontend rollback does not modify the contracts. Do not remove a live collection address without a tested exit route.
