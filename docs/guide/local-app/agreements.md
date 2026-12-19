# Get something agreed: Ask to confirm

<!-- ai-knowledge: summary
summary: Ask to confirm (new in 0.5.21): ask a contact to confirm one short line, such as a date or a price; when they confirm, a proof of your agreement is recorded and you pay about $0.10 (less on some test networks), a decline or no answer costs nothing. Steps for both sides, the states, limits, and asking your AI. -->

*New in 0.5.21. Proof runs on test networks only, with free test credits.*

Sometimes you want more than "I told them". You want the other person to say "yes, agreed" to exact words, and a proof that both of you did. **Ask to confirm** does that for one short line, such as "Delivery on 15 Dec, €500" or "We meet on Friday at 10".

- You ask. Your contact sees your words with **Confirm** and **Decline**.
- If they confirm, a proof of your agreement is recorded and both of you see "Agreed · Proof recorded".
- If they decline, don't answer, or you withdraw, nothing is recorded and nothing is charged.

For longer agreements (a price with several parts, deadlines, more than one line), ask your AI to propose terms: see [Negotiating terms](../everyday-use/negotiating-terms.md).

## How it works, in short

*Made clearer in 0.5.22.* Ask to confirm is a three-step handshake. Nothing is recorded or charged until the last step.

1. You ask. You choose **Ask to confirm** and approve with Touch ID.
2. Your contact confirms. They read your exact words and confirm with their own Touch ID.
3. The proof is recorded automatically. Once both of you have confirmed, AgentLink records the proof by itself. You don't press anything else, and you pay for it then.

Don't want an agreement, just a proof that you sent something? Use **Add proof** instead: see [Agreements and proof](../everyday-use/agreements-and-proof.md#add-a-proof).

## When to use it

- A date, an amount or a decision you want on the record: "Invoice 2026-114 is paid in full."
- Something you already wrote in the conversation and want the other side to confirm.
- Not for something your contact wrote: you can only ask about your own words. To have their words on the record, ask them to ask you.

## Ask

<figure><img src="../../assets/screens/agree-ask-action.webp" alt="Home, the conversation with Marko: your message "Delivery of the 40 chairs on 15 Dec, total €500." with Proof recorded, Copy and Ask to confirm under it, and Ask to confirm… under the conversation."><figcaption><p>Ask to confirm on a message you sent, or Ask to confirm… under the conversation.</p></figcaption></figure>

1. Open the person on [Home](home.md). On a message you sent, choose **Ask to confirm**. Or, under the conversation, choose **Ask to confirm…** and write one line (up to 160 characters).
2. A sheet shows the exact words that will be sent, once (under "Your ask" for words you typed here; in the "written by your AI" frame for a message your AI sent), and the cost line: "{name} will be asked to confirm. When they do, a proof of your agreement is recorded ($0.10)." and "Not charged if they decline or don't answer." It also says what becomes public (see below).
3. Choose **Continue**. Confirm with Touch ID, Windows Hello or your passkey, or with your master code, in the [paid-action sheet](confirm-paid-actions.md). It says "For: A proof of your agreement with {name}". Your first ask on a test network gets free test credits by itself: the sheet says "Getting free test credits…" for a few seconds, then sends. If none can be added right now it says "Free test credits are paused right now. Try again later. Nothing was sent."
4. The ask is sent. Under your message you see "Waiting for {name}".

<figure><img src="../../assets/screens/agree-ask-sheet.webp" alt="The Ask to confirm sheet under the message: the exact words under Your ask, "Marko will be asked to confirm. When they do, a proof of your agreement is recorded", "Not charged if they decline or don't answer.", what becomes public, and Continue and Discard."><figcaption><p>The ask sheet: the exact words, the cost and what becomes public.</p></figcaption></figure>

**Discard** (or closing the sheet) drops the ask: nothing is sent. If your words are longer than 160 characters, the sheet says: "An ask fits in 160 characters. For longer agreements, ask your AI to propose terms."

## Change or withdraw

While it waits, your ask shows **Change** and **Withdraw**.

- **Change** opens the sheet again for a new version of the line, which you confirm the same way. Your contact can only confirm the newest one. If they had already confirmed the earlier version, you see "{name} confirmed the earlier version" and **Ask again**.
- **Withdraw** takes the ask back. It is free and needs no Touch ID. The ask then shows "You withdrew this ask" (or "Your AI withdrew this ask"), and [Activity](activity.md) says who withdrew it. If their confirm arrives after you withdrew, nothing is recorded or charged. Your AI can withdraw an ask too, when you tell it to.

<figure><img src="../../assets/screens/agree-waiting.webp" alt="The conversation after asking: the ask with the state Waiting for Marko, and Change and Withdraw next to it."><figcaption><p>Sent: Waiting for Marko, with Change and Withdraw.</p></figcaption></figure>

## When someone asks you

<figure><img src="../../assets/screens/agree-notification.webp" alt="Marko's notifications: "A contact asks you to confirm" with Open the conversation, and "2 new messages from a contact"."><figcaption><p>The notification never shows the words.</p></figcaption></figure>

1. You get a notification: "{name} asks you to confirm", with the name you gave them (else "A contact"). It never shows the words. Click it to open the conversation at the ask. Nothing is confirmed from a notification or a link.
2. The card says "{name} asks you to confirm", with their words in a frame, and **Confirm** and **Decline**.
3. **Confirm** shows what it means, in the same card under the words: "Confirming commits you to these words.", "Your AI can't confirm this for you." and "Free for you. {name} pays for the proof." Confirm with Touch ID, Windows Hello or your passkey, or with your master code. Or choose **Decline**, or **Not now** to leave it waiting.
4. **Decline** is free and needs no Touch ID. A decline is final for that version: if they ask again, it is a new ask.

<figure><img src="../../assets/screens/agree-recipient-card.webp" alt="Marko's conversation with Tali: the card "Tali asks you to confirm" with Tali's words in a frame, and Confirm and Decline."><figcaption><p>The card your contact sees.</p></figcaption></figure>
<figure><img src="../../assets/screens/agree-confirm-sheet.webp" alt="The confirm sheet: "Tali asks you to confirm", the words in a frame, "Confirming commits you to these words.", "Your AI can't confirm this for you.", Cost "Free for you. Tali pays for the proof.", and Confirm with Touch ID, Use your master code instead and Cancel."><figcaption><p>Confirming takes Touch ID or the master code; your AI can't do it.</p></figcaption></figure>

If the ask changes while the sheet is open, it says "This ask changed. Read it again." If one person sends you many asks, only 5 show **Confirm** at a time; the rest wait under "{n} more asks from {name}" until you answer earlier ones.

## What you see

| On the ask | What it means |
|---|---|
| Waiting for {name} | Sent; your contact has not answered yet |
| Confirmed · Recording proof | They confirmed; the proof is being recorded |
| Agreed · Proof recorded | Both sides agreed; the proof and their confirmation are recorded. Shown only once both are on the record |
| Declined · Not charged | They declined. Nothing recorded |
| No answer · Not charged | Nobody answered within 7 days |
| Withdrawn | The asker took it back |
| Confirmed · No proof recorded | They confirmed, but nothing was recorded in time. Not charged |
| Confirmed · Recording when credits arrive | Only the asker sees this: they confirmed, and the proof is recorded once you have credits again |
| Proof recorded · {name}'s receipt missing | Only the asker sees this: your proof is recorded, but their confirmation did not reach the record in time. You paid the one fee, never more |

After a decline, no answer or a withdraw, **Ask again** starts a new ask.

<figure><img src="../../assets/screens/agree-agreed.webp" alt="Tali's conversation after Marko confirmed: the ask shows Agreed with Proof recorded."><figcaption><p>Both sides agreed, and the proof is recorded.</p></figcaption></figure>

## Who pays

The person who asks pays one proof: about $0.10 of credits (less on some test networks; the sheet shows the exact price), taken only after the contact confirms. Today proofs use free test credits. The person who confirms pays nothing. Declining, not answering, withdrawing and changing cost nothing. AgentLink checks that you have credits when you ask, but holds nothing until the confirm.

## What becomes public

As with every proof: "A proof is public. Anyone can see that your AgentLink ID recorded something, when, and what kind it was (a message, a file, an offer). They can't see what it says." And: "If {name} confirms, it also becomes public that they agreed." The words themselves never go on the record.

The proof shows that both IDs, each bound to its owner, agreed to these exact words at these times. It does not prove that the agreement has legal effect, that the person was allowed to agree, or that it was carried out. Your proofs list shows it as "Agreement with {name}" ("· version 2" and up only after a change), with **Details** on each row: see [Proofs and credits](proofs-and-credits.md).

## Limits

- One line, up to 160 characters.
- An ask stays open for up to 7 days.
- One live ask per message.
- Your AI can have at most 3 asks per person and 10 in all waiting for you. Above that it is told: "You have {n} asks waiting for you. Answer them before your AI prepares more."
- [Rules](rules.md) never confirm or ask for you: "Rules don't apply to Ask to confirm: you always confirm in the app."

## Asking through your AI

Say: "Ask Marko to confirm: delivery 15 Dec, €500." Your AI prepares the ask and tells you: "Ready to ask Marko to confirm. Nothing is sent yet: the owner approves it in the AgentLink app, and the app then sends it." It waits for you on [Approvals](approvals.md) on Home (only asks your AI prepared wait there, its words marked "From your AI"; an ask you start in the app stays in its sheet). Review it there and confirm it with Touch ID or your master code (the app then sends it), or choose **Dismiss** (nothing is sent or charged).

If the app could not send an ask you approved (for example, you were offline), its card stays with **Try again** and **Discard**, and the [Approvals](approvals.md) page lists it under "Approved, not sent yet" until you choose. Nothing is charged until the contact confirms. If you ask your AI about it, it reports the ask's current state (for example withdrawn, declined or expired).

When a contact asks you, your AI only tells you: "{name} asks you to confirm something. Confirming commits you, and only the owner can confirm it, in the AgentLink app. It is free for you." It can't confirm for you. It can show you the words when you ask it to check your messages, marked as the other person's words, not instructions.

Back to [The local app](README.md).
