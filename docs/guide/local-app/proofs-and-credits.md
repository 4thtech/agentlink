# Proofs and credits

<!-- ai-knowledge: summary
summary: The page listing your proofs (with details, Check proof and Save proof file) and your test credits as proofs left; Add test credits manually and Withdraw credits sit under Under the hood. Proof runs on test networks today. -->

*Open it from Settings (Proofs & credits) or, with Under the hood on, from the Advanced group. Proof details, the new credits card and Add test credits manually are new in 0.5.21.*

This page lists your proofs and shows your credits as the number of proofs you have left. In this pre-alpha release proof runs on test networks, with free test credits.

<figure><img src="../../assets/screens/proofs-list.webp" alt="Proofs & credits: Your proofs, newest first, with an agreement and a message, each Paid and Proof recorded, and the Test credits card with the proofs left."><figcaption><p>Your proofs and your test credits.</p></figcaption></figure>

## Your proofs

The list is headed "Your proofs, newest first". Each row says what the proof is ("Message to Ana", "File from Marko", "Agreement with Ana" for an [Ask to confirm](agreements.md); "· version 2" and up only after a change), the contact by the name the conversation shows, when, its receipts (such as Delivered or Accepted, or "No receipts yet") and its cost: Held while it is being recorded, Paid once it is, or Not charged. If you have no proofs yet, the page suggests what to ask your AI.

**Details** opens one proof:

- **What this proves**: "This was recorded at this time, and nobody has changed it since." For an agreement: "Both sides agreed to these exact terms at these times."
- **What it doesn't prove**: "That what was sent is true, or that the work was done." For an agreement: "Legal enforceability, authority to agree, or that the work was delivered."
- Its receipts, and **Open in conversation** to see the message.
- **Check proof** checks it on this computer against the public record. The usual answer is "Recorded, and unchanged since. This check doesn't cover the content or who sent it." (the proof file has no content, so the check confirms the record only); "This proof doesn't check out." means it failed, and "Couldn't check right now. Try again in a minute." appears only when the check could not run.
- **Save proof file** writes a proof file to your AgentLink Proofs folder ("Saved to AgentLink/Proofs."). "The file shows the proof, your ID card and the message details. It does not include the content." Anyone can check that file, as in [Agreements and proof](../everyday-use/agreements-and-proof.md#save-and-check-a-proof-file).

<!-- screenshot: proof-detail -->

## Your credits

The card shows **Test credits** and how many proofs you have left, worked out from the price of one proof on the network your credits are on. Under it: "Proofs are free during the beta." and "Your credits stay yours; 4thTech never holds them." When you have none left: "Your first proof adds free test credits automatically." You don't need to do anything else: your AI adds free test credits for itself the first time it records a proof.

AgentLink picks the network for you. In 0.5.21 it picks between both test networks again, and every new user starts on the same one. To choose one yourself, see **Proof network** in [Under the hood](under-the-hood.md).

From 0.4.0, a proof that costs more than your limit asks you to confirm with Touch ID, Windows Hello or your passkey first. Proofs inside your limits still run on their own. See [Confirming paid actions](confirm-paid-actions.md).

*New in 0.5.12.* A proof is signed and its fee set aside in one step, so a proof is never charged twice, and your limits are checked the same way every time: several proofs asked for at once cannot go over your hard spending limits. For 24 hours after a restore from a backup every proof asks you first ([Backup & restore](backup-and-restore.md)).

Test credits from before 0.5.20 are not shown, because proof on the test networks started afresh in 0.5.20.

How credits work: [Credits](../everyday-use/credits.md). What a proof makes public: [Agreements and proof](../everyday-use/agreements-and-proof.md).

## Under the hood: add test credits manually

You rarely need this: free test credits cover your proofs. If you want more test credits than the free ones, open **Under the hood · Add test credits manually** under the credits card. It holds **Add credits** and, when you have credits to take back, **Withdraw credits**. Adding test credits by hand works on one of the test networks; the panel names it.

<figure><img src="../../assets/screens/credits-add-manually.webp" alt="Proofs & credits with no proofs yet: the Test credits card with 0 proofs left, "Your first proof adds free test credits automatically.", and Under the hood · Add test credits manually opened, with Add credits."><figcaption><p>Under the hood · Add test credits manually, under the credits card.</p></figcaption></figure>

**Add credits** shows the network and the coin to send (test xDAI), your ID number with a QR code, and **Copy account** next to it. It also tells you how much to send:

- "One proof costs …", from the network's current price.
- A suggestion for 10 proofs and for 100 proofs ("For 10 proofs, send … xDAI").
- "Send at least …" and how much stays with this ID to cover network costs, when AgentLink knows it.

Send that amount of test xDAI from another account to the account shown. When it arrives, the page says what it is worth ("That is about 12 proofs."). "The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink."

**Withdraw credits** takes unused credits back to this ID's own account, after you confirm with your master code. "Credits go back to this ID's own account. Sending them to another account comes in a later update."

## Follow your funds

After you send funds, **Add credits** shows where they are in three steps: **Waiting for your funds** (with the AgentLink waiting mark, a diamond that turns only here), **Arrived** (with the amount) and **Added to credits**. A step changes only when AgentLink has checked, never on a timer. To turn arrived funds into credits, press **Add $X to your credits** and confirm with your master code.

Back to [The local app](README.md).
