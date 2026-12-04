// The client calls for Add credits with Base USDC and for the free test credits, in one place
// (M3-4b-t-T4-d). Everything the server says here is a fixed word, never shown as sent.
//
// - Adding is the existing owner operation: POST TOP_UP_PATH `{network:'base-test', amount}` under
//   owner presence (the confirm screen). The node's answer is one fixed word, frozen in the T4-c RED commit
//   (9ed7944d5): 200 done, 202 pending, 429 rate_limited, 503 unavailable, 409/502 refused + a code. It is untrusted (I-3): `done` and
//   `pending` both mean "submitted"; the tracker says Added only after the credits balance rose.
//   An answer that is not one of those words is not "submitted" (nothing early).
// - Free test credits: the claim the app already makes for the first proof, asked for on its own.
//   NOTE: the node route below is not built yet (it is the same `freeCredits` port as terms.ts);
//   until it exists the button answers "couldn't get free test credits right now".
import type { ApiClient, OwnerApiResult } from '../../api/client.js';
import { TOP_UP_PATH, gaslessNetwork, parseTopUp } from './data.js';
import { PROOFS_STRINGS as S } from './strings.js';
import type { GaslessReady } from './top-up.js';

/** Where the free test credits claim lives (a node card adds it; see the T4-d report). */
export const FREE_CREDITS_PATH = '/api/ui/proofs/free-credits';

/** Owner questions kept in one obvious place; neither is decided (plan 0.5.22 §5). */
export const BASE_TOPUP_QUESTIONS = {
  /** Q3: one tap adds all that arrived. */
  amount: { leastUsd: '$5.00', mostUsd: '$50.00', picker: false },
  /** Q6: the Base option sits in Add credits on the card (owner feedback 0.5.21), not only Advanced. */
  placement: 'credits-card',
} as const;

type Word = 'done' | 'pending' | 'rate_limited' | 'unavailable' | 'refused';
const WORDS: ReadonlySet<string> = new Set(['done', 'pending', 'rate_limited', 'unavailable']);

function wordOf(data: unknown): Word | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const v = data as Record<string, unknown>;
  const raw = v['status'] ?? v['result'] ?? v['error'];
  if (typeof raw !== 'string') return undefined;
  if (WORDS.has(raw)) return raw as Word;
  return raw.startsWith('refused') ? 'refused' : undefined;
}

function codeOf(data: unknown): unknown {
  return typeof data === 'object' && data !== null
    ? (data as Record<string, unknown>)['code']
    : undefined;
}

/** The owner's next step after the add, as one fixed line. `ok`: submitted, now wait for credits. */
export function gaslessOutcome(res: OwnerApiResult): { text: string; done: boolean; ok: boolean } {
  switch (res.kind) {
    case 'presence_required':
    case 'presence_rejected':
      return { text: S.wrongCode, done: false, ok: false };
    case 'wait':
      return { text: S.wait, done: false, ok: false };
    case 'ok':
    case 'answer': {
      const word = wordOf(res.data);
      if (word === 'rate_limited') return { text: S.baseLimit, done: true, ok: false };
      if (word === 'unavailable') return { text: S.baseUnavailable, done: true, ok: false };
      // 502 refused:not_credited: it went out but the credits did not rise yet. Not "nothing was
      // taken": keep checking the credits (the tracker still says Added only when they rose).
      if (codeOf(res.data) === 'not_credited') return { text: S.pending, done: true, ok: true };
      if (word === 'refused') return { text: S.baseRefused, done: true, ok: false };
      // 200 done/pending, or 202: submitted. Nothing here says "Added".
      if (res.kind === 'ok' && (word !== undefined || res.status === 202 || res.status === 200)) {
        return { text: S.pending, done: true, ok: true };
      }
      return { text: S.baseRefused, done: true, ok: false };
    }
    default:
      return { text: S.moveFailed, done: false, ok: false };
  }
}

/**
 * The app's owner gate answers a route that signed nothing with a plain 409 `{status:'refused'}` and
 * no code. Only then is the page read again to tell why (the gate itself stays as it is).
 */
export function isPlainRefusal(res: OwnerApiResult): boolean {
  if (res.kind !== 'answer' || res.status !== 409) return false;
  return wordOf(res.data) === 'refused' && codeOf(res.data) === undefined;
}

export interface RefusalReason {
  readonly text: string;
  /** The page's current view when the amount changed: step 2 shows it again, to add again. */
  readonly changed?: GaslessReady;
}

/** Re-reads the page after a plain refusal and picks the matching existing line. */
export async function explainPlainRefusal(api: ApiClient, sent: string): Promise<RefusalReason> {
  try {
    const res = await api.get(TOP_UP_PATH);
    const net = res.kind === 'ok' ? gaslessNetwork(parseTopUp(res.data)) : undefined;
    if (net !== undefined && net.available) {
      if (net.limitLeftThisHour === 0) return { text: S.baseLimit };
      if (net.addable.amount !== sent) return { text: S.baseAmountChanged, changed: net };
    }
  } catch {
    // The usual sentence below.
  }
  return { text: S.baseRefused };
}

export type FreeCredits = 'added' | 'paused' | 'failed';

/** Asks for the free test credits once; the answer is one fixed word. */
export async function claimFreeCredits(api: ApiClient): Promise<FreeCredits> {
  try {
    const res = await api.post(FREE_CREDITS_PATH);
    if (res.kind !== 'ok' || typeof res.data !== 'object' || res.data === null) return 'failed';
    const word = (res.data as Record<string, unknown>)['freeCredits'];
    return word === 'added' || word === 'paused' ? word : 'failed';
  } catch {
    return 'failed';
  }
}
