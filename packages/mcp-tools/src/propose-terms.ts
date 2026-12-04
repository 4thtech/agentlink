// `agentlink_propose_terms` (06 §2.2a, §2.0; 04 §3.4; D-55, D-74; M1-9q).
//
// 1. The schema (registry) already checked `TermsInput` field by field; the core re-checks it with
//    its strict zod schema and refuses anything not canonical (INVALID_ARGUMENT, never rewritten).
// 2. The `to` argument is resolved to an active, paired contact (ID or shown name; AMBIGUOUS_CONTACT).
// 3. Core `proposeTerms` (M1-32) fills `termsId`, `version`, `parties`, `previousTermsHash` and
//    `termsHash`, checks `revises` (only the caller's own newest unanswered offer, else
//    USE_RESPOND_TO_TERMS) and sends the `offer`. Free and not a commitment.
// 4. With `notarize` (M1-9d-3): a firm offer, a commitment. The core quotes the proof first
//    (`needs_credits`: nothing sent, nothing asked), then asks the owner once for the offer and
//    its proof (`pending_approval`, the 11 §5.6 proof lines in the summary); the call again with
//    the approvalId sends the offer and adds its proof (`proof`, a ProofStatus).
//
// `clientRequestId` goes to the core, which makes the call idempotent (M1-32-b; 06 §1 rule 6,
// 07 §3.3): a repeat returns the original result and sends nothing; another request under the key is
// IDEMPOTENCY_KEY_REUSED; a concurrent repeat is IN_PROGRESS, as for agentlink_send.
//
// 5. `needs_credits` (M1-36i-d, D-120 (3)): the first one with a testnet route claims free test
//    credits once, as agentlink_notarize and agentlink_send do (proofs-common `claimFreeCredits`).
//    Nothing was sent or asked, and the core does not keep a `needs_credits` result under the
//    clientRequestId, so the next step is the same call again a minute later. No wait and no retry
//    in this call: a firm offer still asks the owner first, and the call stays short.
//
// I-5, I-7: the terms, the note and the `to` query are agent-written (steerable) text; none of it
// reaches a summary, `nextStep`, error or log line.
import type { NotarizeResult, ProposeTermsInput, ProposeTermsResult } from '@4thtech-io/core';
import { contactRef, resolveContact } from './contacts.js';
import type { ToolContext } from './context.js';
import {
  internalError,
  invalidArgument,
  notAvailable,
  ok,
  pendingApproval,
  type HandlerOutput,
} from './result.js';
import {
  TERMS_TEXT,
  askValidUntilOk,
  contactNotReady,
  isAskStatement,
  looksLikeStatement,
  dateOf,
  isoOf,
  nameOf,
  termsApprovalState,
  termsCoreError,
  termsInProgress,
  termsNeedsCredits,
  ceilingOf,
  termsRefusal,
  termsSendLimit,
  termsWithProof,
} from './terms-common.js';
import { PROOF_TEXT, claimFreeCredits, dollars } from './proofs-common.js';
import { proofDisclosure, withDisclosure } from './strings/privacy.js';
import { noOwnerResult } from './text.js';

/** M1-36i-d: the terms tools' free test credits text (11 §5: no service name, "gas" or "token"). */
export const TERMS_FREE_CREDITS_TEXT = Object.freeze({
  added: 'Added free test credits so you can try proof.',
  addedNothingSent: 'Nothing was sent yet.',
  addedProposeNextStep:
    'In about a minute, call agentlink_propose_terms again with the same arguments to send the offer with its proof.',
  addedRespondNextStep:
    'In about a minute, call agentlink_respond_to_terms again with the same arguments to send the answer with its proof.',
  pausedProposeNextStep:
    'Tell the user free test credits are paused right now, so the offer with proof has to wait. Try again later, or ask the user whether to send the offer without proof.',
  pausedRespondNextStep:
    'Tell the user free test credits are paused right now, so the answer with proof has to wait. Try again later, or ask the user whether to answer without proof.',
});

type TermsTool = 'agentlink_propose_terms' | 'agentlink_respond_to_terms';

/**
 * A terms tool's `needs_credits` (nothing sent, nothing asked), after the free test credits claim
 * (M1-36i-d): `added` says so with the terms tool's own next step and no top-up link; `paused`
 * adds the paused sentence; `none` (claimed before, not a testnet, no route, a failed claim) is the
 * unchanged `termsNeedsCredits` result. Fixed text only (I-5).
 */
export async function termsNeedsCreditsAfterClaim(
  result: Extract<ProposeTermsResult, { status: 'needs_credits' }>,
  context: ToolContext,
  agentId: string,
  tool: TermsTool,
): Promise<HandlerOutput> {
  const plain = termsNeedsCredits(agentId, result.topUp, context.payPage);
  const quote: NotarizeResult =
    result.topUp === undefined
      ? { status: 'needs_credits' }
      : { status: 'needs_credits', topUp: result.topUp };
  const outcome = await claimFreeCredits(quote, context);
  const propose = tool === 'agentlink_propose_terms';
  if (outcome === 'added') {
    return {
      result: {
        status: 'needs_credits',
        summary: `${TERMS_FREE_CREDITS_TEXT.added} ${TERMS_FREE_CREDITS_TEXT.addedNothingSent}`,
        nextStep: propose
          ? TERMS_FREE_CREDITS_TEXT.addedProposeNextStep
          : TERMS_FREE_CREDITS_TEXT.addedRespondNextStep,
        proof: { status: 'needs_credits', receipts: [] },
      },
    };
  }
  if (outcome === 'paused') {
    return {
      result: {
        ...plain.result,
        summary: `${String(plain.result.summary)} ${PROOF_TEXT.freeCreditsPaused}`,
        nextStep: propose
          ? TERMS_FREE_CREDITS_TEXT.pausedProposeNextStep
          : TERMS_FREE_CREDITS_TEXT.pausedRespondNextStep,
      },
    };
  }
  return plain;
}

interface ProposeInput {
  to: string;
  terms?: Record<string, unknown>;
  statement?: string;
  validUntil?: string;
  recordWhenAccepted?: boolean;
  revises?: string;
  note?: string;
  notarize?: boolean;
  approvalId?: string;
  clientRequestId?: string;
}

export async function proposeTermsHandler(
  input: unknown,
  context: ToolContext,
): Promise<HandlerOutput> {
  const { client, logger } = context;
  const terms = client.terms;
  if (terms === undefined) return notAvailable();
  const {
    to,
    revises,
    note,
    notarize,
    approvalId,
    clientRequestId,
    statement,
    validUntil,
    recordWhenAccepted,
  } = input as ProposeInput;
  const rawTerms = (input as ProposeInput).terms;

  // D-160 "Ask to confirm" (06 §2.2a): exactly one of `terms` and `statement`. A statement is only
  // ever an ask (`recordWhenAccepted`), one line of at most 160 characters, valid at most 7 days,
  // never with `notarize` or `note`; `validUntil` goes beside a statement only. Statement-shaped
  // `terms` are refused too. All before anything is read or sent; the core checks again.
  const isAsk = statement !== undefined;
  if (isAsk === (rawTerms !== undefined)) return invalidArgument();
  if (isAsk) {
    if (!isAskStatement(statement) || recordWhenAccepted !== true) return invalidArgument();
    if (notarize !== undefined || note !== undefined) return invalidArgument();
    if (validUntil !== undefined && !askValidUntilOk(validUntil, context.clock())) {
      return invalidArgument();
    }
  } else if (
    validUntil !== undefined ||
    recordWhenAccepted !== undefined ||
    looksLikeStatement(rawTerms)
  ) {
    return invalidArgument();
  }

  const self = await client.self();
  if (self === undefined) {
    return noOwnerResult(context);
  }
  const resolved = resolveContact(to, await client.contacts());
  if (!resolved.ok) return resolved.output;
  const ref = contactRef(resolved.contact);
  if (resolved.contact.pairing !== 'complete') {
    return contactNotReady();
  }

  const request: ProposeTermsInput = {
    to: resolved.contact.id,
    ...(isAsk
      ? {
          statement,
          recordWhenAccepted: true,
          ...(validUntil === undefined ? {} : { validUntil }),
        }
      : { terms: rawTerms }),
    ...(revises === undefined ? {} : { revises }),
    ...(note === undefined ? {} : { note }),
    // M1-9d-2: a firm offer (06 §2.2a); the core decides it under one commitment scope.
    ...(notarize === undefined ? {} : { notarize }),
    ...(approvalId === undefined ? {} : { approvalId }),
    ...(clientRequestId === undefined ? {} : { clientRequestId }),
  };
  let result;
  try {
    result = await terms.propose(request);
  } catch (error) {
    const mapped = termsCoreError(error);
    if (mapped === undefined) throw error; // callTool: fixed INTERNAL
    logger.info('propose terms refused', { kind: 'core' });
    return mapped;
  }

  switch (result.status) {
    case 'ok': {
      logger.info('terms offer sent', { offers: 1 });
      const fields = {
        envelopeId: result.envelopeId,
        thread: result.thread,
        termsId: result.termsId,
        version: result.version,
        termsHash: result.termsHash,
        validUntil: isoOf(result.validUntil),
      };
      if (isAsk) {
        // An ask: sent unrecorded; the proof comes only after the contact confirms (04 §3.4.2).
        // Fable 0.5.21 L3: reported again by its approvalId, an ask says its current state.
        const date = dateOf(result.validUntil);
        const reported =
          result.askState === undefined
            ? undefined
            : TERMS_TEXT.askReported(result.askState, result.version, nameOf(ref), date);
        return ok(reported ?? TERMS_TEXT.askSent(result.version, nameOf(ref), date), fields);
      }
      if (result.proof === undefined) {
        return ok(
          TERMS_TEXT.offerSent(result.version, nameOf(ref), dateOf(result.validUntil)),
          fields,
        );
      }
      return termsWithProof(
        TERMS_TEXT.firmOfferSent(result.version, nameOf(ref), dateOf(result.validUntil)),
        fields,
        result.proof,
        context,
        self.agentId,
        nameOf(ref),
      );
    }
    case 'needs_credits':
      logger.info('propose terms needs credits', { offers: 0 });
      return termsNeedsCreditsAfterClaim(result, context, self.agentId, 'agentlink_propose_terms');
    case 'rejected':
      logger.info('propose terms refused', { kind: 'terms' });
      // SEC-TERMS-CAPS: an outgoing cap, in the agentlink_send words.
      if (result.code === 'SEND_LIMIT') return termsSendLimit(result, nameOf(ref));
      return termsRefusal(result.code, false, ceilingOf(result));
    case 'pending_approval':
      if (isAsk) {
        // D-160 (I-4): the AI only prepares an ask; the owner sends it, in the app.
        logger.info('terms approval requested', { requests: 1 });
        const prepared = pendingApproval(
          context,
          result.approvalId,
          TERMS_TEXT.askPrepared(nameOf(ref), dollars(result.card.fee?.usd)),
        );
        return {
          ...prepared,
          result: {
            ...prepared.result,
            nextStep: `${String(prepared.result.nextStep)} ${TERMS_TEXT.askAfterApproval}`,
          },
        };
      }
      // A firm offer (M1-9d-3): one approval for the offer and its proof.
      logger.info('terms approval requested', { requests: 1 });
      return pendingApproval(
        context,
        result.approvalId,
        withDisclosure(TERMS_TEXT.askFirmOffer(nameOf(ref)), proofDisclosure(nameOf(ref))),
      );
    case 'in_progress':
      return termsInProgress();
    case 'approval_state':
      return termsApprovalState(context, 'agentlink_propose_terms', result);
    default:
      return internalError();
  }
}
