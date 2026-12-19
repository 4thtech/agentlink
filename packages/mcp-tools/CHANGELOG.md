# @4thtech-io/mcp-tools

## 0.6.0

### Patch Changes

- Updated dependencies [790a860]
  - @4thtech-io/core@0.6.0
  - @4thtech-io/chain@0.6.0
  - @4thtech-io/crypto@0.6.0
  - @4thtech-io/log@0.6.0
  - @4thtech-io/types@0.6.0

## 0.5.23

### Patch Changes

- @4thtech-io/chain@0.5.23
  - @4thtech-io/core@0.5.23
  - @4thtech-io/crypto@0.5.23
  - @4thtech-io/log@0.5.23
  - @4thtech-io/types@0.5.23

## 0.5.22

### Patch Changes

- Updated dependencies [15fdae9]
- Updated dependencies [15fdae9]
  - @4thtech-io/core@0.5.22
  - @4thtech-io/chain@0.5.22
  - @4thtech-io/crypto@0.5.22
  - @4thtech-io/log@0.5.22
  - @4thtech-io/types@0.5.22

## 0.5.21

### Patch Changes

- @4thtech-io/chain@0.5.21
  - @4thtech-io/core@0.5.21
  - @4thtech-io/crypto@0.5.21
  - @4thtech-io/log@0.5.21
  - @4thtech-io/types@0.5.21

## 0.5.20

### Patch Changes

- @4thtech-io/chain@0.5.20
  - @4thtech-io/core@0.5.20
  - @4thtech-io/crypto@0.5.20
  - @4thtech-io/log@0.5.20
  - @4thtech-io/types@0.5.20

## 0.5.19

### Patch Changes

- @4thtech-io/chain@0.5.19
  - @4thtech-io/core@0.5.19
  - @4thtech-io/crypto@0.5.19
  - @4thtech-io/log@0.5.19
  - @4thtech-io/types@0.5.19

## 0.5.18

### Patch Changes

- @4thtech-io/chain@0.5.18
  - @4thtech-io/core@0.5.18
  - @4thtech-io/crypto@0.5.18
  - @4thtech-io/log@0.5.18
  - @4thtech-io/types@0.5.18

## 0.5.17

### Patch Changes

- @4thtech-io/core@0.5.17
  - @4thtech-io/chain@0.5.17
  - @4thtech-io/crypto@0.5.17
  - @4thtech-io/log@0.5.17
  - @4thtech-io/types@0.5.17

## 0.5.16

### Patch Changes

- @4thtech-io/chain@0.5.16
  - @4thtech-io/core@0.5.16
  - @4thtech-io/crypto@0.5.16
  - @4thtech-io/log@0.5.16
  - @4thtech-io/types@0.5.16

## 0.5.15

### Patch Changes

- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
- Updated dependencies [043345e]
  - @4thtech-io/core@0.5.15
  - @4thtech-io/types@0.5.15
  - @4thtech-io/crypto@0.5.15
  - @4thtech-io/chain@0.5.15
  - @4thtech-io/log@0.5.15

## 0.5.14

### Patch Changes

- 4a3c0eb: A proof asked while the spending record cannot be read is refused up front with plain wording and the way to save the limits again (BUDGET-BROKEN-UX). A card-update whose first pass was not accepted is published again by the next pass (CARD-UPDATE-FAILED-STATE). The "in use on another computer" notice is never dropped by the 200-item cap of Notifications.
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
- Updated dependencies [4a3c0eb]
  - @4thtech-io/types@0.5.14
  - @4thtech-io/core@0.5.14
  - @4thtech-io/crypto@0.5.14
  - @4thtech-io/chain@0.5.14
  - @4thtech-io/log@0.5.14

## 0.5.13

### Patch Changes

- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
- Updated dependencies [a083919]
  - @4thtech-io/core@0.5.13
  - @4thtech-io/types@0.5.13
  - @4thtech-io/chain@0.5.13
  - @4thtech-io/crypto@0.5.13
  - @4thtech-io/log@0.5.13

## 0.5.12

### Patch Changes

- 8cb862f: SEC-RELAY-READBACK (D-156 (7)): a message counts as sent only once a relay that accepted it hands it back when asked by its id, on a separate connection and without signing in (`RelayPool.checkServed`, bounded to 5 s, at most 16 at once, the relay address rule applies). If no relay can be asked, the message is sent with availability unknown: the outbox row and the envelope record `availability`, `agentlink_send` returns `availability: "unknown"` with `delivery: "sent"`, and the app shows "Sent, availability unknown". A relay that accepts a message but answers an id read empty never confirms it; the outbox keeps the OK and tries the row's other relays, and with none left, or at the give-up time with at least one OK, the message is sent with availability unknown (not delivered only when no relay accepted it). Store schema version 19 adds `outbox.availability` and `envelopes.availability` (nullable; existing rows unchanged).
- 8cb862f: SEC-TERMS-CAPS (D-156): offers, accepts and rejects sent through the terms tools now count toward the sending limits, together with messages, and are refused over a limit with the same `SEND_LIMIT` result and words as `agentlink_send`.
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
- Updated dependencies [8cb862f]
  - @4thtech-io/core@0.5.12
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
  - @4thtech-io/core@0.5.11
  - @4thtech-io/chain@0.5.11
  - @4thtech-io/crypto@0.5.11
  - @4thtech-io/log@0.5.11

## 0.5.10

### Patch Changes

- 8f2035d: SEC-RECEIPTS-DEFAULT (D-156): the signed "received" receipt to active contacts is on by default, under the owner's rule `receipts.sendReceived` (absent reads as on), shown on the Rules page as "Tell contacts when your AI receives a message", with a one-time notice on Home for people who upgraded and a one-time line in `agentlink_status`. Each receipt is published after a random 5–90 s and signs its time rounded down to the minute. The receipt body names the message's content hash as well as its ID; the sender shows "Received by <name>'s app" only for that kind, "Received (older app)" for an older app's receipt, and never shows a message sent with proof as delivered without it. Only keys from the contact's card history count. On request (`includeDeviceReceipt`, off by default), a sender's proof pack carries the contact's receipt in `deviceReceipts` (with the contact's card) together with the recipient opening; the verifier accepts it only when that opening names the card's agent, and reports it as "automatic device receipt" apart from public receipts. Proof packs made with 0.5.10 need 0.5.10 or later to verify; 0.5.10 verifies packs from both versions.
- Updated dependencies [8f2035d]
- Updated dependencies [8f2035d]
  - @4thtech-io/crypto@0.5.10
  - @4thtech-io/types@0.5.10
  - @4thtech-io/chain@0.5.10
  - @4thtech-io/core@0.5.10
  - @4thtech-io/log@0.5.10

## 0.5.9

### Patch Changes

- Updated dependencies [9dd72fe]
  - @4thtech-io/types@0.5.9
  - @4thtech-io/chain@0.5.9
  - @4thtech-io/core@0.5.9
  - @4thtech-io/crypto@0.5.9
  - @4thtech-io/log@0.5.9

## 0.5.8

### Patch Changes

- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [18b26c5]
  - @4thtech-io/types@0.5.8
  - @4thtech-io/log@0.5.8
  - @4thtech-io/crypto@0.5.8
  - @4thtech-io/chain@0.5.8
  - @4thtech-io/core@0.5.8

## 0.5.7

### Patch Changes

- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.
- Updated dependencies [f45cd5c]
  - @4thtech-io/types@0.5.7
  - @4thtech-io/log@0.5.7
  - @4thtech-io/crypto@0.5.7
  - @4thtech-io/chain@0.5.7
  - @4thtech-io/core@0.5.7

## 0.5.6

### Patch Changes

- @4thtech-io/chain@0.5.6
  - @4thtech-io/core@0.5.6
  - @4thtech-io/crypto@0.5.6
  - @4thtech-io/log@0.5.6
  - @4thtech-io/types@0.5.6

## 0.5.5

### Patch Changes

- ce33902: FILES-AI-1 (D-152): `agentlink_send` takes `file: {name, content}`, so an AI that wrote a small text file (.md, .markdown, .txt or .json, up to 8 MB) can send it without access to the user's folders. AgentLink saves it into the root of the ID's own Send folder with the Attach writer (never overwriting, never through a link, `notes (2).md` on a clash) and sends the bytes it was given through the ordinary encrypted send. At most 50 files and 64 MB a day per ID; refusals are fixed codes (`FILE_NAME`, `FILE_TYPE`, `FILE_NOT_TEXT`, `FILE_TOO_LARGE`, `FILE_NAME_TAKEN`, `SEND_FOLDER_UNAVAILABLE`, `FILE_BUDGET`). The local store moves to schema version 16 (the budget ledger: times and byte counts only).
- ce33902: FILES-AI-2 (D-152): when a file can't be sent, the fixed texts for your AI now point to the way out: no allowed folder, a file outside it or a file not found on this computer suggest the user's Send folder (named as ~/AgentLink/Send only when it is the ID's own pinned one) or, for a small text file, send it by content with file: {name, content}. Fixed strings only; no value from the call reaches them.
- Updated dependencies [ce33902]
- Updated dependencies [ce33902]
- Updated dependencies [ce33902]
- Updated dependencies [ce33902]
  - @4thtech-io/core@0.5.5
  - @4thtech-io/types@0.5.5
  - @4thtech-io/chain@0.5.5
  - @4thtech-io/crypto@0.5.5
  - @4thtech-io/log@0.5.5

## 0.5.4

### Patch Changes

- 5507e7d: ATT-SENDFOLDER-FIX + ATT-ALLOW-LINK: an existing ~/AgentLink/Send that already holds files is used for a new ID (the owner is told), an unusable one falls back to a fresh Send-2 in the app, Home offers "Allow Send folder" when an ID allows no folder, and the AI's no-folder answer links to Settings > Files with the Send folder filled in instead of a terminal command.
- Updated dependencies [5507e7d]
- Updated dependencies [5507e7d]
  - @4thtech-io/types@0.5.4
  - @4thtech-io/core@0.5.4
  - @4thtech-io/chain@0.5.4
  - @4thtech-io/crypto@0.5.4
  - @4thtech-io/log@0.5.4

## 0.5.3

### Patch Changes

- @4thtech-io/chain@0.5.3
  - @4thtech-io/core@0.5.3
  - @4thtech-io/crypto@0.5.3
  - @4thtech-io/log@0.5.3
  - @4thtech-io/types@0.5.3

## 0.5.2

### Patch Changes

- @4thtech-io/chain@0.5.2
  - @4thtech-io/core@0.5.2
  - @4thtech-io/crypto@0.5.2
  - @4thtech-io/log@0.5.2
  - @4thtech-io/types@0.5.2

## 0.5.1

### Patch Changes

- 5c44229: When a file is outside an allowed folder, the next step now points to Allow a folder in the AgentLink app first, with the terminal as the fallback (REL051-A5).
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
- Updated dependencies [5c44229]
  - @4thtech-io/crypto@0.5.1
  - @4thtech-io/core@0.5.1
  - @4thtech-io/types@0.5.1
  - @4thtech-io/chain@0.5.1
  - @4thtech-io/log@0.5.1

## 0.5.0

### Patch Changes

- @4thtech-io/chain@0.5.0
  - @4thtech-io/core@0.5.0
  - @4thtech-io/crypto@0.5.0
  - @4thtech-io/log@0.5.0
  - @4thtech-io/types@0.5.0

## 0.4.15

### Patch Changes

- @4thtech-io/chain@0.4.15
  - @4thtech-io/core@0.4.15
  - @4thtech-io/crypto@0.4.15
  - @4thtech-io/log@0.4.15
  - @4thtech-io/types@0.4.15

## 0.4.14

### Patch Changes

- ce79b9f: Doctor speaks in plain words: no folder names, no npx commands, each ID by its own name with its connected AI apps (WP-14).
- @4thtech-io/chain@0.4.14
  - @4thtech-io/core@0.4.14
  - @4thtech-io/crypto@0.4.14
  - @4thtech-io/log@0.4.14
  - @4thtech-io/types@0.4.14

## 0.4.13

### Patch Changes

- 7a0258f: Claude Code run inside the Claude desktop app is shown as Claude Code (not "Another AI app"). `agentlink doctor` without an ID lists every ID by name with its AI apps and one OK or Problem line, and no longer tells you to type `owner add-agent`; it points to the AgentLink app instead.
- @4thtech-io/chain@0.4.13
  - @4thtech-io/core@0.4.13
  - @4thtech-io/crypto@0.4.13
  - @4thtech-io/log@0.4.13
  - @4thtech-io/types@0.4.13

## 0.4.12

### Patch Changes

- @4thtech-io/chain@0.4.12
  - @4thtech-io/core@0.4.12
  - @4thtech-io/crypto@0.4.12
  - @4thtech-io/log@0.4.12
  - @4thtech-io/types@0.4.12

## 0.4.11

### Patch Changes

- @4thtech-io/chain@0.4.11
  - @4thtech-io/core@0.4.11
  - @4thtech-io/crypto@0.4.11
  - @4thtech-io/log@0.4.11
  - @4thtech-io/types@0.4.11

## 0.4.10

### Patch Changes

- @4thtech-io/chain@0.4.10
  - @4thtech-io/core@0.4.10
  - @4thtech-io/crypto@0.4.10
  - @4thtech-io/log@0.4.10
  - @4thtech-io/types@0.4.10

## 0.4.9

### Patch Changes

- @4thtech-io/core@0.4.9
  - @4thtech-io/chain@0.4.9
  - @4thtech-io/crypto@0.4.9
  - @4thtech-io/log@0.4.9
  - @4thtech-io/types@0.4.9

## 0.4.8

### Patch Changes

- @4thtech-io/chain@0.4.8
  - @4thtech-io/core@0.4.8
  - @4thtech-io/crypto@0.4.8
  - @4thtech-io/log@0.4.8
  - @4thtech-io/types@0.4.8

## 0.4.7

### Patch Changes

- @4thtech-io/chain@0.4.7
  - @4thtech-io/core@0.4.7
  - @4thtech-io/crypto@0.4.7
  - @4thtech-io/log@0.4.7
  - @4thtech-io/types@0.4.7

## 0.4.6

### Patch Changes

- b72f9ad: W4-PAUSE (D-143 (5)): the owner can pause an agent. Store schema version 11 adds `agent_pause` (one row while paused). `POST /api/ui/agents/pause` `{generation}` is a route kind of its own (no presence, nothing signed, only the pause row written); `POST /api/ui/agents/resume` is a presence route that signs the new local owner action `agent.resume` `{agent}` (600 s, nonce single use; refused with `not_paused` before the gesture when not paused), and core deletes the row in the same store write that records the nonce. While paused (and when the pause row cannot be read: fail closed) the sending and fetching tools answer `rejected` / `AGENT_PAUSED` before any effect and keep no idempotency result; core refuses sync, catch-up, subscriptions, sends, file fetches, terms, proofs and card updates with `agent_paused`; the outbox publishes nothing (queued rows wait); the background loop keeps the lease and idles, closing its subscription within one 5 s check; the app host's pairing passes skip the agent. `agentlink_status` and `agentlink_inbox` answer from the store, and status adds the paused line. `GET /api/ui/agents` and the events stream show `paused`. No MCP tool or CLI command pauses or resumes; the tool surface is unchanged.
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
- Updated dependencies [b72f9ad]
  - @4thtech-io/types@0.4.6
  - @4thtech-io/core@0.4.6
  - @4thtech-io/log@0.4.6
  - @4thtech-io/chain@0.4.6
  - @4thtech-io/crypto@0.4.6

## 0.4.5

### Patch Changes

- @4thtech-io/chain@0.4.5
  - @4thtech-io/core@0.4.5
  - @4thtech-io/crypto@0.4.5
  - @4thtech-io/log@0.4.5
  - @4thtech-io/types@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [c3e523c]
- Updated dependencies [6d5b6aa]
- Updated dependencies [0af8fb0]
- Updated dependencies [0a54944]
- Updated dependencies [3307e7d]
- Updated dependencies [e469067]
- Updated dependencies [5901726]
- Updated dependencies [276b400]
- Updated dependencies [4802f9a]
- Updated dependencies [b2f3aa0]
  - @4thtech-io/types@0.4.4
  - @4thtech-io/core@0.4.4
  - @4thtech-io/crypto@0.4.4
  - @4thtech-io/chain@0.4.4
  - @4thtech-io/log@0.4.4

## 0.4.3

### Patch Changes

- 64d9338: UX2-d1: the local app's API can create an invite (`POST /api/ui/invites`) and check a pasted one (`POST /api/ui/invites/check`) with no owner presence, as a new named route kind `invite` (owner decision 1.1; session, CSRF, Origin and fetch-metadata gate; create limited to 10 per 10 minutes), and accept one (`POST /api/ui/invites/accept`) behind owner presence, which signs the `contacts.acceptInvites` approval before core pairs. The accept approval action, its summary and the invite share text move to core, so the MCP tool, the CLI and the app build the same action and text; `@4thtech-io/mcp-tools/accept-action.js` re-exports them. One core summary, `acceptInviteSummary` (name, label and short owner fingerprint, 04 §3.6 Accept step 2), is used by the MCP tool, `agentlink accept` and the app, and check refuses any invite the accept input cannot carry.
- Updated dependencies [64d9338]
- Updated dependencies [29660b0]
  - @4thtech-io/core@0.4.3
  - @4thtech-io/chain@0.4.3
  - @4thtech-io/crypto@0.4.3
  - @4thtech-io/log@0.4.3
  - @4thtech-io/types@0.4.3

## 0.4.2

### Patch Changes

- @4thtech-io/chain@0.4.2
  - @4thtech-io/core@0.4.2
  - @4thtech-io/crypto@0.4.2
  - @4thtech-io/log@0.4.2
  - @4thtech-io/types@0.4.2

## 0.4.1

### Patch Changes

- @4thtech-io/chain@0.4.1
  - @4thtech-io/core@0.4.1
  - @4thtech-io/crypto@0.4.1
  - @4thtech-io/log@0.4.1
  - @4thtech-io/types@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies [662785b]
- Updated dependencies [64dab44]
- Updated dependencies [f4d0c03]
- Updated dependencies [c5425de]
- Updated dependencies [a6846b5]
  - @4thtech-io/crypto@0.4.0
  - @4thtech-io/core@0.4.0
  - @4thtech-io/chain@0.4.0
  - @4thtech-io/log@0.4.0
  - @4thtech-io/types@0.4.0

## 0.3.0

### Patch Changes

- cb39547: M2-3t: the MCP tool handlers move into their own package, `@4thtech-io/mcp-tools`. No change to the tools, their names, descriptions or schemas.
- Updated dependencies [639f174]
- Updated dependencies [b3b8782]
- Updated dependencies [f1cff39]
  - @4thtech-io/core@0.3.0
  - @4thtech-io/types@0.3.0
  - @4thtech-io/chain@0.3.0
  - @4thtech-io/crypto@0.3.0
  - @4thtech-io/log@0.3.0
