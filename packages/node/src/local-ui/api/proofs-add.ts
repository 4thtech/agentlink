// PROOF-ADD-OWN-a (08 §1 "Add proof"; 04 §2.5.3; 06 §2.4; I-4, I-5, I-7): "Add proof" on the
// owner's own sent messages in the local app. Three routes of the `terms-answer` kind (the server's
// terms gate: session, CSRF, Origin, fetch metadata, octet-stream, no query, no operation input, no
// presence header, one strict JSON object). No presence on these, nothing signed, never the owner
// store: the owner commits only in the §19 pay sheet.
//
// - `POST /api/ui/proofs/add` `{envelopeId, requestId, requestReceipt?}`: core runs every notarize
//   pre-check and always creates one pending `agentlink_notarize` request (even when the rules say
//   Allowed), idempotent on `requestId`. The answer is the review the sheet renders: IDs, the fee,
//   the contact ID and its shown name (11 §5.2), never message text (I-5). The page then opens the
//   pay sheet: `/api/ui/pay-confirm/begin` `{flow: "proof", approvalId}` and `/finish`.
// - `POST /api/ui/proofs/add/send` `{approvalId}`: core runs it only under that approval, which the
//   owner signed in the pay sheet, and uses it once, whatever the rules say (I-4).
// - `POST /api/ui/proofs/add/cancel` `{approvalId}`: voids the request (the sheet closed).
//
// Answers are fixed codes (proofs-add.test.ts freezes them); never an error's text, a URL, a salt,
// or message text. Nothing here logs.
import { CoreError } from '@4thtech-io/core';
import type { JsonObject } from '@4thtech-io/crypto';
import type { LocalUiContext, LocalUiProofAddPort } from '../context.js';
import {
  TERMS_PATHS,
  UI_NOT_SET_UP,
  type LocalUiResult,
  type LocalUiTermsRoute,
} from '../route-types.js';

export const PROOF_ADD_PATHS = Object.freeze({
  add: TERMS_PATHS.proofAdd,
  send: TERMS_PATHS.proofAddSend,
  cancel: TERMS_PATHS.proofAddCancel,
});

/** An envelope ID: 16 bytes, base64url (22 characters); a little room for other ID lengths. */
const ENVELOPE_ID = /^[A-Za-z0-9_-]{16,64}$/;
const APPROVAL_ID = /^apr_[A-Za-z0-9_-]{22}$/;
/** The page's ID for one sheet: 16 to 64 base64url characters. */
const REQUEST_ID = /^[A-Za-z0-9_-]{16,64}$/;

const answer = (status: number, body: JsonObject): LocalUiResult =>
  Object.freeze({ status, body: Object.freeze(body) });
const fixed = (status: number, error: string): LocalUiResult => answer(status, { error });

const INVALID = fixed(400, 'invalid');
const REFUSED = fixed(409, 'refused');
const UNAVAILABLE = fixed(503, 'unavailable');
const FAILED = fixed(500, 'failed');

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Exactly these keys (all present), nothing else. */
function exactly(body: unknown, keys: readonly string[]): body is Record<string, unknown> {
  if (!isObject(body)) return false;
  const have = Object.keys(body);
  return have.length === keys.length && keys.every((k) => Object.hasOwn(body, k));
}

/** Core's fixed refusal codes, as the page's fixed codes (shared by add and send). */
function refusal(code: unknown): LocalUiResult {
  switch (code) {
    case 'ENVELOPE_NOT_FOUND':
    case 'USE_TERMS_TOOLS':
    case 'NOT_NOTARIZABLE':
      // A received, failed, terms or other agent's message: Add proof is not offered there.
      return fixed(409, 'not_available');
    case 'CONTACT_WAITING_OWNER':
      return fixed(409, 'waiting_owner');
    case 'SPEND_CEILING':
      return fixed(409, 'spend_ceiling');
    case 'BUDGET_BROKEN':
      return fixed(409, 'budget_broken');
    case 'CARD_EXPIRED':
      return fixed(409, 'card_expired');
    case 'FILE_CHANGED':
      return fixed(409, 'changed');
    case 'APPROVAL_INVALID':
      return fixed(409, 'not_approved');
    case 'PROOFS_UNAVAILABLE':
    case 'CHAIN_UNAVAILABLE':
    case 'UNSUPPORTED_CHAIN':
      return UNAVAILABLE;
    default:
      return REFUSED;
  }
}

/** A thrown error as a fixed code; never its text. */
function thrown(error: unknown): LocalUiResult {
  if (error instanceof CoreError) {
    if (error.code === 'agent_paused') return fixed(409, 'paused');
    return REFUSED;
  }
  return FAILED;
}

function withPort(
  run: (port: LocalUiProofAddPort, body: JsonObject) => Promise<LocalUiResult>,
): (context: LocalUiContext, body: JsonObject) => Promise<LocalUiResult> {
  return async (context, body) => {
    const port = context.proofAdd;
    if (port === undefined) return UI_NOT_SET_UP;
    try {
      return await run(port, body);
    } catch (error) {
      return thrown(error);
    }
  };
}

/** `{approvalId}` exactly, else undefined. */
function approvalOf(body: JsonObject): string | undefined {
  if (!exactly(body, ['approvalId'])) return undefined;
  const { approvalId } = body;
  return typeof approvalId === 'string' && APPROVAL_ID.test(approvalId) ? approvalId : undefined;
}

const add = withPort(async (port, body) => {
  let requestReceipt = false;
  if (exactly(body, ['envelopeId', 'requestId', 'requestReceipt'])) {
    if (typeof body['requestReceipt'] !== 'boolean') return INVALID;
    requestReceipt = body['requestReceipt'];
  } else if (!exactly(body, ['envelopeId', 'requestId'])) {
    return INVALID;
  }
  const { envelopeId, requestId } = body;
  if (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId)) return INVALID;
  if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return INVALID;
  const result = await port.prepare({ envelopeId, requestId, requestReceipt });
  switch (result.status) {
    case 'review': {
      const name = result.contactId === null ? null : await port.contactName(result.contactId);
      return answer(200, {
        status: 'review',
        approvalId: result.approvalId,
        actionDigest: result.actionDigest,
        expiresAt: result.expiresAt,
        approved: result.approved,
        feeUsd: result.feeUsd,
        contactId: result.contactId,
        name,
        requestReceipt: result.requestReceipt,
      });
    }
    case 'already_recorded':
      return fixed(409, 'already_recorded');
    case 'proofs_off':
      // Q1 (recommended, not decided; core OWNER_PROOF_CHOICES): unavailable, pointing to Rules.
      return answer(409, { error: 'proofs_off', fix: 'rules' });
    case 'needs_credits':
      return fixed(409, 'needs_credits');
    case 'in_progress':
      return fixed(409, 'busy');
    case 'not_pending':
      return fixed(409, 'not_pending');
    case 'rejected':
      return refusal(result.code);
    default:
      return REFUSED;
  }
});

const send = withPort(async (port, body) => {
  const approvalId = approvalOf(body);
  if (approvalId === undefined) return INVALID;
  const result = await port.send(approvalId);
  switch (result.status) {
    case 'recorded':
      return answer(200, {
        status: 'recorded',
        recordId: result.recordId,
        confirmed: result.confirmed,
      });
    case 'recording':
      return answer(200, { status: 'recording', recordId: result.recordId });
    case 'not_approved':
    case 'used':
    case 'not_a_proof':
    case 'needs_credits':
      return fixed(409, result.status);
    case 'error':
      return fixed(409, 'record_failed');
    case 'rejected':
      return refusal(result.code);
    default:
      return REFUSED;
  }
});

const cancel = withPort(async (port, body) => {
  const approvalId = approvalOf(body);
  if (approvalId === undefined) return INVALID;
  const result = await port.cancel(approvalId);
  return result === 'cancelled' ? answer(200, { status: 'cancelled' }) : fixed(409, result);
});

const route = (
  step: 'proofAdd' | 'proofAddSend' | 'proofAddCancel',
  handler: LocalUiTermsRoute['handler'],
): LocalUiTermsRoute =>
  Object.freeze<LocalUiTermsRoute>({
    method: 'POST',
    path: TERMS_PATHS[step],
    presence: 'terms-answer',
    step,
    handler,
  });

export const proofsAddRoute = route('proofAdd', add);
export const proofsAddSendRoute = route('proofAddSend', send);
export const proofsAddCancelRoute = route('proofAddCancel', cancel);

export const proofsAddRoutes: readonly LocalUiTermsRoute[] = Object.freeze([
  proofsAddRoute,
  proofsAddSendRoute,
  proofsAddCancelRoute,
]);
