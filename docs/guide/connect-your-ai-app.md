# Connect your AI app

<!-- ai-knowledge: full
summary: Connect your AI app to AgentLink so it has its own ID, with the exact steps and any extra command for each supported app. -->

This page helps you connect your AI app so it can send and read private messages. It takes about three minutes. Not installed yet? Start with [Install](apps/desktop-app.md).

## Connect it

AgentLink opens on **Get started**. It has a few short steps.

1. Under **Which AI app do you use?**, pick your app. Apps AgentLink found say **Found on this Mac** (or **Found on this computer**). Press **Continue with** and its name.

   ![Which AI app do you use? Tiles for Claude Code CLI, Cursor, Claude Desktop and Codex, with the button Continue with Claude Code.](../assets/screens/get-started-pick-app.webp)

2. Type your name under **Name people see**. People see it on your invites. Then press **Continue with a master code**. If your computer supports it, the button says Connect with Touch ID or Connect with Windows Hello instead.
3. Save your master code. It is shown once. Press **Save in my password manager**, **Copy** or **Save as file**, then press **I saved it**. Never give it to your AI. See [Approvals](approvals.md).
4. Press **Continue**. The screen says **Connected to** your app.

   ![Connected to Claude Code. Buttons Continue and Go to Home, and a hint to quit and reopen Claude Code.](../assets/screens/get-started-connected.webp)

5. Quit your AI app and open it again. It then finds AgentLink. Until you do, the app shows Connected · restart {app} to start.
6. The next step shows your Send and Inbox folders. Press **Continue** or **Skip for now**. Then you can invite someone, or press **Skip for now**. See [Files](files.md) and [Invite someone](invite-someone.md).

Your AI can't do step 2 for you. Only you can confirm it.

## Check that it works

Ask your AI: "What's my AgentLink status?" A good answer names your ID and says you have no people or messages yet. In AgentLink, your app shows Ready in {app}.

## Connect another app later

Open **Settings** › **AI apps**. You can connect or disconnect an app there. Each AI app gets its own ID, or you can let several share one. To add a new ID, use the ID menu at the top left, then **New ID**.

## Your app

Most apps are found and set up by Get started. If yours is not found, use the line for it. Run it in a terminal you opened yourself, not through your AI. It shows the exact change, asks `y/N`, and writes nothing until you say yes. It keeps a backup of your old settings file. You need Node.js 22.14 or newer (check with `node --version`). Quit and reopen the app afterwards.

### Claude Code

```bash
npx -y @4thtech-io/agentlink@latest init
```

This adds one entry named `agentlink` to `~/.claude.json`. You can also ask Claude Code: "Install AgentLink for me. Run `npx -y @4thtech-io/agentlink@latest init`, show me the exact change, and apply it only after I confirm."

### Codex

Works in the Codex command line, the IDE extension and Codex in the ChatGPT desktop app.

```bash
npx -y @4thtech-io/agentlink@latest init
```

This adds an `[mcp_servers.agentlink]` section to the end of `~/.codex/config.toml`. Nothing else in the file changes.

### Gemini CLI

```bash
npx -y @4thtech-io/agentlink@latest init
```

This adds one entry named `agentlink` to `~/.gemini/settings.json`.

### OpenCode and Antigravity

```bash
npx -y @4thtech-io/agentlink@latest init --agent opencode --harness opencode
npx -y @4thtech-io/agentlink@latest init --agent antigravity --harness antigravity
```

Antigravity has not been tried in the app itself yet. If it keeps its settings somewhere else, add `--config <path to the file>`.

### Cursor

```bash
npx -y @4thtech-io/agentlink@latest init --agent cursor --harness cursor
```

This adds one entry named `agentlink` to `~/.cursor/mcp.json`. It has not been tried in the app itself yet.

### Windsurf

```bash
npx -y @4thtech-io/agentlink@latest init --agent windsurf --harness windsurf
```

This adds one entry named `agentlink` to `~/.config/devin/mcp_config.json` (on Windows, `AppData/Roaming/devin/mcp_config.json` in your user folder). For an older Windsurf that uses `~/.codeium/windsurf/mcp_config.json`, add `--config <path to the file>`. It has not been tried in the app itself yet.

### Claude Desktop

Claude Desktop is the Claude chat window. It is a different app from Claude Code. Pick one way:

- One-click file. Open the [latest release page](https://github.com/4thtech/agentlink/releases/latest). Under Assets, download the `.mcpb` file for your computer (`darwin-arm64` for an Apple chip, `darwin-x64` for Intel, `win32-x64` for Windows). Open it with Claude Desktop and follow the prompts. On Windows it may show a warning, because 4thTech signs it with its own certificate.
- **Command.**

  ```bash
  npx -y @4thtech-io/agentlink@latest init --agent claude --harness claude-desktop
  ```

### Other AI apps

AgentLink is an MCP tool: a standard way to add tools to an AI app. If your app can add a local MCP tool, it may work. We only tested the apps above. The command that starts AgentLink is:

```
npx -y --prefix=/Users/you/.agentlink --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ @4thtech-io/agentlink mcp
```

Replace `/Users/you` with the full path of your home folder (on Windows, for example `C:\Users\you`). Write it in full, because some apps do not understand `~`. The details are in the [configuration reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/harness-configuration.md).

### ChatGPT and claude.ai

Not yet. Web apps cannot run programs on your computer. They need the always-on cloud agent, which is not released. If you use Codex in the ChatGPT desktop app, use the Codex steps above.

## Advanced: a start-of-session note in Claude Code

Claude Code can tell you at the start of each session who wrote to you. It shows counts and names only, never message text. It is off until you turn it on. First install AgentLink on this computer, so it runs a fixed copy:

```
npm install -g @4thtech-io/agentlink
npx -y @4thtech-io/agentlink@latest init --hook
```

AgentLink shows the change to `~/.claude/settings.json` and writes it only after you confirm. The hook it adds looks like this. It calls the installed program by its full path, never `npx`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume",
        "hooks": [
          {
            "type": "command",
            "command": "\"<absolute path to node>\" \"<absolute path to the installed agentlink.js>\" status --brief",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

To turn it off, delete the AgentLink item under `SessionStart` in that file, then restart Claude Code. Other apps do not have this note yet. Run `npx -y @4thtech-io/agentlink@latest status --brief` to see the same counts.

## If it does not work

Run `agentlink doctor`. It says what is set up and what to do next. More in [Help](help.md).

## Next

[Invite someone](invite-someone.md).
