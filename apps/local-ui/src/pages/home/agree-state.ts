// AGREE-UI-CARD, PROOF-BADGES (D-160; 08 §1 "Ask to confirm"): the `ask` of one message as the
// messages route serves it, parsed with an allowlist (I-5), and the one state line each state shows
// (11 §5.16). The statement of a received ask travels only in `untrusted.statement`; nothing here
// ever puts it in a word, a label or a state.
import { AGREE_STRINGS as A } from './agree-strings.js';

export type AskSide = 'asker' | 'confirmer';

export type AskState =
  | 'waiting'
  | 'agreed'
  | 'declined'
  | 'expired'
  | 'withdrawn'
  | 'changed'
  | 'confirmed_recording'
  | 'confirmed_waiting_credits'
  | 'confirmed_no_proof'
  | 'recorded_receipt_missing'
  | 'confirmed_earlier_version';

export interface AskInfo {
  readonly side: AskSide;
  readonly state: AskState;
  readonly version: number;
  readonly validUntil: number;
  readonly receiptDueBy?: number;
  /** The asker's own withdraw: by the owner here ("you") or by the AI. */
  readonly withdrawnBy?: 'you' | 'ai';
  /** Who prepared the ask: `you` only when typed in the app; else the AI's (untrusted frame). */
  readonly preparedBy?: 'you' | 'ai';
  /** The stored statement: untrusted content, rendered only inside the untrusted container. */
  readonly untrusted?: { readonly statement: string };
}

/** States both sides can see. */
const BOTH: ReadonlySet<string> = new Set([
  'waiting',
  'agreed',
  'declined',
  'expired',
  'withdrawn',
  'confirmed_recording',
  'confirmed_no_proof',
]);
/** States only the asker can see (credits and the receipt window are the asker's, 11 §5.16). */
const ASKER_ONLY: ReadonlySet<string> = new Set([
  'changed',
  'confirmed_waiting_credits',
  'recorded_receipt_missing',
  'confirmed_earlier_version',
]);

/** C0 and C1 controls and the line and paragraph separators: one line of text only. */
// eslint-disable-next-line no-control-regex
const NOT_ONE_LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;
export const STATEMENT_MAX = 160;

/** One line of 1 to 160 code points with no control character (04 §3.4 statement rules). */
export function statementFits(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const n = [...text].length;
  return n >= 1 && n <= STATEMENT_MAX && !NOT_ONE_LINE.test(text);
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isTime = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** The `ask` of one message, or undefined when anything is outside the allowlist. */
export function parseAsk(raw: unknown): AskInfo | undefined {
  if (!isRecord(raw)) return undefined;
  const { side, state, version, validUntil, receiptDueBy, withdrawnBy, preparedBy, untrusted } =
    raw;
  if (side !== 'asker' && side !== 'confirmer') return undefined;
  if (typeof state !== 'string') return undefined;
  if (!BOTH.has(state) && !(side === 'asker' && ASKER_ONLY.has(state))) return undefined;
  if (!isTime(version) || !isTime(validUntil)) return undefined;
  let statement: string | undefined;
  if (isRecord(untrusted) && statementFits(untrusted['statement'])) {
    statement = untrusted['statement'];
  }
  return {
    side,
    state: state as AskState,
    version,
    validUntil,
    ...(side === 'asker' && isTime(receiptDueBy) ? { receiptDueBy } : {}),
    ...(side === 'asker' && state === 'withdrawn' && (withdrawnBy === 'you' || withdrawnBy === 'ai')
      ? { withdrawnBy }
      : {}),
    ...(side === 'asker' && (preparedBy === 'you' || preparedBy === 'ai') ? { preparedBy } : {}),
    ...(statement === undefined ? {} : { untrusted: { statement } }),
  };
}

/** How a state line looks: the chip's tone, and whether the proof seal goes with it. */
export type AskTone = 'waiting' | 'agreed' | 'recording' | 'done' | 'warning' | 'neutral';

export interface AskWord {
  readonly text: string;
  readonly tone: AskTone;
}

/** The state line of one ask (11 §5.16), for the side that sees it. */
export function askWord(ask: AskInfo, name: string): AskWord {
  const asker = ask.side === 'asker';
  switch (ask.state) {
    case 'waiting':
      return { text: asker ? A.waitingFor(name) : A.asksYou(name), tone: 'waiting' };
    case 'agreed':
      return { text: `${A.agreed} · ${A.proofRecorded}`, tone: 'agreed' };
    case 'confirmed_recording':
      return { text: A.recording, tone: 'recording' };
    case 'confirmed_waiting_credits':
      return { text: A.waitingCredits, tone: 'recording' };
    case 'confirmed_no_proof':
      return { text: A.noProof, tone: 'neutral' };
    case 'recorded_receipt_missing':
      return { text: A.receiptMissing(name), tone: 'warning' };
    case 'declined':
      return { text: A.declined, tone: 'neutral' };
    case 'expired':
      return { text: A.expired, tone: 'neutral' };
    case 'withdrawn':
      if (asker && ask.withdrawnBy === 'you') return { text: A.youWithdrew, tone: 'neutral' };
      if (asker && ask.withdrawnBy === 'ai') return { text: A.aiWithdrew, tone: 'neutral' };
      return { text: A.withdrawn, tone: 'neutral' };
    case 'changed':
      return { text: A.changed, tone: 'neutral' };
    case 'confirmed_earlier_version':
      return { text: A.earlierVersion(name), tone: 'warning' };
  }
}

/** The asker may ask again with the same words (after decline, expiry, withdraw or an old confirm). */
export function canAskAgain(ask: AskInfo): boolean {
  return (
    ask.side === 'asker' &&
    (ask.state === 'declined' ||
      ask.state === 'expired' ||
      ask.state === 'withdrawn' ||
      ask.state === 'confirmed_earlier_version')
  );
}

/** An ask that still holds its words: no second ask from the same message while it lives. */
export function askLive(ask: AskInfo): boolean {
  return ask.state === 'waiting' || ask.state === 'agreed' || ask.state.startsWith('confirmed_')
    ? ask.state !== 'confirmed_earlier_version'
    : ask.state === 'recorded_receipt_missing';
}

/** A fresh ID for one sheet (16 random bytes, base64url): the same on a retry of that sheet. */
export function newRequestId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
