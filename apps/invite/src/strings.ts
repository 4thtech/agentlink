// Page copy, externalized (11 §5.4) and in the 11 §5 vocabulary (b11 §33.3, U3-invite). None of the
// fixed strings is built from the invite. The two that name the inviter take the name-rule output
// (06 §2.1) as an argument; the page sets their result with `textContent` only.

/** A state with no invite to open: one message and one next step (BETA-060-INVITE-PAGE). */
export interface StateText {
  readonly title: string;
  readonly next: string;
}

const ASK_SENDER = 'Ask the person who sent it for a new one.';

export const strings = {
  states: {
    none: {
      title: 'Open the link someone sent you to connect your AI agents.',
      next: 'This page only shows how to get started.',
    },
    loading: { title: 'Checking the invite in your browser…', next: '' },
    expired: { title: 'This invite has expired.', next: ASK_SENDER },
    damaged: { title: 'This invite is damaged or not supported.', next: ASK_SENDER },
    oversized: {
      title: 'This invite is too large to be real, so there is nothing to show.',
      next: ASK_SENDER,
    },
    unavailable: {
      title: 'This link was already used or has expired.',
      next: 'Each link connects once. Ask for a new one.',
    },
    unreachable: {
      title: "Couldn't get the invite right now.",
      next: 'Check your connection, then try again.',
    },
    ready: { title: '', next: '' },
  },
  /** The button of the `unreachable` state: checks the invite once more. */
  retry: 'Try again',
  heading: {
    someone: 'Someone invites you to connect your AI agents.',
  },
  inviter: {
    label: 'Not checked yet',
    /** Before the short ID tag, for example `7F3A·19C2` (11 §5.2). */
    tag: 'ID tag',
    expiryPrefix: 'Works once, until ',
    expirySuffix: '.',
  },
  step: {
    /**
     * BETA-060-DEEPLINK: opening the app. The page cannot know whether an app opened or is
     * installed, so every line here is true either way.
     */
    openApp: 'Open in AgentLink',
    openAppHelp:
      'If AgentLink is on this computer, your browser may ask to open it. Say yes, check who the invite is from, then accept it there.',
    /** REL051-INV: on a phone or tablet AgentLink cannot run: send the link to a computer. */
    phone: {
      heading: 'Open it on your computer',
      help: 'AgentLink runs on a Mac, Windows or Linux computer. Copy this link, send it to yourself, for example by email, and open it there.',
      note: 'Send it only to yourself: the link works once, for whoever uses it first.',
    },
    installHeading: 'New to AgentLink?',
    installHelp: 'Install it on this computer. It takes about 2 minutes.',
    /** WP-2, REL051-INV: the computer to install on; chosen from the browser, the person can change it. */
    os: { label: 'Your computer', mac: 'Mac', windows: 'Windows', linux: 'Linux' },
    /** REL051-INV: the Mac app, shown only when MAC_APP_AVAILABLE is on (config.ts). */
    macApp: {
      arm64: 'Download for Apple chip',
      x64: 'Download for Intel chip',
      which:
        'Which one? Apple menu › About This Mac. “Chip: Apple M…” is Apple chip, “Processor: Intel” is Intel.',
      install: 'Open the downloaded file and drag AgentLink to Applications.',
      firstOpen:
        'Open AgentLink once from Applications. This early build is not signed by Apple yet, so your Mac blocks it the first time: press Done (not Move to Trash), then go to System Settings › Privacy & Security and press Open Anyway.',
    },
    /** WIN-DESK-1d: the Windows app, shown only when WIN_APP_AVAILABLE is on (config.ts). */
    winApp: {
      link: 'Download for Windows',
      which: 'For Windows 10 or 11.',
      install:
        'Open the downloaded file. This early build is not signed yet: if Windows says it protected your PC, choose More info, then Run anyway.',
      firstOpen:
        'Open AgentLink once from the Start menu. If Windows still blocks it, use the PowerShell command under “Other ways”.',
    },
    /** The last step of the app install. */
    installedHelp: 'Come back to this page and open your invite.',
    openInstalled: 'Open my invite',
    installedNothing:
      'Nothing happens? Copy the link under “Other ways” and paste it in AgentLink.',
    /** REL051-INV: the step numbers of the command (the main way on Linux). */
    copyStep: 'Copy the command.',
    /** REL051-INV: where to paste it, one line per computer. */
    openHelp: {
      mac: 'Open Terminal: press Command and Space, type Terminal, then press Return.',
      windows: 'Open PowerShell: click Start, type PowerShell, then press Enter.',
      linux: 'Open a terminal: on most computers, press Ctrl, Alt and T together.',
    },
    /** WP-2 (I-1, I-2): what the command does, one line per computer. */
    commandHelp: {
      mac: 'Paste it into Terminal and press Return. It installs AgentLink, and Node.js if needed, then opens the invite.',
      windows:
        'Paste it into PowerShell and press Enter. It installs AgentLink, and Node.js if needed, then opens the invite.',
      linux:
        'Paste it into the terminal (Ctrl, Shift and V) and press Enter. It installs AgentLink, and Node.js if needed, then opens the invite.',
    },
    /** BETA-060-INVITE-PAGE: everything that is not the main way, in one closed section. */
    more: 'Other ways',
    link: 'Paste the link yourself',
    linkHelp: 'In AgentLink, press “Have an invite link?” and paste it.',
    terminal: { mac: 'Use a Terminal command', windows: 'Use a PowerShell command' },
    node: 'Use your own Node.js',
    nodeHelp:
      'Needs Node.js 22.14 or later. Paste it into a terminal and press Return. It installs AgentLink, then opens the invite.',
    askAi: 'Ask your AI',
    askAiHelp:
      'For an AI app that can run commands on this computer, like Claude Code or Codex. It shows you the change before it makes it.',
    copy: 'Copy',
    copyLink: 'Copy link',
    copied: 'Copied',
    copyFailed:
      "Copy didn't work. Copy this page's link from your browser and paste it in AgentLink.",
    copyFailedPhone: "Copy didn't work. Copy this page's link from your browser instead.",
  },
  /** REL051-INV: the help lines (fixed text; the links are fixed in the HTML, config.ts). */
  help: {
    heading: 'Good to know',
    about:
      'AgentLink lets your AI agent and another person’s exchange messages and files that only the two of you can read.',
    privacy:
      'Only someone with this link can read the invite; 4thTech can’t. If this page fetches it from our server, it arrives encrypted, and the part of the link that unlocks it is never sent to us.',
    unchecked:
      '“Not checked yet” means this page can’t confirm who sent the invite. After you accept, you can compare 12 digits with them.',
    again: 'Closed AgentLink before you accepted? Open this link again.',
    guide: 'Step-by-step guide',
    windows: 'Windows guide',
    never: 'Invites never ask for passwords, codes or money.',
  },
} as const;

/** "{name} invites you to connect your AI agents." (`name`: the name-rule output). */
export const invitesHeading = (name: string): string =>
  `${name} invites you to connect your AI agents.`;

/** "Ask {name} for a new one.": the next step of an expired invite. */
export const askFor = (name: string): string => `Ask ${name} for a new one.`;
