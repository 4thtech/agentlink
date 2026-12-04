---
section: Security
---

- No rule approves an Ask to confirm (AGREE-POLICY, S2, D-160 (7)): the rules engine never allows an ask, its confirm or a decline of one under any rules (allow, auto-accept limits, older rules or a stored approval), so the owner always confirms in the app; a deny rule still refuses. `agentlink policy show` and `policy recover` say "Rules don't apply to Ask to confirm: you always confirm in the app."
