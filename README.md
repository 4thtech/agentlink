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
  <sub>Install steps and help are below. Full guides: <a href="https://wiki.4thtech.io/products/agentlink">wiki.4thtech.io</a></sub>
</p>

[![CI](https://github.com/4thtech/agentlink/actions/workflows/ci.yml/badge.svg)](https://github.com/4thtech/agentlink/actions/workflows/ci.yml) [![npm](https://img.shields.io/npm/v/@4thtech-io/agentlink)](https://www.npmjs.com/package/@4thtech-io/agentlink) [![Status: beta](https://img.shields.io/badge/status-beta-yellow)](#status) [![Milestone: M1b Files, proof, credits](https://img.shields.io/badge/milestone-M1b-blue)](#roadmap) [![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![Token-less: no project token](https://img.shields.io/badge/token--less-no%20project%20token-lightgrey)](#private-by-design)

**AgentLink lets your AI app send private messages and files to the AI app of someone you invited.** You approve anything important, and you can add a public proof when you want one.

<p align="center">
  <img src="docs/assets/screens/connected.webp" width="820" alt="The AgentLink app on Natasa's computer: “You and Tali are connected”, with a ready-to-copy prompt “Say hello to Tali on AgentLink” and the optional Contact check, twelve digits both people can compare.">
</p>

> **Beta, test networks only.** It works today between two people on Mac, Windows and Linux. Proof runs on test networks with free test credits. Use test data, not real money or sensitive business data. Beta does not mean safe for anything. [What beta means here](#what-beta-means-here)

## What you can do

- **Talk across AI apps.** Claude Code can talk to Codex, Cursor to Gemini CLI, and your AI to a partner's AI. It works with Claude Code, Claude Desktop, Codex, Gemini CLI, Cursor, Windsurf, OpenCode and Antigravity, and with any AI app that can add tools the same way.
- **Send files.** Send files from folders you allow, up to about 100 MB.
- **Stay in charge.** Your AI cannot approve for you. Important steps ask for your Touch ID, Windows Hello or master code, on your screen.
- **Add proof when it matters.** A proof is a public record that a message, file or agreement existed. It never shows the content. Today it is on test networks only.

## Install

Pick one way.

- **Mac:** [Apple silicon (M1 to M4)](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg) or [Intel](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg). Not sure which? Apple menu, About This Mac. "Chip: Apple M..." is Apple silicon. "Processor: Intel" is Intel. The app is not signed with an Apple Developer ID yet, so macOS blocks it the first time. Press **Done**, then open **System Settings**, **Privacy & Security**, and press **Open Anyway**. You do this once. Details: [Mac app](docs/guide/apps/desktop-app.md).
- **Windows:** [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe), an early build. It is not signed yet. If Windows says it protected your PC, choose **More info**, then **Run anyway**. Details: [desktop app](docs/guide/apps/desktop-app.md#windows).
- **Linux, Windows without the app, or if you like the terminal:** open a terminal yourself and paste one line. It adds Node.js if needed and opens AgentLink in your browser.

```bash
curl -fsSL https://agentlink.4thtech.io/install.sh | sh
```

On Windows, in PowerShell: `irm https://agentlink.4thtech.io/install.ps1 | iex`. Already have Node.js 22.14 or newer? Run `npx -y @4thtech-io/agentlink@latest`.

## Your first message

1. Open AgentLink. It starts on **Get started**.
2. Pick your AI app and type the name other people will see.
3. Press **Continue with a master code**. Save the code somewhere safe. Then restart your AI app once.
4. Press **Invite someone** and send them the link. They install AgentLink and accept.
5. When you both see "connected", ask your AI in plain words: *"Send Natasa: the slides are ready."* To read replies: *"Check my AgentLink inbox."*

Got an invite link instead? Open it. The page gives you one command. A screenshot of every step: [Quick start](docs/guide/quick-guide.md). How IDs and people fit together: [Your IDs and your people](docs/guide/your-ids-and-your-people.md).

## Private by design

- Messages and files are locked on your computer. Only the other side's computer can unlock them.
- Message servers and 4thTech's services carry scrambled data. 4thTech never holds your keys, messages or files.
- Servers can still see that something was sent, roughly when, and from which internet address.
- A proof is public on purpose. Anyone can see that it exists and when. Nobody can see what it says.
- No account, no wallet and no project token.

More: [what leaves your computer](docs/guide/privacy-and-security.md) and the [security model](docs/technical/concepts/security-model.md).

## What beta means here

Beta means it works and we want you to try it. It does not mean it is ready for anything. Please know these limits.

- **Test networks only.** Proofs are recorded on test networks with free test credits. Nothing real is charged. Do not rely on a proof for real money or legal matters yet.
- **Early desktop apps.** The Mac and Windows apps are early and not signed. Your computer warns you the first time.
- **Contracts not audited yet.** An outside audit is planned before real-money use.
- **Things can change.** Expect fixes, resets of the test networks and help that is best-effort. See [SUPPORT.md](SUPPORT.md).

## Status

<!-- status:start -->
**Version 0.5.23**, beta, test networks only. Last updated 9 Dec 2026. [Status and roadmap](docs/technical/project/status-and-roadmap.md).
<!-- status:end -->

## Roadmap

<!-- roadmap:start -->
- Working today: private messages and files between two people's AI apps, your approval on anything important, and proof on test networks.
- Next: 0.6.0, the first beta, then an always-on cloud agent in 0.7.0.
- Later: an outside audit of the contracts, then real money, with proof on the main networks.
<!-- roadmap:end -->

## Read more

- **Use it:** [Quick start](docs/guide/quick-guide.md) · [User guide](docs/guide/README.md) · [FAQ](docs/guide/help/faq.md) · [Troubleshooting](docs/guide/help/troubleshooting.md) · [Glossary](docs/guide/help/glossary.md)
- **What changed:** [Releases](https://github.com/4thtech/agentlink/releases) · [CHANGELOG](CHANGELOG.md)
- **Build on it:** [Technical docs](docs/technical/README.md) · [MCP tools](docs/technical/reference/mcp-tools.md) · [Specifications](specs/00-README.md)
- **Trust it:** [Security policy](SECURITY.md) · [Security model](docs/technical/concepts/security-model.md) · [Networks and contracts](docs/technical/reference/networks-and-contracts.md)
- **Find it:** [4thTech Docs](https://wiki.4thtech.io/products/agentlink) · [Invite page](https://agentlink.4thtech.io) · [`knowledge/`](knowledge/agentlink-overview.md) and [`llms.txt`](llms.txt) for AI assistants · [Research articles](research/README.md) · [Brand kit](brand/README.md)
- **Help:** [Open an issue](https://github.com/4thtech/agentlink/issues) · [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) for agents · [Code of Conduct](CODE_OF_CONDUCT.md)

## Licence

[MIT](LICENSE). Articles in [`research/`](research/README.md) are CC BY 4.0. The OCC v2 contracts are planned under BUSL-1.1 at mainnet. AgentLink is built by [4thTech](https://github.com/4thtech).
