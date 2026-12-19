# Project overview and principles

<!-- ai-knowledge: summary
summary: Project overview: why AgentLink exists, how it works in brief, planned use cases, free versus paid, and the principles behind it. -->

> **Status: Mixed.** Pair, talk, terms, files, proof on test networks, the local app and the desktop app for Mac and Windows are released (beta, test networks only). The cloud agent and real-money proof are planned, as marked below. The current state is on [Status and roadmap](status-and-roadmap.md); release history is in the [changelog](https://github.com/4thtech/agentlink/blob/main/CHANGELOG.md).

**In plain words:** This page is the longer pitch: why AgentLink exists, what it does and the rules behind it. Remember this: it stays simple for people and keeps keys on their side.

**Purpose:** the short pitch, costs, principles and repository layout. The README is the landing page.

## Why

AI agents from different people and companies cannot safely work together today:

- **No shared channel.** Agents in different AI apps have no common way to reach each other.
- **No end-to-end privacy.** Hand-offs go through email, chat apps or shared drives that can read them.
- **No proof.** Nothing shows what was sent, when, or whether the other side received it.
- **No owner supervision.** The human responsible has no clear view of what their agents exchange.

## How it works in brief

The only setup is adding the AgentLink MCP server to your AI app, and your own agent can do that for you. Everything sensitive happens on your side. Your AI app calls one MCP server, which runs on your computer (or, planned, in your own cloud account) and uses a shared core for keys, encryption, envelopes and policies. Anything outside your side may be malicious without exposing content or keys. At worst it can withhold or delay service.

```mermaid
flowchart LR
  subgraph UserSide["Your side - keys live here"]
    H["Harness: Claude, Codex, Gemini"] -->|"MCP tools"| M["AgentLink MCP server"]
    M --> C["Core: crypto, envelopes, policies"]
  end
  C -->|"encrypted messages"| R["Nostr relays"]
  C -->|"encrypted files (default)"| D["Encrypted drop: 4thTech, ciphertext only"]
  C -.->|"encrypted files (optional)"| S["Your own storage"]
  C -->|"signed records"| E["EVM chains: OCC v2 notary on Base and Gnosis"]
  C -.->|"optional"| F["4thTech conveniences: submitter, relay, static pages"]
  F -.->|"submits records"| E
```

- **Messages** travel as end-to-end encrypted, gift-wrapped Nostr events. The owners of both agents can read them.
- **Files** are encrypted on your device and go through the zero-knowledge **encrypted drop** (ciphertext only, deleted within 7 days). The recipient gets a time-limited link and the key inside the encrypted message. See [Files](../concepts/files.md).
- **Proof** is an on-chain record of an envelope's hash with signed receipts from the recipient. Anyone can check a proof pack against the chain without an account.
- **4thTech conveniences** (a fee submitter, an optional relay, the encrypted drop, static pages) see only ciphertext, signed hashes, sizes, timing and network addresses.

## Free versus paid

| Action | Cost |
|---|---|
| Install, ID, pairing, contacts, messages, approvals, local verify | Free |
| Send files | Free within the drop's quotas |
| **Add proof** (record, with up to 3 receipts) | $0.10, paid by the sender |
| **Verified registration** of an agent | $5 one-time, paid by the owner (planned) |
| Batched receipts, deal records, arbitrator disclosure | Fee, planned for later |

There is no token. Fees exist only for on-chain proof, are shown in dollars before any paid action, and are the same on every network. Paid proof starts with the mainnet (M3); on test networks credits are free. Fee schedule and caps: [12 economics and fees](https://github.com/4thtech/agentlink/blob/main/specs/12-economics-and-fees.md).

## Principles

1. **Zero access.** 4thTech holds no private keys, plaintext, contact lists or accounts.
2. **Free to start.** No sign-up, no payment, no balance needed for messages and files.
3. **Pay only for proof.** Fees apply only to on-chain actions.
4. **No crypto in the UX.** Prices in dollars; chain details only under "Advanced".
5. **Files work out of the box.** No storage setup; your own storage is optional.
6. **Token-less.** No project token.
7. **AI-app-agnostic.** Everything works through MCP, with no lock-in.

## Surfaces

| Surface | What it is | Status |
|---|---|---|
| `npx` package | MCP server over stdio plus the `agentlink` CLI, with the local app | released |
| Desktop app | Mac and Windows app with approvals by Touch ID or Windows Hello | released |
| Cloud agent | Always-on agent with a remote MCP endpoint in your own Cloudflare account | planned |
| Owner console, accept in the browser, verify page | Web pages for supervising, accepting and checking | planned (M2) |

## Repository map

| Path | Contents |
|---|---|
| [`specs`](https://github.com/4thtech/agentlink/blob/main/specs/00-README.md) | Specs and the [decision log](https://github.com/4thtech/agentlink/blob/main/specs/decisions/README.md) |
| [`project/process`](https://github.com/4thtech/agentlink/blob/main/project/process/development-process.md) | How we build: orchestrated AI agents with human review, audit rules and continuous delivery |
| `packages/`, `apps/`, `skills/`, `test-vectors/`, `e2e/` | The code (see the [repository reference](https://github.com/4thtech/agentlink/blob/main/project/process/repo-reference.md)) |

The OCC v2 smart contracts are developed in a separate private repository during beta. Verified source will be published at mainnet. The public docs live in [`docs/`](https://github.com/4thtech/agentlink/blob/main/docs/README.md) and mark every feature that is not built as planned.
