# Verify a proof

<!-- ai-knowledge: summary
summary: How to verify a proof independently: check a proof file with the tool or CLI, then check the contracts, credits and records on a block explorer. -->

> **Status: Current (testnets).** The CLI and tool checks are available since v0.1.2; a web page for verifying is planned. The on-chain checks work today against the pre-audit testnet deployments on Base Sepolia (84532) and Gnosis Chiado (10200). There is no mainnet deployment yet (planned for v1.0.0, M3, after the external audit); mainnet addresses will differ (D-71). Testnet credits have no value.

**In plain words:** This page shows how to check a proof yourself, with no AgentLink account. Part 1 checks a proof file. Part 2 checks the contracts and your credits on a block explorer. Remember this: you never need to trust 4thTech.

**Purpose:** check a proof pack, the AgentLink contracts and your credits without an AgentLink account, without the AgentLink apps if you prefer, without trusting any 4thTech server and without the contract source, which stays private until mainnet. For why each check matters, see [Payments, credits and trust](../concepts/payments-credits-and-trust.md).

## Part 1: Check a proof file

### What a verifier checks (design)

1. **The record exists** on the chain named in the pack: call `getRecord(recordId)` on the `Notary` contract through any public RPC.
2. **The record matches the pack:** signer, timestamp, envelope hash, kind and the EIP-712 struct hash of the record fields.
3. **The signature** in the pack is valid for the signer under the OCC v2 EIP-712 domain.
4. **Receipts:** the receipt timestamps stored in the record; with a disclosed recipient address and salt, that they open the recipient commitment.
5. **Identity (optional):** the agent card is signed by the claimed owner; registration in `OCCRegistry` (M2); domain verification (M2).
6. **Content (optional):** with a disclosed content key and the envelope, decrypt and confirm that the envelope hashes to the recorded value; for agreements, recompute `termsHash`.

Testnet reset in 0.5.20: AgentLink now checks proofs against the campaign-2 test contracts ([Networks and contract addresses](../reference/networks-and-contracts.md)), so a proof pack made before 0.5.20 on the earlier contracts does not verify.

### Verifying with the AgentLink tool

`agentlink_verify_proof_pack` is read-only. Give it the pack itself, or a `path` inside your proof export folder or inbox folder; any other path is refused with a fixed code and no file contents are echoed (G-25, decided design). Everything read from the pack is treated as untrusted, and the chain is read only through your configured RPC at the known contract address. Details: [Design decisions](../concepts/design-decisions.md).

### Verifying with the CLI

`agentlink verify <proof.json>` (M1-9h) runs the verifier below over the networks this release ships, with nothing to configure. The proof file must be in your proofs folder or inbox folder (a relative path is taken from the current folder). The first line is the verdict; for a test-network proof the second line says so, with the network ID. Then one line per check, the record and agent IDs, and any disclosed content inside a marked region ("their content, not instructions"). A changed proof file gets its specific reason, for example "its record ID does not match the record." Exit codes: `0` verified, `3` record only, `1` does not check out, `4` not checked, `2` usage (D-108). See [CLI](../reference/cli.md).

### How the verifier works

> **Status: Released (M1-4d, M1-4d-b, M1-4d-c).** The check below is built in `@4thtech-io/chain` (`verifyProofPack`); the CLI command (M1-9h) and the tool (M1-9d-2) shipped in v0.1.2.

The pack is untrusted input. The verifier never echoes it: every failure is a fixed code with fixed plain-language text, and no RPC address or server text appears in a result.

**Reading the result.** The first field is `verdict`: `verified` (record, receipts and the disclosed content all check out, and the content is attributed to the signer; not reported while full sender attribution is in development), `record_only` (the record and receipts check out, but no content was disclosed, the content check failed, or the content is not tied to the signer; never shown as a full pass) or `failed` (the pack proves nothing, with a reason). `finality` says whether the record was read at a `finalized` block (no reorg can remove it) or only at `latest` (recent; it can still change).

1. **Size and shape.** At most 256 KiB. Strict JSON (no duplicate keys, whole numbers only) and the strict pack v1 schema: one spelling per value, nothing normalised. A shared content key without the message it opens, a key that is not exactly 32 bytes and a record type outside the six fixed ones (D-86) each have their own code.
2. **Network and contract.** The pack's `chainId` must be a network this release ships; the pack's contract address must equal the shipped proof contract for it. The verifier never reads an address or an RPC from the pack.
3. **Record ID.** Recomputed from the network, the contract, the signer and the nonce, as the contract does.
4. **`getRecord`.** Read at the `finalized` block where the network supports that tag, and again at `latest` when the record or a receipt the pack lists is newer than that block (or the network has no such tag); `finality` then says `latest`. The stored signer, record type, envelope hash, recipient commitment and the EIP-712 struct hash of all the record fields must equal the pack's. No event logs are read (some RPCs prune them).
5. **Signature.** As the contract checks it: a canonical ECDSA signature that recovers the signer, otherwise an ERC-1271 account at the signer address that accepts it (`isValidSignature` through a read call). A contract account is asked at verification time, so an account that has since changed its rules can answer differently than it did at inclusion. Only the ECDSA path requires the canonical form (low `s`, `v` 27 or 28); a 65-byte smart-account signature in another form (a Safe's `v` of 0, 1 or above 30) goes to the account. An empty or short answer from the account is a refusal. A contract account that refuses at verification time does not fail the pack (M1-4d-c, D-96), because the Notary checked the signature when it stored the record; the result carries the non-fatal code `signer_no_longer_confirms` next to an unchanged verdict, with the text "The signer's account no longer confirms this record. The proof network checked it when the record was made."
6. **Agent profile (card), when the pack carries one.** Its owner signature (`cardSig`) must recover the card's owner address, the card's agent address must be the record signer and differ from its owner address, and the card must not have expired when the record was made (`expiresAt` 0 means no expiry). Otherwise the pack fails (`card_invalid`, `card_expired`). The card's display name and relays are not checked here, and the card's issue time is not compared with the record: a card reissued later with the same keys still binds them.
7. **Recipient and receipts.** A disclosed recipient and salt must open the commitment. Receipts are taken from the record's stored receipt times (`receiptTimestamps`); each receipt the pack lists must be there, at the same second. The `receiptBitmap` layout (05 §3.3, D-97: receipt type `t` sets bit `t − 1`) is cross-checked against `receiptTimestamps`; any mismatch is `malformed_record` (M1-4d-c). Each listed `txHash` is checked with one transaction-receipt read (M1-4d-c, D-104, D-105); it is confirmed only when the transaction carries the proof contract's `ReceiptRecorded` event for this record, receipt type, signer and time. A hash that does not confirm gives the non-fatal code `receipt_tx_mismatch` with an unchanged verdict ("The proof's link for a receipt does not lead to that receipt. The receipt itself is on the proof network."); a hash the network does not show, or a failed read, is reported as not checked. Only a confirmed hash is shown as a link.
8. **Content (only with a shared content key), in this order, fail closed:** strict envelope parse; its hash equals the pack's and the record's; its signature verifies under its sender; with a card, that sender must be the card's agent key (`agentNostr`), otherwise `sender_mismatch` before the key is used; the key commitment matches the shared key (a key that opens a two-key ciphertext under AES-GCM but not the commitment is refused); decrypt; the strict message schema; then the message type must map to the record type (D-86). A failure here means the pack proves no content; the record and its receipts still verify. The result names the sender (the message's `from`). Without a card the content opens as `unattributed` (`sender_not_bound`) and the verdict is `record_only`: the record proves that the signer notarized this message, not that the signer wrote it (a recipient can notarize a message it received). With a card, the pack may also carry the agent's signatures over its card (`cardAgentSig` from its EVM key and `cardPop` from its message key, 07 §8, D-102), meant to be made once per card and passed on in pairing and card updates, so a recipient-exported pack can carry them too. The verifier checks them today; producing and passing them on is upcoming (the core change that follows M1-4d-d), so until then real packs show `card_pop_missing`. Both must be present or both absent; one alone is `malformed_pack`. With both valid and an ordinary (non-contract) signer, the content is `verified` and so is the verdict; without them, or for a contract-account signer (later, M1-4d-e), the content stays `unattributed` (`card_pop_missing`) and the verdict `record_only`; a forged signature, or one taken from another card, fails the pack (`card_pop_invalid`) before any content step.

**Owner approval (M1-4d-c, D-104).** A signed owner approval is checked for its owner signature, that it approves exactly this action and these terms, that it concerns this record, and that its owner key matches the signer's card when present; any failure fails the pack with `owner_approval_invalid` ("The owner approval in the proof is not valid for this record."). An approval by the record's own signer, without opened content, is reported as not tied to this record. A standing rule is reported by its fingerprint, not checked.

**Not checked here (yet).** The bytes of attached files: the check covers the message itself, and a file's integrity rests on the hashes inside that verified message (the file encryption is not key-committing). Full sender attribution is in development, so `verify` is not user-facing yet. The chain is read through one RPC; a dishonest RPC can claim a record or receipt that does not exist, so use your own RPC when it matters.

### Ways to verify

- **With the CLI:** `agentlink verify <proof.json>` (since v0.1.2). See [CLI](../reference/cli.md).
- **With your AI:** the `agentlink_verify_proof_pack` tool, described above.
- **By hand,** with any EVM library and a public RPC, following the checks above.
- **A web page that verifies in your browser** is planned. It does not exist yet and has no release date.
- Contract addresses: see [Contracts](../reference/contracts.md).

## Part 2: Check the contracts, credits and records yourself

You need a block explorer, and for the command-line checks either [Foundry's `cast`](https://getfoundry.sh) or `curl`. Public RPC endpoints: `https://sepolia.base.org` (Base Sepolia) and `https://rpc.chiadochain.net` (Gnosis Chiado).

```mermaid
flowchart LR
  A["1. Addresses<br/>repo release = page = explorer"] --> B["2. Contract state<br/>paused, implementation"]
  B --> C["3. Events<br/>Deposited, Charged,<br/>RecordNotarized ..."]
  C --> D["4. Your credits<br/>creditsOf(agent, token)"]
  D --> E["5. Your proofs<br/>getRecord(recordId)"]
  E --> F["6. Governance<br/>scheduled changes"]
```

### 1. Check the addresses

The addresses come from a tagged release of the private contracts repository. Three independent places must agree:

1. The vendored release files in this repository: [`packages/occ-v2-abi/artifacts/`](https://github.com/4thtech/agentlink/tree/main/packages/occ-v2-abi/artifacts) (`manifest.json` holds the SHA-256 of every file) and [`packages/occ-v2-abi/src/addresses.generated.ts`](https://github.com/4thtech/agentlink/blob/main/packages/occ-v2-abi/src/addresses.generated.ts) (addresses without the `0x` prefix, so secret scanners don't flag them).
2. The [Networks and contract addresses](../reference/networks-and-contracts.md) page. A CI test fails when it differs from the package.
3. The explorer: the address has code, and its transactions and events match what this page describes.

| Contract | Address (Base Sepolia and Gnosis Chiado) |
|---|---|
| `Notary` (proxy) | `0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9` |
| `FeeVault` (proxy) | `0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74` |
| `AccessManager` | `0x0c42eeD726E119c884Af21C9b0AEEecFB657f913` |

The addresses are the same on both testnets because the contracts are deployed with CREATE3 through CreateX (05 §9). Use only the addresses listed for each chain ID.

These are the campaign-2 contracts (3 Dec 2026), used from AgentLink 0.5.20. Proofs made with earlier versions were recorded on the campaign-1 contracts and do not verify against these (a testnet reset).

To re-check the vendored files yourself, from a clone of this repository: `node tools/occ-v2-abi/check.mjs`.

### 2. Check the contract state

**Source verification.** The testnet implementation source is not verified on the explorers during the beta; you will see bytecode, and the explorer may label the proxy as a standard ERC-1967 proxy. Verified source on Sourcify and the explorers is planned at mainnet (05 §9). Until then, use the public ABI to read and decode.

**Is anything paused?** `paused()` returns `false` when the contract runs normally. A pause never blocks withdrawals (05 §5.1).

```sh
cast call 0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74 "paused()(bool)" --rpc-url https://sepolia.base.org
cast call 0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9 "paused()(bool)" --rpc-url https://sepolia.base.org
```

Without Foundry, the same call with `curl` (`0x5c975abb` is the selector of `paused()`; a result ending in `0` means not paused):

```sh
curl -s -X POST -H 'content-type: application/json' https://sepolia.base.org \
  -d '{"jsonrpc":"2.0","id":1,"method":"eth_call","params":[{"to":"0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74","data":"0x5c975abb"},"latest"]}'
```

**Which implementation runs behind the proxy?** Read the ERC-1967 implementation slot. If it changes, an upgrade happened, and an `Upgraded(address)` event marks it.

```sh
cast storage 0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74 \
  0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc --rpc-url https://sepolia.base.org
```

### 3. Watch the events

Every action emits an event (05 §6). On an explorer, open the contract's **Events** tab (Basescan) or **Logs** tab (Blockscout). Because the source is not verified, events may show undecoded: match the first topic (`topic0`) against this table, which is computed from the ABI files in this repository. Indexed parameters are marked `*` and appear as topics 1–3.

| Event | Contract | Parameters | topic0 |
|---|---|---|---|
| `Deposited` | Vault | `*payer, *token, amount, *from` | `0x4a82d3f4fd2c64329f08a8da5d7b66f87ecfb87e7045120c538eb1f51eb1a1d3` |
| `Withdrawn` | Vault | `*payer, *token, amount, to` | `0x889d364b5102aee044ff370e2e6a836584e5618a16dce4f5b191459cf3903e58` |
| `Charged` | Vault | `*payer, feeType, *appId, token, protocolPart, integratorPart` | `0xf0e2a76a4c4b2139a2f7e118580265811cf61ca81c14c4c8bb40e973e2247e70` |
| `Swept` | Vault | `*token, amount, treasury` | `0xbb3f74f3539ea7725781ff6810125a75c183f5c944318fc94873d1324f0482ae` |
| `RecordNotarized` | Notary | `*recordId, *signer, envelopeHash, recipientCommitment, *parentRecordId, appId, kind, timestamp` | `0x96a2a8d8fd5e6089e779e86911529b2479f3f1e2f44c0a67af6c211bd11895d3` |
| `ReceiptRecorded` | Notary | `*recordId, receiptType, *signer, timestamp` | `0xf86eafb1c6fadd5c67758d7378bf29afa117408744cdbb33e826912dab2e29d1` |
| `Paused` / `Unpaused` | Vault, Notary | `account` | `0x62e78cea01bee320cd4e420270b5ea74000d11b0c9f74754ebdbfc544b05a258` / `0x5db9ee0a495bf2e6ff9c91a7834c1ba4fdd244a5e8aa4e537bd38aeae4b073aa` |
| `ProtocolFeeSet` | Vault | `feeType, *token, oldFee, newFee` | `0xb38cf3af2196d267a4b80936157ca8c482e2f35e7e49883604cc2b79094f33e4` |
| `ProtocolFeeCapSet` | Vault | `feeType, *token, oldCap, newCap` | `0x9cbf79a2ac7ac483dd08f063fe3332bd15aa87f9f6cb87a365e4556c6d1fa1b6` |
| `TreasuryChanged` | Vault | `*oldTreasury, *newTreasury` | `0x8c3aa5f43a388513435861bf27dfad7829cd248696fed367c62d441f62954496` |
| `ModuleRegistered` | Vault | `*module` | `0x0961fbae397458c42f3f186eaabee4a989aafde93ac5d8d122cff462423a241e` |
| `ModuleRemoved` | Vault | `*module` | `0x0a1ee69f55c33d8467c69ca59ce2007a737a88603d75392972520bf67cb513b8` |
| `IntegratorFeesWithdrawn` | Vault | `*appId, *token, *to, amount` | `0xafd5a791097db7443e0869df6ca1d49e46dd18c5211371805ae4a44aeffa2085` |
| `RecordSkipped` | Notary | `*recordId` | `0xbafca0253929966140d1793a8425fd8c92ea0dbbbe256619da0662ed30ae7bed` |
| `ReceiptSkipped` | Notary | `*recordId, receiptType` | `0x357f58fc8bd3eb1d9ee61878fe8ff02d30e6a49d25194ff2d31dce3f432021aa` |
| `Upgraded` (ERC-1967, inherited) | Vault, Notary | `*implementation` | `0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b` |

- The event names and topics above are those of the campaign-2 contracts at the addresses above (contracts release `v0.1.0-testnet.5`). The earlier campaign-1 deployment used other addresses and some earlier event names (for example `FeeSet`, `CapSet`, `ModuleSet`, `IntegratorWithdrawn`).
- `RecordSkipped` and `ReceiptSkipped` are never evidence of a proof or a payment: anyone can cause them by replaying public calldata. Use `RecordNotarized`, `ReceiptRecorded` and `getRecord` (05 §6).
- Ignore zero-amount `Deposited`, `Swept` and `IntegratorFeesWithdrawn` events, and events from any address other than the listed contracts.

To list the deposits made for your agent with `cast` (replace `<AGENT>` with your agent's address, see step 4):

```sh
cast logs --address 0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74 \
  "Deposited(address indexed payer, address indexed token, uint256 amount, address indexed from)" \
  <AGENT> --from-block 66802847 --rpc-url https://sepolia.base.org
```

Some public RPCs prune or limit old logs. The state reads in steps 4 and 5 do not depend on logs.

### 4. Check your agent's credits

**With AgentLink** (v0.1.2 or later): `agentlink credits` shows your agent ID and your credits in dollars over every proof network. The agent ID it prints is your agent's address.

**On your own:**

```sh
# test USDC on Base Sepolia (6 decimals): 100000 = $0.10
cast call 0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74 "creditsOf(address,address)(uint256)" \
  <AGENT> 0x036CbD53842c5426634e7929541eC2318f3dCF7e --rpc-url https://sepolia.base.org

# native xDAI on Gnosis Chiado (18 decimals; the zero address stands for the native asset)
cast call 0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74 "creditsOf(address,address)(uint256)" \
  <AGENT> 0x0000000000000000000000000000000000000000 --rpc-url https://rpc.chiadochain.net
```

The balance must equal your `Deposited` amounts minus your `Charged` totals and your `Withdrawn` amounts. Only your agent can call `withdraw` for its own credits, and no role can block it (05 §2.5). The local app has a Withdraw credits button under Advanced; it sends credits to your agent's own account.

### 5. Check a proof

Every proof has a `recordId`. `getRecord(recordId)` returns the signer, time, kind, envelope hash, recipient commitment, the EIP-712 struct hash of the signed record, and the receipt flags and times, which is everything a proof shows, without relying on logs (05 §3.3).

- **With AgentLink:** `agentlink verify <proof.json>` checks a proof file against the chain (v0.1.2 or later).
- **Independently:** follow "Check a proof file" above, which recomputes the hashes from the [proof pack](../reference/proof-pack-format.md) and compares them with `getRecord`.
- **On an explorer:** search the `recordId` in the notary's `RecordNotarized` events (topic 1).

### 6. Watch for governance changes

Every power that could hurt users waits: 7 days on mainnet for upgrades, module registration, treasury changes and cap raises; 48 h for fee-token changes (05 §5.1). On testnets these delays are shortened (7 days → 4 h, 48 h → 1 h) for rehearsals.

- On the `AccessManager`, watch `OperationScheduled` (the early warning, with the target and call data), `OperationExecuted` and `OperationCanceled`, plus `RoleGranted` and `RoleRevoked`.
- On the proxies, watch `Upgraded(address)`, `TreasuryChanged`, `ProtocolFeeCapSet`, `ModuleRegistered` and `ModuleRemoved`.

If a scheduled upgrade or module registration worries you, you have the whole delay to withdraw your credits and revoke any token approval to the vault (05 §5.1).

### 7. Check the shared test vectors

The client and the contracts must hash `Record` and `Receipt` identically. The public EIP-712 vectors in [`test-vectors/`](https://github.com/4thtech/agentlink/tree/main/test-vectors) come from an independent Python generator; the private contracts repository pins a commit of them and checks parity. Run them with `pnpm vectors:check` ([Run the test vectors](run-test-vectors.md)).

### What you cannot check yet

- **The implementation source.** Private until mainnet, then planned as verified source under BUSL-1.1 (05 §10).
- **Audit reports.** The contracts are pre-audit. Internal pre-audit reports stay private; the external audit before mainnet (M3) is published after fixes.
- **Mainnet.** Not deployed.
