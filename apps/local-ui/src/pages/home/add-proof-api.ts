// PROOF-ADD-OWN-b: the page side of "Add proof" (routes of PROOF-ADD-OWN-a, 08 §1):
// POST /api/ui/proofs/add {envelopeId, requestId, requestReceipt?} -> review;
// POST /api/ui/proofs/add/send {approvalId}; POST /api/ui/proofs/add/cancel {approvalId}.
// One strict JSON object as an octet-stream body with the CSRF header; no query, no presence
// header. None of them can approve anything (I-4): only the pay sheet (`{flow: "proof"}`) does.
// Answers are read with an allowlist; errors are fixed words. Nothing here logs, and no message
// text is ever sent or read. This is the only module that knows the route names (align it with
// the frozen shapes of PROOF-ADD-OWN-a when that card lands).
const CSRF_HEADER = 'X-AgentLink-CSRF';
const APPROVAL_ID = /^apr_[A-Za-z0-9_-]{22}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const ERROR_WORD = /^[a-z_]{1,40}$/;

export const ADD_PROOF_PATH = '/api/ui/proofs/add';

export interface AddProofReview {
  readonly approvalId: string;
  readonly actionDigest: string;
  /** The fee in dollars ("0.10"); undefined when the server did not say. */
  readonly feeUsd?: string;
}

export type AddProofAnswer<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

export interface AddProofApi {
  add(
    envelopeId: string,
    requestId: string,
    requestReceipt: boolean,
  ): Promise<AddProofAnswer<AddProofReview>>;
  send(approvalId: string): Promise<AddProofAnswer<null>>;
  cancel(approvalId: string): Promise<AddProofAnswer<null>>;
}

export interface AddProofApiOptions {
  readonly fetch?: typeof fetch;
  readonly token?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function pageToken(): string {
  if (typeof document === 'undefined') return '';
  return document.querySelector('meta[name="agentlink-csrf"]')?.getAttribute('content') ?? '';
}

function feeOf(v: unknown): string | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v.toFixed(2);
  if (typeof v === 'string' && /^\d{1,6}(\.\d{1,6})?$/.test(v) && Number(v) > 0) return v;
  return undefined;
}

export function parseAddReview(data: unknown): AddProofReview | undefined {
  if (!isRecord(data) || data['status'] !== 'review') return undefined;
  const { approvalId, actionDigest } = data;
  if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return undefined;
  if (typeof actionDigest !== 'string' || !DIGEST.test(actionDigest)) return undefined;
  const fee = feeOf(data['feeUsd']);
  return { approvalId, actionDigest, ...(fee === undefined ? {} : { feeUsd: fee }) };
}

export function createAddProofApi(options: AddProofApiOptions = {}): AddProofApi {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const token = (): string => options.token ?? pageToken();

  async function post(
    step: string,
    body: Record<string, unknown>,
  ): Promise<AddProofAnswer<unknown>> {
    let res: Response;
    try {
      res = await doFetch(`${ADD_PROOF_PATH}${step}`, {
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
    return {
      ok: false,
      error: typeof error === 'string' && ERROR_WORD.test(error) ? error : 'failed',
    };
  }

  return {
    async add(envelopeId, requestId, requestReceipt) {
      const answer = await post('', {
        envelopeId,
        requestId,
        ...(requestReceipt ? { requestReceipt: true } : {}),
      });
      if (!answer.ok) return answer;
      const review = parseAddReview(answer.value);
      return review === undefined ? { ok: false, error: 'failed' } : { ok: true, value: review };
    },
    async send(approvalId) {
      const answer = await post('/send', { approvalId });
      if (!answer.ok) return answer;
      const status = isRecord(answer.value) ? answer.value['status'] : undefined;
      return status === 'sent' || status === 'recorded' || status === 'recording'
        ? { ok: true, value: null }
        : { ok: false, error: 'failed' };
    },
    async cancel(approvalId) {
      const answer = await post('/cancel', { approvalId });
      return answer.ok ? { ok: true, value: null } : answer;
    },
  };
}
