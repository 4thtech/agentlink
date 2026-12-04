// AGREE-NODE (D-160 "Ask to confirm"; 08 §1 "Ask to confirm"; 04 §2.5.3, §3.4, §3.4.2; 06 §2.2a;
// I-4, I-5, I-7): the local app's routes for asking and answering.
//
// The `terms-answer` kind (no owner presence, nothing signed, never the owner store; the server's
// terms gate checked the session, CSRF, Origin, fetch metadata and the octet-stream type, refused a
// query, an operation input and a presence header, and parsed the body):
// - `POST /api/ui/terms/ask` `{contactId, statement, requestId}` or `{contactId, messageId,
//   requestId}`, and `POST /api/ui/terms/change` `{envelopeId, statement, requestId}`: core builds
//   the statement offer with `recordWhenAccepted` (06 §2.2a; for `messageId`, from the text of that
//   message, which must be one this ID sent to that contact) and creates its one pending request.
//   `requestId` (the page's ID for this sheet, the same on a retry) is core's `clientRequestId`, so
//   opening the sheet again never asks twice (the ask caps count pending requests). The answer is the
//   REVIEW the presence sheet renders.
// - `POST /api/ui/terms/review` `{approvalId}` (an ask an AI prepared, or one of the above again) or
//   `{envelopeId, requestId}` (prepare a Confirm: core builds the same `accept` request the MCP tool
//   builds, `notarize: false`).
// - `POST /api/ui/terms/send` `{approvalId}`: runs an ask (or a confirm) whose request the owner
//   already approved with presence and core applied (the paid-action confirmation, 04 §2.5.3): core
//   uses that approval once; nothing here can approve one (I-4).
// - AGREE-CREDITS (0.5.21 owner preview): an ask, change or send that core answers `needs_credits`
//   with a route to a test network first makes the free test credits claim the AI's first proof
//   makes (LocalUiOptions `freeCredits`; never a bypass of the faucet's limits) and answers
//   `{error: 'needs_credits', freeCredits: 'added' | 'paused'}`; the sheet waits and sends again.
// - `POST /api/ui/terms/decline` `{envelopeId}` (the contact's open ask) and `POST
//   /api/ui/terms/withdraw` `{envelopeId}` (my own waiting ask): one free `reject` each, no gesture.
//   Decline is refused after a confirm (`confirmed`) and on a recorded offer (`recorded`: a REJECTED
//   receipt is a commitment, the card offers the ordinary approval instead). Withdraw is labelled
//   `by: 'owner'`, so Activity says "You withdrew this ask" (Owner decision, 2026-12-03).
// - `POST /api/ui/terms/cancel` `{approvalId}` (Wave B audit F1): dismisses a PENDING ask or change
//   request, the owner's own (the sheet closed) or one the AI prepared, and (Wave C audit C3) an
//   APPROVED one never sent (its send failed; core checks no part was claimed); any other request is
//   `not_an_ask`, one no longer open (sent, used, void) `not_pending`. No presence: it takes authority away and
//   commits nothing. Ask and change are labelled `by: 'owner'` for core, so an owner's ask at a cap
//   dismisses AI-prepared pending asks first, then the owner's own oldest (never blocked by them);
//   Activity names who prepared each dismissed ask.
// - `POST /api/ui/terms/unsent` `{}` (Fable 0.5.21 L1): the owner's approved asks the app could not
//   send (every part unclaimed), with the contact's shown name, so Approvals lists them with Try
//   again (`send`) and Discard (`cancel`) and none lingers silently. IDs and names only (I-5).
//
// The owner commits only with presence, in the §19 sheet bound to the request's `actionDigest`:
// - an ask carries the proof fee, so the server's paid-action confirmation signs it
//   (`POST /api/ui/pay-confirm/begin` `{flow: "proof", approvalId}` and `/finish`; every other owner
//   route refuses a paid `approval.decide` with `confirm_required`), then `send`;
// - `POST /api/ui/terms/confirm` (`presence: true`) `{approvalId, actionDigest}`: the reviewed accept
//   of the contact's ask; the owner's presence signs one `approval.decide` (approve) over exactly the
//   stored action whose digest the sheet showed, core verifies and applies it, and core then sends the
//   accept under it. A request that changed or is not a statement accept signs nothing.
//
// THE REVIEW: built only from the stored pending request: `untrusted.statement` is the stored
// `context.terms.subject` that `actionDigest` binds (never the call's or the message's text as typed,
// never text an AI prepared without it passing through the request). A statement that does not fit
// the statement rules (1 to 160 code points, one line, no control character) is refused
// (`statement_invalid`), never shortened. The statement is untrusted content for both kinds (I-5;
// Wave B audit F2): the contact's (a confirm), and an ask the AI may have prepared from inbound
// text, so it is only ever in `untrusted.statement`. Errors are fixed codes; no statement text is ever in an error,
// a state, a log line or Activity (I-5, I-7). Nothing here logs.
import { CoreError, type AskState } from '@4thtech-io/core';
import {
  canonicalizeToBytes,
  encodeHex,
  sha256,
  type JsonObject,
  type JsonValue,
} from '@4thtech-io/crypto';
import { buildApprovalOperation } from '../../owner-approval.js';
import type { LocalUiContext, LocalUiTermsPort } from '../context.js';
import {
  TERMS_CONFIRM_PATH,
  TERMS_PATHS,
  UI_NOT_SET_UP,
  type LocalUiOwnerOperation,
  type LocalUiOwnerRoute,
  type LocalUiRequest,
  type LocalUiResult,
  type LocalUiRoute,
  type LocalUiTermsRoute,
} from '../route-types.js';

/** The statement limit of 04 §3.4 (the `description` limit), in code points. */
export const STATEMENT_MAX_CODE_POINTS = 160;

const CONTACT = /^0x[0-9a-f]{40}$/;
/** An envelope ID: 16 bytes, base64url (22 characters); a little room for other ID lengths. */
const ENVELOPE_ID = /^[A-Za-z0-9_-]{16,64}$/;
const APPROVAL_ID = /^apr_[A-Za-z0-9_-]{22}$/;
const DIGEST = /^[0-9a-f]{64}$/;
/** The page's ID for one sheet: 16 to 64 base64url characters. */
const REQUEST_ID = /^[A-Za-z0-9_-]{16,64}$/;
/** C0 and C1 controls and the line and paragraph separators: one line of text only. */
// eslint-disable-next-line no-control-regex
const NOT_ONE_LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u;

const PROPOSE_TOOL = 'agentlink_propose_terms';
/** Wave B audit F1: the app's ask and change are the owner's (core evicts AI-prepared asks first). */
const OWNER = Object.freeze({ by: 'owner' as const });
const OWNER_AI_WORDS = Object.freeze({ by: 'owner' as const, preparedBy: 'ai' as const });
const RESPOND_TOOL = 'agentlink_respond_to_terms';

const answer = (status: number, body: JsonObject): LocalUiResult =>
  Object.freeze({ status, body: Object.freeze(body) });
const fixed = (status: number, error: string): LocalUiResult => answer(status, { error });

const INVALID = fixed(400, 'invalid');
const STATEMENT_INVALID = fixed(400, 'statement_invalid');
const STORED_STATEMENT_INVALID = fixed(422, 'statement_invalid');
const NOT_FOUND = fixed(404, 'not_found');
const NOT_PENDING = fixed(409, 'not_pending');
const NOT_APPROVED = fixed(409, 'not_approved');
const CHANGED = fixed(409, 'changed');
const NOT_AN_ASK = fixed(409, 'not_an_ask');
const NOT_APPLIED = fixed(409, 'not_applied');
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

/** One line of 1 to 160 code points with no control character (04 §3.4 statement rules). */
export function statementFits(text: unknown): text is string {
  if (typeof text !== 'string' || text.length === 0) return false;
  if (text.length > 2 * STATEMENT_MAX_CODE_POINTS || NOT_ONE_LINE.test(text)) return false;
  if ([...text].length > STATEMENT_MAX_CODE_POINTS) return false;
  return text.trim().length > 0;
}

/** The statement shape of 04 §3.4 with `asker` as the offerer, read from stored terms. */
function statementOf(terms: unknown, asker: string): string | undefined {
  if (!isObject(terms)) return undefined;
  const d = terms['deliverables'];
  if (!Array.isArray(d) || d.length !== 1 || !isObject(d[0])) return undefined;
  const only = d[0];
  if (
    only['id'] !== 'd1' ||
    only['by'] !== asker ||
    only['plaintextSha256'] !== null ||
    terms['subject'] !== only['description'] ||
    terms['price'] !== null ||
    !Array.isArray(terms['deadlines']) ||
    terms['deadlines'].length !== 0 ||
    typeof terms['subject'] !== 'string'
  ) {
    return undefined;
  }
  return terms['subject'];
}

const wholeNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** What a stored request is, for this page: an ask of mine, or a confirm of the contact's ask. */
type Stored =
  | {
      readonly kind: 'ask';
      readonly contactId: string;
      readonly args: Readonly<Record<string, unknown>>;
      readonly terms: Record<string, unknown>;
      readonly fee: string | null;
    }
  | {
      readonly kind: 'confirm';
      readonly contactId: string;
      readonly envelopeId: string;
      readonly terms: Record<string, unknown>;
      readonly fee: string | null;
    };

/**
 * The stored action as an ask or a confirm; 'not_an_ask' for any other request (a send, ordinary
 * terms, a near-statement), 'statement_invalid' for a statement that does not fit (never shortened).
 */
function storedOf(action: unknown): Stored | 'not_an_ask' | 'statement_invalid' {
  if (!isObject(action) || !isObject(action['args']) || !isObject(action['context'])) {
    return 'not_an_ask';
  }
  const { tool } = action;
  const args = action['args'];
  const context = action['context'];
  const terms = context['terms'];
  const scope = context['scope'];
  if (!isObject(terms) || !isObject(scope) || !isObject(scope['counterparty'])) return 'not_an_ask';
  const contactId = scope['counterparty']['agentId'];
  if (typeof contactId !== 'string' || !CONTACT.test(contactId)) return 'not_an_ask';
  const feeField = context['fee'];
  const fee = isObject(feeField) && typeof feeField['usd'] === 'string' ? feeField['usd'] : null;
  if (
    tool === PROPOSE_TOOL &&
    args['recordWhenAccepted'] === true &&
    typeof args['statement'] === 'string' &&
    args['to'] === contactId
  ) {
    const parties = terms['deliverables'];
    const asker =
      Array.isArray(parties) && isObject(parties[0]) ? (parties[0] as { by?: unknown }).by : null;
    if (typeof asker !== 'string' || asker === contactId) return 'not_an_ask';
    const statement = statementOf(terms, asker);
    if (statement === undefined) return 'not_an_ask';
    if (!statementFits(statement)) return 'statement_invalid';
    return { kind: 'ask', contactId, args, terms, fee };
  }
  if (
    tool === RESPOND_TOOL &&
    args['decision'] === 'accept' &&
    args['notarize'] !== true &&
    typeof args['envelopeId'] === 'string'
  ) {
    const statement = statementOf(terms, contactId);
    if (statement === undefined) return 'not_an_ask';
    if (!statementFits(statement)) return 'statement_invalid';
    return { kind: 'confirm', contactId, envelopeId: args['envelopeId'], terms, fee };
  }
  return 'not_an_ask';
}

const digestOf = (action: JsonValue): string | undefined => {
  try {
    return encodeHex(sha256(canonicalizeToBytes(action)));
  } catch {
    return undefined;
  }
};

/** A live pending request that is still exactly what was stored, as an ask or a confirm. */
async function livePending(
  port: LocalUiTermsPort,
  approvalId: string,
): Promise<
  | {
      readonly stored: Stored;
      readonly action: JsonValue;
      readonly digest: string;
      readonly entry: NonNullable<Awaited<ReturnType<LocalUiTermsPort['pending']>>>;
    }
  | LocalUiResult
> {
  const entry = await port.pending(approvalId);
  if (entry === undefined) return NOT_PENDING;
  const digest = digestOf(entry.action);
  if (digest === undefined || digest !== entry.storedDigest) return CHANGED;
  const stored = storedOf(entry.action);
  if (stored === 'not_an_ask') return NOT_AN_ASK;
  if (stored === 'statement_invalid') return STORED_STATEMENT_INVALID;
  return { stored, action: entry.action, digest, entry };
}

const isResult = (v: unknown): v is LocalUiResult =>
  isObject(v) && typeof v['status'] === 'number' && 'body' in v;

/** The review the sheet renders: every value from the stored request (I-5). */
async function review(port: LocalUiTermsPort, approvalId: string): Promise<LocalUiResult> {
  const live = await livePending(port, approvalId);
  if (isResult(live)) return live;
  const { stored, digest, entry } = live;
  const statement = stored.terms['subject'] as string;
  const version = stored.terms['version'];
  const validUntil = stored.terms['validUntil'];
  if (!wholeNumber(version) || !wholeNumber(validUntil)) return NOT_AN_ASK;
  const base: JsonObject = {
    status: 'review',
    kind: stored.kind,
    approvalId,
    actionDigest: digest,
    expiresAt: entry.expiresAt,
    contactId: stored.contactId,
  };
  if (stored.kind === 'ask') {
    return answer(200, {
      ...base,
      // Wave B audit F2: an ask the AI prepared may carry inbound text: untrusted, as a confirm.
      untrusted: { statement },
      version,
      validUntil,
      feeUsd: stored.fee,
      paid: stored.fee !== null,
    });
  }
  return answer(200, {
    ...base,
    envelopeId: stored.envelopeId,
    // The contact's words: untrusted content, only in this field (I-5).
    untrusted: { statement },
    version,
    validUntil,
    feeUsd: stored.fee,
    paid: stored.fee !== null,
  });
}

/** Core's fixed refusal codes, as the page's fixed codes (never an error's text). */
function refusal(result: Record<string, unknown>): LocalUiResult {
  switch (result['code']) {
    case 'INVALID_ARGUMENT':
      return STATEMENT_INVALID;
    case 'ASK_LIMIT':
      return wholeNumber(result['waiting'])
        ? answer(409, { error: 'ask_limit', waiting: result['waiting'] })
        : answer(409, { error: 'ask_limit' });
    case 'TERMS_WITHDRAWN':
      return fixed(409, 'withdrawn');
    case 'TERMS_DECLINED':
      return fixed(409, 'declined');
    case 'TERMS_EXPIRED':
      return fixed(409, 'expired');
    case 'TERMS_SUPERSEDED':
      return fixed(409, 'superseded');
    case 'USE_RESPOND_TO_TERMS':
      return fixed(409, 'answered');
    case 'APPROVAL_USED':
      return fixed(409, 'used');
    case 'APPROVAL_VOID':
      return fixed(409, 'void');
    case 'POLICY_DENIED':
      return fixed(409, 'policy_denied');
    case 'SPEND_CEILING':
      return fixed(409, 'spend_ceiling');
    case 'BUDGET_BROKEN':
      return fixed(409, 'budget_broken');
    case 'CARD_EXPIRED':
      return fixed(409, 'card_expired');
    case 'SEND_LIMIT':
      return fixed(429, 'send_limit');
    case 'NOTARIZE_UNAVAILABLE':
    case 'CHAIN_UNAVAILABLE':
      return UNAVAILABLE;
    default:
      return REFUSED;
  }
}

/** A thrown error as a fixed code; never its text (it could carry inbound text or a path). */
function thrown(error: unknown): LocalUiResult {
  if (error instanceof CoreError) {
    if (error.code === 'contact_not_found') return NOT_FOUND;
    if (error.code === 'agent_paused') return fixed(409, 'paused');
    return REFUSED;
  }
  return FAILED;
}

/** A core result that is not a plain answer: the fixed code for it. */
function otherOutcome(result: Record<string, unknown>): LocalUiResult {
  switch (result['status']) {
    case 'rejected':
      return refusal(result);
    case 'needs_credits':
      return fixed(409, 'needs_credits');
    case 'in_progress':
      return fixed(409, 'busy');
    case 'approval_state':
      return NOT_PENDING;
    default:
      return REFUSED;
  }
}

/**
 * AGREE-CREDITS (0.5.21 owner preview): core's `needs_credits` (nothing sent, nothing asked) on the
 * app's own ask. With a route to a test network, the free test credits claim the AI's first proof
 * makes (the same claimer: testnets only, once per agent and vault, the faucet's own limits; never
 * a bypass). `freeCredits: 'added'` tells the sheet to wait for them and send the same request
 * again; `paused` that the faucet can't add any now. Only the route's chain ID is passed.
 */
async function creditsOutcome(
  port: LocalUiTermsPort,
  result: Record<string, unknown>,
): Promise<LocalUiResult> {
  const topUp = result['topUp'];
  const chainId = isObject(topUp) ? topUp['chainId'] : undefined;
  if (typeof chainId !== 'number' || !Number.isSafeInteger(chainId)) {
    return fixed(409, 'needs_credits');
  }
  const outcome = await port.freeCredits(chainId);
  return outcome === 'none'
    ? fixed(409, 'needs_credits')
    : answer(409, { error: 'needs_credits', freeCredits: outcome });
}

/** A core result that is not a plain answer, with the free test credits claim on `needs_credits`. */
async function outcomeOf(
  port: LocalUiTermsPort,
  result: Record<string, unknown>,
): Promise<LocalUiResult> {
  return result['status'] === 'needs_credits' ? creditsOutcome(port, result) : otherOutcome(result);
}

/** The pending request a prepare call made, as the review; any other outcome as its fixed code. */
async function reviewOf(port: LocalUiTermsPort, result: unknown): Promise<LocalUiResult> {
  if (!isObject(result)) return FAILED;
  if (result['status'] === 'pending_approval' && typeof result['approvalId'] === 'string') {
    return review(port, result['approvalId']);
  }
  return outcomeOf(port, result);
}

/** Why an ask in this state cannot take this action (fixed codes). */
function askRefusal(state: AskState['state']): LocalUiResult {
  switch (state) {
    case 'declined':
      return fixed(409, 'declined');
    case 'withdrawn':
      return fixed(409, 'withdrawn');
    case 'expired':
      return fixed(409, 'expired');
    case 'changed':
      return fixed(409, 'changed');
    case 'confirmed_earlier_version':
    case 'confirmed_recording':
    case 'confirmed_waiting_credits':
    case 'confirmed_no_proof':
    case 'recorded':
    case 'agreed':
      return fixed(409, 'confirmed');
    default:
      return REFUSED;
  }
}

/** The ask an envelope names, on the side this action needs, in the state it needs. */
async function askFor(
  port: LocalUiTermsPort,
  envelopeId: string,
  side: AskState['side'],
  state: AskState['state'],
): Promise<AskState | LocalUiResult> {
  const ask = await port.askState(envelopeId);
  if (ask === undefined) return NOT_FOUND;
  if (ask.side !== side) return fixed(409, 'not_yours');
  if (ask.state !== state) return askRefusal(ask.state);
  return ask;
}

/** Runs a handler with the port, answering not_set_up without one and fixed codes on errors. */
function withPort(
  run: (port: LocalUiTermsPort, body: JsonObject) => Promise<LocalUiResult>,
): (context: LocalUiContext, body: JsonObject) => Promise<LocalUiResult> {
  return async (context, body) => {
    const port = context.terms;
    if (port === undefined) return UI_NOT_SET_UP;
    try {
      return await run(port, body);
    } catch (error) {
      return thrown(error);
    }
  };
}

// --- ask, change, review --------------------------------------------------------------------------

const ask = withPort(async (port, body) => {
  let contactId: unknown;
  let statement: unknown;
  let requestId: unknown;
  // Message mode: the words are the AI's own sent message, so the ask is recorded as AI-prepared
  // (shown in the untrusted frame); caps and approval stay the owner's.
  let fromMessage = false;
  if (exactly(body, ['contactId', 'statement', 'requestId'])) {
    ({ contactId, statement, requestId } = body);
    if (typeof contactId !== 'string' || !CONTACT.test(contactId)) return INVALID;
    if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return INVALID;
    if (typeof statement !== 'string') return INVALID;
  } else if (exactly(body, ['contactId', 'messageId', 'requestId'])) {
    const { messageId } = body;
    ({ contactId, requestId } = body);
    if (typeof contactId !== 'string' || !CONTACT.test(contactId)) return INVALID;
    if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return INVALID;
    if (typeof messageId !== 'string' || !ENVELOPE_ID.test(messageId)) return INVALID;
    fromMessage = true;
    statement = await port.sentText(contactId, messageId);
    if (statement === undefined) return NOT_FOUND;
  } else {
    return INVALID;
  }
  if (!statementFits(statement)) return STATEMENT_INVALID;
  const result = await port.propose(
    {
      to: contactId,
      statement,
      recordWhenAccepted: true,
      clientRequestId: `ui-ask:${requestId}`,
    },
    fromMessage ? OWNER_AI_WORDS : OWNER,
  );
  return reviewOf(port, result);
});

const change = withPort(async (port, body) => {
  if (!exactly(body, ['envelopeId', 'statement', 'requestId'])) return INVALID;
  const { envelopeId, statement, requestId } = body;
  if (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId)) return INVALID;
  if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return INVALID;
  if (typeof statement !== 'string') return INVALID;
  if (!statementFits(statement)) return STATEMENT_INVALID;
  const mine = await askFor(port, envelopeId, 'asker', 'waiting');
  if (isResult(mine)) return mine;
  const result = await port.propose(
    {
      to: mine.contactId,
      statement,
      recordWhenAccepted: true,
      revises: envelopeId,
      clientRequestId: `ui-change:${requestId}`,
    },
    OWNER,
  );
  return reviewOf(port, result);
});

const reviewStep = withPort(async (port, body) => {
  if (exactly(body, ['approvalId'])) {
    const { approvalId } = body;
    if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return INVALID;
    return review(port, approvalId);
  }
  if (!exactly(body, ['envelopeId', 'requestId'])) return INVALID;
  const { envelopeId, requestId } = body;
  if (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId)) return INVALID;
  if (typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) return INVALID;
  const theirs = await askFor(port, envelopeId, 'confirmer', 'open');
  if (isResult(theirs)) return theirs;
  const result = await port.respond({
    envelopeId,
    decision: 'accept',
    clientRequestId: `ui-confirm:${requestId}`,
  });
  return reviewOf(port, result);
});

// --- send -----------------------------------------------------------------------------------------

const send = withPort(async (port, body) => {
  if (!exactly(body, ['approvalId'])) return INVALID;
  const { approvalId } = body;
  if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return INVALID;
  const action = await port.storedAction(approvalId);
  if (action === undefined) return NOT_FOUND;
  const stored = storedOf(action as unknown as JsonValue);
  if (stored === 'not_an_ask') return NOT_AN_ASK;
  if (stored === 'statement_invalid') return STORED_STATEMENT_INVALID;
  // Only a request the owner approved with presence and core applied: core uses it once (I-4).
  if ((await port.approvalStatus(approvalId)) !== 'approved') return NOT_APPROVED;
  if (stored.kind === 'ask') {
    const a = stored.args;
    const result = await port.propose({
      to: stored.contactId,
      statement: a['statement'] as string,
      ...(typeof a['validUntil'] === 'string' ? { validUntil: a['validUntil'] } : {}),
      ...(typeof a['revises'] === 'string' ? { revises: a['revises'] } : {}),
      recordWhenAccepted: true,
      approvalId,
    });
    if (isObject(result) && result['status'] === 'ok' && typeof result['envelopeId'] === 'string') {
      const validUntil = result['validUntil'];
      return answer(200, {
        status: 'sent',
        envelopeId: result['envelopeId'],
        ...(wholeNumber(validUntil) ? { validUntil } : {}),
      });
    }
    return isObject(result) ? outcomeOf(port, result) : FAILED;
  }
  return runConfirm(port, stored.envelopeId, approvalId);
});

/** Core sends the accept under the applied approval (used once). */
async function runConfirm(
  port: LocalUiTermsPort,
  envelopeId: string,
  approvalId: string,
): Promise<LocalUiResult> {
  const result = await port.respond({ envelopeId, decision: 'accept', approvalId });
  if (isObject(result) && result['status'] === 'ok') {
    return answer(200, { status: 'confirmed', envelopeId });
  }
  return isObject(result) ? otherOutcome(result) : FAILED;
}

// --- decline, withdraw ----------------------------------------------------------------------------

const decline = withPort(async (port, body) => {
  if (!exactly(body, ['envelopeId'])) return INVALID;
  const { envelopeId } = body;
  if (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId)) return INVALID;
  const theirs = await askFor(port, envelopeId, 'confirmer', 'open');
  if (isResult(theirs)) return theirs;
  const result = await port.respond({ envelopeId, decision: 'reject' }, { by: 'owner' });
  if (!isObject(result)) return FAILED;
  if (result['status'] === 'ok') return answer(200, { status: 'declined' });
  // A recorded offer: the reject would be a REJECTED receipt, a commitment (08 §1).
  if (result['status'] === 'pending_approval') return fixed(409, 'recorded');
  return otherOutcome(result);
});

const withdraw = withPort(async (port, body) => {
  if (!exactly(body, ['envelopeId'])) return INVALID;
  const { envelopeId } = body;
  if (typeof envelopeId !== 'string' || !ENVELOPE_ID.test(envelopeId)) return INVALID;
  const mine = await askFor(port, envelopeId, 'asker', 'waiting');
  if (isResult(mine)) return mine;
  const result = await port.respond({ envelopeId, decision: 'reject' }, { by: 'owner' });
  if (!isObject(result)) return FAILED;
  if (result['status'] === 'ok' && result['withdrawn'] === true) {
    return answer(200, { status: 'withdrawn' });
  }
  return otherOutcome(result);
});

// --- cancel (Wave B audit F1) ---------------------------------------------------------------------

const cancel = withPort(async (port, body) => {
  if (!exactly(body, ['approvalId'])) return INVALID;
  const { approvalId } = body;
  if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return INVALID;
  const action = await port.storedAction(approvalId);
  if (action === undefined) return NOT_FOUND;
  // Only an ask or a change (a stored statement that does not fit is still an ask to dismiss).
  const stored = storedOf(action as unknown as JsonValue);
  if (stored === 'not_an_ask' || (stored !== 'statement_invalid' && stored.kind !== 'ask')) {
    return NOT_AN_ASK;
  }
  // Pending, or approved and never sent (Wave C audit C3: the app's send failed). Core voids an
  // approved one only while every part is unclaimed: a sent ask is never touched.
  const status = await port.approvalStatus(approvalId);
  if (status !== 'pending' && status !== 'approved') return NOT_PENDING;
  switch (await port.dismiss(approvalId)) {
    case 'dismissed':
      return answer(200, { status: 'cancelled' });
    case 'not_an_ask':
      return NOT_AN_ASK;
    default:
      return NOT_PENDING;
  }
});

// --- unsent (Fable 0.5.21 L1) ---------------------------------------------------------------------

/** At most this many approved, unsent asks are listed (the caps keep far fewer). */
const UNSENT_MAX = 20;

const unsent = withPort(async (port, body) => {
  if (!exactly(body, [])) return INVALID;
  const asks = (await port.unsent()).slice(0, UNSENT_MAX).map((a) => ({
    approvalId: a.approvalId,
    contactId: a.contactId,
    name: a.name,
    at: a.at,
  }));
  return answer(200, { status: 'ok', asks });
});

// --- confirm (presence) ---------------------------------------------------------------------------

/** `{approvalId, actionDigest}` exactly, else undefined. */
function confirmInput(
  request: LocalUiRequest,
): { readonly approvalId: string; readonly actionDigest: string } | undefined {
  if ([...request.query.keys()].length > 0) return undefined;
  const input = request.input;
  if (!exactly(input, ['approvalId', 'actionDigest'])) return undefined;
  const { approvalId, actionDigest } = input;
  if (typeof approvalId !== 'string' || !APPROVAL_ID.test(approvalId)) return undefined;
  if (typeof actionDigest !== 'string' || !DIGEST.test(actionDigest)) return undefined;
  return { approvalId, actionDigest };
}

/** The reviewed accept, still pending and still exactly the digest the sheet showed. */
async function reviewedConfirm(
  port: LocalUiTermsPort,
  input: { readonly approvalId: string; readonly actionDigest: string },
) {
  const live = await livePending(port, input.approvalId);
  if (isResult(live)) return live;
  if (live.digest !== input.actionDigest) return CHANGED;
  if (live.stored.kind !== 'confirm') return NOT_AN_ASK;
  return { ...live, stored: live.stored };
}

async function confirmPrecheck(
  context: LocalUiContext,
  request: LocalUiRequest,
): Promise<LocalUiResult | undefined> {
  const input = confirmInput(request);
  if (input === undefined) return INVALID;
  const port = context.terms;
  if (port === undefined) return UI_NOT_SET_UP;
  try {
    const live = await reviewedConfirm(port, input);
    return isResult(live) ? live : undefined;
  } catch (error) {
    return thrown(error);
  }
}

async function confirm(
  context: LocalUiContext,
  request: LocalUiRequest,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  const input = confirmInput(request);
  if (input === undefined) return INVALID;
  const port = context.terms;
  if (port === undefined) return UI_NOT_SET_UP;
  const ownerContext = await context.ownerContext();
  if (ownerContext === undefined) return UI_NOT_SET_UP;
  let live: Exclude<Awaited<ReturnType<typeof reviewedConfirm>>, LocalUiResult>;
  try {
    const got = await reviewedConfirm(port, input);
    if (isResult(got)) return got;
    live = got;
  } catch (error) {
    return thrown(error);
  }
  // One approval.decide (approve) over exactly the stored action the sheet showed (04 §3.4.1).
  const operation = buildApprovalOperation(
    ownerContext,
    [
      {
        approvalId: input.approvalId,
        action: live.action,
        storedDigest: live.entry.storedDigest,
        decision: 'approve',
        commitment: live.entry.commitment,
        summary: live.entry.summary,
        requestExpiresAt: live.entry.expiresAt,
      },
    ],
    { nowSeconds: () => Math.floor(context.now() / 1000) },
  );
  const [signature] = await owner.sign({ lines: operation.lines }, [
    { kind: 'owner-action', action: operation.body },
  ]);
  if (signature?.kind !== 'owner-action') return NOT_APPLIED;
  const outcome = await context.applyOwnerAction(signature.signed);
  if (outcome.status !== 'applied') return NOT_APPLIED;
  try {
    return await runConfirm(port, live.stored.envelopeId, input.approvalId);
  } catch (error) {
    return thrown(error);
  }
}

// --- routes ---------------------------------------------------------------------------------------

const termsRoute = (
  step: LocalUiTermsRoute['step'],
  handler: LocalUiTermsRoute['handler'],
): LocalUiTermsRoute =>
  Object.freeze<LocalUiTermsRoute>({
    method: 'POST',
    path: TERMS_PATHS[step],
    presence: 'terms-answer',
    step,
    handler,
  });

export const termsAskRoute = termsRoute('ask', ask);
export const termsChangeRoute = termsRoute('change', change);
export const termsReviewRoute = termsRoute('review', reviewStep);
export const termsSendRoute = termsRoute('send', send);
export const termsDeclineRoute = termsRoute('decline', decline);
export const termsWithdrawRoute = termsRoute('withdraw', withdraw);
export const termsCancelRoute = termsRoute('cancel', cancel);
export const termsUnsentRoute = termsRoute('unsent', unsent);

export const termsConfirmRoute: LocalUiOwnerRoute = Object.freeze<LocalUiOwnerRoute>({
  method: 'POST',
  path: TERMS_CONFIRM_PATH,
  presence: true,
  precheck: confirmPrecheck,
  // A fixed line of the route's own words: never the statement or a name (I-5).
  sheetDetail: () => 'Confirm an agreement',
  handler: confirm,
});

export const termsRoutes: readonly LocalUiRoute[] = Object.freeze([
  termsAskRoute,
  termsChangeRoute,
  termsReviewRoute,
  termsSendRoute,
  termsDeclineRoute,
  termsWithdrawRoute,
  termsCancelRoute,
  termsUnsentRoute,
  termsConfirmRoute,
]);
