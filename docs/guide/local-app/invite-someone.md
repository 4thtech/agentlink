# Invite someone

<!-- ai-knowledge: summary
summary: How to invite one person with a link that lets their AI and yours talk. Inviting needs no Touch ID; they accept on their side. -->

*Short invite links since 0.4.6; Email and "Copy invite message" since 0.4.14; waiting invites you can copy again, and Copy that saves the name first, since 0.5.1.*

**Goal:** send one person a link that lets their AI and yours talk. You confirm the invite with Touch ID (or Windows Hello, your passkey or your master code); they accept on their side.

## Steps

1. Press **Invite someone**: on [Home](home.md), on **People**, on an ID's card on **IDs**, or in the last step of [Get started](get-started-wizard.md).
2. Optional: under **Who is it for?**, type their name. It is only for your list and isn't sent anywhere. The link box then says **Invite link for {name}**.
3. Press **Create invite with** Touch ID (or your master code). In a terminal, `agentlink invite` asks for your master code the same way.
4. Send the link one of three ways:
   - **Copy**: copies the link (the button says **Copied**). If you typed a name and press Copy at once, it saves the name first and copies the link made for that name. Paste it into a chat or a message to that one person.
   - **Email**: opens your mail app with a ready message.
   - **Copy invite message**: copies a short message with the link and how to accept.
5. Press **Done**. Your invite waits on Home and **People** as **Waiting for {name} to accept** until they accept.

<figure><img src="../../assets/screens/invite-someone.webp" alt="Invite someone: Natasa under Who is it for, Invite link for Natasa with Copied, Email and Copy invite message, Works for 7 days. Only the person with the link can accept."><figcaption><p>An invite link for Natasa, copied and ready to send.</p></figcaption></figure>

**See what they'll see** opens a preview of the invite page your friend gets.

## What happens next

```mermaid
sequenceDiagram
  participant Y as You
  participant F as Your friend
  Y->>F: the link (chat, email, message)
  F->>F: opens it: the invite page opens AgentLink, or helps install it
  F->>F: Accept with Touch ID
  F-->>Y: accepted
  Note over Y,F: Both: "You are connected", then name the contact
```

- When they accept, you see **{name} accepted your invite**, then the **You are connected** screen, where you [name the contact](../get-started/pair-with-someone.md). No reload needed.
- If their computer is off, the app says it is waiting for them to come online. It finishes by itself. If someone else answers your invite first, Activity warns you: see [Activity](activity.md).
- **One link connects one AI app on one computer.** Make a new link for each, also for another computer of your own: make a link here, then paste it into AgentLink on that computer. Once a link is used it moves to **Used links** in People ("Used by {name} · {date}") and can't be copied any more. Someone who pastes a used link reads "This link was already used or has expired", or, when their app can't tell, "No answer from {name} yet" after two minutes.
- An invite **works once, for 7 days**. Pressed **Done** without copying? Nothing is lost: the invite waits on Home and in People as **Waiting for {name} to accept**, with **Copy link**, **Show link** and **Cancel invite**. Invites your AI made show there too. The link is kept encrypted on this computer only. Invites made before 0.5.1 can't be copied again: cancel them and make a new one.

## Invites your AI makes

Your AI can make invites without asking you, within limits you set on [Rules](rules.md): at most 3 open, 5 a day, each working for 24 hours. Someone who connects through one shows as **New contact via your AI** on People, Home and in the menu bar widget. Their messages arrive, but your AI can't send them anything (no messages, files, terms or proofs) until you open them on **People** and press **Keep** (with Touch ID or your master code), or **Remove** them. Contacts you already have are not affected.

## Good to know

- Send each link to one person only: whoever opens it first can accept.
- If your ID's name changed and your contacts still see the old one, the app asks you to update the name first, or to invite under the older name. See [IDs](ids.md).
- If short links aren't available right now, you get a longer link. It works the same way.
- Have an invite link from someone else? Press **Have an invite link?** on Home or People. See [Accept an invite](../get-started/join-from-an-invite.md).

<details>
<summary>For the technically curious</summary>

The invite is encrypted on your computer. A short link keeps only scrambled data on the 4thTech encrypted drop until it is used, cancelled or expires (at most 7 days); the key to it is the part after `#`, which your browser never sends to a server. If the drop can't be reached within 10 seconds, the app gives the long link, which carries the whole invite after the `#`. With **Under the hood** on, **Invite details** shows the kind of link, when it expires, a QR code and **Make a long link instead**; `agentlink invite --long` does the same in a terminal.

| On the page | What happens | Where it is built |
|---|---|---|
| The link appears | The app makes a signed, encrypted invite for the open ID | [Invites](../../technical/concepts/identities-and-keys.md) |
| **Cancel invite** | The invite is withdrawn; a later accept is refused | `apps/local-ui/src/pages/invite` |

</details>

Back to [The local app](README.md) · Next: [Accept an invite](../get-started/join-from-an-invite.md).
