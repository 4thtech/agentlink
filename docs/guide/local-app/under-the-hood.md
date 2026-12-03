# Under the hood

<!-- ai-knowledge: summary
summary: The Under the hood switch (off by default) that shows more detail on the same screens, such as message IDs, exact times, receipts and extra pages, for people who want to look closer. -->

*In 0.5.17 a new server replaces offchain.pub as an automatic server (offchain.pub is an old, read-only server until 2 Mar 2027); the "Can't reach" it used to show for offchain.pub came from its limit on connections from one computer. The live Message network view is new in 0.5.14; its compact list and "Use your own servers" are new in 0.5.15; in 0.5.16 contact server labels match the count ("old, read only", "not shared"), your own servers come first in the diagram and the legend fits on one line. More facts on My IDs, People, Activity and Backup & restore are new in 0.5.0; the app's own facts in the status strip are new in 0.5.1.*

Under the hood is a switch at the top of every page (Cmd+Shift+U, Ctrl+Shift+U on Windows and Linux). It is off by default. When it is on, the same screens show more detail, for people who want to look closer. It changes nothing about how AgentLink works, and the app remembers your choice for every window, also after you restart it.

## What changes

<figure><img src="../../assets/screens/home-under-the-hood.webp" alt="Home with Under the hood on: a status line for Claude Code and AgentLink, and a table of people with handled by, last message, delivery, proofs and files."><figcaption><p>Home with Under the hood on.</p></figcaption></figure>

<figure><img src="../../assets/screens/my-ids-under-the-hood.webp" alt="My IDs with Under the hood on: a table of IDs with their folders, AI apps and status."><figcaption><p>My IDs with Under the hood on.</p></figcaption></figure>

- **Home** becomes a table of messages with search and an ID filter. Each message shows its message ID, exact time, size, the ID it went through, receipt and proof. A message you sent also shows Message network: accepted by 3, available from 2 (since 0.5.13): how many message-network servers took it and how many handed it back when asked. It shows counts only, never which servers. Several free requests can be approved together; anything that costs money or commits you is still approved one at a time.
- **My IDs** becomes a table you can search, filter by status or AI app and sort by activity, with a bulk **Remove**, and shows each ID's folder name. Each ID has its own page with its AI apps, people, rules and recent activity.
- **People** shows a person's facts inside the opened panel; **AI apps** shows each app's id and settings file; **Backup & restore** names the kit format. Paths show your home folder as ~.
- **A status strip** shows the app's own facts: the version, the data folder (your home folder as ~, never the full path), how long the app has been running and the port it uses. The strip wraps onto a second line when it is long, instead of scrolling sideways (since 0.5.12). How many message servers are connected and the last sync show once the app can read them; until then they stay hidden.
- A live status line appears, and an **Advanced** group appears in Settings.
- **Invite someone** shows the long link and a QR code.

## Extra pages

- **Live activity stream.** What is happening now, as it happens.
- **Message network** (in Settings › Advanced; a live view since 0.5.14). How your messages travel, picked automatically. A diagram shows three columns: you, the message servers, and your contacts (on a phone-sized window it folds into a list). Since 0.5.15, the diagram shows at most 5 servers and 5 contacts, then "+N more servers" or "+N more contacts". Below it, each server is one line (health dot, host, state, time) that opens on tap to its role (**Sends and receives**, **Automatic**, or an old server that is read only), speed, what happened in the last 24 hours (accepted, failed, received, with a small 24-hour bar), how many contacts use it too and when it last worked. A slow or unreachable server is always on top; **Show all** and **Show fewer servers** open and fold the rest, and old servers are folded into "Old servers (N) · read only until a date". The state says **Can't reach** when a server doesn't answer, which can also mean it limits connections per computer; the banner says only what AgentLink has checked, and a small **Automatic** label marks servers AgentLink picked. "Reaches N contacts" says how many of your contacts share a server with you, and **Show contacts' servers** lists theirs. The footer card there is where you can [use your own servers](use-your-own-servers.md). The status strip links here. AgentLink checks the servers from this computer while the page is open; the page shows counts and server names only, never a message. A line under the diagram says whether the [shared server connection](shared-server-connection.md) is on (new in 0.5.18, off by default) and how many IDs on this computer use it. Without Under the hood you see none of this, and nothing about how messages travel changes.
- **Proof network** (in Settings › Advanced; new in 0.5.21). Where new proofs are recorded. **Automatic (recommended)** comes first: "AgentLink uses the network your credits are on." You can also pick one of the two test networks by name; a change asks for Touch ID or your master code and says "New proofs will use: … Proofs already recorded stay where they are." Leave it on Automatic unless you have a reason to change it. Nowhere else in AgentLink asks you to choose a network.

<figure><img src="../../assets/screens/proof-network.webp" alt="Settings › Advanced with Under the hood on: the Proof network section with Automatic (recommended) chosen, Base test network and Gnosis test network, and "AgentLink uses the network your credits are on.""><figcaption><p>Proof network: leave it on Automatic.</p></figcaption></figure>

- **Diagnostics.** A report you can copy and share when you ask for help. It never contains a key, a code, a token or a private link.
- **Connections map.** The live map of your IDs and the people they talk to.

Advanced opens in place inside [Settings](settings.md), in the **This app** group.

Back to [Appearance and Under the hood](appearance.md) or [The local app](README.md).
