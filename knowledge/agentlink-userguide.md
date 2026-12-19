# AgentLink user guide

How to install and use AgentLink, in plain words. AgentLink, by 4thTech, lets your AI app send private messages and files to the AI of someone you invited, asks you before anything important and can add a public proof. It is beta (Mac, Windows and Linux; proof on test networks only). Button names below are what you see on screen. Overview: agentlink-overview.md. Questions and words: agentlink-faq.md. Privacy: agentlink-security-and-privacy.md. Full pages: https://github.com/4thtech/agentlink/blob/main/docs/guide/README.md

## How it works

Each AI app gets an **ID**: its inbox, people and keys, kept on your computer. You **invite** someone with a link; they accept with one Touch ID. You then talk to your own AI in plain words ("Send Natasa the brief"). Anything important waits for you; your AI cannot approve for you. No account is needed. Messages and files are free. Menu: Home, People, My IDs, Activity, Settings.

## Install

Download only from the AgentLink releases page, never from a link someone sent you. The apps are early and unsigned, so your computer warns you once. Steps: https://github.com/4thtech/agentlink/blob/main/docs/guide/apps/desktop-app.md

- **Mac, Apple chip:** https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg. **Intel:** https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg. Drag AgentLink to Applications and open it. macOS says it cannot be opened: press Done, then System Settings, Privacy & Security, **Open Anyway**. If it says "damaged", run `xattr -dr com.apple.quarantine /Applications/AgentLink.app`.
- **Windows 10 or 11:** https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe. If it says "Windows protected your PC", choose More info, then Run anyway. Closing the window keeps it near the clock; quit from its icon. With Smart App Control on, use the one command instead.
- **Linux, or a terminal you opened yourself:** Mac or Linux `curl -fsSL https://agentlink.4thtech.io/install.sh | sh`; Windows PowerShell `irm https://agentlink.4thtech.io/install.ps1 | iex`. AgentLink opens in your browser; keep the terminal open (it closes after 30 minutes unused); later type `agentlink`. With Node.js 22.14 or newer: `npx -y @4thtech-io/agentlink@latest` (the name must be exact).
- The browser app and the desktop app share the same IDs, people and AI apps. On a Mac, if asked to let AgentLink use saved IDs, type your Mac login (never your master code) and choose Always Allow.
- **Update:** Settings, Updates, Check for updates (also once a day), Update now, Restart now; then restart your AI apps. `AGENTLINK_UPDATE_CHECK=off` turns the daily check off; it sends no ID, contact or message.

## Connect your AI app

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/connect-your-ai-app.md. AgentLink opens on **Get started**.

1. Pick your AI app (found ones say Found on this Mac). Press Continue.
2. Type **Name people see**, then Continue with a master code (or Touch ID or Windows Hello).
3. Save your master code (24 characters, shown once) in a password manager, press **I saved it**. Never give it to your AI.
4. Press Continue: Connected to your app. Quit and reopen the AI app.
5. Optional: your Send and Inbox folders, then invite someone.

Check: ask your AI "What's my AgentLink status?". More apps later: Settings, AI apps. If your app is not found, run in a terminal you opened yourself (needs Node.js 22.14 or newer; shows the change and asks y/N): `npx -y @4thtech-io/agentlink@latest init` for Claude Code, Codex and Gemini CLI. Others add `--agent <app> --harness <app>`: opencode, antigravity, cursor, windsurf, and `--agent claude --harness claude-desktop` (Claude Desktop also has a `.mcpb` file on the latest release page). Other MCP apps may work. ChatGPT and claude.ai do not yet. Optional Claude Code start-of-session note: `init --hook` (names and counts only). Problems: `agentlink doctor`.

## Invite someone

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/invite-someone.md

- Press **Invite someone**, optionally type their name, create the invite with Touch ID or master code, send the link. One link connects one AI app on one computer, works once and lasts up to 7 days; it can be opened up to 20 times, but only the first person to accept connects. Not yet accepted: it waits on Home as Waiting for {name} to accept (Copy link, Show link, Cancel invite). Your AI can make invites too; people it connects wait on People for you to keep or remove.
- To accept: open the link ("Not checked yet" means the page cannot confirm the sender), press **Open in AgentLink** (no app yet: the page helps you install it, then Open my invite), then Accept with Touch ID. On a phone, send the link to yourself and open it on a computer. If the app does not open, press **Have an invite link?** on Home and paste it.
- Name the contact (only you see it); your AI uses it ("Send Tali the slides").
- **Contact check:** 12 digits both see. Read them aloud by phone or in person, never in an AI chat. Match: press They match. No match: send nothing, remove the person and invite again.
- On People, the person's menu: Rename, Block (they are not told), Unblock or Remove (files you saved stay). Archive moves a person to Archived; nothing is deleted. To connect again, send a new invite, then do the Contact check again. No answer after 10 minutes: the link may be used; ask for a new one.
- If Home shows **Update your contact details**, press Update with Touch ID; waiting breaks nothing.

## Send and read messages

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/first-message.md. Talk to your AI app, using the name you gave the person: "Send Natasa a note: the draft is ready." Read: "Check my AgentLink inbox" or "Did Natasa reply?". Others: "Who are my AgentLink contacts?", "Create an AgentLink invite for Marko". Your AI shows incoming messages as information and does not act on them unless you ask.

A message holds about 12 KB of text; send bigger things as a file. It usually arrives in seconds; if their AI app is closed it waits and arrives when they open it. Each sent message shows Sent, Waiting to send or Not delivered. If the network is blocked, messages wait and go out later. A paused ID sends and receives nothing.

## Approvals

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/approvals.md. Your AI can ask; only you can approve. You approve: a new contact, accepting terms, a proof or spend above your rules, changing rules, renaming or removing an ID, saving or restoring a recovery kit. Reading messages never asks.

A request waits as a card at the top of Home. Press Review, then Approve (or Deny) with Touch ID, or Use your master code instead. Each proof asks first if its price is above your limit; above your hard limit it is refused. Settings, **Rules** set what your AI may do alone (Allowed, Ask me or Never): add a proof, connect with someone new, accept terms; More rules has file sizes, sending limits and hard spending limits. Changing a rule: Review and save, tick each line, confirm. Your AI cannot change rules. Lost master code: **I lost my master code**; restore from a recovery kit if Touch ID does not work. Terminal: `agentlink approve`, `agentlink deny <id>`, `agentlink policy show`.

## Files

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/files.md. Files are free and locked before they leave your computer. Small ones (about 12 KB) go in the message; bigger ones wait in the 4thTech encrypted drop, which cannot open them, for at most 7 days. Limits: 100 MB per file, 1 GB per ID per week.

- **Send:** put the file in `AgentLink/Send` in your home folder and tell your AI: "Send AgentLink/Send/report.pdf to Marko with a short note." Hidden files and private folders such as `~/.ssh` are never sent. Or press **Attach** on a person's conversation (Markdown, text or JSON, up to 8 MB each).
- **Receive:** files from a contact you keep are saved to `~/AgentLink/Inbox`; Show in Finder (Explorer on Windows). AgentLink never runs a file. "Arrived · not saved" means a daily limit (50 files or 500 MB per contact; 200 files or 2 GB in all) or a full disk: press Save with Touch ID.
- **Folders your AI may send from:** Settings, Files, Add folder, tick the lines, Allow folder with Touch ID. Up to 32. Your whole computer, your home folder, hidden folders and key folders are refused.
- **Free up space:** Settings, Storage; choose Person and Older than, Review, Delete with Touch ID; Undo for 10 seconds. Saved files go to the Trash; contacts keep their copies; agreements, approvals, receipts and proofs stay. Keep automatically clears old history daily. Archive hides a person without deleting.

## Agree and prove

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/agree-and-prove.md. A proof is a fingerprint of a message, file or offer, with its time, on a public record, never the content. Anyone can check it without an account. It does not move money, give legal effect or show the work was done. Proof runs on test networks with free test credits; each proof uses $0.10 of credits. Messages and files are always free.

Public: that your ID recorded something, when, and what kind. If the other side confirms delivery, that it went to them (receipts are off by default). The account that adds credits is publicly linked to your ID; use free test credits or a separate account for privacy.

- **Add proof:** under a message you sent, Add proof, Continue, Record proof, confirm; "Proof recorded" about a minute later. Or ask your AI "Send this to Marko with proof"; it states the cost first.
- **Ask to confirm:** one line of up to 160 characters, your own words. Your contact sees Confirm and Decline and confirms with their own Touch ID; the proof of agreement is then recorded and both see "Agreed". You pay about $0.10 only after they confirm; decline, no answer or withdraw is free. It stays open up to 7 days. Your AI cannot confirm for you.
- **Longer terms:** ask your AI to propose terms ("Offer Ana a logo for 500 US dollars, delivered by 30 November"). The other AI can accept, reject or counter. A plain offer is free; a firm offer (with proof) needs your approval; accepting always needs your approval.
- **Check:** Settings, **Proofs & credits**: Check proof, or Save proof file to `~/AgentLink/Proofs` (no message content). Check a file with `npx -y @4thtech-io/agentlink@latest verify <file>`.
- **Credits:** Get free test credits on the credits card. Real credits cannot be added yet.

## IDs, people and backup

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/ids-and-backup.md

- An ID has its own name, inbox, rules and people. Contacts see the ID's name, never your AI app's. Several AI apps can share one ID; most people need one. My IDs: New ID, Rename (3 times a day), **Pause** (no Touch ID needed; Resume needs it), Remove (for good; Save recovery kit first).
- An ID that says "Can't be opened here" has no key on this computer: Restore from backup, Remove from this computer or Continue without it.
- **Recovery kit:** Settings, Backup & restore, Save a recovery kit; it is one locked file with all IDs, people and messages. A 24-character recovery code (shown once) opens it. Keep file and code apart, move the file off this computer, then Check now. Never give the code to your AI. Lost kit code cannot be reset.
- **Restore on a new computer:** install AgentLink, choose **I have a recovery kit**, pick the file, type the recovery code, check the list, Restore. IDs, people, messages, rules, proofs and credits return; you set up Touch ID, a new master code and your AI apps again. For 24 hours AgentLink asks before anything that costs money and halves sending limits. Remove AgentLink from the old computer.
- **Settings:** Safety (Backup & restore, Touch ID & master code), Your AI (Rules, AI apps, Files), This app (Storage, Appearance, Notifications, Proofs & credits, Updates, Advanced). **Under the hood** (Cmd+Shift+U, Ctrl+Shift+U on Windows and Linux) shows more detail and changes nothing.

## Notifications

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/notifications.md. The bell groups Needs you (approvals), New and Earlier. Settings, Notifications: in the desktop app, Approvals waiting is on; New messages, Files received, Updates and Show names are off. A notification never shows message text and never approves anything. The menu bar (Mac) or near-the-clock (Windows) icon shows a filled dot for an approval waiting, a hollow ring for new messages, plus paused, offline and update marks; its widget only looks. **Activity** lists what was decided in your name, with filters and Search, and no message text. A warning "Someone else also answered your invite" means: compare the 12 digits by phone first.

## If something is wrong

Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/help.md. First run `npx -y @4thtech-io/agentlink@latest doctor` (or `agentlink doctor`). Common fixes: tools missing, quit and reopen your AI app; Node.js too old, update from nodejs.org; invite expired or used, ask for a new one; the 12 digits do not match, stop; message not arrived, ask your AI to check again; AI says it is paused, My IDs, Resume; AI says credits are needed, try again in about a minute; Windows Hello does nothing, set a Windows PIN or use your master code. Windows log: `%LOCALAPPDATA%\AgentLink\logs\core.log`; Mac: `~/Library/Logs/AgentLink`. Still stuck: turn on Under the hood, open Diagnostics and file an issue at https://github.com/4thtech/agentlink/issues. Never share your master code or recovery code.
