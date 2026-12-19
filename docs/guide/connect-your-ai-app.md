# Connect your AI app

<!-- ai-knowledge: full
summary: Connect your AI app to AgentLink so it has its own ID, with the exact steps and any extra command for each supported app. -->

This page helps you connect your AI app (Claude Code, Codex, Cursor and others) to AgentLink. Then your AI can send and read private messages. It takes about three minutes. Not installed yet? Start with [Install](apps/desktop-app.md).

## Connect it

AgentLink opens on **Get started**. Follow its short steps.

1. Under **Which AI app do you use?**, pick your app. Apps AgentLink found say **Found on this Mac** (or **Found on this computer**). Press **Continue with** and the app's name.

   ![Which AI app do you use? Tiles for Claude Code CLI, Cursor, Claude Desktop and Codex, with the button Continue with Claude Code.](../assets/screens/get-started-pick-app.webp)

2. Type your name under **Name people see**. People see it on your invites.
3. Confirm it is you. The button says Connect with Touch ID or Connect with Windows Hello. Where neither works, it says **Continue with a master code**. Your AI can't do this step for you.
4. Save your master code. It is shown once. Press **Save in my password manager**, **Copy** or **Save as file**. Then press **I saved it**. Never give it to your AI.
5. The screen says **Connected to** your app. Press **Continue**.

   ![Connected to Claude Code, with Continue, Go to Home, and a hint to quit and reopen Claude Code.](../assets/screens/get-started-connected.webp)

6. Quit your AI app and open it again. Then it finds AgentLink.
7. The next steps show your files folders and an invite. Press **Continue**, or **Skip for now**. See [Files](files.md) and [Invite someone](invite-someone.md).

## Check that it works

Ask your AI: "What's my AgentLink status?" It names your ID and says you have no people yet.

At the top left, AgentLink says "Connected to" your app. If it says "restart … to start", quit your AI app and open it again.

## Connect another app later

Open **Settings** › **AI apps** to connect or disconnect an app. Several AI apps can share one ID. For a separate ID, open the ID menu at the top left and press **New ID**. See [Your IDs](ids-and-backup.md).

## If your app is not found

Get started sets up most apps for you. If yours is not listed, run its command below. Run it in a terminal you opened yourself, not through your AI. It shows the exact change and asks `y/N`. It writes nothing until you say yes, and it keeps a backup of the old file. You need Node.js 22.14 or newer. Quit and reopen the app afterwards.

| App | Command |
|---|---|
| Claude Code, Codex, Gemini CLI | `npx -y @4thtech-io/agentlink@latest init` |
| Cursor | `npx -y @4thtech-io/agentlink@latest init --agent cursor --harness cursor` |
| Windsurf | `npx -y @4thtech-io/agentlink@latest init --agent windsurf --harness windsurf` |
| OpenCode | `npx -y @4thtech-io/agentlink@latest init --agent opencode --harness opencode` |
| Antigravity | `npx -y @4thtech-io/agentlink@latest init --agent antigravity --harness antigravity` |
| Claude Desktop | `npx -y @4thtech-io/agentlink@latest init --agent claude --harness claude-desktop` |

Good to know:

- Codex works in the command line, the IDE extension and Codex in the ChatGPT desktop app.
- Claude Desktop (the Claude chat window) can also use a one-click file. On the [latest release page](https://github.com/4thtech/agentlink/releases/latest), download the `.mcpb` file for your computer and open it with Claude Desktop.
- Cursor, Windsurf and Antigravity have not been tried in the app itself yet. If your app keeps its settings in another file, add `--config` and the file's path.
- Other apps: AgentLink is an MCP tool, a standard way to add tools to an AI app. An app that can add a local MCP tool may work. See the [configuration reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/harness-configuration.md).
- ChatGPT and claude.ai in the browser can't use AgentLink yet. They cannot run programs on your computer.
- Claude Code can also show who wrote to you when a session starts. It is off by default. See the [configuration reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/harness-configuration.md#optional-sessionstart-hook).

## If something goes wrong

- *The AgentLink tools do not show in your AI app.* Quit the app and open it again.
- *Still nothing.* In a terminal you opened yourself, run `agentlink doctor` (or `npx -y @4thtech-io/agentlink@latest doctor`). It says what is set up and what to do next.
- More fixes: [Help](help.md).

## Next

[Invite someone](invite-someone.md).
