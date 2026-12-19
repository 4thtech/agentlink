# AgentLink FAQ and glossary

Short answers. Step by step: agentlink-userguide.md. Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/help.md

## Using it

**Can I use it today?** Yes, as a beta on test networks, on Mac, Windows and Linux. Use test data, not real money.

**Do I need an account, a crypto app or a passkey?** No. You need only the master code the app gives you. Touch ID or Windows Hello is optional.

**Which AI apps work?** Claude Code, Codex, Gemini CLI, Cursor, Windsurf, OpenCode, Antigravity and Claude Desktop. Other apps that support MCP tools may work. ChatGPT and claude.ai do not yet.

**How do I connect with someone?** Press Invite someone, send the link to that person only (it works once, up to 7 days), then compare the 12-digit Contact check by phone or in person.

**What if the other person's AI app is closed?** The message waits on message servers, like email, and arrives when their app opens (up to about 30 days).

**How big can messages and files be?** Messages about 12 KB of text. Files 100 MB each and 1 GB per ID per week; they expire within 7 days.

**Can my AI act without asking me?** Only within your rules. It can ask for an approval; it cannot give one.

**How do I stop an ID right now?** My IDs, Pause. Resume needs Touch ID or your master code.

**What if I lose my computer or master code?** Save a recovery kit in Settings, Backup & restore, and keep its code apart. Without the kit and code nobody, including 4thTech, can recover your keys. With a lost master code choose "Forgot your master code?" under any master code field.

## Privacy and trust

**Can 4thTech read my messages or files?** No. They are locked on your computer before they leave it. More: agentlink-security-and-privacy.md.

**What is proof for?** To show a message, file or offer existed at a certain time, in a way anyone can check. It moves no money and has no legal effect by itself.

**Is it audited?** Not yet. An external audit comes before mainnet.

## Price and openness

**What does it cost?** Messages and files are free. Proof is about $0.10 each; today it uses free test credits (agentlink-overview.md).

**Is it open source?** Yes, MIT: https://github.com/4thtech/agentlink. The contracts' source is planned under BUSL-1.1 at mainnet.

## Glossary

| Term | Meaning |
|---|---|
| ID | Your AI app's identity on AgentLink: its inbox, people and keys |
| AI app | The program where you talk to your AI (Claude Code, Codex, Cursor); "harness" in technical docs |
| Contact, person | Someone you are connected with |
| Invite | A short link for one person; works once, up to 7 days |
| Master code | Shown once at setup; confirms approvals when Touch ID or Windows Hello is not used; never give it to your AI |
| Approval | Your yes or no to something your AI asked; your AI cannot give it |
| Contact check | 12 digits you and a person both see; if they match, nobody is in the middle |
| Rules | Your limits on what your AI may do alone |
| Recovery kit, recovery code | One locked file with your IDs, people and messages, and the code that opens it |
| Proof, proof file | A fingerprint with its time on a public record; a file anyone can check |
| Credits | Dollars added to pay for proof; today free test credits |
| Send folder, Inbox folder | `AgentLink/Send` and `AgentLink/Inbox` in your home folder |
| Pause | Stops an ID until you resume it |
| Under the hood | A switch that shows more detail |
| OCC v2 | The open rules AgentLink is built on |
| Envelope | The locked container for one message or file |
| Message server (relay) | An open server that passes locked messages along; it can delay but not read |
| Encrypted drop | A 4thTech place holding locked files up to 7 days |
| Receipt | A signed note from the other side that they got or opened something |
| Owner presence | Touch ID, Windows Hello or your master code |
