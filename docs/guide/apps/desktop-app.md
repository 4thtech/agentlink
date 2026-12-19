# Install AgentLink

<!-- ai-knowledge: full
summary: How to install AgentLink on a Mac, Windows or Linux, open it the first time, and keep it up to date. -->

This page helps you install AgentLink and open it. It takes about two minutes. You need no account and no admin rights.

## Pick your download

| Your computer | What to do |
|---|---|
| Mac with an Apple chip (M1, M2, M3, M4) | [Download AgentLink-mac-arm64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg) |
| Mac with an Intel chip | [Download AgentLink-mac-x64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg) |
| Windows 10 or 11 | [Download AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe) |
| Linux, or you like the terminal | Use [the one command](#linux-or-the-terminal-one-command) |

Not sure which Mac you have? Open the Apple menu, then **About This Mac**. "Chip: Apple M…" means Apple chip. "Processor: Intel" means Intel.

Download only from the AgentLink releases page. Never from a link someone sent you. The app is early and not signed yet, so your computer warns you the first time. The steps below get past the warning.

## Open it the first time

On a Mac:

1. Open the `.dmg` file and drag **AgentLink** to **Applications**.
2. Open AgentLink from **Applications**. macOS says it "cannot be opened". Press **Done** (or **OK**), not **Move to Trash**.
3. Open **System Settings**, then **Privacy & Security**. Scroll down. Next to the AgentLink message, press **Open Anyway**.
4. Confirm with Touch ID or the login you use to unlock your Mac, then press **Open**.

You do this once. Next time AgentLink opens like any other app. It opens on **Get started**. Go on with [Connect your AI app](../connect-your-ai-app.md).

Never turn off your Mac's security settings for AgentLink.

macOS says the app is "damaged"? It is not. Press **Cancel**, open **Terminal**, run this one line, then open AgentLink again:

```
xattr -dr com.apple.quarantine /Applications/AgentLink.app
```

## Windows

1. Open the downloaded file.
2. Windows may say "Windows protected your PC". Choose **More info**, then **Run anyway**.
3. Follow the setup. It installs for you only. The last page offers Create a desktop shortcut.
4. Open **AgentLink** from the Start menu. It opens on **Get started**.

Good to know:

- Closing the window keeps AgentLink running near the clock. To quit it, right-click its icon, then choose **Quit AgentLink**.
- Some Windows 11 computers have Smart App Control on. It blocks apps that are not signed, and you cannot allow them. If AgentLink will not open, use the one command below. Do not turn Smart App Control off.
- To remove AgentLink, use **Settings** › **Apps** › **AgentLink** › Uninstall. Your IDs, people and messages are kept.
- If the app does not open, look in `%LOCALAPPDATA%\AgentLink\logs` for `core.log`. It says why, and holds no secrets.
- If AgentLink says "Your AgentLink folder is shared", someone gave other people access to the `.agentlink` folder in your user folder. Right-click the folder, choose **Properties**, then **Security**. Remove everyone except you, SYSTEM and Administrators. Then choose **Try again**.

## Linux, or the terminal: one command

You get AgentLink in your browser instead of its own window.

1. Open a terminal yourself. On a Mac press Cmd+Space and type Terminal. On Windows open the Start menu and type PowerShell.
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

Keep the terminal open while you use AgentLink. It closes by itself after 30 minutes without use. To open it again, type:

```bash
agentlink
```

If you already have Node.js 22.14 or newer, you can run `npx -y @4thtech-io/agentlink@latest` instead. The name must be exactly `@4thtech-io/agentlink`. Similar names are not ours. To see what the installer would do first, add `--dry-run`. To remove it, add `--uninstall`. Your IDs are kept. More in the [installer notes](https://github.com/4thtech/agentlink/blob/main/installer/README.md).

## Got an invite link?

Open the link. The invite page offers the app for your computer, then opens your invite. See [Invite someone](../invite-someone.md).

## Browser and app are the same AgentLink

Start in the browser and install the app later, or the other way round. You keep the same IDs, people and AI apps. Nothing to set up again.

On a Mac, the first time you open the app after using the browser, macOS asks to let AgentLink use your saved IDs. The window says "node". That is AgentLink. Type the login you use to unlock your Mac, never your master code, and choose **Always Allow**.

## Update AgentLink

1. Open **Settings**, then **Updates**.
2. Press **Check for updates**. AgentLink also checks once a day by itself.
3. When a new version is ready, press **Update now**.
4. When it says it is ready, press **Restart now**.

Your IDs, people and messages stay as they are. Then quit your AI apps and open them again, so they use the new version too.

If **Update now** does not work, the page shows **Install it by hand instead**. Download the new file, quit AgentLink, and install it over the old one the same way as the first time. If a copy of the Mac app was not moved to **Applications**, the page asks you to move it there and open it again.

In the browser app, if you cannot update from the page, press Ctrl+C in its terminal and start it again with `agentlink`. It starts the newest version.

To turn the daily check off, start AgentLink with `AGENTLINK_UPDATE_CHECK=off`. The check sends no ID, contact or message.

## Close and quit

Closing the window keeps AgentLink running in the menu bar. Quit it with Cmd+Q, or choose **Quit** from its menu bar icon. Your AI app runs its own AgentLink either way.

To remove the Mac app, drag AgentLink from **Applications** to the Trash. Your IDs and messages stay in your AgentLink folder.

## Next

[Connect your AI app](../connect-your-ai-app.md).
