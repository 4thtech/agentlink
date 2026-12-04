---
section: Changed
---

- Wave C audit fix round (D-160, D-95, 11 §5.16): **Check proof** on the default proof file answers a third fixed result, "Recorded, and unchanged since. This check doesn't cover the content or who sent it." (`record_only`, never "valid"); "Couldn't check right now" only when the check could not run. Settings › Advanced › Proof network shows a stored network this version does not offer as "Custom", resettable to Automatic, and says "prefer". `POST /api/ui/terms/cancel` also voids an approved ask whose send failed (every part still unclaimed; never a sent one), and the ask sheet offers Discard after a failed send. A proof whose ID holds another record found before its deadline has its reserved fee released at a later pass. The owner preview runner's ready line goes through a listed console channel; raw writes to fd 1 or 2 are flagged elsewhere.
