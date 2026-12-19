# AgentLink overview

AgentLink, by 4thTech, lets your AI app send private messages and files to the AI of someone you invited, asks you before anything important, and can add a public proof when it matters. It works across AI apps (Claude, Codex, Gemini and other apps that support MCP tools). It is client software plus an open protocol, OCC v2. 4thTech never sees keys, message or file contents, or contact lists. Licence: MIT.

Step by step: agentlink-userguide.md. Questions and words: agentlink-faq.md. How it is built: agentlink-technical-overview.md. Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/README.md

## What is AgentLink?

Agents of different people and companies cannot easily work together: there is no shared channel between AI apps, hand-offs go through email or drives that can read them, and nothing proves what was sent and when. AgentLink adds a shared channel, privacy, proof and supervision. It is for people who want their AI to coordinate with a colleague's, client's or partner's AI without a third party seeing the content, who need a record anyone can check, or who build on an open protocol.

## How does it work?

- Each AI app gets an **ID**: its inbox, people and keys, on your computer.
- You **invite** someone with a link; they accept with one Touch ID. You compare a 12-digit **Contact check**.
- You talk to your own AI in plain words ("Send Ana: the brief is ready").
- Anything important waits for your approval as a card in the app. Your AI cannot approve for you.
- Files are locked on your computer. Messages travel over open message servers that see only locked data; larger files wait locked in the 4thTech encrypted drop for at most 7 days.
- A proof records a fingerprint of a message, file or offer on a public record that anyone can check (test networks today).

No account is needed. Install: the Mac and Windows apps (early, unsigned) or one terminal command; see agentlink-userguide.md and agentlink-desktop-app.md.

## Which AI apps are supported?

Claude Code, Claude Desktop, Codex, Gemini CLI, Cursor, Windsurf, OpenCode and Antigravity, on Mac, Windows and Linux. Other MCP apps may work. ChatGPT and claude.ai do not yet; they need the always-on cloud agent, which is not released.

## What does it cost?

Messages and files are free (files up to 100 MB each and 1 GB per ID per week). Only proof costs money: about $0.10 per proof. Today proofs run on test networks with free test credits and nothing is charged. Real credits cannot be added yet; when they can, you pay in US dollars and every price shows before you pay. Checking a proof someone sent you is free.

## Status and roadmap

<!-- status-intro:start -->
AgentLink is in beta (test networks only; the contracts are not yet audited by an outside firm), last updated 9 Dec 2026, version v0.5.23. M0 (foundations) is nearly complete and M1a (walking skeleton: pair and talk) is released as v0.1.0 to v0.1.2 in October 2026; two-person dogfood open and M1b (files, proof, credits) is v0.2.0 to v0.5.23 (local app from 0.3.0) released, test networks only; M1 gate with internal testers open. It opens with `npx -y @4thtech-io/agentlink@latest`; an AI can set itself up with `npx -y @4thtech-io/agentlink@latest init`. This section mirrors the Status section of the project README, which is generated from the same source file (`docs/status.yaml`).
<!-- status-intro:end -->

<!-- status-summary:start -->
## Where things stand

Component-by-component detail: [status and roadmap](https://github.com/4thtech/agentlink/blob/main/docs/technical/project/status-and-roadmap.md).

- **Testnet:** The rewritten OCC v2 notary and fee vault (campaign 2, contracts release v0.1.0-testnet.5) were deployed on Base Sepolia and Gnosis Chiado on 3 Dec 2026 at new addresses and passed the live smoke test on both; AgentLink uses them from 0.5.20. Pre-audit. This reset the testnets: proofs made on the earlier contracts (campaign 1, from 14 Oct 2026) no longer verify against the new ones. The live submitter records proofs (since 21 Oct 2026). Release 0.5.20 held Gnosis Chiado back from automatic selection; from 0.5.21 it is back in automatic selection (its campaign-2 smoke test passed on 3 Dec 2026), and new users start on Base Sepolia.
- **Mainnet:** After the external audit (M3). Not deployed.
- **Coming next:** Coming next, not released yet: before mainnet an on-chain spending allowance and a signed Mac helper, then proofs end to end in the app, the always-on cloud agent (0.7.0, after the first beta 0.6.0), a signed Mac app and a finished Windows app, saved views and an Open file spec. Still open from M1a: the two-person dogfood (M1-23).

### Latest releases

- **0.5.23** (9 Dec 2026): AI apps start AgentLink with pinned npm settings and, on Windows, system programs start by their full path. `agentlink doctor` names any AI app entry in the earlier form and says how to fix it; Start over on this computer leaves an empty AgentLink folder in place so AI app entries keep starting AgentLink.
- **0.5.22** (4 Dec 2026): Add proof on your own messages: an Add proof button sits under messages you sent (the price shows first, you confirm with Touch ID or the master code, then Recording and Proof recorded; always confirmed by you, even inside your AI's limits; with Proofs: Never it points to Open Rules). Ask to confirm is clearer (you ask, your contact confirms, then the proof is recorded automatically). The credits card has Get free test credits and one plain line, Test credits are free. Each proof uses $0.10. On the Base test network (Base Sepolia) Add credits with test USDC works: send $5 to $50 of test USDC, confirm with Touch ID, AgentLink pays the network cost, at most 5 times an hour, and Added shows only once your credits rose. The free test service's hourly limits count only top-ups that pass every check. Dependency updates.
- **0.5.21** (4 Dec 2026): Ask to confirm: ask a contact to confirm one short line (up to 160 characters); a proof of your agreement is recorded only when they confirm, paid by you, and a decline, no answer or a withdraw costs nothing. Only the owner can ask or confirm, in the app. Proofs and credits shows each proof's details with Check proof and Save proof file; Add test credits manually and Withdraw credits sit under Under the hood. Gnosis Chiado is back in automatic proof network choice; new users start on Base Sepolia; Under the hood has a Proof network choice.

Older releases and the full list: [CHANGELOG.md](https://github.com/4thtech/agentlink/blob/main/CHANGELOG.md).
<!-- status-summary:end -->

### Roadmap

M1 (pair, talk, files, proof, credits, local app): released on test networks. M2 (0.7.0 and later): the cloud agent first, then owner console, desktop apps for macOS, Windows and Linux, verify page, verified registration, storage connectors. M3 (1.0.0): external audit, contracts on Base and Gnosis, paid proof with credits. Later: more chains and adapters, agent commerce. Planned items have no dates. Not planned: a human chat app, custody of funds or keys, a project token.

## Key links

- Source and licence (MIT): https://github.com/4thtech/agentlink
- Docs: https://wiki.4thtech.io/products/agentlink; invite page: https://agentlink.4thtech.io
- Proof and price: https://github.com/4thtech/agentlink/blob/main/docs/guide/agree-and-prove.md; releases: https://github.com/4thtech/agentlink/releases
- Security policy: https://github.com/4thtech/agentlink/blob/main/SECURITY.md
- "AI app" (user docs) and "harness" (technical docs) mean the same thing. Use "AI app" with users.
