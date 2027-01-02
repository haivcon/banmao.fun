## Portable files

The web portal exports version 5 .bmqreq requests. Verify the collection, chain, NFT ID, selected assets, target, new key, expiry and action independently. For a seal, also check the funding wallet, NFT recipient, fee and deposit terms. Open all and burn cover the entire remaining inventory. Partial amounts are indicative, as the signature commits to the selected position keys. Treat any valid Key Release authorization as transferable.

Review and sign a portal request in OfflineSigner.html on a disconnected device or in the portal key center. Return only the .bmqsig response. Import it into the same portal action with matching terms and exact Unix expiry. The portal checks the current on-chain digest again. Rekey and handover still require the separate acceptance specified by the contract. Do not enter a wallet seed. An offline device cannot validate the latest state.

WalletBridge.html continues to use the restricted version 4 withdrawal workflow below. Its new filenames end in .bmqreq and .bmqsig. Legacy JSON input remains accepted. Return a bridge request to WalletBridge, and a portal request to the portal.

# BanmaoBoxQuantum Recovery Kit

This kit is for the v4 request domain, not Classic or earlier collections. It works without the Banmao website. It cannot recover a lost password, encrypted key, NFT owner wallet or unavailable chain verifier. It never reconstructs a missing key. It does not replace an independent security review.

## Archive before funding

1. Preserve the entire directory including both HTML files and licenses. Record SHA256SUMS.txt separately in a trusted location. Compare file hashes against that trusted copy before use. A checksum shipped beside an altered file is insufficient.
2. Record the network, verified collection address, NFT ID, owner, vault, current ML-DSA fingerprint and generation, unlock time, partner, share and custody instructions independently. Update this record after every handover or key change. Never store secrets in this repository.
3. Store the encrypted .bmq file and its password separately. Retain secure redundant copies under the intended custody arrangement. Test a restore before relying on the backup. No password or key belongs on the online computer.
4. Archive the matching contract sources, SDK, dependencies and UI key.ts separately for a future rebuild. The two HTML pages already include their runtime dependencies.

## Verify a backup

On a trusted disconnected computer with a clean browser profile, open OfflineSigner.html from disk. Select the encrypted backup and enter its file password. Check the displayed fingerprint against the independent current record. The password field clears after each use. Never type a wallet mnemonic. Close the browser session when finished. The page needs Web Crypto and a secure browser context. JavaScript cannot guarantee memory erasure.

## Withdraw after unlock

1. On the online computer, use WalletBridge.html with a browser wallet providing window.ethereum. Use X Layer mainnet (196) or testnet (1952). Verify the chain and collection independently. If the wallet cannot access local files, serve only the two public HTML pages from an isolated directory on loopback, never a folder containing private material. Connect the NFT owner account.
2. Enter the collection and ID. Start at index 0 with up to 20 positions. Export request-ID.json. No transaction is sent yet. Keep the same parameters during review. Each request lasts one hour. Use accurate clocks.
3. Take only the request to the disconnected computer. In OfflineSigner.html review the request against your independent record. Check the chain, address, ID, owner, partner, key hash and asset identifiers. Treat amounts as informational. The offline page cannot prove blockchain state. Sign only a verified request. A signature authorizes the whole selected position, including its partner allocation. Transfer only signed-ID.json back. Treat signed files as sensitive authorizations, especially for Key Release.
4. Load the signed file into WalletBridge.html. The bridge reads current state again, compares the request, verifies the proof and simulates the transaction before asking the NFT owner wallet to send. Verify the wallet destination, zero native value, gas and network. Wait for a successful receipt and verify balances independently. If a state change invalidates a request, start over. Public contributions may require closing deposits via the collection first.
5. Re-read the inventory after every withdrawal. Indices can move. Select fewer entries or another offset for an incompatible asset. The NFT remains. Claims are separate. Do not send assets directly to a vault.

This bridge uses only Partial (action 1), zero target and selected inventory keys. It cannot burn, rekey, redirect, claim partner funds, withdraw unregistered assets or bypass time and signature checks. It uses the currently selected owner account even for Key Release. A smart wallet must support this call path. The owner can pay gas. Network support for ML-DSA-65 remains necessary.

## File formats

The backup uses BanmaoBoxQuantum-ML-DSA-65-1, PBKDF2 SHA-256 with 600000 iterations, 16-byte salt, AES-256-GCM with 12-byte IV, and an encrypted 32-byte seed with authentication tag. The fingerprint is keccak256(publicKey). The proof is a 1952-byte public key followed by a 3309-byte ML-DSA-65 signature over the exact 32-byte digest. See kit.js for ABI encoding and the BMQ.request.v4 domain. ContractABI.json contains the frontend ABI subset. VaultABI.json contains the vault interface. No deployment address is preconfigured.

## Rebuild and verify

From the banmao.box module root with the matching host dependencies installed, run the following commands.

```
node contracts/BanmaoBox/Quantum/RecoveryKit/build.cjs ../../../../banmao.fun/node_modules
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules --recovery
node contracts/BanmaoBox/Quantum/test.cjs ../../../../banmao.fun/node_modules --invariants
```

The integration test runs the shipped scripts through an in-memory DOM and wallet adapter against disposable Ganache. It verifies ML-DSA locally with xlayer-pqc 0.1.0. Ganache uses a simulated successful precompile. The seeded model uses three vaults and 48 operations. These checks do not validate real browser-wallet permissions, network precompiles or future availability. Repeat a low-value withdrawal on a verified testnet deployment before mainnet use.
