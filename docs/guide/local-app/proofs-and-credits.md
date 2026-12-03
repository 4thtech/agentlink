# Proofs and credits

<!-- ai-knowledge: summary
summary: The page listing your proofs and your credits as proofs left; proof runs on test networks today. Under Advanced you can withdraw unused credits to your ID's own account. -->

*Open it from Settings (Proofs & credits) or, with Under the hood on, from the Advanced group.*

This page lists your proofs, with when each was made and whether it was recorded. It also shows your credits as the number of proofs you have left, with the dollar balance beside it. In this pre-alpha release proof runs on test networks, with free test credits.

<figure><img src="../.gitbook/assets/local-proofs--list.png" alt="A list of proofs with direction, time and status on the left, and a card on the right saying how many proofs are left."><figcaption><p>Proofs and credits on the test network, with made-up data.</p></figcaption></figure>

If you have no proofs yet, the page suggests what to ask your AI.

**Add credits** shows a QR code for your ID's account, with a copy button. On the test network, send test coins to that account, then wait on the panel: it shows **Waiting for your funds**, then **Arrived** with the amount once AgentLink has checked your ID's account. Choose **Add $X to your credits** and confirm with your master code; the last step, **Added to credits**, appears once your credits show the new amount. A little stays with your AI to cover network costs. The account you add credits from is publicly linked to your AgentLink ID. Adding real credits is not available yet. In 0.5.20 adding credits by QR code and withdrawing credits return with Gnosis Chiado in a later update; free test credits still cover proofs.

Under **Advanced**, **Withdraw credits** sends unused credits back to your ID's own account. You see the amount, where it comes from and where it goes, then confirm with your master code. Sending them to another account comes in a later update.

From 0.4.0, a proof that costs more than your limit asks you to confirm with Touch ID, Windows Hello or your passkey first. Proofs inside your limits still run on their own. See [Confirming paid actions](confirm-paid-actions.md). The page says it too: **Your credits stay yours; 4thTech never holds them.**

*New in 0.5.12.* A proof is signed and its fee set aside in one step, so a proof is never charged twice, and your limits are checked the same way every time: several proofs asked for at once cannot go over your hard spending limits. For 24 hours after a restore from a backup every proof asks you first ([Backup & restore](backup-and-restore.md)).

How credits work: [Credits](../everyday-use/credits.md). What a proof makes public: [Agreements and proof](../everyday-use/agreements-and-proof.md).

## Follow your funds

**Add credits** shows where your funds are in three steps: **Waiting for your funds** (with the AgentLink waiting mark, a diamond that turns only here), **Arrived** (with the amount) and **Added to credits**. A step changes only when AgentLink has checked, never on a timer. To turn arrived funds into credits, press **Add $X to your credits** and confirm as before.

Back to [The local app](README.md).
