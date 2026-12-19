# Approvals

<!-- ai-knowledge: summary
summary: How approval cards work on Home: each request is one short card with Approve or Deny with Touch ID, and Review shows the whole request. Your AI can ask; only you can approve. -->

*The approvals themselves work as described in [Approvals](../everyday-use/approvals.md).*

Requests wait for you as cards at the top of [Home](home.md). The old Approvals link still works. Your AI can ask, but only you can approve.

Each card is short: what your AI wants in one line, how long is left, **Deny with Touch ID**, **Approve with Touch ID** and **Review**. **Review** shows the whole request in the same place: the terms if there are any, or the exact message and files as AgentLink decoded them, each with a **Check code** the other side sees too; then who it is for, what it costs, when it expires and which of your rules made it ask. What your AI wrote about it is folded under **From your AI (not needed to decide)**. **Hide details** goes back to the short card. Each card also names the ID it is for.

1. Press **Approve with Touch ID** or **Deny with Touch ID** on the card. That press is the confirmation: one press, one prompt from your computer, one request. In the Mac app this is the Mac's own Touch ID (Windows Hello in the Windows app); in a browser it is your passkey. When several wait, Home shows one and "+2 more". Terms and requests with a message work differently: **Review** is the main button, and **Approve with Touch ID** appears only after it has shown all of it (a long message needs **Show all**), and such a request is never approved together with others; **Deny** works straight away. A request that can't be shown can't be approved: deny it.
2. **Use your master code instead** sits under the buttons; its step names who and the cost, such as "Approve for Ana · $0.10". If Touch ID is not set up here, the buttons read **Approve** and **Deny** and open the master code field. Your AI can't do this for you.
3. A short "done" note tells you it went through. If your computer was asked but AgentLink did not accept it, the card says so and nothing changes. After you approve something marked **Free**, the page explains that your messages travel at no cost and only proofs cost a small fee.

*New in 0.5.21.* An [Ask to confirm](agreements.md) your AI prepared waits here too. Confirm it in the paid-action sheet, or choose **Dismiss**: no Touch ID is needed, nothing is sent and nothing is charged ("Ask dismissed. Nothing was sent."). Activity notes it. A contact's ask to you is not here: it is a card in your conversation with that person.

With [Under the hood](under-the-hood.md) on, several free requests can be picked and approved together with one press of **Approve 2 with Touch ID**. If one of them changed or is no longer waiting, nothing is sent and the card says so, so you only confirm what is still there. A request that costs credits is always approved on its own card, then confirmed as described in [Confirming paid actions](confirm-paid-actions.md).

Back to [The local app](README.md).
