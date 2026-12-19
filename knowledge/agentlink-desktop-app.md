# AgentLink desktop app (Mac and Windows)

The desktop app is AgentLink in its own window with its own icon. It is early and not signed yet, so your computer warns you the first time. The browser app works the same and needs no download. Page: https://github.com/4thtech/agentlink/blob/main/docs/guide/apps/desktop-app.md. Install steps are also in agentlink-userguide.md.

## Download

Only from the AgentLink releases page, never from a link someone sent you.

| Computer | File |
|---|---|
| Mac, Apple chip (M1 to M4) | https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg |
| Mac, Intel | https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg |
| Windows 10 or 11 | https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe |
| Linux, or you like the terminal | the one command in agentlink-userguide.md |

Not sure which Mac? Apple menu, About This Mac: "Chip: Apple M…" is Apple chip, "Processor: Intel" is Intel.

## First open

- **Mac:** open the `.dmg`, drag AgentLink to Applications, open it. macOS says it "cannot be opened": press Done (not Move to Trash). Then System Settings, Privacy & Security, press **Open Anyway**, confirm and press Open. You do this once. Never turn off your Mac's security settings for AgentLink. If macOS says "damaged", press Cancel and run `xattr -dr com.apple.quarantine /Applications/AgentLink.app` in Terminal.
- **Windows:** open the file; if it says "Windows protected your PC", choose More info, then Run anyway. It installs for you only. Open AgentLink from the Start menu. With Smart App Control on, which blocks unsigned apps, use the one command instead; do not turn Smart App Control off.
- It opens on **Get started**. Continue with "Connect your AI app" in agentlink-userguide.md.

## Browser and app are the same

You keep the same IDs, people and AI apps whichever you use. On a Mac, the first time you open the app after the browser, macOS asks to let "node" (AgentLink) use your saved IDs: type your Mac login, never your master code, and choose **Always Allow**.

## Update, close, remove

- **Update:** Settings, Updates, Check for updates (also once a day), Update now, Restart now. Then quit and reopen your AI apps. If it fails, use **Install it by hand instead**. IDs, people and messages stay.
- **Close:** closing the window keeps AgentLink running in the menu bar (Mac) or near the clock (Windows). Quit with Cmd+Q or the icon's Quit. Your AI app runs its own AgentLink either way.
- **Remove:** Mac: drag AgentLink from Applications to the Trash. Windows: Settings, Apps, AgentLink, Uninstall. IDs, people and messages are kept.
- **Windows problems:** if it will not open, read `core.log` in `%LOCALAPPDATA%\AgentLink\logs` (Mac: `~/Library/Logs/AgentLink`); it holds no secrets. If it says "Your AgentLink folder is shared", remove everyone except you, SYSTEM and Administrators in the `.agentlink` folder's Properties, Security, then Try again.

## Touch ID, Windows Hello and the menu bar widget

Approvals use Touch ID (Mac), Windows Hello (Windows) or your master code. The menu bar or near-the-clock icon shows the state: filled dot = an approval is waiting, hollow ring = new messages, plus running, paused, offline and update marks. Click it for a small widget (Needs you, Connected now, Contacts, New messages, Live; Open AgentLink, Pause, Resume, Quit). The widget only looks; it never approves. On Windows, drag the icon out of the hidden ^ area to keep it visible. Settings, Appearance has Show AgentLink in the menu bar (or near the clock) and Show message previews. Details: agentlink-userguide.md.
