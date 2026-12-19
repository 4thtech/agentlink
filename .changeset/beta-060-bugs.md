---
'@4thtech-io/core': patch
'@4thtech-io/node': patch
'@4thtech-io/local-ui': patch
'@4thtech-io/desktop': patch
'@4thtech-io/agentlink': patch
---

Invite links: pasting a used, expired or otherwise unusable link always says so with a next step, and an accept nobody answers stops saying "Connecting". Used invites leave the open list and show as "Used by {name} · {date}" (`GET /api/ui/invites` answers `used`, core `pairing.usedInvites()`); the panel that made a link drops it once it was used. Desktop updates: the app offers a release only after the signed update manifest named it, so the first offer is Update now; a copy that must move to Applications says so, and the download is a quiet link after a failure.
