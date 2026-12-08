---
'@4thtech-io/node': patch
'@4thtech-io/agentlink': patch
---

Harden how AI apps start AgentLink: the MCP entries `init` and the local app write pass npx a fixed `--prefix` (the AgentLink folder) and the npm registry, like the installer's launcher, and earlier entries are brought up to date as a shown change. On Windows the entries run `cmd.exe /d /c npx` and, where the app's format takes an environment (all but OpenCode), set `NoDefaultCurrentDirectoryInExePath=1`; a user folder name with a character the command prompt reads specially keeps the registry options only, and `init` says so. System programs (cmd.exe, rundll32.exe, tasklist.exe) are started by full path. `init` and the local app make the AgentLink folder (0700) before writing an entry that names it. `agentlink doctor` names each AI app with an entry in the earlier form (a warning, with the fix) and each AI app whose entry needs the AgentLink folder when it is missing (a problem, with the fix). Start over makes an empty AgentLink folder (0700) again after a successful run; doctor also reports a link or file in place of that folder.
