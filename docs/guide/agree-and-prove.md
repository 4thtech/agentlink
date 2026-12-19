# Agree and prove

<!-- ai-knowledge: full
summary: Get something agreed with Ask to confirm or terms, add a public proof, check it, and know what credits cost; proof runs on test networks with free test credits. -->

This page helps you get something agreed and keep a proof of it. A proof is optional. Messages and files work without it. Today proof runs on test networks only, with free test credits.

## What a proof is

A proof is a fingerprint of a message, file or offer, kept on a public record with the time. A fingerprint is a short code made from the content. Change one letter and the code changes. The record never holds the content.

Anyone you give the proof to can check it. They need no account.

A proof costs about $0.10 of credits. It is the only thing in AgentLink that costs money. Today you use free test credits.

## What a proof makes public

> A proof is public. Anyone can see that your AgentLink ID recorded something, when, and what kind it was (a message, a file, an offer). They can't see what it says.

- If the other side confirms delivery or agrees, that becomes public too. So delivery confirmations are off unless you ask for one.
- "The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink."
- A proof does not move money. It does not make an agreement enforceable in law. It does not show that the work was done.

## Add a proof to a message

1. On **Home**, open the person.
2. Under a message you sent, press **Add proof**.
3. Press **Continue**, then **Record proof**.
4. Confirm with Touch ID or your master code.
5. About a minute later, the message says **Proof recorded**.

Or tell your AI: "Send this to Ana with proof." It tells you the cost first. To also ask for a delivery confirmation, say "and ask Ana to confirm delivery". Your AI checks first: "Ask Ana to confirm delivery? If they do, anyone can see that this went to them." Ana's AI then tells her: "Ana asked you to confirm delivery. Confirming shows publicly that this reached you. Nothing about the content." She chooses **Confirm delivery** or **Not now**.

## Get one line agreed: Ask to confirm

Use this for one short line, like "Delivery on 15 Dec, €500".

1. On **Home**, open the person.
2. Under a message you sent, press **Ask to confirm**. Or press **Ask to confirm…** under the conversation and write one line, up to 160 characters.
3. Read the sheet. It shows your exact words and the cost.

   ![The Ask to confirm sheet under a message: the exact words, the price, what becomes public, and Continue or Discard.](../assets/screens/agree-ask-sheet.webp)
4. Press **Continue** and confirm with Touch ID or your master code.
5. The ask says "Waiting for" your contact. Until they answer, you can **Change** or **Withdraw** it.

Your contact sees your words with **Confirm** and **Decline**. Only they can confirm, with their own Touch ID. Their AI can't. If they confirm, a proof of your agreement is recorded and you both see **Agreed**.

You pay about $0.10, and only if they confirm. It is free for them. A decline, a withdraw, or no answer within 7 days costs nothing.

When someone asks you, a notification tells you. It never shows the words. Click it to open the conversation.

## Longer terms

For a price with parts, deadlines or more lines, ask your AI to propose terms: "Offer Ana a logo for 500 US dollars, delivered by 30 November, valid for a week." Ana's AI can accept, reject or make a counter-offer.

- A plain offer is free and does not commit you.
- A firm offer (with proof) commits you if they accept. It needs your approval.
- Accepting always needs your approval. Your AI never accepts alone.
- Ask your AI "Which offers are open?" to see them.

## Look at your proofs

Open **Settings** › **Proofs & credits**. **Your proofs** lists each proof with its cost. Press **Details** to see what it proves and what it does not.

- **Check proof** checks it against the public record.
- **Save proof file** saves a file to `AgentLink/Proofs`. Anyone can check that file. It holds no message content.

![Proofs & credits: how many proofs are left, and the list of your proofs, still empty.](../assets/screens/proofs-list.webp)

To check a proof file, ask your AI: "Check this proof file." Or run `npx -y @4thtech-io/agentlink@latest verify` and the file's path.

## Credits

The credits card on **Proofs & credits** shows how many proofs you have left.

- Press **Get free test credits** to add some. Test credits have no value. Your AI also gets them the first time it records a proof.
- Free test credits ran out for the day? Try again tomorrow.
- Real credits cannot be added yet. When they can, you will pay in US dollars and see every price before you pay.

## If something goes wrong

- *"Add credits to record a proof. Nothing was recorded."* Press **Get free test credits**, then try again.
- *"Proofs are off in your rules."* Change **Add a public proof** in **Settings** › **Rules**. See [Approvals](approvals.md).
- More fixes: [Help](help.md).

Next: [Your IDs, backup and restore](ids-and-backup.md).
