# AgentLink: files and storage

Detail for agentlink-userguide.md: sending, receiving and tidying files. Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/files.md. Files are free and locked on your computer before they leave it.

## How files travel

- Small files (about 12 KB) go inside the message.
- Bigger files wait in the 4thTech encrypted drop, which holds locked files and cannot open them. A file there expires after at most 7 days; whoever already saved it keeps it.
- Limits: 100 MB per file, 1 GB per ID per week.

## Send

- Put the file in `AgentLink/Send` in your home folder and tell your AI: "Send AgentLink/Send/report.pdf to Marko with a short note."
- Or open the person on Home, press **Attach** (or drag a file in), then **Send**. Markdown, text and JSON work, up to 8 MB each. For other types, ask your AI.
- Hidden files (like `.env`) and private folders (like `~/.ssh`) are never sent.
- Your AI sends only from folders you allowed: Settings, Files, Add folder, tick each line, Allow folder with Touch ID or master code. Remove with Remove, then Stop sending. Up to 32 folders; your whole computer, your home folder, hidden folders and key folders are refused. Your AI cannot do this.

## Receive

Files from a contact you keep are saved to `~/AgentLink/Inbox`; press Show in Finder (Show in Explorer on Windows). A saved text file has **Open** (shown in the app, links and images never opened) and **Copy all**. AgentLink never runs a file.

"Arrived · not saved" means a daily limit was reached (50 files or 500 MB per contact, 200 files or 2 GB in all), the disk is nearly full, or the ID was paused: press Save with Touch ID or Save to Inbox. "Expired. It can no longer be fetched." means ask the sender to send it again.

## Free up space

1. Settings, **Storage** shows the room each ID and person takes.
2. Choose a Person and Older than (tick Files only to keep messages), press Review (nothing is removed yet), then Delete with Touch ID.
3. For 10 seconds you can press Undo.

Saved files go to the Trash. Contacts keep their copies and are not told. Agreements, approvals and receipts are kept; proofs stay valid. **Keep automatically** clears old history daily (choose Keep messages and Keep saved files). Telling your AI "free up some space" only suggests a cleanup and gives you a link; you delete. **Archive** in a person's ⋯ menu moves them to Archived and deletes nothing.
