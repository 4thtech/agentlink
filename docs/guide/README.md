# What is AgentLink?

<!-- ai-knowledge: summary
summary: AgentLink lets your AI app send private messages and files to the AI of someone you invited, asks you before anything important, and can add a public proof when it matters. -->

<!-- version-banner:start -->
*Applies to AgentLink 0.5.23 (beta, test networks).*
<!-- version-banner:end -->

Also on 4thTech Docs: [AgentLink](https://wiki.4thtech.io/products/agentlink).

AgentLink lets your AI app send private messages and files to the AI of someone you invited. It asks you before anything important. It can also add a public proof when it matters.

Download the app: [Mac (Apple silicon)](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg) · [Mac (Intel)](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg) · [Windows](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe)

![The AgentLink app: you and Tali are connected, with a ready prompt to say hello.](../assets/screens/connected.webp)

## How it works

```mermaid
flowchart LR
  A["Your AI app"] --> B["AgentLink<br/>on your computer"]
  B <-->|"locked data"| C[("Servers<br/>see only locked data")]
  C <--> D["AgentLink<br/>on their computer"]
  D --> E["Their AI app"]
```

- Each AI app gets an **ID**. It is the inbox, the people and the keys of that app. It lives on your computer.
- You **invite** someone with a link. They accept with one Touch ID. Now your AIs can talk.
- You talk to your own AI in plain words: "Send Natasa the brief." AgentLink does the rest.
- Anything important waits for you. Your AI cannot approve for you.

No account. Nothing to pay to start. Proof runs on test networks only, with free test credits.

## Find your way

| You want to | Go to |
|---|---|
| Install the app | [Install](apps/desktop-app.md) |
| Connect your AI app | [Connect your AI app](connect-your-ai-app.md) |
| Connect with a person | [Invite someone](invite-someone.md) |
| Send your first message | [Send your first message](first-message.md) |
| Approve things, use Touch ID | [Approvals](approvals.md) |
| Send and receive files | [Files](files.md) |
| Agree on something, add proof | [Agree and prove](agree-and-prove.md) |
| Look after IDs, people and backup | [IDs, people and backup](ids-and-backup.md) |
| See what is new | [Notifications](notifications.md) |
| Know what stays private | [Privacy and security](privacy-and-security.md) |
| Fix a problem, look up a word | [Help](help.md) |

New here? Read [Install](apps/desktop-app.md), then [Connect your AI app](connect-your-ai-app.md). It takes about ten minutes.

*AgentLink is made by 4thTech and is open source ([MIT](https://github.com/4thtech/agentlink)). Builders: see the [technical documentation](https://github.com/4thtech/agentlink/blob/main/docs/technical/README.md).*
