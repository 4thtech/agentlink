# @4thtech-io/types

## 0.6.0

No changes in this release.

## 0.5.23

No changes in this release.

## 0.5.22

No changes in this release.

## 0.5.21

No changes in this release.

## 0.5.20

No changes in this release.

## 0.5.19

No changes in this release.

## 0.5.18

No changes in this release.

## 0.5.17

No changes in this release.

## 0.5.16

No changes in this release.

## 0.5.15

### Patch Changes

- 043345e: "Don't also announce on the default servers" (NET-ANNOUNCE-OPTOUT, D-158 (7)): a new owner action, `network.announce`, turns it on or off without changing the list, from the local app (`POST /api/ui/network/announce`, owner presence; the OS sheet names the action, and a server-list change now names "Use {n} message servers"). It is refused while the list holds a default or an old default server. With it on, the ID is fully quiet on the default and old default servers: no publish (owner card-update, card-update copies, the legacy fan-out, a leaving server that is a default one), no read, live subscription or probe there, except a server a contact's own card lists; its own previous servers are still read for 30 days. Pending card-update retries stop naming those servers at once and on every sync pass; the clean-up fails closed, and an opt-out that commits while a card-update is built stores nothing. Contacts' messages, handshakes and card-updates still go to each contact's own list; invites carry the card's own list. A list change that brings a default server back clears the opt-out, and a restore from a recovery kit keeps the list and the choice. No AI app or MCP tool can reach it.

## 0.5.14

### Patch Changes

- 4a3c0eb: The local app can now show a live view of the message network under the hood: each server's host, whether it answers from this computer, how fast, whether it wants a sign-in or a payment, and how many messages it took and served today (`GET /api/ui/network`, a `network` live event, store version 23 `relay_stats`, counters only). The check runs only while that view is open and only against your own servers. Your own server list is now limited to 2 to 8 servers, as the spec says.

## 0.5.13

### Patch Changes

- a083919: DEVICES-INTERIM: AgentLink notices when the same ID is also in use on another computer and says so in the app's notifications and in `agentlink doctor`: spending limits apply per computer until one ID can be used on several computers. The signal is the ID's own sent copy of a message this computer never wrote, so nothing new is sent to relays or contacts. Each computer gets a random install id, kept with the ID's keys on that computer only (never in a recovery kit, never sent anywhere), and every budget entry records it. Store schema version 20 adds the install id on budget entries and the one-row install state.

## 0.5.12

### Patch Changes

- 8cb862f: SEC-RESTORE-GUARD (D-156): after an ID is restored from a backup, every paid action asks the owner for 24 hours (the hard spending limits still refuse), the sending limits are halved for those 24 hours, and the rules alone never accept terms. Messages that were sent before the restore and arrive again are stored and shown but trigger nothing automatically: no received receipt, no automatic file save or on-chain receipt, no file link answered, and a contact they connect waits for the owner. The restore time is kept with the ID's keys; if it cannot be read, AgentLink acts as if the ID was just restored. Approvals and terms approvals asked for before the restore no longer count, so the owner is asked again, and the approval card says why in its own words (restored from a backup, or AgentLink updated).

## 0.5.11

### Patch Changes

- bfbdbf3: SEC-CARD-FULLTEXT: approval cards show exactly what the request is about, decoded by AgentLink from the stored request: the full message text (inert, never cut; a long text is shown once before Approve), its files and 80-bit check codes. A card whose content cannot be shown offers no Approve. The Touch ID prompt on Mac and the master code step name who and the cost. An approved proof whose files changed since the approval is refused (`FILE_CHANGED`).
- bfbdbf3: SEC-HARD-CEILING and SEC-OUTBOUND-CAPS (D-156): hard spending limits for proofs, $0.50 per proof and $10 in any 24 hours by default, above which a proof is refused (`SPEND_CEILING`) and never offered for approval; the "ask me" limit per proof is now $0.20 by default and is always at most the hard limit. Sending limits for what the AI sends with `agentlink_send`: 300 messages to one contact and 1 000 in all, 50 files to one contact, 200 files and 2 000 MB in any 24 hours (`SEND_LIMIT`, with when to try again). Both are on the Rules page and change only with the owner's presence; raising a hard limit goes through the spending confirmation. Rules signed before this version read as these defaults.
- bfbdbf3: SEC-INVITE-CAPS (D-156): invites the AI makes with `agentlink_create_invite` are capped by the owner's policy `contacts.aiInvites` (default at most 3 open, 5 per rolling 24 hours, each for 24 hours; 0 turns them off; absent reads as the defaults), refused with `INVITE_LIMIT` in plain words; owner invites are neither limited nor counted. A contact paired through an AI-made invite waits for the owner (`waitingForOwner`): its messages arrive, but core refuses every outbound message, file, terms message, proof and receipt to it (`contact_waiting_owner`, `CONTACT_WAITING_OWNER`) until the owner keeps it with the new owner action `contact.keep` (local app, presence, `POST /api/ui/contacts/:ref/keep`) or removes it. Store schema version 18 adds `invites.created_by` and `contacts.waiting_owner` (nullable; existing contacts stay kept). People, Home and the widget show "New contact via your AI"; Rules › More rules edits the caps.

## 0.5.10

### Patch Changes

- 8f2035d: SEC-RECEIPTS-DEFAULT (D-156): the signed "received" receipt to active contacts is on by default, under the owner's rule `receipts.sendReceived` (absent reads as on), shown on the Rules page as "Tell contacts when your AI receives a message", with a one-time notice on Home for people who upgraded and a one-time line in `agentlink_status`. Each receipt is published after a random 5–90 s and signs its time rounded down to the minute. The receipt body names the message's content hash as well as its ID; the sender shows "Received by <name>'s app" only for that kind, "Received (older app)" for an older app's receipt, and never shows a message sent with proof as delivered without it. Only keys from the contact's card history count. On request (`includeDeviceReceipt`, off by default), a sender's proof pack carries the contact's receipt in `deviceReceipts` (with the contact's card) together with the recipient opening; the verifier accepts it only when that opening names the card's agent, and reports it as "automatic device receipt" apart from public receipts. Proof packs made with 0.5.10 need 0.5.10 or later to verify; 0.5.10 verifies packs from both versions.

## 0.5.9

### Patch Changes

- 9dd72fe: TRAY-TOGGLE: two new switches in Settings › Appearance, kept by the app in ui-settings: "Show AgentLink in the menu bar" (Mac) or "near the clock" (Windows), shown only in the desktop app, and "Show message previews". Both are on unless turned off; any other value is refused.

## 0.5.8

### Patch Changes

- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.

## 0.5.7

### Patch Changes

- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.

## 0.5.6

No changes in this release.

## 0.5.5

### Patch Changes

- ce33902: WIN-BROKEN-ID: an ID whose key is missing from this computer is no longer a dead end. AgentLink opens another ID instead (or starts with no ID open), and Home offers Restore from backup, Remove from this computer (moves the folder aside, then removes the leftover key parts) and Continue without it. Discarding an unfinished new ID now removes its folder before its keys, and doctor prints its fixed sentences whole.

## 0.5.4

### Patch Changes

- 5507e7d: CI-823 (RET-6/7): the 06 §3 policy defaults keep history forever (`history: {messagesKeepDays: 0, filesKeepDays: 0}`), so a first edit of rules never signed never starts deleting; a new ID's first rules still keep saved files 90 days (`HISTORY_NEW_ID`). The owner-action signing vectors (version 9) carry the same defaults.

## 0.5.3

No changes in this release.

## 0.5.2

No changes in this release.

## 0.5.1

### Patch Changes

- 5c44229: Files sit in the message they came with; a saved Markdown, code, JSON, patch or text file opens in a safe in-app reader (D-149).
- 5c44229: Pairing and name hardening (REL051-SF2): removed or blocked contacts complete no pairing through invites they should not reach, a second answer to a used invite is listed in Activity, invite labels follow the name rule, staged accepts lapse within 7 days, and the name rule refuses role words and look-alikes of reserved words.

## 0.5.0

No changes in this release.

## 0.4.15

No changes in this release.

## 0.4.14

No changes in this release.

## 0.4.13

No changes in this release.

## 0.4.12

No changes in this release.

## 0.4.11

No changes in this release.

## 0.4.10

No changes in this release.

## 0.4.9

No changes in this release.

## 0.4.8

No changes in this release.

## 0.4.7

No changes in this release.

## 0.4.6

### Patch Changes

- b72f9ad: W4-AUTO-SAVE (D-142): received files from contacts you keep are saved automatically into the Inbox folder, within daily limits and a free-space reserve, with the quarantine mark, `.download` for risky names, never overwriting, and one save per file shared by auto-save, Save and `agentlink_fetch_file`.
- b72f9ad: W4-INBOX, W4-FILES-SAVE: the local app's Inbox page (Needs you, conversations with messages and files inline, approvals as cards with inline Touch ID, All caught up) and "Save to Inbox" for a received file: one Touch ID signs a local `file.save` owner action, and core saves the file into the Inbox folder with its own fetch (local decrypt, no path from the page).
- b72f9ad: W4-LIVE-STATUS (D-143): every `agentlink mcp` process, lease holder or not, keeps one MCP session row (store schema version 10: `mcp_sessions` and `mcp_last_seen`), written when it answers `initialize`, renewed every 15 s (TTL 45 s), stamped on tool calls and deleted on clean exit. The AI app id comes from `clientInfo.name` through one fixed table (else `other`); the name itself is never stored or logged (the redacting logger now drops `clientInfo`). The app host reads live rows only (TTL, this agent, a pid in 2..2^31-1 that answers signal 0), so `GET /api/ui/agents` gains `state`, `lastSeenAt` and per AI app `{app, state, since?, lastSeenAt?}`, and Running no longer comes from the publisher lease. New read `GET /api/ui/events`: a `text/event-stream` of changes only (allowlisted fields, `Last-Event-ID` replay from 64 events, `: ping` every 15 s, 4 streams per page session and 8 in all, 30 min each), behind the same gate as every `/api/ui/` read. The page's switch to the stream is U1-b.
- b72f9ad: W4-PAUSE (D-143 (5)): the owner can pause an agent. Store schema version 11 adds `agent_pause` (one row while paused). `POST /api/ui/agents/pause` `{generation}` is a route kind of its own (no presence, nothing signed, only the pause row written); `POST /api/ui/agents/resume` is a presence route that signs the new local owner action `agent.resume` `{agent}` (600 s, nonce single use; refused with `not_paused` before the gesture when not paused), and core deletes the row in the same store write that records the nonce. While paused (and when the pause row cannot be read: fail closed) the sending and fetching tools answer `rejected` / `AGENT_PAUSED` before any effect and keep no idempotency result; core refuses sync, catch-up, subscriptions, sends, file fetches, terms, proofs and card updates with `agent_paused`; the outbox publishes nothing (queued rows wait); the background loop keeps the lease and idles, closing its subscription within one 5 s check; the app host's pairing passes skip the agent. `agentlink_status` and `agentlink_inbox` answer from the store, and status adds the paused line. `GET /api/ui/agents` and the events stream show `paused`. No MCP tool or CLI command pauses or resumes; the tool surface is unchanged.

## 0.4.5

No changes in this release.

## 0.4.4

### Patch Changes

- c3e523c: U3-d: create an agent and rename one from the local app, and name your agent at first run (D-138, 08 §1, 04 §2.5.1, §2.8). New local owner actions `agent.label`, `app.connect` and `app.disconnect` (schemas; `params.agent` must be the body's `agent`, 600 s, never in an envelope). Core applies `agent.label` (label in its own restricted form, else `label_invalid`), stores it sealed with its nonce row in the new `local_owner_actions` table (store schema 7, a forward migration) and re-verifies it on every load. `POST /api/ui/agents {label}` creates a keychain agent in a folder named from the label and signs its first card, first policy and first label with one Touch ID, all or nothing; `POST /api/ui/agents/label {name, label}` renames the open agent with Touch ID; `GET /api/ui/agents/label-check` checks a label first. First run `begin`/`finish` also take `{label}` and never write an AI app config. The open agent is now named by its verified label (or its folder name), never by the unsigned label in config.json.
- 3307e7d: U3-h: the local app has an agent switcher in the top bar and an Agents page. The switcher shows the open agent, the AI app it works from and whether it is running, and switches to another agent with no Touch ID. The Agents page lists every agent with its AI apps (or "Not connected to an AI app"), its contacts and Switch, Rename, Connect and Remove, plus Add agent. Rename, Add and Remove ask for the owner's presence; their routes arrive with U3-d and U3-e, and until then the sheets say plainly that nothing was changed.
- e469067: U3-i: the AI apps page of the local app (b11 §30, 08 §1). One card per detected AI app with a state read from the app's own settings (Connected to {agent}, Connected to another agent, Not connected, Running, Quit {app} first), the exact AgentLink entry shown before Touch ID, then apply, move to another agent, or disconnect, with manual steps as a fallback. The Agents page, the switcher and Start here now show each agent's AI app by name (the list holds app ids). Shared wire samples for the AI apps routes in `@4thtech-io/types/ui-contract/apps`.
- 276b400: Join from an invite link (U3-invite, 08 §4, 06 §8, b11 §33): `agentlink join '<invite link>'` checks the invite on this computer and opens the AgentLink app with it waiting; after setup (or at once when AgentLink is already set up) the app asks "Accept {name}'s invite?" and accepts only with Touch ID (or the backup code). When the app is already open, `join` hands the invite to it with one local request. A bad or incomplete link gets one fixed line and exit code 2, and the link is never printed, logged or saved.
- 4802f9a: U3-j: Start here v2 on Home (b11 §27): seven steps (Protect, Name, Connect your AI app, Invite, Say hello, See the reply, Recovery kit), the agent's AI app, and a path to a second agent of your own.
- b2f3aa0: U3-map: the Agents page has a Map view, "Live connections". Your agents are boxes with their AI app, the open agent's contacts sit on the right in a fixed two-column layout sorted by activity, and a line shows who exchanged something in the last 24 hours. A short dash travels the line while a message or file is moving, and the row says "Sending" or "Receiving". Names and words only: no message content and no hover preview. Clicking a box or line opens that conversation in Messages.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

### Minor Changes

- b3b8782: Add credits by QR on the Gnosis test network, and Withdraw credits, in the local UI (M1-11c-a4c, D-122, D-123). New owner actions `credits.deposit` and `credits.withdraw` (strict params, 600 s lifetime). Core adds a read of where funds can be sent (`proofs.receiveOptions()`), `proofs.addReceivedFunds(signed)` and `proofs.withdrawCredits(signed)`: the agent's own `deposit` or `withdraw` in direct mode, signed by its KeyStore, only after a fresh owner-signed action, keeping a 0.01 xDAI gas reserve, Chiado only, never a mainnet; a withdrawal goes to the agent's own account only. The local UI server adds `GET /api/ui/proofs/top-up` and the presence-gated `POST /api/ui/proofs/top-up` and `POST /api/ui/proofs/withdraw`. The CLI wires direct mode per testnet.

## 0.2.0

### Minor Changes

- 27437fc: Owner-operation prepare helpers for the local UI (M1-11r-b, D-118). `OwnerActions.preparePolicyEdit(patch, options)` builds the unsigned `policy.set` body: the complete 06 §3 document from the verified policy (or the defaults) with a typed patch merged over it, at the version above the KeyStore mark and the stored row; it refuses a strict-schema violation, a stale base version and any edit while the policy fails closed, and signs delivery receipts on from an older default as `false` unless the owner keeps them (D-109). `prepareContactCheck`, `prepareContactRename` and `prepareContactRemove` build the unsigned `contact.*` bodies. `buildOwnerActionBody` is the pure, byte-exact builder (JCS; reproduces the owner-action signing vectors). Nothing here signs: the server signs after presence. `ContactBook.currentPairingDigest` recomputes the pairing digest for `contact.check`. Types: `policyPatchSchema` and `PolicyPatch`.
- 70e362b: You can ask a contact to confirm delivery of a message with proof, and when a contact asks you, your agent confirms only after you say yes (M1-33d, D-109).
- 1d10f83: Owner-signed own storage and recovery-kit export (M1-9i-a, D-115). `@4thtech-io/types` adds the `storage.set`, `storage.remove` and `backup.export` owner actions with strict params (L(op) = 600 s), `STORAGE_PROVIDERS`, `BACKUP_KIT_CONTENTS` and `isCanonicalS3Endpoint`. `@4thtech-io/core` applies them (nonce row and the one `own_storage` row in one transaction, then the KeyStore `storage-mark`), adds `ownStorage.load()` (`none`, `ready` or `broken`, re-verified on every load, never by expiry), the `OwnStorageKeys` interface and the `storage-mark` codec, and the `brokenOwnStorageAdapter` stub: a broken own storage makes a stored file send `needs_setup` `storage_broken`, never the drop. Store schema version 5 adds `own_storage`; `@4thtech-io/node` migrates SQLite stores to it.

### Patch Changes

- 52c8fe8: M1-33a (D-109): delivery receipts are off by default. `@4thtech-io/types`: the 06 §3 default `receipts.autoDelivered` is `false`; a `ContactRule` may carry `receipts: {autoDelivered}` (strict) with or without `proofs`, and needs at least one of the two. `@4thtech-io/core`: an automatic DELIVERED receipt uses the record signer's contact rule when that contact is paired and not blocked or revoked, else the global value; under failing rules none is signed. OPENED, ACCEPTED and REJECTED are unchanged. `@4thtech-io/core` also adds `receiptsOnFromOlderDefault` and `recordReceiptsKept` on `OwnerActions` and the `receiptsKept` client option (a `ReceiptsKeptMark`). `@4thtech-io/node`: the receipts-kept marker as the keychain item `<agentId>:receipts-kept`, on `AgentStore.receiptsKept`. `@4thtech-io/agentlink`: the rules review lists a contact's delivery-receipt rule; a policy signed earlier keeps its value until the owner next signs their rules, which then asks "Keep delivery receipts on?" and turns them off unless the owner types y (a yes is remembered); until then `agentlink doctor` shows the older-default line.
- de8696b: The ProofStatus tool-result shape (`proofStatusShape`) now also accepts `receiptRequested` and `receiptRequestNotAdded` (both `true` only) and `advanced: { chain }`, as 06 §2.4 describes (M1-33d-c).
- e7aeadf: The shared ProofStatus shape now matches real `agentlink_notarize` and `agentlink_get_proof` results and 06 §2.4 (M1-33d-d): the proof network only under `advanced.chain` (no top-level `chain`); `txHash` and the fee split optional on every status; `agentAddress` and `topUpUrl` allowed on `needs_credits` only; `explorerUrl` and `verifyUrl` removed. A proof that asks for a delivery receipt now says so in a `receiptRequested: true` result field, which the tool output schema lists.
- 0f13f71: refresh-link (M1-7f-3; 04 §4, 07 §5.2). New `requestFileLink({envelopeId, fileIndex})` sends a `request` envelope `{kind: "refresh-link", envelopeId, fileIndex}` to the contact that sent a stored file; after each processing pass (`syncInbox`, the live loop) the sender's core answers from its own storage with a `file` envelope carrying the file's entry with a fresh presigned link that never outlives the file's `expiresAt`, and the recipient's core moves that link into its receiver row, so `fetchFile` works again. Only the contact the file was sent to gets an answer; the drop and inline files are not refreshable. `fetchFile` now uses the receiver row's link. The `refresh-link` request body in `@4thtech-io/types` names the file by `fileIndex` instead of `ciphertextSha256` (a request is shown in the inbox, 06 §2.1).

## 0.1.2

### Patch Changes

- 50340cb: M1-4d: `verifyProofPack(pack, {chains})` checks a proof pack (07 §8) against `getRecord` on the pack's supported chain and the shipped Notary: record ID, struct hash, signer, kind, envelope hash and commitment; the signature (canonical ECDSA, else ERC-1271 `isValidSignature`); a disclosed recipient; receipts from `RecordState`; and a disclosed content key in the 07 §8 order (G-46) with the D-86 kind check. A top-level `verdict` (`verified`, `record_only`, `failed`) and `finality` (`finalized`, else `latest`). Strict parsing (256 KiB cap, strict JSON, the types schema); fixed failure codes and messages (`PROOF_PACK_FAILURES`, `PROOF_CONTENT_FAILURES`, `proofFailureMessage`); `recordKindForPayload`. `@4thtech-io/types`: `isRecordSignature` takes any `0x` + even-hex signature (04 §2.4.1 clarified: the canonical ECDSA form is required only on the EOA recovery path, as in the Notary's SignatureChecker).
- 2e6b70e: M1-4d-d-b: the agent card's proof of possession (04 §2.9, D-102). `TAGS.cardPop` (`agentlink/card-pop/v1`), `verifyCardPop`, `verifyCardPossession` and `cardPopSnapshot` are in the crypto main entry; the raw-key `signCardPop` is in the restricted `@4thtech-io/crypto/keystore` entry. `KeyStore.signCardPop(card)` signs only the store's own card at its current key epoch and refuses anything else with one fixed error; implemented by `MemoryKeyStore` and the keychain KeyStore (and its facade). The `handshake` and `handshake-ack` bodies take an optional `cardPop`, and `card-update` optional `cardAgentSig` and `cardPop`, together or not at all. The core makes `cardPop` with every own card (init, so also `owner add-agent`, and rotation once the KeyStore is at the new epoch; a card stored before this change gets one on first use), sends it in `handshake` and `handshake-ack`, verifies a received pair in `handshake`, `handshake-ack` and `card-update` (a present signature that does not verify drops the whole body), and stores a contact's verified pair. `proofSigner(from)` returns the signer block with the pair for the upcoming `exportProofPack` (M1-7g); the core does not yet send `card-update` itself. `verifyProofPack` uses the crypto check instead of its own composition (no behaviour change).
- c5b21ee: M1-4d-d: proof packs may carry the signer card's proof of possession, `signer.cardAgentSig` (agent EVM key, EIP-712 over the card) and `signer.cardPop` (BIP-340 by the card's `agentNostr` over `taggedHash("agentlink/card-pop/v1", sha256(JCS(card)))`), together and only with `agentCard` (else `malformed_pack`). `verifyProofPack` checks both after the card checks: either one that does not verify over this exact card fails the pack with `card_pop_invalid`; with both valid and an ECDSA signer, content that passes every step is `verified` and so is the verdict. A card without them, or a contract-account signer, keeps the content `unattributed` with `card_pop_missing`, which replaces `sender_attribution_pending`.
- 49eb7be: M1-7g-b (D-107): recipient-side proof-pack export. `@4thtech-io/types`: the strict `proof` body schema accepts the signed `record` (05 §3.1 JSON form) and its `signature` (1 to 4 096 bytes), present together or not at all. `@4thtech-io/core`: every `proof` body the core sends carries the signed Record and signature; the recipient runs the 04 §3.4 receive checks 1–5 before storing them (a mismatch drops the whole body, `proof_mismatch`), keeps a body whose chain read failed pending and checks it again at later syncs (at most 256 bodies, 7 days, then `proof_unchecked`), and `exportProofPack` builds the recipient's own pack (recipient and salt only with `includeRecipient`; `RECORD_UNAVAILABLE` for an older sender's body). `ProofKit` now also takes `computeRecordId` and `verifyProofPack` from `@4thtech-io/chain`.

## 0.1.1

### Patch Changes

- 58df129: M1-9za: owner commands `contacts rename` and `contacts remove`, signed as the new owner actions `contact.rename` and `contact.remove`; `contacts` lists each contact's ID.

## 0.1.0

### Minor Changes

- 1feb21c: **Breaking (unreleased envelope format): key commitment and CEK-derived wraps (G-46, D-66).** The payload AEAD no longer uses the content key (CEK) as its key. `encKey` (`agentlink/v1/payload-key`) and a 32-byte key commitment `kc` (`agentlink/v1/payload-commit`) are derived from the CEK with HKDF-SHA256, and `aead` is now exactly `{alg: "A256GCM-KC", iv, kc, ct}`. The parser and `@agentlink/types`' `aeadSchema` refuse the earlier `A256GCM` form and any `kc` that is not exactly 32 bytes. `decryptPayload` compares `kc` in constant time before AES-GCM and reports a mismatch as the same `open_failed` as a failed tag. The new `checkKeyCommitment(envelope, cek)` lets the core tell the two apart. `wrapCek` is now deterministic: each entry's ephemeral X25519 key is derived from the CEK, the envelope id and the recipient key (`agentlink/v1/cek-eph`) and passed to `@hpke/core` as an imported key pair, never through `DeriveKeyPair`. The new `checkWrap(pk, id, cek, entry)` recomputes one entry from a public key and the CEK and compares it byte for byte. Derived keys are wiped after use. New exports: `checkWrap`, `checkKeyCommitment`, `KEY_COMMITMENT_LENGTH`, `PAYLOAD_KEY_LABEL`, `PAYLOAD_COMMIT_LABEL` and `CEK_EPH_LABEL`. The worst-case envelope grows from 24 509 to 24 563 bytes, still under the 24 576-byte limit.
- 39b1d8c: Add the `terms` schema of 04 §3.4 with the D-74 canonical form: every key always present (`price: null` when none), `parties` in ascending byte order, the character rule on a pinned UCD 15.0.0 table (`refusedCategory15`; Cc, Cf, Zl, Zp, Co, Cs and Cn refused, and NFC) with the Unicode 15 runtime probe (`isTermsRuntimeSupported`, `UNSUPPORTED_RUNTIME`), the D-74 size limits (`TERMS_LIMITS`), currencies by grammar or `USDC`/`USDT`/`XDAI`, and a checked `note`. `TermsInput` (`termsInputSchema`, `parseTermsInput`, `termsInputJsonSchema`, `termsFromInput`) and the pure negotiation-chain reducer (`receiveTerms`, `recordSentTerms`, `nextTermsLink`, `checkSendAccept`, `negotiationKey`, `EMPTY_NEGOTIATION`). In `@agentlink/crypto`: `termsHash` (sha256 of the JCS form, bare hex) and `verifyTermsHash`. **BREAKING:** `offer`, `accept` and `reject` bodies and the commitment approval context now require strict canonical `terms`, and the terms tools' approval `args.terms` must be a strict `TermsInput`; the body `note` is at most 500 code points of canonical text; `hasControlOrFormat` (summaries, `nextStep`) now uses the UCD 15.0.0 table; `isUtcTimestamp` moved from the proof module to the encodings module (same export name).
- 427592d: Add the per-path decoders of 04 §2.4.1: `decodeAtPath` decodes a value by its schema path (never by field name) and returns its bytes, or null for any non-canonical form; `equalAtPaths` compares two encoded values as bytes, each decoded by its own path; `ENCODING_PATHS` and `isEncodingPath` list the table. **BREAKING:** the `files[].inline` cap is now the spec's 12 288 bytes of ALF1 ciphertext (16 384 base64url characters, 04 §3.1.1), so `MAX_INLINE_CIPHERTEXT_BYTES` is 12 288 and `MAX_INLINE_FILE_BYTES` (inline plaintext) is 12 255; a longer inline value is rejected.
- e6a146d: Add the protocol constants and strict schemas for messages, message contents, owner-signed actions, agent cards and invites; anything malformed or not in its exact canonical form is rejected.
- a71148b: Add the strict policy schema with the exact default settings and per-contact proof rules, exact USD amount handling, the approval details for each tool, the proof pack and proof status formats, the common tool-result shape, and the timing limits for owner actions and approvals.
- 7470286: Pairing bodies carry the safety-code fields: the invite adds `cardAgentSig` and `codeCommit`, the `handshake` adds `cardAgentSig`, `codeNonce`, `codeCommit` and `inviterCardHash`, and the `handshake-ack` adds `handshakeHash`, `codeReveal`, the inviter's `card` and `cardSig`, and its `relays`. All are required. A relay list carried with a card now needs 2 to 16 relays.
- 667dc38: Add the `approval.decideBatch` owner action: one owner signature over 2 to 20 approval decisions, each exactly an `approval.decide`, in strictly ascending `approvalId` byte order with no duplicates; anything else is rejected, never sorted. Adds the batch item bounds, its maximum lifetime and the 600-second local expiry as constants, and the `approval` envelope now carries a batch.
- 9722c8a: Add the `contact.check` owner action (G-28): the owner's signed statement that they compared the safety code with a contact, binding exactly the contact's agent ID and the pairing's transcript digest, each in its one canonical encoding; any other spelling, an unknown key or another op's params is rejected, never normalised. Adds it to `OWNER_ACTION_OPS` and the owner-action union, with a typed signed wrapper.
- 66e997c: Add `ApprovalService.read(approvalId)` and `ApprovalService.countPending()` in `@agentlink/core` (M1-7e-3): one approval's state for its own stored action, with the stored owner decision and cancel re-verified against the recomputed action digest before the status cache is read (`pending`, `approved`, `denied`, `cancelled`, `expired`, `used`, `void`, or `unknown` with `not_found` or `invalid` for a row that does not verify), and the number of approvals waiting for the owner. The result never carries the owner signature, the decision payload, the action or the summary, and reading never changes a row. `OwnerActions.readApproval` backs it. In `@agentlink/types`, a `pending_approval` result no longer requires `url` (06 §2.5: none in M1a), and `getApprovalResultSchema` accepts `used: true` on an `expired` approval.
- a1465a6: Wire `agentlink_get_approval` and the `pendingApprovals` count of `agentlink_status` to the core approval read (M1-9c-b). Every request from an unknown sender now carries its sender code from core (`RequestEntry.senderCode`, and the code on an inbox request item): the short form, or the extended form when two unknown senders share the short form (04 §2.9). `agentlink requests` shows it. `@agentlink/types` adds `toolResultCommonSchema`, the one rule set for the common tool-result fields.

### Patch Changes

- d8228d2: The pinned UCD 15.0.0 character table behind the `terms` character rule (`refusedCategory15`) is now generated from the vendored, SHA-256-pinned UCD file `DerivedGeneralCategory.txt` instead of the interpreter's Unicode data (D-74, D-77). Its content is unchanged: no code point is categorised differently. Only the generated file's provenance comment changes.
- 810e746: Download URLs in file entries now need a lower-case host and a port between 1 and 65535, as relay URLs already do. The package tests now run in Node, Chromium, Firefox, WebKit and Cloudflare Workers.
