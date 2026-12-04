---
section: Fixed
---

- Ask to confirm, found by the two-owner journey test (D-160, 11 §5.16): the asker's ask reaches Agreed (the ACCEPTED receipt is read with core's receipt type names); a proof's details list the contact's receipts on your own recorded agreement (read from the proof network); your own standalone ask shows its statement in the conversation, in the untrusted frame; an ask no longer leaves a stale "You proposed terms · Proposed" line; an ask your AI prepared shows on the approval card as "Ask to confirm" with the statement and the ask's price line, not as a firm offer; and the app sends an ask once the owner approves it (`POST /api/ui/terms/send`). The AI's `agentlink_propose_terms` with that approvalId then reports the same ask and never sends a second one.
