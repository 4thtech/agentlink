# @4thtech-io/core

## 0.6.0

### Patch Changes

- 790a860: Invite links: pasting a used, expired or otherwise unusable link always says so with a next step, and an accept nobody answers stops saying "Connecting". Used invites leave the open list and show as "Used by {name} · {date}" (`GET /api/ui/invites` answers `used`, core `pairing.usedInvites()`); the panel that made a link drops it once it was used. Desktop updates: the app offers a release only after the signed update manifest named it, so the first offer is Update now; a copy that must move to Applications says so, and the download is a quiet link after a failure.
- @4thtech-io/chain@0.6.0
  - @4thtech-io/crypto@0.6.0
  - @4thtech-io/log@0.6.0
  - @4thtech-io/storage@0.6.0
  - @4thtech-io/transport-nostr@0.6.0
  - @4thtech-io/types@0.6.0

## 0.5.23

### Patch Changes

- @4thtech-io/chain@0.5.23
  - @4thtech-io/crypto@0.5.23
  - @4thtech-io/log@0.5.23
  - @4thtech-io/storage@0.5.23
  - @4thtech-io/transport-nostr@0.5.23
  - @4thtech-io/types@0.5.23

## 0.5.22

### Patch Changes

- 15fdae9: Adding credits with Base test USDC, core and app routes (M3-4b-t-T4-c, built switched off): once the gasless top-up is turned on in a later release, the owner can turn test USDC that arrived at the agent's address into credits with one Touch ID, from $5 to $50 at a time and at most 5 times an hour; AgentLink pays the network cost, and "Added" shows only once the credits are seen on chain. While the switch is off (this release), the Base test network stays "coming soon" and nothing changes for users.
- Updated dependencies [15fdae9]
  - @4thtech-io/chain@0.5.22
  - @4thtech-io/crypto@0.5.22
  - @4thtech-io/log@0.5.22
  - @4thtech-io/storage@0.5.22
  - @4thtech-io/transport-nostr@0.5.22
  - @4thtech-io/types@0.5.22

## 0.5.21

### Patch Changes

- @4thtech-io/chain@0.5.21
  - @4thtech-io/crypto@0.5.21
  - @4thtech-io/log@0.5.21
  - @4thtech-io/storage@0.5.21
  - @4thtech-io/transport-nostr@0.5.21
  - @4thtech-io/types@0.5.21

## 0.5.20

### Patch Changes

- @4thtech-io/chain@0.5.20
  - @4thtech-io/crypto@0.5.20
  - @4thtech-io/log@0.5.20
  - @4thtech-io/storage@0.5.20
  - @4thtech-io/transport-nostr@0.5.20
  - @4thtech-io/types@0.5.20

## 0.5.19

### Patch Changes

- @4thtech-io/chain@0.5.19
  - @4thtech-io/crypto@0.5.19
  - @4thtech-io/log@0.5.19
  - @4thtech-io/storage@0.5.19
  - @4thtech-io/transport-nostr@0.5.19
  - @4thtech-io/types@0.5.19

## 0.5.18

### Patch Changes

- @4thtech-io/chain@0.5.18
  - @4thtech-io/crypto@0.5.18
  - @4thtech-io/log@0.5.18
  - @4thtech-io/storage@0.5.18
  - @4thtech-io/transport-nostr@0.5.18
  - @4thtech-io/types@0.5.18

## 0.5.17

### Patch Changes

- Updated dependencies [ee0bfdf]
  - @4thtech-io/transport-nostr@0.5.17
  - @4thtech-io/chain@0.5.17
  - @4thtech-io/crypto@0.5.17
  - @4thtech-io/log@0.5.17
  - @4thtech-io/storage@0.5.17
  - @4thtech-io/types@0.5.17

## 0.5.16

### Patch Changes

- @4thtech-io/chain@0.5.16
  - @4thtech-io/crypto@0.5.16
  - @4thtech-io/log@0.5.16
  - @4thtech-io/storage@0.5.16
  - @4thtech-io/transport-nostr@0.5.16
  - @4thtech-io/types@0.5.16

## 0.5.15

### Patch Changes

- 043345e: Servers that leave an ID's own list stay readable for 30 days, each with its own end (`identity.prev_relays`, at most 16; a change that needs more is refused with `too_many_previous` and the date it fits). Catch-up and the live subscription read the own list, the leaving servers and the legacy relays; only card-updates are published to the leaving servers. The owner card-update is now sent on the owner channel for every new card, to the new list, the leaving servers and the default set, and re-published every 24 h while a leaving server runs, otherwise every 7 days. `identity.announce_default` is stored, restored and exposed for the announce opt-out. Store schema version 24 (M1-7j, D-158).
- 043345e: The owner card-update is a host capability (`ownerCardUpdates`), off by default: the desktop and CLI host turns it on, and a cloud agent's run publishes nothing on its own (M1-7j).
- 043345e: "Don't also announce on the default servers" (NET-ANNOUNCE-OPTOUT, D-158 (7)): a new owner action, `network.announce`, turns it on or off without changing the list, from the local app (`POST /api/ui/network/announce`, owner presence; the OS sheet names the action, and a server-list change now names "Use {n} message servers"). It is refused while the list holds a default or an old default server. With it on, the ID is fully quiet on the default and old default servers: no publish (owner card-update, card-update copies, the legacy fan-out, a leaving server that is a default one), no read, live subscription or probe there, except a server a contact's own card lists; its own previous servers are still read for 30 days. Pending card-update retries stop naming those servers at once and on every sync pass; the clean-up fails closed, and an opt-out that commits while a card-update is built stores nothing. Contacts' messages, handshakes and card-updates still go to each contact's own list; invites carry the card's own list. A list change that brings a default server back clears the opt-out, and a restore from a recovery kit keeps the list and the choice. No AI app or MCP tool can reach it.
- 043345e: Save your own server list in the local app (Advanced › Message network, Under the hood only): `POST /api/ui/network/servers` and `POST /api/ui/network/reset` are owner operations with presence. The app tests every server again on this computer before anything is signed (at least 2 of your own must be ready; slow counts as ready; a server that needs sign-in needs 2 other ready ones), mixes in 2 of AgentLink's automatic servers by default (they count toward the 8), shows the review first (the list with each server's role, the servers that leave and until when they are still read, how many contacts are told, and warnings), then signs exactly one new card with one gesture. A change that would keep more than 16 leaving servers is refused with the date it fits from. Contacts get the new details through the usual card-update, `GET /api/ui/network/progress` shows who has them, and the announce choice is stored with the card (an interrupted change keeps it when it finishes on the next open). Reset is the same path to the automatic servers. No AI app or MCP tool can reach any of it (NET-OWNER-SET, D-158).
- 043345e: Message network view fixes: a server's check now asks over the app's own open connection to it when there is one, so a server that allows only a few connections from one computer no longer shows "Can't reach" while it carries your messages. The banner no longer promises an automatic server swap; it counts your own servers, names the old read-only ones apart and says a message counts as sent once 2 servers accept it. The "Automatic" label is a small, static chip.
- 043345e: The live inbox subscription follows the servers it should read: the background loop compares the subscription's read set with the current one each pass (store reads only) and reopens it when they differ, so turning on "Don't also announce on the default servers" stops reading the old public servers at once, and a leaving server stops being read when its 30 days end (REL-0515 F1).
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
  - @4thtech-io/types@0.5.15
  - @4thtech-io/crypto@0.5.15
  - @4thtech-io/transport-nostr@0.5.15
  - @4thtech-io/chain@0.5.15
  - @4thtech-io/storage@0.5.15
  - @4thtech-io/log@0.5.15

## 0.5.14

### Patch Changes

- 4a3c0eb: The local app can now show a live view of the message network under the hood: each server's host, whether it answers from this computer, how fast, whether it wants a sign-in or a payment, and how many messages it took and served today (`GET /api/ui/network`, a `network` live event, store version 23 `relay_stats`, counters only). The check runs only while that view is open and only against your own servers. Your own server list is now limited to 2 to 8 servers, as the spec says.
- 4a3c0eb: Saving the rules again now recovers every spending record that can't be summed (a clock that was ahead, a record from a later count, an inconsistent entry, a missing record), and Settings › Rules says when that save is needed with a "Save again" button that works with nothing changed (BUDGET-RECOVER). A read error in the up-front check is the plain "save your limits again" refusal.
- 4a3c0eb: A proof asked while the spending record cannot be read is refused up front with plain wording and the way to save the limits again (BUDGET-BROKEN-UX). A card-update whose first pass was not accepted is published again by the next pass (CARD-UPDATE-FAILED-STATE). The "in use on another computer" notice is never dropped by the 200-item cap of Notifications.
- 4a3c0eb: Proofs: the key store itself now guards proof signing. It signs a proof record only with a single-use ticket issued for exactly that record while its fee is set aside, and its general typed-data signer no longer signs proof records (SEC-KEYSTORE-RECORD-GATE).
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
  - @4thtech-io/types@0.5.14
  - @4thtech-io/transport-nostr@0.5.14
  - @4thtech-io/crypto@0.5.14
  - @4thtech-io/chain@0.5.14
  - @4thtech-io/storage@0.5.14
  - @4thtech-io/log@0.5.14

## 0.5.13

### Patch Changes

- a083919: A contact-details update that only the old servers accepted is no longer treated as delivered: it keeps retrying until one of the contact's current servers accepts it. Other messages are unchanged.
- a083919: Each sent message now keeps how many relays accepted it and how many served it back (store version 20, counts only, no relay addresses). The conversation shows it as "Message network: accepted by 3, available from 2" (a line under the hood only), or "Sent, availability unknown" when nothing could be checked.
- a083919: DEVICES-INTERIM-2: the notice that an ID is also in use on another computer now says when that computer was last seen, in the app's notifications and in `agentlink doctor`, and it no longer ends on its own while AgentLink cannot tell whether the other computer stopped.
- a083919: DEVICES-INTERIM: AgentLink notices when the same ID is also in use on another computer and says so in the app's notifications and in `agentlink doctor`: spending limits apply per computer until one ID can be used on several computers. The signal is the ID's own sent copy of a message this computer never wrote, so nothing new is sent to relays or contacts. Each computer gets a random install id, kept with the ID's keys on that computer only (never in a recovery kit, never sent anywhere), and every budget entry records it. Store schema version 20 adds the install id on budget entries and the one-row install state.
- a083919: RELAY-CARD-MIGRATION: an ID whose card still lists a server the default set dropped can move to the current set with one owner approval ("Update your contact details" on Home, or `agentlink owner update-contact-details`). It issues the next card with the updated list; contacts get it through the usual card update, which during the transition is also sent to the old servers. No AI tool can start or approve it. If the owner never does it, nothing breaks: the old servers are still read. `agentlink doctor` mentions it when it applies.
- a083919: RELAY-DEFAULTS-SWAP (D-75): the default relays are now offchain.pub, relay.primal.net, relay.snort.social and nostr.bitcoiner.social (nos.lol and nostr.mom are replaced). New agents and new invites list only the new set. For a transition period AgentLink still reads from nos.lol and nostr.mom (`LEGACY_READ_RELAYS`, catch-up and live subscription) so waiting messages and acks arrive; it never publishes to them on its own, and a contact that still lists them in its invite or card is reached on that list.
- a083919: RESTORE-TRACES (D-156): a restore now leaves a visible trace. The app's activity history lists an entry when an ID was restored from a backup, or when an update started the 24-hour guard, saying that paid actions ask the owner for 24 hours (with the end time while that lasts); the entry itself is not a charge, carries no amount and never counts toward the budget. Messages from the other side that were sent before a restore from a backup and arrive after it carry a quiet "From before the restore" label in the conversation (an update never labels messages). The sync reads the restore time once per batch. Store schema version 20 adds two tables, `budget_restores` and `restore_replays` (new and empty; existing rows unchanged). Only the core writes them; no MCP tool reads, writes or deletes them.
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
  - @4thtech-io/transport-nostr@0.5.13
  - @4thtech-io/types@0.5.13
  - @4thtech-io/chain@0.5.13
  - @4thtech-io/crypto@0.5.13
  - @4thtech-io/log@0.5.13
  - @4thtech-io/storage@0.5.13

## 0.5.12

### Patch Changes

- 8cb862f: Budget: spending limits are evaluated with a transaction-consistent clock; a refusal by the hard limit inside the reserving step is reported as the spending limit.
- 8cb862f: Fix: deleting history no longer fails at random with "What would be deleted changed" when a contact's received receipt (or your own) lands after the delete sheet listed the items or during the 10-second Undo. Receipts are not part of the confirmed list: they still go with the message they name, and a new message or saved file still stops the delete.
- 8cb862f: Proofs: the fee is reserved before a proof is signed, and a signed proof is kept only while its reservation holds; parallel proof requests never go over the spending limits or sign one message twice (SEC-RECORD-ATOMIC).
- 8cb862f: SEC-REFUSED-UPLOAD-CLEANUP: a file send that is refused after its files were stored now deletes them with a few retries, and anything it cannot delete yet is cleaned up on a later pass. The common refusals are checked before anything is stored.
- 8cb862f: SEC-RELAY-READBACK (D-156 (7)): a message counts as sent only once a relay that accepted it hands it back when asked by its id, on a separate connection and without signing in (`RelayPool.checkServed`, bounded to 5 s, at most 16 at once, the relay address rule applies). If no relay can be asked, the message is sent with availability unknown: the outbox row and the envelope record `availability`, `agentlink_send` returns `availability: "unknown"` with `delivery: "sent"`, and the app shows "Sent, availability unknown". A relay that accepts a message but answers an id read empty never confirms it; the outbox keeps the OK and tries the row's other relays, and with none left, or at the give-up time with at least one OK, the message is sent with availability unknown (not delivered only when no relay accepted it). Store schema version 19 adds `outbox.availability` and `envelopes.availability` (nullable; existing rows unchanged).
- 8cb862f: SEC-RESTORE-GUARD (D-156): after an ID is restored from a backup, every paid action asks the owner for 24 hours (the hard spending limits still refuse), the sending limits are halved for those 24 hours, and the rules alone never accept terms. Messages that were sent before the restore and arrive again are stored and shown but trigger nothing automatically: no received receipt, no automatic file save or on-chain receipt, no file link answered, and a contact they connect waits for the owner. The restore time is kept with the ID's keys; if it cannot be read, AgentLink acts as if the ID was just restored. Approvals and terms approvals asked for before the restore no longer count, so the owner is asked again, and the approval card says why in its own words (restored from a backup, or AgentLink updated).
- 8cb862f: SEC-TERMS-CAPS (D-156): offers, accepts and rejects sent through the terms tools now count toward the sending limits, together with messages, and are refused over a limit with the same `SEND_LIMIT` result and words as `agentlink_send`.
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
  - @4thtech-io/storage@0.5.12
  - @4thtech-io/transport-nostr@0.5.12
  - @4thtech-io/types@0.5.12
  - @4thtech-io/chain@0.5.12
  - @4thtech-io/crypto@0.5.12
  - @4thtech-io/log@0.5.12

## 0.5.11

### Patch Changes

- bfbdbf3: SEC-CARD-FULLTEXT: approval cards show exactly what the request is about, decoded by AgentLink from the stored request: the full message text (inert, never cut; a long text is shown once before Approve), its files and 80-bit check codes. A card whose content cannot be shown offers no Approve. The Touch ID prompt on Mac and the master code step name who and the cost. An approved proof whose files changed since the approval is refused (`FILE_CHANGED`).
- bfbdbf3: SEC-HARD-CEILING and SEC-OUTBOUND-CAPS (D-156): hard spending limits for proofs, $0.50 per proof and $10 in any 24 hours by default, above which a proof is refused (`SPEND_CEILING`) and never offered for approval; the "ask me" limit per proof is now $0.20 by default and is always at most the hard limit. Sending limits for what the AI sends with `agentlink_send`: 300 messages to one contact and 1 000 in all, 50 files to one contact, 200 files and 2 000 MB in any 24 hours (`SEND_LIMIT`, with when to try again). Both are on the Rules page and change only with the owner's presence; raising a hard limit goes through the spending confirmation. Rules signed before this version read as these defaults.
- bfbdbf3: SEC-INVITE-CAPS (D-156): invites the AI makes with `agentlink_create_invite` are capped by the owner's policy `contacts.aiInvites` (default at most 3 open, 5 per rolling 24 hours, each for 24 hours; 0 turns them off; absent reads as the defaults), refused with `INVITE_LIMIT` in plain words; owner invites are neither limited nor counted. A contact paired through an AI-made invite waits for the owner (`waitingForOwner`): its messages arrive, but core refuses every outbound message, file, terms message, proof and receipt to it (`contact_waiting_owner`, `CONTACT_WAITING_OWNER`) until the owner keeps it with the new owner action `contact.keep` (local app, presence, `POST /api/ui/contacts/:ref/keep`) or removes it. Store schema version 18 adds `invites.created_by` and `contacts.waiting_owner` (nullable; existing contacts stay kept). People, Home and the widget show "New contact via your AI"; Rules › More rules edits the caps.
- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
  - @4thtech-io/types@0.5.11
  - @4thtech-io/chain@0.5.11
  - @4thtech-io/transport-nostr@0.5.11
  - @4thtech-io/crypto@0.5.11
  - @4thtech-io/log@0.5.11
  - @4thtech-io/storage@0.5.11

## 0.5.10

### Patch Changes

- 8f2035d: SEC-RECEIPTS-DEFAULT (D-156): the signed "received" receipt to active contacts is on by default, under the owner's rule `receipts.sendReceived` (absent reads as on), shown on the Rules page as "Tell contacts when your AI receives a message", with a one-time notice on Home for people who upgraded and a one-time line in `agentlink_status`. Each receipt is published after a random 5–90 s and signs its time rounded down to the minute. The receipt body names the message's content hash as well as its ID; the sender shows "Received by <name>'s app" only for that kind, "Received (older app)" for an older app's receipt, and never shows a message sent with proof as delivered without it. Only keys from the contact's card history count. On request (`includeDeviceReceipt`, off by default), a sender's proof pack carries the contact's receipt in `deviceReceipts` (with the contact's card) together with the recipient opening; the verifier accepts it only when that opening names the card's agent, and reports it as "automatic device receipt" apart from public receipts. Proof packs made with 0.5.10 need 0.5.10 or later to verify; 0.5.10 verifies packs from both versions.
- Updated dependencies [8f2035d]
- Updated dependencies [8f2035d]
  - @4thtech-io/crypto@0.5.10
  - @4thtech-io/types@0.5.10
  - @4thtech-io/chain@0.5.10
  - @4thtech-io/storage@0.5.10
  - @4thtech-io/transport-nostr@0.5.10
  - @4thtech-io/log@0.5.10

## 0.5.9

### Patch Changes

- Updated dependencies [9dd72fe]
  - @4thtech-io/types@0.5.9
  - @4thtech-io/chain@0.5.9
  - @4thtech-io/transport-nostr@0.5.9
  - @4thtech-io/crypto@0.5.9
  - @4thtech-io/log@0.5.9
  - @4thtech-io/storage@0.5.9

## 0.5.8

### Patch Changes

- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [18b26c5]
  - @4thtech-io/types@0.5.8
  - @4thtech-io/log@0.5.8
  - @4thtech-io/crypto@0.5.8
  - @4thtech-io/chain@0.5.8
  - @4thtech-io/transport-nostr@0.5.8
  - @4thtech-io/storage@0.5.8

## 0.5.7

### Patch Changes

- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [f45cd5c]
  - @4thtech-io/types@0.5.7
  - @4thtech-io/log@0.5.7
  - @4thtech-io/crypto@0.5.7
  - @4thtech-io/chain@0.5.7
  - @4thtech-io/transport-nostr@0.5.7
  - @4thtech-io/storage@0.5.7

## 0.5.6

### Patch Changes

- @4thtech-io/chain@0.5.6
  - @4thtech-io/crypto@0.5.6
  - @4thtech-io/log@0.5.6
  - @4thtech-io/storage@0.5.6
  - @4thtech-io/transport-nostr@0.5.6
  - @4thtech-io/types@0.5.6

## 0.5.5

### Patch Changes

- ce33902: FILES-AI-1 (D-152): `agentlink_send` takes `file: {name, content}`, so an AI that wrote a small text file (.md, .markdown, .txt or .json, up to 8 MB) can send it without access to the user's folders. AgentLink saves it into the root of the ID's own Send folder with the Attach writer (never overwriting, never through a link, `notes (2).md` on a clash) and sends the bytes it was given through the ordinary encrypted send. At most 50 files and 64 MB a day per ID; refusals are fixed codes (`FILE_NAME`, `FILE_TYPE`, `FILE_NOT_TEXT`, `FILE_TOO_LARGE`, `FILE_NAME_TAKEN`, `SEND_FOLDER_UNAVAILABLE`, `FILE_BUDGET`). The local store moves to schema version 16 (the budget ledger: times and byte counts only).
- ce33902: P2-TRUNCATED-COUNT: the history plan counts `truncated` after the local-age filter, walking past rows that are old by their date but new on this computer, within a bounded scan.
- ce33902: P2-RETRY-MIN: `outbox.retryNow()` cuts backoffs short at most once every 30 seconds; calls in between are a plain delivery pass, so a flapping relay cannot make rows republish on every reconnect.
- Updated dependencies [ce33902]
  - @4thtech-io/types@0.5.5
  - @4thtech-io/chain@0.5.5
  - @4thtech-io/transport-nostr@0.5.5
  - @4thtech-io/crypto@0.5.5
  - @4thtech-io/log@0.5.5
  - @4thtech-io/storage@0.5.5

## 0.5.4

### Patch Changes

- 5507e7d: MSG-ORDER-1 + OUTBOX-NOW-1: messages of the same second keep their order in a conversation (a local store order breaks the tie), and queued messages go out at once when the relays come back (core `outbox.retryNow()`, called on reconnect).
- Updated dependencies [5507e7d]
  - @4thtech-io/types@0.5.4
  - @4thtech-io/chain@0.5.4
  - @4thtech-io/transport-nostr@0.5.4
  - @4thtech-io/crypto@0.5.4
  - @4thtech-io/log@0.5.4
  - @4thtech-io/storage@0.5.4

## 0.5.3

### Patch Changes

- @4thtech-io/chain@0.5.3
  - @4thtech-io/crypto@0.5.3
  - @4thtech-io/log@0.5.3
  - @4thtech-io/storage@0.5.3
  - @4thtech-io/transport-nostr@0.5.3
  - @4thtech-io/types@0.5.3

## 0.5.2

### Patch Changes

- @4thtech-io/chain@0.5.2
  - @4thtech-io/crypto@0.5.2
  - @4thtech-io/log@0.5.2
  - @4thtech-io/storage@0.5.2
  - @4thtech-io/transport-nostr@0.5.2
  - @4thtech-io/types@0.5.2

## 0.5.1

### Patch Changes

- 5c44229: Files sit in the message they came with; a saved Markdown, code, JSON, patch or text file opens in a safe in-app reader (D-149).
- 5c44229: Pairing and name hardening (REL051-SF2): removed or blocked contacts complete no pairing through invites they should not reach, a second answer to a used invite is listed in Activity, invite labels follow the name rule, staged accepts lapse within 7 days, and the name rule refuses role words and look-alikes of reserved words.
- 5c44229: The app now opens in your browser through a private file only you can read, so other people signed in to the same computer can no longer pick up its one-time link. Local server and owner-step hardening: only your open app keeps it running, a wrong handoff can no longer delay `agentlink join`, two display marks now need the full write checks, more Windows file types that run on double-click are saved with `.download`, and owner steps are refused in more AI apps' terminals (REL051-SF4).
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
  - @4thtech-io/crypto@0.5.1
  - @4thtech-io/types@0.5.1
  - @4thtech-io/chain@0.5.1
  - @4thtech-io/storage@0.5.1
  - @4thtech-io/transport-nostr@0.5.1
  - @4thtech-io/log@0.5.1

## 0.5.0

### Patch Changes

- @4thtech-io/chain@0.5.0
  - @4thtech-io/crypto@0.5.0
  - @4thtech-io/log@0.5.0
  - @4thtech-io/storage@0.5.0
  - @4thtech-io/transport-nostr@0.5.0
  - @4thtech-io/types@0.5.0

## 0.4.15

### Patch Changes

- @4thtech-io/chain@0.4.15
  - @4thtech-io/crypto@0.4.15
  - @4thtech-io/log@0.4.15
  - @4thtech-io/storage@0.4.15
  - @4thtech-io/transport-nostr@0.4.15
  - @4thtech-io/types@0.4.15

## 0.4.14

### Patch Changes

- @4thtech-io/chain@0.4.14
  - @4thtech-io/crypto@0.4.14
  - @4thtech-io/log@0.4.14
  - @4thtech-io/storage@0.4.14
  - @4thtech-io/transport-nostr@0.4.14
  - @4thtech-io/types@0.4.14

## 0.4.13

### Patch Changes

- @4thtech-io/chain@0.4.13
  - @4thtech-io/crypto@0.4.13
  - @4thtech-io/log@0.4.13
  - @4thtech-io/storage@0.4.13
  - @4thtech-io/transport-nostr@0.4.13
  - @4thtech-io/types@0.4.13

## 0.4.12

### Patch Changes

- @4thtech-io/chain@0.4.12
  - @4thtech-io/crypto@0.4.12
  - @4thtech-io/log@0.4.12
  - @4thtech-io/storage@0.4.12
  - @4thtech-io/transport-nostr@0.4.12
  - @4thtech-io/types@0.4.12

## 0.4.11

### Patch Changes

- @4thtech-io/chain@0.4.11
  - @4thtech-io/crypto@0.4.11
  - @4thtech-io/log@0.4.11
  - @4thtech-io/storage@0.4.11
  - @4thtech-io/transport-nostr@0.4.11
  - @4thtech-io/types@0.4.11

## 0.4.10

### Patch Changes

- @4thtech-io/chain@0.4.10
  - @4thtech-io/crypto@0.4.10
  - @4thtech-io/log@0.4.10
  - @4thtech-io/storage@0.4.10
  - @4thtech-io/transport-nostr@0.4.10
  - @4thtech-io/types@0.4.10

## 0.4.9

### Patch Changes

- Updated dependencies [8b1eb27]
  - @4thtech-io/transport-nostr@0.4.9
  - @4thtech-io/chain@0.4.9
  - @4thtech-io/crypto@0.4.9
  - @4thtech-io/log@0.4.9
  - @4thtech-io/storage@0.4.9
  - @4thtech-io/types@0.4.9

## 0.4.8

### Patch Changes

- @4thtech-io/chain@0.4.8
  - @4thtech-io/crypto@0.4.8
  - @4thtech-io/log@0.4.8
  - @4thtech-io/storage@0.4.8
  - @4thtech-io/transport-nostr@0.4.8
  - @4thtech-io/types@0.4.8

## 0.4.7

### Patch Changes

- @4thtech-io/chain@0.4.7
  - @4thtech-io/crypto@0.4.7
  - @4thtech-io/log@0.4.7
  - @4thtech-io/storage@0.4.7
  - @4thtech-io/transport-nostr@0.4.7
  - @4thtech-io/types@0.4.7

## 0.4.6

### Patch Changes

- b72f9ad: W4-AUTO-SAVE (D-142): received files from contacts you keep are saved automatically into the Inbox folder, within daily limits and a free-space reserve, with the quarantine mark, `.download` for risky names, never overwriting, and one save per file shared by auto-save, Save and `agentlink_fetch_file`.
- b72f9ad: W4-INBOX, W4-FILES-SAVE: the local app's Inbox page (Needs you, conversations with messages and files inline, approvals as cards with inline Touch ID, All caught up) and "Save to Inbox" for a received file: one Touch ID signs a local `file.save` owner action, and core saves the file into the Inbox folder with its own fetch (local decrypt, no path from the page).
- b72f9ad: W4-LIVE-STATUS (D-143): every `agentlink mcp` process, lease holder or not, keeps one MCP session row (store schema version 10: `mcp_sessions` and `mcp_last_seen`), written when it answers `initialize`, renewed every 15 s (TTL 45 s), stamped on tool calls and deleted on clean exit. The AI app id comes from `clientInfo.name` through one fixed table (else `other`); the name itself is never stored or logged (the redacting logger now drops `clientInfo`). The app host reads live rows only (TTL, this agent, a pid in 2..2^31-1 that answers signal 0), so `GET /api/ui/agents` gains `state`, `lastSeenAt` and per AI app `{app, state, since?, lastSeenAt?}`, and Running no longer comes from the publisher lease. New read `GET /api/ui/events`: a `text/event-stream` of changes only (allowlisted fields, `Last-Event-ID` replay from 64 events, `: ping` every 15 s, 4 streams per page session and 8 in all, 30 min each), behind the same gate as every `/api/ui/` read. The page's switch to the stream is U1-b.
- b72f9ad: W4-PAUSE (D-143 (5)): the owner can pause an agent. Store schema version 11 adds `agent_pause` (one row while paused). `POST /api/ui/agents/pause` `{generation}` is a route kind of its own (no presence, nothing signed, only the pause row written); `POST /api/ui/agents/resume` is a presence route that signs the new local owner action `agent.resume` `{agent}` (600 s, nonce single use; refused with `not_paused` before the gesture when not paused), and core deletes the row in the same store write that records the nonce. While paused (and when the pause row cannot be read: fail closed) the sending and fetching tools answer `rejected` / `AGENT_PAUSED` before any effect and keep no idempotency result; core refuses sync, catch-up, subscriptions, sends, file fetches, terms, proofs and card updates with `agent_paused`; the outbox publishes nothing (queued rows wait); the background loop keeps the lease and idles, closing its subscription within one 5 s check; the app host's pairing passes skip the agent. `agentlink_status` and `agentlink_inbox` answer from the store, and status adds the paused line. `GET /api/ui/agents` and the events stream show `paused`. No MCP tool or CLI command pauses or resumes; the tool surface is unchanged.
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
  - @4thtech-io/types@0.4.6
  - @4thtech-io/log@0.4.6
  - @4thtech-io/chain@0.4.6
  - @4thtech-io/transport-nostr@0.4.6
  - @4thtech-io/storage@0.4.6
  - @4thtech-io/crypto@0.4.6

## 0.4.5

### Patch Changes

- @4thtech-io/chain@0.4.5
  - @4thtech-io/crypto@0.4.5
  - @4thtech-io/log@0.4.5
  - @4thtech-io/storage@0.4.5
  - @4thtech-io/transport-nostr@0.4.5
  - @4thtech-io/types@0.4.5

## 0.4.4

### Patch Changes

- c3e523c: U3-d: create an agent and rename one from the local app, and name your agent at first run (D-138, 08 §1, 04 §2.5.1, §2.8). New local owner actions `agent.label`, `app.connect` and `app.disconnect` (schemas; `params.agent` must be the body's `agent`, 600 s, never in an envelope). Core applies `agent.label` (label in its own restricted form, else `label_invalid`), stores it sealed with its nonce row in the new `local_owner_actions` table (store schema 7, a forward migration) and re-verifies it on every load. `POST /api/ui/agents {label}` creates a keychain agent in a folder named from the label and signs its first card, first policy and first label with one Touch ID, all or nothing; `POST /api/ui/agents/label {name, label}` renames the open agent with Touch ID; `GET /api/ui/agents/label-check` checks a label first. First run `begin`/`finish` also take `{label}` and never write an AI app config. The open agent is now named by its verified label (or its folder name), never by the unsigned label in config.json.
- 6d5b6aa: U3-e: remove an agent from the app (D-138, 08 §1, 04 §2.5). `POST /api/ui/agents/remove {name, typedLabel, anyway?}` is a new named route kind `remove`: it is refused with `in_use` while any process has the agent open (the shared folder lock), checks the typed label, and with one owner gesture always signs `agent.revoke {reason: "retired"}` for the agent, records it in the owner's revoked list (`~/.agentlink/revoked/<agentId>.json`, re-verified as the signed object), marks the agent `removing`, tells its contacts with owner-signed `revoke` envelopes (bounded wait; `undeliverable` asks before going on), erases its keys through the new KeyStore erase API (`KeyEraseControl` in `@4thtech-io/crypto`, keychain and file backends in `@4thtech-io/node`; never an owner item) and deletes its folder, inside the exclusive folder lock. `backup restore` refuses an agent that is in the revoked list.
- 0af8fb0: U3-f: connect, move and disconnect AI apps from the local app (D-138; 08 §1, 04 §2.5, §2.5.1, 06 §7). `GET /api/ui/apps` lists the detected AI apps and the agent each one runs (entry-only; also on the first-run page, before an owner exists) and whether Claude Desktop runs; `GET /api/ui/apps/preview?app=&agent=` shows the exact `agentlink` entry change and its `changeId`; `POST /api/ui/apps/apply` and `/disconnect {changeId}` sign `app.connect` / `app.disconnect` with Touch ID, recompute the change after the gesture (refused with `changed` on any difference, the file's device and inode included), and only then write. Core prepares and applies both ops (stored with their nonce row, one record per app). The CLI passes its harness code in as the one writer (`LocalUiOptions.aiApps`): fixed paths and fixed content only, realpath and no links, atomic write with a backup that keeps the original file mode, Claude Desktop never written while it runs, and the agent folder the entry runs must record the signed agentId. `GET /api/ui/agents` now fills `apps`.
- 0a54944: U3-flow: `GET /api/ui/flow?since=<cursor>` answers the live connections map's metadata for the open agent (`{now, cursor, items: [{contactId, direction, kind, state, at}], partial}`), through a new read-only core view `MessagesView.flowEvents`. Never content, names, links, keys, hashes or envelope IDs; at most 200 items and 20 000 bytes; no byte progress (the store records none).
- 5901726: The local app keeps the open agent up to date when no AI app is running (U3-invite-b, Decision 37; 06 §6, 08 §4): while the app is open and no other process holds the agent's publisher lease, it takes the lease for one short pass (fetch, process, deliver due rows) and releases it. Passes run every 5 s while a pairing is pending on either side (the join screen, sent invites, Contacts-page accepts) and every 15 s otherwise while a page is visible, so pairings finish and messages arrive. An AI app's AgentLink server holding the lease always wins. New in core: `pairing.waiting()`.
- 276b400: Join from an invite link (U3-invite, 08 §4, 06 §8, b11 §33): `agentlink join '<invite link>'` checks the invite on this computer and opens the AgentLink app with it waiting; after setup (or at once when AgentLink is already set up) the app asks "Accept {name}'s invite?" and accepts only with Touch ID (or the backup code). When the app is already open, `join` hands the invite to it with one local request. A bad or incomplete link gets one fixed line and exit code 2, and the link is never printed, logged or saved.
- Updated dependencies [c3e523c]
- Updated dependencies [6d5b6aa]
- Updated dependencies [3307e7d]
- Updated dependencies [e469067]
- Updated dependencies [276b400]
- Updated dependencies [4802f9a]
- Updated dependencies [b2f3aa0]
  - @4thtech-io/types@0.4.4
  - @4thtech-io/crypto@0.4.4
  - @4thtech-io/chain@0.4.4
  - @4thtech-io/transport-nostr@0.4.4
  - @4thtech-io/storage@0.4.4
  - @4thtech-io/log@0.4.4

## 0.4.3

### Patch Changes

- 64d9338: UX2-d1: the local app's API can create an invite (`POST /api/ui/invites`) and check a pasted one (`POST /api/ui/invites/check`) with no owner presence, as a new named route kind `invite` (owner decision 1.1; session, CSRF, Origin and fetch-metadata gate; create limited to 10 per 10 minutes), and accept one (`POST /api/ui/invites/accept`) behind owner presence, which signs the `contacts.acceptInvites` approval before core pairs. The accept approval action, its summary and the invite share text move to core, so the MCP tool, the CLI and the app build the same action and text; `@4thtech-io/mcp-tools/accept-action.js` re-exports them. One core summary, `acceptInviteSummary` (name, label and short owner fingerprint, 04 §3.6 Accept step 2), is used by the MCP tool, `agentlink accept` and the app, and check refuses any invite the accept input cannot carry.
- 29660b0: The local app's server can now show how active each contact has been (UX2-f1): one read-only route, `GET /api/ui/messages/pulse`, for the owner's browser session only. Per contact it returns message counts in twelve two-hour buckets over the last 24 hours, the last exchange time and an activity word (Active now, Today or Quiet). Counts and times only: never message text, a subject, a file name or size. At most 1 000 contacts per answer, and core's new `messages.pulseTimes` reads only contact IDs and times in one bounded store read. Nothing is written and no AI tool changes.
- @4thtech-io/chain@0.4.3
  - @4thtech-io/crypto@0.4.3
  - @4thtech-io/log@0.4.3
  - @4thtech-io/storage@0.4.3
  - @4thtech-io/transport-nostr@0.4.3
  - @4thtech-io/types@0.4.3

## 0.4.2

### Patch Changes

- @4thtech-io/chain@0.4.2
  - @4thtech-io/crypto@0.4.2
  - @4thtech-io/log@0.4.2
  - @4thtech-io/storage@0.4.2
  - @4thtech-io/transport-nostr@0.4.2
  - @4thtech-io/types@0.4.2

## 0.4.1

### Patch Changes

- @4thtech-io/chain@0.4.1
  - @4thtech-io/crypto@0.4.1
  - @4thtech-io/log@0.4.1
  - @4thtech-io/storage@0.4.1
  - @4thtech-io/transport-nostr@0.4.1
  - @4thtech-io/types@0.4.1

## 0.4.0

### Minor Changes

- 662785b: M1-PAY-CONFIRM-a: confirming paid actions with the computer's own verification (04 §2.5.3, D-132). Core builds the confirmation statement and the challenge from stored data (`buildPayConfirmFlow`, `payConfirmChallenge`, `spendingChanges`) and refuses a paid item in `approval.decideBatch` (`paid_item_in_batch`). The local approval server adds `POST /api/ui/pay-confirm/begin` and `/finish`: user verification required, single use, bound to the page session, 120 s; the passkey's own signature is verified with the credential key kept at registration (crypto `verifyWebauthnSignature`, ES256 and EdDSA); the backup code keeps the three-tries rule. Approving a paid proof or changing a spending limit through an ordinary owner route now answers `confirm_required`; `agentlink approve` with no ID lists a paid request but sends it to `approve <id>` on its own.
- 64dab44: MSG-FILES-IO-a: read-only `MessagesView` (`client.messages`: conversations, and one contact's Inbox or Sent) and `FilesIoView` (`client.filesIo`: received and sent files) for the local app. Store only, decrypted on this computer, never a read mark for the AI; every item is built from an allowlist with no URL, file key or sealed value.
- a6846b5: MSG-FILES-IO-h: Show in Finder for a saved received file in the local app ("Show in folder" on Windows and Linux), with no Touch ID (D-134). The page sends only the item's ID; the local server reads the saved name from the store (core `filesIo.savedName`), opens the file once inside the Inbox folder without following a link, checks it, and asks the OS file manager to show it (no shell). New route kind `presence: 'reveal'` for `POST /api/ui/files/received/reveal` only. The Received and Sent tabs now read the real file lists: other people's file names sit in the untrusted-content box, a malformed item is skipped instead of hiding the list, and a file that was not delivered says so.

### Patch Changes

- f4d0c03: When your AI fetches a received file, the local store now remembers the name it was saved under in your Inbox folder, encrypted like the file's other details (MSG-FILES-IO-b), so the local app can show which received files are saved. Store schema version 6 adds `files.saved_name`; the SQLite store migrates automatically and existing files read "not saved yet". Migrations are forward-only: once a store is at version 6, an older AgentLink refuses to open it (`store_schema_newer` / `store_too_new`), so you cannot roll the package back after upgrading.
- c5425de: The local app's server can now list the files you received and sent (MSG-FILES-IO-d): two read-only routes, `GET /api/ui/files/received` and `GET /api/ui/files/sent`, for the owner's browser session only. Each item shows who, when, the file name, size and state; a received file you saved shows only the single name it was saved under. No file key, link, storage location, hash or folder path is ever returned, nothing is written, and no AI tool changes. Core's `client.filesIo` now reads that saved name; a saved name that cannot be read shows that one file without it instead of hiding the list.
- Updated dependencies [662785b]
  - @4thtech-io/crypto@0.4.0
  - @4thtech-io/chain@0.4.0
  - @4thtech-io/storage@0.4.0
  - @4thtech-io/transport-nostr@0.4.0
  - @4thtech-io/log@0.4.0
  - @4thtech-io/types@0.4.0

## 0.3.0

### Minor Changes

- 639f174: The local web app's Proofs and credits page (M1-11c-a4): two read routes, `GET /api/ui/proofs` (your proofs, newest first, paged) and `GET /api/ui/proofs/credits` (proofs left and the dollar balance), and the page itself. The read-only client view that handlers get now also has `proofs.list` and `proofs.creditsBalance`. No network, token, address or ID leaves the server for this page; Add credits stays hidden until the pay page is live. Core exports `PROOF_PRICE_USD_MICROS`, the price of one proof from the chain package's fee schedule, and the credits route returns it formatted. The page routes share fixed answers: 409 `not_set_up`, 400 `invalid_query`, 503 `unavailable`.
- b3b8782: Add credits by QR on the Gnosis test network, and Withdraw credits, in the local UI (M1-11c-a4c, D-122, D-123). New owner actions `credits.deposit` and `credits.withdraw` (strict params, 600 s lifetime). Core adds a read of where funds can be sent (`proofs.receiveOptions()`), `proofs.addReceivedFunds(signed)` and `proofs.withdrawCredits(signed)`: the agent's own `deposit` or `withdraw` in direct mode, signed by its KeyStore, only after a fresh owner-signed action, keeping a 0.01 xDAI gas reserve, Chiado only, never a mainnet; a withdrawal goes to the agent's own account only. The local UI server adds `GET /api/ui/proofs/top-up` and the presence-gated `POST /api/ui/proofs/top-up` and `POST /api/ui/proofs/withdraw`. The CLI wires direct mode per testnet.

### Patch Changes

- f1cff39: M2-3a: the SQLite DDL of the logical store schema moved unchanged from `@4thtech-io/node` (`sqlite-schema.ts`) to `@4thtech-io/core` (`store/sql-schema.ts`, exported as `createSqlSchemaStatements` and its helpers), so the cloud agent's Durable Object store runs exactly the Node store's statements. The Node store re-exports them under their earlier names; its pinned statement digests are unchanged. No behaviour change.
- Updated dependencies [b3b8782]
  - @4thtech-io/types@0.3.0
  - @4thtech-io/chain@0.3.0
  - @4thtech-io/transport-nostr@0.3.0
  - @4thtech-io/crypto@0.3.0
  - @4thtech-io/log@0.3.0
  - @4thtech-io/storage@0.3.0

## 0.2.0

### Minor Changes

- b5c51e6: Read-only accessors for the local UI (M1-11r-a): `identity.fingerprints()`, `identity.agentAddress()` and `identity.relays()`; `client.files.resolvedFolders()`; `proofs.list({cursor, limit})`, `proofs.creditsBalance()` and `proofs.requestFaucet(chainId)` (allowlisted testnets only, through the new optional `ProofsPlatform.faucet` port); and `client.activity.list({cursor, limit})`, a newest-first feed of decided approvals, proofs, blocks and the rules in force. Public values only; no new storage. `ProofKit` now also picks `readCreditsAcrossChains` and `isFaucetChain` (pass `@4thtech-io/chain` itself, as before).
- 27437fc: Owner-operation prepare helpers for the local UI (M1-11r-b, D-118). `OwnerActions.preparePolicyEdit(patch, options)` builds the unsigned `policy.set` body: the complete 06 §3 document from the verified policy (or the defaults) with a typed patch merged over it, at the version above the KeyStore mark and the stored row; it refuses a strict-schema violation, a stale base version and any edit while the policy fails closed, and signs delivery receipts on from an older default as `false` unless the owner keeps them (D-109). `prepareContactCheck`, `prepareContactRename` and `prepareContactRemove` build the unsigned `contact.*` bodies. `buildOwnerActionBody` is the pure, byte-exact builder (JCS; reproduces the owner-action signing vectors). Nothing here signs: the server signs after presence. `ContactBook.currentPairingDigest` recomputes the pairing digest for `contact.check`. Types: `policyPatchSchema` and `PolicyPatch`.
- be16e36: Storage page reads for the local UI (M1-11r-c): `client.files.dropUsage()` (this agent's drop bytes in the rolling 7 days against the weekly quota, with a within, near or reached level and the reset time) and `client.ownStorage.status()` with `ownStorage.recordTest({ok, code})` (none, ready or broken, the provider and the last test result). New optional `DropConfig.weeklyQuotaBytes` for a staging or self-hosted drop. Numbers, fixed codes and the provider only: never an endpoint, bucket, credential, locator or URL.
- 8928493: The activity feed (`client.activity.list`) now lists messages and files, sent and received (one entry per message, kind `message` or `file`, with each file's sanitized name, size and whether it was removed), and requests from unknown senders by their sender code. Proof, message, file and blocked-contact entries carry the contact's display name (an owner alias or the restricted name with its identity label, never the raw declared name), and proof, message and file entries carry their cost: free, charged, reserved, not charged or unknown. No payload, URL, file key or locator ever reaches an entry.
- cf800d0: With delete after receipt turned on, your agent deletes a sent file from storage once the contact's delivery receipt is on record, also after a key change (M1-1g-h).
- 70e362b: You can ask a contact to confirm delivery of a message with proof, and when a contact asks you, your agent confirms only after you say yes (M1-33d, D-109).
- ca60f25: When a message network server returns only part of a busy second, your agent now says that some messages may be missing from that check and that it looks again on the next one. Core sync results carry this as an `incomplete` count only (M1-5g).
- 31957b7: When a contact's owner revokes that agent, your agent now voids every approval still waiting for the owner and every unfinished part of an agreement with that contact, in the same step that records the revocation, and reports what it stopped. Delivery acknowledgements are queued for the delivery pass instead of sent during an inbox sync, a status check no longer counts a contact's acknowledgements as unread once their type is known, and a key store that cannot list the agent's keys no longer makes the whole sync fail (M1-7h-b).
- 3a08533: Offers and acceptances can now carry proof (M1-9d-3): a firm offer (`agentlink_propose_terms` with `notarize`) and a recorded acceptance (`agentlink_respond_to_terms` `accept` with `notarize`) each need one owner approval that covers the terms and the proof fee, so a proof of agreement can be made and exported through the tools.
- 6055f38: Counter-offers can now carry proof (M1-9d-5): `agentlink_respond_to_terms` `counter` with `notarize` is a firm offer under one owner approval that covers the new terms and the proof fee, as `agentlink_propose_terms` with `notarize`.
- 1d10f83: Owner-signed own storage and recovery-kit export (M1-9i-a, D-115). `@4thtech-io/types` adds the `storage.set`, `storage.remove` and `backup.export` owner actions with strict params (L(op) = 600 s), `STORAGE_PROVIDERS`, `BACKUP_KIT_CONTENTS` and `isCanonicalS3Endpoint`. `@4thtech-io/core` applies them (nonce row and the one `own_storage` row in one transaction, then the KeyStore `storage-mark`), adds `ownStorage.load()` (`none`, `ready` or `broken`, re-verified on every load, never by expiry), the `OwnStorageKeys` interface and the `storage-mark` codec, and the `brokenOwnStorageAdapter` stub: a broken own storage makes a stored file send `needs_setup` `storage_broken`, never the drop. Store schema version 5 adds `own_storage`; `@4thtech-io/node` migrates SQLite stores to it.

### Patch Changes

- 0e5fef3: Delete after receipt now applies only to files sent while it was on: turning it on later never deletes files sent earlier, and files sent before this update are kept until they expire (M1-1g-i).
- cb4a63a: Owner approvals, policies and revocations, envelopes, agent cards and proof packs are now checked from the exact text received: text that repeats a field name or spells one with an escape sequence is refused as malformed before the signature is checked (M1-1h-b, D-128). New in `@4thtech-io/crypto`: `parseReceivedJson`, `parseEnvelopeText` and the `plainMemberNames` option of `parseJson`.
- 52c8fe8: M1-33a (D-109): delivery receipts are off by default. `@4thtech-io/types`: the 06 §3 default `receipts.autoDelivered` is `false`; a `ContactRule` may carry `receipts: {autoDelivered}` (strict) with or without `proofs`, and needs at least one of the two. `@4thtech-io/core`: an automatic DELIVERED receipt uses the record signer's contact rule when that contact is paired and not blocked or revoked, else the global value; under failing rules none is signed. OPENED, ACCEPTED and REJECTED are unchanged. `@4thtech-io/core` also adds `receiptsOnFromOlderDefault` and `recordReceiptsKept` on `OwnerActions` and the `receiptsKept` client option (a `ReceiptsKeptMark`). `@4thtech-io/node`: the receipts-kept marker as the keychain item `<agentId>:receipts-kept`, on `AgentStore.receiptsKept`. `@4thtech-io/agentlink`: the rules review lists a contact's delivery-receipt rule; a policy signed earlier keeps its value until the owner next signs their rules, which then asks "Keep delivery receipts on?" and turns them off unless the owner types y (a yes is remembered); until then `agentlink doctor` shows the older-default line.
- bc8d9f3: Proofs (M1-33c, D-109): a Record's `parentRecordId` is zero by default and only ever names a record the chain shows this agent signed; anything else is refused with `PARENT_NOT_OWN` and nothing is signed or charged. A received Record that names another signer's record as its parent is dropped and logged (`proof_parent_mismatch`) and gets no receipt; flagging the contact is pending M1-7g-c.
- 16f692e: Receipt request follow-ups (M1-33d-b, D-109): `notarize` with `requestReceipt` on an envelope that already had a proof without a request now returns `receiptRequestNotAdded: true`, and `agentlink_notarize` and `agentlink_send` say so in the result and the summary. Two concurrent `acknowledge {type: "delivered"}` calls for one record sign one DELIVERED receipt. An inbox page reads the receipt-request flag of all its items in one read instead of one transaction per item.
- 320bc9e: Receipts covered by the sender's proof fee (M1-34-b, D-114). The submitter accepts up to 3 receipts for a record the Notary stores (its NOTARIZE fee was charged), whatever the recipient holds: one `getRecord` read per record before simulation; a receipt for an unknown record is `failed` with `RecordNotFound`, a new type over the cap (on-chain plus in flight) with `receipt_limit`, and ACCEPTED against REJECTED in flight with `ConflictingReceipt`. The chain port gains `recordReceipts` and `MAX_RECEIPTS_PER_RECORD`. `createProofSubmitter` never sends a receipt in direct mode unless `directReceipts: true`, so the recipient's own account never pays for it unasked; a receipt no submitter takes is `pending`. `ProofSubmitter.acknowledge` takes an optional per-call `waitMs`. The core posts queued receipts (`postQueuedReceipts`, at most 5 per pass, least recently tried first, 2 s wait each) after each sync pass's new envelopes, the same signed bytes until they land; a receipt the chain refuses for good (`RecordNotFound`, `InvalidSignature`, `NotRecipient`) becomes `receipt_failed` and is not retried.
- 19c8626: A receipt that the client's chain reads answer `RecordNotFound` for is posted again once, with the same signed bytes, after a fixed 3 s (`RECEIPT_NOT_FOUND_RETRIES`, `RECEIPT_NOT_FOUND_RETRY_MS`) before it becomes `receipt_failed` (M1-34-c), so an RPC that lags behind the record's block does not fail the receipt for good. `ProofsPlatform` takes an optional `sleep` for that delay.
- 068d989: The outbox pass now returns the transport's notices: which rows cannot reach 2 usable relays, with a fixed reason.
- f8c4440: Retention at expiry and crypto-shredding (M1-7f-2; 04 §4, D-98). At ingest the core moves each inbound `fileKey` into a sealed receiver `files` row and stores the payload with a placeholder key; `fetchFile` reads the key from that row (a payload stored earlier still uses its own key). New `deleteExpiredFiles()`, also run by `syncInbox`: at `expiresAt` the sender deletes the stored object (the drop with a DELETE signed at the upload epoch) and its `files` row, and the receiver deletes its row. The delete-on-receipt pass now deletes the row instead of marking `deleted_at`.
- 0f13f71: refresh-link (M1-7f-3; 04 §4, 07 §5.2). New `requestFileLink({envelopeId, fileIndex})` sends a `request` envelope `{kind: "refresh-link", envelopeId, fileIndex}` to the contact that sent a stored file; after each processing pass (`syncInbox`, the live loop) the sender's core answers from its own storage with a `file` envelope carrying the file's entry with a fresh presigned link that never outlives the file's `expiresAt`, and the recipient's core moves that link into its receiver row, so `fetchFile` works again. Only the contact the file was sent to gets an answer; the drop and inline files are not refreshable. `fetchFile` now uses the receiver row's link. The `refresh-link` request body in `@4thtech-io/types` names the file by `fileIndex` instead of `ciphertextSha256` (a request is shown in the inbox, 06 §2.1).
- 8621ff4: Proofs (M1-7g-c, 04 §3.4): a received `proof` body that does not match the on-chain record (`proof_mismatch`, or `proof_parent_mismatch` for another signer's parent) now flags the contact: the `proof` envelope is stored as refused with that fixed code, and `syncInbox` and the live subscription report it as a flagged refusal. `ProofService.processInbound` returns `{signed, reports}` (`ProofInboundResult`) instead of a number. One contact holds at most `PROOF_PENDING_PER_CONTACT` (32) of the 256 bodies pending a chain read.
- 4be1e27: Proofs and logging (M1-7g-d): the logger takes an allowlist of fixed codes (`createLogger({ codes })`, `logger.withCodes()`), so a top-level `code` field keeps only listed codes and every other value stays redacted; the proof flow lists its own codes (`PROOF_LOG_CODES`). An approved `confirm` now signs its `ACCEPTED` receipt on the other side's ACCEPT record, once, under the same approval. A contact can hold at most 32 of the 256 `proof` envelopes that wait for their message (`PROOF_AWAITING_PER_CONTACT`); beyond that the envelope is dropped as `proof_unchecked`.
- e7ac634: M1-7g-f: `respondToTerms` reports the receipt status after the deferred receipt run (`recorded`, `submitted` or `waiting_for_record`); a waiting `proof` envelope whose envelope was refused releases its pool slot.
- 821ac87: Accepting an invite now checks that the contact being staged is the one the invite names (the card verified in Accept step 1 and shown for approval). Any mismatch is refused as an invalid invite before anything is written.
- 8565521: Accepting an invite now also checks that the contact being staged has the owner shown for approval and is exactly the card the invite carried (its owner fingerprint and its card hash). A card with the right contact id but another owner, keys or epoch is refused as an invalid invite before anything is written.
- c6546b9: M3-4b-t-T4-a: an internal core step for the owner-approved gasless top-up (Base Sepolia USDC into the agent's own credits). It requires an owner-signed approval that the owner-action verifier vouches for, records it once before signing, allows at most 5 approved top-ups per agent per hour, $5 to $50, signs with the agent key only and confirms the credit on chain. Not exported and not reachable from any MCP tool; still off while `GASLESS_TOPUP_ENABLED` is false. `ProofsPlatform` gains an optional `depositAuth` port and `ProofKit` the gasless builder functions.
- Updated dependencies [d70bf37]
- Updated dependencies [7a67b65]
- Updated dependencies [5261347]
- Updated dependencies [9c56860]
- Updated dependencies [e51e49e]
- Updated dependencies [113cd50]
- Updated dependencies [b155084]
- Updated dependencies [52fd677]
- Updated dependencies [27437fc]
- Updated dependencies [cb4a63a]
- Updated dependencies [52c8fe8]
- Updated dependencies [de8696b]
- Updated dependencies [e7aeadf]
- Updated dependencies [70e362b]
- Updated dependencies [320bc9e]
- Updated dependencies [5864ac4]
- Updated dependencies [7b053cc]
- Updated dependencies [3a3837b]
- Updated dependencies [e2a5052]
- Updated dependencies [9676c15]
- Updated dependencies [5c19ee0]
- Updated dependencies [1cd25e4]
- Updated dependencies [068d989]
- Updated dependencies [ec598ee]
- Updated dependencies [d311d76]
- Updated dependencies [82a60e6]
- Updated dependencies [607dc70]
- Updated dependencies [2286724]
- Updated dependencies [0f13f71]
- Updated dependencies [4be1e27]
- Updated dependencies [1d10f83]
- Updated dependencies [0ece43e]
- Updated dependencies [c6aa21f]
- Updated dependencies [529a0f6]
- Updated dependencies [62e8d42]
- Updated dependencies [9dbaa44]
- Updated dependencies [5ffb078]
- Updated dependencies [d48cc3f]
  - @4thtech-io/chain@0.2.0
  - @4thtech-io/log@0.2.0
  - @4thtech-io/types@0.2.0
  - @4thtech-io/crypto@0.2.0
  - @4thtech-io/transport-nostr@0.2.0
  - @4thtech-io/storage@0.2.0

## 0.1.2

### Patch Changes

- b63fd4e: Terms: one approval reports `ok` to one request only. A later or concurrent call with the same `approvalId` under another request returns `APPROVAL_USED` with the original envelope, also while that accept is still waiting for relay acknowledgements; a repeat of the same `clientRequestId` still returns its original result (04 §3.4.2).
- 84bda36: M1-1g-g: a file shared through the encrypted drop stays deletable after a key rotation. The drop adapter records the drop key epoch of each upload and signs its delete with that epoch's key; the core keeps the epoch in the sealed file record.
- 2e6b70e: M1-4d-d-b: the agent card's proof of possession (04 §2.9, D-102). `TAGS.cardPop` (`agentlink/card-pop/v1`), `verifyCardPop`, `verifyCardPossession` and `cardPopSnapshot` are in the crypto main entry; the raw-key `signCardPop` is in the restricted `@4thtech-io/crypto/keystore` entry. `KeyStore.signCardPop(card)` signs only the store's own card at its current key epoch and refuses anything else with one fixed error; implemented by `MemoryKeyStore` and the keychain KeyStore (and its facade). The `handshake` and `handshake-ack` bodies take an optional `cardPop`, and `card-update` optional `cardAgentSig` and `cardPop`, together or not at all. The core makes `cardPop` with every own card (init, so also `owner add-agent`, and rotation once the KeyStore is at the new epoch; a card stored before this change gets one on first use), sends it in `handshake` and `handshake-ack`, verifies a received pair in `handshake`, `handshake-ack` and `card-update` (a present signature that does not verify drops the whole body), and stores a contact's verified pair. `proofSigner(from)` returns the signer block with the pair for the upcoming `exportProofPack` (M1-7g); the core does not yet send `card-update` itself. `verifyProofPack` uses the crypto check instead of its own composition (no behaviour change).
- bdf5da6: M1-4d-f: the core sends `card-update` itself (04 §2.6, §2.9, §3.4.1; D-102). `client.sendCardUpdates()` (also run by `syncInbox`) sends the current card with `cardSig`, `cardAgentSig` and `cardPop` to every active, paired contact that does not hold it yet and that the owner's `contacts.allowed` permits (D-106; none while the policy fails closed); it is idempotent and resends one the outbox gave up on. The agent keeps its own earlier cards, one per key epoch, in the sealed identity card (no schema change), so `proofSigner(from)` returns the card of the envelope's key epoch for the upcoming `exportProofPack` (M1-7g); a future epoch or an unfinished rotation never gets one. A rotation signs the outgoing card's `cardPop` when it still lacks one. The late `cardPop` write checks its compare-and-set: a lost race is read again, and a race that keeps losing is reported (`key_epoch_mismatch`).
- 19e234d: M1-7f: files in the core. `sendMessage({files})` checks every file (size cap, realpath strictly inside an allowed folder, storage) and the D-85 inline plan, refusing `PAYLOAD_TOO_LARGE` before any read or upload, then encrypts each file with a fresh key (inline, own storage, or the encrypted drop signed through `KeyStore.signDropRequest`) and stores sealed `files` rows; uploads are deleted on any later failure. `fetchFile({envelopeId, fileIndex})` applies the receive cap, the expiry and the URL check, verifies inline ciphertext before decryption and saves through a quarantine file (D-84) under a sanitised, never-overwriting name. `isInsideFolder` is one helper with an explicit `self` rule, used by the path guard and the policy engine. New: the `files` client option (`FilesPlatform`), `withNameSuffix`, `planPacking` and `measurePayload`.
  
  `@4thtech-io/storage`: the response helpers move from the S3 session into `http.ts`, so the drop adapter no longer imports the S3 signer (aws4fetch) and a bundle that uses only the drop does not load it. No behaviour change.
- 49eb7be: M1-7g-b (D-107): recipient-side proof-pack export. `@4thtech-io/types`: the strict `proof` body schema accepts the signed `record` (05 §3.1 JSON form) and its `signature` (1 to 4 096 bytes), present together or not at all. `@4thtech-io/core`: every `proof` body the core sends carries the signed Record and signature; the recipient runs the 04 §3.4 receive checks 1–5 before storing them (a mismatch drops the whole body, `proof_mismatch`), keeps a body whose chain read failed pending and checks it again at later syncs (at most 256 bodies, 7 days, then `proof_unchecked`), and `exportProofPack` builds the recipient's own pack (recipient and salt only with `includeRecipient`; `RECORD_UNAVAILABLE` for an older sender's body). `ProofKit` now also takes `computeRecordId` and `verifyProofPack` from `@4thtech-io/chain`.
- c6eb603: M1-7g: notarize, receipts and the proof-pack export in the core. `notarize` records a sent envelope (kind from the payload, automatic chain selection, policy and daily budget, approvals) and delivers the salt in a `proof` envelope; the recipient checks the record on-chain before any receipt, signs DELIVERED per policy and the deferred ACCEPTED of an approved accept; `acknowledge`, `getProof` and `proofs.exportProofPack` (key disclosure only with an owner approval). New client option `proofs`.
- Updated dependencies [8c9cdd1]
- Updated dependencies [1753640]
- Updated dependencies [75737c8]
- Updated dependencies [dd9650b]
- Updated dependencies [4d7d3e4]
- Updated dependencies [84bda36]
- Updated dependencies [6c759e0]
- Updated dependencies [2b11a8d]
- Updated dependencies [85b6c1d]
- Updated dependencies [bc3bfe4]
- Updated dependencies [5a9ee7d]
- Updated dependencies [248b9af]
- Updated dependencies [92871c9]
- Updated dependencies [3c350b7]
- Updated dependencies [50340cb]
- Updated dependencies [2e6b70e]
- Updated dependencies [c5b21ee]
- Updated dependencies [942b276]
- Updated dependencies [19e234d]
- Updated dependencies [49eb7be]
  - @4thtech-io/chain@0.1.2
  - @4thtech-io/crypto@0.1.2
  - @4thtech-io/storage@0.1.2
  - @4thtech-io/types@0.1.2
  - @4thtech-io/transport-nostr@0.1.2
  - @4thtech-io/log@0.1.2

## 0.1.1

### Patch Changes

- 088b5fd: Live relay subscriptions (M1-9s): `Transport.subscribe` and `AgentLinkClient.subscribeInbox` in the core; the MCP server's background loop receives new messages and handshakes as they reach a relay, with a 5-minute fallback catch-up, and closes the subscription on lease loss and on shutdown.
- 053a2cb: M1-15: SSRF-safe download (DNS-pinned, at most 2 re-checked redirects, byte cap, deadline), allowed-folder path guard with realpath on both sides, and a download file-name sanitiser. Not wired into any tool yet.
- 58df129: M1-9za: owner commands `contacts rename` and `contacts remove`, signed as the new owner actions `contact.rename` and `contact.remove`; `contacts` lists each contact's ID.
- Updated dependencies [088b5fd]
- Updated dependencies [4dcc340]
- Updated dependencies [af00aaa]
- Updated dependencies [b26ef46]
- Updated dependencies [2a6716d]
- Updated dependencies [c4c1f86]
- Updated dependencies [9f3ad1b]
- Updated dependencies [379d2d4]
- Updated dependencies [e768cd1]
- Updated dependencies [58df129]
  - @agentlink/transport-nostr@0.1.1
  - @agentlink/crypto@0.1.1
  - @agentlink/storage@0.1.1
  - @agentlink/types@0.1.1
  - @agentlink/chain@0.1.1
  - @agentlink/log@0.1.1

## 0.1.0

### Minor Changes

- fecd9a3: Add owner-only key rotation. `@agentlink/crypto` adds the `KeyEpochControl` interface, a management surface kept apart from the agent's `KeyStore`, so the agent path cannot move the key epoch. `previewEpoch(n + 1)` returns the next epoch's public keys without advancing; until the advance, signing and decryption at that epoch stay unavailable. `advanceEpoch(expected, ownerSession)` is a compare-and-set: it needs a live owner session, and it fails with the new `epoch_conflict` code, changing nothing, unless the store is at `expected`. Older epochs still decrypt. The control is a separate object that the agent KeyStore cannot reach, and it accepts only sessions its paired owner store issued; the test double makes it with `MemoryOwnerKeyStore.epochControl(keyStore)`. In `@agentlink/core`, `identity.rotate` takes the control from the owner flow. It signs the next card, stores it as pending (new `identity.pending_card_json` column), advances the KeyStore, and then commits the new epoch. When the client opens, an owner-signed pending card for exactly the KeyStore's keys finishes an interrupted rotation, unless it has expired or its advance failed. Without one, the agent refuses to send until the owner rotates again.
- 2d2e13f: Add the commitments policy to the core (M1-20, D-31, D-55). `evaluateCommitment(policy, facts)` is the pure `commitments` rule for one commitment scope and its stored terms: `deny` blocks, `allow` allows, the default `approval` asks the owner, and a fail-closed policy always asks. Auto-accept applies only to an `accept` or `confirm` from an allowlisted contact whose terms have a price in the USD set (USD, USDC, USDT, XDAI), in the owner's direction and within `autoAcceptMaxUSD` (buy) or from `autoAcceptMinUSD` (sell, off by default); never to a `REJECTED` receipt, a firm offer or terms without a price. A late accept of one of this agent's own superseded versions (`supersededByOwnNewer`) always asks, even under `allow`. A scope and terms that do not bind each other (schema, parties, version or `termsHash`) are `void` with `APPROVAL_VOID` under every policy, and no request is created. An `allow` returns a policy grant with the verified policy's hash; `recheckCommitmentGrant` asks the owner once the policy changed. Also `checkCommitmentBinding`, `commitmentParts`, `commitmentVoidedByPolicy`, `policyDocumentHash` and `isCommitmentAction`. Breaking: the `commitment` policy action now carries `facts`. A batch approval now also refuses an `accepted`/`rejected` acknowledgement, which is a commitment without a scope (D-68).
- 714f2ff: Fresh sessions can find open offers and finish approved actions (M1-22). Core adds `TermsService.openOffers()` (received offers still waiting for an answer, read from the store: newest open version, from an active contact, not accepted, not rejected by this agent, not expired), `ApprovalService.resumeOf(approvalId)` (the tool and only its structured, re-verified args while the agent still has something to run) and an `envelopeIds` filter on the inbox page. `agentlink_status` adds `openOffers` and `offers` (counts by contact) and a summary line; `agentlink_inbox` takes `openOffers: true` to list them, read ones included; `agentlink_get_approval` adds `action` (tool, and for a terms accept or reject the `envelopeId` and `decision`) and, once approved, a `nextStep` that says how to finish.
- 1548d6c: Add the terms flow and one approval per agreement (M1-32, D-55). `client.proposeTerms` and `client.respondToTerms` (`accept`, `reject`, `counter`) fill the chain fields from the agent's own store and copy the stored terms into answers. The 04 §3.4 negotiation chain runs on receive (new inbound reason `terms_refused`) and is rebuilt from the stored envelopes. An `accept` builds one `CommitmentScope`, is decided by `evaluateCommitment` (owner request or policy grant; nothing is sent or stored on deny), and runs each part at most once under an atomic claim, with void rules 1–6 checked before each part. `client.terms` exposes the commitment card data, the negotiations, `deferredReceipt` and `claimReceiptPartTx` (for M1-7g), and `expireDue`. `ApprovalService.request` takes an optional `commitment` (scope key and parts). `notarize` returns `NOTARIZE_UNAVAILABLE` until the proof flow lands.
- 716365b: Add the core skeleton: `AgentLinkClient.create` over a KeyStore, a Store, a store cipher and an approval channel. The `Store` interface covers every table of the local store schema (07 §3, with the G-9 delivery, idempotency, owner-authority and budget tables and the staged `pairings`). Its transactions are synchronous and all-or-nothing, updates return counts for compare-and-set, and the store enforces the schema rules itself. An in-memory Store is included for tests. The `ApprovalChannel` interface only delivers requests: nothing it returns approves anything without an owner signature. Identity issues the agent card signed by the owner and endorsed by the agent key, records the agent ID with a random storage prefix, and rotates to the next key epoch with a new card. Until a rotation is complete it refuses to send. Contacts are keyed by agent ID. A pairing is staged from a verified card and committed only when its handshake completes. Contacts follow the re-pair, revocation and key rules and take card updates. A contact can be blocked, or removed as a tombstone, and either way its later envelopes are dropped. Cards, names and relays are stored in columns marked for encryption at rest, sealed through a store-cipher interface; the real cipher (AES-256-GCM under the store key) lands with M1-8b, so nothing is encrypted at rest yet. Display names are marked self-declared.
- ebc37c1: Require the sender's own owner entry on receive (M1-7b-b, G-51, D-71 (4); 04 §3.1.1 step 8, §3.2). When the core holds the sender's card (a contact's current card, the card a `card-update` carries once it passes §3.4.1, or the body card of a pairing message), an envelope whose recipients lack that card's `ownerEnc` `kid` is refused with the new fixed reason `sender_owner_entry_missing`: stored as refused without its ciphertext or payload, and the contact flagged; a pairing message from a key that is not a contact's is refused without flagging anyone. The check is a presence check on the `kid` (no extra content-key opening) and runs after the own-owner rule, which still reports first. When both agents have the same owner the one owner entry meets both rules; senders whose card is not held and owner-authored types are unchanged. After a `card-update` is applied, the held envelopes from that card's agent key now also run again at once, including any held under another contact owner's `kid`.
- d25bcbf: Add envelopes to the core (`client.envelopes`). Sending builds the envelope after `assertCanSend`: the payload passes its strict schema, the core picks the recipients itself (the contact's agent and owner, the sender's owner and agent, one entry per distinct key; only the agent and its owner on the owner channel), wraps one content key to each of them, signs the envelope with the agent key, checks the 24 KB limit and stores it as sent, with the decrypted payload only in an encrypted column. Receiving checks the structure and the signature and stores the envelope as received with its seen rows. Processing then decrypts it with exactly one key opening and checks the key commitment, the payload, the sender's role (contact, earlier key, unknown sender, owner keys), the owner's entry and the other entries it can recompute, the clock and the envelope ID. Card updates are processed first; an envelope from a contact's new key that arrives before its card update is held for up to 48 hours (at most 100 per owner key) and checked again once the update is applied. Refusals that show a sender signed entries carrying different keys flag the contact. Errors and reports never contain inbound content.
- 6963164: Add `contact.check` verify and store (M1-7c-b, 04 §2.5.1, §3.6.1, G-28). `contacts.applyContactCheck(signed)` applies an owner-signed `contact.check` only when it is in its exact strict form, bound to this agent, signed by the owner key in the agent's own card, fresh (`issuedAt` at most 300 s ahead, not expired, lifetime at most 24 h), names a contact with a completed pairing, and its `pairingDigest` equals the digest recomputed from that pairing's stored signed `handshake` and `handshake-ack`. The nonce check, the nonce record (`owner_action_nonces`) and the write of the signed object to `contacts.safety_check` are one store transaction, which also checks that the contact still points at the same pair. Anything else returns `{status: 'refused', reason}` with a fixed code and writes nothing. `ContactView.safetyCodeChecked` (and the `safety-code-checked` label) is now derived on every read by re-verifying the stored object against a fresh recomputation; the `safety_code_checked` column is never read, and a completed re-pair clears it. The pure checks (`checkContactCheckObject`, `verifyContactCheck`, `storedContactCheckHolds`) are exported. `pairing.ownerSafetyCode` now shares the stored-pair recomputation with the contact view.
- 3e86521: Add invites and pairing (M1-7c, 04 §3.6, §3.6.1). `client.pairing.createInvite` makes a single-use invite (1 to 7 days, default 7) and returns its link, the owner fingerprint and the expiry; the store keeps only the encrypted proof key and nonce, never the invite secret. `acceptInvite` decodes the link with the one invite codec (`decodeInviteLink` / `encodeInviteLink`: raw DEFLATE, D-69, with the input bounded before parsing, inflation capped at 16 384 bytes in 1 KiB slices, an exact end of stream and strict UTF-8, I-JSON and schema checks), checks both card signatures, the name and relays and the expiry, and returns `pending_approval` unless the `contacts.acceptInvites` decision allows it; then it stages the pairing and stores the signed handshake. Inbound `handshake` and `handshake-ack` envelopes are handled in `envelopes.processReceived`: the inviter checks the proof, the sender key, the cards, the invite card hash and the commitment, and completes with its ack; the invitee completes only when the ack matches its handshake, the invite card and relays and opens the commitment. A second valid answer to a used invite is refused (`invite_used`). `contacts.completePairing` now binds its evidence to the pairing (the pairing ID is the handshake envelope ID, and the pair must verify as a safety-code transcript), and crossed pairings converge by the later handshake. `pairing.ownerSafetyCode` recomputes the code from the signed messages for owner surfaces only; `recomputeSafetyCode` and `verifyPairingTranscript` are exported. `restrictName` and `renderContactName` implement the contact-name rule, and `ContactView` gains `display`. `safetyCodeChecked` is now always false until `contact.check` verification lands (M1-7c-b).
- f17fbf4: Route `contact.check` through the owner-action module (M1-7d with M1-7c-b, IR-M1-7c-b-1 F02, F03). `client.ownerActions.apply` now applies a `contact.check` through `contacts.applyContactCheck` instead of refusing it with `unsupported_op`: the same object checks in the 04 §2.5.1 order, the nonce before the op's rule, and the same fixed refusal codes, which `OwnerActionRefusal` now includes (`contact_unknown`, `pairing_unavailable`). A revoked own agent refuses a `contact.check` with `identity_revoked`, on both paths. The `OwnerActions` constructor takes the `ContactBook` (`new OwnerActions(ctx, identity, contacts, mark?)`). One shared read of the own stored card replaces the copies in `IdentityService` and `ContactBook`. No behaviour change for the other ops.
- ab59425: Add owner-signed actions and the policy engine to the core. `client.ownerActions.apply` verifies a `SignedOwnerAction` (strict JSON text and schema, the agent and owner binding against the own card, the owner-action signature, the clock skew, expiry and maximum lifetime per op, the nonce) and applies `approval.decide`, `approval.decideBatch`, `approval.cancel` and `policy.set` with the nonce check, its record and the effect in one store transaction, so a replay or a second delivery applies nothing. Decisions are checked against a digest recomputed from the stored request; a cancel of a pending request denies it; a batch applies whole or not at all, never includes a commitment, cannot outlive its earliest request, and burns its nonce when refused. `policy.set` must be above both the stored version and the policy-version mark, which a new `policyMark` option supplies. `loadPolicy` re-verifies the stored policy on every load and fails closed (never the defaults) once a version was applied; `checkApproval` re-verifies a stored decision when its approval is used. The pure `evaluate(policy, action, context)` covers the contacts, envelope, commitment, key-disclosure and receipt rules for M1a. Applying `agent.revoke` and `contact.check` is not part of this change.
- af1ce64: Add the owner's answers to requests from unknown senders and refused-row retention to the core (M1-7e-2, D-72). `client.requests` gains `accept(requestId)` (flags that one request row readable; it still counts toward the limits, and no contact or pairing is written), `ignore(fromKey)` (now also removes the key's refusals), `ignoreAll()`, `block(requestId)` (adds the key to `blocked_keys` and removes its requests, refusals and held envelopes in one transaction), `unblock(fromKey)` (by key, never by the sender-chosen envelope ID) and `listBlocked()`; `list()` entries carry `acceptedAt`. Envelopes from a blocked key are dropped at the start of 04 §3.1.1 step 5, before any decryption, with the new fixed reason `sender_blocked`; a contact's card-update from a blocked new epoch key still applies and removes the block, and a pairing message from a blocked key is always dropped. Refusals from unknown keys stop counting 7 days after the local `refused_at` (or when `refused_at` is more than 300 s ahead) and are pruned at the start of each processing pass. `requestsFullTx` now takes `now`. The idempotency `begin` refuses a `clientRequestId` outside 1 to 256 UTF-8 bytes and a tool name outside the 06 §2.0 set with `idempotency_args_invalid`. Store schema version 2: `envelopes.refused_at`, `envelopes.request_accepted_at` and the `blocked_keys` table; the Node SQLite store migrates a version 1 file forward.
- 66e997c: Add `ApprovalService.read(approvalId)` and `ApprovalService.countPending()` in `@agentlink/core` (M1-7e-3): one approval's state for its own stored action, with the stored owner decision and cancel re-verified against the recomputed action digest before the status cache is read (`pending`, `approved`, `denied`, `cancelled`, `expired`, `used`, `void`, or `unknown` with `not_found` or `invalid` for a row that does not verify), and the number of approvals waiting for the owner. The result never carries the owner signature, the decision payload, the action or the summary, and reading never changes a row. `OwnerActions.readApproval` backs it. In `@agentlink/types`, a `pending_approval` result no longer requires `url` (06 §2.5: none in M1a), and `getApprovalResultSchema` accepts `used: true` on an `expired` approval.
- 05fc15a: Add approval requests, the requests-queue limits and `clientRequestId` idempotency to the core. `client.approvalService.request` stores a pending request bound to the action digest (strict per-tool action schema, checked summary, 24-hour TTL or the commitment scope's earlier expiry) and hands it to the approval channel; `authorize` and `use` let an approved ID run the identical action once, with the owner's decision re-verified, policy evaluated again and a compare-and-set to `void` in the effect transaction; `collect` applies a signed decision from the channel only through `ownerActions.apply`; `expireDue` marks lapsed requests. `feeContextFromQuote` builds an approval fee from one quote. Inbound requests from unknown senders are limited to 5 per sender key and 200 in total (refused envelopes from unknown keys count), counted in the transaction that stores them; `client.requests` lists, counts and ignores them, and `queueRefusals` gives the owner's aggregated count. `client.idempotency` implements 07 §3.3 (keyed request digest, execution lease, compare-and-set on every effect and on finish, `IDEMPOTENCY_KEY_REUSED`, stale `pending_approval` not replayed). `checkApproval` now reports `void` for a used approval. `StoreCipher` gains an optional `indexDigest`; without it idempotency fails closed.
- 2e25c52: Add `InboxService.page(query)` (`client.inbox.page`), the inbox page read of 06 §2.2: received messages, accepted requests (D-72, with the sender code and no name) and, with `includeSent`, our own sent messages, per contact or across all contacts, ordered by (`createdAt`, envelopeId bytes), with `limit` 1 to 100, `before`, `since`, `includeRead` and a caller byte bound. The returned unread inbound items are marked read in the transaction that commits the page. New client option `dropOrigins`; new error codes `inbox_query_invalid` and `inbox_busy`.
- df0dc36: Add inbox sync, delivery acknowledgements and the fetch-only catch-up to the core (M1-7h). `client.syncInbox({budgetMs})` reads the agent's own relays for its keys at every epoch through transport-nostr's sync (per-relay cursor with the 48 h look-back, dedup by gift-wrap ID), skips an envelope whose hash is already in the seen-set, so each envelope's signature is verified once, stores new envelopes, drops a contact's envelopes above `contacts.rateLimitPerContactPerHour` (counted once, per contact, in a sliding hour) and then processes what is stored, `card-update` first. It returns the new messages from contacts with the metadata of the untrusted-content wrapper (the sender under the contact-name rule with its identity label, the short owner fingerprint, the self-declared name for the block's `from` only), the processing outcomes, the requests count and the rate-limited counts. `client.catchUp({budgetMs})` only fetches and stores and returns `{inbox: [{contactId, unread}], requests}` from the store; it processes nothing (no handshake, ack, card update, receipt or read mark). With `AgentLinkClient.create({deliveryAcks: true})` (off by default, 02 F-23), `syncInbox` sends one signed `ack` (`{kind: "received", envelopeId}`, `replyTo` the message) per new message from a contact, never for an ack, and `client.acks.status(envelopeId)` reports whether that contact acknowledged a sent message. The Transport interface gains an optional `sync`, which `nostrTransport` implements. A `revoke` envelope is verified against the named agent's stored card and applied (`revoked_agents`, contact status `revoked` or the own identity revoked, pending outbox rows to that agent stopped as `revoked`) or dropped; it never stays `received`. The per-contact rate limit is counted where the contact's envelope is stored (`EnvelopeService` gains optional hooks, `revocation` and `rateLimit`, and the reasons `revoke_invalid` and `rate_limited`).
- a96e852: Add the send pipeline, the Transport adapter and the outbox over the Store to the core (M1-7k). `client.sendMessage({to, text | body, type, replyTo, clientRequestId})` sends a Talk message (`text`, `note`, `request`, `delivery`) to a paired contact: a `body` with a `terms` key returns `USE_TERMS_TOOLS` and stores nothing; the agent must be able to send and the policy must allow the contact (a paired contact may Talk while the policy fails closed, D-70), otherwise nothing is stored or published; one gift wrap per distinct recipient key, each routed to the relay list of the agent it concerns (the contact's list for the contact's agent and owner, the own list for the own owner and agent, the union when one owner owns both); the envelope and all of its outbox rows are stored in one transaction before the first publish; repeats under one `clientRequestId` return the original result and a different request returns `IDEMPOTENCY_KEY_REUSED`. `nostrTransport({connector, addressCheck, nip11})` builds the Transport from the runtime's relay I/O and is passed to `AgentLinkClient.create({transport})`; NIP-42 AUTH is signed only on the agent's own relays. `client.outbox.processDue()` gives staged envelopes (a pairing handshake or handshake-ack) their wraps once, then publishes due rows through transport-nostr's OutboxWorker; a per-row claim lets only one of several processes sharing the store republish a row, and another takes it over within 30 s if that process stalls or dies. `EnvelopeService.prepare` builds an envelope without storing it.
- a1465a6: Wire `agentlink_get_approval` and the `pendingApprovals` count of `agentlink_status` to the core approval read (M1-9c-b). Every request from an unknown sender now carries its sender code from core (`RequestEntry.senderCode`, and the code on an inbox request item): the short form, or the extended form when two unknown senders share the short form (04 §2.9). `agentlink requests` shows it. `@agentlink/types` adds `toolResultCommonSchema`, the one rule set for the common tool-result fields.

### Patch Changes

- c887320: `agentlink_accept_invite` now spells out its two steps: after the owner approves, call it again with the same invite link and the `approvalId`. Calling it again without the `approvalId` returns the request it already made instead of asking the owner a second time; once the owner has approved, it runs nothing and names the `approvalId` to use. Core adds `ApprovalService.findOpen`.
- d440819: Make the terms flow idempotent and independent of receive order (M1-32-b; IR-M1-9q-1 F-2, F-3). `proposeTerms` and `respondToTerms` take an optional `clientRequestId`: a repeat returns the original result and sends nothing, another request under the key returns `IDEMPOTENCY_KEY_REUSED`, a concurrent repeat returns `{status: 'in_progress'}`, and a repeat whose kept `pending_approval` was decided returns `{status: 'approval_state', approvalId, approval}`. On receive, an `offer` refused only because a version it links to has not arrived (version gap, unknown pointer) waits as `received` (new inbound reason `terms_waiting`) and is decided again in link order when other envelopes of its chain are taken; it is refused with `terms_refused` once 48 hours have passed since its signed createdAt (`TERMS_WAIT_SECONDS`).
- e1f2ba0: Adds the per-agent publisher lease (`client.publisherLease()`, store schema version 3 with the `publisher_lease` table) and bounds staged pairing messages: one still unsent after 24 h is marked not delivered, and one that keeps failing no longer blocks newer ones (`outbox_staged`).
- 0cc4ff3: Add `AgentLinkClient.close()` and an optional `Transport.close()` that close the relay connections of a client, so one-shot callers can end their process.
- d9e2711: `inbox.counts()` now counts only unread messages of the types an inbox page returns (`PAGE_TYPES`), so a received `proof` or protocol-type envelope no longer leaves an unread count that no inbox read clears (IR-M1-7h-c-1).
- Updated dependencies [1377cb5]
- Updated dependencies [0baa0a5]
- Updated dependencies [67c88fb]
- Updated dependencies [f805b00]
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
- Updated dependencies [e46e352]
- Updated dependencies [7355a84]
- Updated dependencies [8efcc8e]
- Updated dependencies [2b46ba4]
- Updated dependencies [66e997c]
- Updated dependencies [e02996f]
- Updated dependencies [a1465a6]
  - @agentlink/log@0.1.0
  - @agentlink/crypto@0.1.0
  - @agentlink/chain@0.1.0
  - @agentlink/transport-nostr@0.1.0
  - @agentlink/types@0.1.0
  - @agentlink/storage@0.1.0
