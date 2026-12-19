# @4thtech-io/log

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

No changes in this release.

## 0.5.14

No changes in this release.

## 0.5.13

No changes in this release.

## 0.5.12

No changes in this release.

## 0.5.11

No changes in this release.

## 0.5.10

No changes in this release.

## 0.5.9

No changes in this release.

## 0.5.8

### Patch Changes

- 18b26c5: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.

## 0.5.7

### Patch Changes

- f45cd5c: 0.5.7: a small release to check that Update now works from 0.5.6 in the Mac app, the Windows app and the browser app. No changes to how AgentLink works.

## 0.5.6

No changes in this release.

## 0.5.5

No changes in this release.

## 0.5.4

No changes in this release.

## 0.5.3

No changes in this release.

## 0.5.2

No changes in this release.

## 0.5.1

No changes in this release.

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

- b72f9ad: W4-LIVE-STATUS (D-143): every `agentlink mcp` process, lease holder or not, keeps one MCP session row (store schema version 10: `mcp_sessions` and `mcp_last_seen`), written when it answers `initialize`, renewed every 15 s (TTL 45 s), stamped on tool calls and deleted on clean exit. The AI app id comes from `clientInfo.name` through one fixed table (else `other`); the name itself is never stored or logged (the redacting logger now drops `clientInfo`). The app host reads live rows only (TTL, this agent, a pid in 2..2^31-1 that answers signal 0), so `GET /api/ui/agents` gains `state`, `lastSeenAt` and per AI app `{app, state, since?, lastSeenAt?}`, and Running no longer comes from the publisher lease. New read `GET /api/ui/events`: a `text/event-stream` of changes only (allowlisted fields, `Last-Event-ID` replay from 64 events, `: ping` every 15 s, 4 streams per page session and 8 in all, 30 min each), behind the same gate as every `/api/ui/` read. The page's switch to the stream is U1-b.

## 0.4.5

No changes in this release.

## 0.4.4

No changes in this release.

## 0.4.3

No changes in this release.

## 0.4.2

No changes in this release.

## 0.4.1

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

No changes in this release.

## 0.2.0

### Patch Changes

- 9c56860: M0-8c: the redacting logger no longer over-redacts after an apostrophe in a bracketed value, reduces a JSON-escaped protocol-relative URL to its host, and redacts `upload` URL fields whole.
- 4be1e27: Proofs and logging (M1-7g-d): the logger takes an allowlist of fixed codes (`createLogger({ codes })`, `logger.withCodes()`), so a top-level `code` field keeps only listed codes and every other value stays redacted; the proof flow lists its own codes (`PROOF_LOG_CODES`). An approved `confirm` now signs its `ACCEPTED` receipt on the other side's ACCEPT record, once, under the same approval. A contact can hold at most 32 of the 256 `proof` envelopes that wait for their message (`PROOF_AWAITING_PER_CONTACT`); beyond that the envelope is dropped as `proof_unchecked`.

## 0.1.2

No changes in this release.

## 0.1.1

No changes in this release.

## 0.1.0

### Patch Changes

- 1377cb5: Harden the log redaction: values with escaped quotes, nested JSON or objects and arrays are redacted in full, with no length cap that would let the tail of a long secret through; backslash, JSON-escaped and protocol-relative URLs are reduced to their origin; the cost of the pair scanner is bounded.
