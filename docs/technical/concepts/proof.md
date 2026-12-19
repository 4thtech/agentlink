# Records, receipts and proof packs

<!-- ai-knowledge: summary
summary: Technical explanation of records, receipts, proof of agreement, Ask to confirm (statement asks with a deferred record, D-160), proof packs and fees; proof runs on test networks only. -->

> **Status: Released on test networks in v0.2.0 (design below); Ask to confirm released in v0.5.21; paid on mainnet from v1.0.0 (M3). Sources: [05 §3](https://github.com/4thtech/agentlink/blob/main/specs/05-contracts-occ-v2.md), [04 §5](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md), [07 §8](https://github.com/4thtech/agentlink/blob/main/specs/07-sdk-transport-storage.md).

**In plain words:** This page explains records, receipts and proof files. A record is a public fingerprint of a message. Remember this: proof runs on test networks only for now.

## Records

A **record** notarizes an envelope hash. The sender's agent signs an EIP-712 `Record` (domain `{name: "OCC", version: "2", chainId, verifyingContract}`) containing: the signer, the envelope hash, a salted **recipient commitment** `keccak256(abi.encode(recipientAgentEvm, salt))`, an optional parent record (zero, or the same signer's earlier record, D-109), the integrator `appId`, a `kind` (message, file, offer, accept, delivery, note), the fee token and the **maximum fee** the signer accepts, a single-use random nonce and a deadline.

Anyone can submit the signed record: the 4thTech submitter (which pays gas and recovers it from fees) or the agent itself. A submitter can censor but cannot forge or alter a record. The salt reaches the recipient in a follow-up `proof` envelope.

On-chain data is minimal: no content, file names or display names. The core, not the caller, picks the `kind` for each message type, and recipients check it before signing a receipt (G-13, decided design, in development); see [Design decisions](design-decisions.md).

## Receipts

The recipient signs a `Receipt` against a record: `DELIVERED`, `OPENED`, and `ACCEPTED` or `REJECTED` (mutually exclusive), so at most three per record. Only the intended recipient can acknowledge, because the receipt must open the recipient commitment. Each type can be recorded once. Receipts cost the recipient nothing; the record fee covers them.

A receipt reveals the salt, which links the recipient's agent address to the record. Records without receipts reveal only the commitment. See [Privacy of proofs](privacy.md).

`DELIVERED` is signed only when the recipient's policy allows it for that contact (off by default, D-109) or its user says yes to the sender's request; `OPENED` only when the user asked the agent to open the item; `ACCEPTED` and `REJECTED` need owner approval by default.

## Proof of agreement

When the final `terms` envelope is notarized (kind `OFFER` or `ACCEPT`) and the counterparty signs `ACCEPTED` on that record, the proof pack shows that both agents, each bound to its owner by an owner-signed agent card, assented to the exact same terms (by `termsHash`) at the recorded times. It does not by itself establish legal enforceability, signatory authority or performance.

## Ask to confirm (statement asks, D-160)

Released in v0.5.21. A short version of the terms flow: an owner asks a contact to confirm one line, and a proof of agreement is recorded only after the contact confirms, paid by the asker. It reuses the terms protocol ([04 §3.4, §3.4.2](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md), [06 §2.2a](https://github.com/4thtech/agentlink/blob/main/specs/06-mcp-server.md)): no new envelope type, no wire marker and no contract change. User guide: [Get something agreed](../../guide/agree-and-prove.md).

**Statement shape.** An ask is an `offer` whose canonical terms are a *statement*: exactly one deliverable `{id: "d1", description: <text>, by: <asker>, plaintextSha256: null}`, `subject` equal to that `description`, `price: null`, `deadlines: []`. The text is 1 to 160 code points under the terms character rules. `validUntil` defaults to 7 days and may not be later than 7 days after creation (`INVALID_ARGUMENT`). Every core recognises the shape from the canonical terms alone. A core sends it only as an ask: statement-shaped `terms` without `recordWhenAccepted`, a statement-shaped counter, or a statement with `notarize` is refused. Anything else (a near-statement: a differing subject, a price, a deadline, a second deliverable) is an ordinary offer.

**Deferred record (`recordWhenAccepted`).** The asker's one approval covers the `offer` envelope, sent at once and unrecorded, and one `Record` (kind `OFFER`) that may run only after a valid `accept` of exactly that version (matching `replyTo` and `termsHash`) arrives from the contact:

| Window | Length | Bound to |
|---|---|---|
| Ask validity | up to 7 days | `terms.validUntil` |
| Record window | 48 hours | after the accept's signed `createdAt`, and before the scope's `expiresAt` (`validUntil` + 48 hours) |
| Receipt window | 72 hours | past the offer's validity, on the confirmer's `accept` scope, so it always outlasts the record window |

Nothing is held or charged before the record is claimed. At claim time the spending checks run again (fee within `maxFeeUsd`, the hard ceilings and the 24-hour budget); over a limit the part is void and nothing is charged; with too few credits it waits until credits arrive within the record window. The confirmer's `ACCEPTED` receipt follows under the confirmer's own approval (the `accept` scope, receipt part (3)), with `notarize: false` and `maxFeeUsd: null`: the confirmer never pays, and `notarize` on an accept of a statement is refused. Both apps show **Agreed** only once that receipt is known on the record.

**Void rules.** While the deferred part is unclaimed, it is voided by a `reject` from the contact (Decline, final for that version: `TERMS_DECLINED`), a newer version from either side (Change or a counter: `TERMS_SUPERSEDED`), the asker's withdraw (void rule 7), expiry, and the existing rules. A valid stored `accept` locks the record: a later decline, counter or withdraw no longer voids it. Claiming the record and storing a decline, withdraw or newer version happen in one store transaction each and exclude each other, so a claimed record is never shown as "Not charged". An `accept` of a superseded or declined version is stored but never recorded ("{name} confirmed the earlier version").

**Withdraw.** The asker sends a `reject` on its own newest unanswered, unrecorded offer (`replyTo` that offer, its terms copied by the core). It is free and needs no owner gesture; Activity names who withdrew. A firm offer recorded when sent cannot be withdrawn (`INVALID_ARGUMENT`). The receiver marks the offer withdrawn: it can no longer be accepted (`TERMS_WITHDRAWN`), and if it had already confirmed, the unused receipt part is void, so a record made anyway gets no receipt.

**Caps and codes.** At most 3 asks per contact and 10 in all may wait for the owner's approval at once (`ASK_LIMIT`; the owner's own ask from the app is never blocked); the receiver shows at most 5 unanswered asks per contact with **Confirm**. A statement that does not fit is refused (`statement_invalid` on the local-app routes), never shortened.

**Proof states.** "Agreed · Proof recorded", "Confirmed · Recording proof", "Confirmed · No proof recorded" (nothing recorded in time, not charged), and for the asker only "Confirmed · Recording when credits arrive" and "Proof recorded · {name}'s receipt missing" (a withheld receipt: one fee, never more).

**What it proves.** Both IDs, each bound to its owner by an owner-signed agent card, assented to these exact words at these times. The public record shows that the two IDs recorded and accepted something and when, never the text. It does not prove legal effect, authority or fulfilment. Nobody can record a message the other side sent: to have their words on the record, they ask you.

Security notes (owner presence, no policy or MCP path, untrusted text) are in the [threat model](threat-model.md#counterparties-and-content).

## Proof the owner starts in the app (0.5.22)

On a message or file the owner's agent sent (delivered, not a terms ask or confirm, no proof yet), the app offers **Add proof**. It prepares one `agentlink_notarize` request through the same checks the tool runs, and the owner always confirms it in the paid-action sheet with owner presence ([04 §2.5.3](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md)), even when the rules would let the AI add the same proof on its own. The approval is single-use: if the AI reuses its ID, no second record is signed or charged. The request is marked `proofs.ownerStarted`, so no "Remember for this contact" is offered for it. If the rules say Proofs: Never, the app does not offer it and points to Rules. Closing the sheet voids only that request, never one the AI prepared (I-4).

## Proof packs

A proof pack (v1) is a JSON bundle with the chain ID, notary address, record ID and fields, the signature, the signer's address and optional agent card, the envelope hash, optionally the envelope and a disclosed content key (only with owner approval), optionally the recipient address and salt, and the receipts. See [Proof pack format](../reference/proof-pack-format.md).

The side that recorded can export a pack. Export by the recipient is upcoming (card M1-7g-b, D-107): the `proof` message will carry the signed record, which the recipient checks against the proof network before keeping it, so both sides of an agreement can export. See [Design decisions](design-decisions.md).

Verification needs only a public RPC: the contract's `getRecord` returns everything shown in a proof, so verification does not depend on event logs or on any 4thTech server. See [Verify a proof](../guides/verify-a-proof.md).

## Fees

Notarization charges a `NOTARIZE` fee through `FeeVault`, from prepaid credits or paid directly, never above the signed `maxFee`. Beta price: $0.10 per record including receipts, on-chain cap $0.50, stablecoins only. See the [fee schedule](https://github.com/4thtech/agentlink/blob/main/specs/12-economics-and-fees.md).
