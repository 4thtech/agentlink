---
section: Added
---

- Local-app routes for Ask to confirm (AGREE-NODE, S2, D-160, 08 §1, 07 §3.5): `POST /api/ui/terms/ask`, `/change` and `/review` prepare an ask or a confirm and answer the review the presence sheet renders (the stored statement, bound to its `actionDigest`; a text that does not fit is `statement_invalid`, never shortened); the ask is approved in the paid-action confirmation and sent with `/send`; `POST /api/ui/terms/confirm` signs the confirm with owner presence; `/decline` and `/withdraw` are free and need no gesture. Messages carry each ask's state, and Activity lists who withdrew an ask. Store schema version 25 adds `ask_credit_waits` (so "Confirmed · Recording when credits arrive" survives a restart) and `ask_withdrawals`.
