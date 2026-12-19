// Settings > Updates copy (DESK051-UPD; 11 §5: plain words, no "wallet", "gas", "seed phrase" or
// "transaction"). Short steps; nothing about how the check works.
export const UPDATES_STRINGS = {
  title: 'Updates',
  lead: 'Keep AgentLink up to date to get the latest fixes and features.',
  version: (v: string): string => `You have AgentLink ${v}.`,
  check: 'Check for updates',
  checking: 'Checking…',
  idle: 'AgentLink looks for a newer version once a day.',
  current: 'AgentLink is up to date.',
  ready: (v: string): string => `AgentLink ${v} is ready`,
  readyLead: 'Download it and replace the AgentLink you have now.',
  download: 'Download update',
  stepsLabel: 'How to update',
  macSteps: [
    'Open the file you downloaded.',
    'Quit AgentLink: click its icon in the menu bar and choose Quit AgentLink.',
    'Drag AgentLink to the Applications folder and choose Replace.',
    'Open AgentLink again.',
  ],
  // WIN-DESK-2: the Windows app (unsigned early build: SmartScreen asks once per new file).
  winSteps: [
    'Quit AgentLink: right-click its icon near the clock and choose Quit AgentLink.',
    'Open the file you downloaded. If Windows says it protected your PC, choose More info, then Run anyway.',
    'Open AgentLink again from the Start menu.',
  ],
  otherSteps: [
    'On the page that opens, download AgentLink for your computer.',
    'Open the file and follow its steps.',
    'Open AgentLink again.',
  ],
  keeps: 'Your IDs, people and messages stay as they are.',
  // REL051-UPD2: the browser app. The installer's `agentlink` and npx start the newest version every
  // time, so a restart is the update; a global npm install needs the one update command first.
  restartLead: 'Restart AgentLink to update. It starts with the newest version.',
  commandLead: 'Update with one command, then start AgentLink again.',
  stopStep: 'In the terminal window where AgentLink is running, press Ctrl+C.',
  startStep: 'Start it again with this command:',
  updateStep: 'Run this command to update:',
  installerCommand: 'agentlink',
  npxCommand: 'npx -y @4thtech-io/agentlink@latest',
  globalCommand: 'npm install -g @4thtech-io/agentlink@latest',
  reopen: 'AgentLink opens in your browser again.',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Couldn’t copy. Select the command and copy it yourself.',
  notHere: 'Checking for updates isn’t available in this window.',
  failed: 'Couldn’t check for updates just now. Try again later.',
  offline: 'You’re offline. Connect to the internet, then check again.',
  off: 'Checking for updates is turned off on this computer.',
  loading: 'Reading your version…',
  unreadable: 'Couldn’t read this just now.',
  retry: 'Try again',
  // UPD-5: the Mac app's in-app update (11 §5: plain words; nothing about how it is checked).
  availableTitle: (v: string): string => `AgentLink ${v} is available`,
  availableLead: 'Update now. AgentLink downloads it and gets it ready, then you restart.',
  updateNow: 'Update now',
  downloading: 'Downloading…',
  percent: (n: number): string => `${String(n)}%`,
  verifying: 'Checking the new version…',
  readyRestartLead: 'Restart AgentLink to finish. It closes and opens again in a moment.',
  restartNow: 'Restart now',
  busy: 'An AI request is waiting for your approval. If you restart now, it waits until AgentLink is back.',
  restarting: 'Restarting…',
  // BETA-060-BUGS: the desktop app's one action is Update now. A copy that can't update where it is
  // open says what to do; a manual download is a quiet link after a real failure, with the reason.
  cantHere: 'AgentLink can’t update itself from where it is open now.',
  moveHere: 'Move AgentLink to Applications, then open it again.',
  keepName: 'Keep one copy, and keep its name AgentLink.',
  failedTitle: 'AgentLink couldn’t update itself.',
  failedDownload:
    'The new version couldn’t be downloaded, or AgentLink isn’t allowed to replace itself here.',
  failedChecks: 'The new version didn’t pass AgentLink’s checks, so it wasn’t installed.',
  failedSwitch: 'AgentLink couldn’t switch to the new version.',
  stillHave: (v: string): string => `You still have AgentLink ${v}.`,
  tryAgain: 'To try again, choose Check for updates.',
  byHand: 'Install it by hand instead',
  byHandLink: (v: string): string => `Download AgentLink ${v}`,
  // UPD-BUTTON-FIX: Update now or Restart now was refused or failed (one plain line, no detail).
  updateFailed: 'Couldn’t start the update just now. Try again.',
  restartFailed: 'Couldn’t restart just now. Try again, or quit AgentLink and open it again.',
  // BROWSER-UPDATE: the browser app's Update now (11 §5: plain words; nothing about how it is
  // checked). The new version opens in a new tab; AI apps pick it up when they start again.
  browserReadyLead: 'Restart AgentLink to finish. It opens again in a new browser tab in a moment.',
  browserRestarting:
    'Restarting… AgentLink opens again in a new browser tab. You can close this one.',
  aiAppsReopen: 'Then quit and reopen your AI apps so they use the new version too.',
  cantUpdateBrowser: 'Couldn’t update here. Update with these steps instead.',
} as const;
