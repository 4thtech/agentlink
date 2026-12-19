# @4thtech-io/transport-nostr

## 0.6.0

### Patch Changes

- @4thtech-io/crypto@0.6.0
  - @4thtech-io/log@0.6.0
  - @4thtech-io/types@0.6.0

## 0.5.23

### Patch Changes

- @4thtech-io/crypto@0.5.23
  - @4thtech-io/log@0.5.23
  - @4thtech-io/types@0.5.23

## 0.5.22

### Patch Changes

- @4thtech-io/crypto@0.5.22
  - @4thtech-io/log@0.5.22
  - @4thtech-io/types@0.5.22

## 0.5.21

### Patch Changes

- @4thtech-io/crypto@0.5.21
  - @4thtech-io/log@0.5.21
  - @4thtech-io/types@0.5.21

## 0.5.20

### Patch Changes

- @4thtech-io/crypto@0.5.20
  - @4thtech-io/log@0.5.20
  - @4thtech-io/types@0.5.20

## 0.5.19

### Patch Changes

- @4thtech-io/crypto@0.5.19
  - @4thtech-io/log@0.5.19
  - @4thtech-io/types@0.5.19

## 0.5.18

### Patch Changes

- @4thtech-io/crypto@0.5.18
  - @4thtech-io/log@0.5.18
  - @4thtech-io/types@0.5.18

## 0.5.17

### Patch Changes

- ee0bfdf: AgentLink now uses nostr.data.haus instead of offchain.pub as one of its automatic message servers, because offchain.pub refuses extra connections from one computer. You'll see "Update your contact details" once; one click with Touch ID or your master code (RELAY-DEFAULTS-SWAP-2).
- @4thtech-io/crypto@0.5.17
  - @4thtech-io/log@0.5.17
  - @4thtech-io/types@0.5.17

## 0.5.16

### Patch Changes

- @4thtech-io/crypto@0.5.16
  - @4thtech-io/log@0.5.16
  - @4thtech-io/types@0.5.16

## 0.5.15

### Patch Changes

- 043345e: The local app can test a server address before you use it (`POST /api/ui/network/test`, Under the hood only): up to 8 `wss://` addresses, each checked against the server address rules and the public internet only (every DNS answer must be public, then the address is pinned). A tiny test message signed by a one-time key, never your ID's key, must be accepted without a login and read back on a fresh connection, by its id and by the filter AgentLink reads with. Each answers ready, slow, sign-in or refused with a plain reason (not accepted, not kept, unreachable, not allowed, too small, invalid), with sign-in and payment warnings. At most 10 tests a minute, 10 s per server; nothing is saved or signed by your ID.
- 043345e: Message network view fixes: a server's check now asks over the app's own open connection to it when there is one, so a server that allows only a few connections from one computer no longer shows "Can't reach" while it carries your messages. The banner no longer promises an automatic server swap; it counts your own servers, names the old read-only ones apart and says a message counts as sent once 2 servers accept it. The "Automatic" label is a small, static chip.
- Updated dependencies [043345e]
- Updated dependencies [043345e]
  - @4thtech-io/types@0.5.15
  - @4thtech-io/crypto@0.5.15
  - @4thtech-io/log@0.5.15

## 0.5.14

### Patch Changes

- 4a3c0eb: The local app can now show a live view of the message network under the hood: each server's host, whether it answers from this computer, how fast, whether it wants a sign-in or a payment, and how many messages it took and served today (`GET /api/ui/network`, a `network` live event, store version 23 `relay_stats`, counters only). The check runs only while that view is open and only against your own servers. Your own server list is now limited to 2 to 8 servers, as the spec says.
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
  - @4thtech-io/types@0.5.14
  - @4thtech-io/crypto@0.5.14
  - @4thtech-io/log@0.5.14

## 0.5.13

### Patch Changes

- a083919: A contact-details update that only the old servers accepted is no longer treated as delivered: it keeps retrying until one of the contact's current servers accepts it. Other messages are unchanged.
- a083919: Each sent message now keeps how many relays accepted it and how many served it back (store version 20, counts only, no relay addresses). The conversation shows it as "Message network: accepted by 3, available from 2" (a line under the hood only), or "Sent, availability unknown" when nothing could be checked.
- a083919: RELAY-DEFAULTS-SWAP (D-75): the default relays are now offchain.pub, relay.primal.net, relay.snort.social and nostr.bitcoiner.social (nos.lol and nostr.mom are replaced). New agents and new invites list only the new set. For a transition period AgentLink still reads from nos.lol and nostr.mom (`LEGACY_READ_RELAYS`, catch-up and live subscription) so waiting messages and acks arrive; it never publishes to them on its own, and a contact that still lists them in its invite or card is reached on that list.
- Updated dependencies [a083919]
  - @4thtech-io/types@0.5.13
  - @4thtech-io/crypto@0.5.13
  - @4thtech-io/log@0.5.13

## 0.5.12

### Patch Changes

- 8cb862f: SEC-RELAY-READBACK (D-156 (7)): a message counts as sent only once a relay that accepted it hands it back when asked by its id, on a separate connection and without signing in (`RelayPool.checkServed`, bounded to 5 s, at most 16 at once, the relay address rule applies). If no relay can be asked, the message is sent with availability unknown: the outbox row and the envelope record `availability`, `agentlink_send` returns `availability: "unknown"` with `delivery: "sent"`, and the app shows "Sent, availability unknown". A relay that accepts a message but answers an id read empty never confirms it; the outbox keeps the OK and tries the row's other relays, and with none left, or at the give-up time with at least one OK, the message is sent with availability unknown (not delivered only when no relay accepted it). Store schema version 19 adds `outbox.availability` and `envelopes.availability` (nullable; existing rows unchanged).
- Updated dependencies [8cb862f]
  - @4thtech-io/types@0.5.12
  - @4thtech-io/crypto@0.5.12
  - @4thtech-io/log@0.5.12

## 0.5.11

### Patch Changes

- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
  - @4thtech-io/types@0.5.11
  - @4thtech-io/crypto@0.5.11
  - @4thtech-io/log@0.5.11

## 0.5.10

### Patch Changes

- Updated dependencies [8f2035d]
- Updated dependencies [8f2035d]
  - @4thtech-io/crypto@0.5.10
  - @4thtech-io/types@0.5.10
  - @4thtech-io/log@0.5.10

## 0.5.9

### Patch Changes

- Updated dependencies [9dd72fe]
  - @4thtech-io/types@0.5.9
  - @4thtech-io/crypto@0.5.9
  - @4thtech-io/log@0.5.9

## 0.5.8

### Patch Changes

- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [18b26c5]
  - @4thtech-io/types@0.5.8
  - @4thtech-io/log@0.5.8
  - @4thtech-io/crypto@0.5.8

## 0.5.7

### Patch Changes

- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [f45cd5c]
  - @4thtech-io/types@0.5.7
  - @4thtech-io/log@0.5.7
  - @4thtech-io/crypto@0.5.7

## 0.5.6

### Patch Changes

- @4thtech-io/crypto@0.5.6
  - @4thtech-io/log@0.5.6
  - @4thtech-io/types@0.5.6

## 0.5.5

### Patch Changes

- Updated dependencies [ce33902]
  - @4thtech-io/types@0.5.5
  - @4thtech-io/crypto@0.5.5
  - @4thtech-io/log@0.5.5

## 0.5.4

### Patch Changes

- Updated dependencies [5507e7d]
  - @4thtech-io/types@0.5.4
  - @4thtech-io/crypto@0.5.4
  - @4thtech-io/log@0.5.4

## 0.5.3

### Patch Changes

- @4thtech-io/crypto@0.5.3
  - @4thtech-io/log@0.5.3
  - @4thtech-io/types@0.5.3

## 0.5.2

### Patch Changes

- @4thtech-io/crypto@0.5.2
  - @4thtech-io/log@0.5.2
  - @4thtech-io/types@0.5.2

## 0.5.1

### Patch Changes

- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
  - @4thtech-io/crypto@0.5.1
  - @4thtech-io/types@0.5.1
  - @4thtech-io/log@0.5.1

## 0.5.0

### Patch Changes

- @4thtech-io/crypto@0.5.0
  - @4thtech-io/log@0.5.0
  - @4thtech-io/types@0.5.0

## 0.4.15

### Patch Changes

- @4thtech-io/crypto@0.4.15
  - @4thtech-io/log@0.4.15
  - @4thtech-io/types@0.4.15

## 0.4.14

### Patch Changes

- @4thtech-io/crypto@0.4.14
  - @4thtech-io/log@0.4.14
  - @4thtech-io/types@0.4.14

## 0.4.13

### Patch Changes

- @4thtech-io/crypto@0.4.13
  - @4thtech-io/log@0.4.13
  - @4thtech-io/types@0.4.13

## 0.4.12

### Patch Changes

- @4thtech-io/crypto@0.4.12
  - @4thtech-io/log@0.4.12
  - @4thtech-io/types@0.4.12

## 0.4.11

### Patch Changes

- @4thtech-io/crypto@0.4.11
  - @4thtech-io/log@0.4.11
  - @4thtech-io/types@0.4.11

## 0.4.10

### Patch Changes

- @4thtech-io/crypto@0.4.10
  - @4thtech-io/log@0.4.10
  - @4thtech-io/types@0.4.10

## 0.4.9

### Patch Changes

- 8b1eb27: W6-SEND-LATENCY: sending a message and accepting an invite return as soon as 2 relays have the message, instead of waiting up to 10 s for the slowest relay. The other relays still finish in the background and update relay health.
- @4thtech-io/crypto@0.4.9
  - @4thtech-io/log@0.4.9
  - @4thtech-io/types@0.4.9

## 0.4.8

### Patch Changes

- @4thtech-io/crypto@0.4.8
  - @4thtech-io/log@0.4.8
  - @4thtech-io/types@0.4.8

## 0.4.7

### Patch Changes

- @4thtech-io/crypto@0.4.7
  - @4thtech-io/log@0.4.7
  - @4thtech-io/types@0.4.7

## 0.4.6

### Patch Changes

- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
  - @4thtech-io/types@0.4.6
  - @4thtech-io/log@0.4.6
  - @4thtech-io/crypto@0.4.6

## 0.4.5

### Patch Changes

- @4thtech-io/crypto@0.4.5
  - @4thtech-io/log@0.4.5
  - @4thtech-io/types@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [c3e523c]
- Updated dependencies [6d5b6aa]
- Updated dependencies [3307e7d]
- Updated dependencies [e469067]
- Updated dependencies [276b400]
- Updated dependencies [4802f9a]
- Updated dependencies [b2f3aa0]
  - @4thtech-io/types@0.4.4
  - @4thtech-io/crypto@0.4.4
  - @4thtech-io/log@0.4.4

## 0.4.3

### Patch Changes

- @4thtech-io/crypto@0.4.3
  - @4thtech-io/log@0.4.3
  - @4thtech-io/types@0.4.3

## 0.4.2

### Patch Changes

- @4thtech-io/crypto@0.4.2
  - @4thtech-io/log@0.4.2
  - @4thtech-io/types@0.4.2

## 0.4.1

### Patch Changes

- @4thtech-io/crypto@0.4.1
  - @4thtech-io/log@0.4.1
  - @4thtech-io/types@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [662785b]
  - @4thtech-io/crypto@0.4.0
  - @4thtech-io/log@0.4.0
  - @4thtech-io/types@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [b3b8782]
  - @4thtech-io/types@0.3.0
  - @4thtech-io/crypto@0.3.0
  - @4thtech-io/log@0.3.0

## 0.2.0

### Minor Changes

- d311d76: NIP-42 login for several identities on one connection (`RelayPool` `authKeys` takes one `EnvelopeKeys` or a list, one AUTH per identity); the saved page position follows only gift wraps addressed to an own key; the `envelopeSeen` hint and the optional `markSeen('envelope', …)` key on the `envelopeHash` (`0x` + hex), as core's `seen` rows do, instead of the sender-chosen envelope id (M1-5e).
- 529a0f6: Sync now closes a relay-cap gap when another relay of the pass read that second in full: one bounded `ids` query on the capped relay confirms it holds the wraps it hid (at most 64 ids per gap, 16 queries per pass, 1 s each, inside the pass budget). Gaps it cannot close stay in the sync result as before (M2-19).

### Patch Changes

- cb4a63a: Owner approvals, policies and revocations, envelopes, agent cards and proof packs are now checked from the exact text received: text that repeats a field name or spells one with an escape sequence is refused as malformed before the signature is checked (M1-1h-b, D-128). New in `@4thtech-io/crypto`: `parseReceivedJson`, `parseEnvelopeText` and the `plainMemberNames` option of `parseJson`.
- 068d989: Relay hardening: the NIP-11 fetch has its own 3 s and 64 KiB bound, so a hanging relay information server no longer makes a working relay time out for a publish. A closed pool reports `pool_closed` instead of `invalid_url`. Relay health shows the origin only. The outbox reports why a row with fewer than 2 usable relays cannot be sent, and spreads its retries with jitter.
- ec598ee: Sync now reports a second that a relay may hold more messages in than it returns (a gap with the fixed reason `relay_cap`), instead of stepping past it without a word (M1-5d).
- Updated dependencies [9c56860]
- Updated dependencies [27437fc]
- Updated dependencies [cb4a63a]
- Updated dependencies [52c8fe8]
- Updated dependencies [de8696b]
- Updated dependencies [e7aeadf]
- Updated dependencies [70e362b]
- Updated dependencies [3a3837b]
- Updated dependencies [0f13f71]
- Updated dependencies [4be1e27]
- Updated dependencies [1d10f83]
- Updated dependencies [0ece43e]
- Updated dependencies [c6aa21f]
- Updated dependencies [9dbaa44]
  - @4thtech-io/log@0.2.0
  - @4thtech-io/types@0.2.0
  - @4thtech-io/crypto@0.2.0

## 0.1.2

### Patch Changes

- Updated dependencies [dd9650b]
- Updated dependencies [4d7d3e4]
- Updated dependencies [50340cb]
- Updated dependencies [2e6b70e]
- Updated dependencies [c5b21ee]
- Updated dependencies [49eb7be]
  - @4thtech-io/crypto@0.1.2
  - @4thtech-io/types@0.1.2
  - @4thtech-io/log@0.1.2

## 0.1.1

### Patch Changes

- 088b5fd: Live relay subscriptions (M1-9s): `Transport.subscribe` and `AgentLinkClient.subscribeInbox` in the core; the MCP server's background loop receives new messages and handshakes as they reach a relay, with a 5-minute fallback catch-up, and closes the subscription on lease loss and on shutdown.
- Updated dependencies [4dcc340]
- Updated dependencies [af00aaa]
- Updated dependencies [b26ef46]
- Updated dependencies [2a6716d]
- Updated dependencies [e768cd1]
- Updated dependencies [58df129]
  - @agentlink/crypto@0.1.1
  - @agentlink/types@0.1.1
  - @agentlink/log@0.1.1

## 0.1.0

### Minor Changes

- e46e352: Add the NIP-59 gift wrap and unwrap of an envelope (04 §3.5, §3.1.1; 07 §4.1, §4.2). `wrapEnvelope(envelope, recipients, keys)` puts `JCS(envelope)` into an unsigned kind 14 rumor tagged `["agentlink","1"]`, seals it (kind 13) through `EnvelopeKeys.signNostr` and gift-wraps it (kind 1059) once per distinct recipient key (1 to 8) with an ephemeral key from `@agentlink/crypto`, NIP-44 v2 throughout; seal and gift-wrap `created_at` are drawn uniformly from the last 2 days. Envelopes over 24 576 bytes (`ENVELOPE_MAX_BYTES`) are refused before any key is used, and each result carries the gift wrap's event and relay-frame size in bytes. `unwrapGiftWrap(event, keys, {epoch})` fails closed with a `TransportError` unless both signatures verify, the rumor key equals the seal key, the `agentlink` tag is present, the rumor content is at most 24 576 bytes (checked before parsing), the envelope parses strictly and the seal key equals `envelope.from`. New devDependency: `nostr-tools` 2.25.2, for the interop tests only.
- 7355a84: Add the relay pool, publish and outbox delivery (07 §4.2, §4.3). `RelayPool.publish(event, relays)` sends one signed gift wrap to exactly the relays it is given and nowhere else, all attempts in parallel, and reports a fixed reason per relay (`sent` once 2 relays return OK); relay-sent text never reaches a result, a log or an error. Every connect and reconnect resolves the host and refuses the relay unless every answer is globally routable (IPv4 and IPv6 special-purpose blocks, 6to4, Teredo, NAT64, mapped and CGNAT addresses), then hands the connector the checked address, which the NIP-11 fetch uses too. Inbound frames above 131 072 bytes are dropped before they are parsed. NIP-11 `max_message_length` is read, bounded and cached, and a relay that cannot carry the wrap is skipped. NIP-42 AUTH is signed through `EnvelopeKeys.signNostr`, only when a relay asks for it and the caller's `mayAuthenticate(relay)` hook allows it (deny by default). At most 64 connections, idle ones closed after 5 minutes, a relay that does not connect within 10 s skipped for that attempt. `OutboxWorker` republishes the stored wrap of each `outbox` row (never re-wrapping) with backoff of 30 s doubling to 1 h, marks it `sent` at 2 OKs and `not_delivered` after 24 h, and reads and writes rows through an injected `OutboxPersistence` whose status writes are compare-and-set on `pending` (a revoked row is never overwritten); a stored give-up time is capped at created + 24 h. Sockets, DNS and NIP-11 are injected interfaces (`RelayConnector`, `HostResolver`, `Nip11Fetcher`), implemented by `@agentlink/node` and the clients. New dependencies on `@agentlink/types` and `@agentlink/log`.
- 8efcc8e: Add subscribe and sync (07 §4.2, §3.2). `SyncEngine.sync({relays, identities, onEnvelope, budgetMs})` sends `REQ {kinds: [1059], "#p": own keys, since}` to each relay, with `since` = the relay's saved cursor minus 48 h and 300 s (a relay with no cursor: 9 days back), opens each gift wrap and hands the envelope to the caller once however many relays serve it. The cursor is saved only after the relay's end-of-stored-events marker and every event of the pass was handled; a failed or slow relay, or an item the handler returns as `retry`, keeps its cursor. Dedup is by gift-wrap id and a wrap is marked seen only with its processed outcome; an envelope id is recorded only when the handler reports `verified`, and is given to the handler as a hint (`envelopeSeen`), never used to skip an item (an unverified envelope's id is chosen by its sender). The default budget is 3 s and the result is flagged `partial` when any relay did not finish. `SyncEngine.subscribe` keeps the subscription open and reconnects with a 5 s to 5 min backoff. Stored events are read in pages (`limit` 500 with `until`), because a relay may cap what it returns per filter; the cursor moves only after the last page, and an optional `getResume`/`setResume` pair lets a pass cut short continue at its page next time. Frame counts, queued events, newly opened wraps per pass and the in-memory dedup caches are bounded; relay text and event content never reach a log or a result. `seenPruneBefore` gives the seen-set pruning bound (7 days, or the oldest `since` a sync can still ask for). The cursor and the seen-set are an injected `SyncPersistence`; `markSeen` is optional because core writes `seen` in its own transaction (07 §3.2). `RelayPool` gains `connect` (a pinned link that is not idle-closed), `onRelayClose` and `isClosed`.
- 2b46ba4: The outbox stops republishing a wrap once a receiver's sync could no longer find it (G-49, D-71 (5); 07 §3.2, §4.2). `OutboxWorker` now takes give_up_at as the earliest of the stored value, `created_at + 24 h` and the signed wrap's own `created_at + SYNC_LOOKBACK_SECONDS + SYNC_SKEW_SECONDS` (48 h + 300 s), recomputed from `wrap_json` on every pass, and schedules no retry past it. A row that reaches the bound without 2 `OK`s is `not_delivered` (timeout), as before; a wrap dated close to 48 h back therefore gets a short retry window. Revisit in M2.

### Patch Changes

- f805b00: Adds `DEFAULT_RELAYS`, the single source for the default public relay set (nos.lol, relay.primal.net, relay.snort.social and nostr.mom).
- Updated dependencies [1377cb5]
- Updated dependencies [0baa0a5]
- Updated dependencies [7121fa2]
- Updated dependencies [2172526]
- Updated dependencies [9c27388]
- Updated dependencies [32b70f5]
- Updated dependencies [cb7c956]
- Updated dependencies [fecd9a3]
- Updated dependencies [4287032]
- Updated dependencies [1feb21c]
- Updated dependencies [d8228d2]
- Updated dependencies [39b1d8c]
- Updated dependencies [427592d]
- Updated dependencies [e6a146d]
- Updated dependencies [a71148b]
- Updated dependencies [810e746]
- Updated dependencies [7470286]
- Updated dependencies [667dc38]
- Updated dependencies [9722c8a]
- Updated dependencies [66e997c]
- Updated dependencies [e02996f]
- Updated dependencies [a1465a6]
  - @agentlink/log@0.1.0
  - @agentlink/crypto@0.1.0
  - @agentlink/types@0.1.0
