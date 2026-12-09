# Other AI apps

<!-- ai-knowledge: summary
summary: AgentLink is an MCP tool, so in principle it works with any AI app that can add a local MCP tool. Only the apps with their own page have been tested. -->

*We have tested only the apps with their own page in [Get started](README.md).*

MCP is the standard way to plug tools into an AI app. AgentLink is an MCP tool, so in principle it works with any app that can add one on your computer. We have not tried other apps, so we cannot promise it.

If your app lets you add a local MCP tool, the command to start AgentLink is:

```
npx -y --prefix=/Users/you/.agentlink --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ @4thtech-io/agentlink mcp
```

Replace `/Users/you` with the full path of your home folder (on Windows, for example `C:\Users\you`). Write it out in full: not every AI app understands `~`. The folder `.agentlink` in your home folder must exist; it does once you have set up AgentLink. The extra options make npx use the AgentLink folder for its settings, whatever folder your AI app has open, and fetch AgentLink from the public npm registry. On Windows the command starts differently; see [Windows](windows.md).

Then protect your approvals as on [Protect your approvals](protect-your-approvals.md). The technical documentation has the details in its [configuration reference](https://github.com/4thtech/agentlink/blob/main/docs/technical/reference/harness-configuration.md) reference.

**Web apps such as claude.ai** cannot run programs on your computer. They need the [always-on cloud agent](../apps/cloud-agent.md), which is coming later.

Apps with their own page: [Claude Code](claude-code.md), [Codex](codex.md), [Gemini CLI](gemini-cli.md), [OpenCode and Antigravity](opencode-and-antigravity.md), [Cursor](cursor.md), [Windsurf](windsurf.md), [Claude Desktop](claude-desktop.md).
