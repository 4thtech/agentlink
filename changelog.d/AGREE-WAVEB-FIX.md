---
section: Changed
---

- Ask to confirm fix round (Wave B audit, S2, D-160, 08 §1, 07 §3.5): `POST /api/ui/terms/cancel` `{approvalId}` dismisses a pending ask or change request (no presence); the owner's ask at a cap dismisses AI-prepared pending asks first, then the owner's own oldest, so it is never blocked; Activity lists each dismissal (`ask_dismissed`, who prepared it and why); store schema 25 adds `ask_requests`. The ask review returns the statement only as `untrusted.statement`. All ask notification kinds coalesce over 10 minutes and open asks' keys are never evicted; Messages share one 3 s receipt budget per page; `ask_credit_waits` and `ask_withdrawals` leave no residue.
