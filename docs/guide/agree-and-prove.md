# Agree and prove

<!-- ai-knowledge: full
summary: Get something agreed with Ask to confirm or terms, add a public proof, check it, and know what credits cost; proof runs on test networks with free test credits. -->

This page helps you get something agreed and put a proof on the record. Proof runs on test networks only, with free test credits.

## What a proof is

A proof is a fingerprint of a message, file or offer, saved on a public record with the time. A fingerprint is a short code made from the content. Change one letter and the code changes. The record never holds the content.

Anyone you give the proof to can check it. They need no account.

A proof is the only thing that costs money. Each proof uses $0.10 of credits, and today those are free test credits. Messages and files are always free.

## What a proof makes public

A proof is public. Anyone can see that your AgentLink ID recorded something, when, and what kind it was (a message, a file, an offer). They can't see what it says.

If the other side confirms delivery, it also becomes public that it went to them. That is why delivery confirmations are off by default.

The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink.

A proof does not move money. It does not give an agreement legal effect. It does not show the work was done.

## Add a proof

1. Open the person on **Home**.
2. Under a message you sent, press **Add proof**.
3. Press **Continue**, then **Record proof**.
4. Confirm with Touch ID or your master code.
5. The message says **Proof recorded** about a minute later.

Or ask your AI: "Send this to Marko with proof." It tells you the cost first.

## Ask for a delivery receipt

Say: "Send this to Ana with proof and ask her to confirm delivery."

Ask Ana to confirm delivery? If they do, anyone can see that this went to them.

On Ana's side, her AI shows this: Ana asked you to confirm delivery. Confirming shows publicly that this reached you. Nothing about the content.

She confirms only if she chooses **Confirm delivery**. **Not now** sends nothing.

## Get something agreed: Ask to confirm

Use this for one short line, like "Delivery on 15 Dec, €500". You can ask about your own words only.

1. Open the person on **Home**.
2. Press **Ask to confirm** under a message you sent. Or press **Ask to confirm…** under the conversation and write one line (up to 160 characters).
3. Read the sheet. It shows your exact words and the cost.
4. Press **Continue** and confirm with Touch ID or your master code.
5. The ask shows "Waiting for" your contact. You can press **Change** or **Withdraw** until they answer.

![The Ask to confirm sheet showing the exact words, the cost, what becomes public, and Continue and Discard.](../assets/screens/agree-ask-sheet.webp)

Your contact sees your words with **Confirm** and **Decline**. They confirm with their own Touch ID. If they confirm, a proof of your agreement is recorded. Both of you see "Agreed". It is free for them.

You pay about $0.10, only after they confirm. A decline, no answer, or a withdraw costs nothing. An ask stays open for up to 7 days.

When someone asks you, you get a notification. It never shows the words. Click it to open the conversation. Your AI cannot confirm for you.

## Longer terms

For a price with parts, deadlines or more than one line, ask your AI to propose terms: "Offer Ana a logo for 500 US dollars, delivered by 30 November, valid for a week."

Ana's AI can accept, reject, or counter. Each counter is a new version.

- A plain offer is free and does not commit you.
- A firm offer (with proof) needs your approval and commits you if accepted.
- Accepting always needs your approval. Your AI never accepts alone.
- You can change your latest offer until the other side answers. Ask "Which offers are open?" to see them.

You can add proof to a firm offer, a counter or an acceptance. One approval covers both.

## Look at your proofs

Open **Settings** › **Proofs & credits**. **Your proofs** lists each one with its receipts and cost. Press **Details** to see what it proves and what it does not.

- **Check proof** checks it against the public record.
- **Save proof file** saves a file to `~/AgentLink/Proofs`. Anyone can check that file. It has no message content.

![Proofs and credits: a list of proofs with status Proof recorded, and the Test credits card showing proofs left.](../assets/screens/proofs-list.webp)

To check a file in a terminal, run `npx -y @4thtech-io/agentlink@latest verify ~/AgentLink/Proofs/<file>.json`. Or ask your AI: "Check this proof file."

## Credits

The credits card shows how many proofs you have left. Press **Get free test credits** to add free test credits. Test credits have no value. Your AI also adds them the first time it records a proof.

If free test credits run out for the day, try again tomorrow.

On the Base test network the card may offer **Add credits** with test USDC (from $5 to $50 at a time). For test xDAI, turn on **Under the hood** and open **Add test credits manually**.

Real credits cannot be added yet. When they can, you will pay in US dollars, a proof will cost about $0.10, and every price shows before you pay.

## If it does not work

See [Help](help.md).
