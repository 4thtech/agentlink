---
section: Fixed
---

- Ask to confirm (AGREE-FINAL-FIX, D-160): an approved ask the app could not send keeps its card with **Try again** and **Discard**, and the Approvals page lists such asks under "Approved, not sent yet" (`POST /api/ui/terms/unsent`, 08 §1), so none lingers silently. The AI's texts say the owner approves an ask in the app and the app sends it; a call with the approval ID sends only that already-approved ask if the app could not. The proof price is the one in the result, otherwise "about $0.10 (less on some test networks)" (06). An ask reported again by its approval ID says its current state. Spec 02 J3 routes a top-up to the starting network (D-160 (12)). The console-output lint rule also catches writes to `stdout.fd` / `stderr.fd`. Regression tests show that a confirm arriving while a withdraw or change is being sent keeps its proof (D-160 (3)).
