# Notifications

<!-- ai-knowledge: summary
summary: The notification bell, desktop notifications and Settings > Notifications: what counts as new and how to choose what you hear about. -->

*The bell and Settings › Notifications are new in 0.5.4. In 0.5.5 a click opens the right place, other IDs are covered and notifications stay quiet while the window is in front.*

## The bell

The **bell** is in the top bar, left of **Go to**. Its number is how many things are new for the ID you have open; above nine it shows **9+**. The same number is in front of the browser tab's title, for example *(3) Home · AgentLink*, and the tab's icon shows a small dot while an approval waits for you.

Open the bell to see a short list in three groups:

| Group | What is in it |
|---|---|
| **Needs you** | Approvals waiting for you. They stay here, and in the number, until you approve or deny them. |
| **New** | New messages and files, one line per person ("3 new messages from **Ana**"), a new version of AgentLink, the message network when it has been unreachable for 10 minutes, and a notice when the same ID is in use on another computer. |
| **Earlier** | What you have already seen. |

- Click a line to go to it (Home for approvals and people, Settings › Updates, or the network page under Advanced). It is then marked as read.
- **Mark all read** clears the dots. Approvals still count until you decide them.
- The gear opens **Settings › Notifications**; **Open Activity** shows the full history.
- With the keyboard: Tab to the bell, Enter to open, the arrow keys to move, Escape to close.
- On a phone the list opens across the screen.

The list never holds what a message says, a file's name or a link. A person is named only by a name **you** gave them on People; someone who only has the name they chose for themselves, or anyone else, is "a contact". The list stays on this computer, in the ID's own folder, and keeps the last 30 days (at most 200 lines).

## When the same ID is on another computer

*New in 0.5.13.* If an ID you have open is also in use on another computer, the bell says This ID is also in use on another computer, "Spending limits apply per computer for now" and Last seen with the date. Spending limits count per computer until AgentLink supports one ID on several computers. `agentlink doctor` warns about the same thing. AgentLink notices it from messages sent from that ID, and sends nothing extra to find out. A computer that only receives is not seen. If the other computer is not seen for 7 days, the notice stays until AgentLink can tell that this computer is the one in use. Since 0.5.14 this notice always stays in the bell, even when 200 or more newer items have come in. The notice goes away once AgentLink can tell the other computer stopped using the ID, so remove AgentLink from a computer you no longer use.

## Notifications from the desktop app

When you use the AgentLink desktop app, it shows real notifications from AgentLink (its own name and icon). Each one says only one of these things:

| Notification | When | A click opens |
|---|---|---|
| **Approval waiting** | Your AI asks for an approval | That approval |
| **New message** | A contact sends you a message | That conversation |
| **File received** | A contact sends you a file | That conversation |
| **Update ready** | A new version of AgentLink has finished downloading and is ready to install (also once at launch, if one is already waiting) | Settings › Updates |
| **Ask to confirm** | A contact asks you to confirm something (0.5.21) | That conversation, at the ask |
| **Agreed** | A contact confirmed your ask and the proof is recorded | That conversation, at the ask |
| **Ask declined** | A contact declined your ask | That conversation, at the ask |
| **Ask withdrawn** | A contact withdrew an ask they sent you | That conversation, at the ask |

- A notification never shows what a message says, a file's name or a link, and it never approves, accepts or replies. To decide, open AgentLink.
- It says "From a contact" unless you turn on **Show names in notifications**. Then it uses the name **you** gave the contact on People. A name someone chose for themselves is never shown.
- Since 0.5.5 a click opens that approval or that conversation, not just Home. The click carries only an opaque local reference that AgentLink checks again before it opens anything; no message text or name is in it.
- A file and the message that comes with it raise one notification, not two.
- Notifications also cover your **other IDs**, not only the one you have open, under the same **New messages** and **Files received** switches. With **Show names in notifications** on, such a notification names the ID and a contact name you gave, never message text.
- While the AgentLink window is in front and focused, no notification pops up: you are already looking at it. The bell and the badge still update, and notifications return as soon as you switch away.
- You get at most one of each kind every 30 seconds. If more arrive in between, the next one counts them ("3 new messages from your contacts").
- On a Mac, the number on the AgentLink icon in the Dock is how many approvals are waiting.
- On a Mac, the first notification may ask whether AgentLink may show notifications. If you said no, turn them on in System Settings › Notifications › AgentLink.
- While the desktop app runs, AgentLink shows no other alert for approvals of the ID you have open, so you never get two.

## Asks to confirm

*New in 0.5.21.* When a contact uses [Ask to confirm](agreements.md), the bell (and the desktop app) says "{name} asks you to confirm", "{name} confirmed · Proof recorded", "{name} declined" or "{name} withdrew their ask", with "Open the conversation". It names only the contact (the name you gave them, else "A contact"), never the words. Several asks from one person within 10 minutes become one line: "{name} asks you to confirm {n} things". A click opens the conversation at the ask; nothing is confirmed from a notification. These follow the **Approvals waiting** switch.

## Settings › Notifications

The switches you see depend on where you use AgentLink. Your choices are kept for this copy of AgentLink, for every ID.

**In the desktop app:**

| Switch | Starts |
|---|---|
| **Approvals waiting** | on |
| **New messages** | off |
| **Files received** | off |
| **Updates** | off |
| **Show names in notifications** | off |

**In a browser:** one switch, **Approvals waiting**, which starts **on**. When your AI asks for an approval and AgentLink cannot open it in your browser, a short alert on this computer says one is waiting. The alert names no one and never approves anything. Turn the switch off and AgentLink shows no such alert; the bell and Home still show the approval.

The bell in the app always lists what is new, whatever you choose here. Nothing on this page changes what your AI may do.

Back to [The local app](README.md).
