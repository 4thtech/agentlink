// AGREE-UI-ASK, AGREE-UI-CARD, PROOF-BADGES (D-160): the "Ask to confirm" strings, exactly 11 §5.16
// (proposed there, the owner confirms at merge and refines them in the owner preview). {name} is the
// contact as the name rule shows it (text only, I-5); the statement itself is never in a string here.
// Say "agreement" and "proof of agreement"; never "contract", "sign" or "notarize" (11 §5.1).

export const AGREE_STRINGS = Object.freeze({
  // Message action (own message) and composer.
  askAction: 'Ask to confirm',
  askComposer: 'Ask to confirm…',
  askLabel: (name: string): string => `Ask ${name} to confirm this message`,
  // Ask sheet.
  sheetTitle: 'Ask to confirm',
  sheetLine: (name: string, price: string | undefined): string =>
    price === undefined
      ? `${name} will be asked to confirm. When they do, a proof of your agreement is recorded.`
      : `${name} will be asked to confirm. When they do, a proof of your agreement is recorded (${price}).`,
  notCharged: "Not charged if they decline or don't answer.",
  // 11 §5.6 (D-109): what a proof makes public, before it happens.
  publicLine:
    "A proof is public. Anyone can see that your AgentLink ID recorded something, when, and what kind it was (a message, a file, an offer). They can't see what it says.",
  publicSecond: (name: string): string =>
    `If ${name} confirms, it also becomes public that they agreed.`,
  statementLabel: 'What they confirm',
  // 0.5.21 owner preview: your own ask, in your own words' frame (never "their words").
  yourAsk: 'Your ask',
  composeHint: 'One line, up to 160 characters.',
  continue: 'Continue',
  discard: 'Discard',
  discardWith: (sensor: string): string => `Discard with ${sensor}`,
  discardWithCode: 'Discard with your master code',
  discardStatement: 'Discard this ask. Nothing is sent.',
  discarded: 'Ask discarded. Nothing was sent.',
  notNow: 'Not now',
  preparing: 'Preparing…',
  sending: 'Sending…',
  sent: (name: string): string => `Asked ${name} to confirm.`,
  tooLong: 'An ask fits in 160 characters. For longer agreements, ask your AI to propose terms.',
  limit: (n: number): string =>
    `You have ${String(n)} asks waiting for you. Answer them before your AI prepares more.`,
  limitOwner: 'Too many asks are waiting for this person. Withdraw or discard one first.',
  openApprovals: 'Open Approvals',
  needsCredits: 'Add credits to ask. Nothing was sent.',
  // AGREE-CREDITS (0.5.21 owner preview): the first ask on a test network claims free test credits.
  gettingCredits: 'Getting free test credits…',
  creditsPaused: 'Free test credits are paused right now. Try again later. Nothing was sent.',
  failed: "That didn't work. Nothing was sent. Try again.",
  // Sender, waiting.
  waitingFor: (name: string): string => `Waiting for ${name}`,
  change: 'Change',
  changeTitle: 'Change your ask',
  withdraw: 'Withdraw',
  askAgain: 'Ask again',
  // Recipient card.
  asksYou: (name: string): string => `${name} asks you to confirm`,
  confirm: 'Confirm',
  decline: 'Decline',
  more: (n: number, name: string): string => `${String(n)} more asks from ${name}`,
  // Confirm sheet.
  confirmTitle: (name: string): string => `${name} asks you to confirm`,
  commits: 'Confirming commits you to these words.',
  aiCant: "Your AI can't confirm this for you.",
  freeForYou: (name: string): string => `Free for you. ${name} pays for the proof.`,
  costLabel: 'Cost',
  receiptLine: 'This is public: anyone can see that your AgentLink ID accepted it, and when.',
  confirmWith: (sensor: string): string => `Confirm with ${sensor}`,
  confirmWithCode: 'Confirm with your master code',
  confirmStatement: 'Confirm an agreement.',
  cancel: 'Cancel',
  confirmChanged: 'This ask changed. Read it again.',
  // States (both sides unless noted).
  agreed: 'Agreed',
  proofRecorded: 'Proof recorded',
  recording: 'Confirmed · Recording proof',
  noProof: 'Confirmed · No proof recorded',
  waitingCredits: 'Confirmed · Recording when credits arrive',
  receiptMissing: (name: string): string => `Proof recorded · ${name}'s receipt missing`,
  declined: 'Declined · Not charged',
  expired: 'No answer · Not charged',
  withdrawn: 'Withdrawn',
  youWithdrew: 'You withdrew this ask',
  aiWithdrew: 'Your AI withdrew this ask',
  earlierVersion: (name: string): string => `${name} confirmed the earlier version`,
  changed: 'Changed',
});
