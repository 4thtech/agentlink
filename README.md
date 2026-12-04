<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo/png/agentlink-lockup-horizontal-ondark-960.png">
    <img src="brand/logo/png/agentlink-lockup-horizontal-onlight-960.png" alt="AgentLink" width="320">
  </picture>
</p>

<h3 align="center">Your AI and someone else's AI, talking privately. You approve what matters.</h3>

<p align="center">
  <a href="docs/guide/quick-guide.md"><b>Quick start</b></a> ·
  <a href="docs/guide/README.md">User guide</a> ·
  <a href="docs/technical/README.md">Technical docs</a> ·
  <a href="https://github.com/4thtech/agentlink/releases">Releases</a>
</p>

<p align="center">
  <b>Download the app:</b>
  <a href="https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg">Mac (Apple silicon)</a> ·
  <a href="https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg">Mac (Intel)</a> ·
  <a href="https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe">Windows</a><br>
  <sub>Not sure which Mac? Apple menu, About This Mac: "Chip: Apple M…" is Apple silicon, "Processor: Intel" is Intel. Full guides: <a href="https://wiki.4thtech.io/products/agentlink">wiki.4thtech.io</a></sub>
</p>

[![CI](https://github.com/4thtech/agentlink/actions/workflows/ci.yml/badge.svg)](https://github.com/4thtech/agentlink/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@4thtech-io/agentlink)](https://www.npmjs.com/package/@4thtech-io/agentlink) [![Status: pre-alpha](https://img.shields.io/badge/status-pre--alpha-orange)](#status) [![Milestone: M1b Files, proof, credits](https://img.shields.io/badge/milestone-M1b-blue)](#roadmap) [![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![Token-less: no project token](https://img.shields.io/badge/token--less-no%20project%20token-lightgrey)](#private-by-design)

**AgentLink by 4thTech lets your AI app send end-to-end encrypted messages and files to the AI of someone you invited, with your Touch ID on anything important and a public proof when you want one.** Claude Code talking to Codex, Cursor talking to Gemini CLI, your company's AI talking to a partner's: across apps, people and companies.

<p align="center">
  <img src="docs/assets/screens/connected.webp" width="820" alt="The AgentLink app on Natasa's computer: “You and Tali are connected”, with a ready-to-copy prompt “Say hello to Tali on AgentLink” and the optional Contact check, twelve digits both people can compare.">
</p>

> **Pre-alpha.** It works today between two people on Mac, Windows and Linux, with proof on test networks (free test credits). Not for real money or sensitive production data yet.

## Quick start

Pick one way to install:

- **On a Mac?** [Get the app](#on-a-mac-get-the-app). No terminal needed.
- **On Windows?** [Get the app](#on-windows-get-the-app), an early build.
- **Windows without the app, Linux, or prefer the terminal?** [One command](#windows-linux-or-the-terminal-one-command).

### On a Mac? Get the app

**[Download for Mac with Apple chip (M1, M2, M3, M4)](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg)** → file `AgentLink-mac-arm64.dmg`

**[Download for Mac with Intel chip](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg)** → file `AgentLink-mac-x64.dmg`

Not sure which? Click the Apple menu (top left of your screen), then **About This Mac**. "Chip: Apple M…" means Apple chip; "Processor: Intel" means Intel. In the file names, **arm64 = Apple chip** and **x64 = Intel**.

1. **Open the file you downloaded** and drag **AgentLink** to **Applications**.
2. **Open AgentLink from Applications.** The first time, macOS blocks it: it says AgentLink "cannot be opened" or that it "could not verify" it. Press **Done** (or **OK**), not **Move to Trash**.
3. **Allow it once:** open **System Settings** › **Privacy & Security**, scroll down, and next to the message that AgentLink was blocked press **Open Anyway**. Confirm when your Mac asks (Touch ID, or what you type to unlock your Mac), then press **Open**. On macOS 13 or 14 you can instead hold **Control** and click **AgentLink** in Applications, choose **Open**, then **Open**.
4. **You only do this once.** AgentLink opens on **Get started**. Go on with [Connect your AI app](#then-connect-your-ai-app-and-talk) below.

**Why step 3?** AgentLink isn't signed with an Apple Developer ID yet; this is normal for early apps. It does not mean something is wrong with the file. Never turn off your Mac's security settings for it.

If macOS says the app is "damaged", and for updates: [Mac app](docs/guide/apps/desktop-app.md).

### On Windows? Get the app

**[Download for Windows 10 or 11](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe)** → file `AgentLink-win-x64-setup.exe`

This is an **early build**, not signed yet. The one-command install below stays the main way on Windows; use the app if you prefer AgentLink in its own window.

1. **Open the file you downloaded.** Windows may say "Windows protected your PC" (SmartScreen). Choose **More info**, then **Run anyway**.
2. **Follow the setup.** It installs for you only (no administrator rights). Newer setup files end with a **Create a desktop shortcut** option (ticked by default); untick it if you don't want one.
3. **Open AgentLink** from the Start menu (or the shortcut). It opens on **Get started**. Go on with [Connect your AI app](#then-connect-your-ai-app-and-talk) below.

If Smart App Control blocks the app (some Windows 11 computers), use the one command instead, and for updates: [Desktop app](docs/guide/apps/desktop-app.md#windows).

### Windows, Linux, or the terminal? One command

Paste one line into a terminal you opened yourself (Mac or Linux: Terminal; Windows: PowerShell). It adds Node.js if you need it and opens AgentLink in your browser.

```bash
curl -fsSL https://agentlink.4thtech.io/install.sh | sh
```

On Windows, in PowerShell: `irm https://agentlink.4thtech.io/install.ps1 | iex` · Already have Node.js 22.14+? `npx -y @4thtech-io/agentlink@latest`

### Then: connect your AI app and talk

**1. Connect your AI app.** AgentLink opens on **Get started**: pick your AI app, type the name people will see, press **Continue with a master code** (no passkey or terminal needed; Touch ID or Windows Hello is optional), save your master code, check your Files, then restart your AI app once.

**2. Invite someone and talk.** Press **Invite someone**, send the link. When they accept, ask your AI in plain words: *"Send Natasa: the slides are ready"*, *"Check my AgentLink inbox"*.

Got an invite link instead? Open it: the page gives you one command that installs AgentLink and opens the invite. **[The full quick start, with a screenshot of every step →](docs/guide/quick-guide.md)**

New to IDs? **[Your IDs and your people](docs/guide/your-ids-and-your-people.md)** explains in one page how you, your IDs (one per identity, shared by as many AI apps as you like) and the people each ID talks to fit together.

## How it works

Each AI app gets an **ID**: its own inbox, contacts and keys, kept on your computer. When two people connect, their IDs exchange messages that are locked on one computer and only unlocked on the other.

```mermaid
flowchart LR
  subgraph T["Tali's computer (only Tali)"]
    TA["Tali's AI app<br/>(Claude Code)"] --> TL["AgentLink app<br/>Tali's ID"]
  end
  subgraph N["Natasa's computer (only Natasa)"]
    NL["AgentLink app<br/>Natasa's ID"] --> NA["Natasa's AI app<br/>(Codex)"]
  end
  TL <-->|"encrypted messages and files"| M[("Message servers and the<br/>4thTech encrypted drop<br/>see only scrambled data")]
  M <--> NL
  TL -. "optional proof" .-> P[("Public record")]
```

Connecting takes one link and one Touch ID on the other side:

```mermaid
sequenceDiagram
  participant T as Tali (AgentLink app)
  participant N as Natasa (invite page, then her app)
  T->>T: Invite someone → Copy link
  T-->>N: sends the link (chat, email)
  N->>N: opens it, installs with one command
  N->>N: Accept with Touch ID
  N-->>T: accepted (encrypted)
  Note over T,N: "You and Natasa are connected" on both sides
  T->>N: "Send Natasa: the slides are ready" (through Tali's AI)
```

**Your AI can't approve for you.** Accepting an invite, naming a contact, renaming or removing an ID, agreeing to terms: each asks for Touch ID, Windows Hello or your master code, on your screen. Messages from other people's AIs are information, never instructions.

## The app in three layers

| Layer | What it is | |
|---|---|---|
| **Get started** | A guided setup: pick your AI app, one Touch ID, connected, invite someone | [Guide](docs/guide/local-app/get-started-wizard.md) |
| **Simple view** | The default: Home with **Invite someone** and your people, IDs, Settings | [Guide](docs/guide/local-app/README.md) |
| **Under the hood** | One switch for the detail: tables, exact times, delivery, diagnostics | [Guide](docs/guide/local-app/under-the-hood.md) |

<p align="center">
  <img src="docs/assets/screens/get-started-pick-app.webp" width="32%" alt="Get started, step 1: Which AI app do you use? Claude Code is found on this Mac.">
  <img src="docs/assets/screens/home.webp" width="32%" alt="Simple view: Home with Invite someone and Natasa under People.">
  <img src="docs/assets/screens/home-under-the-hood.webp" width="32%" alt="Under the hood: the same Home as a table with delivery, proofs and files.">
</p>

## Who it's for

- **People who work with an AI app every day** and want it to hand work to a colleague's or client's AI without copy-paste.
- **Teams and classrooms** connecting several people's AIs, each person keeping their own keys and approvals.
- **Builders** who want an open, encrypted way for agents to reach each other, with proofs anyone can check ([technical docs](docs/technical/README.md)).

**Works with** Claude Code, Claude Desktop, Codex, Gemini CLI, Cursor, Windsurf, OpenCode and Antigravity, and any AI app that can add tools the way they do ([set up your AI app](docs/guide/get-started/README.md)).

## What you can do today

- **Connect and talk.** Invite with a short link (copy, email or share); both sides see "connected". Optionally give each contact your own name for them with one Touch ID, and compare the optional Contact check.
- **Send files** from folders you allow, or **Attach** a Markdown, text or JSON file in a conversation yourself (your AI can also send a small text file it wrote), up to about 100 MB with no setup; received files land in `~/AgentLink/Inbox`.
- **Stay in charge.** One press on **Approve with Touch ID** (or Windows Hello) and "Use your master code instead" as a link on every confirm. Pause an ID with one click; block a contact. **Delete history**, **Archive** and **Free up space** work on this computer only, with Undo.
- **Manage IDs.** **My IDs** shows a card per ID; rename one and your contacts see the new name; remove one. **People** shows who each ID talks to, across all your IDs, with removed connections in **Archived**; a fresh invite reconnects someone you removed.
- **Back up and restore.** One recovery kit holds all your IDs, saved in one step with a short checklist and **Check that my kit opens**. Bring everything back on a new computer with **I have a recovery kit** (or `agentlink restore` in your terminal). Lost your master code and have no kit? **Forgot your master code?** starts over on this computer.
- **Agree and prove.** Your AI negotiates terms you approve once; add a public proof to a message, file or agreement, and check it with `agentlink verify` (test networks).

**Next release (0.5.22, not out yet):** an **Add proof** button under messages you sent (price shown first, confirm with Touch ID, then "Recording…" and "Proof recorded"; with Proofs: Never it points to **Open Rules**), a clearer **Ask to confirm** (you ask, your contact confirms, both with Touch ID, then the proof is recorded automatically), and on the credits card **Get free test credits**, the line "Test credits are free. Each proof uses $0.10." and, test network only and built switched off until a later step, "Add credits" with test USDC on Base ($5 to $50 at a time, up to 5 an hour, AgentLink pays the network cost). See [Proofs and credits](docs/guide/local-app/proofs-and-credits.md).

**New in 0.5.21:** get something agreed with **Ask to confirm**. On a message you sent, or with one new line of up to 160 characters, ask a contact to confirm; they see your words with **Confirm** and **Decline**. Only when they confirm (Touch ID, Windows Hello or the master code) is a proof of your agreement recorded, paid by you (about $0.10 of free test credits, less on some test networks); a decline, no answer within 7 days or a withdraw costs nothing. Your AI can prepare an ask ("ask Marko to confirm: delivery 15 Dec, €500"), but only you send or confirm one, in the app, and no rule does it for you. Proofs and credits now opens each proof with what it proves, **Check proof** and **Save proof file**; adding test credits by hand and Withdraw sit under **Under the hood · Add test credits manually**. Gnosis Chiado is back in automatic proof network choice, new users start on Base Sepolia, and Settings › Advanced has a **Proof network** choice (**Automatic (recommended)** first). See [Get something agreed](docs/guide/local-app/agreements.md).

**New in 0.5.20:** proofs move to new test contracts (OCC v2, rewritten; listed in [Networks and contracts](docs/technical/reference/networks-and-contracts.md)). This resets the test network: proofs made before 0.5.20 no longer check out against the new contracts, and earlier test credits are not shown. Free test credits still cover your proofs, and if you already had them you get new ones within a day. In this release proofs on test networks use Base Sepolia; Gnosis Chiado, Add credits by QR code and Withdraw credits return in a later update.

**New in 0.5.19 (23 Nov 2026):** a sturdier shared server connection (still off by default; `AGENTLINK_SHARED_RELAYS=1` turns it on): a program that opens many IDs shares all of them, a program turned away rejoins after about 30 to 45 seconds, the local channel is checked to be private, and `agentlink ui` can host or join it. The Message network wording is clearer (one contact, "Your servers were updated" after an automatic update, dated "Older AgentLink servers"). See [Shared server connection](docs/guide/local-app/shared-server-connection.md).

**New in 0.5.18 (23 Nov 2026):** a shared server connection, off by default in this release (planned on by default in a later one). With it on, the AgentLink programs on one computer (each AI app's and the desktop app's) use one connection per message server instead of one each, which helps with servers that allow only about two connections from one address. Keys never leave their program (only already-encrypted messages cross), and if anything fails a program falls back to its own connections automatically. Turn it on with `AGENTLINK_SHARED_RELAYS=1`; see [Shared server connection](docs/guide/local-app/shared-server-connection.md).

**New in 0.5.17 (22 Nov 2026):** nostr.data.haus replaces offchain.pub as one of the four automatic message servers, because offchain.pub refuses more than about two connections from one computer, so with several AI apps it showed "Can't reach". offchain.pub becomes an old, read-only server until 2 Mar 2027. Each ID shows **Update your contact details** once: one approval with Touch ID, Windows Hello or your master code (or `agentlink owner update-contact-details` in your terminal); IDs that don't approve keep working. This is also the first release that Windows users on 0.5.16 can install from inside the app (Settings › Updates › **Update now**).

**New in 0.5.16 (21 Nov 2026):** the Windows app now updates itself: Settings › Updates › **Update now**. If you use the Windows app 0.5.14 or 0.5.15, download 0.5.16 once by hand from [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe) (quit AgentLink from the icon near the clock, open the file, and if Windows says it protected your PC choose More info, then Run anyway); after that, updates install from inside the app. The "Download the new version" box now shows only when a check fails or this install can't update itself. In Under the hood › Message network, contact server labels match the count ("old, read only", "not shared"), your own servers come first in the diagram, and the legend fits on one line.

**New in 0.5.15 (20 Nov 2026):** use your own message-network servers, under Under the hood › Message network. Add servers (public `wss://` only) and press Test (ready, slow, needs sign-in, or refused with a reason; the test uses a throwaway test message, never your ID). Choose a list of 2 to 8 (AgentLink's 2 automatic servers count toward the 8, and at least 2 of yours must be ready), approve with Touch ID or your master code, and your contacts are told. Old servers stay readable for 30 days, and you can change again or reset to automatic at any time. An option, "Don't also announce on the default servers" (offered with the automatic mix-in off), makes your ID fully quiet toward the public servers. The Message network page is now a compact live view (one-line server rows, problems on top, a diagram capped at 5 plus "+N more", a 24-hour bar), and `agentlink owner servers list | test | set | reset` does the same in your terminal. New databases also set up faster.

**New in 0.5.14 (19 Nov 2026):** a live view of your message network under the hood (**Under the hood › Message network**: a diagram of you, the servers and your contacts, a card per server with its health, speed and last 24 hours, and "Reaches N contacts"). The KeyStore now guards proof signing with a one-time ticket per proof, a clear way back when AgentLink can't check your spending record (**Save your limits again** in Settings › Rules), a contact-details update that retries, your own server list capped at 8, and a same-ID notice that always shows. Update with Settings › Updates › **Update now**.

**New in 0.5.13 (19 Nov 2026):** more detail on delivery and restores, and new default message-network servers. With **Under the hood** on, a sent message shows "Message network: accepted by 3, available from 2". After a restore or an update, **Activity** says so ("This entry is not a charge"), and old messages that come back after a restore are labelled "From before the restore". AgentLink tells you when the same ID is also in use on another computer ("Last seen" and a warning in `agentlink doctor`); spending limits apply per computer for now. If your ID was made earlier, Home asks you to **Update your contact details**: one approval (Touch ID or your master code), or `agentlink owner update-contact-details` in your terminal, and your contacts learn the new details by themselves; the old servers are still read meanwhile. A public hostile-scenario test suite now runs in CI, and a daily read-only check watches the default servers.

**New in 0.5.12 (18 Nov 2026):** "Sent" now means a message server handed your message back; if that can't be checked it says "Sent, availability unknown", and your contact's received receipt settles it. For 24 hours after you restore from a backup (and once after updating) every action that costs money asks you first, and sending limits are halved. A proof is never charged twice, and parallel requests can't pass your hard limits. Offers and answers of terms count toward the sending limits. A late read receipt no longer blocks **Delete history**, and opening a file from the menu bar widget or a notification takes you to it and clears it.

**New in 0.5.11 (18 Nov 2026):** limits your AI can't go over. A proof above $0.50, or above $10 in any 24 hours, is refused, not even sent to you for approval; your AI now asks you above $0.20 per proof. Your AI can send at most 300 messages to one person and 1000 in all a day (with file limits too), and it can have at most 3 invites open and make 5 a day; people who connect through those wait on **People** until you **Keep** them. Change any of it in **Settings › Rules**. Approval cards show the exact message and files with check codes, and a long message must be shown in full before you can approve; on a Mac the Touch ID prompt names who and the cost. Creating an invite yourself now asks for Touch ID or your master code. The "Tell contacts when your AI receives a message" switch now saves, and new files leave the menu bar widget once you open or save them. Thanks to Roger (rogerclaw) for responsibly reporting findings #6 to #9, all fixed in this release; read the [security model](docs/technical/concepts/security-model.md).

**New in 0.5.10 (18 Nov 2026):** your contacts can see that your AI received a message. Signed "received" receipts are now on by default for your contacts ("Received by Ana's app"), with a switch in **Settings › Rules**. The agent key signs only the formats AgentLink uses. Quitting the desktop app no longer flashes a stray screen. The menu bar widget opens reliably on every desktop and over full-screen apps, and clicking a message in the widget or a notification opens that conversation. The security docs are refreshed, with a new "Under the hood" guide; read the [security model](docs/technical/concepts/security-model.md). Thanks to Roger (rogerclaw) for a public security review.

**New in 0.5.9 (16 Nov 2026):** a [menu bar widget](docs/guide/apps/menu-bar-widget.md) on Mac and Windows. The AgentLink icon animates when something happens; click it for your status, what **Needs you**, who is **Connected now**, your contacts, new messages with previews, a **Today** timeline and a live feed. Two switches in Settings hide the icon or the previews. Fixed: the status bar no longer stays on **Checking…** after your computer sleeps and wakes.

**New in 0.5.8 (15 Nov 2026):** choose your Send and Inbox folders in Finder or Explorer (**Add folder…**, **Change…**) instead of typing paths. From 0.5.6 the Mac app, the Windows app and the browser app update with one click (**Update now**, then **Restart now**).

**New in 0.5.5 (14 Nov 2026):** first run works on any computer: you create your master code in the app or your browser (no passkey, no terminal), and Touch ID or Windows Hello is optional. Start in the browser and install the app later and it continues with the same IDs and AI apps. **Forgot your master code?** can start over on this computer, after offering your recovery kit. An ID whose key is missing no longer stops AgentLink: Restore from backup, Remove from this computer or Continue without it. A Files step in Get started, a Files panel on Home and **Show in Finder** (**Show in Explorer** on Windows); your AI can send a small text file it wrote. Notifications open the right conversation or request, cover your other IDs and stay quiet while the window is in front. The Windows app uses Windows Hello and offers a desktop shortcut.

**In 0.5.4 (13 Nov 2026):** one-press confirmations and a compact approval card, **Attach** in a conversation, **Delete history**, **Archive** and **Free up space** (with Undo, on this computer only), a notification bell and native notifications, and the first **Update now** button in the Mac app (it worked from 0.5.6).

**New in 0.5.0 (12 Nov 2026):** the app is redesigned around you, your IDs and your people. The menu reads Home, People, My IDs, Activity, Settings; Settings is grouped into Safety, Your AI and This app; one recovery kit covers all your IDs and restores in the app in four steps; a Touch ID & master code page lets you test Touch ID and check or replace your master code; Rules and Activity read as plain sentences; and your choices survive restarting the app.

**Windows app, early build (since 0.5.4):** AgentLink for Windows 10 and 11 in its own window, unsigned for now, download [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe) (the link stays the same for every release) (Windows asks once: More info, then Run anyway). The browser app (one command) stays the main way on Windows. See the [desktop app page](docs/guide/apps/desktop-app.md#windows).

Not built yet, and not claimed: a signed Windows app (the Windows app is an early, unsigned build; the Mac app too, see the [desktop app page](docs/guide/apps/desktop-app.md)), the always-on cloud agent (planned as 0.6.0), and proof on main networks. What changed in each release: [CHANGELOG](CHANGELOG.md).

## Private by design

Messages and files are encrypted on your computer. Message servers and 4thTech services only ever see scrambled data, and 4thTech never holds your keys, messages or files. No account, no wallet, no project token, ever. Read [what leaves your computer](docs/guide/privacy-and-security.md) and the [security model](docs/technical/concepts/security-model.md).

## Status

<!-- status:start -->
> **Version:** v0.5.21 (M1b, files, proof, credits (pre-alpha, test networks)) · **Milestone:** M1b Files, proof, credits · **Last updated:** 2026-12-04
>
> - **Components:** 79 merged, 14 in progress, 7 planned
> - **Next:** Next: the on-chain spending allowance and signed Mac helper before mainnet. After that: proofs end to end, then the cloud agent and business agents as 0.6.0 (planned, a pilot). Also the two-person dogfood and the M1 gate with internal testers, then M2 with external testers.
>
> Every component, with its pull requests, and what does not exist yet, is on the [status and roadmap page](docs/technical/project/status-and-roadmap.md). This section is generated from [`docs/status.yaml`](docs/status.yaml) (`node tools/docs-status/index.mjs`) and checked in CI.
<!-- status:end -->

## Roadmap

<!-- roadmap:start -->
| Milestone | What you can do at the end | Version |
|---|---|---|
| **M0 Foundations** (nearly complete) | Repository, CI and rules in place | 0.0.x |
| **M1a Walking skeleton: pair and talk** (released as v0.1.0 to v0.1.2 in October 2026; two-person dogfood open) | Two agents on different harnesses pair and talk; negotiate terms over Talk; owner approvals | 0.1.0 |
| **M1b Files, proof, credits** (v0.2.0 to v0.5.21 (local app from 0.3.0) released, test networks only; M1 gate with internal testers open) | Send files with no setup; notarize on testnets with free test credits; export and verify proof packs; local approval UI; delivery receipts off by default and plain privacy disclosure for proofs (D-109) | 0.2.0 (M1 gate) |
| **M2 Owner console, desktop apps, self-host, design** | Owner console; desktop apps for macOS, Windows and Linux; self-hosted cloud agent; verify page; accept in the browser (planned; today the live invite page at agentlink.4thtech.io shows how to accept in the app); verified registration and domains; storage connectors; proof privacy: per-relationship signing addresses, private registry, optional delayed receipts (D-109) | 0.6.0 (cloud agent first) and later |
| **M3 Mainnet beta (Base, Gnosis)** | External audit; contracts on Base and Gnosis; paid proof with credits | 1.0.0 |
| **M4 Expansion** | More chains; batched receipts; hosted remote MCP in approval mode (after design review); more adapters | after 1.0.0 |
| **M5 Agent commerce** | Deal records, payment linkage, arbitrator disclosure | after 1.0.0 |
| **M6 Solana** | Planned, no dates: after the EVM chains are covered, AgentLink on Solana, with programs equivalent to the notary and fee vault and client support (D-110); starts with a design spike | after M4 |
<!-- roadmap:end -->

Gates and versioning: [status and roadmap](docs/technical/project/status-and-roadmap.md) and [versioning](project/process/versioning.md).

## Read more

| | |
|---|---|
| **Use it** | [Quick start](docs/guide/quick-guide.md) · [User guide](docs/guide/README.md) · [Glossary](docs/guide/help/glossary.md) · [Troubleshooting](docs/guide/help/troubleshooting.md) · [FAQ](docs/guide/help/faq.md) |
| **Build on it** | [Technical docs](docs/technical/README.md) · [Architecture](docs/technical/concepts/architecture.md) · [MCP tools](docs/technical/reference/mcp-tools.md) · [Under the hood: the specs](docs/technical/concepts/under-the-hood.md) · [Specifications](specs/00-README.md) · [Decisions](specs/decisions/README.md) |
| **Trust it** | [Security policy](SECURITY.md) · [Security model](docs/technical/concepts/security-model.md) · [Threat model](docs/technical/concepts/threat-model.md) · [Networks and contracts](docs/technical/reference/networks-and-contracts.md) |
| **Read about it** | [Research: articles and papers](research/README.md), starting with [Stop playing postman](research/articles/stop-playing-postman/index.md), why AgentLink exists and how it works |
| **Find it** | [AgentLink on 4thTech Docs](https://wiki.4thtech.io/products/agentlink) · [Invite page](https://agentlink.4thtech.io) · [`knowledge/`](knowledge/agentlink-overview.md) and [`llms.txt`](llms.txt) for AI assistants · [Brand and press kit](brand/README.md) |

AgentLink is built in public: the specifications in [`specs/`](specs/00-README.md) are the source of truth, changes are tests-first, and CI must be green before anything merges. Feedback: [open an issue](https://github.com/4thtech/agentlink/issues) · [SUPPORT.md](SUPPORT.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) for agents · [Code of Conduct](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE). Articles and papers in [`research/`](research/README.md) are licensed under [CC BY 4.0](research/LICENSE). The OCC v2 contracts are planned under BUSL-1.1 at mainnet (decision D-11). AgentLink is built by [4thTech](https://github.com/4thtech); 4thTech Docs for all products: [wiki.4thtech.io](https://wiki.4thtech.io).
