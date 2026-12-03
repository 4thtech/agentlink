// Fixed text, refusal codes and the core-error mapping of the terms tools (M1-9q; 06 §2.2a, §2.5;
// 11 §6.1 "Commitments"; D-55).
//
// I-5: the subject, deliverables, price, deadlines and notes of any offer are the counterparty's (or
// the agent's) text. None of it reaches a summary, `nextStep`, error or log line. The only inserted
// values are a contact name under the 06 §2.1 rule (made one line), a version number and dates we
// format ourselves. Codes are fixed constants, never values.
//
// The M1a approval summaries are the 11 §6.1 commitment sentences without their "Review and
// approve: {url}" tail: M1a has no URL (D-73 (3)), and the fixed `nextStep` names the owner's
// `agentlink approve` command instead (06 §2.5 step 2). Moving these sentences into the copy sheet
// is M1-9g's (owner of strings/ after M1-9o/p/q).
import {
  CoreError,
  type CommitmentCard,
  type ProposeTermsResult,
  type TermsCode,
  type TermsProof,
} from '@4thtech-io/core';
import { renderRef, type ContactRef } from './contacts.js';
import type { ToolContext } from './context.js';
import { approvalStateOf } from './get-approval.js';
import { INVITE_TEXT, waitingOwner } from './invite-common.js';
import type { PayPageConfig } from '@4thtech-io/chain';
import { needsCredits, notarizeOutput, proofRefusal, proofThrown } from './proofs-common.js';
import {
  fail,
  internalError,
  invalidArgument,
  ok,
  pendingApproval,
  type HandlerOutput,
} from './result.js';
import { SEND_TEXT, sendLimit } from './send.js';
import { copy, formatDate } from './strings/index.js';
import { TOOL_TEXT, noOwnerCard } from './text.js';
import { isStatementTerms } from '@4thtech-io/types';
import { removeInvisible } from './untrusted.js';

export const TERMS_TEXT = Object.freeze({
  // M1-9d-3: `notarize` where no proof can be added: no proof support on this machine, or a
  // rejection with proof (not available; M1-9d-5 adds proof on a counter, a firm offer).
  notarizeUnavailable: "Adding proof to this isn't available here, so nothing was sent.",
  notarizeUnavailableNextStep:
    'Call again without notarize to send it without proof. Proof works on a firm offer (agentlink_propose_terms, or agentlink_respond_to_terms with decision counter) and on an acceptance.',
  // M1-9d-3: the terms went out, only their proof did not (as agentlink_send, IR-M1-9d-2 M2).
  proofFailed: 'Its proof was not added.',
  proofFailedNextStep:
    'The terms are already sent. Call the same tool again with the same arguments and approvalId to add the proof; if it keeps failing, tell the user.',
  noCreditsSentNothing: 'Nothing was sent.',
  // Refusals (06 §2.2a; 04 §3.4.2). Nothing was sent or recorded in any of them.
  useRespond:
    'That offer is not your own newest unanswered offer to this contact, so nothing was sent.',
  useRespondNextStep:
    "To answer the contact's offer, call agentlink_respond_to_terms with decision counter.",
  superseded: 'A newer version of these terms exists, so nothing was sent.',
  supersededNextStep:
    'Call agentlink_inbox to see the newest version. Answer it only if the user asks you to.',
  expired: 'These terms have expired, so nothing was sent.',
  expiredNextStep: 'Tell the user. If they still want a deal, either side can send a new offer.',
  notAParty: "This AgentLink ID isn't one of the two sides of those terms, so nothing was sent.",
  notAPartyNextStep: 'Check the envelopeId from agentlink_inbox and call again.',
  notRecorded: "Their acceptance has no proof record yet, so there's nothing to add yours to.",
  notRecordedNextStep: 'Nothing else is needed now. Tell the user their acceptance arrived.',
  usedNextStep:
    'Nothing else is needed. If the user wants to accept again, call without approvalId and the owner decides again.',
  approvalVoid: "That approval can't be used for this answer any more, so nothing was sent.",
  approvalVoidNextStep:
    'The terms, the contact or the decision changed since the owner looked. Tell the user, and call again without approvalId only if they ask you to.',
  notFound: "I couldn't find that offer from a contact, so nothing was sent.",
  notFoundNextStep:
    'Call agentlink_inbox to see received offers, then use the envelopeId it shows.',
  rulesNextStep: 'Tell the user. Only they can change their AgentLink rules.',
  // D-160 "Ask to confirm" (06 §2.2a, §6.1; 11 §5.16). Never the asked text (I-5).
  withdrawn: 'The sender withdrew this ask, so nothing was sent.',
  withdrawnNextStep:
    'Tell the user it was withdrawn. If they still want it, the contact can send a new ask.',
  declined: 'You declined this ask earlier, and that is final for it, so nothing was sent.',
  declinedNextStep: 'Tell the user. If they changed their mind, ask the contact to send a new ask.',
  askLimit: (waiting: number): string =>
    `You have ${String(waiting)} asks waiting for your owner. Ask your owner to answer them in the AgentLink app first.`,
  askLimitNextStep:
    'Tell the user. Nothing was sent. Prepare more asks only after the owner has answered the waiting ones in the AgentLink app.',
  askStatementTooLong:
    'An ask fits in 160 characters on one line. For longer agreements, propose terms instead.',
  // Successes.
  offerSent: (version: number, name: string, date: string): string =>
    `Sent version ${String(version)} of your terms. ${copy('chat.commitment.waiting', {
      contactName: name,
      date,
    })}`,
  counterSent: (version: number, name: string): string =>
    `Sent version ${String(version)} of the terms to ${name}. They can accept it, reject it or send a new version.`,
  accepted: (version: number, name: string): string =>
    `Accepted version ${String(version)} of the terms from ${name}.`,
  // Approval summaries (11 §6.1 "Commitments", M1a form without the URL).
  askAccept: (version: number, name: string): string =>
    `Accepting ${name}'s terms (version ${String(version)}) commits you. One approval covers your acceptance and its proof.`,
  askConfirm: (version: number, name: string): string =>
    `${name} accepted your terms (version ${String(version)}) and recorded it. Adding your acceptance makes this a proof of agreement and commits you.`,
  askFirmOffer: (name: string): string =>
    `Sending a firm offer with proof to ${name} commits you if they accept. One approval covers the offer and its proof.`,
  firmOfferSent: (version: number, name: string, date: string): string =>
    `Sent version ${String(version)} of your terms as a firm offer. ${copy(
      'chat.commitment.waiting',
      {
        contactName: name,
        date,
      },
    )}`,
  // M1-9d-5: a counter sent with proof is a firm offer (06 §2.2a).
  firmCounterSent: (version: number, name: string): string =>
    `Sent version ${String(version)} of the terms to ${name} as a firm offer. They can accept it, reject it or send a new version.`,
  // D-160: asking and confirming are the owner's, in the app (I-4); the AI only prepares them.
  // IR 0.5.21 L2: the price comes from the server's quote in the result when it has one; otherwise
  // "about $0.10" (it is less on some test networks).
  askPrepared: (name: string, price?: string): string =>
    `Ready to ask ${name} to confirm. Nothing is sent yet: the owner approves it in the AgentLink app, and the app then sends it. A proof of the agreement costs ${price ?? 'about $0.10'}, paid by you only after ${name} confirms; nothing is charged if they decline or do not answer.`,
  // D-160 (AGREE-E2E f; IR 0.5.21 L3, Fable L2): once the owner approves an ask in the app, the app
  // sends it. A call with the approvalId sends only that already-approved ask, if the app could not.
  // Kept short: it follows the CLI's approval next step and the check hint in one nextStep, which
  // must fit MAX_TOOL_TEXT_CHARS (500) with the longest agent name and the approval link, or the
  // whole result fails validation and the AI sees an error instead of pending_approval.
  askAfterApproval:
    'Once approved, the app sends it. If it could not, calling again with approvalId sends only that already-approved ask.',
  askSent: (version: number, name: string, date: string): string =>
    `Asked ${name} to confirm (version ${String(version)}), valid until ${date}. The proof is recorded only after they confirm, and nothing is charged if they decline or do not answer.`,
  askConfirmStatement: (name: string): string =>
    `${name} asks you to confirm something. Confirming commits you, and only the owner can confirm it, in the AgentLink app. It is free for you.`,
  // Fable 0.5.21 L3: an ask reported again by its approvalId, in its current state.
  askReported: (state: string, version: number, name: string, date: string): string | undefined => {
    switch (state) {
      case 'withdrawn':
        return `Your ask to ${name} (version ${String(version)}) was withdrawn. Nothing is recorded and nothing is charged.`;
      case 'declined':
        return `${name} declined your ask (version ${String(version)}). Nothing is recorded and nothing is charged.`;
      case 'expired':
        return `Your ask to ${name} (version ${String(version)}) expired on ${date} without an answer. Nothing is recorded and nothing is charged.`;
      case 'changed':
        return `Your ask to ${name} (version ${String(version)}) was replaced by a newer version.`;
      case 'confirmed_recording':
        return `${name} confirmed your ask (version ${String(version)}). The proof is being recorded.`;
      case 'confirmed_waiting_credits':
        return `${name} confirmed your ask (version ${String(version)}). The proof is recorded once there are enough credits.`;
      case 'confirmed_no_proof':
        return `${name} confirmed your ask (version ${String(version)}), but no proof was recorded in time. Nothing is charged.`;
      case 'confirmed_earlier_version':
        return `${name} confirmed an earlier version of your ask. That version is not recorded.`;
      case 'recorded':
        return `${name} confirmed your ask (version ${String(version)}) and the proof is recorded.`;
      default:
        return undefined; // `waiting`: askSent
    }
  },
  askWithdrawn: (name: string): string =>
    `Withdrew your ask to ${name}. Nothing is recorded and nothing is charged.`,
  askLate: (version: number, newVersion: number, name: string): string =>
    `${name} accepted version ${String(version)} after you sent version ${String(newVersion)}. The owner reviews it before your acceptance is added.`,
});

/** A shown contact name (06 §2.1 rule), kept to one line for a summary. */
export const oneLineName = (shown: string): string =>
  removeInvisible(shown).replace(/\s+/g, ' ').trim();

export const nameOf = (ref: ContactRef): string => oneLineName(renderRef(ref));

/** Our date for a unix-seconds instant, e.g. "20 Oct". */
export const dateOf = (seconds: number): string => formatDate(new Date(seconds * 1000));

/** Strict RFC 3339 UTC with whole seconds (the 06 §2.2a `validUntil` form). */
export const isoOf = (seconds: number): string =>
  new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** The approval summary for a pending commitment, from the core's card data (06 §2.2a, 11 §6.1). */
export function askSummary(card: CommitmentCard): string {
  const name = oneLineName(card.counterparty.shown);
  if (card.lateAccept !== null) {
    return TERMS_TEXT.askLate(
      card.lateAccept.acceptedVersion,
      card.lateAccept.newestOwnVersion,
      name,
    );
  }
  // D-160: the confirm of a statement ask is the owner's, in the app (no URL, no terms text).
  if (card.decision === 'accept' && isStatementTerms(card.terms, card.counterparty.agentId)) {
    return TERMS_TEXT.askConfirmStatement(name);
  }
  return card.decision === 'confirm'
    ? TERMS_TEXT.askConfirm(card.version, name)
    : TERMS_TEXT.askAccept(card.version, name);
}

/**
 * The fixed result for a core refusal code. `accepting` picks the commitments wording of
 * POLICY_DENIED (11 §6.1 "Your rules don't let this agent accept terms").
 */
export function termsRefusal(
  code: TermsCode,
  accepting: boolean,
  fields: Readonly<Record<string, unknown>> = {},
): HandlerOutput {
  switch (code) {
    case 'INVALID_ARGUMENT':
      return invalidArgument();
    case 'USE_RESPOND_TO_TERMS':
      return fail('error', TERMS_TEXT.useRespond, TERMS_TEXT.useRespondNextStep, code);
    case 'TERMS_SUPERSEDED':
      return fail('rejected', TERMS_TEXT.superseded, TERMS_TEXT.supersededNextStep, code);
    case 'TERMS_WITHDRAWN':
      return fail('rejected', TERMS_TEXT.withdrawn, TERMS_TEXT.withdrawnNextStep, code);
    case 'TERMS_DECLINED':
      return fail('rejected', TERMS_TEXT.declined, TERMS_TEXT.declinedNextStep, code);
    case 'ASK_LIMIT': {
      const waiting = typeof fields['waiting'] === 'number' ? fields['waiting'] : 3;
      return fail('rejected', TERMS_TEXT.askLimit(waiting), TERMS_TEXT.askLimitNextStep, code, {
        waiting,
      });
    }
    case 'TERMS_EXPIRED':
      return fail('rejected', TERMS_TEXT.expired, TERMS_TEXT.expiredNextStep, code);
    case 'NOT_A_PARTY':
      return fail('rejected', TERMS_TEXT.notAParty, TERMS_TEXT.notAPartyNextStep, code);
    case 'NOT_RECORDED':
      return fail('rejected', TERMS_TEXT.notRecorded, TERMS_TEXT.notRecordedNextStep, code);
    case 'APPROVAL_USED':
      return fail('rejected', copy('chat.commitment.used'), TERMS_TEXT.usedNextStep, code, fields);
    case 'APPROVAL_VOID':
      return fail('rejected', TERMS_TEXT.approvalVoid, TERMS_TEXT.approvalVoidNextStep, code);
    case 'POLICY_DENIED':
      return accepting
        ? fail('rejected', copy('chat.status.rejected.rules'), TERMS_TEXT.rulesNextStep, code)
        : fail('rejected', SEND_TEXT.policyDenied, SEND_TEXT.policyDeniedNextStep, code);
    case 'IDEMPOTENCY_KEY_REUSED':
      // The same wording and code as agentlink_send (06 §1 rule 6).
      return fail('rejected', SEND_TEXT.keyReused, SEND_TEXT.keyReusedNextStep, code);
    case 'SPEND_CEILING':
      // D-156: over a hard ceiling the owner set; never an approval.
      return proofRefusal(code, fields);
    case 'BUDGET_BROKEN':
      // BUDGET-BROKEN-UX: the spending record cannot be read; never an approval.
      return proofRefusal(code);
    case 'CHAIN_UNAVAILABLE':
    case 'CARD_EXPIRED':
      // The proof could not be priced or would not verify (M1-9d-3): nothing was sent or asked.
      return proofRefusal(code);
    case 'NOTARIZE_UNAVAILABLE':
      // No proof platform, or a counter or reject with notarize: nothing was sent (M1-9d-3).
      return fail(
        'error',
        TERMS_TEXT.notarizeUnavailable,
        TERMS_TEXT.notarizeUnavailableNextStep,
        code,
      );
    default:
      // A code this version does not know: fixed text, never undefined (IR-M1-9p-1 F03).
      return internalError();
  }
}

/** ProofStatus statuses (06 §2.4) of a terms result's `proof`. */
const PROOF_STATUSES: ReadonlySet<string> = new Set([
  'ok',
  'pending_approval',
  'needs_credits',
  'submitted',
  'error',
]);
const PROOF_PENDING: ReadonlySet<string> = new Set(['ok', 'needs_credits', 'submitted']);

/** The ProofStatus fields of a proof tool output, for the `proof` of a terms result. */
function proofObject(result: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const { status, advanced, recordId, fee, receipts } = result;
  return {
    status: typeof status === 'string' && PROOF_STATUSES.has(status) ? status : 'error',
    ...(advanced === undefined ? {} : { advanced }),
    ...(recordId === undefined ? {} : { recordId }),
    ...(fee === undefined ? {} : { fee }),
    receipts: Array.isArray(receipts) ? receipts : [],
  };
}

/**
 * `needs_credits` before anything was sent or asked (06 §2.4, D-111; M1-9d-3): the fixed credits
 * text with the top-up link in `nextStep`, and `proof`. M1-9d-4: the link is also a structured
 * field, in agentlink_send's form (06 §2.1 `topUpUrl` with `agentAddress`, D-113), never `url`,
 * which is reserved for the local approval page's origins (result.ts). While the pay page is not
 * live there is no link, and neither field is set.
 */
export function termsNeedsCredits(
  agentId: string,
  route: { readonly feeUsd?: string } | undefined,
  payPage?: PayPageConfig,
): HandlerOutput {
  const out = needsCredits(agentId, route, {}, payPage).result;
  const link = out['topUpUrl'];
  return {
    result: {
      status: out.status,
      summary: `${out.summary} ${TERMS_TEXT.noCreditsSentNothing}`,
      ...(out.nextStep === undefined ? {} : { nextStep: out.nextStep }),
      ...(typeof link === 'string' ? { agentAddress: out['agentAddress'], topUpUrl: link } : {}),
      proof: { status: 'needs_credits', receipts: [] },
    },
  };
}

/**
 * A sent terms result with its Record (06 §2.2a `proof`; M1-9d-3), folded as agentlink_send folds
 * its proof: the result's status is the proof's when it is not `ok`, the summary adds the proof's
 * fixed text, and a proof that failed after the terms went out is fixed text with a fixed code,
 * never INTERNAL and never "nothing was sent". `fields` are the terms fields.
 */
export function termsWithProof(
  summary: string,
  fields: Readonly<Record<string, unknown>>,
  proof: TermsProof | undefined,
  context: ToolContext,
  agentId: string,
  contactName: string | undefined,
): HandlerOutput {
  if (proof === undefined) return ok(summary, fields);
  let out: HandlerOutput;
  try {
    out = notarizeOutput(proof, context, agentId, {
      ...(contactName === undefined ? {} : { contactName }),
    });
  } catch (error) {
    try {
      out = proofThrown(error);
    } catch {
      out = { result: { status: 'error', summary: '', code: 'PROOF_FAILED' } };
    }
  }
  if (!PROOF_PENDING.has(out.result.status)) {
    const code =
      typeof out.result.code === 'string' && out.result.code !== 'INTERNAL'
        ? out.result.code
        : 'PROOF_FAILED';
    return {
      result: {
        ...fields,
        status: 'error',
        summary: `${summary} ${TERMS_TEXT.proofFailed}`,
        nextStep: TERMS_TEXT.proofFailedNextStep,
        code,
        proof: { ...proofObject(out.result), status: 'error' },
      },
    };
  }
  const { status, summary: proofSummary, nextStep, code } = out.result;
  return {
    result: {
      ...fields,
      status,
      summary: `${summary} ${String(proofSummary)}`,
      ...(nextStep === undefined ? {} : { nextStep }),
      ...(code === undefined ? {} : { code }),
      proof: proofObject(out.result),
    },
  };
}

/** Another call holds this clientRequestId: nothing more was done (as agentlink_send; 07 §3.3). */
export const termsInProgress = (): HandlerOutput =>
  fail('error', SEND_TEXT.inProgress, SEND_TEXT.inProgressNextStep, 'IN_PROGRESS');

/**
 * A repeat of a call whose kept result was `pending_approval`, after that approval stopped being
 * pending (07 §3.3 "Stale approvals"): the approval's current state as `agentlink_get_approval`
 * reports it (06 §2.5), never the stale result. Fixed text only.
 */
export function termsApprovalState(
  context: ToolContext,
  tool: string,
  stale: Extract<ProposeTermsResult, { status: 'approval_state' }>,
): HandlerOutput {
  const mapped = approvalStateOf(stale.approval);
  if (mapped === 'not_found') {
    return fail('not_found', TOOL_TEXT.approvalNotFound, TOOL_TEXT.approvalNotFoundNextStep);
  }
  switch (mapped.approval) {
    case 'pending':
      return pendingApproval(context, stale.approvalId, TOOL_TEXT.approvalPending);
    case 'approved':
      return {
        result: {
          status: 'pending_approval',
          summary: TOOL_TEXT.approvalApproved,
          approvalId: stale.approvalId,
          nextStep: TOOL_TEXT.approvalFinishTool
            .split('{tool}')
            .join(tool)
            .split('{approvalId}')
            .join(stale.approvalId),
        },
      };
    case 'denied':
      return fail('rejected', TOOL_TEXT.approvalDenied, TERMS_TEXT.approvalVoidNextStep);
    default:
      return fail(
        'rejected',
        mapped.used === true ? copy('chat.commitment.used') : TOOL_TEXT.approvalExpired,
        mapped.used === true ? TERMS_TEXT.usedNextStep : TERMS_TEXT.approvalVoidNextStep,
      );
  }
}

/** The contact is not active or its pairing is not complete: nothing is sent. */
export const contactNotReady = (): HandlerOutput =>
  fail('error', SEND_TEXT.contactNotReady, SEND_TEXT.contactNotReadyNextStep, 'CONTACT_NOT_READY');

/** The fixed result for a thrown core error, or undefined (the caller rethrows → INTERNAL). */
export function termsCoreError(error: unknown): HandlerOutput | undefined {
  if (!(error instanceof CoreError)) return undefined;
  switch (error.code) {
    case 'transport_unavailable':
      return fail('error', copy('chat.status.error.network'), SEND_TEXT.networkNextStep, 'NETWORK');
    case 'identity_missing':
      return fail('needs_setup', noOwnerCard().summary, noOwnerCard().nextStep);
    case 'identity_revoked':
      return fail('error', SEND_TEXT.revoked, SEND_TEXT.revokedNextStep, 'AGENT_REVOKED');
    case 'rotation_pending':
    case 'key_epoch_mismatch':
    case 'concurrent_rotation':
      return fail(
        'rejected',
        INVITE_TEXT.cannotSend,
        INVITE_TEXT.cannotSendNextStep,
        'AGENT_CANNOT_SEND',
      );
    case 'contact_not_active':
      return contactNotReady();
    // SEC-INVITE-CAPS (D-156): no terms with a contact that waits for the owner's Keep.
    case 'contact_waiting_owner':
      return waitingOwner();
    case 'contact_not_found':
      return fail('not_found', TOOL_TEXT.contactNotFound, TOOL_TEXT.contactNotFoundNextStep);
    case 'envelope_too_large':
      return fail('error', SEND_TEXT.tooLarge, SEND_TEXT.tooLargeNextStep, 'MESSAGE_TOO_LARGE');
    case 'payload_invalid':
      return invalidArgument();
    // The scope expired while the owner request was being stored (M1-32-d): the terms' refusal.
    case 'approval_scope_expired':
      return termsRefusal('TERMS_EXPIRED', true);
    default:
      return undefined;
  }
}

// ---- Names instead of addresses (M1-22-b; 06 §2.1, §4; 11 §5) -------------------------------------

/** Our own agent in a summary or a role field (11 §5: the user is "you"). */
export const YOU = 'you';
/** A paired contact whose shown name came out empty after the one-line cleaning. */
export const A_CONTACT = 'a contact';

/** The 04 §2 address form: `0x` and 40 lowercase hex characters. */
const ADDRESS = /^0x[0-9a-f]{40}$/;

/**
 * Who an agent address is, in words: "you" for our own agent, the contact's shown name (06 §2.1
 * rule: owner alias or restricted name, with its label) for a paired contact, or "a contact" when
 * that name is empty. An address that is neither returns undefined: it is never shown outside the
 * untrusted block (I-5), so the caller leaves it out.
 */
export function addressLabel(
  address: unknown,
  selfId: string,
  contacts: ReadonlyMap<string, ContactRef>,
): string | undefined {
  if (typeof address !== 'string' || !ADDRESS.test(address)) return undefined;
  if (address === selfId) return YOU;
  const ref = contacts.get(address);
  if (ref === undefined) return undefined;
  return oneLineName(ref.name) === '' ? A_CONTACT : nameOf(ref);
}

/**
 * SEC-TERMS-CAPS (D-156): an offer, accept or reject over an outgoing cap, in the agentlink_send
 * words (the cap, `name` for a per-contact cap, the time a slot frees). The typed fields stay out:
 * the terms tools keep their output schema; the words carry the same facts.
 */
export function termsSendLimit(
  result: {
    readonly code: string;
    readonly limit?: string;
    readonly max?: number;
    readonly retryAt?: string;
  },
  name: string,
): HandlerOutput {
  return sendLimit({ limit: result.limit, max: result.max, retryAt: result.retryAt }, name, false);
}

/** D-156: the SPEND_CEILING fields of a terms refusal (the ceiling and its amount), or none. */
export function ceilingOf(result: {
  readonly code: string;
  readonly ceiling?: string;
  readonly limitUsd?: string;
  readonly waiting?: number;
}): Readonly<Record<string, unknown>> {
  if (result.code === 'ASK_LIMIT') {
    return result.waiting === undefined ? {} : { waiting: result.waiting };
  }
  if (result.code !== 'SPEND_CEILING') return {};
  return {
    ...(result.ceiling === undefined ? {} : { ceiling: result.ceiling }),
    ...(result.limitUsd === undefined ? {} : { limitUsd: result.limitUsd }),
  };
}

/** The longest statement of an ask, in code points (06 §2.2a; 11 §5.16). */
export const ASK_STATEMENT_MAX = 160;
/** The longest validity of an ask (06 §2.2a): 7 days. */
export const ASK_MAX_VALIDITY_SECONDS = 604_800;

/** One line of text: no control, line-break or invisible format characters. */
const NOT_ONE_LINE = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/** Whether `text` fits a statement ask: 1 to 160 code points on one line. */
export const isAskStatement = (text: unknown): text is string =>
  typeof text === 'string' &&
  text.trim().length > 0 &&
  Array.from(text).length <= ASK_STATEMENT_MAX &&
  !NOT_ONE_LINE.test(text);

/**
 * Terms input with the statement shape of 04 §3.4 (one deliverable by "me", the subject equal to its
 * description, no price, no deadlines): a statement is only ever sent as an ask (06 §2.2a), so
 * `terms` and a `counter` of this shape are refused before the core is called.
 */
export function looksLikeStatement(terms: unknown): boolean {
  if (typeof terms !== 'object' || terms === null) return false;
  const t = terms as Record<string, unknown>;
  const d = t['deliverables'];
  if (!Array.isArray(d) || d.length !== 1) return false;
  const only = d[0] as Record<string, unknown> | undefined;
  return (
    only !== undefined &&
    only['by'] === 'me' &&
    only['plaintextSha256'] === undefined &&
    typeof t['subject'] === 'string' &&
    t['subject'] === only['description'] &&
    t['price'] === undefined &&
    (t['deadlines'] === undefined || (Array.isArray(t['deadlines']) && t['deadlines'].length === 0))
  );
}

/** A strict `validUntil` (UTC, whole seconds) within `ASK_MAX_VALIDITY_SECONDS` after `now`. */
export function askValidUntilOk(validUntil: string, now: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(validUntil)) return false;
  const at = Date.parse(validUntil) / 1000;
  return Number.isFinite(at) && at > now && at <= now + ASK_MAX_VALIDITY_SECONDS;
}
