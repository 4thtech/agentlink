// Fixed text of the owner commands (M1-9b) that the M1-9g catalogue (packages/mcp-tools/src/strings/en.ts) has no
// entry for yet. Every line is fixed: nothing the caller typed and no stored value is ever inserted
// (I-5), except the local agent names `addAgentUnreadable` lists, which passed isAgentName. The
// catalogue entries that exist (`cli.approve.*`) are used through `copy()`.
//
// M1-36a-b: a command in this text starts with the runtime's `cliPrefix()` (M1-36a), worked out on
// first use: the bare `agentlink` only after a global install, otherwise the npx form.
import { cliPrefix } from '../../runtime/cli-prefix.js';

let prefixCache: string | undefined;
const prefix = (): string => (prefixCache ??= cliPrefix());

export const OWNER_TEXT = Object.freeze({
  /** SEC-CARD-FULLTEXT (08 §1): a request with exact content is approved on its own. */
  contentOwn: (command: string): string =>
    `This one shows the exact message, so it is approved on its own: ${command}`,
  /** SEC-CARD-FULLTEXT: the content could not be shown, so the request is never approved. */
  contentMissing: "This request can't be shown, so it can't be approved. Deny it.",
  contentLength: (count: number): string =>
    `${count.toLocaleString('en-US')} characters (the AgentLink app shows every one)`,
  checkCode: (code: string): string => `Check code: ${code}`,
  file: (name: string, size: string, type: string, code: string): string =>
    `File: ${name} · ${size} · ${type} · Check code: ${code}`,
  /** M1-PAY-CONFIRM-a (04 §2.5.3 rule 7): a paid request is approved on its own. */
  paidOwn: (command: string): string =>
    `This one costs something, so it is approved on its own: ${command}`,
  // Card facts (11 §5 vocabulary).
  free: 'Free',
  noteToSelf: 'You (a note to yourself)',
  noContact: 'No contact',
  notAContact: 'Someone who is not in your contacts yet',
  /** `name` is the already-sanitized name with its label (render.ts shownName), or '' when none. */
  inviter: (name: string, fingerprint: string): string =>
    `${name === '' ? '' : `${name} · `}owner ${fingerprint} · not in your contacts yet`,
  unknownWhat: 'An action AgentLink does not recognise',
  // M1-11a-ux: the card's headline. `name` is the sanitized name with its label (shownName).
  connectWith: (name: string): string => `Connect with ${name}`,
  whatTo: (what: string, name: string): string => `${what} to ${name}`,
  consequence:
    'If you approve, your AI can do exactly this, once, before it expires. If you deny, nothing is sent.',
  cannotApprove: "Your AI can't approve this for you.",

  // Finding the request.
  notFound:
    'No approval with that ID is waiting on this machine. Check the approval ID, or add --id <name>.',
  notPending:
    "That approval isn't waiting for a decision any more: it was already decided, cancelled or has expired.",
  problem:
    "Problem  This approval doesn't match what was requested, so it can't be approved. Ask your AI to make the request again.",
  problemTerms:
    "Problem  These terms don't match what was requested, so they can't be approved. Ask your AI to make the request again.",
  problemListed:
    "Problem  One approval doesn't match what was requested, so it isn't offered. Ask your AI to make the request again.",
  get noIdentity(): string {
    return `This ID isn't fully set up yet, so there is nothing to approve. Run \`${prefix()} doctor\` in your own terminal.`;
  },
  severalAgents: 'Which ID? Type its number:',
  agentNotChosen: 'No ID was chosen. Nothing was changed.',

  // Batch review (04 §2.5.2, D-68).
  nothingDecided: 'Nothing was decided. Everything stays waiting.',
  get moreWaiting(): string {
    return `More are waiting. Review them next, or each with \`${prefix()} approve <approvalId>\`.`;
  },
  dropped: 'No longer waiting, so left out:',
  heldBack: 'Waiting  Held back because another item failed; still waiting for you:',
  noneLeft: 'None of your choices is still waiting. Nothing was changed.',

  // Cancel (D-55, 04 §3.4.2 rule 6).
  cancelNotPossible:
    "That approval can't be cancelled: it was already used, denied, cancelled or has expired.",
  cancelSummary: 'Cancel this approval. Anything it has not been used for yet will not happen.',
  cancelled: 'OK       Cancelled. Nothing more will be sent or recorded for it.',
  cancelFailed: "Problem  The cancel didn't go through. Nothing was changed.",

  // Owner add-agent (M1-9t, D-78; 04 §2.8).
  // WP-1 (R-3): `--label` outside the label rule (06 §6); nothing ran.
  labelInvalid:
    'That name can’t be used. Use 1 to 32 letters, numbers, spaces, dots, dashes or apostrophes. Nothing was changed.',
  addAgentDone: 'OK       This ID can now pair. Restart the app that uses it.',
  get addAgentUnknown(): string {
    return `AgentLink is not set up for this ID on this machine yet. Run \`${prefix()} init --agent <name>\` yourself first, in your own terminal.`;
  },
  addAgentHasCard:
    'This ID already has a card from an owner. AgentLink never replaces a card. Nothing was changed.',
  // IR-M1-9x-1 M-2: names only local agent names that passed isAgentName (I-5).
  addAgentUnreadable: (agents: readonly string[]): string =>
    `AgentLink couldn't read these IDs on this computer, so it can't tell which owner they name: ${agents.join(', ')}. Nothing was changed. Run \`${prefix()} doctor\` in your own terminal, then try again.`,
  get addAgentSeveralOwners(): string {
    return `The IDs on this computer name different owners, so AgentLink can't tell which one to use. Nothing was changed. Run \`${prefix()} doctor\` in your own terminal.`;
  },

  // Owner change-code (M1-9z; 04 §2.8 "Changing the master code").
  changeCodeDone: 'OK       Use your new master code from now on, for every ID on this computer.',

  // The master code prompt (M1-9zd; 11 §5.5, §6.10). Printed right before every master code prompt,
  // and after a wrong code: the code goes only at the prompt, never into a command or a chat.
  codeHint:
    "Type your master code only at the prompt below. It isn't a shell command, and never paste it into a chat.",
  newCodeHint:
    "Your new master code is shown below. Type it only at AgentLink's own prompts. It isn't a shell command, and never paste it into a chat.",
  wrongCode:
    "Problem  That master code didn't work. Nothing was changed. Type only your master code at the prompt, not a shell command, then run the command again.",

  // Owner init.
  get ownerUnknownAgent(): string {
    return `AgentLink is not set up for this ID on this machine yet. Run \`${prefix()} init\` yourself, in your own terminal.`;
  },
});
