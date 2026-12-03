// M1-11b-2: the approvals page's calls. The same routes, headers and bodies as the former
// server-rendered approval page (removed in M1-11b-2c), so the server's decision logic, presence
// checks and gates are untouched (04 §2.5, §2.5.2; D-68, D-118; I-4):
//
// - GET /api/approvals, GET /api/approvals/<id>, GET /api/owner/passkey;
// - POST /api/approvals/<id>/(approve|deny) with `X-AgentLink-Digest`, and POST /api/approvals/review
//   with `X-AgentLink-Items` (`<id>:<digest>:a|d,…`). The body is the master code (octet-stream), or,
//   with `X-AgentLink-Presence: passkey` (REL051-SF1), the answer to the ceremony the server issued
//   for exactly that request (api/presence-ceremony.ts): six fields, each with a 16-bit length first.
//
// The session token travels as `X-AgentLink-CSRF`. The browser never signs (D-118); the passkey is
// asked only after the owner clicks (11 §6.2.1). The code and the assertion bytes are wiped after the
// request and never logged. Paid approvals go through the confirmation sheet (pay-confirm), never here.
import { browserCeremonyGesture, sendWithProof } from '../../api/presence-ceremony.js';
import { pageCredentials } from '../../presence/webauthn-here.js';
import {
  CHECK_CODE_PATTERN,
  inertText,
  type ApprovalContent,
} from '@4thtech-io/types/ui-contract/approval-content';

/** What the card shows, built by the agent's runtime (approval-server.ts ApprovalDetails). */
export interface ApprovalDetailsView {
  readonly headline?: string;
  readonly who: string;
  readonly what: string;
  readonly cost: string;
  readonly expires: string;
  readonly rule: string;
  readonly fromAi: readonly { readonly name: string; readonly value: string }[];
  readonly terms?: readonly string[];
  /** SEC-CARD-FULLTEXT: the exact content, decoded by the app (inert full text, check codes). */
  readonly content?: ApprovalContent;
  /** SEC-CARD-FULLTEXT: the content could not be shown: no Approve (fail closed). */
  readonly contentMissing?: true;
}

/** One pending request as the server lists it (approval-server.ts PendingApprovalView). */
export interface ApprovalItem {
  readonly approvalId: string;
  readonly summary: string;
  readonly actionDigest: string;
  readonly expiresAt: number;
  readonly commitment: boolean;
  readonly paid: boolean;
  readonly details?: ApprovalDetailsView;
}

/** The localhost passkey the server keeps for decisions (M1-8e). */
export interface DecisionPasskey {
  readonly credentialId: string;
  readonly prfSalt: string;
}

export type PasskeyAnswer =
  /** The owner is set up; `passkey` when one is registered for `localhost`. */
  | { readonly kind: 'ready'; readonly passkey?: DecisionPasskey; readonly offered: boolean }
  /** No owner yet: nothing can be approved here. */
  | { readonly kind: 'needs_owner' }
  /** The read failed (no answer, a server error): not the same as "no passkey here" (R1-UI-13). */
  | { readonly kind: 'unknown' };

export type ListAnswer =
  { readonly kind: 'ok'; readonly items: readonly ApprovalItem[] } | { readonly kind: 'offline' };

export type OneAnswer =
  | { readonly kind: 'ok'; readonly item: ApprovalItem }
  | { readonly kind: 'not_pending' }
  | { readonly kind: 'offline' };

/** The owner's presence for one decision or one review. */
export type Presence =
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'passkey'; readonly passkey: DecisionPasskey }
  /**
   * N3: Touch ID / Windows Hello in the desktop app (DESK051-C6): no bytes; the server runs the
   * gesture for the native ceremony it issued for exactly this decision or review.
   */
  | { readonly kind: 'native' };

export type DecideAnswer =
  | {
      readonly kind: 'status';
      readonly status: string;
      readonly decision?: string;
      readonly retryAfter?: number;
    }
  /** The passkey prompt was dismissed: nothing was sent. */
  | { readonly kind: 'dismissed' }
  | { readonly kind: 'offline' };

export type Decision = 'approve' | 'deny';

export interface ReviewPick {
  readonly item: ApprovalItem;
  readonly decision: Decision;
}

export interface ApprovalsClient {
  passkey(): Promise<PasskeyAnswer>;
  list(): Promise<ListAnswer>;
  one(approvalId: string): Promise<OneAnswer>;
  decide(item: ApprovalItem, decision: Decision, presence: Presence): Promise<DecideAnswer>;
  review(picks: readonly ReviewPick[], presence: Presence): Promise<DecideAnswer>;
  /**
   * D-160 (Wave B audit F1; 08 §1 Cancel): Dismiss on an ask the AI prepared, `POST
   * /api/ui/terms/cancel {approvalId}`. No presence: it takes authority away and commits nothing.
   * Optional so a page or test without it simply offers no Dismiss.
   */
  dismissAsk?(approvalId: string): Promise<DismissAnswer>;
  /**
   * D-160 (AGREE-E2E f): after the owner approved an ask the AI prepared, the app sends it, `POST
   * /api/ui/terms/send {approvalId}`. Core runs only a request the owner already approved with
   * presence and core applied, once (I-4); nothing here approves anything. Optional like Dismiss.
   */
  sendAsk?(approvalId: string): Promise<SendAskAnswer>;
  /**
   * Fable 0.5.21 L1: the owner's approved asks the app could not send, `POST /api/ui/terms/unsent
   * {}`, listed with Try again (`sendAsk`) and Discard (`dismissAsk`). Optional like Dismiss.
   */
  unsentAsks?(): Promise<UnsentAnswer>;
}

/** One approved ask the app could not send: its contact's shown name (null when not a contact). */
export interface UnsentAsk {
  readonly approvalId: string;
  readonly name: string | null;
}

/** The answer to listing unsent asks. */
export type UnsentAnswer =
  { readonly kind: 'ok'; readonly asks: readonly UnsentAsk[] } | { readonly kind: 'offline' };

/** At most this many unsent asks are drawn (the server sends at most 20). */
const UNSENT_MAX = 20;
const UNSENT_NAME_MAX = 200;

/** The checked asks of an `unsent` answer; undefined when the shape is off (fail closed). */
export function unsentOf(json: unknown): readonly UnsentAsk[] | undefined {
  if (!isObject(json) || json['status'] !== 'ok' || !Array.isArray(json['asks'])) return undefined;
  const out: UnsentAsk[] = [];
  for (const a of (json['asks'] as unknown[]).slice(0, UNSENT_MAX)) {
    if (!isObject(a)) return undefined;
    const { approvalId, name } = a;
    if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return undefined;
    if (name !== null && (typeof name !== 'string' || name.length > UNSENT_NAME_MAX)) {
      return undefined;
    }
    out.push({ approvalId, name: name as string | null });
  }
  return out;
}

/** The answer to sending an approved ask: `sent`, `failed` or `offline`. */
export type SendAskAnswer = 'sent' | 'failed' | 'offline';

/** The answer to Dismiss: `cancelled`, `not_pending` (already gone), `failed` or `offline`. */
export type DismissAnswer = 'cancelled' | 'not_pending' | 'failed' | 'offline';

/**
 * D-160: a pending ask to confirm (an `agentlink_propose_terms` call with a one-line statement that
 * is recorded when the contact confirms). Read from the argument names and the fixed boolean only,
 * never from the statement's text (I-5); the server checks again (`not_an_ask`).
 */
export function isAsk(item: ApprovalItem): boolean {
  const args = item.details?.fromAi ?? [];
  return (
    item.commitment &&
    args.some((a) => a.name === 'statement') &&
    args.some((a) => a.name === 'recordWhenAccepted' && a.value === 'true')
  );
}

export interface ApprovalsClientOptions {
  readonly fetch?: typeof fetch;
  readonly token?: string;
  readonly credentials?: CredentialsContainer;
}

const CSRF_HEADER = 'X-AgentLink-CSRF';
export const APPROVAL_ID = /^apr_[A-Za-z0-9_-]{22}$/;
const DIGEST = /^[0-9a-f]{64}$/;

function pageToken(): string {
  if (typeof document === 'undefined') return '';
  return document.querySelector('meta[name="agentlink-csrf"]')?.getAttribute('content') ?? '';
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';

function detailsOf(v: unknown): ApprovalDetailsView | undefined {
  if (!isObject(v)) return undefined;
  const { who, what, cost, expires, rule, fromAi, headline, terms, content, contentMissing } = v;
  if (!str(who) || !str(what) || !str(cost) || !str(expires) || !str(rule)) return undefined;
  if (!Array.isArray(fromAi)) return undefined;
  const args = fromAi.filter(
    (f): f is { name: string; value: string } => isObject(f) && str(f['name']) && str(f['value']),
  );
  return {
    who,
    what,
    cost,
    expires,
    rule,
    fromAi: args.map((f) => ({ name: f.name, value: f.value })),
    ...(str(headline) ? { headline } : {}),
    ...(Array.isArray(terms) ? { terms: terms.filter(str) } : {}),
    ...contentFacts(content, contentMissing),
  };
}

/**
 * SEC-CARD-FULLTEXT: the content block as the server checked it, checked again here; anything off
 * makes the card fail closed (`contentMissing`). The text is made inert once more (I-5).
 */
function contentFacts(
  content: unknown,
  missing: unknown,
): { content: ApprovalContent } | { contentMissing: true } | Record<string, never> {
  if (missing === true) return { contentMissing: true };
  if (content === undefined) return {};
  if (!isObject(content)) return { contentMissing: true };
  const { label, text, length, checkCode, files } = content;
  if (!str(label) || typeof text !== 'string' || typeof length !== 'number') {
    return { contentMissing: true };
  }
  if (!Number.isSafeInteger(length) || length < 0 || !Array.isArray(files)) {
    return { contentMissing: true };
  }
  const code = (c: unknown): c is string => typeof c === 'string' && CHECK_CODE_PATTERN.test(c);
  if (checkCode !== undefined && !code(checkCode)) return { contentMissing: true };
  const list: ApprovalContent['files'][number][] = [];
  for (const f of files) {
    if (!isObject(f) || !str(f['name']) || typeof f['size'] !== 'string' || !str(f['type'])) {
      return { contentMissing: true };
    }
    if (!code(f['checkCode'])) return { contentMissing: true };
    list.push({
      name: inertText(f['name']).replace(/[\n\t]/g, ' '),
      size: f['size'],
      type: f['type'],
      checkCode: f['checkCode'],
    });
  }
  return {
    content: {
      label: inertText(label),
      text: inertText(text),
      length,
      ...(checkCode === undefined ? {} : { checkCode: checkCode as string }),
      files: list,
    },
  };
}

/** A listed request, checked; anything else is left out. */
function itemOf(v: unknown): ApprovalItem | undefined {
  if (!isObject(v)) return undefined;
  const { approvalId, summary, actionDigest, expiresAt, commitment, paid, details } = v;
  if (!str(approvalId) || !APPROVAL_ID.test(approvalId)) return undefined;
  if (!str(summary) || !str(actionDigest) || !DIGEST.test(actionDigest)) return undefined;
  if (typeof expiresAt !== 'number') return undefined;
  const d = detailsOf(details);
  return {
    approvalId,
    summary,
    actionDigest,
    expiresAt,
    commitment: commitment === true,
    paid: paid === true,
    ...(d === undefined ? {} : { details: d }),
  };
}

/**
 * One owner request with the master code, or the passkey through its ceremony (REL051-SF1,
 * api/presence-ceremony.ts): the server's challenge for exactly this request, one gesture, then the
 * six fields. Shared with the Inbox's Save (W4-FILES-SAVE). `dismissed` when the prompt was closed
 * (nothing was sent); otherwise the answer, or undefined when the server could not be reached.
 */
export async function sendWithPresence(
  doFetch: typeof fetch,
  container: CredentialsContainer | undefined,
  path: string,
  headers: Headers,
  presence:
    | { readonly kind: 'code'; readonly code: string }
    | { readonly kind: 'passkey' }
    | { readonly kind: 'native' },
): Promise<Response | 'dismissed' | undefined> {
  let dismissed = false;
  try {
    return await sendWithProof(
      doFetch,
      path,
      headers,
      presence.kind === 'code' || presence.kind === 'native'
        ? presence
        : {
            kind: 'passkey',
            gesture: async (publicKey) => {
              const body = await browserCeremonyGesture(publicKey, container);
              if (body === undefined) dismissed = true;
              return body;
            },
          },
    ).then((res) => (dismissed ? 'dismissed' : res));
  } catch {
    return undefined;
  }
}

export function createApprovalsClient(options: ApprovalsClientOptions = {}): ApprovalsClient {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const token = (): string => options.token ?? pageToken();
  const credentials = (): CredentialsContainer | undefined =>
    // APP-CONTINUITY: never in the desktop app's window (presence/webauthn-here.ts).
    options.credentials ?? pageCredentials();

  async function get(path: string): Promise<{ status: number; json: unknown } | undefined> {
    try {
      const res = await doFetch(path, {
        method: 'GET',
        headers: { [CSRF_HEADER]: token() },
        credentials: 'same-origin',
        cache: 'no-store',
      });
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        json = undefined;
      }
      return { status: res.status, json };
    } catch {
      return undefined;
    }
  }

  async function post(
    path: string,
    headers: Record<string, string>,
    presence: Presence,
  ): Promise<DecideAnswer> {
    const sent = await sendWithPresence(
      doFetch,
      credentials(),
      path,
      new Headers({
        [CSRF_HEADER]: token(),
        'Content-Type': 'application/octet-stream',
        ...headers,
      }),
      presence,
    );
    if (sent === 'dismissed') return { kind: 'dismissed' };
    if (sent === undefined) return { kind: 'offline' };
    try {
      const res = sent;
      const json = (await res.json()) as unknown;
      if (!isObject(json) || !str(json['status'])) return { kind: 'status', status: 'refused' };
      return {
        kind: 'status',
        status: json['status'],
        ...(str(json['decision']) ? { decision: json['decision'] } : {}),
        ...(typeof json['retryAfter'] === 'number' ? { retryAfter: json['retryAfter'] } : {}),
      };
    } catch {
      return { kind: 'offline' };
    }
  }

  return {
    async passkey() {
      const answer = await get('/api/owner/passkey');
      if (answer?.status === 503) return { kind: 'needs_owner' };
      // R1-UI-13: no answer, an error or an unreadable body is "couldn't check", never "no passkey".
      if (answer === undefined || answer.status !== 200 || !isObject(answer.json)) {
        return { kind: 'unknown' };
      }
      const p = answer.json['passkey'];
      if (!isObject(p) || p['rpId'] !== 'localhost') return { kind: 'ready', offered: false };
      const { credentialId, prfSalt } = p;
      if (p['registered'] === true && str(credentialId) && str(prfSalt)) {
        return { kind: 'ready', offered: true, passkey: { credentialId, prfSalt } };
      }
      return { kind: 'ready', offered: true };
    },

    async list() {
      const answer = await get('/api/approvals');
      if (answer === undefined || answer.status !== 200 || !isObject(answer.json)) {
        return { kind: 'offline' };
      }
      const raw = answer.json['approvals'];
      const items = (Array.isArray(raw) ? raw : [])
        .map(itemOf)
        .filter((i): i is ApprovalItem => i !== undefined);
      return { kind: 'ok', items };
    },

    async one(approvalId) {
      if (!APPROVAL_ID.test(approvalId)) return { kind: 'not_pending' };
      const answer = await get(`/api/approvals/${approvalId}`);
      if (answer === undefined) return { kind: 'offline' };
      if (answer.status === 404) return { kind: 'not_pending' };
      const item = isObject(answer.json) ? itemOf(answer.json['approval']) : undefined;
      if (answer.status !== 200 || item === undefined) return { kind: 'offline' };
      return { kind: 'ok', item };
    },

    async decide(item, decision, presence) {
      if (!APPROVAL_ID.test(item.approvalId)) return { kind: 'status', status: 'refused' };
      return post(
        `/api/approvals/${item.approvalId}/${decision}`,
        { 'X-AgentLink-Digest': item.actionDigest },
        presence,
      );
    },

    async review(picks, presence) {
      const items = picks
        .map(
          (p) =>
            `${p.item.approvalId}:${p.item.actionDigest}:${p.decision === 'approve' ? 'a' : 'd'}`,
        )
        .join(',');
      return post('/api/approvals/review', { 'X-AgentLink-Items': items }, presence);
    },

    async sendAsk(approvalId) {
      if (!APPROVAL_ID.test(approvalId)) return 'failed';
      let res: Response;
      try {
        res = await doFetch('/api/ui/terms/send', {
          method: 'POST',
          headers: new Headers({
            [CSRF_HEADER]: token(),
            'Content-Type': 'application/octet-stream',
          }),
          body: new TextEncoder().encode(JSON.stringify({ approvalId })),
          credentials: 'same-origin',
          cache: 'no-store',
        });
      } catch {
        return 'offline';
      }
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        json = undefined;
      }
      return res.ok && isObject(json) && json['status'] === 'sent' ? 'sent' : 'failed';
    },

    async unsentAsks() {
      let res: Response;
      try {
        res = await doFetch('/api/ui/terms/unsent', {
          method: 'POST',
          headers: new Headers({
            [CSRF_HEADER]: token(),
            'Content-Type': 'application/octet-stream',
          }),
          body: new TextEncoder().encode('{}'),
          credentials: 'same-origin',
          cache: 'no-store',
        });
      } catch {
        return { kind: 'offline' };
      }
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        json = undefined;
      }
      const asks = res.ok ? unsentOf(json) : undefined;
      return asks === undefined ? { kind: 'offline' } : { kind: 'ok', asks };
    },

    async dismissAsk(approvalId) {
      if (!APPROVAL_ID.test(approvalId)) return 'failed';
      let res: Response;
      try {
        res = await doFetch('/api/ui/terms/cancel', {
          method: 'POST',
          headers: new Headers({
            [CSRF_HEADER]: token(),
            'Content-Type': 'application/octet-stream',
          }),
          body: new TextEncoder().encode(JSON.stringify({ approvalId })),
          credentials: 'same-origin',
          cache: 'no-store',
        });
      } catch {
        return 'offline';
      }
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        json = undefined;
      }
      if (res.ok) return isObject(json) && json['status'] === 'cancelled' ? 'cancelled' : 'failed';
      return isObject(json) && json['error'] === 'not_pending' ? 'not_pending' : 'failed';
    },
  };
}
