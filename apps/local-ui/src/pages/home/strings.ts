// Home page copy (UI-REFRESH-g; B-11 §4, §7; 11 §5: plain words, no "wallet", "gas", "seed phrase",
// "transaction", "relay"). Checked by strings.test.ts against the 11 §5.1 never-say list.
export const HOME_STRINGS = {
  title: 'Home',
  greetingMorning: 'Good morning',
  greetingAfternoon: 'Good afternoon',
  greetingEvening: 'Good evening',
  loading: 'Loading Home…',
  tilesLabel: 'Your ID at a glance',
  // Agent tile
  agentTitle: 'ID',
  agentRunning: 'Running',
  agentPaused: 'Paused',
  agentNotRunning: 'Not running',
  agentNeedsSetup: 'Needs setup',
  agentRunningLine: 'Ready to send and receive.',
  agentPausedLine: 'Nothing is sent or received for now.',
  agentNotRunningLine: 'Start your AI app to bring this ID online.',
  agentNeedsSetupLine: 'Finish setting up to start.',
  // Network tile
  networkTitle: 'Network',
  networkConnected: 'Connected',
  networkReconnecting: 'Reconnecting…',
  networkOffline: 'Offline',
  networkNotConnected: 'Not connected',
  // Waiting for you tile
  waitingTitle: 'Waiting for you',
  waitingNone: 'Nothing is waiting.',
  review: 'Review',
  oneMinuteLeft: '1 min left',
  lessThanMinute: 'Less than a minute left',
  // Credits tile
  creditsTitle: 'Credits',
  creditsMeter: 'Credits',
  creditsNone: 'Free test credits arrive with your first proof.',
  creditsUnavailable: "Can't check right now.",
  // Last activity tile
  activityTitle: 'Last activity',
  activityNone: 'Nothing yet. Approvals and proofs show up here.',
  activityList: 'Last three events',
  // States
  asOf: 'as of',
  errorLine: "Couldn't read the latest. Trying again.",
  offlineLine: "Can't reach AgentLink on this computer. Showing the last values.",
  // Under the hood
  hoodVersion: 'Version',
  hoodRoutes: 'Routes up',
} as const;

/** `{n} min left` for the soonest waiting request. */
export function minutesLeft(minutes: number): string {
  if (minutes <= 0) return HOME_STRINGS.lessThanMinute;
  return minutes === 1 ? HOME_STRINGS.oneMinuteLeft : `${String(minutes)} min left`;
}

export function creditsLine(balance: string, proofs: number): string {
  return `${balance}, about ${String(proofs)} ${proofs === 1 ? 'proof' : 'proofs'}`;
}

export function waitingCount(n: number): string {
  return n === 1 ? '1 request waiting' : `${String(n)} requests waiting`;
}

export function routesLine(up: number, total: number): string {
  return `${String(up)} of ${String(total)}`;
}

// Start here (UX2-g; B-11 §27; owner decision 7.1). It replaces the Next step card. Plain words per
// 11 §5; the platform word on the protect step comes from first-run (FIRST_RUN.useTouchId and kin).
export const START_STRINGS = {
  title: 'Start here',
  progressLabel: 'Start here',
  loading: 'Loading Start here…',
  protect: 'Protect approvals',
  protectBody: 'Approve with a quick touch instead of a code.',
  name: 'Name this ID',
  nameBody: 'Give this ID a name you will recognise.',
  nameAction: 'Name it',
  connect: 'Connect your AI app',
  connectBody: 'Connect the AI app you work with, so it can use this ID.',
  connectAny: 'Connect an AI app',
  notConnected: 'Not connected to an AI app.',
  running: 'Running',
  checkFailed: "Couldn't check your AI apps.",
  tryAgain: 'Try again',
  invite: 'Invite your first contact',
  inviteBody: 'Create an invite and send it to someone you work with.',
  noOneYet: 'No one to invite yet?',
  secondAgent: 'Try it with a second ID of your own (for example in another AI app)',
  check: 'Contact check with them',
  recommended: '(recommended)',
  compare: 'Compare the 12 digits',
  send: 'Say hello',
  sendBody: 'Ask your AI to say hello.',
  reply: 'See the reply arrive',
  openConversation: 'Open the conversation',
  kit: 'Save your recovery kit',
  kitBody: 'It is everything you need to get AgentLink back on any computer.',
  kitAction: 'Save it now',
  allSet: "You're all set.",
  addContact: 'Add contact',
  // Empty states elsewhere point to the invite step.
  emptyContacts: 'No contacts yet. Invite someone to start.',
  emptyMessages: 'Nothing here yet. Invite someone, then ask your AI to say hello.',
  emptyFiles: 'No files yet. Invite someone first.',
  // Status words for done / next / later, read out with the step.
  stateDone: 'Done',
  stateNext: 'Next',
  stateLater: 'Not yet',
} as const;

/** The pages Start here links to (b11 §29, §30). */
export const START_LINKS = {
  agents: '/settings/agents',
  apps: '/settings/apps',
  messages: '/settings/messages',
} as const;

/** `{n} of {total}` */
export function startProgress(done: number, total: number): string {
  return `${String(done)} of ${String(total)}`;
}

export function startWaiting(name: string | null): string {
  return name === null ? 'Waiting for your contact to accept' : `Waiting for ${name} to accept`;
}

/** The prompt for step 4. The name is the owner's own alias; otherwise our own template only. */
export function startHello(name: string | null): string {
  return name === null
    ? 'Say hello to my new contact on AgentLink.'
    : `Say hello to ${name} on AgentLink.`;
}

export function startConnectName(app: string): string {
  return `Connect ${app}`;
}

export function startRestart(app: string): string {
  return `Restart ${app} to finish`;
}

/** The reply row's status word; the name is the owner-confirmed alias only. */
export function startWaitingReply(name: string | null): string {
  return name === null ? 'Waiting for their reply' : `Waiting for ${name}'s reply`;
}

export function startStepDone(step: string, done: number, total: number): string {
  return `Step done: ${step}. ${startProgress(done, total)}.`;
}

/**
 * PROOF-ADD-OWN-b: "Add proof" on your own sent messages (11 §5.6, b11 §19.6). {name} is the
 * contact as the name rule shows it (text only). The amount always comes from the app's price,
 * never from this file.
 */
export const ADD_PROOF_STRINGS = Object.freeze({
  action: 'Add proof',
  title: 'Add proof',
  helper: (price: string | undefined): string =>
    price === undefined
      ? 'Record a public proof that you sent this.'
      : `Record a public proof that you sent this (${price}).`,
  askHelper: (name: string): string =>
    `Ask ${name} to agree. When both of you confirm with Touch ID, a proof is recorded.`,
  askDelivery: (name: string): string => `Ask ${name} to confirm delivery`,
  continue: 'Continue',
  record: 'Record proof',
  recordLine: (price: string): string => `Record proof · ${price}`,
  forLine: (name: string): string => `For: a proof of the message to ${name}`,
  paidFrom: 'Paid from your credits',
  proofsOff: 'Proofs are off in your rules.',
  openRules: 'Open Rules',
  needsCredits: 'Add credits to record a proof. Nothing was recorded.',
  addCredits: 'Add credits',
  alreadyRecorded: 'This message already has a proof.',
  failed: "That didn't work. Nothing was recorded. Try again.",
  preparing: 'Preparing…',
  recording: 'Recording…',
  discarded: 'Nothing was recorded.',
});
