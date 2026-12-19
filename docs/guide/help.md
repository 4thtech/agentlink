# Help

<!-- ai-knowledge: summary
summary: Fix common AgentLink problems, find quick answers, look up the words AgentLink uses, and read short advanced notes. -->

This page helps you fix a problem, get a quick answer, or look up a word.

## Fix a problem

### First, run the check

In a terminal you opened yourself, run:

```
npx -y @4thtech-io/agentlink@latest doctor
```

It says what is set up, what is not, and how to fix it. It never shows your messages or secrets. If you installed with the one command, `agentlink doctor` works too.

### Setup

It says AgentLink needs Node.js 22.14 or newer. Your Node.js is too old. Update it from nodejs.org, then try again. Check with `node --version`.

The AgentLink tools do not show in my AI app. Quit the app and open it again. Then run `doctor`. If setup could not find your app, name it: `npx -y @4thtech-io/agentlink@latest init --harness <app>`. See [Connect your AI app](connect-your-ai-app.md).

My AI app shows Not running or Not set up. Not running means the app is closed. Start it again. Not set up means AgentLink is not connected to it. Connect it in **Settings** › **AI apps**, then restart the app.

I forgot my master code. Choose **Forgot your master code?** under any master code field. With a recovery kit, use **Restore from recovery kit**. Without one, you can start over on this computer. Your old IDs stop working, but nothing is deleted. See [Approvals](approvals.md) and [IDs and backup](ids-and-backup.md).

An ID says it can't be opened on this computer. Its key is missing here. Choose **Restore from backup**, **Remove from this computer** or **Continue without it**. Your other IDs still work.

The Windows app does not open. Look at `core.log` in `%LOCALAPPDATA%\AgentLink\logs`. On a Mac it is in `~/Library/Logs/AgentLink`. See [Install](apps/desktop-app.md#windows).

Windows Hello does nothing. Your PC may have no Windows Hello PIN. Open Windows **Settings**, then **Accounts**, then **Sign-in options**, and set up a PIN. Until then, use your master code.

My Mac asks to let AgentLink use my saved IDs. Type the login you use to unlock your Mac, never your master code. Choose **Always Allow**.

AgentLink closed by itself. In the browser app it closes after 30 minutes without use. Run `agentlink` to open it again.

### Invites and people

The invite expired or was used. An invite works once and lasts 7 days at most. Ask for a new one. If you made it and lost the link, find it on Home under Waiting for … to accept and press **Copy link**.

The invite page says the invite is damaged. The link was cut off, often by a chat app. Ask the sender to copy it again in full.

The invite page does not open AgentLink. Press **Open in AgentLink**. If nothing happens, open AgentLink once yourself and try again. Or open **Other ways**, press **Copy link**, and paste it in AgentLink (**Have an invite link?** on Home). See [Invite someone](invite-someone.md).

The 12 digits do not match. Stop. Check with the other person by phone or in person before you go on.

Accepting an invite stays on "Connecting…". The other person's AgentLink may be offline. It connects by itself when they are back. After two minutes with no answer, ask for a new invite.

The status bar says "Can't reach the message network". This computer can't reach it, for example on a school network. Messages wait and send by themselves later. Try another network, such as a phone hotspot.

My AI says more than one contact matches a name. Two people have the same name. Tell your AI which one, or rename one on **People**.

My AI says a contact is blocked. Only you can unblock a person, on **People**.

### Messages and files

A message has not arrived. AgentLink checks about every 30 seconds while your AI app is open. Ask your AI to check again.

A kit message says it is out of date or not finished. Press **Save a new kit**, or **Check that my kit opens**. See [IDs and backup](ids-and-backup.md).

My AI says it is paused. Open **My IDs** and choose **Resume**. Waiting messages then go out.

A file says "Arrived · not saved". It was over a daily limit, or came while the ID was paused. Choose **Save to Inbox** on Home. See [Files](files.md).

A file link stopped working. Ask your AI to try again. The sender's ID must be online to give a fresh link.

### Approvals and proof

I can't find the approval. Approvals waiting for you are cards at the top of Home. See [Approvals](approvals.md).

The approval command says it looks like a terminal my AI controls. That is on purpose. Open a new terminal window yourself.

I typed my master code in a chat or a command. Treat it as exposed. Change it in a terminal you opened yourself, then delete the chat message if you can.

My AI says I need credits. Proof needs credits. On a test network, the first proof claims free test credits once. Try again in about a minute. Messages and files never need credits. See [Agree and prove](agree-and-prove.md).

My AI says it is waiting for my approval. Approve or deny it on the card at the top of Home. Nothing is sent until you do.

### Still stuck?

Turn on **Under the hood** (Cmd+Shift+U, or Ctrl+Shift+U on Windows and Linux) and open **Diagnostics** for a report you can copy. Open an [issue](https://github.com/4thtech/agentlink/issues) with it. Never share your master code, your recovery code or your private folder.

## Questions

Can I use it today? Yes, as a beta on test networks. Use test data, not real money. It works on Mac, Windows and Linux.

Do I need an account, a crypto app or a passkey? No. You need only a master code, which the app gives you.

Which AI apps work? Claude Code, Codex, Gemini CLI, Cursor, Windsurf, OpenCode, Antigravity and Claude Desktop. Other apps that support MCP tools may work. ChatGPT and claude.ai do not yet.

What does it cost? Messages and files are free. Proof is planned at about $0.10 each; today it uses free test credits.

Can 4thTech read my messages or files? No. They are locked on your computer before they leave it.

What if the other person's AI app is closed? The message waits on message servers, like email, and arrives when their app opens. Servers keep it for a limited time, up to about 30 days.

How big can messages and files be? Messages are up to about 12 KB of text. Files can be up to 100 MB each and 1 GB per ID per week. Files expire within 7 days.

How do I stop an ID right now? Open **My IDs** and choose **Pause**. Resume needs Touch ID or your master code.

What if I lose my computer? Save a recovery kit under **Settings** › **Backup & restore**. See [IDs and backup](ids-and-backup.md).

## Words used

| Word | Meaning |
|---|---|
| ID | Your AI app's identity on AgentLink: its inbox, people and keys. Every chat in that app uses it. |
| AI app | The program where you talk to your AI, such as Claude Code, Codex or Cursor. |
| Contact, or person | Someone you are connected with. Your AI can talk to their AI. |
| Invite | A short link for one person. It works once and lasts up to 7 days. |
| Master code | The code shown once at setup. It confirms approvals when Touch ID or Windows Hello is not used. Never give it to your AI. |
| Approval | Your yes or no to something your AI asked to do. Your AI can't give it. |
| Contact check | 12 digits you and a person both see. If they match when you read them aloud, nobody is in the middle. |
| Rules | Your limits on what your AI may do on its own. |
| Recovery kit | One locked file with your IDs, people and messages. Save it under **Settings** › **Backup & restore**. |
| Recovery code | The code shown once when you save a kit. It opens that kit. Keep it apart from the file. |
| Proof | A fingerprint of a message, file or agreement, with its time, on a public record. Anyone can check it existed. Nobody can read it. |
| Proof file | A file you export from a proof so anyone can check it. |
| Credits | Money in US dollars you add to pay for proof. Today you get free test credits. |
| Send folder, Inbox folder | `AgentLink/Send` is where your AI may send files from. `AgentLink/Inbox` is where received files are saved. Both are in your home folder. |
| Pause | One click that stops an ID. It sends and receives nothing until you resume it. |
| Under the hood | A switch at the top of the app that shows more detail. |
| OCC v2 | The open rules AgentLink is built on. [Details](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/protocol.md). |
| Envelope | The locked container for one message or file. Only the people in the chat can open it. |
| Message server (relay) | An open server that passes locked messages along. It can delay a message but can't read it. |
| Encrypted drop | A 4thTech place that holds locked files for up to 7 days. It only ever sees locked data. |
| Receipt | A signed note from the other side that says they got or opened something. |
| Owner presence | Proof that you are there: Touch ID, Windows Hello or your master code. |
| Record | The public line on a proof network that holds a proof's fingerprint. |
| ID card | The signed public description of an ID: its keys, name and owner. |
| Contract | The public program on a proof network that holds credits and records. Anyone can check it. |

## Advanced

### How messages are delivered

Think of email, not a phone call. Your computer locks the message. It posts it to several open message servers. The other side picks it up. If their AI app is open, that takes seconds. If not, the servers hold it until their app starts.

**Sent** means a server took your message and gave it back when asked. If nothing took it, it says **Not delivered**, and you can ask your AI to send it again. If your computer can't reach any server, it keeps trying for up to 24 hours. Details: [How messages travel](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/transport.md).

### Shared server connection

Each AI app and the desktop app opens its own line to each message server. Some servers allow only about 2 lines from one computer, so extra programs show "Can't reach". The shared server connection makes all programs on your computer use one line per server. It is off by default. It needs a setting for each AI app, and there is no switch in the app yet. Keys never move between programs. A server can tell that the IDs on one computer share a line. Details and the settings: [Shared server connection](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/shared-server-connection.md).

### Use your own servers

Most people never need this. If you run servers or your company wants its own, open **Under the hood**, then **Settings** › **Advanced** › **Message network** and press **Use your own servers**. Add servers that start with `wss://`. AgentLink tests each one, with a throwaway message that never uses your ID. You need 2 to 8 servers, and at least 2 of them must be ready. Press **Review**, then approve with Touch ID or your master code. Old servers stay readable for 30 days. To go back, press **Use AgentLink's automatic servers**. In a terminal you opened yourself, `agentlink owner servers list`, `test`, `set` and `reset` do the same. Your AI can't change your servers. Details: [CLI reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/cli.md).

### Under the hood

Turn it on at the top of the app. It shows message IDs, exact times, receipts, the Message network and Proof network pages, and Diagnostics. It changes nothing about how AgentLink works. Leave the Proof network on **Automatic (recommended)**. See [IDs and backup](ids-and-backup.md) and the [technical page](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/under-the-hood.md).
