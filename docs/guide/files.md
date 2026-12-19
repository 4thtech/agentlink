# Files

<!-- ai-knowledge: full
summary: Send files from your Send folder or with Attach, find received files in your Inbox, choose which folders your AI may send from, and free up space. -->

This page helps you send and receive files, and keep your disk tidy. Files are free. They are locked (encrypted) on your computer before they leave it.

## How files travel

- A small file (up to about 12 KB) goes inside the message.
- A bigger file waits, locked, in the 4thTech encrypted drop. The drop cannot open it.
- A file in the drop expires after at most 7 days. Whoever saved it keeps it.
- The limit is 100 MB per file, and 1 GB per ID in any 7 days.

## Send a file

AgentLink makes a **Send** folder for you: `AgentLink/Send` in your home folder. Your AI may send files from it.

1. Put the file in that folder.
2. Tell your AI: "Send AgentLink/Send/report.pdf to Marko with a short note."

Hidden files (like `.env`) and private folders (like `~/.ssh`) are never sent.

## Send a text file yourself

1. On **Home**, open the person.
2. Press **Attach** and pick a file, or drag it onto the conversation. Markdown, text and JSON files work, up to 8 MB each.
3. Press **Send**.

Home shows Allow Send folder? Press it first. For other kinds of file, ask your AI.

## Receive a file

When a contact sends a file, AgentLink saves it for you in `AgentLink/Inbox`. The conversation says where. Press **Show in Finder** (**Show in Explorer** on Windows) to open the folder.

A saved text file also has **Open**. It shows inside the app, and **Copy all** copies the text. AgentLink never runs a file, and never opens links or images in it.

![A saved Markdown file open in the reader, with Copy all.](../assets/screens/conversation-file-reader.webp)

## Choose which folders your AI may send from

Your AI can send only from folders you allow. This keeps it from sharing things you did not mean to share.

1. Open **Settings** › **Files**.
2. Press **Add folder…** and pick the folder. In a browser, paste its full path.
3. Tick each line that says what your AI may then do.
4. Press **Allow folder** and confirm with Touch ID or your master code.

To stop, press **Remove** next to the folder, then **Stop sending**.

AgentLink refuses your whole computer, your whole home folder, hidden folders and folders that hold keys. You can allow up to 32 folders. Your AI cannot change this list.

## Free up space

Open **Settings** › **Storage**. It shows how much room each ID and each person takes.

1. Under **Free up space**, choose a **Person** and **Older than**. Turn on **Files only** to keep the messages.
2. Press **Review**. It shows what would go. Nothing is removed yet.
3. Press Delete with Touch ID.
4. Changed your mind? Press **Undo** within 10 seconds.

Saved files go to the Trash. Your contacts keep their copies. Agreements, approvals and receipts stay, and proofs stay valid.

![Storage: Free up space, Keep automatically, and the size of each person's history.](../assets/screens/storage.webp)

**Keep automatically** clears old history once a day. Choose how long to **Keep messages** and **Keep saved files**.

You can also ask your AI to "free up some space". It only suggests a cleanup and gives you a link. You do the delete.

## If something goes wrong

- *Your AI says the folder is not allowed.* Allow it as above.
- *A file says "Arrived · not saved".* A daily limit was reached (50 files or 500 MB from one person, 200 files or 2 GB in all), or the disk is nearly full. Press **Save to Inbox**, then confirm with Touch ID.
- *A file says "Expired. It can no longer be fetched."* Ask the sender to send it again.
- *"That file is over 8 MB."* Ask your AI to send it instead.

More fixes: [Help](help.md).

Next: [Agree and prove](agree-and-prove.md).
