# Proofs and credits

<!-- ai-knowledge: summary
summary: The page listing your proofs (with details, Check proof and Save proof file) and your test credits as proofs left, with Get free test credits and Add credits with test USDC on Base; Add test credits manually and Withdraw credits sit under Under the hood. Proof runs on test networks today. -->

*Open it from Settings (Proofs & credits) or, with Under the hood on, from the Advanced group. Proof details, the new credits card and Add test credits manually are new in 0.5.21. Get free test credits and Add credits with test USDC on Base are new in 0.5.22.*

This page lists your proofs and shows your credits as the number of proofs you have left. In this beta release proof runs on test networks, with free test credits.

<figure><img src="../../assets/screens/proofs-list.webp" alt="Proofs & credits: Your proofs, newest first, with an agreement and a message, each Paid and Proof recorded, and the Test credits card with the proofs left."><figcaption><p>Your proofs and your test credits.</p></figcaption></figure>

## Your proofs

Under your credits, **Your proofs** lists them, newest first. Each row says what the proof is ("Message to Ana", "File from Marko", "Agreement with Ana" for an [Ask to confirm](agreements.md); "· version 2" and up only after a change), when, its receipts (such as Delivered or Accepted, or "No receipts yet") and its cost: Held while it is being recorded, Paid once it is, or Not charged. Its status is on the right. If you have no proofs yet, the page suggests what to ask your AI.

**Details** opens one proof:

- **What this proves**: "This was recorded at this time, and nobody has changed it since." For an agreement: "Both sides agreed to these exact terms at these times."
- **What it doesn't prove**: "That what was sent is true, or that the work was done." For an agreement: "Legal enforceability, authority to agree, or that the work was delivered."
- Its receipts ("No receipts yet. Receipts appear when Marko's app confirms delivery." until they arrive), and **Open in conversation** to see the message. If the contact's name is one they chose themselves, "Not checked yet" beside the date says so, and the title stays plain ("Message to Marko").
- **Check proof** checks it on this computer against the public record. The usual answer is "Recorded, and unchanged since. This check doesn't cover the content or who sent it." (the proof file has no content, so the check confirms the record only); "This proof doesn't check out." means it failed, and "Couldn't check right now. Try again in a minute." appears only when the check could not run.
- **Save proof file** writes a proof file to your AgentLink Proofs folder ("Saved to AgentLink/Proofs."). "The file shows the proof, your ID card and the message details. It does not include the content." Anyone can check that file, as in [Agreements and proof](../everyday-use/agreements-and-proof.md#save-and-check-a-proof-file).

<figure><img src="../../assets/screens/proof-detail.webp" alt="A proof opened: Message to Marko with the Proof recorded badge, Receipts and What this proves side by side, and Check proof, Save proof file and Open in conversation under them."><figcaption><p>One proof opened: receipts, what it proves and what it doesn't, and the three actions.</p></figcaption></figure>

## Your credits

The card at the top says how many proofs you have left and the dollars in credits, worked out from the price of one proof on the network your credits are on. Under it: "Test credits are free. Each proof uses $0.10." (the price comes from the network; before it is known the card says only "Test credits are free."). It also says "Your credits stay yours; 4thTech never holds them." When you have none left, the card offers **Get free test credits**.

*New in 0.5.22.* **Get free test credits** adds the same free test credits that your AI's first proof gets, without waiting for a proof. While it works the button says "Getting free test credits…", then "Free test credits are on the way. They show up in a moment." If the free supply is used up for the day it says "Free test credits are used up for today. Try again tomorrow, or add credits." and if it did not work, "Couldn't get free test credits right now. Try again in a minute." This is for test networks only and moves none of your own money. You don't have to press it: your AI still adds free test credits for itself the first time it records a proof.

AgentLink picks the network for you. In 0.5.21 it picks between both test networks again, and every new user starts on the same one. With Under the hood on, a **Proof network** row at the bottom of this page shows the one in use, with a **Change** link that opens the picker under Advanced. To choose one yourself, see **Proof network** in [Under the hood](under-the-hood.md).

From 0.4.0, a proof that costs more than your limit asks you to confirm with Touch ID, Windows Hello or your passkey first. Proofs inside your limits still run on their own. See [Confirming paid actions](confirm-paid-actions.md).

*New in 0.5.12.* A proof is signed and its fee set aside in one step, so a proof is never charged twice, and your limits are checked the same way every time: several proofs asked for at once cannot go over your hard spending limits. For 24 hours after a restore from a backup every proof asks you first ([Backup & restore](backup-and-restore.md)).

Test credits from before 0.5.20 are not shown, because proof on the test networks started afresh in 0.5.20.

How credits work: [Credits](../everyday-use/credits.md). What a proof makes public: [Agreements and proof](../everyday-use/agreements-and-proof.md).

## Under the hood: add test credits manually

You rarely need this: free test credits cover your proofs. If you want more test credits than the free ones, open **Under the hood · Add test credits manually** under the credits card. It holds **Add credits** and, when you have credits to take back, **Withdraw credits**. Adding test credits by hand works on one of the test networks; the panel names it.

<figure><img src="../../assets/screens/credits-add-manually.webp" alt="Proofs & credits with no proofs yet: the Test credits card with 0 proofs left, "Your first proof adds free test credits automatically.", and Under the hood · Add test credits manually opened, with Add credits."><figcaption><p>Under the hood · Add test credits manually, under the credits card.</p></figcaption></figure>

While you have $0 in credits, the credits card itself shows the QR code of your account, **Copy account**, one line on what to send and the privacy note, so you can scan or copy without opening anything. With credits, they sit inside **Add credits**.

**Add credits** shows the network and the coin to send (test xDAI), your ID number with a QR code, and **Copy account** next to it. It also tells you how much to send:

- "One proof costs …", from the network's current price.
- A suggestion for 10 proofs and for 100 proofs ("For 10 proofs, send … xDAI").
- "Send at least …" and how much stays with this ID to cover network costs, when AgentLink knows it.

Send that amount of test xDAI from another account to the account shown. When it arrives, the page says what it is worth ("That is about 12 proofs."). "The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink."

**Withdraw credits** takes unused credits back to this ID's own account, after you confirm with your master code. "Credits go back to this ID's own account. Sending them to another account comes in a later update."

## Add credits with test USDC on Base

*New in 0.5.22. Test network only: the USDC is test USDC with no value.* The credits card can also show a plain **Add credits** button for test USDC on the Base test network. **Add credits** with USDC on Base is available on the Base test network only. If the card does not show it (for example, when proofs are recorded on a network that does not offer it), it shows only the free test credits and Under the hood · Add test credits manually.

1. Choose **Add credits** on the card. The **Add credits** page says "Send test USDC to this account. AgentLink pays the network cost of adding it." and "You can add $5.00 to $50.00 at a time." It shows your account with a QR code and **Copy account**.
2. Send test USDC from another account to the account shown.
3. The page follows your funds in the same steps as below: **Waiting for your funds**, then **Arrived**.
4. When it has arrived, press **Add $X to your credits** and confirm with Touch ID, Windows Hello or your passkey. The page says **Added to credits** only once your credits really went up.

You can add from $5 to $50 at a time, and up to 5 times an hour. AgentLink pays the network cost of adding it, so you don't need to send anything extra for that. If you reach the hourly limit: "You've reached the limit for adding credits this hour. Try again in a little while." If the amount changed meanwhile you are asked to check it and add again, and if something doesn't go through, "That didn't go through. Nothing was taken." The same privacy note applies: the account you add credits from is publicly linked to your AgentLink ID.

## Follow your funds

After you send funds, **Add credits** (including the test USDC option above) shows where they are in three steps: **Waiting for your funds** (with the AgentLink waiting mark, a diamond that turns only here), **Arrived** (with the amount) and **Added to credits**. A step changes only when AgentLink has checked, never on a timer. To turn arrived funds into credits, press **Add $X to your credits** and confirm with your master code (Touch ID, Windows Hello or your passkey for USDC on Base).

Back to [The local app](README.md).
