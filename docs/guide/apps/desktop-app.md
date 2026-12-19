# Install AgentLink

<!-- ai-knowledge: full
summary: How to install AgentLink on a Mac, Windows or Linux, open it the first time, and keep it up to date. -->

This page helps you install AgentLink and open it. It takes about two minutes. You need no account and no admin rights.

## Pick your download

| Your computer | Download |
|---|---|
| Mac with an Apple chip (M1, M2, M3, M4) | [AgentLink-mac-arm64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg) |
| Mac with an Intel chip | [AgentLink-mac-x64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg) |
| Windows 10 or 11 | [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe) |
| Linux | Use [one command](#linux-or-the-terminal-one-command) |

Not sure which Mac you have? Open the Apple menu, then **About This Mac**. "Chip: Apple M…" means Apple chip. "Processor: Intel" means Intel.

Download only from this page or the AgentLink releases page. The app is early and not signed yet. So your computer warns you the first time. The steps below get you past the warning once.

## Open it the first time

On a Mac:

1. Open the `.dmg` file. Drag **AgentLink** to **Applications**.
2. Open AgentLink from **Applications**. macOS says it cannot be opened. Press **Done**, not **Move to Trash**.
3. Open **System Settings**, then **Privacy & Security**. Scroll down. Press **Open Anyway** next to the AgentLink line.
4. Confirm with Touch ID or your Mac login. Then press **Open**.

AgentLink opens on **Get started**. Next time it opens like any other app. Go on with [Connect your AI app](../connect-your-ai-app.md).

## Windows

1. Open the downloaded file.
2. Windows may say "Windows protected your PC". Choose **More info**, then **Run anyway**.
3. Follow the setup. The last page offers Create a desktop shortcut.
4. Open **AgentLink** from the Start menu. It opens on **Get started**.

## Linux, or the terminal: one command

This gives you AgentLink in your browser instead of its own window. It works on a Mac and on Windows too.

1. Open a terminal yourself. On Windows, open PowerShell.
2. Paste one line and press Return.

   Mac or Linux:

   ```bash
   curl -fsSL https://agentlink.4thtech.io/install.sh | sh
   ```

   Windows PowerShell:

   ```powershell
   irm https://agentlink.4thtech.io/install.ps1 | iex
   ```

3. Your browser opens AgentLink on **Get started**.

Keep the terminal open while you use it. After 30 minutes without use, AgentLink closes. Type `agentlink` to open it again. More options are in the [installer notes](https://github.com/4thtech/agentlink/blob/main/installer/README.md).

Browser and app are the same AgentLink. You can switch later and keep your IDs and people.

## Got an invite link?

Open the link. The invite page helps you install AgentLink, then opens your invite. See [Invite someone](../invite-someone.md).

## Update AgentLink

1. Open **Settings**, then **Updates**. AgentLink also checks once a day by itself.
2. Press **Check for updates**.
3. When a new version is ready, press **Update now**.
4. When it is ready, press **Restart now**.

Your IDs, people and messages stay as they are. Then quit your AI apps and open them again, so they use the new version too.

## Close and remove

Closing the window keeps AgentLink running. Its icon stays in the menu bar (Mac) or near the clock (Windows). To quit, click the icon and choose **Quit AgentLink**. On Windows, right-click it.

To remove the app, drag it to the Trash (Mac), or use Windows **Settings** › **Apps**. Your IDs and messages stay on your computer.

## If something goes wrong

- *macOS says the app is "damaged".* It is not. Press **Cancel**. Open **Terminal**, run this line, then open AgentLink again:

  ```
  xattr -dr com.apple.quarantine /Applications/AgentLink.app
  ```

- *Your Mac asks to let AgentLink use your saved IDs (the window may say "node").* That is AgentLink. Type your Mac login, never your master code. Choose **Always Allow**.
- *Windows will not open it because of Smart App Control.* You cannot allow it there. Use the [one command](#linux-or-the-terminal-one-command) instead. Do not turn Smart App Control off.
- *AgentLink says "Your AgentLink folder is shared".* Other people on this PC can open the `.agentlink` folder in your user folder. Right-click it, choose **Properties**, then **Security**. Remove everyone except you, SYSTEM and Administrators. Then choose **Try again**.
- *The app does not start.* Its log says why and holds no secrets: `core.log` in `~/Library/Logs/AgentLink` (Mac) or `%LOCALAPPDATA%\AgentLink\logs` (Windows).
- *Update now does not work.* The page shows **Install it by hand instead**. Download the file, quit AgentLink, and install it over the old one. If the page asks, move AgentLink to **Applications** first.
- Never turn off your computer's security settings for AgentLink.

More fixes: [Help](../help.md).

## Next

[Connect your AI app](../connect-your-ai-app.md).
