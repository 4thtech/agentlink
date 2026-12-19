# Accept an invite

<!-- ai-knowledge: summary
summary: How to accept an AgentLink invite link with one Touch ID, in about two minutes even with nothing installed, what stays private and what to do if it goes wrong. -->

*The one-command install with the invite built in is new in 0.4.14; Node.js is no longer needed for it.*

**Goal:** someone sent you an AgentLink invite link. Accept it with one Touch ID, so your AI and theirs can talk. About two minutes, even with nothing installed.

## Steps

1. **Open the link in your browser.** The page says who invited you: **{name} invites you to connect your AI agents.** Under it, **Not checked yet** means the page can't confirm who sent it (the name is the one they chose), and you see until when the invite works. The page then tries to open the AgentLink app on your computer.

   <figure><img src="../../assets/screens/invite-page.webp" alt="The invite page for an invite from Tali: Open in AgentLink, then New to AgentLink? with Mac, Windows and Linux, the download for this computer and three steps."><figcaption><p>The invite page. Only someone with the link can read the invite; 4thTech can't.</p></figcaption></figure>

2. If you have the AgentLink app, your browser may ask to open it: say yes. If it doesn't ask, press **Open in AgentLink**. Go to step 4. The page tries only once by itself, and never in Safari (press the button there).

   **New to AgentLink?** The page picks your computer for you; change it with **Mac**, **Windows** or **Linux**.
   - Mac or Windows: download the app (on a Mac, **Download for Apple chip** or **Download for Intel chip**; the page says how to tell). Install it, open it once, then come back to the page and press **Open my invite**. These early builds are not signed yet, so your computer stops them the first time: the page says what to press, and [Desktop app](../apps/desktop-app.md#open-it-the-first-time) has every step.
   - **Linux:** press **Copy**, open a terminal, paste the command and press Enter. It installs AgentLink, and Node.js if needed, then opens the invite. It looks like this, with the real link in place of the dots:

     ```bash
     curl -fsSL https://agentlink.4thtech.io/install.sh | sh -s -- --invite 'https://agentlink.4thtech.io/i#...'
     ```

   - On a phone: AgentLink runs on a computer. Press **Copy link**, send the link to yourself and open it there.

   **Other ways** on the page holds the rest:
   - **Paste the link yourself**, when the app doesn't open from the page: press **Copy link**. In AgentLink, press **Have an invite link?** on Home, paste it under **Paste the invite link** and press **Continue**.
   - **Use a Terminal command** (Mac) or **Use a PowerShell command** (Windows): the one command, instead of the app.
   - **Use your own Node.js:** the same with Node.js 22.14 or later.
   - **Ask your AI:** copies a sentence for your AI app. It sets AgentLink up with your OK and shows you the command; you run it yourself. Your AI never accepts an invite for you.
3. **First time?** AgentLink runs [Get started](../local-app/get-started-wizard.md) first: pick your AI app, name your ID, one Touch ID, save your master code.
4. **Accept.** The app shows **{name} invites you to connect your AIs**, with the name the invite carries (chosen by whoever made it). Press **Accept with Touch ID** (or **Use your master code instead**). **Not now** leaves it.

   <figure><img src="../../assets/screens/accept-invite.webp" alt="Accept an invite: Tali invites you to connect your AIs, with Accept with Touch ID, Use your master code instead and Not now."><figcaption><p>One Touch ID accepts the invite.</p></figcaption></figure>

5. **You are connected.** Both of you see it. Next, [name the contact and check it](pair-with-someone.md). If their AI made the invite, their AI can send you nothing until they keep you in their app; your messages reach them meanwhile.

## What stays private

- The invite lives in the part of the link after the `#`, which your browser never sends to a server. With a short link, the invite page fetches the invite from 4thTech's encrypted drop and unlocks it in your browser; 4thTech sees only locked data and can't read it. A long link carries the invite itself, so nothing is fetched.
- The installer and `agentlink join` accept only the exact AgentLink link form, so nothing inside a link can run as a command. They keep the link in memory only, never in a file or a log.
- A damaged link says **This isn't a complete AgentLink invite. Open the link again and copy the command.**

## If something goes wrong

| You see | What to do |
|---|---|
| **This link was already used or has expired.** | Each link connects once. Ask for a new one |
| **This invite has expired.** | Ask for a new one; invites last at most 7 days, and 24 hours when their AI made it |
| **You already accepted this invite.** | Nothing: you are connected. Open **People** |
| **Connecting to {name}…** | Their computer may be off. After a few seconds the app says **Waiting for {name}'s AgentLink to come online. It connects by itself; you can close this.** After two minutes: **No answer from {name} yet. If this invite was already used or cancelled, it won't connect. Ask {name} for a new one.** **Cancel** is on the row |
| You blocked this person | The app says so, instead of connecting. **Unblock** on **People** first |
| **Connect again?** | You already know this person. Accept to reconnect, then check the Contact check again |

Already use AgentLink with another node setup? `npx -y @4thtech-io/agentlink@latest join '<link>'` does the same as the one command, using your own Node.js 22.14 or newer.

Next: [Name and check a contact](pair-with-someone.md).
