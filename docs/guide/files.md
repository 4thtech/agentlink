# Files

<!-- ai-knowledge: full
summary: Send files from your Send folder or with Attach, find received files in your Inbox, choose which folders your AI may send from, and free up space. -->

This page helps you send and receive files, and keep your disk tidy. Files are free and locked before they leave your computer.

## How files travel

- Small files (about 12 KB) go inside the message.
- Bigger files wait in the 4thTech encrypted drop. It can store locked files but cannot open them.
- A file in the drop expires after at most 7 days. Whoever already saved it keeps it.
- The limit is 100 MB per file and 1 GB per ID each week.

## Send a file

AgentLink makes a folder for you: `AgentLink/Send`, in your home folder.

1. Put the file in that folder.
2. Tell your AI: "Send AgentLink/Send/report.pdf to Marko with a short note."

Hidden files (like `.env`) and private folders (like `~/.ssh`) are never sent.

## Send a text file yourself

1. Open the person on **Home**.
2. Press **Attach** and pick a file. Or drag it onto the conversation. Markdown, text and JSON work, up to 8 MB each.
3. Press × on a file to take it out.
4. Press **Send**.

If the app shows Allow Send folder, press it first. For other file types, ask your AI.

## Receive a file

When a contact you keep sends a file, AgentLink saves it for you. You do not need to ask. Home says "Saved to ~/AgentLink/Inbox". Press **Show in Finder** to open it. On Windows it says **Show in Explorer**.

A saved text file has **Open**. It shows inside the app. **Copy all** copies the text. Links and images in it are never opened. AgentLink never runs a file.

![A saved Markdown file open in the reader, with headings, a list, a table, a code block and Copy all.](../assets/screens/conversation-file-reader.webp)

A file may show "Arrived · not saved". This happens when a daily limit is reached (50 files or 500 MB per contact, 200 files or 2 GB in all) or the disk is nearly full. Press Save with Touch ID to save it.

## Choose which folders your AI may send from

Your AI can send only from folders you allowed. This keeps it from sharing things you did not mean to.

1. Open **Settings** › **Files**.
2. Press **Add folder…**.
3. Pick the folder and press **Choose**. In a browser, paste the full path instead.
4. Tick each line that says what your AI may then do.
5. Press **Allow folder** and confirm with Touch ID or your master code.

To stop, press **Remove** next to a folder, then **Stop sending**.

AgentLink refuses your whole computer, your whole home folder, hidden folders and folders that hold keys. You can allow up to 32 folders. Your AI cannot do any of this for you.

## Free up space

Open **Settings** › **Storage**. It shows how much room each ID and each person takes.

1. Under **Free up space**, choose a **Person** and **Older than**. Tick **Files only** to keep the messages.
2. Press **Review**. It says what would go. Nothing is removed yet.
3. Press Delete with Touch ID.
4. For 10 seconds you can press **Undo**.

Saved files go to the Trash. Your contacts keep their copies and are not told. Agreements, approvals and receipts are kept, and proofs stay valid.

![Storage page with Free up space and Keep automatically, and sizes for each person.](../assets/screens/storage.webp)

**Keep automatically** clears old history once a day. Choose how long to **Keep messages** and **Keep saved files**.

You can also tell your AI "free up some space". It only suggests a cleanup and gives you a link. You delete.

In a person's ⋯ menu, **Archive** moves them to the **Archived** group. Nothing is deleted.

## If it does not work

- Your AI says the folder is not allowed: add it as above.
- A file shows "Expired. It can no longer be fetched.": ask the sender to send it again.
- More help: [Help](help.md).
