# BanmaoBoxQuantum deployment worksheet

This release uses a fresh collection. Never replace a Classic registry, renderer, address or ABI. No existing NFT is migrated. Keep Quantum deposits disabled until verification and custody tests pass.

## Compile

Use the complete Quantum directory with BanmaoBoxQuantum.sol, QuantumAssetVault.sol, QuantumRenderer.sol, Chest.sol, DeployProbe.sol, RendererControl.sol and QuantumGovernance.sol in the same folder. Use the existing generated Chest.sol or regenerate it with build.cjs. Resolve @openzeppelin/contracts to the exact 5.4.0 package. Keep the import paths identical for verification. The build compiles BanmaoBoxQuantum.sol and its recursive dependencies. In an IDE select the named contract from the matching source after compilation.

| Setting | Value |
| --- | --- |
| Solidity | 0.8.30+commit.73712a01 |
| Optimization | Enabled, 200 runs |
| viaIR | true |
| EVM | shanghai |
| Native transfer value on each deployment | 0 wei |
| Chains accepted by the constructor | X Layer 1952 (test), 196 (main) |

Run from the module root with host dependencies installed:

```
node contracts/BanmaoBox/Quantum/build.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/frontend-check.cjs ../../../../banmao.fun/node_modules
```

The public network-check.cjs script reads mainnet only. It is not a deployment. See RELEASE_REVIEW.md for launch gates. Test the full transaction flow on a suitable test deployment before funding a mainnet vault.

## Local size check

| Contract | Runtime bytes |
| --- | ---: |
| QuantumScene | 16,314 |
| QuantumBackground | 19,683 |
| QuantumRenderer | 20,504 |
| BanmaoBoxQuantum | 23,873 |
| QuantumVaultFactory | 1,777 |
| QuantumAssetVault | 8,401 |
| QuantumGovernance | 3,253 |

Collection creation bytecode measures 46,842 bytes. Its two ABI address arguments add 64 bytes for 46,906 total. The collection has 703 bytes of headroom against 24,576. Recheck both limits after any build change. Use fresh v4 request signatures and v3 seal signatures for the new collection. Finalize has a separate signing domain. Never reuse a release authorization to close deposits.

Before launch, verify that Key Release requires Protected transfers. Test that external deposits and Finalize fail until the recipient waives the return right. Repeat after a transfer. Check both default and owner-selected payouts for Surplus and Retire, including partner claims. Retire requires deposits to be closed beforehand.

## X Layer mainnet metadata release (one manual deployment)

Keep the existing V1 collection 0x4cB0dd1E4cd17F44fab25eF2824E2158c7666666 accessible. This source adds two functions and one automatic signal to the NFT collection. The SVG contracts are unchanged.

1. Verify chain 196 and confirm the original renderer C (0xb6de0ed3E747f0EA08C19b6013437eCbA8f60000) points to scene A (0xb522B64E30697Ea6B6BFa11a7F9207d6Adf04B52) and background B (0x52E1494F808A8Daa0D6A1a551f9C318F1E623B52). Check C.scene() and C.background().
2. With xFactory deploy only BanmaoBoxQuantum.sol / BanmaoBoxQuantum. Pass C and the verified admin address in that order. Use 0 OKB value. Recompute the CREATE2 prediction with the new init code. Archive the exact compiler input.
3. Read D through G as below. Use a new v2 object in deployment.ts with all seven verified addresses, preserving mainnet for V1. The UI defaults to V2 once configured. /defi/box?quantum=v1 retains V1. Check both collections, approval routers and fee schedules independently. Never reuse V1 requests or approvals for V2.
4. A successful seal emits one MetadataUpdate via refreshMetadata after Sealed. Anyone may call refreshMetadata for an existing token. Only rendererAdmin() may request refreshMetadataBatch for an inclusive range within 1..minted, which may include burned IDs. Both calls cost gas. Indexers may ignore or delay processing.
5. Artwork changes are independent. If a new renderer is actually needed, check rendererFrozen() first. Test the candidate via the collection, then scheduleRenderer(candidate), wait until rendererReadyAt() (48 hours) and call setRenderer(candidate) on each intended collection. The original fallback can be restored directly via setRenderer(fallbackRenderer()). Never freeze as part of a refresh. A renderer cannot extend V1's ABI.

## Fresh installation on a network without compatible artwork (four manual deployments)

Use one network throughout. For each step wait for a successful receipt and confirm the contract address has code. Record the contract address, not the transaction hash or wallet address. The letters below are worksheet references and must be replaced with the actual 0x addresses.

| Step | Source | Select contract | Constructor fields | Record |
| --- | --- | --- | --- | --- |
| 1 | Chest.sol | QuantumScene | none | A = __________ |
| 2 | Chest.sol | QuantumBackground | none | B = __________ |
| 3 | QuantumRenderer.sol | QuantumRenderer | scene_ = A, background_ = B, in this order | C = __________ |
| 4 | BanmaoBoxQuantum.sol | BanmaoBoxQuantum | art = C, admin = frontverified admin or multisig address on this chain | D = __________ |

Use matching new A and B deployments for C. Older layers lack treasure() and hardware() and can fail on opened chests. Check scene() and background() on C before step 4. Both addresses have code, so swapping them is not prevented by code-length checks alone.

**Explicit authority.** Record admin separately from your deployment account. Check that it is an accessible wallet on the intended chain. A wrong address cannot be recovered by the deployer. Use a tested multisig that can call both the collection and governance. The new constructor is (QuantumRenderer art,address admin). The collection verifies network and ML-DSA test vectors during collection construction. Do not bypass a failed probe.

## Record the generated addresses

- Use the verified step 4 address D for the Quantum frontend. For CREATE2, confirm that D matches the address predicted using the final bytecode and both encoded constructor arguments.
- Read D.vaultFactory() = E = __________. Verify that E.collection() equals D. E is the spender for asset approvals.
- Read E.implementation() = F = __________. This is the immutable vault implementation, never a deposit destination.
- Read D.governance() = G = __________. Verify G.admin() and D.rendererAdmin() both equal admin. Use G for fee changes, fee freeze and admin succession. Use D for renderer operations and withdrawFees(to).
- Each seal creates a new clone. Resolve D.vaultOf(tokenId) after mint. Confirm E.isVault(clone) is true.

Do not deploy QuantumVaultFactory, QuantumAssetVault, QuantumGovernance, Chest, RendererControl or DeployProbe individually. No private key, ML-DSA proof, asset, royalty percentage or price schedule belongs in the deployment arguments.

## Post-deployment checks before enabling deposits

1. Verify D.name() and D.symbol() both return BanmaoBoxQuantum. Verify D.rendererAdmin() equals the intended administrator. D.renderer() and D.fallbackRenderer() must both equal C. Check rendererFrozen() is false and pendingRenderer() is zero.
2. Verify G.feeSchedule() in level order against 0.001, 0.002, 0.3, 1, 1.5, 2, 5, 20 and 100 OKB in wei. Check accruedFees() and minted() are initially zero, and ML_DSA() matches the intended chain verifier.
3. Verify source, compiler settings, constructor inputs, runtime and immutables for A through G. Test renderer output, signed seal, failed proofs, partial withdrawals, partner claims, transfer, rekey and empty NFT retention followed by explicit retirement. Also test atomic retirement after one withdrawal, failed transfers with NFT retention, owner-only payout destinations and renderer proposal cancellation on admin handoff on a test deployment. Confirm approvals use E. Preserve receipts and rollback instructions.
4. Check app/defi/box/quantum/deployment.ts against A through G. Chain 196 uses D as the collection and E as the approval spender. Other chains stay in preview until separately configured. Check both /defi/box and /defi/box?box=classic.
