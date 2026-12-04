// Proofs and credits copy (11 §5: credits in dollars and proofs, never a token, network, address or
// "wallet", "gas", "seed phrase" or "transaction"; DESIGN-ADJ-1 PR-1, PC-2, X-4, X-6).
export const PROOFS_STRINGS = {
  listCaption: 'Your proofs, newest first',
  colProof: 'Proof',
  colWhen: 'When',
  colStatus: 'Status',
  colWhat: 'What',
  colContact: 'Contact',
  // 0.5.21 owner preview: each row's visible Details button (the row opens it too).
  openLabel: (what: string): string => `Details: ${what}`,
  colReceipts: 'Receipts',
  colCost: 'Cost',
  open: 'Details',
  back: 'Proofs',
  noReceipts: 'No receipts yet',
  notCheckedYet: 'Not checked yet',
  // PROOF-LIST-DETAIL: the proof detail (design: Proof-detail, PD-2, B-8).
  receiptsHeading: 'Receipts',
  provesHeading: 'What this proves',
  proves: 'This was recorded at this time, and nobody has changed it since.',
  doesntHeading: "What it doesn't prove",
  doesnt: 'That what was sent is true, or that the work was done.',
  agreementProves: 'Both sides agreed to these exact terms at these times.',
  agreementDoesnt: 'Legal enforceability, authority to agree, or that the work was delivered.',
  checkProof: 'Check proof',
  checking: 'Checking…',
  checkValid: 'This proof is valid.',
  checkInvalid: "This proof doesn't check out.",
  // Wave C audit C1 (11 §5.16; D-95): the default pack has no content, so a passing check is
  // record-only. Never "valid", and no claim about who sent it.
  checkRecordOnly:
    "Recorded, and unchanged since. This check doesn't cover the content or who sent it.",
  checkFailed: "Couldn't check right now. Try again in a minute.",
  saveProof: 'Save proof file',
  saving: 'Saving…',
  saved: 'Saved to AgentLink/Proofs.',
  saveFailed: "Couldn't save the proof file. Try again in a minute.",
  exportLine:
    'The file shows the proof, your ID card and the message details. It does not include the content.',
  openConversation: 'Open in conversation',
  sent: 'Sent',
  received: 'Received',
  loading: 'Loading…',
  loadMore: 'Show more',
  emptyTitle: 'No proofs yet. Ask your AI to send something with proof.',
  emptyPrompt: 'Send contract.pdf to Marko with proof.',
  listUnavailable: "Your proofs can't be loaded right now. Try again in a minute.",
  notSetUp: "AgentLink isn't set up on this computer yet. Create your first ID on Home.",
  creditsLabel: 'Credits',
  testCreditsLabel: 'Test credits',
  // 0.5.21 owner feedback: one plain sentence (the old two lines read as a contradiction). With the
  // fee from the server's price when it is known.
  testCredits: 'Test credits are free.',
  getFreeCredits: 'Get free test credits',
  gettingFreeCredits: 'Getting free test credits…',
  freeCreditsAdded: 'Free test credits are on the way. They show up in a moment.',
  freeCreditsPaused: 'Free test credits are used up for today. Try again tomorrow, or add credits.',
  freeCreditsFailed: "Couldn't get free test credits right now. Try again in a minute.",
  // M3-4b-t-T4-d: Add credits with Base USDC (plain words: account, credits; no network jargon).
  baseIntro: 'Send test USDC to this account. AgentLink pays the network cost of adding it.',
  baseRange: 'You can add $5.00 to $50.00 at a time.',
  gaslessNote: 'AgentLink pays the network cost of adding it.',
  baseLimit: "You've reached the limit for adding credits this hour. Try again in a little while.",
  baseUnavailable: "Adding credits this way isn't available right now. Nothing was taken.",
  baseAmountChanged: 'The amount changed. Check it and add again.',
  baseRefused: "That didn't go through. Nothing was taken.",
  addCreditsNotAvailable: 'Adding credits is not available yet in this version of AgentLink.',
  creditsUnavailable: "Credits can't be checked right now. Try again in a minute.",
  creditsPartial: "Some credits couldn't be checked just now, so you may have more.",
  // M1-11c-a4c: Add credits by QR (Gnosis test network now) and Withdraw credits (D-122, D-123).
  // The network and coin are named only inside Add credits, because the sender's app asks for
  // them (topup-ux.md 3c, D-117 B); the default view stays plain.
  addCredits: 'Add credits',
  addCreditsTitle: 'Add credits',
  addCreditsIntro:
    'Send test xDAI from the Gnosis test network to the account below, then turn it into credits here.',
  sendMoreIsFine: 'Anything above that becomes credits too.',
  appearAfter: 'Credits appear here about a minute after your funds arrive.',
  amountsUnknown: 'A very small amount is not added.',
  networkLabel: 'Network',
  coinLabel: 'Coin',
  coin: 'xDAI (test)',
  addressLabel: 'ID number',
  qrLabel: 'QR code of your ID number',
  copyAddress: 'Copy account',
  copied: 'Copied',
  copyFailed: 'Copy did not work. Select the account and copy it.',
  // 11 §5.6 "Top-up (each method, once)", verbatim.
  privacy:
    'The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink.',
  checkAgain: 'Check again',
  reserveNote: 'A little stays with this ID to cover network costs.',
  advancedShort: 'Advanced',
  advanced: 'Under the hood · Add test credits manually',
  withdraw: 'Withdraw credits',
  withdrawNote:
    "Credits go back to this ID's own account. Sending them to another account comes in a later update.",
  confirmTitle: 'Confirm',
  amountLabel: 'Amount',
  fromLabel: 'From',
  toLabel: 'To',
  fromReceived: 'Funds this ID received',
  toCredits: 'Your credits',
  fromCredits: 'Your credits',
  toOwnAccount: "This ID's own account",
  ownerCode: 'Master code',
  confirm: 'Confirm',
  cancel: 'Cancel',
  working: 'Working…',
  done: 'Done. Your credits are updated.',
  pending: 'Sent. Your credits update in a minute.',
  wrongCode: "That master code didn't work.",
  wait: 'Too many tries. Wait a moment, then try again.',
  amountChanged: 'The amount changed. Check again.',
  noFundsForFee: "This ID's account needs a little more to cover network costs.",
  moveFailed: "That didn't go through. Try again in a minute.",
  // UX2-e2: the Add credits tracker (B-11 §23.1, D-137). Funds, account, credits; never "wallet",
  // "deposit", "transaction" or "address" in these steps.
  trackLabel: 'Adding credits, step by step',
  detailsLabel: 'Where to send your funds',
  stepWaiting: 'Waiting for your funds',
  stepWaitingHint: 'Usually takes about a minute.',
  stepWaitingLong: 'Still waiting. Check that you sent it to this account.',
  showDetails: 'Show details again',
  stepArrived: 'Arrived',
  stepAdding: 'Adding to your credits…',
  stepAdded: 'Added to credits',
  readFailed: "Couldn't check. Trying again.",
  stoppedChecking: 'Stopped checking.',
} as const;

/** The networks the page names, by the server's fixed word (11 §5: plain words). */
export const NETWORK_NAMES = {
  'gnosis-test': 'Gnosis test network',
  'base-test': 'Base test network',
} as const;

export function comingSoon(network: string): string {
  return `${network}: coming soon`;
}

/** Test credits: one sentence, the fee only when the server gave the price. */
export function testCreditsLine(price: string | undefined): string {
  return price === undefined
    ? 'Test credits are free.'
    : `Test credits are free. Each proof uses ${price}.`;
}

/** Under the least that is added ($5.00): how much more to send. */
export function sendLeast(usd: string): string {
  return `Send at least ${usd} more to add it.`;
}

/** Over the most added at once. */
export function atATime(usd: string): string {
  return `You can add ${usd} at a time. The rest stays in this account for next time.`;
}

export function addAmount(usd: string): string {
  return `Add ${usd} to your credits`;
}

/** The Arrived step with the `received` value of the read that proved it. */
export function arrivedAmount(usd: string): string {
  return `Arrived · ${usd}`;
}

/** The Added step with the credits read after the owner operation succeeded. */
export function addedNow(usd: string): string {
  return `Added to credits · ${usd} now`;
}

/** Read after the step word by screen readers ("Waiting for your funds, step 1 of 3"). */
export function stepOf(n: number): string {
  return `, step ${String(n)} of 3`;
}

/** The polite announcement when funds arrive. */
export function fundsArrived(usd: string): string {
  return `Your funds arrived: ${usd}`;
}

export function withdrawAmount(usd: string): string {
  return `Withdraw ${usd} of credits`;
}

export function proofsLeft(n: number): string {
  return n === 1 ? '1 proof left' : `${String(n)} proofs left`;
}

/** The price line; `price` comes from the server (core's schedule), never a literal here. */
export function priceLine(price: string): string {
  return `A proof costs ${price}, including up to 3 receipts. Messages and files are always free.`;
}

export function inCredits(balance: string): string {
  return `${balance} in credits`;
}

const proofsWord = (n: number): string => (n === 1 ? '1 proof' : `${String(n)} proofs`);

/** `$N.NN` to `$N.NNNNNN` (checked by the parsers) as millionths of a dollar, so sums are exact. */
export const microsOf = (usd: string): bigint => {
  const [whole = '0', frac = ''] = usd.slice(1).split('.');
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, '0').slice(0, 6));
};
/** Millionths of a dollar as `$N.NN`, keeping sub-cent digits only when there are any (`$0.001`). */
export function usdOfMicros(m: bigint): string {
  const frac = String(m % 1_000_000n)
    .padStart(6, '0')
    .replace(/0+$/, '')
    .padEnd(2, '0');
  return `$${String(m / 1_000_000n)}.${frac}`;
}

/** The network coin has 18 decimals (the server sends base units, wei). */
const COIN_DECIMALS = 18;
/** Base units to coin units for display: `1010000000000000` becomes `0.00101` (no trailing zeros). */
export function coinOf(amount: string, decimals: number = COIN_DECIMALS): string {
  const base = 10n ** BigInt(decimals);
  const v = BigInt(amount);
  const frac = String(v % base)
    .padStart(decimals, '0')
    .replace(/0+$/, '');
  return frac === '' ? String(v / base) : `${String(v / base)}.${frac}`;
}

/** "One proof costs $0.10." from the server's price. */
export function oneProofCosts(price: string): string {
  return `One proof costs ${price}.`;
}

/** A suggested amount: n proofs, the price times n plus what stays with the ID (when known). */
export function sendForProofs(n: number, coin: string): string {
  return `For ${proofsWord(n)}, send ${coin} xDAI`;
}

export function sendAtLeast(coin: string): string {
  return `Send at least ${coin} xDAI.`;
}

export function reserveStays(usd: string): string {
  return `About ${usd} of that stays with this ID to cover network costs.`;
}

/** Live feedback under the Arrived step: what the funds are worth in proofs. */
export function aboutProofs(n: number): string {
  return `That is about ${proofsWord(n)}.`;
}

const WHAT = { message: 'Message', file: 'File', agreement: 'Agreement' } as const;

/** 0.5.22: the name stays plain; "Not checked yet" is shown as its own secondary line. */
export function contactWords(
  contact: { name: string; selfDeclared?: true } | undefined,
): string | undefined {
  if (contact === undefined) return undefined;
  return contact.name;
}

/** The "What" words: fixed, never inbound text or file names (11 §6.12). */
export function whatLabel(
  kind: 'message' | 'file' | 'agreement' | undefined,
  direction: 'sent' | 'received',
  name: string | undefined,
  version: number | undefined,
): string {
  if (kind === 'agreement') {
    const base = name === undefined ? 'Agreement' : `Agreement with ${name}`;
    // 0.5.21 owner preview: the version only once there is a later one (version 1 says nothing).
    return version === undefined || version < 2 ? base : `${base} · version ${String(version)}`;
  }
  if (kind === undefined) return direction === 'sent' ? 'Proof sent' : 'Proof received';
  if (name === undefined) return WHAT[kind];
  return `${WHAT[kind]} ${direction === 'sent' ? 'to' : 'from'} ${name}`;
}

export const RECEIPT_WORDS = {
  recorded: 'Recorded',
  delivered: 'Delivered',
  opened: 'Opened',
  accepted: 'Accepted',
} as const;

export const NOTE_WORDS = {
  'not-confirmed': 'Not confirmed',
  asked: 'Asked to confirm',
  waiting: 'Waiting to post',
} as const;

/** The empty receipts line: says when receipts appear (0.5.22). */
export function noReceiptsWords(name: string | undefined): string {
  return name === undefined
    ? `${PROOFS_STRINGS.noReceipts}. Receipts appear when the other app confirms delivery.`
    : `${PROOFS_STRINGS.noReceipts}. Receipts appear when ${name}'s app confirms delivery.`;
}

export const COST_WORDS = { held: 'Held', paid: 'Paid', 'not-charged': 'Not charged' } as const;

export function sendMoreToAdd(usd: string, received: string): string {
  return `Received ${received}. Send at least ${usd} more to turn it into credits.`;
}
