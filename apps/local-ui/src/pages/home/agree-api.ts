// AGREE-UI-ASK, AGREE-UI-CARD (D-160; 08 §1 "Ask to confirm"): the page side of the terms routes.
//
// - ask, change, review, send, decline, withdraw and cancel: one POST each to `/api/ui/terms/<step>`
//   with the CSRF header and one strict JSON object as an octet-stream body (the terms-answer kind:
//   no query, no operation input, no presence header). None of them can approve anything (I-4).
// - An ask is approved only in the paid-action confirmation sheet (`{flow: "proof", approvalId}`,
//   pay-confirm), then `send {approvalId}` runs it.
// - Confirm is an ordinary owner route behind the presence gate: `{approvalId, actionDigest}` as the
//   operation input and the owner's presence (the master code, the passkey or Touch ID).
// - AGREE-CREDITS: `needs_credits` may carry the server's free test credits claim (`freeCredits:
//   'added' | 'paused'`); `withFreeCredits` waits for added credits and sends the same request again.
// Every answer is read with an allowlist; the statement is kept only as `untrusted.statement` (I-5).
// Errors are the server's fixed words, never text. Nothing here logs.
import type { OwnerApiResult, OwnerPresence } from '../../api/client.js';
import { statementFits } from './agree-state.js';

export const TERMS_PATH = '/api/ui/terms';
export const TERMS_CONFIRM_PATH = `${TERMS_PATH}/confirm`;

const CSRF_HEADER = 'X-AgentLink-CSRF';
const APPROVAL_ID = /^apr_[A-Za-z0-9_-]{22}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const ENVELOPE_ID = /^[A-Za-z0-9_-]{16,64}$/;
const CONTACT = /^0x[0-9a-f]{40}$/;
const ERROR_WORD = /^[a-z_]{1,40}$/;

/** What the sheet shows for one pending ask or confirm: only values from the stored request. */
export interface AgreeReview {
  readonly kind: 'ask' | 'confirm';
  readonly approvalId: string;
  readonly actionDigest: string;
  readonly contactId: string;
  /** The exact stored statement, untrusted content (I-5). */
  readonly untrusted: { readonly statement: string };
  /** The proof fee in $ ("0.10"); undefined when free for this side. */
  readonly feeUsd?: string;
  readonly envelopeId?: string;
}

export type AgreeAnswer<T> =
  | { readonly ok: true; readonly value: T }
  | {
      readonly ok: false;
      readonly error: string;
      readonly waiting?: number;
      /**
       * AGREE-CREDITS: on `needs_credits`, the free test credits claim the server just made:
       * `added` (wait and send again) or `paused` (the faucet can't add any now).
       */
      readonly freeCredits?: 'added' | 'paused';
    };

export type AskSource =
  | { readonly contactId: string; readonly messageId: string }
  | { readonly contactId: string; readonly statement: string };

export interface AgreeApi {
  ask(source: AskSource, requestId: string): Promise<AgreeAnswer<AgreeReview>>;
  change(
    envelopeId: string,
    statement: string,
    requestId: string,
  ): Promise<AgreeAnswer<AgreeReview>>;
  /** Prepares a confirm of the contact's ask (no presence; nothing is approved). */
  review(envelopeId: string, requestId: string): Promise<AgreeAnswer<AgreeReview>>;
  /** Runs an ask the owner approved in the confirmation sheet. */
  send(approvalId: string): Promise<AgreeAnswer<{ readonly envelopeId?: string }>>;
  decline(envelopeId: string): Promise<AgreeAnswer<null>>;
  withdraw(envelopeId: string): Promise<AgreeAnswer<null>>;
  /** Drops a prepared ask that was never sent (Discard; closing the sheet). */
  cancel(approvalId: string): Promise<AgreeAnswer<null>>;
  /** The owner's confirm, behind the presence gate. */
  confirm(
    approvalId: string,
    actionDigest: string,
    presence: OwnerPresence,
  ): Promise<OwnerApiResult>;
}

export interface AgreeApiOptions {
  readonly fetch?: typeof fetch;
  readonly token?: string;
  /** The owner call (api/client.ts `owner`), for confirm. */
  readonly owner: (
    path: string,
    input: unknown,
    presence: OwnerPresence,
  ) => Promise<OwnerApiResult>;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function pageToken(): string {
  if (typeof document === 'undefined') return '';
  return document.querySelector('meta[name="agentlink-csrf"]')?.getAttribute('content') ?? '';
}

/** The fee as the page shows it: a plain decimal string, else nothing. */
function feeOf(v: unknown): string | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v.toFixed(2);
  if (typeof v === 'string' && /^\d{1,6}(\.\d{1,6})?$/.test(v) && Number(v) > 0) return v;
  return undefined;
}

/** A review answer, or undefined when anything is outside the allowlist. */
export function parseReview(data: unknown): AgreeReview | undefined {
  if (!isRecord(data) || data['status'] !== 'review') return undefined;
  const { kind, approvalId, actionDigest, contactId, untrusted, feeUsd, envelopeId } = data;
  if (kind !== 'ask' && kind !== 'confirm') return undefined;
  if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return undefined;
  if (typeof actionDigest !== 'string' || !DIGEST.test(actionDigest)) return undefined;
  if (typeof contactId !== 'string' || !CONTACT.test(contactId)) return undefined;
  if (!isRecord(untrusted) || !statementFits(untrusted['statement'])) return undefined;
  if (kind === 'confirm' && (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId))) {
    return undefined;
  }
  const fee = feeOf(feeUsd);
  return {
    kind,
    approvalId,
    actionDigest,
    contactId,
    untrusted: { statement: untrusted['statement'] },
    ...(fee === undefined ? {} : { feeUsd: fee }),
    ...(typeof envelopeId === 'string' && ENVELOPE_ID.test(envelopeId) ? { envelopeId } : {}),
  };
}

export function createAgreeApi(options: AgreeApiOptions): AgreeApi {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const token = (): string => options.token ?? pageToken();

  async function post(step: string, body: Record<string, string>): Promise<AgreeAnswer<unknown>> {
    let res: Response;
    try {
      res = await doFetch(`${TERMS_PATH}/${step}`, {
        method: 'POST',
        headers: new Headers({
          [CSRF_HEADER]: token(),
          'content-type': 'application/octet-stream',
        }),
        body: new TextEncoder().encode(JSON.stringify(body)),
        credentials: 'same-origin',
        cache: 'no-store',
      });
    } catch {
      return { ok: false, error: 'offline' };
    }
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      data = undefined;
    }
    if (res.ok) return { ok: true, value: data };
    const error = isRecord(data) ? data['error'] : undefined;
    const waiting = isRecord(data) ? data['waiting'] : undefined;
    const credits = isRecord(data) ? data['freeCredits'] : undefined;
    return {
      ok: false,
      error: typeof error === 'string' && ERROR_WORD.test(error) ? error : 'failed',
      ...(typeof waiting === 'number' && Number.isSafeInteger(waiting) && waiting > 0
        ? { waiting }
        : {}),
      ...(error === 'needs_credits' && (credits === 'added' || credits === 'paused')
        ? { freeCredits: credits }
        : {}),
    };
  }

  const reviewed = async (
    step: string,
    body: Record<string, string>,
  ): Promise<AgreeAnswer<AgreeReview>> => {
    const answer = await post(step, body);
    if (!answer.ok) return answer;
    const review = parseReview(answer.value);
    return review === undefined ? { ok: false, error: 'failed' } : { ok: true, value: review };
  };

  const done = async (
    step: string,
    body: Record<string, string>,
    status: string,
  ): Promise<AgreeAnswer<null>> => {
    const answer = await post(step, body);
    if (!answer.ok) return answer;
    return isRecord(answer.value) && answer.value['status'] === status
      ? { ok: true, value: null }
      : { ok: false, error: 'failed' };
  };

  return {
    ask(source, requestId) {
      return reviewed(
        'ask',
        'messageId' in source
          ? { contactId: source.contactId, messageId: source.messageId, requestId }
          : { contactId: source.contactId, statement: source.statement, requestId },
      );
    },
    change(envelopeId, statement, requestId) {
      return reviewed('change', { envelopeId, statement, requestId });
    },
    review(envelopeId, requestId) {
      return reviewed('review', { envelopeId, requestId });
    },
    async send(approvalId) {
      const answer = await post('send', { approvalId });
      if (!answer.ok) return answer;
      const v = answer.value;
      if (!isRecord(v) || (v['status'] !== 'sent' && v['status'] !== 'confirmed')) {
        return { ok: false, error: 'failed' };
      }
      const id = v['envelopeId'];
      return {
        ok: true,
        value: typeof id === 'string' && ENVELOPE_ID.test(id) ? { envelopeId: id } : {},
      };
    },
    decline(envelopeId) {
      return done('decline', { envelopeId }, 'declined');
    },
    withdraw(envelopeId) {
      return done('withdraw', { envelopeId }, 'withdrawn');
    },
    async cancel(approvalId) {
      const answer = await post('cancel', { approvalId });
      return answer.ok ? { ok: true, value: null } : answer;
    },
    confirm(approvalId, actionDigest, presence) {
      return options.owner(TERMS_CONFIRM_PATH, { approvalId, actionDigest }, presence);
    },
  };
}

/** AGREE-CREDITS: how long the sheet waits for free test credits to arrive, and how often it asks. */
export const FREE_CREDITS_WAIT = Object.freeze({ intervalMs: 3_000, maxMs: 90_000 });

const pause = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * AGREE-CREDITS: one call; when the server answers `needs_credits` with free test credits just
 * `added`, `onWaiting` runs and the same call (the same request ID or approval, so never a second
 * ask) is made again every few seconds until it answers anything else or the wait is over. The
 * server's claim is made once (its marker); a later answer without `freeCredits` keeps waiting.
 */
export async function withFreeCredits<T>(
  call: () => Promise<AgreeAnswer<T>>,
  onWaiting: () => void,
  live: () => boolean = () => true,
  wait: { readonly intervalMs: number; readonly maxMs: number } = FREE_CREDITS_WAIT,
): Promise<AgreeAnswer<T>> {
  let answer = await call();
  if (answer.ok || answer.error !== 'needs_credits' || answer.freeCredits !== 'added') {
    return answer;
  }
  onWaiting();
  const started = Date.now();
  while (Date.now() - started < wait.maxMs) {
    await pause(wait.intervalMs);
    if (!live()) return answer;
    answer = await call();
    if (answer.ok || answer.error !== 'needs_credits' || answer.freeCredits === 'paused') {
      return answer;
    }
  }
  return answer;
}
