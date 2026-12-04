// PROOF-ADD-OWN-a: "Add proof" on the owner's own sent messages (04 §2.5.3, 06 §2.4, 08 §1 "Add
// proof"; I-4, I-5, I-6, I-7). The core flow behind the local app's `/api/ui/proofs/add`,
// `/add/send` and `/add/cancel` only; no MCP tool, tool schema or agent path reaches it (client.ts is
// its only importer; the core index does not export it).
//
// - prepare: every notarize pre-check (own sent envelope in state `ok`, not terms, notarizable,
//   CONTACT_WAITING_OWNER, policy deny and hard ceilings, budget, chain and credits), then ALWAYS one
//   pending `agentlink_notarize` request, even when the rules say Allowed: a UI-started proof always
//   goes through the §19 pay sheet (04 §2.5.3), so nothing is charged silently. Idempotent on the
//   page's `requestId` (core `clientRequestId` `ui-proof:<requestId>`). The review carries IDs, the
//   fee and the contact ID: never message text (I-5).
// - send: runs only a request the owner approved with presence in the pay sheet, and uses it once,
//   whatever the rules say. An AI that reuses the same approval ID gets no second Record or charge:
//   one live Record per envelope (04 §5), and the approval is void once the envelope has its Record.
// - cancel: voids the owner's own pending request, or an approved one never used (never a request
//   the AI prepared). Takes authority away only. A new sheet for the same envelope voids the earlier
//   pending ones (core, one transaction), so open requests per envelope stay bounded.
//
// Nothing here signs, approves or logs (I-4, I-7).
import { IDEMPOTENCY_KEY_REUSED } from '../constants.js';
import type { ApprovalService } from '../approvals.js';
import type { IdempotencyService } from '../idempotency.js';
import type { NotarizeResult, ProofService } from './service.js';

/**
 * Open owner questions (plan-0522 §5). The recommended option is implemented; NEITHER IS DECIDED.
 * Each is read only here, so a different answer changes one place.
 * - Q1 `whenProofsOff`: rules say Proofs: Never. `unavailable`: Add proof is not offered and points
 *   to Rules (`proofs_off`). The alternative (the owner's Touch ID overrides Never once) is not built.
 * - Q2 `insideLimits`: a UI-started proof inside the AI's limits. `always_sheet`: always the Touch ID
 *   pay sheet (ProofService.prepareOwnerProof always asks). Skipping it is not built.
 */
export const OWNER_PROOF_CHOICES = Object.freeze({
  whenProofsOff: 'unavailable' as const,
  insideLimits: 'always_sheet' as const,
});

const NOTARIZE_TOOL = 'agentlink_notarize';
/** The trigger core sets on the owner's own Add proof request (04 §2.5.3; never one the AI made). */
const OWNER_STARTED = 'proofs.ownerStarted';
/** Only these args: the owner's Add proof never sets a chain or a parent. */
const OWN_ARGS: ReadonlySet<string> = new Set(['envelopeId', 'requestReceipt']);

export interface OwnerProofPrepareInput {
  readonly envelopeId: string;
  /** The page's ID for one sheet (the same on a retry). */
  readonly requestId: string;
  /** "Ask {name} to confirm delivery" (D-109): bound by the request's action digest. */
  readonly requestReceipt?: boolean;
}

export type OwnerProofPrepareResult =
  | {
      readonly status: 'review';
      readonly approvalId: string;
      readonly actionDigest: string;
      /** Unix seconds. */
      readonly expiresAt: number;
      /** The owner already approved it (a send that failed): Send again without the sheet. */
      readonly approved: boolean;
      readonly feeUsd: string;
      /** The other agent; null for a note to self. */
      readonly contactId: string | null;
      readonly requestReceipt: boolean;
    }
  | { readonly status: 'already_recorded' }
  /** Q1: the rules say Proofs: Never (a deny); nothing asked. */
  | { readonly status: 'proofs_off' }
  | { readonly status: 'needs_credits'; readonly topUp?: unknown }
  | { readonly status: 'in_progress' }
  /** The request this `requestId` made is no longer open; the page starts a new sheet. */
  | { readonly status: 'not_pending' }
  | {
      readonly status: 'rejected';
      readonly code: string;
      readonly ceiling?: string;
      readonly limitUsd?: string;
    };

export type OwnerProofSendResult =
  | { readonly status: 'recorded'; readonly recordId: string; readonly confirmed: boolean }
  | { readonly status: 'recording'; readonly recordId: string }
  | { readonly status: 'not_approved' }
  | { readonly status: 'used' }
  | { readonly status: 'not_a_proof' }
  | { readonly status: 'needs_credits'; readonly topUp?: unknown }
  | { readonly status: 'rejected'; readonly code: string }
  | { readonly status: 'error'; readonly code: string };

export type OwnerProofCancelResult = 'cancelled' | 'not_pending' | 'not_a_proof';

export interface OwnerProofDeps {
  readonly proofs: ProofService;
  readonly approvals: ApprovalService;
  readonly idempotency: IdempotencyService;
  /** Throws `agent_paused` while the owner paused this agent (as `notarize`). */
  readonly assertRunning: () => Promise<void>;
  /** SEC-INVITE-CAPS: the envelope's contact waits for the owner's Keep. */
  readonly waitingOwnerOf: (envelopeId: string) => Promise<boolean>;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const WAITING: OwnerProofPrepareResult = Object.freeze({
  status: 'rejected',
  code: 'CONTACT_WAITING_OWNER',
});

/**
 * The owner's own proof request: `agentlink_notarize` with only the args the app sets and the
 * `proofs.ownerStarted` mark core gives it. A request the AI prepared is never one.
 */
function ownProofArgs(
  action:
    | {
        readonly tool: string;
        readonly args: Readonly<Record<string, unknown>>;
        readonly context: unknown;
      }
    | undefined,
): { readonly envelopeId: string; readonly requestReceipt: boolean } | undefined {
  if (action === undefined || action.tool !== NOTARIZE_TOOL) return undefined;
  const triggers = isObject(action.context) ? action.context['triggers'] : undefined;
  if (!Array.isArray(triggers) || !triggers.includes(OWNER_STARTED)) return undefined;
  const { args } = action;
  if (Object.keys(args).some((k) => !OWN_ARGS.has(k))) return undefined;
  if (typeof args['envelopeId'] !== 'string') return undefined;
  return { envelopeId: args['envelopeId'], requestReceipt: args['requestReceipt'] === true };
}

export class OwnerProofFlow {
  readonly #deps: OwnerProofDeps;

  constructor(deps: OwnerProofDeps) {
    this.#deps = deps;
  }

  async prepare(input: OwnerProofPrepareInput): Promise<OwnerProofPrepareResult> {
    await this.#deps.assertRunning();
    if (await this.#deps.waitingOwnerOf(input.envelopeId)) return WAITING;
    const own = { envelopeId: input.envelopeId, requestReceipt: input.requestReceipt === true };
    const { idempotency } = this.#deps;
    const start = await idempotency.begin({
      tool: NOTARIZE_TOOL,
      clientRequestId: `ui-proof:${input.requestId}`,
      args: own,
    });
    switch (start.kind) {
      case 'key_reused':
        return { status: 'rejected', code: IDEMPOTENCY_KEY_REUSED };
      case 'in_progress':
        return { status: 'in_progress' };
      case 'replay':
        return this.#outcome(start.result);
      case 'stale_approval':
        return this.#review(start.approvalId);
      case 'resume': {
        // A takeover after the request was stored: that request is the answer.
        const approvalId = start.run.effects[0];
        if (approvalId === undefined) return { status: 'in_progress' };
        await idempotency.finish(start.run, { status: 'pending_approval', approvalId });
        return this.#review(approvalId);
      }
      case 'run': {
        let result: Awaited<ReturnType<ProofService['prepareOwnerProof']>>;
        try {
          result = await this.#deps.proofs.prepareOwnerProof(own, start.run);
        } catch (error) {
          if (start.run.effects.length === 0) {
            await idempotency.finish(start.run, null, { keep: false }).catch(() => false);
          }
          throw error;
        }
        // Only the stored request is kept; any refusal runs again on the next try.
        await idempotency.finish(start.run, result, {
          keep: result.status === 'pending_approval',
        });
        return this.#outcome(result);
      }
    }
  }

  async send(approvalId: string): Promise<OwnerProofSendResult> {
    await this.#deps.assertRunning();
    const own = ownProofArgs(await this.#deps.approvals.storedAction(approvalId));
    if (own === undefined) return { status: 'not_a_proof' };
    if (await this.#deps.waitingOwnerOf(own.envelopeId)) {
      return { status: 'rejected', code: 'CONTACT_WAITING_OWNER' };
    }
    const state = await this.#deps.approvals.read(approvalId);
    if (state.status !== 'approved') {
      // Used, or void once the envelope got its Record: never a second one.
      const used =
        state.status === 'used' && (await this.#deps.proofs.hasOwnRecord(own.envelopeId));
      return used ? { status: 'used' } : { status: 'not_approved' };
    }
    const result = await this.#deps.proofs.runOwnerProof({ ...own, approvalId });
    return sendOutcome(result);
  }

  async cancel(approvalId: string): Promise<OwnerProofCancelResult> {
    // Only the owner's own Add proof request: never one the AI prepared (with or without a chain).
    if (ownProofArgs(await this.#deps.approvals.storedAction(approvalId)) === undefined) {
      return 'not_a_proof';
    }
    const state = await this.#deps.approvals.read(approvalId);
    if (state.status !== 'pending' && state.status !== 'approved') return 'not_pending';
    return (await this.#deps.proofs.cancelOwnerProof(approvalId)) ? 'cancelled' : 'not_pending';
  }

  /** A prepare result (fresh or kept) as the page's answer. */
  async #outcome(result: unknown): Promise<OwnerProofPrepareResult> {
    if (!isObject(result)) return { status: 'rejected', code: 'REFUSED' };
    switch (result['status']) {
      case 'pending_approval':
        return typeof result['approvalId'] === 'string'
          ? this.#review(result['approvalId'])
          : { status: 'rejected', code: 'REFUSED' };
      case 'already_recorded':
        return { status: 'already_recorded' };
      case 'needs_credits':
        return result['topUp'] === undefined
          ? { status: 'needs_credits' }
          : { status: 'needs_credits', topUp: result['topUp'] };
      case 'rejected': {
        const code = typeof result['code'] === 'string' ? result['code'] : 'REFUSED';
        if (code === 'POLICY_DENIED' && OWNER_PROOF_CHOICES.whenProofsOff === 'unavailable') {
          return { status: 'proofs_off' };
        }
        return {
          status: 'rejected',
          code,
          ...(typeof result['ceiling'] === 'string' ? { ceiling: result['ceiling'] } : {}),
          ...(typeof result['limitUsd'] === 'string' ? { limitUsd: result['limitUsd'] } : {}),
        };
      }
      default:
        // ok / submitted cannot come from prepare (it signs nothing); refuse anything else.
        return { status: 'rejected', code: 'REFUSED' };
    }
  }

  /** The review, from the stored request only (I-5): IDs, the fee and the contact ID. */
  async #review(approvalId: string): Promise<OwnerProofPrepareResult> {
    const action = await this.#deps.approvals.storedAction(approvalId);
    const own = ownProofArgs(action);
    if (own === undefined || action === undefined) return { status: 'not_pending' };
    const state = await this.#deps.approvals.read(approvalId);
    if (state.status !== 'pending' && state.status !== 'approved') return { status: 'not_pending' };
    const context = isObject(action.context) ? action.context : {};
    const fee = isObject(context['fee']) ? context['fee']['usd'] : undefined;
    const counterparty = context['counterparty'];
    if (typeof fee !== 'string' || !('actionDigest' in state)) return { status: 'not_pending' };
    return {
      status: 'review',
      approvalId,
      actionDigest: state.actionDigest,
      expiresAt: state.expiresAt,
      approved: state.status === 'approved',
      feeUsd: fee,
      contactId:
        isObject(counterparty) && typeof counterparty['agentId'] === 'string'
          ? counterparty['agentId']
          : null,
      requestReceipt: own.requestReceipt,
    };
  }
}

/** A notarize result as the send answer: the record ID and fixed codes only (no salt, no URL). */
function sendOutcome(result: NotarizeResult): OwnerProofSendResult {
  switch (result.status) {
    case 'ok':
      return { status: 'recorded', recordId: result.recordId, confirmed: result.confirmed };
    case 'submitted':
      return { status: 'recording', recordId: result.recordId };
    case 'needs_credits':
      return result.topUp === undefined
        ? { status: 'needs_credits' }
        : { status: 'needs_credits', topUp: result.topUp };
    case 'error':
      return { status: 'error', code: result.code };
    case 'rejected':
      return result.code === 'APPROVAL_INVALID'
        ? { status: 'not_approved' }
        : { status: 'rejected', code: result.code };
    default:
      // A pending request cannot come from a run with an approval: refuse it.
      return { status: 'rejected', code: 'REFUSED' };
  }
}
