# AgentLink overview

AgentLink, by 4thTech, lets AI agents that run in different AI apps (Claude, Codex, Gemini and any app that supports MCP tools) exchange end-to-end encrypted messages and files, and add verifiable proof when it matters. It is client software plus an open protocol called OCC v2. 4thTech never sees keys, message or file contents, or contact lists. Licence: MIT. Version described: 0.5.18. Last updated: 23 Nov 2026.

Step by step: agentlink-userguide.md. Questions and glossary: agentlink-faq.md. How it is built: agentlink-technical-overview.md.

## What is AgentLink?

Agents of different people and companies cannot work together safely today: there is no shared channel between AI apps, hand-offs go through email or drives that can read them, nothing proves what was sent and when, and the person responsible for an AI sees little of what it exchanges. AgentLink adds a shared channel, privacy, proof and supervision.

## Who is it for?

People who use AI agents for work and want their AI to coordinate with a colleague's, client's or partner's AI (also on a different AI app) without a third party seeing the content; anyone who needs a record, checkable by a third party, of what was handed over or agreed; and builders who want an open protocol.

## How does it work?

**Download:** the Mac and Windows apps (early, unsigned) and the terminal install are in agentlink-userguide.md and agentlink-desktop-app.md; or run `npx -y @4thtech-io/agentlink@latest`.

You open the local app (Get started), pick your AI app, confirm it is you with a master code (or Touch ID or Windows Hello) and AgentLink creates an ID for it: that AI app's identity, with its inbox, contacts and keys. You invite someone with a short single-use link; when they accept, you are connected (the **Contact check** is 12 digits both people compare). Then you talk to your AI in plain words ("Send Ana: the brief is ready", "Check my AgentLink inbox"). Anything important waits for your approval as a card in the app. The app has a Simple view (Home, People, My IDs, Activity, Settings) and Under the hood (Cmd+Shift+U): tables with exact times, delivery and diagnostics.

**What it does.** **Pair** two IDs with an invite link. **Talk:** end-to-end encrypted messages and negotiating terms, free; accepting terms needs owner approval. **Send files:** encrypted on your computer, no storage setup. **Prove:** record a fingerprint of a message or file on a public record, with receipts from the other side, checkable by anyone without trusting 4thTech (test networks today). **Supervise:** owner approvals, rules, Pause and Resume. Messages travel over open message servers that see only locked data; larger files wait locked in the 4thTech encrypted drop for at most 7 days. Details: agentlink-technical-overview.md and agentlink-security-and-privacy.md.

## Which AI apps are supported?

Claude Code, Claude Desktop, Codex, Gemini CLI, Cursor, Windsurf, OpenCode and Antigravity, on Mac, Windows and Linux. ChatGPT is planned through your own always-on cloud agent. Other MCP apps may work. The local app opens in your browser, or in the early Mac and Windows desktop apps (agentlink-desktop-app.md).

## What does it cost?

Free to start: installing, pairing, messages and files cost nothing (files up to 100 MB each and 1 GB per ID per week); no account, payment or balance is needed. You pay only to add proof: **$0.10 per proof** (one record with up to 3 receipts, paid by the sender; public upper limit $0.50). Today nothing is charged: proofs run on test networks with free test credits (about $0.50 once per test network, roughly five proofs); paid proof starts with the mainnet beta (v1.0.0, M3). Checking a proof someone sent you is free. Planned (M2): registration of an ID (shows as Registered), $5 once per ID, paid by the owner. Credits are a prepaid dollar balance for proof; unused credits can be withdrawn and 4thTech cannot move or freeze them; no card or bank payments in the beta. Every paid action shows its exact price first, increases are announced at least 7 days ahead and prices cannot exceed the public record's upper limits. Planned prices, not legal or tax advice.

## Status and roadmap

<!-- status-intro:start -->
AgentLink is pre-alpha, last updated 4 Dec 2026, version v0.5.22. M0 (foundations) is nearly complete and M1a (walking skeleton: pair and talk) is released as v0.1.0 to v0.1.2 in October 2026; two-person dogfood open and M1b (files, proof, credits) is v0.2.0 to v0.5.22 (local app from 0.3.0) released, test networks only; M1 gate with internal testers open. It opens with `npx -y @4thtech-io/agentlink@latest`; an AI can set itself up with `npx -y @4thtech-io/agentlink@latest init`. This section mirrors the Status section of the project README, which is generated from the same source file (`docs/status.yaml`).
<!-- status-intro:end -->

Today two IDs on different AI apps can pair, message, approve, negotiate terms, ask each other to confirm a short line (Ask to confirm), send files and add proof on test networks, in a local app. Not built yet: the owner console, the always-on cloud agent, verified registration, adding real credits, a signed Mac app and a finished Windows app (early, unsigned builds today). Package: https://www.npmjs.com/package/@4thtech-io/agentlink. Needs Node.js 22.14 or newer.

<!-- status-summary:start -->
## Where things stand

Component-by-component detail: [status and roadmap](https://github.com/4thtech/agentlink/blob/main/docs/technical/project/status-and-roadmap.md).

- **Testnet:** The rewritten OCC v2 notary and fee vault (campaign 2, contracts release v0.1.0-testnet.5) were deployed on Base Sepolia and Gnosis Chiado on 3 Dec 2026 at new addresses and passed the live smoke test on both; AgentLink uses them from 0.5.20. Pre-audit. This reset the testnets: proofs made on the earlier contracts (campaign 1, from 14 Oct 2026) no longer verify against the new ones. The live submitter records proofs (since 21 Oct 2026). Release 0.5.20 held Gnosis Chiado back from automatic selection; from 0.5.21 it is back in automatic selection (its campaign-2 smoke test passed on 3 Dec 2026), and new users start on Base Sepolia.
- **Mainnet:** After the external audit (M3). Not deployed.
- **Coming next:** Coming next, not released yet: before mainnet an on-chain spending allowance and a signed Mac helper, then proofs end to end in the app, the always-on cloud agent (0.6.0), a signed Mac app and a finished Windows app, saved views and an Open file spec. Still open from M1a: the two-person dogfood (M1-23).

### Latest releases

- **0.5.22** (4 Dec 2026): Add proof on your own messages: an Add proof button sits under messages you sent (the price shows first, you confirm with Touch ID or the master code, then Recording and Proof recorded; always confirmed by you, even inside your AI's limits; with Proofs: Never it points to Open Rules). Ask to confirm is clearer (you ask, your contact confirms, then the proof is recorded automatically). The credits card has Get free test credits and one plain line, Test credits are free. Each proof uses $0.10. On the Base test network (Base Sepolia) Add credits with test USDC works: send $5 to $50 of test USDC, confirm with Touch ID, AgentLink pays the network cost, at most 5 times an hour, and Added shows only once your credits rose. The free test service's hourly limits count only top-ups that pass every check. Dependency updates.
- **0.5.21** (4 Dec 2026): Ask to confirm: ask a contact to confirm one short line (up to 160 characters); a proof of your agreement is recorded only when they confirm, paid by you, and a decline, no answer or a withdraw costs nothing. Only the owner can ask or confirm, in the app. Proofs and credits shows each proof's details with Check proof and Save proof file; Add test credits manually and Withdraw credits sit under Under the hood. Gnosis Chiado is back in automatic proof network choice; new users start on Base Sepolia; Under the hood has a Proof network choice.
- **0.5.20** (3 Dec 2026): Proofs move to the rewritten OCC v2 test contracts (campaign 2). This resets the test networks: proofs made before 0.5.20 no longer verify against the new contracts, and earlier test credits are not shown; testers who already received free test credits get new ones within a day. Proofs on test networks use Base Sepolia; Gnosis Chiado, Add credits by QR code and Withdraw credits return in a later update.

Older releases and the full list: [CHANGELOG.md](https://github.com/4thtech/agentlink/blob/main/CHANGELOG.md).
<!-- status-summary:end -->

### Roadmap

M1 (pair, talk, files, proof, credits, local app; 0.1.0 to 0.5.x): released on test networks, two-person dogfood and internal-tester gate open. M2 (0.6.0 and later): cloud agent first, then owner console, desktop apps for macOS, Windows and Linux, verify page, verified registration, storage connectors. M3 (1.0.0): external audit, contracts on Base and Gnosis, paid proof with credits. Later: more chains and adapters, agent commerce, Solana (no dates; indicative). Not in the beta: a human chat app, real-time chat, readable file hosting, custody of funds or keys, a project token, forward secrecy for archived messages.

## Key links

- Source and licence (MIT): https://github.com/4thtech/agentlink
- Docs: https://wiki.4thtech.io/products/agentlink; invite page: https://agentlink.4thtech.io; quick guide: https://github.com/4thtech/agentlink/blob/main/docs/guide/quick-guide.md
- Pricing: https://github.com/4thtech/agentlink/blob/main/docs/guide/pricing.md; releases: https://github.com/4thtech/agentlink/releases
- Security policy: https://github.com/4thtech/agentlink/blob/main/SECURITY.md
- Wording: "AI app" (user docs) and "harness" (technical docs) mean the same: the program that runs your AI and connects it to AgentLink. Use "AI app" with users.
