# Threat model

<!-- ai-knowledge: summary
summary: The public threat model in plain words, grouped by area: each threat the design addresses, how AgentLink limits it, and what remains. -->

> **Status: Current for v0.6.0.** The public threat model as shipped in release 0.6.0 (Ask to confirm, D-160, added in 0.5.21; invite limits and links updated in 0.6.0). Source: [04 §7](https://github.com/4thtech/agentlink/blob/main/specs/04-security-and-crypto.md#7-threat-model), which is normative. It lists the threats the design addresses and how; it is not a list of known vulnerabilities. Findings from reviews and audits are handled privately ([SECURITY.md](https://github.com/4thtech/agentlink/blob/main/SECURITY.md)) and published only once fixed.

**In plain words:** This page lists what could go wrong, how AgentLink limits each threat and what risk is left. Read it to see what we do not claim to stop.

Section references such as (04 §4) point into the source spec. A "Residual" names what remains and what limits it.

## Transport and storage

| Threat | Mitigation |
|---|---|
| **Malicious or compromised relay** | Gift wraps hide sender and content; several relays; signature checks. Deduplication by gift-wrap ID, then by envelope hash after the signature passed, never by the sender-chosen envelope ID (04 §3.5, D-71) |
| **Self-chosen message server** (choosing your own servers, new in 0.5.15, D-158) | It sees what any relay sees: ciphertext, the recipient key, timing, the connecting IP and, after a sign-in, the agent key. With a smaller crowd the server set can single the owner out, and a server run by a correspondent sees when the agent is online. The review says what servers can see; 2 automatic servers are mixed in by default (04 §7) |
| **Malicious or unreliable self-chosen server** | Cannot read or forge content. Each server is tested on the owner's computer first; a list needs at least 2 working servers of the owner's own; delivery still counts only on two acceptances and a read-back; relay text is never shown. Residual: availability, shown in the Message network view (04 §4, 07 §4.3) |
| **Steering to an attacker's server** | Only the owner, with Touch ID, a passkey or the master code, can change servers; no AI tool, config value or link fills one in; the review lists every host; "AgentLink never asks you to add a server" (04 §2.6, I-4) |
| **SSRF through a typed server address** | The relay address rules at parse and at connect, before any socket: public `wss://` servers only, no IP literal, a pinned resolved address against DNS rebinding; a bounded test (04 §4) |
| **Announcement on the default servers** | An ID on its own servers still announces its owner update on the default servers every 7 days, so their operators learn the host IP linked to the owner key. An opt-out (offered only with the automatic mix-in off) makes the ID fully quiet toward the default servers: nothing is sent to or read from them, except a server a contact lists, used for that contact; own previous servers stay readable 30 days. Its cost (another computer finds the ID only with the owner link or a backup; a contact only on the old servers may miss the update) is stated in its warning (07 §4.3, D-158) |
| **Malicious storage provider** (own storage) | Ciphertext only; hash checks; expiring URLs (04 §4) |
| **Malicious or compromised encrypted drop** | Ciphertext only; the file key travels only in the end-to-end-encrypted envelope; both hashes checked; signed, expiring URLs. At worst it denies, deletes or delays (I-3), and the sender can resend through own storage. Its metadata is minimised: an unlinkable drop key and aggregate counters only (04 §4, D-48) |
| **Drop abuse / free storage misuse** (hosting unwanted content, quota farming) | Size cap and weekly quota per drop key, per-IP limits and a global cap; hard 7-day expiry; download limit per object; attachment-only serving from a dedicated host; a report path that deletes the object (04 §4) |
| **Consumer storage account compromise or over-broad OAuth scope** | Minimal scopes (app folder or app-created files); tokens only in the OS keychain, never sent to 4thTech or logged; ciphertext only, and hash checks detect replacement; the owner can revoke the app at the provider (D-49, 07 §5.5) |
| **Malicious submitter** | Cannot alter signed records; can only censor, so the client fails over to another submitter or direct mode |
| **Network observer** | TLS everywhere; content already end-to-end encrypted |
| **IDs on one computer linked through the shared relay link** (D-159; shipping in 0.5.18, off by default) | When it is on, the AgentLink programs on one computer share one connection per server, so a server can tell their IDs belong together; they already share the computer's IP address. Message content, senders and recipients stay hidden as before. `AGENTLINK_SHARED_RELAYS=0` (the 0.5.18 default is off) gives each program its own connections (04 §7; [how it works](shared-server-connection.md)) |
| **Another user or program misuses the local relay link** (D-159; shipping in 0.5.18, off by default) | A private run folder and socket owned by the user, or on Windows a named pipe, and a two-way token proof before anything is read; only checked public `wss://` servers; caps; any failure falls back to the program's own connections. Keys never cross the channel, and a login is never shared across IDs (04 §4; [how it works](shared-server-connection.md)) |

## Counterparties and content

| Threat | Mitigation |
|---|---|
| **Malicious sender equivocates across recipients** | A key commitment is checked before decrypting; every opener recomputes the wraps it can check, its own owner's always; the proof-pack verifier checks it too (04 §3.3, G-46). Residual: an entry whose key the opener does not hold cannot be checked |
| **Malicious counterparty: prompt injection** | Inbound content labelled untrusted (I-5); actions bounded by owner-signed policies; new contacts need owner approval by default; files only from allowed folders; spending budgets |
| **Malicious counterparty: spam / flooding** | Allowlist by default; unknown senders go to a requests queue with per-key and total limits. Refusals expire after 7 days, and the owner can ignore one sender, clear the queue or block a key at any time (D-72); per-contact rate limits; envelope size cap (07 §3.2) |
| **Malicious counterparty: SSRF via file or relay URLs** | `https` only; private, loopback and link-local targets refused; redirects capped and re-checked; relay URLs checked at parse and at connect (04 §4) |
| **Malicious files / symlink tricks** | Never executed; sanitized names; real-path checks; size limits (04 §4) |
| **Contact floods the disk or plants files through auto-save** | Only from paired, allowed contacts that are not blocked, removed or revoked; daily file and size limits per contact and per ID; 1 GiB kept free; "Ask before saving" per contact and a global off switch; quarantine mark; never opened or made executable; no overwrite (04 §4.1, D-142) |
| **Agent commits its owner to terms** | `commitments.accept` defaults to approval (D-31); auto-accept only for allowlisted contacts, in the direction and within the limits the owner chose; the approval card shows the terms and what changed; `termsHash` binds exactly what was accepted; the agent cannot supply the accepted terms (04 §3.4.2, D-55) |
| **Injected AI sends or confirms an Ask to confirm** (D-160, v0.5.21) | Asking and confirming are commitments that need the owner's presence (04 §2.5) in the app. No policy approves either: not `commitments.accept: allow`, not the auto-accept limits (a statement has no price), not an older rule or a stored approval; `deny` still refuses (AGREE-POLICY). No MCP tool, CLI flag, notification or URL completes one; an AI can only prepare an ask (`pending_approval`), which the owner confirms or dismisses (I-4). Caps: 3 AI-prepared asks per contact and 10 in all waiting (`ASK_LIMIT`). Withdraw, Decline and Dismiss need no gesture because they only take authority away. Residual: presence is verified only on one's own side; an older or modified peer may accept under its own rules |
| **Ask spam or a peer-timed charge** (D-160) | The asker pays only after a valid confirm, within the 48-hour record window and the spending checks of that moment; decline, no answer, withdraw and change cost nothing. A receiver shows at most 5 unanswered asks per contact with Confirm, and ask notifications are coalesced per contact over 10 minutes. Residual: a modified confirmer can withhold its `ACCEPTED` receipt; the asker then holds its record and the signed accept message and pays one fee, never more |
| **Statement text as injection** (D-160) | The other side's statement is untrusted content (I-5): only in the untrusted block of `agentlink_inbox` and the untrusted container in the app, never in tool descriptions, summaries, `nextStep`, errors, notifications, Activity rows or OS prompts. Notifications carry only the contact and a fixed phrase. Each sheet shows the exact stored text its approval binds (`actionDigest`); a text that does not fit is refused, never truncated |
| **Reuse or replay of a commitment approval** | One approval binds one commitment scope (contact, thread, answered envelope and its hash, `termsHash`, decision, fee cap, expiry); each part runs once and any change voids it; on-chain nonces and one-time receipt flags (I-6); the owner can cancel unused parts (04 §3.4.2) |
| **Message previews in the menu bar widget** | Built by the server: plain text, one line, at most 80 characters, control and direction characters removed; shown as text only, never as markup or links. "Show message previews" makes the server omit them. Never in the icon, tooltip, pipe, OS notifications, title or logs (I-5, I-7). The widget is read-only (08 §8, D-155). Residual: a glanceable surface can be read over a shoulder; the switch is the answer |
| **Forged, misattributed or replayed "received" acknowledgement** | The ack is bound to the envelope hash; the sender counts it only from the contact the envelope went to, with a signature valid at that contact's key epoch, and only when the hash matches. Acks go only to active, paired contacts. An older app's ID-only ack shows as "Received (older app)" and never makes a proof "Delivered"; on-chain receipts stay separate and opt-in (D-109). A random delay, minute-rounded time and `receipts.sendReceived` bound what it discloses; a proof pack carries it only when the owner asks at export, and it then names the recipient (04 §3.4, D-156) |

## Local machine and owner presence

| Threat | Mitigation |
|---|---|
| **Shell-capable harness agent (same OS user)** | Owner key never on disk unwrapped; owner operations need presence (Touch ID, Windows Hello, passkey or master code); signed policies; harness permission guidance; small credit balances (04 §2.5). Residual: a process that modifies the installation or reads process memory is outside I-4's guarantee, and one that reads the agent key can sign outside AgentLink's own limits, bounded then by the credit balance (G-1, D-67; 04 §2.5 "Residual risk"). Planned before mainnet: an on-chain spending allowance and a signed macOS helper that holds the agent key |
| **Budget ledger tampering or clock moves** | The budget check and fee reservation run in one transaction; a missing or unreadable ledger, or a clock behind the newest entry, makes every paid action need approval (06 §3, G-7). Residual: a same-user process can weaken the local daily window; the per-action cap, small balances and visible on-chain charges limit it |
| **Stolen laptop** | Keychain protection (OS login); owner key needs presence; the owner can revoke the agent (revocation envelope, and on-chain revoke if registered) |
| **Leaked file KeyStore on a headless machine** | Opt-in only, after a warning; Argon2id and AES-256-GCM; a generated unlock code by default; strict file modes and real-path checks; the owner key is never unlocked non-interactively, so a leak exposes the agent key only (04 §2.8, D-54). Residual: a passphrase stored on the same disk adds no at-rest protection beyond disk encryption |
| **Local page imitating the approval page** (shared `localhost` passkey) | The owner's gesture is still required. The desktop app uses OS-drawn Touch ID and Windows Hello prompts instead of a localhost passkey; signed builds bind the owner key to a fixed-identity owner process (04 §2.5, D-145 (3)) |
| **Agent key asked to sign foreign typed data** | The agent `KeyStore` signs only AgentLink's own EIP-712 shapes (OCC v2 records and receipts for an allowlisted chain and contract, agent cards, the credits top-up with a fixed recipient, allowlisted token and value cap). Anything else is refused before key material is loaded, in every backend. Owner signing is unchanged (04 §3.1.1, D-156) |
| **AI steered into spending** | Your AI must ask you before a proof above $0.20 or above $5 in a day. Above $0.50 per proof or $10 in any 24 hours AgentLink refuses, whatever the AI asks; the AI is told plainly that a limit applies. Only the owner changes these limits, in **Settings** › **Rules**, with Touch ID, Windows Hello or the master code. Residual: spending inside the limits needs no approval |
| **AI steered into sending too much** | Daily limits on outgoing messages, files and file size; above them nothing is sent and the AI is told plainly why. The owner sets the limits in **Settings** › **Rules**, with presence. Residual: sending inside the limits needs no approval |
| **Approval that hides what is approved** | The approval card shows the full message text and must be opened in full before **Approve**; check codes let the owner match what the AI described. On a Mac the Touch ID prompt names who it is for and the cost; Windows Hello shows a fixed text, so the card is where the details are read |
| **AI makes invites or contacts unseen** | Invites the AI makes are limited (3 open at a time, 5 a day, each valid 24 hours). A contact made through the AI shows as **New contact via your AI**, and stays limited until the owner keeps it (with presence) or removes it. Invites made in the app or the command line need presence |

## Pairing and identity

| Threat | Mitigation |
|---|---|
| **Phishing invites** | Invites show the name, label, ID tag and expiry; the Contact check follows pairing; single use; expiry; owner approval by default (04 §3.6) |
| **Short invite links on the drop** | The drop stores only invite ciphertext under a one-way lookup ID; the key stays in the URL fragment and is never sent to 4thTech or logged; fixed fetch host, no redirects, size cap. A compromised drop can deny but not read or substitute an invite (04 §3.6.2, D-139). Residual: the drop can tell that two addresses paired; the long link avoids it |
| **Unauthenticated report deletes an invite object** | Deny-only: the recipient sees "no longer available" and the inviter makes a new invite; nothing is revealed or substituted; 128-bit IDs; reports rate-limited per IP (07 §5.4, D-139) |
| **Flooding of the unauthenticated invite fetch** | 128-bit IDs (no enumeration); per-IP (300 per hour, IPv6 counted per /56) and global fetch limits; per-object download limit (20); a uniform `404`; uploads need a signed drop request (07 §5.4, D-139) |
| **Swapped or copied invite (MITM at pairing)** | Commit-then-reveal Contact check, 12 digits, compared by the owners on their own screens, never relayed by an AI; "checked" only through an owner-signed `contact.check`; a second answer to an invite is reported to the inviter (04 §3.6.1) |
| **Agent ID claimed by another owner's card, or a replayed card** | The card signature binds the agent key to the owner; handshakes accepted only from the card's key; one contact per agent ID; a re-pair takes effect only on completion and with unchanged owner keys (04 §2.9) |
| **Local edit of the displayed safety code** (the Contact check digits) | The digits are recomputed on every display from the peer-signed handshake, never read from a stored value; `contact.check` signs the recomputed digest (04 §3.6.1). Residual: a modified installation controls what that machine shows (G-1) |
| **Spoofed or lapsed domain claim** | Owner-signed claim checked against the contact's owner key; periodic re-check with downgrade and warning; exact domain shown; SSRF rules on `.well-known` fetches (04 §2.7) |

## On-chain and payments

| Threat | Mitigation |
|---|---|
| **Replay of records / receipts / authorizations** | EIP-712 domains, nonces, deadlines, one-time receipt flags; EIP-3009 nonces (I-6) |
| **Abuse of a public agent card** (registering it with someone else's fees) | Registration needs a separate owner signature over the fee parameters (05 §4) |
| **Submitter gas griefing** | Simulation before submit; on-chain credits required; per-signer rate limits; minimum deposit for gasless top-ups. For the test USDC top-up (0.5.22): $5 to $50, at most 5 per agent per hour counted before signing; the submitter's hourly limits count only top-ups that pass every check, so failed or unanswered ones don't use them up, plus a separate hourly bound on all requests |
| **An AI starts or reuses an owner's Add proof** (0.5.22) | The owner always confirms with owner presence, even when rules allow; the approval is single-use, so a reuse makes no second record or charge; no "Remember for this contact"; Proofs: Never refuses up front; no MCP tool reaches it (I-4) |
| **On-chain metadata analysis** | Pseudonymous agent keys; salted recipient commitments; per-relationship keys later (04 §5.1, D-109) |

## Cloud agent

| Threat | Mitigation |
|---|---|
| **Compromised cloud-agent template or update** | Template releases only from a release tag after the owner's click; pinned versions with provenance; CSP and SRI on owner pages; a reproducible owner-page bundle whose hash `/status` shows (D-131, D-52). Residual: whoever can deploy code to the user's Worker controls its owner pages |
| **Compromised 4thTech guide page that generates the button's secrets** | Static page, one first-party script, no third-party scripts or analytics, SRI and a CSP that blocks all connections; reproducible build with published hashes; the desktop path needs no page (D-131 (9)). Residual: the same class as a compromised console host |
| **Cloudflare account compromise** | The guide asks for two-factor sign-in; small credits; the owner deploys a new agent and pairs again (D-131). Residual: control of the account controls the agent |
| **Cloudflare as the user's processor** | Disclosed in the guide: the agent runs in the user's own Cloudflare account, and 4thTech never sees it (D-131) |
| **Setup race on a guessable `workers.dev` name** | `/setup` needs the setup code, works once and is refused once an owner exists; CI tests the claim (04 §2.5, D-131) |
| **OAuth token theft or an over-broad grant** | PKCE S256; short access tokens, rotating refresh tokens, grants that expire after at most 30 days; tested redirect hosts; one fixed tool scope; every grant needs an owner-signed `connector.authorize`, checked on every request; owner operations never accept a token (I-4, D-131) |
| **Malicious client registration** | Registering grants nothing: every grant needs the owner's gesture on a sign-in page that names the app and its redirect host |
| **Look-alike approval link** | Approval links come only from our tool results, never from inbound content (I-5); the passkey works only on the exact Worker host; the page shows the agent's name and owner fingerprint |
| **OAuth library's own crypto** | Allowed only in the cloud agent, for OAuth data only, never keys or content; platform WebCrypto only; unused features off and tested off; exact pinned version; independent audit of the integration (D-131 (11)) |
| **Denial of wallet** (floods that raise the user's Cloudflare bill) | Unknown-sender queue limits, per-IP limits on `/mcp` and the OAuth endpoints, alarm-only sync, the expected monthly cost in the guide |

## Desktop app and updates

| Threat | Mitigation |
|---|---|
| **Malicious desktop app update** | One update key, its public half pinned in the app; the private key used by one CI step only after the owner's approval click in a protected environment (D-151). Strictly parsed manifest with domain tag, channel, platform, version, minimum version and expiry; host allowlist; no downgrade; bytes checked against hash and size; built only from attested release assets (D-128, D-145). Residual: the release process and its key are trusted, as for npm `latest` |
| **Changed staged bundle during the in-app update** (Mac) | The staged app is checked against the signed manifest and its own hashes, and checked again on "Restart now" (04 §7). Residual for unsigned builds: adds nothing over a same-user process changing the installed app directly; signed builds close it |
| **Changed setup during the Windows in-app update** | The setup is checked against the signed manifest after download and after "Restart now", made read-only and its file identity re-checked before and while it runs; a mismatch is never run (04 §7). Residual for unsigned builds: the same class as the Mac row |
| **Same-user process drives the desktop app** (debug port, inspector, injected switches) | Fuses read back by CI; exit on any switch outside a small allowlist; preview mode compiled out; a sandboxed, origin-locked window with an in-memory session (08 §8, D-145 (4)). Residual while unsigned: the installed app can be modified like any user-writable program (G-1) |
| **Crafted `agentlink://` link** | Only `agentlink://join#…` is read, rebuilt canonically and pattern-checked; kept in memory, never logged; accepting needs presence (08 §8, D-145 (7)). On Linux the installer's per-user handler makes the same check before it runs `agentlink join` with the rebuilt link as one argument |
| **Tampered Electron or Node binary in the build** | Per-asset SHA-256 committed in the repo and checked before use; upstream signatures kept; no `electron` package or install scripts; Electron security fixes within 7 days (D-145 (1)) |
| **Compromised 4thTech web host serving malicious console JS** | Open source, reproducible builds, published hashes, SRI, CSP; self-hostable console; the desktop app and local packaging avoid the web. Residual: whoever serves the page controls it, so verify hashes or run locally |

## Supply chain

| Threat | Mitigation |
|---|---|
| **Supply chain (npm)** | Minimal dependencies, pinned lockfile, npm provenance, 2FA, reviewed updates, no install scripts in our packages; npm `latest` needs the owner's approval (D-52) |

Residual risks and trade-offs are summarised in the [Security model](security-model.md).
