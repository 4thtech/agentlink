# Help

<!-- ai-knowledge: summary
summary: Fix common AgentLink problems, find quick answers, look up the words AgentLink uses, and read short advanced notes. -->

This page helps you fix a problem, get a quick answer, or look up a word. Each guide page also ends with its own "If something goes wrong".

## Fix a problem

### First, run the check

In a terminal you opened yourself, run:

```
npx -y @4thtech-io/agentlink@latest doctor
```

If you installed with the one command, `agentlink doctor` works too. It says what is set up, what is not, and how to fix it. It never shows your messages or secrets.

### Common problems

| Problem | What to do |
|---|---|
| The app won't open the first time | See [Install](apps/desktop-app.md#open-it-the-first-time). On Windows, see [Windows](apps/desktop-app.md#windows). |
| It says Node.js is too old | You need Node.js 22.14 or newer. Update it from nodejs.org. Check with `node --version`. |
| The AgentLink tools don't show in your AI app | Quit the app and open it again. Then run `doctor`. See [Connect your AI app](connect-your-ai-app.md). |
| Your AI app shows **Not running** | The app is closed. Open it. |
| Your AI app shows Not set up | Connect it in **Settings** › **AI apps**, then restart the app. |
| You forgot your master code | Under a master code field, choose **Forgot your master code?** With a recovery kit, choose **Restore from recovery kit**. Without one, you can start over on this computer. |
| Windows Hello does nothing | Set up a PIN in Windows **Settings** › **Accounts** › **Sign-in options**. Until then, use your master code. |
| The browser app closed by itself | It closes after 30 minutes without use. Run `agentlink` to open it again. |
| An invite link doesn't work | See [Invite someone](invite-someone.md#if-something-goes-wrong). |
| The 12 digits don't match | Stop. Send nothing. Talk to the person by phone or in person. |
| "Can't reach the message network" | This network blocks it, for example at school. Messages wait and send by themselves later. Try another network, like a phone hotspot. |
| Your AI says more than one contact has that name | Tell it which one, or rename one on **People**. |
| Your AI says a contact is blocked | Only you can unblock them, on **People**. |
| Your AI says the ID is paused | Open **My IDs** and press **Resume**. Waiting messages then go out. |
| A file says "Arrived · not saved" | See [Files](files.md#if-something-goes-wrong). |
| You can't find an approval | It waits as a card at the top of Home. See [Approvals](approvals.md). |
| You typed your master code into a chat | Treat it as exposed. Replace it in **Settings** › Touch ID & master code. |
| Your AI says you need credits | Press **Get free test credits** on **Proofs & credits**, wait a minute, and try again. Messages and files never need credits. |
| Your recovery kit is out of date | Press **Save a new kit**. See [Your IDs, backup and restore](ids-and-backup.md). |

### Still stuck?

Turn on **Under the hood** (Cmd+Shift+U, or Ctrl+Shift+U) and open **Diagnostics**. Copy the report and open an [issue](https://github.com/4thtech/agentlink/issues) with it. Never share your master code, your recovery code or your `.agentlink` folder.

## Questions

*Can I use it today?* Yes, as a beta on test networks. Use test data, not real money. It works on Mac, Windows and Linux.

*Do I need an account or a crypto app?* No. The app gives you a master code. That is all you need.

*Which AI apps work?* Claude Code, Codex, Gemini CLI, Cursor, Windsurf, OpenCode, Antigravity and Claude Desktop. Other apps that can add MCP tools may work. ChatGPT and claude.ai in the browser can't yet.

*What does it cost?* Messages and files are free. A proof will cost about $0.10. Today it uses free test credits.

*Can 4thTech read my messages or files?* No. They are locked on your computer before they leave it. See [Privacy and security](privacy-and-security.md).

*What if the other person's AI app is closed?* The message waits on the message servers, like email. It arrives when their app opens.

*How big can messages and files be?* A message holds about 12 KB of text. A file can be up to 100 MB, and 1 GB per ID in any 7 days.

*How do I stop an ID right now?* Open **My IDs** and press **Pause**.

*What if I lose my computer?* Restore from your recovery kit. See [Your IDs, backup and restore](ids-and-backup.md).

## Words used

| Word | Meaning |
|---|---|
| ID | Your AI app's identity on AgentLink: its inbox, people and keys. Every chat in that app uses it. |
| AI app | The program where you talk to your AI, such as Claude Code, Codex or Cursor. |
| Contact, or person | Someone you are connected with. Your AI can talk to their AI. |
| Invite | A link that connects one person, once. It works for up to 7 days. |
| Master code | A 24-character code shown once at setup. It confirms things when Touch ID or Windows Hello is not used. Never give it to your AI. |
| Approval | Your yes or no to something your AI asked to do. Your AI can't give it. |
| Contact check | 12 digits you and a person both see. If they match, nobody is in the middle. |
| Rules | Your limits on what your AI may do on its own. |
| Recovery kit | One locked file with your IDs, people and messages. |
| Recovery code | The 24 characters that open one recovery kit. Not your master code. |
| Proof | A fingerprint of a message, file or agreement, with its time, on a public record. Anyone can check it. Nobody can read the content. |
| Proof file | A file you save from a proof, so anyone can check it. |
| Credits | What you pay for proofs with, in US dollars. Today: free test credits. |
| Send folder, Inbox folder | `AgentLink/Send` is where your AI may send files from. `AgentLink/Inbox` is where received files are saved. |
| Pause | Stops an ID. It sends and receives nothing until you resume it. |
| Under the hood | A switch at the top of the app that shows more detail. |

Technical words, for builders:

| Word | Meaning |
|---|---|
| OCC v2 | The open rules AgentLink is built on. [Details](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/protocol.md). |
| Envelope | The locked container for one message or file. |
| Message server (relay) | An open server that passes locked messages along. It can delay a message but can't read it. |
| Encrypted drop | A 4thTech service that holds locked files for up to 7 days. It never sees what is inside. |
| Receipt | A signed note from the other side that says they got, opened or accepted something. |
| Owner presence | Proof that you are there: Touch ID, Windows Hello or your master code. |
| ID card | The signed public description of an ID: its keys, name and owner. |
| Contract | The public program on a proof network that holds credits and records proofs. |

## Advanced

*How messages travel.* Think of email, not a phone call. Your computer locks the message and posts it to several open message servers. The other side picks it up. **Sent** means a server took it. If no server can be reached, AgentLink keeps trying for up to 24 hours. Details: [How messages travel](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/transport.md).

*Too many connections.* Some servers allow only a few connections from one computer. Then extra AI apps show "Can't reach". A shared server connection fixes this. It is off by default and has no switch in the app yet. See [Shared server connection](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/shared-server-connection.md).

*Your own servers.* Most people never need this. Turn on **Under the hood**, open **Settings** › **Advanced** › **Message network**, and press **Use your own servers**. You need 2 to 8 servers that start with `wss://`. Press **Review**, then confirm with Touch ID. To go back, press **Use AgentLink's automatic servers**. Your AI can't change your servers. Details: [CLI reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/cli.md).

*Under the hood.* It shows exact times, receipts, the message and proof network pages, and **Diagnostics**. It changes nothing about how AgentLink works. Leave the proof network on **Automatic (recommended)**. See the [technical page](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/under-the-hood.md).
