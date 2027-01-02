# BanmaoBoxQuantum

Experimental and unaudited. The frontend targets X Layer mainnet (196). See app/defi/box/quantum/deployment.ts for the original deployment addresses. Standard Box uses its own registry, addresses and artwork. Deploy BanmaoBoxQuantum directly. This ERC-721 collection deploys its own immutable vault factory and asset implementation. Each NFT controls one fixed ERC-1167 clone. No upgrade, admin recovery or arbitrary vault call exists. Only use the collection's seal and deposit functions for funding.

See [deployment worksheet](DEPLOY.md), [release review and gas measurements](RELEASE_REVIEW.md) and [parallel UI rollout](UI_ROLLOUT.md) before activation.

## Universal inventory

Use QuantumAssetVault.sol together with the existing collection sources. Only four manual deployments are required. The vault router is the spender returned by vaultFactory(). Approve exact ERC-20 amounts or individual ERC-721 IDs to it. ERC-1155 requires collection-wide permission. Revoke after use. The registered clone pulls only from the caller funding a chest. Ordinary safe NFT sends outside the authorized funding call are rejected. Never send the chest itself to a vault.

Each Asset encodes (uint8 kind, address token, uint256 tokenId, uint256 amount). Use 0 for native OKB (zero address, ID zero, wei), 1 for ERC-20 (ID zero, raw units), 2 for ERC-721 (amount one), 3 for ERC-1155 (raw units). Positions aggregate by keccak256(abi.encode(kind,token,tokenId)). Read size() and page(start) from the clone at the same block. Removal swaps in the last entry. Never sign using page indices. counts() packs the number of fungible positions including OKB, ERC-721 IDs and ERC-1155 IDs into consecutive 64-bit lanes, low to high. The artwork and metadata use these totals without making external token calls.

Policy 0 seals immediately. Policy 1 allows NFT owner deposits. Policy 2 accepts public additions to existing positions only while returnAddress is zero. Check again after each transfer. The owner can add new positions. An owner top-up ends the return right. The owner can permanently close further additions. Send only principal as msg.value for deposit(id,expectedOwner,assets). Deposits do not extend the time lock or change the partner. A contributor gives up all rights to their deposit. NFT ownership may still change under the selected transfer policy. Public funding can invalidate pending signatures, so close deposits before signing when appropriate.

There is no fixed total position limit. Each transaction handles 1 to 20 positions, subject to gas. Open is only available with at most 20 positions. For Partial, ABI-encode the ordered bytes32[] keys in acceptance, set nextKey to the hash of these bytes and default target to zero. For Open, Partial, Surplus and Retire only the owner may specify a nonzero payout target in the signed request. Key Release by any other caller requires zero target. The client sorts keys before encoding. Each selected position is released in full. BMQ.request.v4 commits to the state, nonce and rolling inventory history. BMQ.accept.v2 binds the fresh key proof to the same request. Verify the complete inventory and history on both devices.

For accidental excess, query surplus(asset) on the clone while the chest exists. Action 5 requires the current owner and ML-DSA proof after unlock, even with Key Release enabled. Set target to zero for the owner or to the signed payout destination. Use acceptance = abi.encode(asset) with a positive amount at most the available excess and nextKey = keccak256(acceptance). The same partner split applies. Inventory and existing claims remain reserved. No automatic discovery of accidental transfers exists. Check before final burn since surplus recovery ends then. No guarantees apply to nonstandard contracts.

## One-time native OKB sealing fee

The initial fees for levels 1 through 9 are 0.001, 0.002, 0.3, 1, 1.5, 2, 5, 20 and 100 OKB. The collection and the original artwork use the same duration thresholds. Replacing artwork cannot change billing. Existing vaults are never charged again. There is no additional gift or transfer fee.

Call quoteFee(unlock) for the one-based level and amount in wei. Read sealDigest at the same block and verify the quote before signing. BMQ.seal.v3 binds the fee, policy and asset array. Discard old proofs and send exactly the fee plus the OKB deposit principal to payable seal. Only the principal is forwarded to the isolated vault. A changed fee, including a change at a duration boundary, requires a fresh quote and signature. Network gas is separate.

The explicit admin manages fees through collection.governance() independently of renderer freeze. Read feeSchedule() for the current and proposed arrays. Call scheduleFeeUpdate with all nine uint128 amounts in wei, ordered from level 1 to 9. Values can be zero. feeCaps() in wei corresponds to 0.1, 0.2, 3, 10, 15, 20, 50, 200 and 1000 OKB. scheduleFeeFreeze followed by freezeFees after 48 hours permanently disables rate changes. cancelFeeUpdate cancels either pending operation. Check feeReadyAt before calling executeFeeUpdate after 48 hours. Use cancelFeeUpdate to clear a pending change. Only one proposal can be pending. No automatic activation occurs.

Only the current admin may call collection.withdrawFees(to) to send accruedFees to a compatible recipient. The withdrawal never calls an ERC-20 contract. Monitor FeesScheduled, FeesCancelled, FeesUpdated, SealFeePaid and FeesWithdrawn.

## Renderer administration

Use governance.proposeAdmin(candidate), then wait at least 48 hours before the candidate calls acceptAdmin(). The old admin may call cancelAdminTransfer() before acceptance. Acceptance cancels pending fee proposals. Review pending renderer proposals separately. Verify rendererAdmin, renderer and fallbackRenderer before funding. The original renderer is the permanent fallback. These controls apply only to new deployments.

- Deploy and verify a replacement with the same uri signature. Call scheduleRenderer(target) on the collection. Review the code and decoded artwork for all modes. After rendererReadyAt (48 hours), call setRenderer(target). Activation checks the scheduled runtime hash and a sample response and emits an ERC-4906 batch refresh event. Cached images may update later.
- Only one operation can be pending. Call cancelRendererChange() to clear it. Before freezing, setRenderer(fallbackRenderer) immediately restores the original when a replacement is active and clears any pending action.
- Call scheduleFreeze(), wait 48 hours and call freezeRenderer(). This permanently disables all manual renderer changes, including rollback. Automatic fallback remains available.
- Reads use STATICCALL. A replacement gets half the remaining gas. A changed code hash, failed call, invalid ABI framing, missing URI prefix, misaligned Base64 length or URI over 128 KiB triggers the original renderer. This requires a working original and sufficient RPC gas. The checks cannot guarantee valid or truthful JSON or SVG. Freeze fixes the address only. Avoid proxies and mutable dependencies. Verify vault data and signing terms independently of artwork.

## Local checks

Deploy QuantumScene and QuantumBackground first, then QuantumRenderer(scene, background), then BanmaoBoxQuantum(renderer, admin). Verify the four deployment addresses, governance, vaultFactory, implementation and runtime bytecode before configuring the UI. Each renderer has immutable scene and background references. The scene opens the SVG and defines the guardian. The background draws the environment and time ring. Chest.finish draws the chest and guardians, then QuantumBackground.footer closes the document. Only the final SVG is encoded for the image URI. The astronomical clock is decorative. The bottom panel shows the UTC unlock minute and remaining time at the block timestamp. The final minute rounds up. Website countdowns use the device clock. Existing deployed contracts cannot change their immutable renderer.

Run the build before deploying or testing. It reports each runtime and the collection init code size including both ABI-encoded constructor addresses. The test checks the scene address, local SVG references and a single SVG root before comparing the decoded artwork against the frontend.

From the module root with host dependencies installed, run:

```
node contracts/BanmaoBox/Quantum/build.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules
```

The build embeds chest.ts into Chest.sol and generates both collection and vault ABIs. The renderer count argument now contains the packed inventory lanes. Use matching versions across the entire stack. Tests use ephemeral Ganache accounts. The SDK verifies real signatures off chain. A missing native verifier must fail first, then Ganache simulates a successful precompile response for policy tests. This does not establish native verification or mainnet compatibility. Run the coordinator's npm test separately.

## Policy and signing

The signed Terms tuple includes a uint8 guardian followed by the uint8 deposit policy. Values 0 to 3 select Personal, Gift, Shared and Legacy artwork. This field is immutable and purely visual. Always inspect the actual opening, transfer and payout policies. The changed tuple requires the matching new ABI and contract. Previously prepared signatures cannot be reused.

The contract records createdAt at mint. Use the regenerated ABI and matching collection and renderer together. On each tokenURI read, elapsed time is rounded down to a whole percent and capped at 100. A zero or already elapsed lock is ready immediately. The five stages begin at 0, 5, 75, 95 and 100 percent. READY indicates elapsed time before withdrawal. OPEN indicates an earlier inventory release and remaining or refilled positions. EMPTY indicates zero positions. Bit 255 in the count argument to uri signals an earlier release and is removed before counting. All signature and payout rules still apply. Cached marketplaces may need a metadata refresh.

The original lock duration fixes the cosmetic tier at mint. The thresholds in days are 0, 90, 365, 1095, 1825, 3650, 9125, 18250 and 36500. Artwork dates use UTC. The final block timestamp can move a lock near a threshold into a different tier than a local estimate. Preview controls never modify the signed terms. Star placement repeats every 47 IDs and does not represent randomness or rarity. The test compares the embedded renderer output with chest.ts across four purposes and five expressions, checks all tier thresholds and exercises time advancement in a disposable EVM.

The owner and a registered ML-DSA-65 key normally approve every withdrawal. Key Release requires Protected transfers. Key Release permits any submitter holding a valid signed withdrawal to execute payment to the same predetermined beneficiaries. The optional fixed share is rounded down in raw token units. The owner or the owner's signed payout address receives the rest. Partner message confirmation is optional and checked in the UI only. Transfers leave the partner unchanged. A fixed address cannot be updated for succession. Independent transfer needs the NFT owner alone. Ordinary protected transfers need both the wallet and the current key. A return is a limited exception described below. All NFT transfers invalidate outstanding requests. The last withdrawal leaves an EMPTY NFT. Use partial withdrawals if a token stops transferring. There is no mechanism to discard an unpayable asset.

Signing requests use the contract views sealDigest, requestDigest and acceptanceDigest. Sign the raw 32 bytes, with no wallet prefix. Proof is public key followed by signature. Never send a key file or password to a signing service. Separate participants must compare network, contract, creator, recipient, immutable terms, token order, raw units, unlock time and expiry. Verify the key fingerprint after registration. Forge requires both current and next key proofs. Keep the original backup until the confirmed state shows the replacement fingerprint.

The .bmq v1 file uses a 32-byte random seed, PBKDF2-SHA256 (600000 iterations, 16-byte salt), AES-256-GCM (12-byte IV), and the Keccak-256 fingerprint of the X Layer SDK public key. Fields are hex encoded. Keep the file and passphrase separately. A copy remains usable until rotation. No recovery is possible after loss of a required factor.

## Deployment guard

Import DeployProbe.sol alongside the other sources. No separate deployment is needed. The collection constructor accepts only X Layer mainnet (196) and testnet (1952) and calls the ML-DSA-65 verifier with a fixed public test vector and a changed message. Expected results are precisely the 32-byte words 1 and 0. Missing or incompatible responses abort deployment. The probe does not guarantee future availability. The local test validates this vector with the SDK, rejects a missing or always-true verifier during construction and then uses a mock for local policy tests.

## Withdrawal and partner accounting

Each release reserves the partner's fraction in that vault, rounded down cumulatively per position key, carrying fractional raw units over to subsequent releases. ERC-721 ownership always goes entirely to the NFT owner. For ERC-1155 the split uses whole units. Released logs both amounts. The fixed partner calls claimPartner(positionKey,to) on the clone, including after burn via vaultOf(id). A token-level deficit can block payouts and claims of that position but no other clone pays for it. Tokens that rebase, charge transfer fees, restrict transfers or report nonstandard balances are unsupported. A receiving smart contract must support the relevant asset transfers.

## Return and handover

Return is available to the current wallet alone for direct gifts and ordinary transfers, including protected transfers. Call returnToSender with the ID, reviewed returnAddress and nonce. The NFT can only go back to the immediate sender. No receiver callback is made on return, so a contract sender may be unable to use the returned NFT. A return clears return rights and invalidates outstanding requests. It does not release assets or alter the key. Anyone receiving an inheritance or a shared chest should review the address and call keepPermanently(id,nonce) to waive this exception for the current ownership. Owner deposit, rekey, atomic handover or payout also clear it. Self-transfers are blocked.

Deadlines must be current and at most 30 days ahead. Default to one hour. For action 4 (TransferAndRekey), both devices must review the same request, vault, expiry, network and collection. Set target to the new wallet and nextKey to the fresh key fingerprint. The recipient signs acceptanceDigest with the fresh ML-DSA key and signs the exact handoverMessage string with the recipient wallet using personal_sign. The acceptance bytes concatenate the 5261-byte fresh proof and the wallet signature. The owner verifies the recipient fingerprint, signs requestDigest with the existing key and submits execute. This updates the key and transfers ownership atomically. Payment for a sale is outside this operation.

## Finalization and retirement

Action 6 (Finalize) is a narrowly scoped ML-DSA signature to close deposits for Key Release chests after unlock. Finalize fails while a return is possible. The recipient must first choose keepPermanently or otherwise commit to the chest. The BMQ.finalize.v1 digest binds chain, collection, request, owner, generation, key and transfer count. It intentionally survives incoming deposits. It cannot authorize a payment. Inspect the updated inventory and sign a new withdrawal separately. Owner-only closeDeposits continues to work.

Action 7 (Retire) requires the NFT owner and current key after unlock, closed deposits and at least one earlier registered withdrawal. Up to 20 remaining positions are released to the selected destination under the original partner split and any excess OKB is distributed before the burn. Failure reverts the entire action. Unregistered tokens must be recovered separately before signing. Both actions require zero nextKey and empty acceptance. Only Finalize requires zero target. Retire pays the owner by default or the signed target, including excess OKB. Close deposits separately unless already closed. Only retirement burns the NFT. A retired vault cannot recover any remaining or future surplus. Partner claims remain available. EMPTY means zero registered positions, not zero external balances. Refillable empty chests retain their original terms and unlock date.

## Release checks

Before funding, independently review the contracts and signing client, run end-to-end tests against the target precompile including negative vectors, verify deployment bytecode and renderer, then configure the collection address by chain in Panel.tsx. Test the complete create, gift, separate-device signing, rotation and exit path using disposable assets. A frontend check alone cannot guarantee availability over decades.
