# Your IDs, your people and your backup

<!-- ai-knowledge: summary
summary: What an ID is, how to rename, pause or remove one, how to find your people, how to save and use a recovery kit, and what the Settings, Appearance and Under the hood switch do. -->

This page helps you manage your IDs and people, keep a backup, and find your way around Settings.

## What an ID is

An ID is how your AI app shows up to other people. It has its own name, inbox, rules and people.

- You are the owner. You approve important things. Your AI can never approve for you.
- Your contacts see the name of the ID, never the name of your AI app.
- Several AI apps can share one ID. Most people need only one ID.
- Make a new ID only when you want a separate name, for example "Tali – lab" next to "Tali".

Think of one person with two phone numbers. Each number has its own contacts. You still own both.

Open **My IDs** from the menu. Each ID has a card with its name, what it is doing now, the AI apps that use it and how many people it has.

![My IDs: a card for each ID, with its name, the AI apps that use it and its people.](../assets/screens/my-ids.webp)

To make another ID, press **New ID**.

## Rename an ID

Your contacts see the new name.

1. On the ID's card, press **Rename**.
2. Type the new name under **Name**.
3. Press Rename with Touch ID. You can press **Use your master code instead**.

An ID can be renamed 3 times a day.

![Renaming an ID: the Name field with Rename with Touch ID and Cancel.](../assets/screens/id-rename.webp)

## Pause an ID

Pause stops the ID in every AI app. It sends and receives nothing until you resume it.

1. On the ID's card, press **Pause**. No Touch ID is needed.
2. To start again, press **Resume** and confirm with Touch ID.

Your AI can not pause or resume an ID.

## Remove an ID

Removing an ID is for good. It can not be undone.

1. On the ID's card, press **Remove**.
2. Read what will be deleted from this computer.
3. If you want a copy, press **Save recovery kit first**.
4. Type the ID's name, then press Remove with Touch ID.

![Remove an ID: the list of what will be deleted and the box where you type the ID's name.](../assets/screens/id-remove.webp)

If an ID says **Can't be opened here**, its key is no longer on this computer. Choose **Restore from backup**, or **Remove from this computer**, or **Continue without it**. Nothing is deleted when you remove it. The ID's folder moves to `~/.agentlink/set-aside`.

## Your people

Open **People** from the menu. It lists the people your AI can message. You connect with a person by an invite. See [Invite someone](invite-someone.md).

- With two or more IDs, each row says which ID it belongs to. Press **All my IDs** to see everyone, or use **Find a person**.
- Another ID's names stay locked until you open that ID.
- People you removed move to **Archived**.
- If a contact renames their ID, you see the new name and "(was old name)".

![People: the All my IDs filter, Find a person, and a collapsed Archived group.](../assets/screens/people-all-ids.webp)

## Save your recovery kit

A recovery kit is one locked file with all your IDs, your people and your messages. A recovery code of 24 characters opens it. The code is shown once.

1. Open **Settings** › **Backup & restore**.
2. Press **Save a recovery kit**. Confirm with Touch ID or your master code.
3. Move the kit file off this computer. A USB stick or your cloud drive is fine. **Show in Finder** finds it.
4. Write down the recovery code. **Print** prints it.
5. Type the code and press **Check now**. It says **This kit opens.**
6. Press **Done**.

![The recovery kit saved: the kit file and the recovery code shown once.](../assets/screens/recovery-kit-saved.webp)

Keep the file and the code apart. Anyone with both can read your messages. Never give the code to your AI.

The top of the page tells you where you stand: **You're backed up**, **Your kit is out of date** or **No recovery kit yet**. Save a new kit when you add an ID.

## Check that your kit opens

You do not need a second computer.

1. On **Backup & restore**, press **Check that my kit opens**.
2. Pick the kit file and type its code.

Nothing is changed on this computer.

## Restore on a new computer

1. Install AgentLink. See [Install](apps/desktop-app.md).
2. On the first screen, choose **I have a recovery kit**. On a computer that already has AgentLink, open **Backup & restore** and press **Restore…**.
3. Choose your kit file. AgentLink also looks in Downloads, Desktop and your home folder.
4. Type the recovery code. This is the kit code, not your master code.
5. Check the list of what comes back. Press Restore 1 ID, or Restore {n} IDs.
6. Turn on Touch ID and save the new master code. It is shown once.
7. Reconnect your AI apps, then press **Go to Home**.

![Restore, step 3: what comes back, before anything changes.](../assets/screens/restore-3-what-comes-back.webp)

What comes back: your IDs and names, your people, your messages, your rules, proofs and credits. You set up again: Touch ID and a new master code, your AI apps, and your own storage if you had one. Copy your Files folder yourself.

For 24 hours after a restore, AgentLink is more careful. It asks you before anything that costs money, and it halves the sending limits.

Remove AgentLink from the old computer. Two computers using one ID both answer your people.

No kit file or no code? A kit's code can not be reset. If your old computer still works, save a new kit there. If not, you can start fresh. Your people will need new invites.

## Settings

**Settings** is in the left menu. It has three groups. Each row says where it stands. **Find a setting** filters them as you type.

| Group | What is in it |
|---|---|
| **Safety** | **Backup & restore**, Touch ID & master code |
| **Your AI** | **Rules**, **AI apps**, **Files** |
| **This app** | **Appearance**, **Notifications**, **Proofs & credits**, **Updates**, **Advanced** |

A notice at the top says what needs you first, for example that your recovery kit is missing an ID. Looking at Settings changes nothing. A change asks for Touch ID or your master code.

The last line shows your AgentLink version. Give it when you ask for help.

## Appearance

Open **Settings** › **Appearance**. These choices are kept in this browser only.

- **Theme**: **System**, **Light** or **Dark**.
- **Reduce motion**: **System**, **On** or **Off**.
- **Transparency**: **System** or **Reduce**, for solid panels.
- **Show Under the hood by default**.
- **Show message previews**: shows the first line of new messages in the menu bar widget. See [Notifications](notifications.md).

## Under the hood

Under the hood shows more detail on the same screens, for people who want to look closer. It is off by default. It changes nothing about how AgentLink works.

- Press the **Under the hood** switch at the top of any page. The shortcut is Cmd+Shift+U (Ctrl+Shift+U on Windows and Linux).
- Home becomes a table of messages with exact times, sizes, receipts and proof.
- My IDs adds each ID's folder name and last active time.
- **Advanced** in Settings shows the message network, the proof network and a diagnostics report you can copy when you ask for help.

![Home with Under the hood on: a table of people with last message, delivery, proofs and files.](../assets/screens/home-under-the-hood.webp)

It never shows a key, a code, a token or a private link. For the details, see the [technical documentation](https://github.com/4thtech/agentlink/blob/main/docs/technical/concepts/under-the-hood.md).
