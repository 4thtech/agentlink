---
'@4thtech-io/agentlink': patch
---

No rule approves an Ask to confirm (AGREE-POLICY, D-160): the rules engine itself never allows an ask, its confirm or a decline of one, whatever the rules say (allow, auto-accept limits, older rules); only a deny rule still refuses. `agentlink policy show` and `agentlink policy recover` say "Rules don't apply to Ask to confirm: you always confirm in the app."
