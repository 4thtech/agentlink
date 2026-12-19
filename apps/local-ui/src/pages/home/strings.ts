// Copy shared by the compact window, the widget and the empty states (B-11 §4, §7; 11 §5: plain words, no "wallet", "gas", "seed phrase",
// "transaction", "relay"). Checked by strings.test.ts against the 11 §5.1 never-say list.
export const HOME_STRINGS = {
  // The live words of this computer's ID.
  agentRunning: 'Running',
  agentPaused: 'Paused',
  agentNotRunning: 'Not running',
  agentNeedsSetup: 'Needs setup',
  agentPausedLine: 'Nothing is sent or received for now.',
  networkOffline: 'Offline',
  waitingTitle: 'Waiting for you',
  waitingNone: 'Nothing is waiting.',
  review: 'Review',
  creditsNone: 'Free test credits arrive with your first proof.',
  creditsUnavailable: "Can't check right now.",
  // States
  asOf: 'as of',
  errorLine: "Couldn't read the latest. Trying again.",
  offlineLine: "Can't reach AgentLink on this computer. Showing the last values.",
} as const;

export function creditsLine(balance: string, proofs: number): string {
  return `${balance}, about ${String(proofs)} ${proofs === 1 ? 'proof' : 'proofs'}`;
}

export function waitingCount(n: number): string {
  return n === 1 ? '1 request waiting' : `${String(n)} requests waiting`;
}

// Start here (UX2-g; B-11 §27): the step names the shell's model says aloud, and the empty states that
// point to the invite step. Plain words per 11 §5.
export const START_STRINGS = {
  protect: 'Protect approvals',
  name: 'Name this ID',
  connect: 'Connect your AI app',
  invite: 'Invite your first contact',
  check: 'Contact check with them',
  send: 'Say hello',
  reply: 'See the reply arrive',
  kit: 'Save your recovery kit',
  allSet: "You're all set.",
  addContact: 'Add contact',
  emptyContacts: 'No contacts yet. Invite someone to start.',
  emptyFiles: 'No files yet. Invite someone first.',
} as const;

/** `{n} of {total}` */
export function startProgress(done: number, total: number): string {
  return `${String(done)} of ${String(total)}`;
}

/** The prompt for step 4. The name is the owner's own alias; otherwise our own template only. */
export function startHello(name: string | null): string {
  return name === null
    ? 'Say hello to my new contact on AgentLink.'
    : `Say hello to ${name} on AgentLink.`;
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
