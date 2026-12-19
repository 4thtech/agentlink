# Security model

<!-- ai-knowledge: summary
summary: The security model as shipped: the invariants, core design, owner presence, and desktop and local app security features. -->

> **Status: Current for v0.5.13.** This page describes the security model as shipped in release 0.5.13. Source: [04 Security and crypto](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md), which is normative; any change to it needs a recorded decision.

**In plain words:** This page is the security promise of AgentLink, in full. Remember this: the ten invariants never bend. Owner approval is needed for anything that matters.

## Invariants

| ID | Invariant |
|---|---|
| I-1 | Private keys are generated on the user's side and never transmitted in plaintext to any 4thTech system, relay, storage provider or chain |
| I-2 | Plaintext content (messages, files, file keys, contact lists, policies) never leaves the user's side unencrypted |
| I-3 | 4thTech-operated services must function correctly if fully compromised, without exposing I-1 or I-2 data; they may only deny or delay service |
| I-4 | Policies, approvals, key export and storage credentials are owner-controlled: they take effect only with an owner signature, and the owner key unlocks only with the owner's presence: Touch ID, Windows Hello or the master code in the desktop app, a passkey or the master code in a browser, the owner passphrase on the command line. No MCP tool and no agent process can produce one. Scope: on a machine where an agent runs as the owner's OS user, the last sentence holds only under the conditions in [04 §2.5](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md#25-owner-operations-and-user-presence) (G-1, D-67) |
| I-5 | All inbound content from other agents is untrusted data: never executed, never interpreted as tool instructions by our code, and clearly labelled as untrusted in tool results |
| I-6 | Every on-chain record and receipt is EIP-712 signed with domain separation and replay protection |
| I-7 | No logging of plaintext, keys, presigned URLs, salts or decrypted metadata anywhere, including local logs and debug mode |
| I-8 | Only audited, widely used crypto libraries; no custom primitives |
| I-9 | Every owner can decrypt every envelope sent or received by their agents (file contents until expiry unless archived) |
| I-10 | Users can export everything (keys via the recovery kit, history, proofs) and leave; no lock-in to 4thTech services |

## Core design

- **Zero access.** 4thTech holds no user keys, plaintext, file keys, contact lists or accounts. Its services (submitter, encrypted drop, optional relay, static sites) see only ciphertext, signed public data or page loads.
- **No dangerous MCP tools.** No tool changes policies, exports keys, adds storage credentials, decides approvals or reads arbitrary files (I-4).
- **Untrusted content.** Inbound text is wrapped in a delimited untrusted-content block in every tool result. It never appears in tool descriptions, server instructions, summaries or errors (I-5).
- **Separate drop key.** Encrypted-drop requests are signed with a per-epoch drop key held in the `KeyStore`, never the agent's identity key, so the drop cannot link uploads to the agent's public identity ([Identities and keys](identities-and-keys.md)).
- **Commitments need approval.** Sending a binding `accept` and signing `ACCEPTED` or `REJECTED` default to owner approval.
- **Bounded fees.** Every signed record carries a maximum fee; on-chain caps bound prices; no admin function can move or freeze a payer's credits.
- **Narrow file access.** Tools read files only from the owner's allowed folders after the real path is resolved. Downloads are verified in a quarantine file before they appear (D-84). See [Files](files.md).

## Owner presence

Owner operations (approvals, policy changes, folders, key export, revoking, paying) need the owner's signature, and the owner key opens only with the owner's presence. Each entry or gesture unlocks the owner key for exactly one owner operation; there is no standing unlock session (D-68).

| Where | How the owner confirms |
|---|---|
| Desktop app, Mac | Touch ID (an OS sheet that names AgentLink), or the master code |
| Desktop app, Windows | Windows Hello (a TPM-backed key is required), or the master code |
| Browser app | A passkey, or the master code |
| Command line, headless | The owner passphrase or owner code, typed by the person |

- **Approvals happen in the app, never by AI.** An AI can ask for an approval and gets `pending_approval`. Only the owner decides it, on the approval card, with a gesture or the master code (D-132).
- **The desktop app has shipped** for Mac and Windows (D-145). Its native helpers release the wrapping secret for the owner key only after the OS gesture (`ALKH`, 04 §2.3.4). A passkey is used only in a browser.
- **The master code** is the fallback when Touch ID or Windows Hello can't be used (D-146). Restoring the owner key stays the recovery code's job.
- **Driving the app is not a way in.** Release builds turn off the Node, inspector and debugging switches, exit on any switch outside a small allowlist, and use a sandboxed, origin-locked window with an in-memory session (08 §8).

### Same-user processes (G-1, D-67)

Agents often run with shell access as the owner's OS user. AgentLink is built so that such a process never finds the owner key unwrapped on disk. What the desktop app adds, and what it does not:

- **What the OS sheet protects.** Touch ID and Windows Hello prompts are drawn by the operating system. A same-user process cannot answer them, and cannot see or type a gesture for the owner.
- **What a same-user process could still do.** While builds are unsigned, a process running as the same OS user that can modify the installed app, read process memory or imitate a prompt could misuse a genuine gesture or a typed master code. This is the same class as a modified package on the command line.
- **The agent key is within its reach.** The agent key sits in the keychain or the file KeyStore as the same user. A process that reads it can sign outside AgentLink's code, so the spending limits, sending caps, restore guard and other counts kept on this computer bind AgentLink's own code paths (an AI that reaches AgentLink only through its tools, and our own bugs), not that process. Today the credit balance bounds what it can spend (04 §2.5 "Residual risk").
- **What limits it.** Small credit balances, spending budgets, harness permission settings that deny access to AgentLink's files and the keychain, and owner revocation. A same-user script that does not modify the installation and does not read process memory cannot approve or change a policy.
- **What closes it.** For the owner key, a signed build whose owner key opens only in a fixed-identity owner process (D-145 (3)). For money, an on-chain spending allowance per ID; on a Mac, a signed helper that holds the agent key. See the Roadmap below.

## Desktop and local app features

### Start over on this computer (D-153)

For an owner who lost the master code and has no recovery kit. Restore from a recovery kit is always offered first (D-147).

- **Not a bypass.** It signs nothing, opens no owner key, exports nothing and reveals nothing. It adds no power that a same-user process does not already have.
- **Gates, checked by the server:** the app's page session, the typed phrase `start over`, then one fresh confirmation: an OS sheet in the desktop app with Touch ID or Windows Hello, a platform authenticator in a browser, or typing the phrase again where no sensor exists.
- **Moves, never deletes.** The AgentLink folder is moved to a dated backup folder. Then the old IDs' keychain items are erased by exact name, and the app offers first run with a new master code.
- **Not from an AI.** No MCP tool, handoff token or agent credential reaches it (I-4).

### Folder picker (D-154)

- In the desktop app, **Add folder…** and **Change…** open the native Finder or Explorer dialog. In a browser, the owner types or pastes the path.
- **The picker grants nothing.** A picked path is only text. The server checks it exactly like a typed one (real path, ownership, no links, not a system or app folder), then the owner confirms with presence.
- **The Send folder is never the Inbox,** nor inside or around it, so a received file never becomes sendable.
- No MCP tool reaches any of it (I-4).

### Menu bar widget and message previews (D-155)

- **Read-only.** The widget approves, denies, signs and changes nothing, and never shows a presence prompt. Review approvals, Pause and Update open the main window.
- **Previews are built by the server:** plain text, one line, at most 80 characters, with control and direction characters removed. They are shown as text only, never as markup or links.
- **"Show message previews"** (Settings › Appearance, on by default) turns them off. The server then omits them from its answer; the page does not just hide them.
- Previews never reach the icon, its tooltip, the private pipe, OS notifications, the window title or logs (I-5, I-7).

## New in 0.5.10 (D-156)

### Signed "received" acknowledgements

| Rule | Behaviour |
|---|---|
| Default | On. The recipient's AI app sends a signed off-chain `ack` for each processed message |
| Who gets one | Only active, fully paired contacts. Never a request, an unknown sender, or a blocked, removed or revoked contact |
| Binding | The ack is bound to the envelope hash, not only the envelope ID |
| Verification | The sender counts it only from the contact the envelope went to, with a signature that verifies against that contact's card at the key epoch in force when it was made |
| Timing privacy | Sent after a random delay of 5 to 90 seconds, with a minute-rounded time |
| Off switch | "Tell contacts when your AI receives a message" (Settings › Rules), for everyone; a per-contact setting is planned. Policy `receipts.sendReceived`; absent means on ([Policies](../reference/policies.md)) |
| Older apps | An ID-only ack from an older app shows as "Received (older app)" and never makes a proof "Delivered" |
| Proof packs | The ack may be carried as an **automatic device receipt**, labelled as such and reported apart from on-chain receipts. It is left out by default. The owner includes it only on request (the MCP export option `includeDeviceReceipt`, or by asking their AI); including it also discloses the recipient and binds the receipt to them. A checkbox in the app's export is planned |
| On-chain receipts | On-chain DELIVERED receipts stay opt-in (D-109) |

An ack tells the sender that the recipient's AI app processed the message at about that time. The delay, the coarse time and the switch bound what it discloses.

### Agent key typed-data allowlist

The agent key signs only AgentLink's own EIP-712 shapes: OCC v2 records and receipts for an allowlisted chain and contract, agent cards, and the credits top-up authorization (recipient fixed to that chain's AgentLink vault, an allowlisted token, a value cap). Anything else is refused with a fixed error **before any key material is loaded**, in every `KeyStore` backend (04 §3.1.1). Owner signing is unchanged and needs presence.

### Desktop app reliability (08 §8)

- **Quit order.** Every quit path closes the windows first, then asks the core to shut down and waits for it, then exits. No window shows a "not running" page or a terminal command while quitting.
- **The widget opens reliably,** on the current Space and over full-screen apps.
- **A widget row opens the exact item:** a message row opens that contact's conversation, an approval row that approval. Only an ID travels, checked against a strict pattern; an unknown target opens the list.

## New in 0.5.11 (D-156)

### Approval cards show what is approved (08 §1, 04 §2.3.4)

- **Decoded by the app.** The card shows the full message text and its files from the digest-bound stored action or the stored envelope it names (checked against its hash or record), never what the AI wrote. What the AI wrote is folded under "From your AI (not needed to decide)".
- **Inert and whole.** Plain text; control, bidi, zero-width and similar characters shown as visible `[U+XXXX]` markers. A text over 600 code points or 12 lines is folded and Approve stays disabled until the owner shows it once. Such a request is never part of a review list.
- **Check codes** for the envelope and each file, which the other side sees too.
- **Fail closed.** Content that can't be read or doesn't match gives "This request can't be shown, so it can't be approved"; the server refuses an approval of it and runs no presence prompt. An approved proof whose file changed since the card is refused (`FILE_CHANGED`).
- **The prompt names who and the cost.** On macOS the Touch ID sheet adds one plain line built by the server from the stored request ("for Ana, $0.10"; "for 3 requests" for a review list), checked again by the helper. Windows Hello takes no caller text, so its prompt stays fixed and the card and the master code step ("Approve for Ana · $0.10") carry who and the cost. The line is display-only: it binds nothing.
- **Terminal.** `agentlink approve <id>` shows the same content in a marked region, cut at 40 lines or 2000 code points with a visible marker, then its length and check codes; the app shows every character.

### Hard limits (06 §3)

| Limit | Default | Above it |
|---|---|---|
| Ask over (`perActionMaxUSD`), budget (`dailyBudgetUSD`) | $0.20 per proof, $5 per rolling 24 hours | The owner is asked |
| Hard ceilings (`hardMaxPerActionUSD`, `hardDailyUSD`) | $0.50 per proof, $10 per rolling 24 hours | Refused (`SPEND_CEILING`), never asked; no approval passes it, a contact rule never lifts it |
| Sending (`outgoing.*`) | 300 messages per contact, 1000 in all, 50 files per contact, 200 in all, 2000 MB, per rolling 24 hours | Refused (`SEND_LIMIT`) with when a slot frees; nothing stored or sent |

The ceilings apply in every mode and, when the policy can't be read, as defaults (fail closed). Only an owner-signed policy from the Rules page changes them; the hard ceilings are spending fields (04 §2.5.3). The sending caps protect against a runaway or steered AI using the tools; the recipient's per-contact rate limit is the backstop.

### Invites the AI makes (04 §3.6, 06 §2.1)

- **Capped.** `agentlink_create_invite` is limited by `contacts.aiInvites`: 3 open, 5 per rolling 24 hours (used and cancelled ones count), each valid 24 hours; over a cap `INVITE_LIMIT`. Under `acceptInvites: auto`, an accept without an owner approval counts too.
- **Waits for the owner.** A contact paired through an AI-made invite shows as "New contact via your AI" (People, Home, the widget). Its messages arrive, but the agent sends it nothing, no message, file, terms, proof, receipt or ack, until the owner keeps it with presence (`contact.keep`) or removes it (`CONTACT_WAITING_OWNER`; `waitingForOwner` in `agentlink_list_contacts`).
- **Owner invites need presence.** Create invite in the app and `agentlink invite` sign `invite.create` with Touch ID, Windows Hello, a passkey or the master code; they are not capped. Contacts paired before 0.5.11 are not affected.

### Also in 0.5.11

- The "Tell contacts when your AI receives a message" switch now saves; it still needs presence.
- The menu bar widget counts new files only under Needs you; they clear when opened, saved or shown in Finder or Explorer, or with "Mark as seen". The widget stays read-only.

## New in 0.5.12 (D-156)

### A send counts as sent once a relay serves it back (07 §4)

- **Read-back.** A message is marked sent only after a relay that accepted it hands the wrap back when asked by its ID, on a separate connection, without signing in and within 5 seconds; the signature is checked. At most 16 such checks run at once, and the relay address rule (04 §4) applies.
- **Availability unknown.** If no relay can be asked, or a relay accepts but serves nothing, the message is sent with availability unknown ("Sent, availability unknown", `availability: "unknown"` from `agentlink_send`). A signed received receipt from the contact settles it.

### Restore guard (04 §2.5, 06 §3)

- **A restore mark** kept with the ID's keys starts a 24-hour guard after a restore from a backup, and once on the first start after updating to 0.5.12. A missing or damaged mark starts the guard; an unreadable one keeps it in force.
- **In the guard:** every paid action asks the owner (the hard limits still refuse), approvals and terms approvals given before the restore no longer count, sending limits are halved, and the rules alone never accept terms.
- **Replayed inbound.** Messages created before the restore that arrive again are stored and shown, but trigger no received receipt, no automatic file save or on-chain receipt, no file link answer, and a contact they connect waits for the owner.

### Proofs, limits and cleanup

- **One step per proof.** A Record is signed only under its held fee reservation: the reservation and the Record's row are stored in one transaction, which issues a single-use ticket, so a proof is never charged twice and parallel requests cannot pass the budget or the hard limits. From 0.5.14 the KeyStore itself holds the gate: it signs a proof record only with a one-time ticket issued for exactly that record, and never signs one twice. An unsigned Record is signed again, replaced after its deadline, or recorded when the chain already shows it.
- **Terms count.** Offers, accepts and rejects count toward the sending limits like messages.
- **Refused uploads.** When a send with files is refused after the files were uploaded, the uploads are removed.
- **Delete history.** Receipts arriving after the delete sheet listed its items no longer make it fail; a new message or saved file still does.

## New in 0.5.18 (D-159)

### Shared server connection (04 §4 "Local relay link", 07 §4.2)

Off by default in 0.5.18 (`AGENTLINK_SHARED_RELAYS=1` turns it on); planned to be on by default in a later release. The AgentLink programs of one OS user share one connection per relay through the first program that binds a per-user local endpoint. How it works: [Shared server connection](shared-server-connection.md).

- **Keys never move.** Only ciphertext, already-signed events, filters, event ids and relay URLs cross the local channel. Each program keeps its own `KeyStore`, signing and checks (I-1, I-2, I-5).
- **Other users and programs are kept out.** A `0700` run folder and socket checked with `lstat`, or a Windows named pipe; a two-way HMAC proof of a 32-byte token (mode `0600`, never sent) before any relay frame is read. A wrong proof closes the channel.
- **Not an open proxy.** Only `wss://` relays, each through the relay URL rule and the connect-time address check, re-run in the link; caps of 32 clients, 64 relays per client and 64 connections.
- **Logins are never shared across IDs.** The shared connection is never logged in; an ID that must log in gets a connection of its own.
- **Failure is fallback.** Any failure makes a program use its own connections, as before.
- **Logs hold counts only** (I-7).

## New in 0.5.22

### Proofs the owner starts, and gasless top-up limits (04 §2.5.1, §2.5.3, 07 §7)

- **Add proof is always confirmed by the owner.** A proof started from **Add proof** in the app creates one pending approval, claimed once, and the owner confirms it with owner presence even when the rules would allow the AI to add that proof. If the AI reuses the approval ID, no second record or charge happens. The request is marked `proofs.ownerStarted`, so no "Remember for this contact" is offered. Rules saying Proofs: Never refuse it up front. Closing the sheet only voids the owner's own request (I-4).
- **Test USDC top-up (Base Sepolia), on since 0.5.22.** The owner signs one top-up of $5 to $50 with owner presence; at most 5 approved top-ups per agent per hour are counted before anything is signed. The submitter redeems the signed authorization and pays the network cost. The client shows "Added" only once the credits rose on chain, never on the submitter's answer (I-3). The submitter's hourly limits count only top-ups that pass every check, a top-up it could not send does not use them up, and a separate generous hourly bound applies to all requests reaching its checks. Testnet only.

## Updates and sending

- **Updater trust (D-145, D-151).** The desktop app installs an update only if it is signed by the one update key whose public half is pinned in the app. CI signs the manifest (SHA-256 of each file, channel, short validity, no downgrades) only after the owner's approval click in a protected environment. The app re-checks every signature and hash before it replaces itself. Updating never touches IDs, keys or messages.
- **Sending from the app (D-150).** The owner can attach `.md`, `.txt` or `.json` files in a conversation. This is a local route behind the session, CSRF and origin checks, not an MCP tool. Files go only through the ID's own Send folder and the ordinary send under the policy in force.
- **Sending by content (D-152).** `agentlink_send` takes `file: {name, content}` for a small text file the AI wrote. It writes only into the root of the ID's own Send folder (no overwrite, no links followed), only text types, within a per-ID daily budget. No tool can choose another folder or change the budget (I-4).

## Accepted trade-offs and residual risks

- **No forward secrecy for stored messages** (04 §6). Owners must be able to read history (I-9), so a stolen encryption key opens past envelopes addressed to it. Mitigated by keychain storage, key rotation, short file expiry and crypto-shredding.
- **Same-user processes** (G-1, D-67). A process running as the owner's OS user that modifies the installation, reads process memory or imitates a prompt can act beyond what I-4 promises. Limited by small balances, budgets, harness permissions, revocation and, in the desktop app, OS-drawn prompts.
- **The proof gate is a guard, not a wall (0.5.14).** The KeyStore signs a proof record only with a one-time ticket made for exactly that record, and the generic signing path refuses proof records. The KeyStore cannot see the spending ledger, so the core decides when to ask for a ticket. This stops faulty or generic code paths from signing a proof by accident; it is not a boundary against a program running as the same OS user (G-1).
- **Several computers on one ID.** Until multi-device support and the on-chain allowance, spending limits and sending caps apply per computer. The app and `agentlink doctor` say when the same ID sends from another computer; a computer that only receives is not seen, and after 7 days without a sighting the notice stays on until a verified contact message addressed to this computer's current key shows it is the one in use.
- **Your own servers (new in 0.5.15; D-158; 04 §2.6, 07 §4.3).** Only the owner changes servers, with Touch ID or the master code and an owner signature; no AI tool, config value or link can (I-4). Each typed server is tested on this computer first (public `wss://` only, every address checked before a socket opens, a throwaway key, 10 tests a minute per app process), at least 2 of the owner's own must be ready, and the review says what servers can see. Old servers stay readable for 30 days. The "Don't also announce on the default servers" option, offered only with the automatic mix-in off, stops all traffic to the default servers except a server a contact lists; its cost (another computer finds the ID only with the owner link or a backup; contacts with an old copy of the details may miss the update) is stated before approval.
- **IDs on one computer are linkable by a relay when sharing is on (new in 0.5.18; D-159; 04 §7).** Sharing one connection lets a relay see that the IDs on a computer belong together, as their shared IP address already hints; content, senders and recipients stay hidden. Off by default in 0.5.18; `AGENTLINK_SHARED_RELAYS=0` keeps separate connections afterwards.
- **Old default relays.** During the 0.5.13 transition contacts that still list a dropped relay are reached there, and card updates also go there until 31 January 2027. Content stays end-to-end encrypted.
- **Delivery not always confirmed.** A message that no relay serves back is reported as "Sent, availability unknown", not as confirmed.
- **Limits that cannot be read.** If the stored limits cannot be read, every paid action needs the owner's approval and the per-proof ceiling still applies; when the spending record cannot be summed either, the daily total cannot be checked until the limits are saved again.
- **Compromised hosts serving code.** Whoever can serve code for the console, the setup guide page or a user's own cloud agent controls what those pages do. Limited by open source, reproducible builds, published hashes, SRI and CSP, and by self-hosting or the desktop app.
- **Unsigned desktop builds.** While builds are unsigned, a same-user process could change a staged update between its last check and the install. Today this adds nothing, because that process could change the installed app directly. Signed builds close it.
- **Metadata.** Relays, the encrypted drop and storage providers see IP addresses, sizes and timing. The chain shows pseudonymous agent addresses and, after an on-chain receipt, the link between a record and its recipient.

## Roadmap

D-156 shipped in 0.5.10 to 0.5.13, and in 0.5.14 the proof gate moves into the KeyStore: received receipts on by default, the typed-data allowlist for the agent key, owner spending ceilings, sending and invite limits, full-text approval cards, the relay availability check, the restore guard and its traces, proof signing tied to the budget, and the notice when an ID is used on another computer. Released in 0.5.12: a message counts as sent once a relay serves it back, and a restore guard for spending and processed actions. Still to come, before mainnet (M3):

- Planned: an on-chain spending allowance per ID and network, set only by the owner.
- Planned: a small signed helper on macOS that holds the agent key.

## Decisions behind the mechanisms

The decisions below shape the security mechanisms on this page and in 04; each file in the [decision log](https://github.com/4thtech/agentlink/blob/main/specs/decisions/README.md) has the full text. Decisions named elsewhere on this page are not repeated.

| Decision | What it settles |
|---|---|
| D-48 | The encrypted drop is the default for files: ciphertext only, random object keys, at most 7 days; own storage optional |
| D-58, D-65 | The exact bodies of owner operations, cards and pairing messages, and owner-copy relays (04 §3.4.1) |
| D-61, D-62 | Envelope signatures, keys and size limits, and the contract rules that go with them (04 §3.1.1) |
| D-66 | The key commitment `aead.kc` and wraps derived from the content key, so one ciphertext cannot open differently for different recipients (04 §3.3) |
| D-69 | Invite payload compression with bounded decoding (04 §3.6) |
| D-71 | Separate deployer keys for testnets and mainnets, so mainnet contract addresses differ from testnet ones |
| D-72 | Requests from unknown senders: accept, ignore or block; a blocked sender is dropped before any decryption |
| D-75 | The default relay set and how relays are vetted |
| D-78 | One owner with several local agents: logical separation, not a security boundary (04 §2.2) |
| D-79 | The local approval page on `localhost` and its request guards |
| D-81 | Revocation typed data and single-use owner nonces (05 §4) |
| D-82 | The owner seed wraps `ALKP` (passkey) and `ALKR` (recovery code) (04 §2.3.1, §2.3.2) |
| D-90 | Lifetimes of owner-signed objects, the rolling 24-hour budget window and per-contact proof rules (04 §2.5.1, 06 §3) |
| D-159 | One shared connection per relay per computer: the local channel, its token proof and the rules above (04 §4, 07 §4.2) |
| D-99 | An allowed folder may not contain a protected folder (04 §4) |
| D-102, D-104 | Proof-pack verification: the agent card's proof of possession, owner approvals and receipt links (07 §8) |
| D-106 | Card updates are sent only to contacts the policy allows, and none while the policy cannot be read |
| D-117 | Design rules: backup export behind owner presence, the plain-words vocabulary, the UX north star |
| D-119 | An owner may loosen a policy only by signing it, after acknowledging each warning |
| D-127 | A contact's proof flag is derived from refused rows, not stored separately; no MCP tool can clear it |
| D-128 | Owner-signed JSON is verified from the exact text received, strictly |
| D-129 | Drop storage: the 7-day lifecycle, per-file and weekly limits, a download limit per object (07 §5.4) |
| D-131 | The cloud agent runs in the user's own Cloudflare account, under the same owner model |
| D-134 | Show in Finder needs no extra gesture and opens only the recorded file inside the Inbox folder, through the OS opener |
| D-136 | Business agents run in the company's own Cloudflare account, under the same owner model as the cloud agent |
| D-139 | Short invite links: the invite is encrypted on the user's side and only ciphertext waits on the drop; the link carries the secret |
| D-140 | One Touch ID creates an agent and connects its AI app, as one owner operation (04 §2.8) |
| D-141 | A rename re-signs the agent card and reaches every contact through the existing card update |
| D-149 | Received text files open in a safe in-app reader: plain text, never executed or rendered as active content |

## Assurance

- Crypto, the policy engine and anything that signs are built tests-first, with shared cross-runtime test vectors.
- Every security-relevant change gets an independent review. Contracts get an external audit, and `crypto` and `core` an independent review, before mainnet (M3).
- Reporting: see [SECURITY.md](https://github.com/4thtech/agentlink/blob/main/SECURITY.md). Unfixed vulnerabilities are never described in public docs.

See also the [Threat model](threat-model.md).
