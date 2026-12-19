# Desktop app (Mac and Windows)

<!-- ai-knowledge: summary
summary: The desktop app for Mac and Windows: which file to download, how to get it, how to open it the first time, Windows notes, and how the browser and app versions relate. -->

*These are early, unsigned builds, meant for people who are happy to try them first. The app is the main way on a Mac and on [Windows](#windows). Linux has no app yet: use the [one command](../get-started/start-fast.md) there.*

## Which file do I download?

| Your computer | Download this |
|---|---|
| Mac with Apple chip (M1, M2, M3, M4) | **[AgentLink-mac-arm64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-arm64.dmg)** |
| Mac with Intel chip | **[AgentLink-mac-x64.dmg](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-mac-x64.dmg)** |
| Windows 10 or 11 (early build) | **[AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe)**, see [Windows](#windows) |
| Linux, or Windows without the app | No app to download: use the [one command](../get-started/start-fast.md) |

Not sure which Mac? Click the Apple menu (top left of your screen), then **About This Mac**. "Chip: Apple M…" means Apple chip; "Processor: Intel" means Intel. In the file names, **arm64 = Apple chip** and **x64 = Intel**.

The release page also lists other files (`.mcpb`, `SHA256SUMS`). They are for AI-app extensions and checks; you don't need them.

The AgentLink desktop app is the local app in its own window, with its own icon. It does everything [the local app](../local-app/README.md) does in your browser, with the same IDs, contacts, messages and approvals, and the Touch ID sheet shows the AgentLink name and icon.

{% hint style="warning" %}
**Early build.** The app is not signed by Apple yet, so your Mac warns you the first time you open it. That does not mean something is wrong with the file; it means Apple has not checked the app. The steps below get past that warning for this one app. Never turn off your Mac's security settings to do it. Download it only from the AgentLink Releases page, never from a link someone sent you.
{% endhint %}

## Get it

1. Download the file for your Mac from the table above. Newer versions are always on the [latest release](https://github.com/4thtech/agentlink/releases/latest) page, under **Assets**.
2. Check the file if you like: the release has a `SHA256SUMS-desktop-app.txt` with the fingerprint of each download.

## Open it the first time

The app is not signed by Apple yet, so macOS blocks it the first time. These four steps get past that, once:

1. **Open the `.dmg`** and drag **AgentLink** to **Applications**. Run it from there, not from inside the `.dmg` window or from Downloads. The `.dmg` also holds a short **Read me first** with these steps.
2. **Open AgentLink from Applications.** macOS blocks it: it says AgentLink "cannot be opened" or that it "could not verify" it. Press **Done** (or **OK**), not **Move to Trash**.
3. **Allow it once:** open **System Settings** › **Privacy & Security**, scroll down, and next to the message that AgentLink was blocked press **Open Anyway**. Confirm when your Mac asks (Touch ID, or what you type to unlock your Mac), then press **Open**.
   - **macOS 13 or 14:** you can instead hold **Control** and click AgentLink in Applications (or right-click it), choose **Open**, then press **Open** in the message. If there is no **Open** button, use the System Settings way above.
4. **You only do this once.** From then on it opens like any other app, on **Get started** the first time.

**Why step 3?** AgentLink isn't signed with an Apple Developer ID yet; this is normal for early apps. It does not mean something is wrong with the file. Never turn off your Mac's security settings for it.

### If macOS says the app is damaged

On some Macs the message says "AgentLink.app is damaged and can't be opened" and offers only to move it to the Trash. The app is not damaged; macOS says this about some apps that are not signed by Apple. Press **Cancel**, open **Terminal** and run this one line, then open AgentLink again:

```
xattr -dr com.apple.quarantine /Applications/AgentLink.app
```

That command only removes the "downloaded from the internet" mark from this one app. Use it only for the "damaged" message; for the usual warning, the steps above are enough.

## Windows

There is an **early Windows app** for Windows 10 and 11 (64-bit; it also runs on Windows on Arm). It is the main way on Windows: no Node.js and no terminal needed. It is not signed yet. If it can't run on your computer (for example, Smart App Control blocks it), or you prefer the browser, one command installs AgentLink and opens it there, see [Windows](../get-started/windows.md).

1. **Download** [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe). It is also on the [latest release](https://github.com/4thtech/agentlink/releases/latest) under **Assets**, with its fingerprint in `SHA256SUMS-desktop-app.txt` (check it with `certutil -hashfile AgentLink-win-x64-setup.exe SHA256` if you like).
2. **Open the file.** Windows may say "Windows protected your PC". That is SmartScreen: it shows for files few people have downloaded yet. Choose **More info**, then **Run anyway**. You only do this once per download.
3. The setup installs AgentLink for you only (no administrator rights) and adds it to the Start menu. Its last page offers **Create a desktop shortcut**, ticked by default (new in 0.5.5); untick it if you don't want one. Uninstalling removes the shortcut. Open **AgentLink** from the Start menu (or the shortcut).

**Smart App Control.** On some Windows 11 computers Smart App Control is on, and it blocks apps that are not signed, with no way to allow them. If AgentLink does not open and Windows says Smart App Control blocked it, use the browser app (the one command) instead. Never turn Smart App Control off for AgentLink.

**Good to know on Windows:**
- Closing the window keeps AgentLink running near the clock (the system tray). Quit it there: right-click its icon, then **Quit AgentLink**.
- **Updating:** Settings › **Updates** shows when a newer version is out. From 0.5.16 the Windows app updates itself: **Update now**, a progress bar, then **Restart now**; AgentLink closes, installs the new version and opens again (it takes up to a minute). If you use the Windows app 0.5.14 or 0.5.15, in-app updates did not work for you, so download 0.5.16 once by hand from [AgentLink-win-x64-setup.exe](https://github.com/4thtech/agentlink/releases/latest/download/AgentLink-win-x64-setup.exe): quit AgentLink (right-click its icon near the clock, then **Quit AgentLink**), open the file (if Windows says it protected your PC, choose **More info**, then **Run anyway**), then open AgentLink again. After that, updates install from inside the app, and 0.5.17 is the first release you can install that way from 0.5.16. The **Download the new version** box appears only when a check fails or this install can't update itself, not while AgentLink is checking. If anything goes wrong, your current version keeps working and the page says why, with the setup file under **Install it by hand instead**. Before 0.5.16, or for a copy that was not installed with the AgentLink setup, the page links the new setup file: quit AgentLink, open the file, and open AgentLink again. Your IDs, contacts, messages and desktop shortcut stay.
- If AgentLink is running when you install a new version or remove it, the setup asks you to quit it first.
- **Your AgentLink folder** (`.agentlink` in your user folder) must be yours alone. Windows gives a folder there to you, SYSTEM and Administrators, and AgentLink accepts exactly that. If someone gave other people access to it (for example Everyone or Users), AgentLink does not start and says "Your AgentLink folder is shared": right-click the folder, **Properties**, **Security**, remove everyone except you, SYSTEM and Administrators, then choose **Try again**.
- **Remove it** in **Settings** › **Apps** › **AgentLink** › **Uninstall**. Your IDs, contacts and messages are kept.
- **Windows Hello** for approvals works in the app the way Touch ID does on a Mac (new in 0.5.5): turn it on under **Settings** › **Windows Hello & master code**. The prompt opens in front of the AgentLink window. If your PC has no Windows Hello PIN, the app says: "Windows Hello isn't set up on this computer. To use it, open Settings, then Accounts, then Sign-in options, and set up a PIN (Windows Hello). Then come back here. For now, use your master code." Your master code always works. A PC without the security chip Windows Hello needs says so and uses the master code.
- **If the app does not open:** `core.log` is in `%LOCALAPPDATA%\AgentLink\logs` (on a Mac, `~/Library/Logs/AgentLink`). Since 0.5.5 it says why the app could not open: a fixed reason and error code, never keys, codes, links or message content.
- If AgentLink can't check who can open its data folder, it says so in a notice you can close, with how to check it yourself; the app keeps working.

## One AgentLink, browser or app

*New in 0.5.5.* The browser app and the desktop app are the same AgentLink on your computer, with the same IDs, contacts, messages and folders.

**Browser first, app later.** Start in your browser (`npx -y @4thtech-io/agentlink@latest`), then install and open the desktop app. It continues where you left off: no new setup, the same IDs, and your AI apps stay connected. The window of the browser app says "AgentLink moved to the AgentLink app. Everything is there: your IDs, contacts and AI apps. You can close this window." The browser app and the desktop app never run side by side by accident.

- **On a Mac,** your IDs are saved in the keychain, so the first time macOS asks to let AgentLink use them. A note first says: "macOS will ask to let AgentLink use your saved IDs." The macOS window says "node": that is AgentLink. Enter what you use to unlock your Mac, your Mac login (never your master code), and choose **Always Allow**, so it does not ask again. It asks once for each saved ID, so with several IDs you may see it a few times.
- **In the app,** approvals use your master code until you turn on Touch ID or Windows Hello: **Turn on Touch ID** (or **Turn on Windows Hello**) is on Home and Approvals. The app never asks for a browser passkey it can't use.
- **Connecting an AI app** from the desktop app works on a computer with no Node.js.

**App first, browser later.** If you run `npx -y @4thtech-io/agentlink@latest` while the app is open, the window says "AgentLink is open in the AgentLink app. Its window is in front now." and the app comes to the front; no second copy starts.

## The menu bar widget

New in 0.5.9: the AgentLink icon in your menu bar (Mac) or near the clock (Windows) shows whether AgentLink is running, whether you have unread messages or an approval waiting, and opens a small read-only widget with the latest. See [The menu bar widget](menu-bar-widget.md). You can turn the icon off in Settings › Appearance.

## Closing and quitting

Closing the window keeps AgentLink running in the menu bar; it comes back when you click its menu-bar or Dock icon, or when it has a page to show you. Quit it with Cmd+Q, or with **Quit** in the menu you get by right-clicking its menu-bar icon. On Windows, if you have turned the icon off, closing the window quits AgentLink. Your AI app runs its own AgentLink either way.

## Updating

Open **Settings**, then **Updates** (the same page as in the browser app, see [Updates](../local-app/updates.md)). It shows the version you have and a **Check for updates** button. The app checks once a day by itself, and when you press the button (at most once a minute), and only says something on this page.

When a newer version is out, the page says so and offers **Update now** (below). To install a version by hand instead (an older app, or after a failed update):

1. Download the `.dmg` for your Mac (Apple chip or Intel) from the [Releases page](https://github.com/4thtech/agentlink/releases), or with the link under **Install it by hand instead** after a failed update.
2. Open the file you downloaded.
3. Quit AgentLink: click its icon in the menu bar and choose **Quit AgentLink**.
4. Drag **AgentLink** to **Applications** and choose **Replace**.
5. Open AgentLink again. The first time, macOS may ask you to allow it again, as in [Open it the first time](#open-it-the-first-time).

If you open the new version while the old one is still running, AgentLink says an older AgentLink is still open and offers to quit it for you.

Your IDs, people and messages stay as they are: they live in your AgentLink folder, not in the app.

**What the check sends.** The app asks GitHub which AgentLink release is the newest, and nothing else. GitHub sees your IP, as any website you visit does, and the name "AgentLink-Desktop"; no ID, contact, message or version number is sent. The app downloads and installs nothing by itself, and offline it doesn't check.

**Turning it off.** Start the app with the setting `AGENTLINK_UPDATE_CHECK=off` (for example, an administrator can set it for a computer with `launchctl setenv AGENTLINK_UPDATE_CHECK off`, then reopen AgentLink). Settings › Updates then says checking is turned off, and the app never asks GitHub.

You can always get a newer version by hand too: download the new `.dmg` from the [Releases page](https://github.com/4thtech/agentlink/releases) and drag it over the old one in Applications.

**Update now (0.5.6).** A Mac app on 0.5.6 or newer can update itself on a click, with no download and no dragging, when the release carries a signed update. If you have 0.5.5 or older, install 0.5.6 or newer by hand once, as above; after that it is one click. Settings › Updates shows:

1. **AgentLink 0.5.5 is available** (for example) and an **Update now** button.
2. **Downloading…** with a progress bar and the percentage, then **Checking the new version…**: the app checks that the new version is the one AgentLink published before it changes anything.
3. **AgentLink 0.5.5 is ready** and a **Restart now** button. Nothing changes until you press it. If a request from your AI is waiting for your approval, the page says so first: it waits until AgentLink is back.
4. **Restarting…**: AgentLink closes and opens again with the new version. If the new version does not start, the one you had comes back by itself.

If AgentLink can't update itself from where it is open, the page says **Move AgentLink to Applications, then open it again.** If an update fails, the page says why; choose **Check for updates** to try again, or open **Install it by hand instead** for the download link and the steps above.

## Choosing your folders (0.5.8)

In the app, **Add folder…** (the folders your AI may send from) and **Change…** (where received files are saved) open the normal Finder or Explorer window, so you don't type paths. A folder you pick is checked and confirmed like any other change. See [Files](../local-app/files.md).

## Touch ID

Turning on Touch ID in the desktop app is guided: open **Settings**, then **Touch ID & master code**, and press **Use Touch ID for approvals**. Type your master code once, then touch the sensor. **Test Touch ID** on the same page checks that it works. If you cancel or the touch fails, it goes back to off with a plain message, and your master code keeps working.

## Removing it

Drag AgentLink from Applications to the Trash. Your IDs and messages stay in your AgentLink folder until you delete that folder.

## Good to know

- Your master code and recovery kit work the same as in the browser. See [Your master code and recovery kit](../local-app/first-run.md).
- Your data stays on your computer, exactly as with the browser version. See [What leaves your computer](../privacy-and-security.md).
- Not using the desktop app is fine: `npx -y @4thtech-io/agentlink@latest` still opens the app in your browser.
- The always-on cloud agent is a different thing and is [not available yet](cloud-agent.md).
- If a step here does not match what you see, open an issue at `https://github.com/4thtech/agentlink/issues`. Do not include your master code or any invite link.
