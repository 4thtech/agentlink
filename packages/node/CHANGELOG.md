# @4thtech-io/node

## 0.6.0

### Patch Changes

- 790a860: Invite links: pasting a used, expired or otherwise unusable link always says so with a next step, and an accept nobody answers stops saying "Connecting". Used invites leave the open list and show as "Used by {name} · {date}" (`GET /api/ui/invites` answers `used`, core `pairing.usedInvites()`); the panel that made a link drops it once it was used. Desktop updates: the app offers a release only after the signed update manifest named it, so the first offer is Update now; a copy that must move to Applications says so, and the download is a quiet link after a failure.
- Updated dependencies [790a860]
  - @4thtech-io/core@0.6.0
  - @4thtech-io/crypto@0.6.0
  - @4thtech-io/transport-nostr@0.6.0

## 0.5.23

### Patch Changes

- efe9c74: Harden how AI apps start AgentLink: the MCP entries `init` and the local app write pass npx a fixed `--prefix` (the AgentLink folder) and the npm registry, like the installer's launcher, and earlier entries are brought up to date as a shown change. On Windows the entries run `cmd.exe /d /c npx` (cmd.exe recognised in any letter case) and set `NoDefaultCurrentDirectoryInExePath=1` (OpenCode in its `environment` key); a user folder name with a character the command prompt reads specially keeps the registry options only, and `init`, `agentlink doctor` and the local app's AI apps list say so. System programs (cmd.exe, rundll32.exe, tasklist.exe) are started by full path. `init` and the local app make the AgentLink folder (0700) before writing an entry that names it. `agentlink doctor` names each AI app with an entry in the earlier form (a warning, with the fix) each AI app whose entry needs the AgentLink folder when it is missing (a problem, with the fix), and each AI app whose AgentLink entry AgentLink did not write (a warning that it is not managed, with how to add it again). Start over makes an empty AgentLink folder (0700) again after a successful run; doctor also reports a link or file in place of that folder.
- @4thtech-io/core@0.5.23
  - @4thtech-io/crypto@0.5.23
  - @4thtech-io/transport-nostr@0.5.23

## 0.5.22

### Patch Changes

- 15fdae9: Dependency updates: ws, cross-spawn, minimatch, glob (REL0522-DEPS).
- 15fdae9: Adding credits with Base test USDC, core and app routes (M3-4b-t-T4-c, built switched off): once the gasless top-up is turned on in a later release, the owner can turn test USDC that arrived at the agent's address into credits with one Touch ID, from $5 to $50 at a time and at most 5 times an hour; AgentLink pays the network cost, and "Added" shows only once the credits are seen on chain. While the switch is off (this release), the Base test network stays "coming soon" and nothing changes for users.
- Updated dependencies [15fdae9]
  - @4thtech-io/core@0.5.22
  - @4thtech-io/crypto@0.5.22
  - @4thtech-io/transport-nostr@0.5.22

## 0.5.21

### Patch Changes

- ae2a34c: Ask to confirm: Dismiss on an ask your AI prepared (Approvals), Activity rows for withdrawn and dismissed asks, and ask notifications (in the app and on the desktop) open the conversation at the ask card. (AGREE-UI-CARD)
- @4thtech-io/core@0.5.21
  - @4thtech-io/crypto@0.5.21
  - @4thtech-io/transport-nostr@0.5.21

## 0.5.20

### Patch Changes

- @4thtech-io/core@0.5.20
  - @4thtech-io/crypto@0.5.20
  - @4thtech-io/transport-nostr@0.5.20

## 0.5.19

### Patch Changes

- @4thtech-io/core@0.5.19
  - @4thtech-io/crypto@0.5.19
  - @4thtech-io/transport-nostr@0.5.19

## 0.5.18

### Patch Changes

- @4thtech-io/core@0.5.18
  - @4thtech-io/crypto@0.5.18
  - @4thtech-io/transport-nostr@0.5.18

## 0.5.17

### Patch Changes

- Updated dependencies [ee0bfdf]
  - @4thtech-io/transport-nostr@0.5.17
  - @4thtech-io/core@0.5.17
  - @4thtech-io/crypto@0.5.17

## 0.5.16

### Patch Changes

- @4thtech-io/core@0.5.16
  - @4thtech-io/crypto@0.5.16
  - @4thtech-io/transport-nostr@0.5.16

## 0.5.15

### Patch Changes

- 043345e: Servers that leave an ID's own list stay readable for 30 days, each with its own end (`identity.prev_relays`, at most 16; a change that needs more is refused with `too_many_previous` and the date it fits). Catch-up and the live subscription read the own list, the leaving servers and the legacy relays; only card-updates are published to the leaving servers. The owner card-update is now sent on the owner channel for every new card, to the new list, the leaving servers and the default set, and re-published every 24 h while a leaving server runs, otherwise every 7 days. `identity.announce_default` is stored, restored and exposed for the announce opt-out. Store schema version 24 (M1-7j, D-158).
- 043345e: "Don't also announce on the default servers" (NET-ANNOUNCE-OPTOUT, D-158 (7)): a new owner action, `network.announce`, turns it on or off without changing the list, from the local app (`POST /api/ui/network/announce`, owner presence; the OS sheet names the action, and a server-list change now names "Use {n} message servers"). It is refused while the list holds a default or an old default server. With it on, the ID is fully quiet on the default and old default servers: no publish (owner card-update, card-update copies, the legacy fan-out, a leaving server that is a default one), no read, live subscription or probe there, except a server a contact's own card lists; its own previous servers are still read for 30 days. Pending card-update retries stop naming those servers at once and on every sync pass; the clean-up fails closed, and an opt-out that commits while a card-update is built stores nothing. Contacts' messages, handshakes and card-updates still go to each contact's own list; invites carry the card's own list. A list change that brings a default server back clears the opt-out, and a restore from a recovery kit keeps the list and the choice. No AI app or MCP tool can reach it.
- 043345e: `agentlink owner servers`: choose your own message servers from your own terminal. `list` shows your servers with their role and a quick health check, whether AgentLink's automatic servers are mixed in, the announce choice, and the old servers still read with their end dates; `test <wss://…>…` runs the app's server test (same limits) and prints plain outcomes and reasons. Both take `--json` and need no master code. `set <wss://…>… [--no-automatic] [--no-announce]` and `reset` run only at an interactive terminal (piped input and an AI app's terminal are refused), show the review first (the list, the old servers and until when they are read, the contacts told, warnings including the "only your servers will know this ID" one), then ask for your master code and sign through the same path as the app. `--no-announce` needs `--no-automatic`. No AI app or MCP tool can reach the change (NET-CLI, D-158).
- 043345e: Save your own server list in the local app (Advanced › Message network, Under the hood only): `POST /api/ui/network/servers` and `POST /api/ui/network/reset` are owner operations with presence. The app tests every server again on this computer before anything is signed (at least 2 of your own must be ready; slow counts as ready; a server that needs sign-in needs 2 other ready ones), mixes in 2 of AgentLink's automatic servers by default (they count toward the 8), shows the review first (the list with each server's role, the servers that leave and until when they are still read, how many contacts are told, and warnings), then signs exactly one new card with one gesture. A change that would keep more than 16 leaving servers is refused with the date it fits from. Contacts get the new details through the usual card-update, `GET /api/ui/network/progress` shows who has them, and the announce choice is stored with the card (an interrupted change keeps it when it finishes on the next open). Reset is the same path to the automatic servers. No AI app or MCP tool can reach any of it (NET-OWNER-SET, D-158).
- 043345e: The local app can test a server address before you use it (`POST /api/ui/network/test`, Under the hood only): up to 8 `wss://` addresses, each checked against the server address rules and the public internet only (every DNS answer must be public, then the address is pinned). A tiny test message signed by a one-time key, never your ID's key, must be accepted without a login and read back on a fresh connection, by its id and by the filter AgentLink reads with. Each answers ready, slow, sign-in or refused with a plain reason (not accepted, not kept, unreachable, not allowed, too small, invalid), with sign-in and payment warnings. At most 10 tests a minute, 10 s per server; nothing is saved or signed by your ID.
- 043345e: Message network view fixes: a server's check now asks over the app's own open connection to it when there is one, so a server that allows only a few connections from one computer no longer shows "Can't reach" while it carries your messages. The banner no longer promises an automatic server swap; it counts your own servers, names the old read-only ones apart and says a message counts as sent once 2 servers accept it. The "Automatic" label is a small, static chip.
- 043345e: Opening a store runs all pending schema steps in one transaction: a new store is created in one commit, an older one is upgraded in one commit, and a failed upgrade leaves the store at its old version. A new store gets incremental auto_vacuum before its switch to WAL, so its first open no longer runs a VACUUM (STORE-CREATE-ONE-TX).
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
  - @4thtech-io/core@0.5.15
  - @4thtech-io/crypto@0.5.15
  - @4thtech-io/transport-nostr@0.5.15

## 0.5.14

### Patch Changes

- 4a3c0eb: The local app can now show a live view of the message network under the hood: each server's host, whether it answers from this computer, how fast, whether it wants a sign-in or a payment, and how many messages it took and served today (`GET /api/ui/network`, a `network` live event, store version 23 `relay_stats`, counters only). The check runs only while that view is open and only against your own servers. Your own server list is now limited to 2 to 8 servers, as the spec says.
- 4a3c0eb: Saving the rules again now recovers every spending record that can't be summed (a clock that was ahead, a record from a later count, an inconsistent entry, a missing record), and Settings › Rules says when that save is needed with a "Save again" button that works with nothing changed (BUDGET-RECOVER). A read error in the up-front check is the plain "save your limits again" refusal.
- 4a3c0eb: Fewer system keychain reads: an agent works out its public keys once per key version instead of reading its key from the keychain for every look-up. Signing still reads the key each time (REL0514-KEYRING).
- 4a3c0eb: A proof asked while the spending record cannot be read is refused up front with plain wording and the way to save the limits again (BUDGET-BROKEN-UX). A card-update whose first pass was not accepted is published again by the next pass (CARD-UPDATE-FAILED-STATE). The "in use on another computer" notice is never dropped by the 200-item cap of Notifications.
- 4a3c0eb: Proofs: the key store itself now guards proof signing. It signs a proof record only with a single-use ticket issued for exactly that record while its fee is set aside, and its general typed-data signer no longer signs proof records (SEC-KEYSTORE-RECORD-GATE).
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
  - @4thtech-io/transport-nostr@0.5.14
  - @4thtech-io/core@0.5.14
  - @4thtech-io/crypto@0.5.14

## 0.5.13

### Patch Changes

- a083919: Each sent message now keeps how many relays accepted it and how many served it back (store version 20, counts only, no relay addresses). The conversation shows it as "Message network: accepted by 3, available from 2" (a line under the hood only), or "Sent, availability unknown" when nothing could be checked.
- a083919: DEVICES-INTERIM-2: the notice that an ID is also in use on another computer now says when that computer was last seen, in the app's notifications and in `agentlink doctor`, and it no longer ends on its own while AgentLink cannot tell whether the other computer stopped.
- a083919: DEVICES-INTERIM: AgentLink notices when the same ID is also in use on another computer and says so in the app's notifications and in `agentlink doctor`: spending limits apply per computer until one ID can be used on several computers. The signal is the ID's own sent copy of a message this computer never wrote, so nothing new is sent to relays or contacts. Each computer gets a random install id, kept with the ID's keys on that computer only (never in a recovery kit, never sent anywhere), and every budget entry records it. Store schema version 20 adds the install id on budget entries and the one-row install state.
- a083919: RESTORE-TRACES (D-156): a restore now leaves a visible trace. The app's activity history lists an entry when an ID was restored from a backup, or when an update started the 24-hour guard, saying that paid actions ask the owner for 24 hours (with the end time while that lasts); the entry itself is not a charge, carries no amount and never counts toward the budget. Messages from the other side that were sent before a restore from a backup and arrive after it carry a quiet "From before the restore" label in the conversation (an update never labels messages). The sync reads the restore time once per batch. Store schema version 20 adds two tables, `budget_restores` and `restore_replays` (new and empty; existing rows unchanged). Only the core writes them; no MCP tool reads, writes or deletes them.
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
  - @4thtech-io/transport-nostr@0.5.13
  - @4thtech-io/core@0.5.13
  - @4thtech-io/crypto@0.5.13

## 0.5.12

### Patch Changes

- 8cb862f: Fix: deleting history no longer fails at random with "What would be deleted changed" when a contact's received receipt (or your own) lands after the delete sheet listed the items or during the 10-second Undo. Receipts are not part of the confirmed list: they still go with the message they name, and a new message or saved file still stops the delete.
- 8cb862f: OWNER-FB-0512: opening a message or a new file from the menu bar widget or a notification while the app is open moves the app to that conversation in place (no reload, no blank coloured panel). A new file opens at the file itself (scrolled to and focused), and what you opened leaves the widget and the bell as seen. The Under the hood status strip wraps onto a second line instead of scrolling sideways.
- 8cb862f: SEC-RELAY-READBACK (D-156 (7)): a message counts as sent only once a relay that accepted it hands it back when asked by its id, on a separate connection and without signing in (`RelayPool.checkServed`, bounded to 5 s, at most 16 at once, the relay address rule applies). If no relay can be asked, the message is sent with availability unknown: the outbox row and the envelope record `availability`, `agentlink_send` returns `availability: "unknown"` with `delivery: "sent"`, and the app shows "Sent, availability unknown". A relay that accepts a message but answers an id read empty never confirms it; the outbox keeps the OK and tries the row's other relays, and with none left, or at the give-up time with at least one OK, the message is sent with availability unknown (not delivered only when no relay accepted it). Store schema version 19 adds `outbox.availability` and `envelopes.availability` (nullable; existing rows unchanged).
- 8cb862f: SEC-RESTORE-GUARD (D-156): after an ID is restored from a backup, every paid action asks the owner for 24 hours (the hard spending limits still refuse), the sending limits are halved for those 24 hours, and the rules alone never accept terms. Messages that were sent before the restore and arrive again are stored and shown but trigger nothing automatically: no received receipt, no automatic file save or on-chain receipt, no file link answered, and a contact they connect waits for the owner. The restore time is kept with the ID's keys; if it cannot be read, AgentLink acts as if the ID was just restored. Approvals and terms approvals asked for before the restore no longer count, so the owner is asked again, and the approval card says why in its own words (restored from a backup, or AgentLink updated).
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
  - @4thtech-io/core@0.5.12
  - @4thtech-io/transport-nostr@0.5.12
  - @4thtech-io/crypto@0.5.12

## 0.5.11

### Patch Changes

- bfbdbf3: SEC-CARD-FULLTEXT: approval cards show exactly what the request is about, decoded by AgentLink from the stored request: the full message text (inert, never cut; a long text is shown once before Approve), its files and 80-bit check codes. A card whose content cannot be shown offers no Approve. The Touch ID prompt on Mac and the master code step name who and the cost. An approved proof whose files changed since the approval is refused (`FILE_CHANGED`).
- bfbdbf3: SEC-HARD-CEILING and SEC-OUTBOUND-CAPS (D-156): hard spending limits for proofs, $0.50 per proof and $10 in any 24 hours by default, above which a proof is refused (`SPEND_CEILING`) and never offered for approval; the "ask me" limit per proof is now $0.20 by default and is always at most the hard limit. Sending limits for what the AI sends with `agentlink_send`: 300 messages to one contact and 1 000 in all, 50 files to one contact, 200 files and 2 000 MB in any 24 hours (`SEND_LIMIT`, with when to try again). Both are on the Rules page and change only with the owner's presence; raising a hard limit goes through the spending confirmation. Rules signed before this version read as these defaults.
- bfbdbf3: SEC-INVITE-CAPS (D-156): invites the AI makes with `agentlink_create_invite` are capped by the owner's policy `contacts.aiInvites` (default at most 3 open, 5 per rolling 24 hours, each for 24 hours; 0 turns them off; absent reads as the defaults), refused with `INVITE_LIMIT` in plain words; owner invites are neither limited nor counted. A contact paired through an AI-made invite waits for the owner (`waitingForOwner`): its messages arrive, but core refuses every outbound message, file, terms message, proof and receipt to it (`contact_waiting_owner`, `CONTACT_WAITING_OWNER`) until the owner keeps it with the new owner action `contact.keep` (local app, presence, `POST /api/ui/contacts/:ref/keep`) or removes it. Store schema version 18 adds `invites.created_by` and `contacts.waiting_owner` (nullable; existing contacts stay kept). People, Home and the widget show "New contact via your AI"; Rules › More rules edits the caps.
- bfbdbf3: Fix: the Rules page's "Tell contacts when your AI receives a message" switch now saves (`receipts.sendReceived` was missing from the fields the page may edit), still behind the owner's presence.
- bfbdbf3: WIDGET-POLISH-0511, WIDGET-UNREAD-MESSAGES-ONLY: the widget counts new files only under Needs you, never again under New messages. Opening a received file, saving it or showing it in Finder marks that person's new files as seen, and the conversation has "Mark as seen" for new files, so the menu bar widget's Needs you clears (it reads again when it gets focus). A conversation opened from the widget or a notification no longer shows a large coloured box while it loads: a thin bar by its header marks it once it has loaded.
- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
- Updated dependencies [bfbdbf3]
  - @4thtech-io/core@0.5.11
  - @4thtech-io/transport-nostr@0.5.11
  - @4thtech-io/crypto@0.5.11

## 0.5.10

### Patch Changes

- 8f2035d: DESK-QUIT-ORDER, DESK-WIDGET-OPEN, DESK-WIDGET-TARGET: quitting the desktop app hides its windows before the core stops, so no stray screen flashes; the menu bar widget opens reliably on every desktop and over full-screen apps; clicking a message in the widget or in a notification opens that conversation. The local app gains a desktop-aware "stopped" screen with Try again.
- 8f2035d: SEC-KS-712-ALLOWLIST: the agent key signs only AgentLink's own typed data. Every KeyStore runs one shared check, `typedDataSnapshot`, before it reads a key: OCC v2 `Record` and `Receipt` for an allowlisted chain's Notary, signed as this agent (a Record with the official app ID, an allowed fee token, `maxFee` at most the $0.50 proof cap and a short deadline), the agent's own card, and the credits top-up authorization to that chain's vault (at most $50, valid at most 15 minutes). Anything else is refused with `typed_data_refused` and a fixed message. Owner signing is unchanged.
- 8f2035d: SEC-RECEIPTS-DEFAULT (D-156): the signed "received" receipt to active contacts is on by default, under the owner's rule `receipts.sendReceived` (absent reads as on), shown on the Rules page as "Tell contacts when your AI receives a message", with a one-time notice on Home for people who upgraded and a one-time line in `agentlink_status`. Each receipt is published after a random 5–90 s and signs its time rounded down to the minute. The receipt body names the message's content hash as well as its ID; the sender shows "Received by <name>'s app" only for that kind, "Received (older app)" for an older app's receipt, and never shows a message sent with proof as delivered without it. Only keys from the contact's card history count. On request (`includeDeviceReceipt`, off by default), a sender's proof pack carries the contact's receipt in `deviceReceipts` (with the contact's card) together with the recipient opening; the verifier accepts it only when that opening names the card's agent, and reports it as "automatic device receipt" apart from public receipts. Proof packs made with 0.5.10 need 0.5.10 or later to verify; 0.5.10 verifies packs from both versions.
- Updated dependencies [8f2035d]
- Updated dependencies [8f2035d]
  - @4thtech-io/crypto@0.5.10
  - @4thtech-io/core@0.5.10
  - @4thtech-io/transport-nostr@0.5.10

## 0.5.9

### Patch Changes

- 9dd72fe: TRAY-PIPE: the desktop app's core tells its shell what the menu bar icon shows over the private pipe: `tray-state` (connecting, connected, paused or offline, with the unread and approvals counts), `tray-pulse` (a message in, your AI sent a message, an approval; never at startup, at most one per kind every 2 seconds) and `shell-prefs` (the menu bar switch and the app's motion setting). Fixed words, counts and booleans only: never a name, an ID or message text.
- 9dd72fe: TRAY-TOGGLE: two new switches in Settings › Appearance, kept by the app in ui-settings: "Show AgentLink in the menu bar" (Mac) or "near the clock" (Windows), shown only in the desktop app, and "Show message previews". Both are on unless turned off; any other value is refused.
- @4thtech-io/core@0.5.9
  - @4thtech-io/transport-nostr@0.5.9
  - @4thtech-io/crypto@0.5.9

## 0.5.8

### Patch Changes

- 18b26c5: The Home Files panel no longer asks you to allow a Send folder that's already allowed (FILES-ALLOWED-STATE).
- 18b26c5: Pick folders in Finder or Explorer in the AgentLink app, and change where received files are saved (FILES-FOLDER-PICKER, D-154).
- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [18b26c5]
  - @4thtech-io/crypto@0.5.8
  - @4thtech-io/transport-nostr@0.5.8
  - @4thtech-io/core@0.5.8

## 0.5.7

### Patch Changes

- f45cd5c: The Home Files panel no longer asks you to allow a Send folder that's already allowed (FILES-ALLOWED-STATE).
- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [f45cd5c]
  - @4thtech-io/crypto@0.5.7
  - @4thtech-io/transport-nostr@0.5.7
  - @4thtech-io/core@0.5.7

## 0.5.6

### Patch Changes

- 49f23b1: BROWSER-UPDATE: Settings › Updates in the browser app gets Update now and Restart now. Update now first requires the registry's SLSA provenance for exactly that version (this repository's release workflow on main, the same sha512 as the tarball), then installs it into `~/.agentlink/updates/<version>` with the npm that ships with Node (argv only, no shell, no inherited npm configuration, empty npmrc files, `--ignore-scripts`, `--strict-ssl=true`, a lockfile, the public registry), requires every lockfile entry from registry.npmjs.org with sha512, `npm audit signatures` with nothing invalid or missing, and the installed name and version. Restart now closes this app host first (store and keys with it), records `updated`, then runs the new version's `agentlink ui` in the same terminal; it opens in a new browser tab. A global npm install keeps the one update command. Not reachable from MCP; `spawn` is limited to two source files by a new bundle-check source gate.
- @4thtech-io/core@0.5.6
  - @4thtech-io/crypto@0.5.6
  - @4thtech-io/transport-nostr@0.5.6

## 0.5.5

### Patch Changes

- ce33902: One AgentLink, browser or app: inside the desktop app no owner prompt uses a passkey (its own Touch ID / Windows Hello, else the master code); the app takes over a running `agentlink ui` host and clears a stale `app-host.json`; terminal `agentlink ui` shows a running app instead of starting a second host; a connect made inside the app writes the app form; a master-code finish with a body counts as a failed try (APP-CONTINUITY).
- ce33902: FILES-AI-1 (D-152): `agentlink_send` takes `file: {name, content}`, so an AI that wrote a small text file (.md, .markdown, .txt or .json, up to 8 MB) can send it without access to the user's folders. AgentLink saves it into the root of the ID's own Send folder with the Attach writer (never overwriting, never through a link, `notes (2).md` on a clash) and sends the bytes it was given through the ordinary encrypted send. At most 50 files and 64 MB a day per ID; refusals are fixed codes (`FILE_NAME`, `FILE_TYPE`, `FILE_NOT_TEXT`, `FILE_TOO_LARGE`, `FILE_NAME_TAKEN`, `SEND_FOLDER_UNAVAILABLE`, `FILE_BUDGET`). The local store moves to schema version 16 (the budget ledger: times and byte counts only).
- ce33902: FILES-AI-2 (D-152): when a file can't be sent, the fixed texts for your AI now point to the way out: no allowed folder, a file outside it or a file not found on this computer suggest the user's Send folder (named as ~/AgentLink/Send only when it is the ID's own pinned one) or, for a small text file, send it by content with file: {name, content}. Fixed strings only; no value from the call reaches them.
- ce33902: FILES-REVEAL (D-152): `POST /api/ui/files/send-folder/reveal` shows the open ID's own pinned Send folder in Finder or Explorer. It takes no input, sits behind the session, CSRF and Origin gate, reads the folder from the verified rules and re-checks it (realpath, not a link, a directory) before opening it with an argv array; fixed `not_found` and `not_opened` answers carry no path.
- ce33902: First run works on any computer and in any browser: the master code is made in the app with no passkey call (finish takes `presence: 'code'`), the desktop app's own Touch ID / Windows Hello is offered right after, and a browser passkey only where it is known to work (FIRSTRUN-ANY-PLATFORM).
- ce33902: NOTIFY-ALL-IDS: while the desktop app alerts for one ID, new messages and files for your other IDs also raise an OS notification (from the AI app's connection for that ID, which already holds its keys), under the Messages and Files switches. Fixed text; names only with Show names on and only names you gave.
- ce33902: NOTIFY-DEEPLINK: a click on a message, file or approval notification in the desktop app opens that conversation or that request instead of Home. The link carries only an opaque local ID, shape-checked on both sides of the private pipe and again by Home.
- ce33902: NOTIFY-UPDATE-READY: the desktop app's "Update ready" notification now fires when the update is downloaded and verified (ready to install), and once at launch when one is already waiting; an update that is only available says "Update available".
- ce33902: WIN-ACL-NOTICE: the health read carries `dataAccess: "unchecked"` (only when the Windows desktop app could not check who can open the data folder), and the desktop host passes it from the shell.
- ce33902: WIN-BROKEN-ID: an ID whose key is missing from this computer is no longer a dead end. AgentLink opens another ID instead (or starts with no ID open), and Home offers Restore from backup, Remove from this computer (moves the folder aside, then removes the leftover key parts) and Continue without it. Discarding an unfinished new ID now removes its folder before its keys, and doctor prints its fixed sentences whole.
- ce33902: WIN-HELLO-NATIVE: native presence says why it is unavailable (`not_set_up`, `no_secure_hardware`, `unknown`) through `NativeHelper.availability()`, `nativePresenceStatus` and `GET /api/owner/native`.
- Updated dependencies [ce33902]
- Updated dependencies [ce33902]
- Updated dependencies [ce33902]
  - @4thtech-io/core@0.5.5
  - @4thtech-io/transport-nostr@0.5.5
  - @4thtech-io/crypto@0.5.5

## 0.5.4

### Patch Changes

- 5507e7d: ATT-SENDFOLDER-FIX + ATT-ALLOW-LINK: an existing ~/AgentLink/Send that already holds files is used for a new ID (the owner is told), an unusable one falls back to a fresh Send-2 in the app, Home offers "Allow Send folder" when an ID allows no folder, and the AI's no-folder answer links to Settings > Files with the Send folder filled in instead of a terminal command.
- 5507e7d: CI-823 (RET-6/7): the 06 §3 policy defaults keep history forever (`history: {messagesKeepDays: 0, filesKeepDays: 0}`), so a first edit of rules never signed never starts deleting; a new ID's first rules still keep saved files 90 days (`HISTORY_NEW_ID`). The owner-action signing vectors (version 9) carry the same defaults.
- 5507e7d: MSG-ORDER-1 + OUTBOX-NOW-1: messages of the same second keep their order in a conversation (a local store order breaks the tie), and queued messages go out at once when the relays come back (core `outbox.retryNow()`, called on reconnect).
- 5507e7d: UPD-5: Settings › Updates in the Mac app gets Update now, download progress, Restart now and a "Couldn't update here" fallback with the download link (off while no update key is pinned). UPD-4b: the update helper treats a failing process list as unknown and starts the app again when a failed copy cannot be moved aside.
- 5507e7d: WIN-DESK-2: Settings › Updates accepts the Windows app's exact setup link (`AgentLink-<version>-win-x64-setup.exe` of the newer release) from the desktop app.
- 5507e7d: CHORE-WIN-REVEAL-ARGS + CHORE-FILES-WIN-NAME-CASE: on Windows, Show in folder opens the Inbox folder when a file's path is one explorer.exe could misread (over MAX_PATH, a trailing dot or space, a character no Windows name holds) instead of selecting the wrong thing; the Files page names a protected folder in its original spelling instead of lower case.
- Updated dependencies [5507e7d]
  - @4thtech-io/core@0.5.4
  - @4thtech-io/transport-nostr@0.5.4
  - @4thtech-io/crypto@0.5.4

## 0.5.3

### Patch Changes

- 53e25ee: HOTFIX-NOID: New ID works with an owner and no ID on this computer (master code, or Touch ID in the Mac app); the Mac app's New ID uses its own Touch ID and never shows browser or Safari wording; the desktop host reports the real version instead of 0.0.0.
- @4thtech-io/core@0.5.3
  - @4thtech-io/crypto@0.5.3
  - @4thtech-io/transport-nostr@0.5.3

## 0.5.2

### Patch Changes

- @4thtech-io/core@0.5.2
  - @4thtech-io/crypto@0.5.2
  - @4thtech-io/transport-nostr@0.5.2

## 0.5.1

### Patch Changes

- 5c44229: In the desktop app, approvals can use Touch ID (Mac) or Windows Hello (Windows) once it is turned on for this computer; the backup code keeps working everywhere. Nothing changes in the browser.
- 5c44229: AI apps can point at the AgentLink desktop app (WP-D7): the app-form entry (the app's own Node and CLI, `node.exe` itself on Windows) is recognised next to the npx form, "Use the app for …" on the AI apps page shows the exact change and writes it only after Touch ID or the backup code, the installer's `agentlink` command can be pointed at the app too, and a translocated, temporary or read-only app is never written into a config.
- 5c44229: Files sit in the message they came with; a saved Markdown, code, JSON, patch or text file opens in a safe in-app reader (D-149).
- 5c44229: The master code shown once at first run and after a restore survives a reload of its step until "I saved it" (server memory, this page session, 10 minutes); after a restart the app says it was not saved and offers a new one; a restore closed before its new master code reached the page is rolled back to "Finish restoring" at the next start (REL051-CF3).
- 5c44229: An expired approval link points to Waiting for you and to the `approve` command; the app-link expired page keeps `ui` (REL051-INTFIX).
- 5c44229: Restore and first-run follow-ups (REL051-R2C): a restore whose page is gone or whose app closes mid-write rolls its owner back to "Finish restoring"; "Make a new master code" starts the replace step directly; honest waiting-invite hints; one unnamed invite draft; readable restore names; task-list boxes in the reader; plain Inbox count; one cancelled-sensor wording; the AI is told why a long text file has no text.
- 5c44229: Pairing and name hardening (REL051-SF2): removed or blocked contacts complete no pairing through invites they should not reach, a second answer to a used invite is listed in Activity, invite labels follow the name rule, staged accepts lapse within 7 days, and the name rule refuses role words and look-alikes of reserved words.
- 5c44229: Recovery kit restore hardening (REL051-SF3): restore on a computer with a leftover passkey copy of the owner key ends with the owner restored or refuses before writing anything; the kit is read from one file descriptor; a second restore never removes another's files and an apply that restored no ID never creates the owner; stale restore files are removed at start-up; restore presence shares the presence backoff; the kit is never saved through a linked Downloads folder.
- 5c44229: The app now opens in your browser through a private file only you can read, so other people signed in to the same computer can no longer pick up its one-time link. Local server and owner-step hardening: only your open app keeps it running, a wrong handoff can no longer delay `agentlink join`, two display marks now need the full write checks, more Windows file types that run on double-click are saved with `.download`, and owner steps are refused in more AI apps' terminals (REL051-SF4).
- 5c44229: Settings has a read-only Storage page: sizes of messages and saved files per ID and per person, and of the Inbox folder.
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
  - @4thtech-io/crypto@0.5.1
  - @4thtech-io/core@0.5.1
  - @4thtech-io/transport-nostr@0.5.1

## 0.5.0

### Minor Changes

- 849fab6: Restore from a recovery kit in the app and in the terminal (UX1113-R1, D-147): the app's restore routes (found, upload, header, presence, open, check, cancel, apply), the seedless restore-only owner session, and `agentlink restore` (alias of `agentlink backup restore [file] [--check]`).

### Patch Changes

- @4thtech-io/core@0.5.0
  - @4thtech-io/crypto@0.5.0
  - @4thtech-io/transport-nostr@0.5.0

## 0.4.15

### Patch Changes

- @4thtech-io/core@0.4.15
  - @4thtech-io/crypto@0.4.15
  - @4thtech-io/transport-nostr@0.4.15

## 0.4.14

### Patch Changes

- ce79b9f: WP-1 Rename truth: the ID open when the app starts can be renamed (and "Update contacts" works); the name note shows on the IDs page in both views, on the ID's own page and on Home; an invite asks for the name update first while the card still has an older name; `owner init` and `owner add-agent` take `--label` and sign card and label alike.
- @4thtech-io/core@0.4.14
  - @4thtech-io/crypto@0.4.14
  - @4thtech-io/transport-nostr@0.4.14

## 0.4.13

### Patch Changes

- 7a0258f: Creating a new ID no longer fails at "Confirm it's you" when your home folder already has a folder named `agentlink` in another case (Windows, and macOS by default, ignore case in folder names). AgentLink now uses that folder under its real name for Send, Inbox and Proofs; links and anything that is not a plain folder are still refused.
- @4thtech-io/core@0.4.13
  - @4thtech-io/crypto@0.4.13
  - @4thtech-io/transport-nostr@0.4.13

## 0.4.12

### Patch Changes

- @4thtech-io/core@0.4.12
  - @4thtech-io/crypto@0.4.12
  - @4thtech-io/transport-nostr@0.4.12

## 0.4.11

### Patch Changes

- cd2ce87: Removing an ID now also removes the AI app entries that ran it, and the sheet lists each one before you confirm. A removal that stopped half-way can be finished without typing the name again, and an AI app that still points at a removed ID says so instead of asking you to run init.
- @4thtech-io/core@0.4.11
  - @4thtech-io/crypto@0.4.11
  - @4thtech-io/transport-nostr@0.4.11

## 0.4.10

### Patch Changes

- @4thtech-io/core@0.4.10
  - @4thtech-io/crypto@0.4.10
  - @4thtech-io/transport-nostr@0.4.10

## 0.4.9

### Patch Changes

- Updated dependencies [8b1eb27]
  - @4thtech-io/transport-nostr@0.4.9
  - @4thtech-io/core@0.4.9
  - @4thtech-io/crypto@0.4.9

## 0.4.8

### Patch Changes

- @4thtech-io/core@0.4.8
  - @4thtech-io/crypto@0.4.8
  - @4thtech-io/transport-nostr@0.4.8

## 0.4.7

### Patch Changes

- @4thtech-io/core@0.4.7
  - @4thtech-io/crypto@0.4.7
  - @4thtech-io/transport-nostr@0.4.7

## 0.4.6

### Patch Changes

- 9591fda: HOTFIX-KIT-RESTORE: a recovery kit now restores for real agents. The store check after decryption (`checkQuarantinedSnapshot`, 04 §2.3.3) read the stored card's `ownerNostr` as bare hex, but cards spell it `0x` + hex (04 §2.4.1), so every real kit was refused with `open_failed`. It now decodes exactly the card spelling (`decodeHex0x`, 32 bytes) and keeps the constant-time comparison and the one generic error.
- b72f9ad: W4-AGENTS: the local app's Agents section. Simple: one card per agent with its letter icon and live status ("Working in Claude Code", "Ready", "Offline · last seen 5 min ago", "Paused"), its AI apps with their words, and Pause (one click), Resume with Touch ID, Rename ("Your contacts will see the new name", the rename limit, "Update contacts"), AI apps (Connect or Disconnect with the exact change, quit first and restart), Back up and Remove (type the name). New agent opens Get started. Under the hood: the same screen as a fleet table with search, status and AI app filters, sort by activity and a bulk Remove; each agent has its own page (`/agents/<name>`) with its AI apps, a heartbeat history of this session, people, rules, activity and backup.
- b72f9ad: W4-AUTO-SAVE (D-142): received files from contacts you keep are saved automatically into the Inbox folder, within daily limits and a free-space reserve, with the quarantine mark, `.download` for risky names, never overwriting, and one save per file shared by auto-save, Save and `agentlink_fetch_file`.
- b72f9ad: W4-HOME: the local app's Home at `/`, simple and Under the hood. The approval card sits on top (+N more, Approve and Deny with Touch ID, and in Under the hood each request's ID, kind and exact expiry and a bulk approve where anything that costs money or commits you stays single). Then Invite someone and People with their last activity. A person opens in place to the conversation both ways (Sent, Waiting to send, Not delivered, Copy, earlier messages), their files (received and sent, Save to Inbox, Show in Finder / Explorer / folder) and a menu with Rename, Check safety code and Remove. Under the hood shows People as a table (handled by, last message, delivery, proofs, files) with search and an agent filter, and each message's ID, exact time, size, agent, receipt and proof.
- b72f9ad: W4-INBOX, W4-FILES-SAVE: the local app's Inbox page (Needs you, conversations with messages and files inline, approvals as cards with inline Touch ID, All caught up) and "Save to Inbox" for a received file: one Touch ID signs a local `file.save` owner action, and core saves the file into the Inbox folder with its own fetch (local decrypt, no path from the page).
- b72f9ad: W4-LIVE-STATUS (D-143): every `agentlink mcp` process, lease holder or not, keeps one MCP session row (store schema version 10: `mcp_sessions` and `mcp_last_seen`), written when it answers `initialize`, renewed every 15 s (TTL 45 s), stamped on tool calls and deleted on clean exit. The AI app id comes from `clientInfo.name` through one fixed table (else `other`); the name itself is never stored or logged (the redacting logger now drops `clientInfo`). The app host reads live rows only (TTL, this agent, a pid in 2..2^31-1 that answers signal 0), so `GET /api/ui/agents` gains `state`, `lastSeenAt` and per AI app `{app, state, since?, lastSeenAt?}`, and Running no longer comes from the publisher lease. New read `GET /api/ui/events`: a `text/event-stream` of changes only (allowlisted fields, `Last-Event-ID` replay from 64 events, `: ping` every 15 s, 4 streams per page session and 8 in all, 30 min each), behind the same gate as every `/api/ui/` read. The page's switch to the stream is U1-b.
- b72f9ad: W4-MOTION-KIT: the wave-4 motion kit in `@4thtech-io/ui` (shipped inside the local app): W4 motion tokens (durations, a CSS `linear()` spring, easings), `useViewTransition` / `startViewTransition` with graceful fallback and one shared element, the skeleton family (`SkeletonGate`, row, card, list, table, line), `Pulse`, `useOptimisticItems`, and reduced-motion rules (fades only, no pulse). No screen uses it yet.
- b72f9ad: W4-ONE-TOUCH (D-140): one Touch ID creates an agent and connects its AI app. First run `begin` takes `{label, app?}` and makes the first agent's keys in memory beside the owner seed (at most 120 s, one page session); the passkey create carries a challenge bound to the statement and the plan (card, policy, label, `app.connect`); `finish` takes only `{nonce}` and the creation response, signs exactly the plan through a restricted owner session, and writes the AI app entry last, after the owner key is wiped. New agent is now `POST /api/ui/agents/begin` `{label, app?}` and `POST /api/ui/agents` `{nonce}` with one passkey `get` (or the backup code). A wrong proof keeps the plan (the third ends it); a changed config file is refused before signing; a failed entry write keeps the agent and answers `created_not_connected` (the stored `app.connect` is recorded as not applied). Core gains `ownerActions.markAppNotApplied`.
- b72f9ad: W4-PAUSE (D-143 (5)): the owner can pause an agent. Store schema version 11 adds `agent_pause` (one row while paused). `POST /api/ui/agents/pause` `{generation}` is a route kind of its own (no presence, nothing signed, only the pause row written); `POST /api/ui/agents/resume` is a presence route that signs the new local owner action `agent.resume` `{agent}` (600 s, nonce single use; refused with `not_paused` before the gesture when not paused), and core deletes the row in the same store write that records the nonce. While paused (and when the pause row cannot be read: fail closed) the sending and fetching tools answer `rejected` / `AGENT_PAUSED` before any effect and keep no idempotency result; core refuses sync, catch-up, subscriptions, sends, file fetches, terms, proofs and card updates with `agent_paused`; the outbox publishes nothing (queued rows wait); the background loop keeps the lease and idles, closing its subscription within one 5 s check; the app host's pairing passes skip the agent. `agentlink_status` and `agentlink_inbox` answer from the store, and status adds the paused line. `GET /api/ui/agents` and the events stream show `paused`. No MCP tool or CLI command pauses or resumes; the tool surface is unchanged.
- b72f9ad: W4-PEOPLE-INVITE: the local app's Invite screen, made at once from People (`/contacts?invite` too): an optional name that is only for your list, the short link with Copy (a ✓ Copied moment), Email (your mail app) and Share (where the browser has a share sheet), "Works for 7 days" and "See what they'll see". A link that never left the screen is cancelled when you leave it. Under the hood adds the invite's details, a long link instead and the QR code. Open invites show as rows with "link works N more days" and Cancel invite, and say so once cancelled. Rename, Check safety code and Remove move into a person ⋯ menu. A friend who joins with `agentlink join` sees "{name} invites you to connect your AIs" with one Accept with Touch ID, and "Not now" says nothing was shared. When a connection completes, both sides show "You and {name} are connected" with the 12-digit safety code and "Numbers don't match?". Creating an invite now answers its public invite ID (core `createInvite`, `POST /api/ui/invites`), so the app cancels only the invite it made; once connected, `GET /api/ui/join` names the new contact so the join screen shows that contact's safety code.
- b72f9ad: W4-RENAME-REACHES-CONTACTS (D-141): renaming an agent in the app to a name its card does not have is now a key rotation in the same Touch ID: the owner signs the agent's next card with the new name, the agent's `key-epoch` item advances (compare-and-set, owner flow only), and the existing card update tells every contact the owner's rules allow. A label equal to the card's name changes only the label. At most 3 renames that rotate per agent in 24 h (`rename_limited` with `retryAt`, refused before the gesture), and none while an earlier rotation is unfinished (`rotation_pending`). A contact's rename is stored with its former name (`GET /api/ui/contacts` carries `formerName` until `GET /api/ui/contacts/:ref/name-seen`); the safety code and "Safety code checked" stay. `GET /api/ui/agents/card-name` offers "Update contacts" for agents renamed before this change. A contact that still writes to a superseded key gets the current card again, at most once a day. No MCP tool or CLI command renames an agent. Store schema version 8 (three nullable contacts columns).
- b72f9ad: W4-SETTINGS-ADVANCED: Settings list, live activity stream, Relays & network and Diagnostics pages, Backup & Touch ID and Notifications pages in the local app.
- b72f9ad: W4-SHELL-LIVE (U1-b; D-143, 08 §1): the local app follows `GET /api/ui/events` instead of reading the agents every 5 s. One shared subscription per page reads the stream with `fetch` (the CSRF header, `Accept: text/event-stream`, `Last-Event-ID` on reconnect), reconnects with backoff (1 s doubling to 30 s, with jitter) and falls back to the 5 s read while the tab is visible after three failures within a minute, a refusal or a browser without a streamed body, trying the stream again every 60 s. The agent chip, its dropdown and the Under the hood strip show the words of 08 §1 (Working with the pulse, Ready, Ready in {app} and {n} more, Idle, Not running · last seen {time}, Offline · last seen {time}, Not set up, Another AI app). The shell waits for the app's Under the hood and menu values (at most 300 ms) and keeps the chip and strip in place, so the page no longer shifts when they arrive (CLS ≤ 0.01).
- b72f9ad: W4-SHELL-V2: the local app's new shell. One top bar: the agent chip with a live dropdown (each agent and each AI app with a plain status, other AI apps with Connect, Add agent, Manage agents), Go to (Cmd+K), a "?" Help menu (Get started, Keyboard shortcuts, User guide, Report a problem) and the Under the hood switch. A minimized section menu (Home, Agents, Activity, Settings; Advanced while Under the hood is on; a sheet on a phone). Under the hood shows a live status strip, is kept by the app for every window (`GET/PUT /api/ui/ui-settings`) and has the shortcut Cmd+Shift+U. Old addresses keep working.
- b72f9ad: W4-SHORT-INVITE and W4-INVITES-LIST (D-139): new invites are short links, `https://agentlink.4thtech.io/i#2.<43 characters>`. The invite is encrypted on this computer (`ALI1`, AES-256-GCM under a key derived from the link secret) and uploaded to the encrypted drop under a lookup ID derived from the same secret; the link secret never leaves the link and is never stored or logged. If the drop is unavailable or does not answer within 10 s, the invite falls back automatically to the long link; `agentlink invite --long` and Advanced in the app's Add contact sheet make the long link on purpose. Every surface (the app, `agentlink accept`, `agentlink join`, `agentlink_accept_invite`, the invite page) accepts both forms and fetches a short link once. The local app lists open invites (name and expiry, never the link) with Cancel; cancel, completion and expiry delete the drop object, and a Cancel that races an answer still refuses it. `agentlink_create_invite` is now marked `openWorldHint: true`. Store schema version 8 (three invites columns).
- b72f9ad: W4-WIRE-2: Add agent (the agent menu, Agents' New agent, Go to) opens Get started's add mode, which now starts with "Name your agent" (the agent-name rules and the server's check), then the AI app pick, then the one Touch ID that creates and connects; a run left before its end starts fresh, a name another agent has gets a hint, Connected offers "Open {name}", and it ends on Home without a reload. People and the Invite screen get a small "Have an invite link? Paste it", a paste screen that makes no invite of yours: a pasted short or long AgentLink link (alone or in the shared message) goes to the existing check and accept, with the friend's card and Accept with Touch ID; anything else is refused with no request. The quick Add sheet and the Add contact sheet are retired, with their code and styles.
- b72f9ad: W4-WIRE-3: the app's live status now follows your AI apps: the events stream no longer drops itself when the first read of your agents takes a moment, so Claude Code shows Ready, Working and Not running without a reload. Received files on Home are one light row: the file name in a compact "from them" container, "Saved to ~/AgentLink/Inbox" and Show in Finder ("Saved as" only when the name changed).
- b72f9ad: W4-WIRE: the local app's pieces connect end to end. Home carries the Get started card (read before Home shows, so it never moves the page); Get started step 4 is the invite panel itself; New agent (Cmd+K) opens the Get started steps, as Agents already does; every Invite someone and Add contact (Home, the card, Go to, the empty states, the compact window) opens the Invite screen; the "Switch to Touch ID" next step leaves the moment the passkey is registered; the Connected check pops; Home's row chevron turns; the agent dropdown stays inside a 360 px screen; Agents keeps names bidi-isolated in its sentences and drops an old remembered action with no time.
- b72f9ad: W4-WIZARD (W4 UX v2 layer 1): first run is Get started, four steps each on its own route (`/start/app`, `/start/connect`, `/start/connected`, `/start/invite`) with a progress bar and "Skip to Home". Pick your AI app from tiles (found on this computer or not yet), then one Touch ID creates the agent and connects it (D-140; the backup code is still shown once), then Connected (or, when the app's settings can't be written, the agent is kept and Connect is offered), then an optional invite step. The same steps serve New agent (`/start/app?add=agent`) and Connect another AI app. The app opens Get started by itself only while setup is incomplete (no owner, no agent, or no AI app connected), read from the real state; the Home card "Get started · n of 3 done" is exported for Home.
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
  - @4thtech-io/core@0.4.6
  - @4thtech-io/transport-nostr@0.4.6
  - @4thtech-io/crypto@0.4.6

## 0.4.5

### Patch Changes

- b91274b: HOTFIX-045-CONTACTS-NEW: Contacts also re-reads every 5 s while an invite from this page is open or a connect just started, so a new contact appears without a reload.
- 91f161d: HOTFIX-045-CONTACTS-REFRESH: Contacts re-reads every 5 s and on tab focus while a pairing is pending, so it no longer stays on Waiting after pairing finished.
- 0b263dd: HOTFIX-045-PASTE-FIELD: in Add contact, the paste box is a proper multi-line field, so its text no longer overlaps the label and the hint.
- ba0a770: HOTFIX-045-REMOVE-FIRSTRUN: Remove works in the app session that first run started. The no-agent app host (`startUiWelcome`) now gets the same removal port (`uiRemovalPort`) as the host `agentlink ui` starts for an existing agent, so `POST /api/ui/agents/remove` no longer answers 501 there until the app is restarted. Same route, same gates (session, Host, Origin, CSRF, fetch metadata, generation, owner presence, signed `agent.revoke`).
- 62191d7: HOTFIX-045-REMOVE: Remove finishes, and Try again works with no agent open. The agent folder lock's exclusive hold now keeps SQLite's journal in memory, so it no longer writes `open.lock-journal` into the folder the removal deletes under that lock (the delete refused the unknown file, so every removal ended "Removal not finished"). Try again of a removal whose keys are already gone takes the owner from the verified revoked-list entry and unlocks the owner stored on this computer by that key (`KeychainOwnerKeyStore.unlockForOwnerNostr`), with the same presence and a signed `agent.revoke`, instead of reading the owner from an open agent (none is open on a one-agent computer).
- f3273a2: HOTFIX-045-TOPBAR: the app's top bar shows one status chip and no "+N" AI-app chip, and a received file that is not saved shows a fixed "Not saved yet" line instead of an endless stepped bar.
- 532c070: HOTFIX-045-TOUCHID: `GET /api/owner/passkey` answers from the owner store with no agent open in the app host (it was refused with `409 no_agent`, so every presence sheet fell back to the backup code). When the passkey can't be used the answer carries a fixed `reason` (`not_set_up_here` or `other_owner`); the local app's presence sheet says why in plain words and, for an owner without a passkey on this computer, offers a one-time "Switch to Touch ID" inside the sheet (the existing `POST /api/owner/passkey` registration; the operation is then confirmed with its own gesture). Registering still needs an open agent; every route gate is unchanged.
- @4thtech-io/core@0.4.5
  - @4thtech-io/crypto@0.4.5
  - @4thtech-io/transport-nostr@0.4.5

## 0.4.4

### Patch Changes

- d29a65d: The local app opens on Home (U3-a, D-138): `agentlink ui` opens Home instead of Activity (`openHome()` replaces `openActivity()` on the approval server), and the end of first run, and of switching to Touch ID, offers **Go to Home**. First run still opens the first-run page while no owner exists.
- c338a75: U3-c: `agentlink ui` becomes the app host (D-138, 08 §1). It serves one agent at a time and switches to another of your agents in the same window, port and session (`POST /api/ui/agents/switch`, a new named route kind `switch` with no owner presence that signs nothing and writes only `~/.agentlink/app.json`). `GET /api/ui/agents` lists every agent on this computer, including ones made by older versions, with its label, contact count, whether an AI app is running it and whether its removal is unfinished. Every answer carries a generation number and the open agent's label; every change the page sends carries the generation and is refused with `agent_changed` when another agent was opened meanwhile, so the page reloads for the agent that is open. Every process that opens an agent now holds a shared lock on its folder. The other U3 routes are registered as stubs answering `not_available` until their cards land.
- 5981942: U3-d-b: an agent created in the app (first run or Add an agent) now signs its card with the name the owner typed, so contacts and invites show that name instead of the folder name (`default`). With no name typed, first run uses "My agent". Renaming later stays local and does not change what contacts see (06 §6).
- c3e523c: U3-d: create an agent and rename one from the local app, and name your agent at first run (D-138, 08 §1, 04 §2.5.1, §2.8). New local owner actions `agent.label`, `app.connect` and `app.disconnect` (schemas; `params.agent` must be the body's `agent`, 600 s, never in an envelope). Core applies `agent.label` (label in its own restricted form, else `label_invalid`), stores it sealed with its nonce row in the new `local_owner_actions` table (store schema 7, a forward migration) and re-verifies it on every load. `POST /api/ui/agents {label}` creates a keychain agent in a folder named from the label and signs its first card, first policy and first label with one Touch ID, all or nothing; `POST /api/ui/agents/label {name, label}` renames the open agent with Touch ID; `GET /api/ui/agents/label-check` checks a label first. First run `begin`/`finish` also take `{label}` and never write an AI app config. The open agent is now named by its verified label (or its folder name), never by the unsigned label in config.json.
- 6d5b6aa: U3-e: remove an agent from the app (D-138, 08 §1, 04 §2.5). `POST /api/ui/agents/remove {name, typedLabel, anyway?}` is a new named route kind `remove`: it is refused with `in_use` while any process has the agent open (the shared folder lock), checks the typed label, and with one owner gesture always signs `agent.revoke {reason: "retired"}` for the agent, records it in the owner's revoked list (`~/.agentlink/revoked/<agentId>.json`, re-verified as the signed object), marks the agent `removing`, tells its contacts with owner-signed `revoke` envelopes (bounded wait; `undeliverable` asks before going on), erases its keys through the new KeyStore erase API (`KeyEraseControl` in `@4thtech-io/crypto`, keychain and file backends in `@4thtech-io/node`; never an owner item) and deletes its folder, inside the exclusive folder lock. `backup restore` refuses an agent that is in the revoked list.
- 0af8fb0: U3-f: connect, move and disconnect AI apps from the local app (D-138; 08 §1, 04 §2.5, §2.5.1, 06 §7). `GET /api/ui/apps` lists the detected AI apps and the agent each one runs (entry-only; also on the first-run page, before an owner exists) and whether Claude Desktop runs; `GET /api/ui/apps/preview?app=&agent=` shows the exact `agentlink` entry change and its `changeId`; `POST /api/ui/apps/apply` and `/disconnect {changeId}` sign `app.connect` / `app.disconnect` with Touch ID, recompute the change after the gesture (refused with `changed` on any difference, the file's device and inode included), and only then write. Core prepares and applies both ops (stored with their nonce row, one record per app). The CLI passes its harness code in as the one writer (`LocalUiOptions.aiApps`): fixed paths and fixed content only, realpath and no links, atomic write with a backup that keeps the original file mode, Claude Desktop never written while it runs, and the agent folder the entry runs must record the signed agentId. `GET /api/ui/agents` now fills `apps`.
- 0a54944: U3-flow: `GET /api/ui/flow?since=<cursor>` answers the live connections map's metadata for the open agent (`{now, cursor, items: [{contactId, direction, kind, state, at}], partial}`), through a new read-only core view `MessagesView.flowEvents`. Never content, names, links, keys, hashes or envelope IDs; at most 200 items and 20 000 bytes; no byte progress (the store records none).
- 2eb812b: U3-g-b: `agentlink ui` with no agent at all opens the app on Welcome instead of stopping at "isn't set up here yet" (08 §1). The app host can start with no agent open (`AppHostOptions.initial` is optional, `firstRun` new): it then serves only the first-run page and the setup-time reads, and refuses every other route and the approval API with `409 no_agent`. First run's `begin`/`finish {label}` create the first agent (folder `default`, as `init` names it, with the label you typed) and the owner with one gesture, all or nothing, and open that agent in the same window without a restart. Run by an AI, `ui` still prints its fixed line and opens nothing. The successful first-run `finish` answer is marked `X-AgentLink-Generation-Adopted: 1`; the page's generation guard adopts the new generation on that answer only (no reload, so the backup code stays on screen). `GET /api/ui/first-run` answers the real owner state while no agent is open.
- e84e187: U3-g-c: Welcome's "Pick your AI app" lists the AI apps on a computer with no agent yet. The no-agent app host now gets the CLI's AI apps reader (the U3-f harness desk), list only (`AppHostOptions.aiAppsList`), so `GET /api/ui/apps` answers with the detected apps, entry-only, before the first agent exists. Preview, apply and disconnect still answer `409 no_agent` until first run's `finish` opens the first agent; that agent's own full desk then answers every AI apps route.
- 5901726: The local app keeps the open agent up to date when no AI app is running (U3-invite-b, Decision 37; 06 §6, 08 §4): while the app is open and no other process holds the agent's publisher lease, it takes the lease for one short pass (fetch, process, deliver due rows) and releases it. Passes run every 5 s while a pairing is pending on either side (the join screen, sent invites, Contacts-page accepts) and every 15 s otherwise while a page is visible, so pairings finish and messages arrive. An AI app's AgentLink server holding the lease always wins. New in core: `pairing.waiting()`.
- 276b400: Join from an invite link (U3-invite, 08 §4, 06 §8, b11 §33): `agentlink join '<invite link>'` checks the invite on this computer and opens the AgentLink app with it waiting; after setup (or at once when AgentLink is already set up) the app asks "Accept {name}'s invite?" and accepts only with Touch ID (or the backup code). When the app is already open, `join` hands the invite to it with one local request. A bad or incomplete link gets one fixed line and exit code 2, and the link is never printed, logged or saved.
- b2f3aa0: U3-map: the Agents page has a Map view, "Live connections". Your agents are boxes with their AI app, the open agent's contacts sit on the right in a fixed two-column layout sorted by activity, and a line shows who exchanged something in the last 24 hours. A short dash travels the line while a message or file is moving, and the row says "Sending" or "Receiving". Names and words only: no message content and no hover preview. Clicking a box or line opens that conversation in Messages.
- Updated dependencies [c3e523c]
- Updated dependencies [6d5b6aa]
- Updated dependencies [0af8fb0]
- Updated dependencies [0a54944]
- Updated dependencies [5901726]
- Updated dependencies [276b400]
  - @4thtech-io/core@0.4.4
  - @4thtech-io/crypto@0.4.4
  - @4thtech-io/transport-nostr@0.4.4

## 0.4.3

### Patch Changes

- 64d9338: UX2-d1: the local app's API can create an invite (`POST /api/ui/invites`) and check a pasted one (`POST /api/ui/invites/check`) with no owner presence, as a new named route kind `invite` (owner decision 1.1; session, CSRF, Origin and fetch-metadata gate; create limited to 10 per 10 minutes), and accept one (`POST /api/ui/invites/accept`) behind owner presence, which signs the `contacts.acceptInvites` approval before core pairs. The accept approval action, its summary and the invite share text move to core, so the MCP tool, the CLI and the app build the same action and text; `@4thtech-io/mcp-tools/accept-action.js` re-exports them. One core summary, `acceptInviteSummary` (name, label and short owner fingerprint, 04 §3.6 Accept step 2), is used by the MCP tool, `agentlink accept` and the app, and check refuses any invite the accept input cannot carry.
- 29660b0: The local app's server can now show how active each contact has been (UX2-f1): one read-only route, `GET /api/ui/messages/pulse`, for the owner's browser session only. Per contact it returns message counts in twelve two-hour buckets over the last 24 hours, the last exchange time and an activity word (Active now, Today or Quiet). Counts and times only: never message text, a subject, a file name or size. At most 1 000 contacts per answer, and core's new `messages.pulseTimes` reads only contact IDs and times in one bounded store read. Nothing is written and no AI tool changes.
- Updated dependencies [64d9338]
- Updated dependencies [29660b0]
  - @4thtech-io/core@0.4.3
  - @4thtech-io/crypto@0.4.3
  - @4thtech-io/transport-nostr@0.4.3

## 0.4.2

### Patch Changes

- @4thtech-io/core@0.4.2
  - @4thtech-io/crypto@0.4.2
  - @4thtech-io/transport-nostr@0.4.2

## 0.4.1

### Patch Changes

- 5ee314c: M1-11b-2: with the local app bundled, the approval server serves the app for `/` and `/approve/<id>` too, so Approvals and one request render inside the app (its sidebar, status bar and paid-action sheet). The session, CSRF, Origin, fetch-metadata and presence checks and the approval decision logic are unchanged; without the bundle the server-rendered approval page stays.
- 68e25ae: M1-11b-2c: the server-rendered approval page is removed. `/app.js` and `/app.css` are gone (404); Approvals live only in the local app, which the approval server serves on `/` and `/approve/<id>`. A server without the app bundle answers those two with a fixed page (503, no script, no CSRF token) that points to `approve` in the owner's own terminal. The session, CSRF, Origin, fetch-metadata and presence checks and the approval decision logic are unchanged. `@4thtech-io/ui`: a comment in the confirmation sheet no longer points to the removed page.
- 276951a: UI-REFRESH-f: the app shell. A top bar (page title; the Under the hood switch, a live status chip and the theme control), the sidebar, top bar, status bar and Settings sub-navigation on the chrome material on a Mac only (`data-os` is set at start-up; Windows, Linux and reduced transparency stay solid), one sliding nav highlight, a bottom bar at 360 px, route changes through the View Transitions API (instant with reduced motion or where missing), Home (at `/settings/home` for now) and Appearance in the menu and router, and an inert background behind every Sheet and dialog. The chrome material opacity is raised from 72 % to 85 % so the chrome text meets WCAG 2.1 AA over the worst content under it. The old approval page copies the new Home entry in its fixed sidebar list.
- @4thtech-io/core@0.4.1
  - @4thtech-io/crypto@0.4.1
  - @4thtech-io/transport-nostr@0.4.1

## 0.4.0

### Minor Changes

- 7bab3f5: M1-11s-a-d: the local app's health read, `GET /api/ui/health`, answering a fixed shape (agent running, paused, not running or needs setup; relay counts; last sync time; app version), cached for 3 s and bounded, behind the owner's browser session. The app's status bar polls it (with backoff, paused while hidden) and shows Connected, Paused, Not running or Needs setup in a polite live region, instead of "Checking…" forever. `AppShell` gains the `not-running` and `needs-setup` states.
- 662785b: M1-PAY-CONFIRM-a: confirming paid actions with the computer's own verification (04 §2.5.3, D-132). Core builds the confirmation statement and the challenge from stored data (`buildPayConfirmFlow`, `payConfirmChallenge`, `spendingChanges`) and refuses a paid item in `approval.decideBatch` (`paid_item_in_batch`). The local approval server adds `POST /api/ui/pay-confirm/begin` and `/finish`: user verification required, single use, bound to the page session, 120 s; the passkey's own signature is verified with the credential key kept at registration (crypto `verifyWebauthnSignature`, ES256 and EdDSA); the backup code keeps the three-tries rule. Approving a paid proof or changing a spending limit through an ordinary owner route now answers `confirm_required`; `agentlink approve` with no ID lists a paid request but sends it to `approve <id>` on its own.
- 08f35cb: M1-PAY-CONFIRM-b: the confirmation sheet for paid actions (b11 §19, §20; 04 §2.5.3; D-132). The approval page opens it for a request that costs credits (its card has its own Approve; it is never a list item), and the app's Rules page for a change to a spending limit: one modal sheet with the amount and what it is for, built only from the statement the server returned, the platform's check ("Confirm with Touch ID", "Windows Hello", "your passkey"), the backup code as a small link, every state with a reduced-motion version, and an automatic close about 1.2 s after Done. `POST /api/ui/pay-confirm/begin` takes `remember: true` for "Remember for this contact" (both bodies in one challenge; `rememberOffered` says when core offers it; `not_offered` otherwise). Approval views carry `paid`. A passkey whose PRF works only on use now sends the `create()` authenticator data with its registration, so its credential key is kept for paid actions (#581 audit).
- be3d7dd: MSG-FILES-IO-c: the local app's Messages reads, `GET /api/ui/messages` (conversations) and `GET /api/ui/messages/:contactId?box=in|out&limit=&cursor=` (one contact's Inbox or Sent). Read-only, behind the owner's browser session; allowlisted fields only, fixed error codes, never a read mark for the AI.
- a6846b5: MSG-FILES-IO-h: Show in Finder for a saved received file in the local app ("Show in folder" on Windows and Linux), with no Touch ID (D-134). The page sends only the item's ID; the local server reads the saved name from the store (core `filesIo.savedName`), opens the file once inside the Inbox folder without following a link, checks it, and asks the OS file manager to show it (no shell). New route kind `presence: 'reveal'` for `POST /api/ui/files/received/reveal` only. The Received and Sent tabs now read the real file lists: other people's file names sit in the untrusted-content box, a malformed item is skipped instead of hiding the list, and a file that was not delivered says so.

### Patch Changes

- 867a9f6: Show in Finder on Windows: a dangling link with the saved name is refused rather than reported missing, and Explorer gets the file path as one quoted argument so names with commas select the right file (CHORE-MAIN-NODEOS-040).
- 75407d8: The approvals page now shows the same sidebar as the other pages of the local app (Approvals, Activity, Contacts, Files, Proofs & credits, Rules, Settings), so the owner can get back from Approvals. Navigation only: how approvals are confirmed is unchanged.
- 5dfda6f: Owners who set up AgentLink before 0.3.0 can now switch to Touch ID (or Windows Hello, or a passkey) in the local app (M1-UX-FIRSTRUN-V2-c): every page shows "Switch to Touch ID" until it is done; the switch asks for the backup code once, then one touch. The owner stays the same and the backup code keeps working.
- d157039: M1-UX3-DUP-CONTACTS: the local app's contact list (`GET /api/ui/contacts`) marks a newer active contact that has the same owner as an older active one with `olderSameOwner` (the older contact's ID, which the list already shows; the owner fingerprint itself never leaves). The Contacts page uses it to suggest removing the older connection; removal is the existing owner-confirmed Remove.
- f4d0c03: When your AI fetches a received file, the local store now remembers the name it was saved under in your Inbox folder, encrypted like the file's other details (MSG-FILES-IO-b), so the local app can show which received files are saved. Store schema version 6 adds `files.saved_name`; the SQLite store migrates automatically and existing files read "not saved yet". Migrations are forward-only: once a store is at version 6, an older AgentLink refuses to open it (`store_schema_newer` / `store_too_new`), so you cannot roll the package back after upgrading.
- c5425de: The local app's server can now list the files you received and sent (MSG-FILES-IO-d): two read-only routes, `GET /api/ui/files/received` and `GET /api/ui/files/sent`, for the owner's browser session only. Each item shows who, when, the file name, size and state; a received file you saved shows only the single name it was saved under. No file key, link, storage location, hash or folder path is ever returned, nothing is written, and no AI tool changes. Core's `client.filesIo` now reads that saved name; a saved name that cannot be read shows that one file without it instead of hiding the list.
- d5464ed: MSG-FILES-IO-e: the sidebar on the approval page lists Messages between Activity and Contacts, like the local app.
- 59d3801: PRE-031-FIXES: the paid approval card says "This costs credits. Approve it on its own." without an amount of its own, so it can never differ from the signed amount the confirmation sheet shows; a passkey registration body with bytes after its optional fifth field (the creation authenticator data) is refused explicitly (`presence_required`).
- Updated dependencies [662785b]
- Updated dependencies [64dab44]
- Updated dependencies [f4d0c03]
- Updated dependencies [c5425de]
- Updated dependencies [a6846b5]
  - @4thtech-io/crypto@0.4.0
  - @4thtech-io/core@0.4.0
  - @4thtech-io/transport-nostr@0.4.0

## 0.3.0

### Minor Changes

- 807bb98: The local web app's Contacts page (M1-11c-a2): three read routes (`GET /api/ui/contacts`, `GET /api/ui/contacts/:ref/safety-code`, `GET /api/ui/contacts/:ref/rename-check`) and three owner routes behind the central presence gate (`POST /api/ui/contacts/:ref/check`, `…/rename`, `…/remove`), plus the page itself. The owner routes build the unsigned `contact.check`, `contact.rename` and `contact.remove` with core's prepare helpers, sign them once with the presence the request carried and apply them through core; "They match" signs only when the code recomputed now is the code the page showed. The read-only client view that handlers get now also has `contacts` (the list, the safety code and the three prepare helpers). No key, card, raw name, pairing digest or error text leaves the server for this page. The page routes share fixed answers: 409 `not_set_up`, 400 `invalid_query`, 503 `unavailable`.
- 297f10b: The local web app's Files page (M1-11c-a3): `GET /api/ui/files` (the folders your AI can send files from, with their real locations), `GET /api/ui/files/review` (checks a folder to allow or remove against the 04 §4 rules, follows links to the real folder, and prepares the change without signing it) and `POST /api/ui/files/folders` (behind the owner presence gate: signs exactly the reviewed change). D-119: the server signs only when every warning returned for that exact change is acknowledged; the acknowledgement is bound to the change's hash and each review is used once. The read-only client view that handlers get now also has `files.resolvedFolders` and `files.preparePolicyEdit` (both write nothing). The page routes share fixed answers: 409 `not_set_up`, 400 `invalid_query`, 503 `unavailable`.
- 639f174: The local web app's Proofs and credits page (M1-11c-a4): two read routes, `GET /api/ui/proofs` (your proofs, newest first, paged) and `GET /api/ui/proofs/credits` (proofs left and the dollar balance), and the page itself. The read-only client view that handlers get now also has `proofs.list` and `proofs.creditsBalance`. No network, token, address or ID leaves the server for this page; Add credits stays hidden until the pay page is live. Core exports `PROOF_PRICE_USD_MICROS`, the price of one proof from the chain package's fee schedule, and the credits route returns it formatted. The page routes share fixed answers: 409 `not_set_up`, 400 `invalid_query`, 503 `unavailable`.
- b3b8782: Add credits by QR on the Gnosis test network, and Withdraw credits, in the local UI (M1-11c-a4c, D-122, D-123). New owner actions `credits.deposit` and `credits.withdraw` (strict params, 600 s lifetime). Core adds a read of where funds can be sent (`proofs.receiveOptions()`), `proofs.addReceivedFunds(signed)` and `proofs.withdrawCredits(signed)`: the agent's own `deposit` or `withdraw` in direct mode, signed by its KeyStore, only after a fresh owner-signed action, keeping a 0.01 xDAI gas reserve, Chiado only, never a mainnet; a withdrawal goes to the agent's own account only. The local UI server adds `GET /api/ui/proofs/top-up` and the presence-gated `POST /api/ui/proofs/top-up` and `POST /api/ui/proofs/withdraw`. The CLI wires direct mode per testnet.
- cc47e3c: The local web app's Rules page (M1-11c-a5): `GET /api/ui/rules` (the rules in force as the page shows them: values and counts, no agent IDs, folder paths or proof network), `GET /api/ui/rules/review?edit=` (core's `preparePolicyEdit` for an edit of the page's own fields; answers the prepared body's SHA-256 and its warning codes) and `POST /api/ui/rules` behind the central presence gate. D-119: the server signs only a body it prepared, named by its hash, once and before it expires, and only when the owner acknowledged exactly that body's warning codes; otherwise it signs nothing and the gate answers 409 `refused`. The read-only client view that handlers get now also has `policy.load`, `policy.prepareEdit` and `policy.recordReceiptsKept`.

### Patch Changes

- b96582e: `agentlink init` opens the local app's first-run page for a new owner (M1-11b-6, D-120): in your own terminal, the browser opens the setup page with a one-time link, you protect approvals with a passkey, and the settings pages work while the window stays open (at most 30 minutes). Run by an AI, `init` never opens or prints the link; it tells you to run `init` yourself, named the way AgentLink was started. The setup page is offered only while no owner exists anywhere on this computer: no owner key, no passphrase-file owner, and no other agent (including one restored from a recovery kit before its owner). The CLI build now always includes the local app.
- 03bb125: New `agentlink ui` command (M1-11b-9, 08 §1): in your own terminal it opens your AgentLink activity page in the browser with a one-time link (or the setup page while no owner exists), and stops on Ctrl+C or after 30 minutes. Run by an AI, it only tells you to run it yourself, named the way AgentLink was started. No MCP tool opens the page.
- 859f81e: New `agentlink policy allow-send-folder` (run it yourself): sets up the empty `AgentLink/Send` folder in your home folder and allows your AI to send files from it, for an agent set up before AgentLink did this on its own. Only that folder is added to your rules. `policy allow-folder` with a differently spelled path now offers the exact path instead of refusing (M1-36b-2-c).
- 909cbc9: An allowed folder now stays where you allowed it: if it (or a folder above it) is later replaced by a link, it is no longer used for sending until you allow it again. `policy allow-send-folder` checks the Send folder again after you type your owner code, and recognises `~/AgentLink/Send` in your rules as already allowed (M1-36b-2-d).
- c109936: First run, `owner init` and `owner add-agent`: the first rule applies only to the Send folder that was checked, re-checked before and after the owner approves; a setup started right after an earlier one ended keeps its folders (M1-UX-FIRSTRUN-V2-b).
- 76d69a1: First run v2 (M1-UX-FIRSTRUN-V2): one Touch ID (or Windows Hello, or a passkey) on the setup page now protects approvals, sets up this agent and lets your AI send files you put in `~/AgentLink/Send`. The page shows the folders first, then "Your backup code" once with "Save in my password manager" and "I saved it". A Send folder that is a link, a file or already holds files is refused before you touch the sensor.
- f1cff39: M2-3a: the SQLite DDL of the logical store schema moved unchanged from `@4thtech-io/node` (`sqlite-schema.ts`) to `@4thtech-io/core` (`store/sql-schema.ts`, exported as `createSqlSchemaStatements` and its helpers), so the cloud agent's Durable Object store runs exactly the Node store's statements. The Node store re-exports them under their earlier names; its pinned statement digests are unchanged. No behaviour change.
- Updated dependencies [639f174]
- Updated dependencies [b3b8782]
- Updated dependencies [f1cff39]
  - @4thtech-io/core@0.3.0
  - @4thtech-io/transport-nostr@0.3.0
  - @4thtech-io/crypto@0.3.0

## 0.2.0

### Minor Changes

- 66d6279: The local web app's Activity page (M1-11c-a1): `GET /api/ui/activity` returns one page of the activity feed (approvals decided, including those approved by your rules, proofs, blocked senders and contacts, rules updated) through the read-only client view, with only the display fields each kind needs, and the page shows it newest first with "Show more", an empty state and clear loading and error states.
- 342d345: The local approval server can serve the local web app (D-118): an in-memory bundle of its built files under `/assets/`, its page at `/first-run` and `/settings`, and a `/api/ui/` route registry in which every change needs owner presence, checked centrally before the route runs. `/` and `/approve/<id>` keep the approval page. The CLI embeds the app's build when present.
- 76ad5c5: The local approval server can set up the owner from the first-run page (M1-11s-c, D-120 (1)): two setup routes, behind their own setup gate and only while no owner exists anywhere, create the owner key with one passkey gesture, a backup owner code shown once, and the agent's first card, all or nothing. The owner seed is held in memory for at most two minutes between the two steps, for one session, and wiped after. When an owner is set up from the page, the CLI logs a fixed line with the owner fingerprint to compare with `agentlink doctor`.
- eacf0bc: `agentlink owner init` and `agentlink owner add-agent` now also allow an empty `AgentLink/Send` folder in your home folder for sending files, in the same owner code entry as the agent's card. Nothing else changes in your rules.
- 8095c0c: M1-8f (D-54, 04 §2.8): the passphrase-locked file KeyStore for headless machines, opt-in only. `createFileKeyStoreAgent` creates an agent in `~/.agentlink/keystore/<agentId>.alks` only when the OS keychain probe fails, from an interactive terminal with no AI-app marker set, with a generated unlock code by default. `unlockFileKeyStoreAgent` reads the unlock secret from `AGENTLINK_KEYSTORE_PASSPHRASE_FILE`, then `AGENTLINK_KEYSTORE_PASSPHRASE` (both removed from the environment), then an optional prompt, and keeps only the derived key in memory. `changeFileKeyStorePassphrase` re-wraps the file under a new secret. `openAgentKeyStore` and `openAgentStore` take the unlocked handle as `fileAgent` for the recorded backend `file`. The policy-version mark and the receipts-kept marker are `ALKS` entries written with the 04 §2.8 write protocol. Nothing changes for keychain agents.

### Patch Changes

- 55d5b9d: The local app's first-run page (M1-11b-1, D-120): protect approvals with one passkey, see your owner fingerprint and a backup owner code (collapsed), put the recovery kit off with "Later", and go back to your AI with a prompt to copy. A new read route, `GET /api/ui/first-run`, says only whether approvals are protected yet. The shared page states (link expired, AgentLink not running, setup unfinished, recovery kit reminder, network, empty, loading and error) follow the d1 design. The page is included but not yet opened or connected by the CLI, so it is usable from the next release (M1-11b-6).
- 458c32c: Owner setup on the first-run page refuses, before anything is read or written, a held seed that is not the owner the page was shown (M1-11s-c-b). Tests: the setup canary now covers the seed and the PRF output in every encoding, using a canary seed that is never a real seed.
- 0e5fef3: Delete after receipt now applies only to files sent while it was on: turning it on later never deletes files sent earlier, and files sent before this update are kept until they expire (M1-1g-i).
- 52c8fe8: M1-33a (D-109): delivery receipts are off by default. `@4thtech-io/types`: the 06 §3 default `receipts.autoDelivered` is `false`; a `ContactRule` may carry `receipts: {autoDelivered}` (strict) with or without `proofs`, and needs at least one of the two. `@4thtech-io/core`: an automatic DELIVERED receipt uses the record signer's contact rule when that contact is paired and not blocked or revoked, else the global value; under failing rules none is signed. OPENED, ACCEPTED and REJECTED are unchanged. `@4thtech-io/core` also adds `receiptsOnFromOlderDefault` and `recordReceiptsKept` on `OwnerActions` and the `receiptsKept` client option (a `ReceiptsKeptMark`). `@4thtech-io/node`: the receipts-kept marker as the keychain item `<agentId>:receipts-kept`, on `AgentStore.receiptsKept`. `@4thtech-io/agentlink`: the rules review lists a contact's delivery-receipt rule; a policy signed earlier keeps its value until the owner next signs their rules, which then asks "Keep delivery receipts on?" and turns them off unless the owner types y (a yes is remembered); until then `agentlink doctor` shows the older-default line.
- 76b7e47: M1-36a-b: every "run this" line in `init`, `doctor`, the owner commands, the not-set-up message, the approval page and the owner setup steps now starts with a command that works on your computer: `agentlink` only after a global install, otherwise `npx -y @4thtech-io/agentlink`. The approval page no longer points to `agentlink ui`, which does not exist; it names `approve` instead. When your AI checks AgentLink on a computer that has no owner yet, it now tells you to run `owner init` instead of `owner add-agent`.
- 40e73bb: M1-36e: the last "run this" lines that still started with the bare `agentlink` (`doctor`, `policy`, `requests`, `credits`, `contacts`, the not-set-up and error messages, the tool hints for your AI, and the key, keychain, add-agent and change-code messages) now start with a command that works on your computer: `agentlink` only after a global install, otherwise `npx -y @4thtech-io/agentlink`. `doctor` and `status` say "message network" instead of "relays". A vocabulary check now keeps terminal text, tool hints, the approval page and the user guide free of technical words such as wallet, gas, transaction and chain.
- 3a3837b: `KeyStore.signTransaction` signs one direct-mode transaction with the agent's EVM key, on the launch testnets only: EIP-1559, to the AgentLink Notary, fee vault or an offered fee token, with a direct-mode call (`notarizeDirect`, `notarizeBatch`, `acknowledge`, `acknowledgeBatch`, `deposit`, `withdraw` to the agent's own address, `approve` of the vault), bounded value, calldata, gas and fees. Everything else is refused with `transaction_refused` before any key is read. The keychain KeyStore implements it. `@4thtech-io/chain` adds `keyStoreDirectSigner`, `createDirectMode` (testnets of the KeyStore allowlist only), the typed `buildWithdraw` and `sendWithdraw`, and the ChainError code `signing_refused`.
- f8c4440: The SQLite agent store opens with `secure_delete = ON` (M1-7f-2; 04 §4 crypto-shredding), so deleted rows, sealed file keys among them, are zeroed on disk. `SqliteStore.readSetting` also reads `secure_delete`.
- 1d10f83: Owner-signed own storage and recovery-kit export (M1-9i-a, D-115). `@4thtech-io/types` adds the `storage.set`, `storage.remove` and `backup.export` owner actions with strict params (L(op) = 600 s), `STORAGE_PROVIDERS`, `BACKUP_KIT_CONTENTS` and `isCanonicalS3Endpoint`. `@4thtech-io/core` applies them (nonce row and the one `own_storage` row in one transaction, then the KeyStore `storage-mark`), adds `ownStorage.load()` (`none`, `ready` or `broken`, re-verified on every load, never by expiry), the `OwnStorageKeys` interface and the `storage-mark` codec, and the `brokenOwnStorageAdapter` stub: a broken own storage makes a stored file send `needs_setup` `storage_broken`, never the drop. Store schema version 5 adds `own_storage`; `@4thtech-io/node` migrates SQLite stores to it.
- 25d121c: Groundwork for backup and restore, with no user commands yet (M1-9i-c): the keychain and file backends implement the recovery-kit export and import controls and the storage credential control, with the restore quarantine and its snapshot checks, the own-storage items on the agent store, and a refusal of a nested inter-process lock in the same flow. Not reachable from the package entry yet; the CLI owner commands wire them (M1-9i).
- Updated dependencies [b5c51e6]
- Updated dependencies [27437fc]
- Updated dependencies [be16e36]
- Updated dependencies [8928493]
- Updated dependencies [cf800d0]
- Updated dependencies [0e5fef3]
- Updated dependencies [cb4a63a]
- Updated dependencies [52c8fe8]
- Updated dependencies [bc8d9f3]
- Updated dependencies [16f692e]
- Updated dependencies [70e362b]
- Updated dependencies [320bc9e]
- Updated dependencies [19c8626]
- Updated dependencies [3a3837b]
- Updated dependencies [068d989]
- Updated dependencies [068d989]
- Updated dependencies [ec598ee]
- Updated dependencies [d311d76]
- Updated dependencies [ca60f25]
- Updated dependencies [f8c4440]
- Updated dependencies [0f13f71]
- Updated dependencies [8621ff4]
- Updated dependencies [4be1e27]
- Updated dependencies [e7ac634]
- Updated dependencies [31957b7]
- Updated dependencies [3a08533]
- Updated dependencies [6055f38]
- Updated dependencies [1d10f83]
- Updated dependencies [0ece43e]
- Updated dependencies [c6aa21f]
- Updated dependencies [821ac87]
- Updated dependencies [8565521]
- Updated dependencies [529a0f6]
- Updated dependencies [9dbaa44]
- Updated dependencies [c6546b9]
  - @4thtech-io/core@0.2.0
  - @4thtech-io/crypto@0.2.0
  - @4thtech-io/transport-nostr@0.2.0

## 0.1.2

### Patch Changes

- dd9650b: M1-1g-e: `KeyStore.signDropRequest(request, createdAt)` signs one encrypted-drop request with the agent's separate drop key at the current epoch and returns the `Authorization` header (07 §5.4). It is the `DropSigner` the drop adapter takes. The KeyStore fixes the event kind (27235) and the `domain` tag, signs only POST and DELETE to an https URL in serialised form over the drop's signed JSON body with `createdAt` equal to its `ts`, and refuses anything else with one fixed error before reading any key. Implemented by `MemoryKeyStore` and the keychain KeyStore (and its facade). `dropRequestSnapshot` and `DROP_REQUEST_REFUSED` are in the main entry; the raw-key `signDropRequest` is in the restricted `@4thtech-io/crypto/keystore` entry.
- 4d7d3e4: M1-1g-f: `KeyStore.signDropRequest(request, createdAt, options?)` takes an optional `{epoch}` for a DELETE, so an object uploaded under an older key epoch stays deletable after a rotation (04 §2.1). It is accepted only with DELETE and never above the current epoch (`epoch_unavailable`); a POST with an epoch or a malformed epoch gets the same fixed refusal, and every check runs before a key is read. Implemented by `MemoryKeyStore` and the keychain KeyStore (and its facade). `dropRequestEpoch` joins `dropRequestSnapshot` in the main entry.
- bc3bfe4: M1-4a: the chain client foundation. A supported-chain registry composed from the shipped network entries and the pinned `@4thtech-io/occ-v2-abi` release (Base Sepolia today), automatic testnet-only chain selection, an RPC URL rule (04 §4: https, public host name, no key), a read-only viem client per chain with a fallback transport, timeouts and retries, calls encoded only from the client-safe ABIs, `Record`, `Receipt` and `AgentCard` builders with EIP-712 vector parity and signing through `KeyStore.sign712`, a fresh CSPRNG salt and nonce for every Record, and the Notary's record ID derivation. Read-client errors are fixed-code `ChainError`s with no RPC URL. `@4thtech-io/node` adds `nodeRpcFetch`, the RPC fetch that refuses private and loopback addresses at resolve time and pins the checked address per request (04 §4).
- 5a9ee7d: M1-4b: fee quotes in USD (`quoteFee`: the vault's `quote` with the protocol and integrator parts, 1:1 for the stablecoin fee tokens, fail-closed when the parts do not add up), credits per chain and across chains (`readCredits`, `readCreditsAcrossChains`), the direct-mode deposit helper (`buildDeposit`: exact-amount approve, then deposit; sends nothing) and the credit event filter (`filterCreditEvents`, `readCreditHistory`: canonical vault only, zero-amount events ignored). Only offered allowlisted fee tokens are priced, shown or deposited. The read client is now a frozen view of the viem client: `extend` stays wrapped, namespaced actions and `onError` callbacks get URL-free `ChainError`s, and the transport exposes no RPC URL. `createReadClient` accepts only the address-checked fetch; `@4thtech-io/node` `nodeRpcFetch` carries that brand.
- 2e6b70e: M1-4d-d-b: the agent card's proof of possession (04 §2.9, D-102). `TAGS.cardPop` (`agentlink/card-pop/v1`), `verifyCardPop`, `verifyCardPossession` and `cardPopSnapshot` are in the crypto main entry; the raw-key `signCardPop` is in the restricted `@4thtech-io/crypto/keystore` entry. `KeyStore.signCardPop(card)` signs only the store's own card at its current key epoch and refuses anything else with one fixed error; implemented by `MemoryKeyStore` and the keychain KeyStore (and its facade). The `handshake` and `handshake-ack` bodies take an optional `cardPop`, and `card-update` optional `cardAgentSig` and `cardPop`, together or not at all. The core makes `cardPop` with every own card (init, so also `owner add-agent`, and rotation once the KeyStore is at the new epoch; a card stored before this change gets one on first use), sends it in `handshake` and `handshake-ack`, verifies a received pair in `handshake`, `handshake-ack` and `card-update` (a present signature that does not verify drops the whole body), and stores a contact's verified pair. `proofSigner(from)` returns the signer block with the pair for the upcoming `exportProofPack` (M1-7g); the core does not yet send `card-update` itself. `verifyProofPack` uses the crypto check instead of its own composition (no behaviour change).
- Updated dependencies [b63fd4e]
- Updated dependencies [dd9650b]
- Updated dependencies [4d7d3e4]
- Updated dependencies [84bda36]
- Updated dependencies [2e6b70e]
- Updated dependencies [bdf5da6]
- Updated dependencies [19e234d]
- Updated dependencies [49eb7be]
- Updated dependencies [c6eb603]
  - @4thtech-io/core@0.1.2
  - @4thtech-io/crypto@0.1.2
  - @4thtech-io/transport-nostr@0.1.2

## 0.1.1

### Patch Changes

- 8a3f76e: Local approval page (not opened by the CLI yet): review your waiting approvals together and confirm the list with one passkey or owner code entry (terms are still approved one at a time); each page link opens once; repeated wrong owner codes make you wait before the next try.
- 5773ac4: M1-15-b: Windows path-guard fixes: tests run on Windows with no skip; a folder swap is refused check→open on every OS, and post-open where the OS allows it.
- 053a2cb: M1-15: SSRF-safe download (DNS-pinned, at most 2 re-checked redirects, byte cap, deadline), allowed-folder path guard with realpath on both sides, and a download file-name sanitiser. Not wired into any tool yet.
- e3b9df1: The local approval page now opens at `http://localhost:<port>` (listening on 127.0.0.1 and ::1 on the same port), so a browser passkey can be used for approvals later.
- 42497b7: Adds the local approval server (not wired into the CLI yet): it runs on 127.0.0.1, shows pending approvals, and every approve or deny needs your owner code or owner passphrase.
- c00bc2f: Adds the localhost passkey to the local approval server (not wired into the CLI yet): set up a passkey with your owner code once, then approve or deny with it; the owner code keeps working.
- e768cd1: `owner add-agent` recovers an owner with no attached agent: the owner keys come from the saved owner itself after the owner code, and the owner confirms the fingerprint (M1-9x).
- 1ba92cb: Add `agentlink owner change-code` to replace an exposed owner code without changing the owner
- 58df129: M1-9za: owner commands `contacts rename` and `contacts remove`, signed as the new owner actions `contact.rename` and `contact.remove`; `contacts` lists each contact's ID.
- Updated dependencies [088b5fd]
- Updated dependencies [053a2cb]
- Updated dependencies [4dcc340]
- Updated dependencies [af00aaa]
- Updated dependencies [b26ef46]
- Updated dependencies [2a6716d]
- Updated dependencies [e768cd1]
- Updated dependencies [58df129]
  - @agentlink/core@0.1.1
  - @agentlink/transport-nostr@0.1.1
  - @agentlink/crypto@0.1.1

## 0.1.0

### Minor Changes

- 832fc4f: Add the Node relay connector, host resolver and NIP-11 fetcher for the relay pool of `@agentlink/transport-nostr`. Each relay connection goes to the address the pool checked, never to a second lookup of the name, with TLS and the `Host` header on the relay's host name; redirects are refused and proxy settings are ignored, for the WebSocket and for the NIP-11 read. Inbound messages over 131 072 bytes close the socket before they reach the pool, compression is not negotiated, and the NIP-11 read is capped at 65 536 bytes with its own 5-second deadline. New dependency: `ws` 8.22.0 (no dependencies, no install script).
- af1ce64: Add the owner's answers to requests from unknown senders and refused-row retention to the core (M1-7e-2, D-72). `client.requests` gains `accept(requestId)` (flags that one request row readable; it still counts toward the limits, and no contact or pairing is written), `ignore(fromKey)` (now also removes the key's refusals), `ignoreAll()`, `block(requestId)` (adds the key to `blocked_keys` and removes its requests, refusals and held envelopes in one transaction), `unblock(fromKey)` (by key, never by the sender-chosen envelope ID) and `listBlocked()`; `list()` entries carry `acceptedAt`. Envelopes from a blocked key are dropped at the start of 04 §3.1.1 step 5, before any decryption, with the new fixed reason `sender_blocked`; a contact's card-update from a blocked new epoch key still applies and removes the block, and a pairing message from a blocked key is always dropped. Refusals from unknown keys stop counting 7 days after the local `refused_at` (or when `refused_at` is more than 300 s ahead) and are pruned at the start of each processing pass. `requestsFullTx` now takes `now`. The idempotency `begin` refuses a `clientRequestId` outside 1 to 256 UTF-8 bytes and a tool name outside the 06 §2.0 set with `idempotency_args_invalid`. Store schema version 2: `envelopes.refused_at`, `envelopes.request_accepted_at` and the `blocked_keys` table; the Node SQLite store migrates a version 1 file forward.
- 065d02d: Add the OS keychain KeyStore: the agent's keys on macOS Keychain, Windows Credential Manager and the Linux Secret Service, under service `agentlink` and one account per agent, so several agents share a machine. The agent's identity is read from the keychain for each operation, checked against the agent ID, used and wiped; a missing or mismatched item is an error with a fix and never creates a new identity. Includes creating an agent in the keychain (never overwriting), the keychain probe and the backend choice at setup: without a usable keychain the answer is `needs_setup` unless the user opted in to the passphrase-locked file, which lands later.
- e02996f: Add the agent's local store on SQLite: every table of the store schema, with its keys, unique constraints, value types and row limits enforced by SQLite itself, forward-only migrations (a store written by a newer version is refused, never downgraded), WAL mode and write transactions that several processes can share for one agent, and an inter-process lock for longer critical sections. Sensitive columns are encrypted at rest with AES-256-GCM under the agent's store key from the keychain, bound to their table, column and row, and keyed digests use an index key derived from the store key. `@agentlink/crypto/keystore` gains the store column cipher.
- b4b340c: Add owner presence at a terminal prompt (M1-8c, D-67, D-68). `initOwner` creates the owner key on a keychain machine as the `agentlink`/`owner` keychain item in its locked `ALKO` form, under a generated owner code (or a chosen owner passphrase of at least 12 characters after an explicit opt-in), and never replaces an existing owner. `performOwnerOperation` signs one owner action or one piece of typed data, and `decideReviewedApprovals` signs reviewed approvals as one `approval.decide` or one `approval.decideBatch` (2 to 20 items, commitments never batched). Each asks for the owner code once at an interactive terminal, never from an environment variable, file, argument or pipe, and closes the owner session and wipes the code and the unlocked key when it returns. New error codes on `NodeKeyStoreError`: `owner_missing`, `owner_exists`, `owner_mismatch`, `owner_prompt_unavailable`, `owner_prompt_cancelled`, `owner_secret_refused`, `harness_detected` and `owner_operation_invalid`.
- 5844fea: Add the policy-version mark that protects an owner-signed policy from being rolled back. It is kept as a keychain item next to the agent's keys, rises only, under the agent's inter-process lock, and is read back after each update; a damaged item locks the policy instead of counting as "no policy yet". `openAgentStore` now returns it as `policyMark`, so a Node client passes it to the core and can apply owner-signed policies.

### Patch Changes

- e1f2ba0: Adds the per-agent publisher lease (`client.publisherLease()`, store schema version 3 with the `publisher_lease` table) and bounds staged pairing messages: one still unsent after 24 h is marked not delivered, and one that keeps failing no longer blocks newer ones (`outbox_staged`).
- Updated dependencies [0baa0a5]
- Updated dependencies [c887320]
- Updated dependencies [f805b00]
- Updated dependencies [7121fa2]
- Updated dependencies [2172526]
- Updated dependencies [9c27388]
- Updated dependencies [32b70f5]
- Updated dependencies [cb7c956]
- Updated dependencies [fecd9a3]
- Updated dependencies [4287032]
- Updated dependencies [1feb21c]
- Updated dependencies [2d2e13f]
- Updated dependencies [39b1d8c]
- Updated dependencies [714f2ff]
- Updated dependencies [d440819]
- Updated dependencies [1548d6c]
- Updated dependencies [e46e352]
- Updated dependencies [7355a84]
- Updated dependencies [8efcc8e]
- Updated dependencies [2b46ba4]
- Updated dependencies [716365b]
- Updated dependencies [ebc37c1]
- Updated dependencies [d25bcbf]
- Updated dependencies [6963164]
- Updated dependencies [3e86521]
- Updated dependencies [f17fbf4]
- Updated dependencies [ab59425]
- Updated dependencies [af1ce64]
- Updated dependencies [66e997c]
- Updated dependencies [05fc15a]
- Updated dependencies [2e25c52]
- Updated dependencies [df0dc36]
- Updated dependencies [e1f2ba0]
- Updated dependencies [a96e852]
- Updated dependencies [e02996f]
- Updated dependencies [0cc4ff3]
- Updated dependencies [a1465a6]
- Updated dependencies [d9e2711]
  - @agentlink/crypto@0.1.0
  - @agentlink/core@0.1.0
  - @agentlink/transport-nostr@0.1.0
