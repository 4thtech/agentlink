// The terms flow and one approval per agreement (M1-32; D-31, D-32, D-55, D-74; 04 §3.4, §3.4.2;
// 06 §2.2a; 07 §2.1, §3.5).
//
// - propose(): an `offer`. The core fills `termsId`, `version`, `parties`, `previousTermsHash` and
//   `termsHash` from its own store (terms-store.ts); `revises` only names the caller's own newest
//   offer that has no answer yet. Free and not a commitment.
// - respond(): `counter` (a new offer version linked to the newest one held), `reject` (free; carries
//   the stored terms) and `accept`, which is a commitment. The agent never supplies the terms of an
//   answer: they are copied from the stored offer.
// - A commitment builds one CommitmentScope v1 from stored data only, fixed at creation, with
//   `expiresAt = min(validUntil, createdAt + 7 days)`. `evaluateCommitment` decides (never the bare
//   `evaluate`): void → APPROVAL_VOID with no request; deny → nothing; allow → a policy grant row (a
//   ledger, never authority); approval → one pending request whose action carries the scope and the
//   stored terms. One live scope per scope key: a new pending scope voids an older pending one.
// - On the call with `approvalId`, the core re-verifies the stored owner `approval.decide` against
//   the digest it recomputes from the STORED action (or, for a grant, re-runs the rule on the
//   verified policy with recheckCommitmentGrant), checks void rules 1–6, and runs each part at most
//   once: a part is claimed by a compare-and-set in the store transaction that stores its signed
//   item, before anything is published. A claimed part is only ever republished, never re-signed.
// - The receipt parts (ACCEPTED / REJECTED, and the deferred receipt of 07 §2.1 step 4) are signed
//   by M1-7g (M1b): this module creates them, keeps their state, and gives M1-7g the lookup and the
//   atomic claim.
// - Records (M1-9d-3; 04 §3.4.2; 06 §2.2a): `notarize` on `propose` is a firm offer (scope
//   `offer`, `answers: null`): one `offer` envelope and its OFFER Record. `notarize` on an `accept`
//   adds its ACCEPT Record, left out (nothing charged) when the offer is already recorded. The
//   proof service (CommitmentRecorder) quotes the fee before the owner is asked, so the fee and any
//   proof trigger sit on the same single request (`needs_credits` first, nothing sent), and signs
//   the Record after the envelope, claiming the Record part in the transaction that stores it and
//   reserves its fee. `counter` with `notarize` is a firm offer too (M1-9d-5): the same scope
//   `offer`, answering the contact's newest offer. `reject` with `notarize` stays refused
//   (NOTARIZE_UNAVAILABLE).
// - With a `clientRequestId`, propose() and respond() are idempotent as sendMessage is (06 §1 rule
//   6, 07 §3.3; M1-32-b): a repeat returns the original result and sends nothing; another request
//   under the same key is IDEMPOTENCY_KEY_REUSED. Every effect transaction (the envelope, the
//   approval request, the policy grant) carries the call's lease.
//
// Errors and log lines carry fixed codes only; nothing from inbound terms or the contact's name goes
// into an error, a log line or a summary beyond the 06 §2.1 name rule (I-5, I-7). No MCP tool can
// widen a policy or approve through this module (I-4).
import {
  canonicalize,
  encodeBase64url,
  encodeUtf8,
  parseJson,
  randomBytes,
} from '@4thtech-io/crypto';
import {
  BYTE_LENGTHS,
  base64url,
  checkSendAccept,
  commitmentApprovalActionSchema,
  commitmentScopeSchema,
  evmAddress,
  newestOpenOffer,
  nextTermsLink,
  isStatementTerms,
  statementTermsInput,
  termsFromInput,
  termsNoteSchema,
  type ApprovalFee,
  type CommitmentDecision,
  type CommitmentScope,
  type ContactDisplayName,
  type Terms,
} from '@4thtech-io/types';
import type { TopUpRoute } from '@4thtech-io/chain';
import {
  insertCommitmentPartsTx,
  voidPendingScopeTx,
  ApprovalNotAdmitted,
  type ApprovalService,
  type ApprovalState,
  type CommitmentPartRow,
  type PendingApproval,
} from './approvals.js';
import { IDEMPOTENCY_KEY_REUSED } from './constants.js';
import type { IdempotencyRun, IdempotencyService } from './idempotency.js';
import {
  checkCommitmentBinding,
  commitmentParts,
  commitmentVoidedByPolicy,
  evaluateCommitment,
  policyDocumentHash,
  recheckCommitmentGrant,
  type AutoAcceptMiss,
  type CommitmentFacts,
  type CommitmentPart,
} from './commitments.js';
import { waitingOwnerError, type ContactBook, type ContactView } from './contacts.js';
import { nowOf, open, seal, type CoreContext } from './context.js';
import type { EnvelopeService } from './envelopes.js';
import { CoreError } from './errors.js';
import type { IdentityService } from './identity.js';
import { agentNostrKey } from './card.js';
import { renderContactName } from './names.js';
import type { OutboxService } from './outbox.js';
import {
  SEND_LIMIT,
  outgoingRefusalTx,
  recordOutgoing,
  type SendLimitRefusal,
} from './outgoing-limits.js';
import type { CommitmentRecordResult, ProofRejected } from './proofs/service.js';
import { computeActionDigest, verifyStoredOwnerAction } from './owner-action.js';
import type { OwnerActions } from './owner-actions.js';
import { evaluate, type EffectivePolicy } from './policy-engine.js';
import {
  guardCommitment,
  readRestoreState,
  requestedBeforeRestore,
  restoreWindowNow,
} from './restore-guard.js';
import type { Row } from './store/schema.js';
import type { StoreTx } from './store/store.js';
import {
  ASK_LIMIT_PER_CONTACT,
  ASK_LIMIT_TOTAL,
  RECEIPT_WINDOW_SECONDS,
  RECORD_WINDOW_SECONDS,
  STATEMENT_MAX_VALIDITY,
  acceptStored,
  ownDeclineOf,
  pendingAsksTx,
  admitOwnerAskTx,
  askContactOf,
  dismissAskTx,
  pruneAskRequestsTx,
  pruneCreditWaitsTx,
  theirDeclineOf,
  voidDeferredRecordsTx,
  voidOnDeclineTx,
  withdrawOf,
} from './terms-statement.js';
import {
  isLocked,
  loadTermsSnapshot,
  newestOffer,
  offerState,
  snapshotCurrentTx,
  termsHashOf,
  type Negotiation,
  type TermsRecord,
  type TermsSnapshot,
} from './terms-store.js';

export const PROPOSE_TERMS_TOOL = 'agentlink_propose_terms';
export const RESPOND_TO_TERMS_TOOL = 'agentlink_respond_to_terms';

/** A commitment scope lasts at most this long (04 §3.4.2: createdAt + 7 days). */
export const COMMITMENT_SCOPE_SECONDS = 7 * 86_400;

/** The trigger of every commitment approval (06 §3 `commitments.accept`). */
const COMMITMENT_TRIGGER = 'commitments.accept';

/** How often a call is retried when the chain changed between its read and its write. */
const CHAIN_ATTEMPTS = 3;

/** Fixed result codes (06 §2.2a; 04 §3.4.2). */
export type TermsCode =
  | 'INVALID_ARGUMENT'
  | 'USE_RESPOND_TO_TERMS'
  | 'TERMS_SUPERSEDED'
  | 'TERMS_EXPIRED'
  | 'NOT_A_PARTY'
  | 'NOT_RECORDED'
  | 'APPROVAL_USED'
  | 'APPROVAL_VOID'
  | 'POLICY_DENIED'
  /** D-160: the offerer withdrew this offer (04 §3.4 "Withdraw"); nothing is sent or signed. */
  | 'TERMS_WITHDRAWN'
  /** D-160: this side declined this statement, which is final for it (04 §3.4). */
  | 'TERMS_DECLINED'
  /**
   * D-160: too many asks wait for the owner (04 §3.4 "Caps"): at most 3 per contact and 10 in all.
   * Nothing is stored; carries `waiting` (the asks waiting, for the fixed sentence).
   */
  | 'ASK_LIMIT'
  /**
   * D-156: the terms Record is over a hard ceiling the owner set. Nothing is sent or requested; no
   * approval can pass it. Carries `ceiling` and `limitUsd`.
   */
  | 'SPEND_CEILING'
  /** BUDGET-BROKEN-UX: the spending record cannot be summed; no approval could pass. Nothing sent. */
  | 'BUDGET_BROKEN'
  /**
   * `notarize` where no Record can be made: no proof platform on this machine, or a `reject`
   * with `notarize` (not specified; M1-9d-3, M1-9d-5). Nothing is sent.
   */
  | 'NOTARIZE_UNAVAILABLE'
  /** The proof network could not be asked for a fee (07 §6.3). Nothing is sent or requested. */
  | 'CHAIN_UNAVAILABLE'
  /** This agent's profile expires before a Record could land (07 §8). Nothing is sent. */
  | 'CARD_EXPIRED'
  /**
   * D-156 (SEC-TERMS-CAPS): an outgoing cap of the owner's rules is reached. Nothing is stored,
   * claimed or sent; carries `limit`, `max` and `retryAt` as agentlink_send does.
   */
  | typeof SEND_LIMIT
  /** The same clientRequestId with a different request (06 §1 rule 6, 07 §3.3). Nothing runs. */
  | typeof IDEMPOTENCY_KEY_REUSED;

/** The verified on-chain record of an envelope that this agent knows (M1-7g supplies it). */
export interface KnownRecord {
  readonly kind: 'OFFER' | 'ACCEPT';
  /** The record signer's agent ID. */
  readonly signer: string;
}

/** Record lookup (M1-7g, M1b). Without one, no record is known. */
export interface RecordLookup {
  recordOf(envelopeHash: string): Promise<KnownRecord | undefined>;
}

/** A terms Record's fee and what the proofs policy says of it, before the owner is asked. */
export type CommitmentQuote =
  | {
      readonly status: 'ok';
      readonly fee: ApprovalFee;
      /** The proofs policy (06 §3): `approval` joins the commitment's single request. */
      readonly decision: 'allow' | 'approval';
      /** The proof triggers that asked (policy key paths), empty under `allow`. */
      readonly triggers: readonly string[];
    }
  | { readonly status: 'needs_credits'; readonly topUp?: TopUpRoute }
  | ProofRejected;

/** The proof service, for the Record part of a commitment (M1-9d-3; 04 §3.4.2). */
export interface CommitmentRecorder {
  quoteCommitment(input: {
    readonly counterparty: string;
    /** D-160: no cached funding detection (a deferred Record's claim checks credits now). */
    readonly fresh?: boolean;
  }): Promise<CommitmentQuote>;
  recordCommitment(input: {
    readonly envelopeId: string;
    readonly approvalId: string;
    readonly maxFeeUsd: string;
    readonly ownerApproved: boolean;
    readonly claimTx: (tx: StoreTx, recordId: string, itemJson: string) => boolean;
  }): Promise<CommitmentRecordResult>;
  /** Resends the stored Record of a sent envelope unchanged, if one is live; never signs. */
  resendRecord(envelopeId: string): Promise<void>;
}

/** The ProofStatus of a terms result's Record (06 §2.2a `proof`). */
export type TermsProof = CommitmentRecordResult;

/** No funded network for the Record (06 §2.4, D-111): nothing was sent or requested. */
export interface TermsNeedsCredits {
  readonly status: 'needs_credits';
  readonly topUp?: TopUpRoute;
}

export interface ProposeTermsInput {
  /** The contact's agent ID. Resolving a name is the MCP layer's (M1-9q). */
  readonly to: string;
  /** A `TermsInput` (06 §2.2a), checked strictly. Exactly one of `terms` and `statement`. */
  readonly terms?: unknown;
  /**
   * D-160 "Ask to confirm": one line of text (1 to 160 code points), mapped exactly to the
   * statement shape (04 §3.4). Needs `recordWhenAccepted`; never truncated.
   */
  readonly statement?: string;
  /** With `statement` only: the strict UTC form, at most 7 days after now (06 §2.2a). */
  readonly validUntil?: string;
  /** D-160: record (and pay) only after the contact's accept of this version. Only with `statement`. */
  readonly recordWhenAccepted?: boolean;
  readonly revises?: string;
  readonly note?: string;
  readonly notarize?: boolean;
  readonly approvalId?: string;
  /** Repeats with the same value return the original result and send nothing (07 §3.3). */
  readonly clientRequestId?: string;
}

export type RespondDecision = 'accept' | 'reject' | 'counter';

export interface RespondToTermsInput {
  readonly envelopeId: string;
  readonly decision: RespondDecision;
  /** Only with `counter`. */
  readonly terms?: unknown;
  readonly note?: string;
  readonly notarize?: boolean;
  readonly approvalId?: string;
  /** Repeats with the same value return the original result and send nothing (07 §3.3). */
  readonly clientRequestId?: string;
}

/** Another execution holds this clientRequestId: nothing ran; call again shortly (07 §3.3). */
export interface TermsInProgress {
  readonly status: 'in_progress';
}

/**
 * A repeat of a call whose kept result was `pending_approval`, after that approval stopped being
 * pending: its current state, as `agentlink_get_approval` reports it, never the stale result
 * (07 §3.3 "Stale approvals"). To run an approved call, call again with `approvalId`.
 */
export interface TermsApprovalState {
  readonly status: 'approval_state';
  readonly approvalId: string;
  readonly approval: ApprovalState;
}

/** What a receipt part is doing (06 §2.2a). */
export interface ReceiptState {
  readonly type: 'ACCEPTED' | 'REJECTED';
  readonly status: 'recorded' | 'submitted' | 'waiting_for_record';
  /** Unix seconds: the scope's expiresAt. */
  readonly until?: number;
}

export interface TermsRejected {
  readonly status: 'rejected';
  readonly code: TermsCode;
  /** With APPROVAL_USED: the state of the original response (04 §3.4.2). */
  readonly envelopeId?: string;
  readonly receipt?: ReceiptState;
  /** With SPEND_CEILING (D-156): which hard ceiling, and its amount (a USD amount). */
  readonly ceiling?: 'per_action' | 'daily';
  readonly limitUsd?: string;
  /** With ASK_LIMIT (D-160): how many asks wait for the owner (the cap that was reached). */
  readonly waiting?: number;
  /** With SEND_LIMIT (D-156): which outgoing cap, its number and when a slot frees. */
  readonly limit?: SendLimitRefusal['limit'];
  readonly max?: number;
  readonly retryAt?: string;
}

/** A change from the newest version this side held before (computed locally; 04 §3.4.2). */
export interface TermsChange {
  readonly field: 'subject' | 'deliverables' | 'price' | 'deadlines' | 'validUntil';
  /** For `deliverables` and `deadlines`: the ids added, removed or changed. */
  readonly added?: readonly string[];
  readonly removed?: readonly string[];
  readonly changed?: readonly string[];
}

/** The commitment card data (11 §6.10, §8): what the approval screen renders, from stored data. */
export interface CommitmentCard {
  readonly decision: CommitmentDecision;
  readonly counterparty: {
    readonly agentId: string;
    readonly display: ContactDisplayName;
    /** renderContactName(display): quoted, with its identity label (06 §2.1). */
    readonly shown: string;
  };
  readonly version: number;
  /** The stored canonical terms the scope binds: the counterparty's content (I-5). */
  readonly terms: Terms;
  /** Null for version 1, or when the previous version is not held. */
  readonly changes: readonly TermsChange[] | null;
  /** What the single approval does. */
  readonly parts: readonly CommitmentPart[];
  /** Why auto-accept did not apply (the auto-accept note), or null. */
  readonly autoAccept: AutoAcceptMiss | null;
  /** "They accepted version N after you sent version M" (04 §3.4.2). */
  readonly lateAccept: {
    readonly acceptedVersion: number;
    readonly newestOwnVersion: number;
  } | null;
  readonly validUntil: number;
  readonly expiresAt: number;
  /** The Record's fee the approval covers (`maxFeeUsd`), or null when nothing is recorded. */
  readonly fee: ApprovalFee | null;
  /** The terms fingerprint, under Advanced (11 §8). */
  readonly fingerprint: string;
}

export interface TermsPending extends PendingApproval {
  readonly card: CommitmentCard;
}

export interface TermsSent {
  readonly status: 'ok';
  readonly envelopeId: string;
  readonly thread: string;
  readonly termsId: string;
  readonly version: number;
  readonly termsHash: string;
  readonly validUntil: number;
  /** A firm offer's Record (M1-9d-3). */
  readonly proof?: TermsProof;
  /** D-160: a statement ask, sent unrecorded; recorded only after the contact's accept. */
  readonly recordWhenAccepted?: true;
  /**
   * D-160 (Fable 0.5.21 L3): a statement ask reported again by its approval ID (the app already sent
   * it): its current state, so a withdrawn, declined, expired or agreed ask is never reported as
   * just asked.
   */
  readonly askState?: AskState['state'];
}

/** One run of a propose call: what is kept for its clientRequestId. */
type ProposeOutcome = TermsSent | TermsRejected | TermsPending | TermsNeedsCredits;

export type ProposeTermsResult = ProposeOutcome | TermsInProgress | TermsApprovalState;

export interface TermsResponded {
  readonly status: 'ok';
  readonly decision: RespondDecision;
  readonly thread: string;
  readonly termsId: string;
  readonly version: number;
  readonly termsHash: string;
  readonly envelopeId?: string;
  readonly receipt?: ReceiptState;
  /** A recorded accept's Record (M1-9d-3). */
  readonly proof?: TermsProof;
  /** D-160: this `reject` withdrew this agent's own unrecorded offer (06 §2.2a path (c)). */
  readonly withdrawn?: true;
}

/**
 * The state of a statement ask (D-160; 08 §1, 11 §5.16), for the app's per-message state. IDs and
 * fixed states only: the statement stays content (I-5).
 * - asker: `waiting` (sent, no answer), `declined`, `withdrawn`, `changed` (a newer version
 *   replaced it), `expired`, `confirmed_recording` (accept stored, Record running),
 *   `confirmed_waiting_credits`, `confirmed_no_proof` (nothing recorded in time, not charged),
 *   `confirmed_earlier_version` (an accept of a version the Record no longer covers), `recorded`
 *   (the Record is claimed or on-chain; the confirmer's receipt is due by `receiptDueBy`).
 * - confirmer: `open`, `declined`, `withdrawn`, `expired`, `confirmed_recording` (accept sent, no
 *   record known yet), `confirmed_no_proof` (the scope expired without a record), `recorded` (the
 *   record is known, the receipt is signing), `agreed` (the receipt is done).
 */
export interface AskState {
  readonly side: 'asker' | 'confirmer';
  readonly state:
    | 'waiting'
    | 'open'
    | 'declined'
    | 'withdrawn'
    | 'changed'
    | 'expired'
    | 'confirmed_recording'
    | 'confirmed_waiting_credits'
    | 'confirmed_no_proof'
    | 'confirmed_earlier_version'
    | 'recorded'
    | 'agreed';
  readonly contactId: string;
  readonly termsId: string;
  readonly version: number;
  /** Unix seconds: the offer's validity. */
  readonly validUntil: number;
  /** Asker, `recorded`: the confirmer's receipt window ends (validUntil + 72 h). */
  readonly receiptDueBy?: number;
  /** Asker, `withdrawn` (AGREE-NODE): the owner in the app, or the AI through the tool. */
  readonly withdrawnBy?: 'owner' | 'ai';
  /**
   * Fable 0.5.21 post-final L1, asker: who prepared the ask (07 §3.5 `ask_requests`): `owner` only
   * when the owner typed it in the app; `ai` for the AI's (also one without a mark). The app frames
   * the statement as "Your ask" only for `owner`.
   */
  readonly preparedBy?: 'owner' | 'ai';
}

/**
 * Who answers (AGREE-NODE; Owner decision, 2026-12-03): the app's own routes pass `by: 'owner'`, so a
 * withdraw is shown as "You withdrew this ask"; every other caller (the MCP tool) is the AI. It is
 * not part of the tool input and never decides anything: it only labels the Activity row.
 */
export interface RespondOptions {
  readonly by?: 'owner';
}

/**
 * Wave B audit F1: `by: 'owner'` only from the local app's ask and change routes (never an MCP tool,
 * I-4): the owner's statement ask at a cap dismisses AI-prepared pending asks first (04 §3.4 "Caps").
 */
export interface ProposeOptions {
  readonly by?: 'owner';
  /**
   * With `by: 'owner'` (caps and approval stay the owner's): `'ai'` records the ask as AI-prepared
   * (07 §3.5 `ask_requests`), for an ask whose words are the AI's own sent message (message mode),
   * so the conversation shows it in the untrusted "written by your AI" frame. Default: `owner`.
   */
  readonly preparedBy?: 'ai';
}

/** One run of a respond call: what is kept for its clientRequestId. */
type RespondOutcome = TermsResponded | TermsRejected | TermsPending | TermsNeedsCredits;

export type RespondToTermsResult = RespondOutcome | TermsInProgress | TermsApprovalState;

/**
 * A received offer that waits for this agent's answer (06 §2.1 `openOffers`, §2.2 `openOffers`;
 * M1-22): the newest open offer of its negotiation, from an active contact, not locked by an accept,
 * not rejected by this agent and not past `validUntil`. IDs and numbers only: the terms stay
 * untrusted content, read through the inbox (I-5).
 */
export interface OpenOffer {
  readonly envelopeId: string;
  /** The contact's agent ID. */
  readonly contactId: string;
  readonly termsId: string;
  readonly version: number;
  /** Unix seconds. */
  readonly validUntil: number;
}

/** One negotiation as the agent may list it (the terms stay untrusted content, I-5). */
export interface NegotiationSummary {
  readonly termsId: string;
  readonly newestVersion: number;
  readonly newestEnvelopeId: string | null;
  readonly lockedVersions: readonly number[];
  readonly items: readonly {
    readonly envelopeId: string;
    readonly direction: 'in' | 'out';
    readonly type: 'offer' | 'accept' | 'reject';
    readonly version: number;
    readonly state: 'open' | 'conflict' | 'answer';
    /** An accept of one of this agent's own versions after it sent a newer one (04 §3.4.2). */
    readonly lateAccept: boolean;
  }[];
}

/** The deferred-receipt lookup for M1-7g (07 §2.1 step 4). */
export type DeferredReceipt =
  | { readonly status: 'none' }
  | { readonly status: 'void'; readonly approvalId: string; readonly code: TermsCode }
  | { readonly status: 'ready'; readonly approvalId: string; readonly scope: CommitmentScope };

export interface TermsDeps {
  readonly identity: IdentityService;
  readonly contacts: ContactBook;
  readonly envelopes: EnvelopeService;
  readonly outbox: OutboxService;
  readonly ownerActions: OwnerActions;
  readonly approvals: ApprovalService;
  readonly records?: RecordLookup;
  /** Records for `notarize` (M1-9d-3). Without it, `notarize` is NOTARIZE_UNAVAILABLE. */
  readonly recorder?: CommitmentRecorder;
  /** `clientRequestId` idempotency (07 §3.3). Without it a call with a clientRequestId fails closed. */
  readonly idempotency?: IdempotencyService;
}

const rejected = (code: TermsCode, extra: Partial<TermsRejected> = {}): TermsRejected => ({
  status: 'rejected',
  code,
  ...extra,
});

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isEnvelopeId = (v: unknown): v is string => base64url(BYTE_LENGTHS.id).safeParse(v).success;

/** An approval ID among a run's effects (IR-M1-32-b-1 I03: exact, never a prefix match). */
const APPROVAL_EFFECT = /^apr_[A-Za-z0-9_-]{22}$/;

/** A kept terms result (07 §3.3): only these are ever stored for a clientRequestId. */
const isKeptResult = (v: unknown): boolean =>
  isObject(v) && (v.status === 'ok' || v.status === 'rejected' || v.status === 'pending_approval');

/** The optional `clientRequestId` and `approvalId` are strings when present. */
const keyFieldsValid = (input: Record<string, unknown>): boolean =>
  (input.clientRequestId === undefined || typeof input.clientRequestId === 'string') &&
  (input.approvalId === undefined || typeof input.approvalId === 'string');

/** The parts of a decision as stored rows (07 §3.5): the envelope, the record, the receipt. */
function partRows(parts: readonly CommitmentPart[]): CommitmentPartRow[] {
  return parts.map((p) =>
    p.endsWith('_envelope') ? 'envelope' : p.endsWith('_record') ? 'record' : 'receipt',
  );
}

/** A note: absent (null), or canonical terms text of 1–500 code points (D-74). */
function readNote(note: unknown): { ok: true; note: string | null } | { ok: false } {
  if (note === undefined) return { ok: true, note: null };
  const r = termsNoteSchema.safeParse(note);
  return r.success && r.data !== null ? { ok: true, note: r.data } : { ok: false };
}

/** Field changes between two versions (computed locally, never from the counterparty's pointer). */
export function termsChanges(previous: Terms, next: Terms): TermsChange[] {
  const changes: TermsChange[] = [];
  const same = (a: unknown, b: unknown) => canonicalize(a as never) === canonicalize(b as never);
  if (previous.subject !== next.subject) changes.push({ field: 'subject' });
  const byId = <T extends { id?: string; ref?: string }>(list: readonly T[]) =>
    new Map(list.map((x) => [x.id ?? x.ref ?? '', x]));
  for (const field of ['deliverables', 'deadlines'] as const) {
    const a = byId(previous[field] as readonly { id?: string; ref?: string }[]);
    const b = byId(next[field] as readonly { id?: string; ref?: string }[]);
    const added = [...b.keys()].filter((k) => !a.has(k));
    const removed = [...a.keys()].filter((k) => !b.has(k));
    const changed = [...b.keys()].filter((k) => a.has(k) && !same(a.get(k), b.get(k)));
    if (added.length + removed.length + changed.length > 0) {
      changes.push({ field, added, removed, changed });
    }
  }
  if (!same(previous.price, next.price)) changes.push({ field: 'price' });
  if (previous.validUntil !== next.validUntil) changes.push({ field: 'validUntil' });
  return changes;
}

/** Whether this agent sent a newer offer version than `version` in the negotiation (late accept). */
function newestOwnAbove(n: Negotiation | undefined, self: string, version: number): number | null {
  let newest: number | null = null;
  for (const o of n?.state.offers ?? []) {
    if (o.sender === self && o.version > version && (newest === null || o.version > newest)) {
      newest = o.version;
    }
  }
  return newest;
}

/**
 * Void rule 1 (04 §3.4.2) for the offer `envelopeId` at `version`: it is not open (a conflicted
 * envelope of its version), it is not the newest open offer, or an offer with a higher version is
 * stored in any state (IR-M1-32-1 F01: a conflict on n + 1 never revives a scope on n). A conflict
 * on its own version supersedes only the conflicted envelopes: the anchored resend that follows
 * it (D-74 item 2) is open and stays acceptable (IR-M1-32-1 D1-F01).
 */
function supersededInStore(
  n: Negotiation | undefined,
  envelopeId: string,
  version: number,
): boolean {
  const offers = n?.state.offers ?? [];
  return (
    offerState(n, envelopeId) !== 'open' ||
    newestOpenOffer(offers)?.envelopeId !== envelopeId ||
    offers.some((o) => o.version > version)
  );
}

/** A stored commitment: the approval row, its parsed action, scope and terms. */
interface StoredCommitment {
  readonly row: Row<'approvals'>;
  readonly tool: typeof PROPOSE_TERMS_TOOL | typeof RESPOND_TO_TERMS_TOOL;
  readonly action: Record<string, unknown>;
  readonly scope: CommitmentScope;
  readonly terms: Terms;
  readonly fee: ApprovalFee | null;
  readonly args: {
    envelopeId?: string;
    decision?: string;
    notarize?: boolean;
    to?: string;
    terms?: unknown;
    revises?: string;
  };
}

/** A quote mapped to what the terms call returns when it does not run (nothing sent). */
function quoteRefusal(
  quote: Exclude<CommitmentQuote, { status: 'ok' }>,
): TermsRejected | TermsNeedsCredits {
  if (quote.status === 'needs_credits') {
    return quote.topUp === undefined
      ? { status: 'needs_credits' }
      : { status: 'needs_credits', topUp: quote.topUp };
  }
  switch (quote.code) {
    case 'POLICY_DENIED':
      return rejected('POLICY_DENIED');
    // D-156: a hard ceiling refuses the terms Record, with its ceiling and amount.
    case 'SPEND_CEILING':
      return rejected('SPEND_CEILING', {
        ...(quote.ceiling === undefined ? {} : { ceiling: quote.ceiling }),
        ...(quote.limitUsd === undefined ? {} : { limitUsd: quote.limitUsd }),
      });
    case 'BUDGET_BROKEN':
      return rejected('BUDGET_BROKEN');
    case 'CARD_EXPIRED':
      return rejected('CARD_EXPIRED');
    case 'PROOFS_UNAVAILABLE':
      return rejected('NOTARIZE_UNAVAILABLE');
    default:
      return rejected('CHAIN_UNAVAILABLE');
  }
}

/** A firm offer's outcome reported as the `counter` answer that sent it (M1-9d-5; 06 §2.2a). */
function counterOutcome(r: ProposeOutcome): RespondOutcome {
  if (r.status !== 'ok') return r;
  return {
    status: 'ok',
    decision: 'counter',
    thread: r.thread,
    termsId: r.termsId,
    version: r.version,
    termsHash: r.termsHash,
    envelopeId: r.envelopeId,
    ...(r.proof === undefined ? {} : { proof: r.proof }),
  };
}

/** The approval's triggers (sorted, unique): the commitment rule and any proof rule that asked. */
function triggersOf(commitmentAsked: boolean, proofTriggers: readonly string[]): string[] {
  const all = new Set<string>(proofTriggers);
  if (commitmentAsked || all.size === 0) all.add(COMMITMENT_TRIGGER);
  return [...all].sort();
}

/** The call a scope answers: what must match the stored action (04 §3.4.2). */
interface CommitCall {
  readonly envelopeId: string;
  readonly decision: RespondDecision;
  readonly notarize: boolean;
  /** The call's idempotency execution: every effect transaction carries its lease (07 §3.3). */
  readonly run?: IdempotencyRun | undefined;
}

/** A commitment about to be scoped: the answered record and what the decision needs. */
interface CommitPlan {
  readonly call: CommitCall;
  readonly decision: CommitmentDecision;
  readonly contact: ContactView;
  readonly answered: TermsRecord;
  /** The stored terms the scope binds (for `confirm`, the terms of their accept). */
  readonly terms: Terms;
  readonly termsHash: string;
  readonly validUntil: number;
  readonly superseded: boolean;
  /** The parts this scope covers (an accept that already ran leaves only the receipt). */
  readonly parts: readonly CommitmentPart[];
  readonly snapshot: TermsSnapshot;
  /** The Record's fee when the scope covers a Record part (M1-9d-3), else null. */
  readonly fee: ApprovalFee | null;
  /** The proof triggers that asked for the owner (06 §3), joined to this request. */
  readonly proofTriggers: readonly string[];
  /** D-160: the answered offer is a statement ask (the receipt window, never a policy grant). */
  readonly statement?: boolean;
}

/**
 * D-160 (7): no rule approves a statement ask or its confirm. `allow` (and the auto-accept limits)
 * become one owner request; `deny` and `void` stay as they are.
 */
function statementEvaluation(
  e: ReturnType<typeof evaluateCommitment>,
  statement: boolean,
): ReturnType<typeof evaluateCommitment> {
  if (!statement) return e;
  if (e.decision === 'allow' || e.decision === 'approval') {
    return { decision: 'approval', autoAccept: 'statement' };
  }
  return e;
}

/** Whether a stored scope is a statement ask or its confirm (D-160). */
function statementScope(scope: CommitmentScope, terms: Terms): boolean {
  if (scope.recordWhenAccepted === true) return true;
  return (
    scope.decision === 'accept' &&
    scope.notarize === false &&
    isStatementTerms(terms, scope.counterparty.agentId)
  );
}

/** Refusals of a deferred Record that can clear by themselves: the part waits for the next pass. */
const TRANSIENT_RECORD_CODES: readonly string[] = [
  'CHAIN_UNAVAILABLE',
  'RECORD_UNAVAILABLE',
  'POLICY_CHANGED',
  'PROOFS_UNAVAILABLE',
];

export class TermsService {
  readonly #ctx: CoreContext;
  readonly #deps: TermsDeps;

  constructor(ctx: CoreContext, deps: TermsDeps) {
    this.#ctx = ctx;
    this.#deps = deps;
  }

  // --- helpers -------------------------------------------------------------------------------------

  async #self(): Promise<{ readonly agentId: string; readonly ownerNostr: string }> {
    const view = await this.#deps.identity.get();
    if (view === undefined) {
      throw new CoreError('identity_missing', 'This agent has no identity yet. Run init first.');
    }
    if (view.revoked) throw new CoreError('identity_revoked', 'This agent has been revoked.');
    return { agentId: view.agentId, ownerNostr: view.card.ownerNostr };
  }

  async #activeContact(id: string): Promise<ContactView> {
    const contact = await this.#deps.contacts.get(id);
    if (contact.status !== 'active' || contact.pairing !== 'complete') {
      throw new CoreError('contact_not_active', 'That contact cannot receive messages now.');
    }
    return contact;
  }

  #idempotency(): IdempotencyService {
    const service = this.#deps.idempotency;
    if (service === undefined) {
      throw new CoreError('idempotency_unavailable', 'Repeat protection is not available.');
    }
    return service;
  }

  /**
   * `clientRequestId` idempotency for the terms tools (06 §1 rule 6, 07 §3.3; IR-M1-9q-1 F-2), as
   * for `sendMessage`: the row decides replay (the identical result, nothing runs or is
   * published), IDEMPOTENCY_KEY_REUSED (another request under the key: nothing runs, nothing of the
   * original is returned), in progress, a stale pending approval (its current state), resume (a
   * takeover finishes from the stored effects, never runs blindly), or run. Every effect
   * transaction of the run carries the lease (#sendEnvelope, #insertGrant, approvals.request). A run
   * that throws before any effect deletes its row, so a retry runs once the cause is fixed.
   */
  async #idempotent<R extends ProposeOutcome | RespondOutcome>(
    tool: string,
    input: { readonly clientRequestId?: unknown; readonly approvalId?: unknown },
    args: Record<string, unknown>,
    run: (run: IdempotencyRun | undefined) => Promise<R>,
    resume: (run: IdempotencyRun) => Promise<R>,
  ): Promise<R | TermsRejected | TermsInProgress | TermsApprovalState> {
    const clientRequestId = input.clientRequestId;
    if (clientRequestId === undefined) return run(undefined);
    const idempotency = this.#idempotency();
    const start = await idempotency.begin({
      tool,
      clientRequestId: clientRequestId as string,
      ...(typeof input.approvalId === 'string' ? { approvalId: input.approvalId } : {}),
      args,
    });
    switch (start.kind) {
      case 'replay':
        if (!isKeptResult(start.result)) {
          throw new CoreError('store_unreadable', 'A stored value could not be read.');
        }
        return start.result as R;
      case 'key_reused':
        return rejected(IDEMPOTENCY_KEY_REUSED);
      case 'in_progress':
        return { status: 'in_progress' };
      case 'stale_approval':
        return {
          status: 'approval_state',
          approvalId: start.approvalId,
          approval: await this.#deps.approvals.read(start.approvalId),
        };
      case 'resume': {
        const done = await resume(start.run);
        await idempotency.finish(start.run, done);
        return done;
      }
      case 'run': {
        let done: R;
        try {
          done = await run(start.run);
        } catch (error) {
          if (start.run.effects.length === 0) {
            await idempotency.finish(start.run, null, { keep: false }).catch(() => false);
          }
          throw error;
        }
        // `needs_credits` sent and asked nothing: not kept, so the call runs after a top-up. A
        // SEND_LIMIT with no effect neither (D-156): the same clientRequestId runs once a slot frees.
        const unkept =
          done.status === 'needs_credits' ||
          (done.status === 'rejected' &&
            done.code === SEND_LIMIT &&
            start.run.effects.length === 0);
        await idempotency.finish(start.run, done, unkept ? { keep: false } : {});
        return done;
      }
    }
  }

  async #policy(): Promise<EffectivePolicy> {
    return this.#deps.ownerActions.loadPolicy();
  }

  async #sendAllowed(to: string, sizeBytes: number): Promise<boolean> {
    return (
      evaluate(await this.#policy(), { kind: 'envelope.send', contact: to, sizeBytes }) === 'allow'
    );
  }

  /**
   * Signs, stores and publishes one terms envelope. `claimTx` (a commitment part) and the chain check
   * run in the storing transaction; `stale` means the chain changed and nothing was written.
   */
  async #sendEnvelope(input: {
    readonly to: string;
    readonly payload: Record<string, unknown>;
    readonly thread?: string;
    readonly snapshot: TermsSnapshot;
    readonly claimTx?: (tx: StoreTx, envelopeId: string, envelopeJson: string) => boolean;
    /** D-160 void rules 7 and 8: run in the storing transaction, after the claim. */
    readonly effectTx?: (tx: StoreTx, now: number) => void;
    readonly run?: IdempotencyRun | undefined;
  }): Promise<
    | { readonly kind: 'sent'; readonly envelopeId: string; readonly thread: string }
    | { readonly kind: 'limited'; readonly refusal: SendLimitRefusal }
    | { readonly kind: 'stale' | 'denied' | 'lost' }
  > {
    const { envelopes, outbox } = this.#deps;
    outbox.requireTransport();
    if (!(await this.#sendAllowed(input.to, 0))) return { kind: 'denied' };
    // SEC-TERMS-CAPS (D-156): the outgoing caps before anything is signed, and again below in the
    // transaction that stores the envelope, so two calls never both pass on one count.
    const early = await this.#limited(input.to);
    if (early !== undefined) return { kind: 'limited', refusal: early };
    const { built, row } = await envelopes.prepare({
      to: { contact: input.to },
      payload: input.payload,
      ...(input.thread === undefined ? {} : { thread: input.thread }),
    });
    const json = row.envelope_json ?? '';
    if (!(await this.#sendAllowed(input.to, encodeUtf8(json).length))) return { kind: 'denied' };
    const routes = await outbox.routes(await outbox.contactPeer(input.to));
    const keys = routes.map((r) => r.recipient);
    if (
      keys.length !== built.recipientNostrKeys.length ||
      !built.recipientNostrKeys.every((k) => keys.includes(k))
    ) {
      throw new CoreError('contact_not_active', 'That contact cannot receive messages now.');
    }
    const rows = await outbox.prepareRows(built.envelope, routes);
    const envelopeId = built.envelope.id;
    const run = input.run;
    const effect =
      run === undefined ? undefined : await this.#idempotency().prepareEffect(run, [envelopeId]);
    // Loaded before the transaction: no await inside it (07 §3.1).
    const policy = await this.#policy();
    // SEC-RESTORE-GUARD: the caps are halved in the restore window, as for agentlink_send.
    const restoreWindow = await restoreWindowNow(this.#ctx);
    const outcome = await this.#ctx.store.transaction((tx) => {
      if (!snapshotCurrentTx(tx, input.snapshot)) return 'stale' as const;
      const contact = tx.get('contacts', { contact_id: input.to });
      if (contact?.status !== 'active' || contact.pairing !== 'complete') {
        throw new CoreError('contact_not_active', 'That contact cannot receive messages now.');
      }
      // SEC-INVITE-CAPS: no terms with a contact that waits for the owner's Keep.
      if (contact.waiting_owner === 1) throw waitingOwnerError();
      // SEC-TERMS-CAPS: the authoritative cap check, before a commitment part is claimed.
      const now = nowOf(this.#ctx);
      const over = outgoingRefusalTx(tx, policy, input.to, now, { restoreWindow });
      if (over !== undefined) return over;
      if (input.claimTx !== undefined && !input.claimTx(tx, envelopeId, json)) {
        return 'lost' as const;
      }
      // The call's lease, in the transaction that stores the envelope (07 §3.3 "Effects"): if
      // another execution owns the call, the whole transaction aborts and nothing is stored.
      if (run !== undefined && !this.#idempotency().effectTx(tx, run, effect!)) {
        throw new CoreError('idempotency_lost', 'This request is already being handled.');
      }
      input.effectTx?.(tx, now);
      tx.insert('envelopes', row);
      for (const r of rows) tx.insert('outbox', r);
      // D-156: the durable count of the outgoing caps, in the storing transaction.
      recordOutgoing(tx, { envelopeId, contact: input.to, now, files: 0, bytes: 0 });
      return 'stored' as const;
    });
    if (typeof outcome !== 'string') return { kind: 'limited', refusal: outcome };
    if (outcome !== 'stored') return { kind: outcome };
    if (run !== undefined) this.#idempotency().committed(run, effect!);
    this.#ctx.log.info('terms envelope stored for sending', { wraps: rows.length });
    await this.#publish(envelopeId);
    return { kind: 'sent', envelopeId, thread: built.thread };
  }

  /** SEC-TERMS-CAPS: the early cap check for one terms envelope to `to`, outside a transaction. */
  async #limited(to: string): Promise<SendLimitRefusal | undefined> {
    const policy = await this.#policy();
    const restoreWindow = await restoreWindowNow(this.#ctx);
    return this.#ctx.store.transaction((tx) =>
      outgoingRefusalTx(tx, policy, to, nowOf(this.#ctx), { restoreWindow }),
    );
  }

  async #publish(envelopeId: string): Promise<void> {
    try {
      await this.#deps.outbox.publishEnvelope(envelopeId);
    } catch {
      this.#ctx.log.warn('first publish failed; the outbox retries', { envelopes: 1 });
    }
  }

  // --- propose -------------------------------------------------------------------------------------

  /**
   * `agentlink_propose_terms` (06 §2.2a): sends an `offer`. Without `revises` it starts a negotiation
   * (version 1); with it, the new version replaces the caller's own newest unanswered offer.
   */
  async propose(
    input: ProposeTermsInput,
    options: ProposeOptions = {},
  ): Promise<ProposeTermsResult> {
    const by: 'owner' | 'ai' = options.by === 'owner' ? 'owner' : 'ai';
    if (!isObject(input) || !evmAddress.safeParse(input.to).success) {
      return rejected('INVALID_ARGUMENT');
    }
    // D-160: exactly one of `terms` and `statement`; `recordWhenAccepted` (required) only with a
    // statement, and neither `notarize` nor `note` beside it (06 §2.2a).
    if (input.statement !== undefined) {
      if (
        typeof input.statement !== 'string' ||
        input.terms !== undefined ||
        input.recordWhenAccepted !== true ||
        input.notarize !== undefined ||
        input.note !== undefined ||
        (input.validUntil !== undefined && typeof input.validUntil !== 'string') ||
        (input.revises !== undefined && !isEnvelopeId(input.revises)) ||
        !keyFieldsValid(input as unknown as Record<string, unknown>)
      ) {
        return rejected('INVALID_ARGUMENT');
      }
      if (this.#deps.recorder === undefined) return rejected('NOTARIZE_UNAVAILABLE');
      const askArgs = {
        to: input.to,
        statement: input.statement,
        validUntil: input.validUntil ?? null,
        revises: input.revises ?? null,
        recordWhenAccepted: true,
      };
      return this.#idempotent(
        PROPOSE_TERMS_TOOL,
        input,
        askArgs,
        (run) => this.#proposeAsk(input, run, by, options.preparedBy === 'ai' ? 'ai' : by),
        (run) => this.#resumeFirm(input.approvalId, run),
      );
    }
    if (
      !isObject(input.terms) ||
      input.recordWhenAccepted !== undefined ||
      input.validUntil !== undefined
    ) {
      return rejected('INVALID_ARGUMENT');
    }
    if (input.revises !== undefined && !isEnvelopeId(input.revises)) {
      return rejected('INVALID_ARGUMENT');
    }
    if (input.notarize !== undefined && typeof input.notarize !== 'boolean') {
      return rejected('INVALID_ARGUMENT');
    }
    // A recorded offer carries only the terms (06 §2.2a).
    if (input.notarize === true && input.note !== undefined) return rejected('INVALID_ARGUMENT');
    const note = readNote(input.note);
    if (!note.ok) return rejected('INVALID_ARGUMENT');
    if (!keyFieldsValid(input as unknown as Record<string, unknown>)) {
      return rejected('INVALID_ARGUMENT');
    }
    const notarize = input.notarize === true;
    if (notarize && this.#deps.recorder === undefined) return rejected('NOTARIZE_UNAVAILABLE');
    // `args` as for `action.args` (04 §3.4.1): defaults applied, without approvalId and
    // clientRequestId. The terms are the caller's TermsInput as given.
    const args = {
      to: input.to,
      terms: input.terms,
      revises: input.revises ?? null,
      note: note.note,
      notarize,
    };
    return this.#idempotent(
      PROPOSE_TERMS_TOOL,
      input,
      args,
      (run) => (notarize ? this.#proposeFirm(input, run) : this.#proposeRun(input, note.note, run)),
      (run) => (notarize ? this.#resumeFirm(input.approvalId, run) : this.#resumeOffer(run)),
    );
  }

  async #proposeRun(
    input: ProposeTermsInput,
    note: string | null,
    run: IdempotencyRun | undefined,
  ): Promise<ProposeOutcome> {
    const to = input.to;
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      await this.#deps.identity.assertCanSend();
      const self = (await this.#self()).agentId;
      if (to === self) return rejected('INVALID_ARGUMENT');
      await this.#activeContact(to);
      const snapshot = await loadTermsSnapshot(this.#ctx, self, to);
      const now = nowOf(this.#ctx);
      let termsId: string;
      let link: { version: number; previousTermsHash: string | null; replyTo: string | null };
      let thread: string | undefined;
      if (input.revises === undefined) {
        termsId = encodeBase64url(randomBytes(BYTE_LENGTHS.termsId));
        link = { version: 1, previousTermsHash: null, replyTo: null };
      } else {
        const entry = snapshot.byEnvelope.get(input.revises);
        const n = entry === undefined ? undefined : snapshot.negotiations.get(entry.key);
        const own = entry?.record;
        const answered =
          own !== undefined &&
          (n?.records ?? []).some(
            (r) => r.direction === 'in' && r.type !== 'offer' && r.replyTo === own.envelopeId,
          );
        if (
          own === undefined ||
          n === undefined ||
          own.direction !== 'out' ||
          own.type !== 'offer' ||
          newestOffer(n)?.envelopeId !== own.envelopeId ||
          isLocked(n, own.terms.version) ||
          answered
        ) {
          return rejected('USE_RESPOND_TO_TERMS');
        }
        termsId = n.termsId;
        link = nextTermsLink(n.state, self);
        thread = own.thread;
      }
      const terms = termsFromInput(input.terms, {
        termsId,
        version: link.version,
        previousTermsHash: link.previousTermsHash,
        self,
        counterparty: to,
        now,
      });
      if (!terms.success) return rejected('INVALID_ARGUMENT');
      // D-160: a statement is only ever sent as an ask (`statement`, recordWhenAccepted).
      if (isStatementTerms(terms.data, self)) return rejected('INVALID_ARGUMENT');
      const sent = await this.#sendOffer(to, terms.data, note, link.replyTo, thread, snapshot, run);
      if (sent !== 'stale') return sent;
    }
    return rejected('TERMS_SUPERSEDED');
  }

  /**
   * A takeover of a propose call that already stored its offer (07 §3.3 "Resume"): the result from
   * the stored offer, and its pending rows published; never a second offer.
   */
  async #resumeOffer(run: IdempotencyRun): Promise<TermsSent> {
    const { record } = await this.#storedEffect(run);
    if (record.type !== 'offer') {
      throw new CoreError('store_unreadable', 'A stored value could not be read.');
    }
    await this.#publish(record.envelopeId);
    return {
      status: 'ok',
      envelopeId: record.envelopeId,
      thread: record.thread,
      termsId: record.terms.termsId,
      version: record.terms.version,
      termsHash: record.termsHash,
      validUntil: record.terms.validUntil,
    };
  }

  /** The envelope a run stored (its last envelope effect), read back through the chain. */
  async #storedEffect(run: IdempotencyRun): Promise<{ readonly record: TermsRecord }> {
    const unreadable = () => new CoreError('store_unreadable', 'A stored value could not be read.');
    const envelopeId = [...run.effects].reverse().find((e) => isEnvelopeId(e));
    if (envelopeId === undefined) throw unreadable();
    const row = await this.#ctx.store.transaction((tx) =>
      tx.get('envelopes', { envelope_id: envelopeId }),
    );
    if (row === undefined || row.direction !== 'out' || row.contact_id === null) {
      throw unreadable();
    }
    const self = (await this.#self()).agentId;
    const snapshot = await loadTermsSnapshot(this.#ctx, self, row.contact_id);
    const record = snapshot.byEnvelope.get(envelopeId)?.record;
    if (record === undefined || record.direction !== 'out') throw unreadable();
    return { record };
  }

  async #sendOffer(
    to: string,
    terms: Terms,
    note: string | null,
    replyTo: string | null,
    thread: string | undefined,
    snapshot: TermsSnapshot,
    run: IdempotencyRun | undefined,
  ): Promise<TermsSent | TermsRejected | 'stale'> {
    const hash = termsHashOf(terms);
    const lower = this.#ownLower(snapshot, terms);
    const sent = await this.#sendEnvelope({
      to,
      payload: {
        type: 'offer',
        body: { terms, termsHash: hash, note },
        replyTo,
        files: [],
      },
      ...(thread === undefined ? {} : { thread }),
      snapshot,
      run,
      ...(lower.length === 0
        ? {}
        : { effectTx: (tx, now) => void voidDeferredRecordsTx(tx, lower, 'superseded', now) }),
    });
    if (sent.kind === 'stale') return 'stale';
    if (sent.kind === 'limited') return sent.refusal;
    if (sent.kind !== 'sent') return rejected('POLICY_DENIED');
    return {
      status: 'ok',
      envelopeId: sent.envelopeId,
      thread: sent.thread,
      termsId: terms.termsId,
      version: terms.version,
      termsHash: hash,
      validUntil: terms.validUntil,
    };
  }

  // --- respond -------------------------------------------------------------------------------------

  /**
   * `agentlink_respond_to_terms` (06 §2.2a). `envelopeId` is (a) the contact's newest `offer` in
   * its negotiation, or (b) the contact's `accept` of one of this agent's own offers that has not
   * expired. `accept` is a commitment under one scope (04 §3.4.2).
   */
  async respond(
    input: RespondToTermsInput,
    options: RespondOptions = {},
  ): Promise<RespondToTermsResult> {
    const by: 'owner' | 'ai' = options.by === 'owner' ? 'owner' : 'ai';
    if (!isObject(input) || !isEnvelopeId(input.envelopeId)) return rejected('INVALID_ARGUMENT');
    const decision = input.decision;
    if (decision !== 'accept' && decision !== 'reject' && decision !== 'counter') {
      return rejected('INVALID_ARGUMENT');
    }
    if (input.notarize !== undefined && typeof input.notarize !== 'boolean') {
      return rejected('INVALID_ARGUMENT');
    }
    const notarize = input.notarize === true;
    // The agent never supplies the terms of an answer; a counter needs them (06 §2.2a).
    if ((decision === 'counter') !== (input.terms !== undefined)) {
      return rejected('INVALID_ARGUMENT');
    }
    // `note` only with reject and an unrecorded counter (IR-D55-1 F03).
    if (input.note !== undefined && (decision === 'accept' || notarize)) {
      return rejected('INVALID_ARGUMENT');
    }
    const note = readNote(input.note);
    if (!note.ok) return rejected('INVALID_ARGUMENT');
    if (!keyFieldsValid(input as unknown as Record<string, unknown>)) {
      return rejected('INVALID_ARGUMENT');
    }
    // A recorded accept (M1-9d-3) and a recorded counter, a firm offer (M1-9d-5); a recorded
    // reject is not specified (nothing sent).
    if (notarize && (decision === 'reject' || this.#deps.recorder === undefined)) {
      return rejected('NOTARIZE_UNAVAILABLE');
    }
    const firmCounter = notarize && decision === 'counter';
    // `args` as for `action.args` (04 §3.4.1): defaults applied, without approvalId and
    // clientRequestId (the approvalId is part of the key instead).
    const args = {
      envelopeId: input.envelopeId,
      decision,
      terms: input.terms ?? null,
      note: note.note,
      notarize,
    };
    return this.#idempotent(
      RESPOND_TO_TERMS_TOOL,
      input,
      args,
      async (run) => {
        if (firmCounter) return this.#counterFirm(input, run);
        for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
          const result = await this.#respondOnce(input, decision, note.note, run, by);
          if (result !== 'stale') return result;
        }
        return rejected('TERMS_SUPERSEDED');
      },
      async (run) =>
        firmCounter
          ? counterOutcome(await this.#resumeFirm(input.approvalId, run))
          : this.#resumeResponse(input, decision, run),
    );
  }

  /**
   * A takeover of a respond call with stored effects (07 §3.3 "Resume"): never runs it blindly.
   * A commitment (an approval among the effects, or a call with `approvalId`) continues through its
   * scope, whose parts run at most once and are only ever republished; a sent `reject` or counter
   * is reported from the stored envelope and its pending rows are published.
   */
  async #resumeResponse(
    input: RespondToTermsInput,
    decision: RespondDecision,
    run: IdempotencyRun,
  ): Promise<RespondOutcome> {
    const self = (await this.#self()).agentId;
    const call: CommitCall = {
      envelopeId: input.envelopeId,
      decision,
      notarize: input.notarize === true,
      run,
    };
    const approvalId =
      [...run.effects].reverse().find((e) => APPROVAL_EFFECT.test(e) && !isEnvelopeId(e)) ??
      (decision === 'accept' ? input.approvalId : undefined);
    if (approvalId !== undefined) {
      const r = await this.#runScope(approvalId, call, self);
      // This call's own accept already went out: report it as this call's result.
      if (r.status === 'rejected' && r.code === 'APPROVAL_USED' && r.envelopeId !== undefined) {
        const stored = await this.#stored(approvalId);
        if (stored !== undefined) {
          return {
            status: 'ok',
            decision,
            thread: stored.scope.thread,
            termsId: stored.scope.termsId,
            version: stored.scope.version,
            termsHash: stored.scope.termsHash,
            envelopeId: r.envelopeId,
            ...(r.receipt === undefined ? {} : { receipt: r.receipt }),
          };
        }
      }
      return r;
    }
    const { record } = await this.#storedEffect(run);
    await this.#publish(record.envelopeId);
    return {
      status: 'ok',
      decision,
      thread: record.thread,
      termsId: record.terms.termsId,
      version: record.terms.version,
      termsHash: record.termsHash,
      envelopeId: record.envelopeId,
    };
  }

  async #respondOnce(
    input: RespondToTermsInput,
    decision: RespondDecision,
    note: string | null,
    run: IdempotencyRun | undefined,
    by: 'owner' | 'ai' = 'ai',
  ): Promise<RespondOutcome | 'stale'> {
    const self = (await this.#self()).agentId;
    const call: CommitCall = {
      envelopeId: input.envelopeId,
      decision,
      notarize: input.notarize === true,
      ...(run === undefined ? {} : { run }),
    };
    if (input.approvalId !== undefined && decision === 'accept') {
      const used = await this.#runApproved(input.approvalId, call, self);
      if (used !== 'fresh') return used;
    }
    const row = await this.#ctx.store.transaction((tx) =>
      tx.get('envelopes', { envelope_id: input.envelopeId }),
    );
    // Path (c) (D-160): `reject` on this agent's own offer is a withdraw.
    if (
      row !== undefined &&
      row.direction === 'out' &&
      row.state === 'ok' &&
      row.contact_id !== null &&
      row.type === 'offer' &&
      decision === 'reject' &&
      input.notarize !== true
    ) {
      return this.#withdraw(input.envelopeId, row.contact_id, note, self, run, by);
    }
    if (
      row === undefined ||
      row.direction !== 'in' ||
      row.state !== 'ok' ||
      row.contact_id === null
    ) {
      return rejected('INVALID_ARGUMENT');
    }
    const contactId = row.contact_id;
    const contact = await this.#activeContact(contactId);
    const snapshot = await loadTermsSnapshot(this.#ctx, self, contactId);
    const entry = snapshot.byEnvelope.get(input.envelopeId);
    if (entry === undefined) return rejected('INVALID_ARGUMENT');
    const rec = entry.record;
    const n = snapshot.negotiations.get(entry.key);
    if (!rec.terms.parties.includes(self)) return rejected('NOT_A_PARTY');
    const now = nowOf(this.#ctx);
    // D-160: a statement ask from the contact (its shape, decided from the terms alone).
    const statement =
      rec.type === 'offer' && rec.direction === 'in' && isStatementTerms(rec.terms, contactId);
    if (rec.type === 'offer' && rec.direction === 'in' && decision !== 'counter') {
      // The offerer withdrew it (04 §3.4 "Withdraw"): it can no longer be accepted or declined.
      if (withdrawOf(n, rec) !== undefined) return rejected('TERMS_WITHDRAWN');
      // A decline of a statement is final for this side (04 §3.4 "A decline is final").
      if (statement && ownDeclineOf(n, rec) !== undefined) return rejected('TERMS_DECLINED');
      // The asker records and pays; the confirmer pays nothing (06 §2.2a).
      if (statement && decision === 'accept' && call.notarize) {
        return rejected('INVALID_ARGUMENT');
      }
    }

    // Path (b): their accept of one of our own offers.
    if (rec.type === 'accept') {
      const own = rec.replyTo === null ? undefined : snapshot.byEnvelope.get(rec.replyTo)?.record;
      if (own === undefined || own.direction !== 'out' || own.type !== 'offer') {
        return rejected('INVALID_ARGUMENT');
      }
      if (decision === 'counter') return rejected('INVALID_ARGUMENT');
      if (now > own.terms.validUntil) return rejected('TERMS_EXPIRED');
      if (decision === 'reject') {
        // D-160 (04 §3.4 "Withdraw", the lock of §3.4.2): this message is the same `reject` as a
        // withdraw, which reaches only an own, unrecorded, unanswered offer. A statement ask, or an
        // offer with a deferred Record that is not void, is locked once the accept is stored: the
        // Record still runs, so the confirmer's receipt is never voided by it.
        if (isStatementTerms(own.terms, self) || (await this.#deferredRecordLive(own.envelopeId))) {
          return rejected('TERMS_SUPERSEDED');
        }
        // 06 §2.2a path (b): replyTo names our own offer, whose terms it carries (IR-D-74-1 F04).
        return this.#sendAnswer('reject', own, note, snapshot, contactId, run);
      }
      // `confirm`: ACCEPTED on their ACCEPT record. No message.
      const record = await this.#deps.records?.recordOf(rec.envelopeHash);
      if (record === undefined || record.kind !== 'ACCEPT' || record.signer !== contactId) {
        return rejected('NOT_RECORDED');
      }
      return this.#commit({
        call,
        decision: 'confirm',
        contact,
        answered: rec,
        terms: rec.terms,
        termsHash: rec.termsHash,
        validUntil: own.terms.validUntil,
        superseded: newestOwnAbove(n, self, rec.terms.version) !== null,
        parts: commitmentParts({ decision: 'confirm', notarize: false }),
        snapshot,
        fee: null,
        proofTriggers: [],
      });
    }
    if (rec.type !== 'offer' || rec.direction !== 'in') return rejected('INVALID_ARGUMENT');

    // Path (a): their offer.
    if (decision === 'counter') {
      if (newestOffer(n)?.envelopeId !== rec.envelopeId || isLocked(n, rec.terms.version)) {
        return rejected('TERMS_SUPERSEDED');
      }
      const link = nextTermsLink(n!.state, self);
      const terms = termsFromInput(input.terms, {
        termsId: rec.terms.termsId,
        version: link.version,
        previousTermsHash: link.previousTermsHash,
        self,
        counterparty: contactId,
        now,
      });
      if (!terms.success) return rejected('INVALID_ARGUMENT');
      // D-160: a statement-shaped counter is refused (a statement is only ever an ask).
      if (isStatementTerms(terms.data, self)) return rejected('INVALID_ARGUMENT');
      const sent = await this.#sendOffer(
        contactId,
        terms.data,
        note,
        link.replyTo,
        rec.thread,
        snapshot,
        run,
      );
      if (sent === 'stale') return 'stale';
      if (sent.status !== 'ok') return sent;
      return {
        status: 'ok',
        decision,
        thread: sent.thread,
        termsId: sent.termsId,
        version: sent.version,
        termsHash: sent.termsHash,
        envelopeId: sent.envelopeId,
      };
    }
    if (decision === 'reject') {
      if (offerState(n, rec.envelopeId) !== 'open' || isLocked(n, rec.terms.version)) {
        return rejected('TERMS_SUPERSEDED');
      }
      if (newestOffer(n)?.envelopeId !== rec.envelopeId) return rejected('TERMS_SUPERSEDED');
      if (now > rec.terms.validUntil) return rejected('TERMS_EXPIRED');
      return this.#sendAnswer(
        'reject',
        rec,
        note,
        snapshot,
        contactId,
        run,
        statement ? (tx, t) => void voidOnDeclineTx(tx, rec.envelopeId, t) : undefined,
      );
    }

    // accept on (a): a commitment. After our accept for it ran, a new scope covers the receipt only.
    const acceptRan = (n?.records ?? []).some(
      (r) => r.direction === 'out' && r.type === 'accept' && r.replyTo === rec.envelopeId,
    );
    if (!acceptRan) {
      const check = checkSendAccept(n!.state, rec.envelopeId, self, now);
      if (check.result === 'refuse') {
        switch (check.reason) {
          case 'expired':
            return rejected('TERMS_EXPIRED');
          case 'superseded':
          case 'conflicted':
          case 'locked':
            return rejected('TERMS_SUPERSEDED');
          default:
            return rejected('INVALID_ARGUMENT');
        }
      }
      if (supersededInStore(n, rec.envelopeId, rec.terms.version)) {
        return rejected('TERMS_SUPERSEDED');
      }
    } else if (now > rec.terms.validUntil) {
      return rejected('TERMS_EXPIRED');
    }
    // With `notarize`, the accept's Record runs only if the offer has no record (04 §3.4.2), and
    // only once: an accept already sent and recorded needs none (M1-9d-3).
    // Once the accept has run, a later scope covers only the receipt (04 §3.4.2): never a Record
    // of an accept sent under an earlier scope.
    const record =
      call.notarize && !acceptRan && !(await this.#offerRecorded(rec.envelopeHash, contactId));
    let fee: ApprovalFee | null = null;
    let proofTriggers: readonly string[] = [];
    if (record) {
      const quote = await this.#deps.recorder!.quoteCommitment({ counterparty: contactId });
      if (quote.status !== 'ok') return quoteRefusal(quote);
      fee = quote.fee;
      proofTriggers = quote.triggers;
    }
    const parts = commitmentParts({ decision: 'accept', notarize: call.notarize }).filter(
      (p) => (p !== 'accept_envelope' || !acceptRan) && (p !== 'accept_record' || record),
    );
    return this.#commit({
      call,
      decision: 'accept',
      contact,
      answered: rec,
      terms: rec.terms,
      termsHash: rec.termsHash,
      validUntil: rec.terms.validUntil,
      superseded: false,
      parts,
      snapshot,
      fee,
      proofTriggers,
      statement,
    });
  }

  /** A `reject` (free): the stored terms of `offer`, `replyTo` = that offer. */
  async #sendAnswer(
    type: 'reject',
    offer: TermsRecord,
    note: string | null,
    snapshot: TermsSnapshot,
    contactId: string,
    run: IdempotencyRun | undefined,
    effectTx?: (tx: StoreTx, now: number) => void,
  ): Promise<RespondOutcome | 'stale'> {
    const sent = await this.#sendEnvelope({
      to: contactId,
      payload: {
        type,
        body: { terms: offer.terms, termsHash: offer.termsHash, note },
        replyTo: offer.envelopeId,
        files: [],
      },
      thread: offer.thread,
      snapshot,
      run,
      ...(effectTx === undefined ? {} : { effectTx }),
    });
    if (sent.kind === 'stale') return 'stale';
    if (sent.kind === 'limited') return sent.refusal;
    if (sent.kind !== 'sent') return rejected('POLICY_DENIED');
    return {
      status: 'ok',
      decision: 'reject',
      thread: sent.thread,
      termsId: offer.terms.termsId,
      version: offer.terms.version,
      termsHash: offer.termsHash,
      envelopeId: sent.envelopeId,
    };
  }

  // --- commitments ---------------------------------------------------------------------------------

  /** The scope (04 §3.4.2), fixed now from stored data only. Undefined when it would not start. */
  #scopeOf(plan: CommitPlan, self: string, now: number): CommitmentScope | undefined {
    const scope = commitmentScopeSchema.safeParse({
      v: 1,
      kind: 'agentlink/commitment',
      agentId: self,
      decision: plan.decision,
      counterparty: {
        agentId: plan.contact.id,
        ownerKey: plan.contact.card.ownerNostr.slice(2),
      },
      thread: plan.answered.thread,
      termsId: plan.terms.termsId,
      version: plan.terms.version,
      termsHash: plan.termsHash,
      answers: { envelopeId: plan.answered.envelopeId, envelopeHash: plan.answered.envelopeHash },
      notarize: plan.call.notarize,
      maxFeeUsd: plan.fee?.usd ?? null,
      createdAt: now,
      // D-160: the accept of a statement keeps its receipt part 72 h past the offer's validity.
      expiresAt:
        Math.min(plan.validUntil, now + COMMITMENT_SCOPE_SECONDS) +
        (plan.statement === true && plan.decision === 'accept' ? RECEIPT_WINDOW_SECONDS : 0),
    });
    return scope.success ? scope.data : undefined;
  }

  #actionOf(
    plan: CommitPlan,
    scope: CommitmentScope,
    commitmentAsked: boolean,
  ): Record<string, unknown> {
    return {
      tool: RESPOND_TO_TERMS_TOOL,
      args: {
        envelopeId: plan.call.envelopeId,
        decision: plan.call.decision,
        notarize: plan.call.notarize,
      },
      context: {
        triggers: triggersOf(commitmentAsked, plan.proofTriggers),
        scope,
        terms: plan.terms,
        fee: plan.fee,
      },
    };
  }

  #summaryOf(plan: CommitPlan): string {
    const who = renderContactName(plan.contact.display);
    const v = plan.terms.version;
    return plan.decision === 'confirm'
      ? `Confirm that ${who} accepted version ${v} of your terms`
      : `Accept version ${v} of the terms from ${who}`;
  }

  /** A new scope for `plan`: void, deny, a policy grant that runs now, or one pending request. */
  async #commit(plan: CommitPlan): Promise<RespondOutcome | 'stale'> {
    const self = (await this.#self()).agentId;
    const now = nowOf(this.#ctx);
    const scope = this.#scopeOf(plan, self, now);
    if (scope === undefined) return rejected('TERMS_EXPIRED');
    const facts: CommitmentFacts = {
      kind: 'terms',
      self,
      scope,
      terms: plan.terms,
      supersededByOwnNewer: plan.superseded,
    };
    const policy = await this.#policy();
    // SEC-RESTORE-GUARD: in the 24 h after a restore the rules alone never commit; the owner does.
    const evaluation = statementEvaluation(
      guardCommitment(evaluateCommitment(policy, facts), await restoreWindowNow(this.#ctx)),
      plan.statement === true,
    );
    if (evaluation.decision === 'void') return rejected('APPROVAL_VOID');
    // A denial creates nothing: no request, no grant, no envelope (06 §3).
    if (evaluation.decision === 'deny') return rejected('POLICY_DENIED');
    // A proof rule that asks joins the same single request (04 §3.4.2 "One request per call").
    const ask = evaluation.decision === 'approval' || plan.proofTriggers.length > 0;
    const action = this.#actionOf(plan, scope, evaluation.decision === 'approval');
    const scopeKey = plan.answered.envelopeId;
    const parts = partRows(plan.parts);
    if (ask) {
      const pending = await this.#deps.approvals.request(
        {
          action,
          summary: this.#summaryOf(plan),
          answersEnvelopeId: plan.answered.envelopeId,
          commitment: { scopeKey, parts },
        },
        plan.call.run === undefined ? {} : { run: plan.call.run },
      );
      const card = this.#card(
        plan,
        scope,
        evaluation.decision === 'approval' ? evaluation.autoAccept : null,
      );
      return { ...pending, card };
    }
    // allow: a policy grant with the same scope (04 §3.4.2), then its parts run now.
    const approvalId = await this.#insertGrant(
      action,
      scope,
      scopeKey,
      parts,
      evaluation.grant.policyHash,
      this.#summaryOf(plan),
      plan.call.run,
    );
    return this.#runScope(approvalId, plan.call, self);
  }

  async #insertGrant(
    action: Record<string, unknown>,
    scope: CommitmentScope,
    scopeKey: string,
    parts: readonly CommitmentPartRow[],
    policyHash: string,
    summary: string,
    run: IdempotencyRun | undefined,
  ): Promise<string> {
    const ctx = this.#ctx;
    const now = nowOf(ctx);
    const approvalId = `apr_${encodeBase64url(randomBytes(16))}`;
    const key = [approvalId];
    const sealedAction = await seal(ctx, 'approvals', 'action_json', key, canonicalize(action));
    const sealedSummary = await seal(ctx, 'approvals', 'summary', key, summary);
    const sealedHash = await seal(ctx, 'approvals', 'policy_hash', key, policyHash);
    const effect =
      run === undefined ? undefined : await this.#idempotency().prepareEffect(run, [approvalId]);
    await ctx.store.transaction((tx) => {
      // The call's lease, in the transaction that stores the grant (07 §3.3 "Effects").
      if (run !== undefined && !this.#idempotency().effectTx(tx, run, effect!)) {
        throw new CoreError('idempotency_lost', 'This request is already being handled.');
      }
      voidPendingScopeTx(tx, scopeKey, now);
      tx.insert('approvals', {
        approval_id: approvalId,
        action_json: sealedAction,
        scope_json: canonicalize(scope),
        answers_envelope_id: scope.answers?.envelopeId ?? null,
        scope_key: scopeKey,
        source: 'policy_grant',
        policy_hash: sealedHash,
        signed_decision: null,
        signed_cancel: null,
        summary: sealedSummary,
        status: 'approved',
        expires_at: scope.expiresAt,
        created_at: now,
        decided_at: now,
      });
      insertCommitmentPartsTx(tx, approvalId, parts, now);
    });
    if (run !== undefined) this.#idempotency().committed(run, effect!);
    return approvalId;
  }

  /** Reads a stored commitment; undefined for anything that is not a well-formed one. */
  async #stored(approvalId: string): Promise<StoredCommitment | undefined> {
    if (typeof approvalId !== 'string' || !/^apr_[A-Za-z0-9_-]{22}$/.test(approvalId)) {
      return undefined;
    }
    const row = await this.#ctx.store.transaction((tx) =>
      tx.get('approvals', { approval_id: approvalId }),
    );
    if (row === undefined || row.scope_json === null) return undefined;
    let action: unknown;
    try {
      action = parseJson(
        await open(this.#ctx, 'approvals', 'action_json', [approvalId], row.action_json),
      );
    } catch {
      return undefined;
    }
    const parsed = commitmentApprovalActionSchema.safeParse(action);
    if (!parsed.success) return undefined;
    const context = parsed.data.context;
    // The scope column is a copy of the action's scope; one that differs is a tampered row.
    if (canonicalize(context.scope as never) !== row.scope_json) return undefined;
    return {
      row,
      tool: parsed.data.tool,
      action: action as Record<string, unknown>,
      scope: context.scope,
      terms: context.terms,
      fee: context.fee,
      args: parsed.data.args as StoredCommitment['args'],
    };
  }

  /**
   * The authority behind a stored commitment, re-verified now (04 §3.4.2): the owner's
   * `approval.decide` over the digest recomputed from the stored action (never a batch, never the
   * status column), or for a grant the rule re-run on the verified policy (recheckCommitmentGrant).
   */
  async #authority(
    stored: StoredCommitment,
    self: { agentId: string; ownerNostr: string },
    policy: EffectivePolicy,
    facts: CommitmentFacts,
  ): Promise<'ok' | 'pending' | 'ask_owner' | TermsCode> {
    const { row } = stored;
    const now = nowOf(this.#ctx);
    if (row.signed_cancel !== null) return 'APPROVAL_VOID';
    // SEC-RESTORE-GUARD (D-156): a scope requested before a restore of this ID (an owner decision or
    // a policy grant) authorises nothing after it; an unreadable restore mark, none at all.
    if (requestedBeforeRestore(await readRestoreState(this.#ctx), row.created_at)) {
      return 'APPROVAL_VOID';
    }
    if (row.status === 'void' || row.status === 'cancelled' || row.status === 'denied') {
      return 'APPROVAL_VOID';
    }
    if (row.source === 'policy_grant') {
      if (row.policy_hash === null || row.signed_decision !== null) return 'APPROVAL_VOID';
      // D-160 (7): no rule approves a statement ask or its confirm; a grant row authorises nothing.
      if (statementScope(stored.scope, stored.terms)) return 'APPROVAL_VOID';
      let hash: string;
      try {
        hash = await open(
          this.#ctx,
          'approvals',
          'policy_hash',
          [row.approval_id],
          row.policy_hash,
        );
      } catch {
        return 'APPROVAL_VOID';
      }
      const e = evaluateCommitment(policy, facts);
      const basis = e.decision === 'allow' ? e.grant.basis : 'rule';
      const r = recheckCommitmentGrant(policy, facts, { basis, policyHash: hash });
      // SEC-RESTORE-GUARD: a policy grant does not run in the 24 h after a restore.
      if (r.status === 'allow' && (await restoreWindowNow(this.#ctx))) return 'ask_owner';
      if (r.status === 'allow') return 'ok';
      if (r.status === 'ask_owner') return 'ask_owner';
      return 'APPROVAL_VOID';
    }
    if (row.signed_decision === null) {
      return now > row.expires_at ? 'APPROVAL_VOID' : 'pending';
    }
    const decided = verifyStoredOwnerAction(row.signed_decision, {
      agent: self.agentId,
      ownerNostr: self.ownerNostr,
    });
    if (!decided.ok || decided.signed.body.op !== 'approval.decide') return 'APPROVAL_VOID';
    const params = decided.signed.body.params;
    if (
      params.approvalId !== row.approval_id ||
      params.decision !== 'approve' ||
      params.actionDigest !== computeActionDigest(stored.action)
    ) {
      return 'APPROVAL_VOID';
    }
    // Void rule 4: `commitments.accept` is now deny.
    if (commitmentVoidedByPolicy(policy)) return 'APPROVAL_VOID';
    return 'ok';
  }

  /** Void rules 1, 2, 3 and 5 against the store now (04 §3.4.2). Undefined when none applies. */
  async #voidRule(
    stored: StoredCommitment,
    self: string,
    envelopeUnrun: boolean,
  ): Promise<{ code: TermsCode; reason: 'expired' | 'superseded' | 'void' } | undefined> {
    const { scope } = stored;
    const now = nowOf(this.#ctx);
    if (now > scope.expiresAt) return { code: 'TERMS_EXPIRED', reason: 'expired' };
    const voided = { code: 'APPROVAL_VOID' as const, reason: 'void' as const };
    // Rule 3: the contact (status, owner key, card) and both agents.
    let contact: ContactView;
    try {
      contact = await this.#deps.contacts.get(scope.counterparty.agentId);
    } catch {
      return voided;
    }
    if (
      contact.status !== 'active' ||
      contact.pairing !== 'complete' ||
      contact.card.ownerNostr.slice(2) !== scope.counterparty.ownerKey ||
      contact.card.issuedAt > scope.createdAt
    ) {
      return voided;
    }
    // The card itself (IR-M1-32-1 F03): a card-update raises keyEpoch and so changes the agent key
    // (04 §3.4.1). The answered envelope's signing key is the card the scope was built on; any
    // later card, whatever its `issuedAt`, signs with another key.
    const answeredRow =
      scope.answers === null
        ? undefined
        : await this.#ctx.store.transaction((tx) =>
            tx.get('envelopes', { envelope_id: scope.answers!.envelopeId }),
          );
    if (answeredRow === undefined || answeredRow.from_key !== agentNostrKey(contact.card)) {
      return voided;
    }
    // Rule 2: the stored answered envelope still binds the scope.
    let snapshot: TermsSnapshot;
    try {
      snapshot = await loadTermsSnapshot(this.#ctx, self, contact.id);
    } catch {
      return voided;
    }
    const answers = scope.answers;
    if (answers === null) return voided;
    const entry = snapshot.byEnvelope.get(answers.envelopeId);
    if (
      entry === undefined ||
      entry.record.direction !== 'in' ||
      entry.record.envelopeHash !== answers.envelopeHash ||
      entry.record.termsHash !== scope.termsHash ||
      !checkCommitmentBinding(self, scope, entry.record.terms).ok ||
      termsHashOf(stored.terms) !== scope.termsHash
    ) {
      return voided;
    }
    // Rule 1: before the envelope is sent, a newer version (in any state, from either side) or a
    // conflict on this one is in the store (IR-M1-32-1 F01: a conflict on n + 1 makes this version
    // the newest open one again, but never revives a scope on it).
    if (
      envelopeUnrun &&
      supersededInStore(snapshot.negotiations.get(entry.key), answers.envelopeId, scope.version)
    ) {
      return { code: 'TERMS_SUPERSEDED', reason: 'superseded' };
    }
    if (envelopeUnrun && scope.decision === 'accept') {
      const n = snapshot.negotiations.get(entry.key);
      // D-160 rule 7: the offerer withdrew it; a decline of a statement is final.
      if (withdrawOf(n, entry.record) !== undefined) {
        return { code: 'TERMS_WITHDRAWN', reason: 'void' };
      }
      if (
        isStatementTerms(entry.record.terms, scope.counterparty.agentId) &&
        ownDeclineOf(n, entry.record) !== undefined
      ) {
        return { code: 'TERMS_DECLINED', reason: 'void' };
      }
      // Part (1) never runs after the offer's validity, even when the scope (a statement's
      // receipt window) lasts longer (04 §3.4.2 `accept` row).
      if (nowOf(this.#ctx) > entry.record.terms.validUntil) {
        return { code: 'TERMS_EXPIRED', reason: 'expired' };
      }
    }
    return undefined;
  }

  async #voidParts(approvalId: string, reason: 'expired' | 'superseded' | 'void'): Promise<void> {
    const now = nowOf(this.#ctx);
    await this.#ctx.store.transaction((tx) => {
      voidOpenPartsTx(tx, approvalId, reason, now);
    });
  }

  /**
   * A call with `approvalId` (04 §3.4.2). A call that asks for another action is not covered: it
   * gets a new request (`fresh`), and this approval stays as it is.
   */
  async #runApproved(
    approvalId: string,
    call: CommitCall,
    self: string,
  ): Promise<RespondOutcome | 'fresh'> {
    const stored = await this.#stored(approvalId);
    if (stored === undefined) return rejected('APPROVAL_VOID');
    if (stored.scope.agentId !== self) return rejected('APPROVAL_VOID');
    const a = stored.args;
    if (
      stored.tool !== RESPOND_TO_TERMS_TOOL ||
      a.envelopeId !== call.envelopeId ||
      a.decision !== call.decision ||
      a.notarize !== call.notarize
    ) {
      return 'fresh';
    }
    return this.#runScope(approvalId, call, self);
  }

  /** Runs the parts of a stored scope that have not run, each at most once. */
  async #runScope(approvalId: string, call: CommitCall, selfId: string): Promise<RespondOutcome> {
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      const r = await this.#runScopeOnce(approvalId, call, selfId);
      if (r !== 'stale') return r;
    }
    return rejected('TERMS_SUPERSEDED');
  }

  async #runScopeOnce(
    approvalId: string,
    call: CommitCall,
    selfId: string,
  ): Promise<RespondOutcome | 'stale'> {
    const stored = await this.#stored(approvalId);
    if (stored === undefined) return rejected('APPROVAL_VOID');
    const self = await this.#self();
    if (self.agentId !== selfId || stored.scope.agentId !== selfId)
      return rejected('APPROVAL_VOID');
    const { scope } = stored;
    // A firm offer (propose, or a recorded counter) runs only through #runOfferScope.
    if (scope.decision === 'offer' || stored.tool !== RESPOND_TO_TERMS_TOOL) {
      return rejected('APPROVAL_VOID');
    }
    const parts = await this.#ctx.store.transaction((tx) =>
      tx.select('commitment_parts', { approval_id: approvalId }),
    );
    const envelopePart = parts.find((p) => p.part === 'envelope');
    const receiptPart = parts.find((p) => p.part === 'receipt');
    const recordPart = parts.find((p) => p.part === 'record');
    // The Record part (M1-9d-3) that has not run: still unclaimed (no credits then, say). A claimed
    // one has run: a repeat resends its stored item unchanged and is APPROVAL_USED (04 §3.4.2).
    const recordOpen = recordPart?.state === 'unclaimed';
    const receipt = (): ReceiptState | undefined =>
      receiptPart === undefined || receiptPart.state === 'void'
        ? undefined
        : {
            type: scope.decision === 'reject' ? 'REJECTED' : 'ACCEPTED',
            status: receiptPart.state === 'done' ? 'recorded' : 'waiting_for_record',
            until: scope.expiresAt,
          };
    const ok = (envelopeId?: string, proof?: TermsProof): RespondOutcome => {
      const rc = receipt();
      return {
        status: 'ok',
        decision: call.decision,
        thread: scope.thread,
        termsId: scope.termsId,
        version: scope.version,
        termsHash: scope.termsHash,
        ...(envelopeId === undefined ? {} : { envelopeId }),
        ...(rc === undefined ? {} : { receipt: rc }),
        ...(proof === undefined ? {} : { proof }),
      };
    };
    // The state of the original response, for a call that did not claim the part (04 §3.4.2).
    const used = (envelopeId: string | null | undefined): RespondOutcome => {
      const rc = receipt();
      return rejected('APPROVAL_USED', {
        ...(envelopeId === null || envelopeId === undefined ? {} : { envelopeId }),
        ...(rc === undefined ? {} : { receipt: rc }),
      });
    };
    // A Record already claimed (signed, perhaps not on-chain yet): resent unchanged, never signed
    // again, and the approval is used (04 §3.4.2, §5).
    if (recordPart?.state === 'claimed') {
      if (envelopePart?.item_ref != null)
        await this.#deps.recorder?.resendRecord(envelopePart.item_ref);
      return used(envelopePart?.item_ref);
    }
    // Already sent: a repeat call never sends or signs a part twice (04 §3.4.2). A Record part
    // that has not run yet (no credits then, say) still runs, under the checks below.
    if (envelopePart?.state === 'done' && !recordOpen) return used(envelopePart.item_ref);
    // Claimed by an earlier or a concurrent call, its delivery not yet confirmed: only the call
    // whose claim committed reports `ok` (a takeover of that same request is resumed from its
    // stored effects). This call republishes the same signed envelope, never a new one, and reports
    // the approval as used (04 §3.4.2; 07 §2.1).
    if (envelopePart?.state === 'claimed' && envelopePart.item_ref !== null) {
      const id = envelopePart.item_ref;
      await this.#publish(id);
      await this.#markEnvelopeDone(approvalId, id);
      if (!recordOpen) return used(id);
    }
    const policy = await this.#policy();
    const facts: CommitmentFacts = {
      kind: 'terms',
      self: selfId,
      scope,
      terms: stored.terms,
      supersededByOwnNewer: false,
    };
    const authority = await this.#authority(stored, self, policy, facts);
    if (authority === 'pending') {
      // Not decided yet: the same request stands (06 §2.5).
      const card = await this.commitmentCard(approvalId);
      let summary: string;
      try {
        summary = await open(this.#ctx, 'approvals', 'summary', [approvalId], stored.row.summary);
      } catch {
        return rejected('APPROVAL_VOID');
      }
      if (card === undefined) return rejected('APPROVAL_VOID');
      return {
        status: 'pending_approval',
        approvalId,
        actionDigest: computeActionDigest(stored.action),
        summary,
        expiresAt: stored.row.expires_at,
        card,
      };
    }
    if (authority === 'ask_owner') {
      // The policy no longer allows this grant: nothing runs on it (06 §3; 04 §3.4.2).
      await this.#voidParts(approvalId, 'void');
      return rejected('APPROVAL_VOID');
    }
    if (authority !== 'ok') {
      await this.#voidParts(approvalId, 'void');
      return rejected(authority);
    }
    const envelopeUnrun = envelopePart?.state === 'unclaimed';
    const voidRule = await this.#voidRule(stored, selfId, envelopeUnrun);
    if (voidRule !== undefined) {
      await this.#voidParts(approvalId, voidRule.reason);
      return rejected(voidRule.code);
    }
    // The accept already went out under this scope: only its Record part is left (M1-9d-3).
    if (envelopePart !== undefined && envelopePart.state !== 'unclaimed' && recordOpen) {
      const id = envelopePart.item_ref;
      if (envelopePart.state === 'void' || id === null) {
        return rejected(envelopePart.void_reason === 'expired' ? 'TERMS_EXPIRED' : 'APPROVAL_VOID');
      }
      const proof = await this.#recordPart(approvalId, stored, id);
      return proof === 'lost' ? used(id) : ok(id, proof);
    }
    if (envelopePart === undefined) {
      // A receipt-only scope: nothing is sent. The first call with the approval reports the
      // receipt state; a repeat call is APPROVAL_USED with that state (04 §3.4.2; IR-M1-32-1 F06).
      // The first call is recorded by moving the receipt part's updated_at past the row's
      // created_at (parts are created at created_at); any claim or void changes its state instead.
      const createdAt = stored.row.created_at;
      if (receiptPart?.state === 'unclaimed' && receiptPart.updated_at > createdAt) {
        const rc = receipt();
        return rejected('APPROVAL_USED', rc === undefined ? {} : { receipt: rc });
      }
      const first = await this.#ctx.store.transaction(
        (tx) =>
          tx.update(
            'commitment_parts',
            {
              approval_id: approvalId,
              part: 'receipt',
              state: 'unclaimed',
              updated_at: { lte: createdAt },
            },
            { updated_at: Math.max(nowOf(this.#ctx), createdAt + 1) },
          ) === 1,
      );
      if (!first) {
        const rc = receipt();
        return rejected('APPROVAL_USED', rc === undefined ? {} : { receipt: rc });
      }
      return ok();
    }
    if (envelopePart.state === 'void') {
      return rejected(envelopePart.void_reason === 'expired' ? 'TERMS_EXPIRED' : 'APPROVAL_VOID');
    }

    // The envelope part: claim and store the signed `accept` in one transaction, then publish.
    const answers = scope.answers!;
    const contactId = scope.counterparty.agentId;
    const snapshot = await loadTermsSnapshot(this.#ctx, selfId, contactId);
    const offer = snapshot.byEnvelope.get(answers.envelopeId)?.record;
    if (offer === undefined) return rejected('APPROVAL_VOID');
    const now = nowOf(this.#ctx);
    const scopeKey = stored.row.scope_key;
    const sent = await this.#sendEnvelope({
      to: contactId,
      payload: {
        type: 'accept',
        body: { terms: offer.terms, termsHash: offer.termsHash, note: null },
        replyTo: offer.envelopeId,
        files: [],
      },
      thread: offer.thread,
      snapshot,
      run: call.run,
      claimTx: (tx, envelopeId, json) => {
        // Another scope for the same answered envelope already claimed its envelope part (F06).
        if (scopeKey !== null) {
          for (const other of tx.select('approvals', { scope_key: scopeKey })) {
            if (other.approval_id === approvalId) continue;
            const used = tx.count('commitment_parts', {
              approval_id: other.approval_id,
              part: 'envelope',
              state: { in: ['claimed', 'done'] },
            });
            if (used > 0) return false;
          }
        }
        return (
          tx.update(
            'commitment_parts',
            { approval_id: approvalId, part: 'envelope', state: 'unclaimed' },
            {
              state: 'claimed',
              item_ref: envelopeId,
              item_json: json,
              claimed_at: now,
              updated_at: now,
            },
          ) === 1
        );
      },
    });
    if (sent.kind === 'stale') return 'stale';
    if (sent.kind === 'denied') return rejected('POLICY_DENIED');
    // SEC-TERMS-CAPS: nothing claimed; the approval stays runnable once a slot frees.
    if (sent.kind === 'limited') return sent.refusal;
    if (sent.kind !== 'sent') {
      // A concurrent retry claimed it, or another scope already sent the accept: run nothing new.
      // The claim belongs to the other call, which reports `ok`; this one reports the approval as
      // used (04 §3.4.2).
      const now2 = await this.#ctx.store.transaction((tx) =>
        tx.get('commitment_parts', { approval_id: approvalId, part: 'envelope' }),
      );
      if (now2?.state === 'claimed' && now2.item_ref !== null) {
        await this.#publish(now2.item_ref);
        await this.#markEnvelopeDone(approvalId, now2.item_ref);
      }
      return used(now2?.item_ref);
    }
    await this.#markEnvelopeDone(approvalId, sent.envelopeId);
    if (recordPart === undefined) return ok(sent.envelopeId);
    const proof = await this.#recordPart(approvalId, stored, sent.envelopeId);
    return ok(sent.envelopeId, proof === 'lost' ? undefined : proof);
  }

  /** `claimed` → `done` once the stored envelope is `sent` (07 §3.5). */
  async #markEnvelopeDone(approvalId: string, envelopeId: string): Promise<void> {
    const now = nowOf(this.#ctx);
    await this.#ctx.store.transaction((tx) => {
      const env = tx.get('envelopes', { envelope_id: envelopeId });
      if (env?.delivery !== 'sent') return;
      tx.update(
        'commitment_parts',
        { approval_id: approvalId, part: 'envelope', state: 'claimed', item_ref: envelopeId },
        { state: 'done', done_at: now, updated_at: now },
      );
    });
  }

  // --- Records under a commitment (M1-9d-3; 04 §3.4.2; 06 §2.2a) -------------------------------

  /** Whether the contact's OFFER record of this envelope is known (verified, M1-7g). */
  async #offerRecorded(envelopeHash: string, contactId: string): Promise<boolean> {
    const known = await this.#deps.records?.recordOf(envelopeHash);
    return known?.kind === 'OFFER' && known.signer === contactId;
  }

  /**
   * The Record part of a scope, for the envelope its envelope part sent (04 §3.4.2): at most once.
   * The proof service claims the part in the transaction that stores the signed Record and
   * reserves its fee, never above the scope's `maxFeeUsd`. An accept's Record is left out (the part
   * void, nothing charged) when the offer has a record by now. `lost`: a concurrent call claimed it.
   */
  async #recordPart(
    approvalId: string,
    stored: StoredCommitment,
    envelopeId: string,
    guardTx?: (tx: StoreTx, now: number) => boolean,
  ): Promise<TermsProof | 'lost' | undefined> {
    const { scope } = stored;
    const recorder = this.#deps.recorder;
    const voidRecord = async () =>
      this.#ctx.store.transaction((tx) => {
        tx.update(
          'commitment_parts',
          { approval_id: approvalId, part: 'record', state: 'unclaimed' },
          { state: 'void', void_reason: 'void', updated_at: nowOf(this.#ctx) },
        );
      });
    if (
      scope.decision === 'accept' &&
      scope.answers !== null &&
      (await this.#offerRecorded(scope.answers.envelopeHash, scope.counterparty.agentId))
    ) {
      await voidRecord();
      return undefined;
    }
    if (recorder === undefined || scope.maxFeeUsd === null) {
      await voidRecord();
      return undefined;
    }
    const now = nowOf(this.#ctx);
    const result = await recorder.recordCommitment({
      envelopeId,
      approvalId,
      maxFeeUsd: scope.maxFeeUsd,
      ownerApproved: stored.row.source === 'owner',
      claimTx: (tx, recordId, itemJson) =>
        (guardTx === undefined || guardTx(tx, nowOf(this.#ctx))) &&
        tx.update(
          'commitment_parts',
          { approval_id: approvalId, part: 'record', state: 'unclaimed' },
          {
            state: 'claimed',
            item_ref: recordId,
            item_json: itemJson,
            claimed_at: now,
            updated_at: now,
          },
        ) === 1,
    });
    if (result.status === 'rejected' && result.code === 'POLICY_CHANGED') {
      const part = await this.#ctx.store.transaction((tx) =>
        tx.get('commitment_parts', { approval_id: approvalId, part: 'record' }),
      );
      if (part?.state === 'claimed' || part?.state === 'done') return 'lost';
    }
    if (result.status === 'ok') {
      const done = nowOf(this.#ctx);
      await this.#ctx.store.transaction((tx) => {
        tx.update(
          'commitment_parts',
          { approval_id: approvalId, part: 'record', state: 'claimed', item_ref: result.recordId },
          { state: 'done', done_at: done, updated_at: done },
        );
      });
    }
    this.#ctx.log.info('terms record', { status: result.status });
    return result;
  }

  /** The negotiation with `termsId` in a snapshot (one per termsId and pair). */
  #negotiationOf(snapshot: TermsSnapshot, termsId: string): Negotiation | undefined {
    for (const n of snapshot.negotiations.values()) if (n.termsId === termsId) return n;
    return undefined;
  }

  /** The thread a new negotiation with this contact goes in, as for an unrecorded offer. */
  async #threadWith(contactId: string): Promise<string> {
    const existing = await this.#ctx.store.transaction(
      (tx) =>
        tx.select(
          'envelopes',
          { contact_id: contactId, state: 'ok' },
          {
            orderBy: [
              ['created_at', 'desc'],
              ['envelope_id', 'asc'],
            ],
            limit: 1,
          },
        )[0]?.thread_id,
    );
    return existing ?? encodeBase64url(randomBytes(BYTE_LENGTHS.thread));
  }

  /**
   * Whether `revises` (or none, for version 1) still names the slot a firm offer was built for: the
   * caller's own newest unanswered, unlocked offer (as #proposeRun checks), with the same next link.
   */
  #offerSlot(
    snapshot: TermsSnapshot,
    self: string,
    terms: Terms,
    answering?: string,
  ): { readonly replyTo: string | null } | undefined {
    const n = this.#negotiationOf(snapshot, terms.termsId);
    if (answering !== undefined) {
      // A recorded counter (M1-9d-5): the contact's offer it answers is still the newest version
      // and not locked by an accept (as #respondOnce checks an unrecorded counter).
      const theirs = n === undefined ? undefined : newestOffer(n);
      if (
        n === undefined ||
        theirs === undefined ||
        theirs.envelopeId !== answering ||
        theirs.direction !== 'in' ||
        theirs.type !== 'offer' ||
        isLocked(n, theirs.terms.version)
      ) {
        return undefined;
      }
    } else {
      if (terms.version === 1) {
        return n === undefined ? { replyTo: null } : undefined;
      }
      if (n === undefined) return undefined;
      const own = newestOffer(n);
      const answered =
        own !== undefined &&
        n.records.some(
          (r) => r.direction === 'in' && r.type !== 'offer' && r.replyTo === own.envelopeId,
        );
      if (
        own === undefined ||
        own.direction !== 'out' ||
        own.type !== 'offer' ||
        isLocked(n, own.terms.version) ||
        answered
      ) {
        return undefined;
      }
    }
    const link = nextTermsLink(n.state, self);
    if (link.version !== terms.version || link.previousTermsHash !== terms.previousTermsHash) {
      return undefined;
    }
    return { replyTo: link.replyTo };
  }

  /**
   * `agentlink_propose_terms` with `notarize`: a firm offer (04 §3.4.2 scope `offer`). The terms
   * are built from the store now and bound to one scope with the Record's fee; nothing is sent
   * until the owner approves (or a `commitments.accept: allow` grant runs it at once). The call
   * with the `approvalId` and the same arguments runs it from the STORED terms; other arguments get
   * a new request.
   */
  async #proposeFirm(
    input: ProposeTermsInput,
    run: IdempotencyRun | undefined,
  ): Promise<ProposeOutcome> {
    const self = await this.#self();
    if (input.approvalId !== undefined) {
      const stored = await this.#stored(input.approvalId);
      if (stored === undefined || stored.scope.agentId !== self.agentId) {
        return rejected('APPROVAL_VOID');
      }
      const a = stored.args;
      if (
        stored.tool === PROPOSE_TERMS_TOOL &&
        stored.scope.recordWhenAccepted !== true &&
        a.terms !== undefined &&
        a.to === input.to &&
        a.revises === input.revises &&
        canonicalize(a.terms as never) === canonicalize(input.terms as never)
      ) {
        return this.#runOfferScope(input.approvalId, run, self.agentId);
      }
    }
    const to = input.to;
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      await this.#deps.identity.assertCanSend();
      if (to === self.agentId) return rejected('INVALID_ARGUMENT');
      const contact = await this.#activeContact(to);
      const snapshot = await loadTermsSnapshot(this.#ctx, self.agentId, to);
      const now = nowOf(this.#ctx);
      let termsId: string;
      let link: { version: number; previousTermsHash: string | null };
      let thread: string;
      if (input.revises === undefined) {
        termsId = encodeBase64url(randomBytes(BYTE_LENGTHS.termsId));
        link = { version: 1, previousTermsHash: null };
        thread = await this.#threadWith(to);
      } else {
        const entry = snapshot.byEnvelope.get(input.revises);
        const n = entry === undefined ? undefined : snapshot.negotiations.get(entry.key);
        const own = entry?.record;
        if (own === undefined || n === undefined || newestOffer(n)?.envelopeId !== own.envelopeId) {
          return rejected('USE_RESPOND_TO_TERMS');
        }
        termsId = n.termsId;
        link = nextTermsLink(n.state, self.agentId);
        thread = own.thread;
      }
      const built = termsFromInput(input.terms, {
        termsId,
        version: link.version,
        previousTermsHash: link.previousTermsHash,
        self: self.agentId,
        counterparty: to,
        now,
      });
      if (!built.success) return rejected('INVALID_ARGUMENT');
      const terms = built.data;
      // D-160: a statement with `notarize` (and no deferred Record) is refused.
      if (isStatementTerms(terms, self.agentId)) return rejected('INVALID_ARGUMENT');
      // The same slot rules as an unrecorded revision (USE_RESPOND_TO_TERMS otherwise).
      if (this.#offerSlot(snapshot, self.agentId, terms) === undefined) {
        return input.revises === undefined
          ? rejected('TERMS_SUPERSEDED')
          : rejected('USE_RESPOND_TO_TERMS');
      }
      const r = await this.#firmRequest({
        tool: PROPOSE_TERMS_TOOL,
        args: {
          to,
          terms: input.terms,
          ...(input.revises === undefined ? {} : { revises: input.revises }),
          notarize: true,
        },
        selfId: self.agentId,
        contact,
        thread,
        terms,
        snapshot,
        now,
        run,
      });
      if (r !== 'retry') return r;
    }
    return rejected('TERMS_SUPERSEDED');
  }

  /**
   * `agentlink_respond_to_terms` `counter` with `notarize` (M1-9d-5; 06 §2.2a): a firm offer as
   * through propose, answering the contact's newest offer (path (a) only). The terms are built
   * from the store now and bound to one scope `offer` (04 §3.4.2) with the Record's fee; nothing
   * is sent until the owner approves (or a `commitments.accept: allow` grant runs it at once). The
   * call with the `approvalId` and the same arguments runs it from the STORED terms; other
   * arguments get a new request.
   */
  async #counterFirm(
    input: RespondToTermsInput,
    run: IdempotencyRun | undefined,
  ): Promise<RespondOutcome> {
    const self = await this.#self();
    if (input.approvalId !== undefined) {
      const stored = await this.#stored(input.approvalId);
      if (stored === undefined || stored.scope.agentId !== self.agentId) {
        return rejected('APPROVAL_VOID');
      }
      const a = stored.args;
      if (
        stored.tool === RESPOND_TO_TERMS_TOOL &&
        a.decision === 'counter' &&
        a.notarize === true &&
        a.envelopeId === input.envelopeId &&
        canonicalize(a.terms as never) === canonicalize(input.terms as never)
      ) {
        return counterOutcome(await this.#runOfferScope(input.approvalId, run, self.agentId));
      }
    }
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      await this.#deps.identity.assertCanSend();
      const row = await this.#ctx.store.transaction((tx) =>
        tx.get('envelopes', { envelope_id: input.envelopeId }),
      );
      if (
        row === undefined ||
        row.direction !== 'in' ||
        row.state !== 'ok' ||
        row.contact_id === null
      ) {
        return rejected('INVALID_ARGUMENT');
      }
      const contactId = row.contact_id;
      const contact = await this.#activeContact(contactId);
      const snapshot = await loadTermsSnapshot(this.#ctx, self.agentId, contactId);
      const entry = snapshot.byEnvelope.get(input.envelopeId);
      if (entry === undefined) return rejected('INVALID_ARGUMENT');
      const rec = entry.record;
      if (!rec.terms.parties.includes(self.agentId)) return rejected('NOT_A_PARTY');
      // Path (a) only: their offer. A counter on their accept (path (b)) is not allowed.
      if (rec.type !== 'offer' || rec.direction !== 'in') return rejected('INVALID_ARGUMENT');
      const n = snapshot.negotiations.get(entry.key);
      if (
        n === undefined ||
        newestOffer(n)?.envelopeId !== rec.envelopeId ||
        isLocked(n, rec.terms.version)
      ) {
        return rejected('TERMS_SUPERSEDED');
      }
      const now = nowOf(this.#ctx);
      const link = nextTermsLink(n.state, self.agentId);
      const built = termsFromInput(input.terms, {
        termsId: rec.terms.termsId,
        version: link.version,
        previousTermsHash: link.previousTermsHash,
        self: self.agentId,
        counterparty: contactId,
        now,
      });
      if (!built.success) return rejected('INVALID_ARGUMENT');
      const terms = built.data;
      // D-160: a statement-shaped counter is refused (a statement is only ever an ask).
      if (isStatementTerms(terms, self.agentId)) return rejected('INVALID_ARGUMENT');
      if (this.#offerSlot(snapshot, self.agentId, terms, rec.envelopeId) === undefined) {
        return rejected('TERMS_SUPERSEDED');
      }
      const r = await this.#firmRequest({
        tool: RESPOND_TO_TERMS_TOOL,
        args: {
          envelopeId: input.envelopeId,
          decision: 'counter',
          terms: input.terms,
          notarize: true,
        },
        selfId: self.agentId,
        contact,
        thread: rec.thread,
        terms,
        snapshot,
        now,
        run,
      });
      if (r !== 'retry') return counterOutcome(r);
    }
    return rejected('TERMS_SUPERSEDED');
  }

  /**
   * One firm offer's single request (04 §3.4.2 scope `offer`), for propose and for a recorded
   * counter: the fee first (no credits: nothing sent, the owner not asked; D-111), the scope from
   * stored data, the commitment rule, then one pending request with the card, or a policy grant
   * run at once. `retry` when that grant run found the slot taken meanwhile.
   */
  async #firmRequest(p: {
    readonly tool: typeof PROPOSE_TERMS_TOOL | typeof RESPOND_TO_TERMS_TOOL;
    readonly args: Record<string, unknown>;
    readonly selfId: string;
    readonly contact: ContactView;
    readonly thread: string;
    readonly terms: Terms;
    readonly snapshot: TermsSnapshot;
    readonly now: number;
    readonly run: IdempotencyRun | undefined;
    /** D-160: a statement ask, whose Record is deferred until the contact's accept. */
    readonly deferred?: boolean;
    /** D-160 ASK_LIMIT: checked in the transaction that writes the owner request. */
    readonly admitTx?: (tx: StoreTx) => boolean;
    /** Wave B audit F1: who prepared the ask, in the transaction that writes the request. */
    readonly insertedTx?: (tx: StoreTx, approvalId: string) => void;
  }): Promise<ProposeOutcome | 'retry'> {
    const deferred = p.deferred === true;
    const { contact, terms, run } = p;
    const to = contact.id;
    const quote = await this.#deps.recorder!.quoteCommitment({ counterparty: to });
    if (quote.status !== 'ok') return quoteRefusal(quote);
    const termsHash = termsHashOf(terms);
    const scope = commitmentScopeSchema.safeParse({
      v: 1,
      kind: 'agentlink/commitment',
      agentId: p.selfId,
      decision: 'offer',
      counterparty: { agentId: contact.id, ownerKey: contact.card.ownerNostr.slice(2) },
      thread: p.thread,
      termsId: terms.termsId,
      version: terms.version,
      termsHash,
      answers: null,
      notarize: true,
      ...(deferred ? { recordWhenAccepted: true } : {}),
      maxFeeUsd: quote.fee.usd,
      createdAt: p.now,
      // D-160: the deferred Record may run up to the record window past the offer's validity.
      expiresAt:
        Math.min(terms.validUntil, p.now + COMMITMENT_SCOPE_SECONDS) +
        (deferred ? RECORD_WINDOW_SECONDS : 0),
    });
    if (!scope.success) return rejected('TERMS_EXPIRED');
    const facts: CommitmentFacts = {
      kind: 'terms',
      self: p.selfId,
      scope: scope.data,
      terms,
      supersededByOwnNewer: false,
    };
    // SEC-RESTORE-GUARD: in the 24 h after a restore the rules alone never commit; the owner does.
    // D-160 (7): no rule approves a statement ask.
    const evaluation = statementEvaluation(
      guardCommitment(
        evaluateCommitment(await this.#policy(), facts),
        await restoreWindowNow(this.#ctx),
      ),
      deferred,
    );
    if (evaluation.decision === 'void') return rejected('APPROVAL_VOID');
    if (evaluation.decision === 'deny') return rejected('POLICY_DENIED');
    const commitmentAsked = evaluation.decision === 'approval';
    const action = {
      tool: p.tool,
      args: p.args,
      context: {
        triggers: triggersOf(commitmentAsked, quote.triggers),
        scope: scope.data,
        terms,
        fee: quote.fee,
      },
    };
    // One live scope per firm offer: this agent, the negotiation key and the version (04 §3.4.2).
    const scopeKey = `offer:${to}:${terms.termsId}:${String(terms.version)}`;
    const parts = partRows(['offer_envelope', 'offer_record']);
    const who = renderContactName(contact.display);
    const summary = deferred
      ? `Ask ${who} to confirm (version ${String(terms.version)}); proof is added only after they confirm`
      : `Send version ${String(terms.version)} of your terms to ${who} as a firm offer with proof`;
    if (commitmentAsked || quote.triggers.length > 0) {
      const pending = await this.#deps.approvals.request(
        {
          action,
          summary,
          commitment: { scopeKey, parts },
          ...(p.admitTx === undefined ? {} : { admitTx: p.admitTx }),
          ...(p.insertedTx === undefined ? {} : { insertedTx: p.insertedTx }),
        },
        run === undefined ? {} : { run },
      );
      const card = this.#offerCard(
        contact,
        scope.data,
        terms,
        p.snapshot,
        commitmentAsked ? evaluation.autoAccept : null,
        quote.fee,
      );
      return { ...pending, card };
    }
    if (evaluation.decision !== 'allow') return rejected('APPROVAL_VOID');
    const approvalId = await this.#insertGrant(
      action,
      scope.data,
      scopeKey,
      parts,
      evaluation.grant.policyHash,
      summary,
      run,
    );
    const r = await this.#runOfferScope(approvalId, run, p.selfId);
    if (r.status !== 'rejected' || r.code !== 'TERMS_SUPERSEDED') return r;
    return 'retry';
  }

  /**
   * A takeover of a firm-offer call with stored effects (07 §3.3 "Resume"): through its scope,
   * whose parts run at most once; never a second offer.
   */
  async #resumeFirm(
    callApprovalId: string | undefined,
    run: IdempotencyRun,
  ): Promise<ProposeOutcome> {
    const self = (await this.#self()).agentId;
    const approvalId =
      [...run.effects].reverse().find((e) => APPROVAL_EFFECT.test(e) && !isEnvelopeId(e)) ??
      callApprovalId;
    if (approvalId === undefined) return this.#resumeOffer(run);
    const r = await this.#runOfferScope(approvalId, run, self);
    if (r.status === 'rejected' && r.code === 'APPROVAL_USED' && r.envelopeId !== undefined) {
      return this.#resumeOffer(run).catch(() => r);
    }
    return r;
  }

  /** Runs the parts of a stored firm offer that have not run, each at most once. */
  async #runOfferScope(
    approvalId: string,
    run: IdempotencyRun | undefined,
    selfId: string,
  ): Promise<ProposeOutcome> {
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      const r = await this.#runOfferScopeOnce(approvalId, run, selfId);
      if (r !== 'stale') return r;
    }
    return rejected('TERMS_SUPERSEDED');
  }

  async #runOfferScopeOnce(
    approvalId: string,
    run: IdempotencyRun | undefined,
    selfId: string,
  ): Promise<ProposeOutcome | 'stale'> {
    const stored = await this.#stored(approvalId);
    if (stored === undefined) return rejected('APPROVAL_VOID');
    // A firm offer is propose with `notarize`, or a `counter` with `notarize` (M1-9d-5), whose
    // owner-signed args name the contact's offer it answers.
    let answering: string | undefined;
    if (stored.tool === RESPOND_TO_TERMS_TOOL) {
      if (
        stored.args.decision !== 'counter' ||
        stored.args.notarize !== true ||
        typeof stored.args.envelopeId !== 'string'
      ) {
        return rejected('APPROVAL_VOID');
      }
      answering = stored.args.envelopeId;
    } else if (stored.tool !== PROPOSE_TERMS_TOOL) {
      return rejected('APPROVAL_VOID');
    }
    const self = await this.#self();
    const { scope, terms } = stored;
    if (self.agentId !== selfId || scope.agentId !== selfId || scope.decision !== 'offer') {
      return rejected('APPROVAL_VOID');
    }
    const parts = await this.#ctx.store.transaction((tx) =>
      tx.select('commitment_parts', { approval_id: approvalId }),
    );
    const envelopePart = parts.find((p) => p.part === 'envelope');
    const recordPart = parts.find((p) => p.part === 'record');
    if (envelopePart === undefined || recordPart === undefined) return rejected('APPROVAL_VOID');
    // Only an unclaimed Record part still runs; a claimed one has run (04 §3.4.2).
    const recordOpen = recordPart.state === 'unclaimed';
    const sent = (envelopeId: string, proof?: TermsProof): TermsSent => ({
      status: 'ok',
      envelopeId,
      thread: scope.thread,
      termsId: scope.termsId,
      version: scope.version,
      termsHash: scope.termsHash,
      validUntil: terms.validUntil,
      ...(proof === undefined ? {} : { proof }),
    });
    const used = (envelopeId: string | null | undefined): TermsRejected =>
      rejected(
        'APPROVAL_USED',
        envelopeId === null || envelopeId === undefined ? {} : { envelopeId },
      );
    // A Record already claimed: resent unchanged, never signed again; the approval is used.
    if (recordPart.state === 'claimed') {
      if (envelopePart.item_ref !== null) {
        await this.#deps.recorder?.resendRecord(envelopePart.item_ref);
      }
      return used(envelopePart.item_ref);
    }
    // D-160: a statement ask whose offer went out: its Record runs only after the contact's
    // accept (recordConfirmedAsks), never from this call.
    if (scope.recordWhenAccepted === true && envelopePart.state !== 'unclaimed') {
      if (envelopePart.state === 'claimed' && envelopePart.item_ref !== null) {
        await this.#publish(envelopePart.item_ref);
        await this.#markEnvelopeDone(approvalId, envelopePart.item_ref);
      }
      return used(envelopePart.item_ref);
    }
    // Already sent and recorded (or the Record is void): never a part twice (04 §3.4.2).
    if (envelopePart.state === 'done' && !recordOpen) return used(envelopePart.item_ref);
    if (envelopePart.state === 'claimed' && envelopePart.item_ref !== null) {
      await this.#publish(envelopePart.item_ref);
      await this.#markEnvelopeDone(approvalId, envelopePart.item_ref);
      if (!recordOpen) return used(envelopePart.item_ref);
    }
    const facts: CommitmentFacts = {
      kind: 'terms',
      self: selfId,
      scope,
      terms,
      supersededByOwnNewer: false,
    };
    const authority = await this.#authority(stored, self, await this.#policy(), facts);
    if (authority === 'pending') {
      const card = await this.commitmentCard(approvalId);
      let summary: string;
      try {
        summary = await open(this.#ctx, 'approvals', 'summary', [approvalId], stored.row.summary);
      } catch {
        return rejected('APPROVAL_VOID');
      }
      if (card === undefined) return rejected('APPROVAL_VOID');
      return {
        status: 'pending_approval',
        approvalId,
        actionDigest: computeActionDigest(stored.action),
        summary,
        expiresAt: stored.row.expires_at,
        card,
      };
    }
    if (authority !== 'ok') {
      await this.#voidParts(approvalId, 'void');
      return rejected(authority === 'ask_owner' ? 'APPROVAL_VOID' : authority);
    }
    const envelopeUnrun = envelopePart.state === 'unclaimed';
    const voidRule = await this.#offerVoidRule(stored, selfId);
    if (voidRule !== undefined) {
      await this.#voidParts(approvalId, voidRule.reason);
      return rejected(voidRule.code);
    }
    if (envelopePart.state === 'void') {
      return rejected(envelopePart.void_reason === 'expired' ? 'TERMS_EXPIRED' : 'APPROVAL_VOID');
    }
    // The offer never goes out after its own validity (a deferred scope lasts longer).
    if (envelopeUnrun && nowOf(this.#ctx) > terms.validUntil) {
      await this.#voidParts(approvalId, 'expired');
      return rejected('TERMS_EXPIRED');
    }
    let envelopeId: string;
    if (envelopeUnrun) {
      const snapshot = await loadTermsSnapshot(this.#ctx, selfId, scope.counterparty.agentId);
      const lower = this.#ownLower(snapshot, terms);
      // Void rule 1 (04 §3.4.2): before the offer is sent, its slot must still be the same.
      const slot = this.#offerSlot(snapshot, selfId, terms, answering);
      if (slot === undefined) {
        await this.#voidParts(approvalId, 'superseded');
        return rejected('TERMS_SUPERSEDED');
      }
      const now = nowOf(this.#ctx);
      const scopeKey = stored.row.scope_key;
      const out = await this.#sendEnvelope({
        to: scope.counterparty.agentId,
        payload: {
          type: 'offer',
          body: { terms, termsHash: scope.termsHash, note: null },
          replyTo: slot.replyTo,
          files: [],
        },
        thread: scope.thread,
        snapshot,
        run,
        claimTx: (tx, id, json) => {
          if (scopeKey !== null) {
            for (const other of tx.select('approvals', { scope_key: scopeKey })) {
              if (other.approval_id === approvalId) continue;
              const taken = tx.count('commitment_parts', {
                approval_id: other.approval_id,
                part: 'envelope',
                state: { in: ['claimed', 'done'] },
              });
              if (taken > 0) return false;
            }
          }
          return (
            tx.update(
              'commitment_parts',
              { approval_id: approvalId, part: 'envelope', state: 'unclaimed' },
              { state: 'claimed', item_ref: id, item_json: json, claimed_at: now, updated_at: now },
            ) === 1
          );
        },
        // D-160 rule 8: a newer version voids our earlier asks' deferred Record (unless locked).
        ...(lower.length === 0
          ? {}
          : { effectTx: (tx, t) => void voidDeferredRecordsTx(tx, lower, 'superseded', t) }),
      });
      if (out.kind === 'stale') return 'stale';
      if (out.kind === 'denied') return rejected('POLICY_DENIED');
      // SEC-TERMS-CAPS: nothing claimed; the approval stays runnable once a slot frees.
      if (out.kind === 'limited') return out.refusal;
      if (out.kind !== 'sent') {
        const now2 = await this.#ctx.store.transaction((tx) =>
          tx.get('commitment_parts', { approval_id: approvalId, part: 'envelope' }),
        );
        if (now2?.state === 'claimed' && now2.item_ref !== null) {
          await this.#publish(now2.item_ref);
          await this.#markEnvelopeDone(approvalId, now2.item_ref);
        }
        return used(now2?.item_ref);
      }
      await this.#markEnvelopeDone(approvalId, out.envelopeId);
      envelopeId = out.envelopeId;
      if (scope.recordWhenAccepted === true) {
        return { ...sent(envelopeId), recordWhenAccepted: true };
      }
    } else {
      if (envelopePart.item_ref === null) return rejected('APPROVAL_VOID');
      envelopeId = envelopePart.item_ref;
    }
    const proof = await this.#recordPart(approvalId, stored, envelopeId);
    if (proof === 'lost') return used(envelopeId);
    return sent(envelopeId, proof);
  }

  /**
   * Void rules 2, 3 and 5 for a firm offer (04 §3.4.2; rule 1 is the slot check before sending):
   * the scope's expiry, the contact (status, owner key, card) and the stored terms binding.
   */
  async #offerVoidRule(
    stored: StoredCommitment,
    self: string,
  ): Promise<{ code: TermsCode; reason: 'expired' | 'void' } | undefined> {
    const { scope } = stored;
    if (nowOf(this.#ctx) > scope.expiresAt) return { code: 'TERMS_EXPIRED', reason: 'expired' };
    const voided = { code: 'APPROVAL_VOID' as const, reason: 'void' as const };
    let contact: ContactView;
    try {
      contact = await this.#deps.contacts.get(scope.counterparty.agentId);
    } catch {
      return voided;
    }
    if (
      contact.status !== 'active' ||
      contact.pairing !== 'complete' ||
      contact.card.ownerNostr.slice(2) !== scope.counterparty.ownerKey ||
      contact.card.issuedAt > scope.createdAt
    ) {
      return voided;
    }
    if (
      !checkCommitmentBinding(self, scope, stored.terms).ok ||
      termsHashOf(stored.terms) !== scope.termsHash
    ) {
      return voided;
    }
    return undefined;
  }

  /** The card of a firm offer (11 §6.10): our own terms, the changes from our previous version. */
  #offerCard(
    contact: ContactView,
    scope: CommitmentScope,
    terms: Terms,
    snapshot: TermsSnapshot,
    autoAccept: AutoAcceptMiss | null,
    fee: ApprovalFee | null,
  ): CommitmentCard {
    const n = this.#negotiationOf(snapshot, terms.termsId);
    const open = (r: TermsRecord) => (offerState(n, r.envelopeId) === 'open' ? 0 : 1);
    const previous = (n?.records ?? [])
      .filter((r) => r.type === 'offer' && r.terms.version < terms.version)
      .sort((a, b) => b.terms.version - a.terms.version || open(a) - open(b))[0];
    return {
      decision: 'offer',
      counterparty: {
        agentId: contact.id,
        display: contact.display,
        shown: renderContactName(contact.display),
      },
      version: terms.version,
      terms,
      changes: previous === undefined ? null : termsChanges(previous.terms, terms),
      parts: commitmentParts({ decision: 'offer', notarize: true }),
      autoAccept,
      lateAccept: null,
      validUntil: terms.validUntil,
      expiresAt: scope.expiresAt,
      fee,
      fingerprint: scope.termsHash,
    };
  }

  // --- Ask to confirm (D-160; 04 §3.4 "Statement asks", "Withdraw"; 04 §3.4.2) ---------------------

  /**
   * This agent's own offers in the negotiation of `terms` below its version, each with its lock (a
   * valid accept of it stored): what a newer version voids under rule 8.
   *
   * IR 0.5.21 L1 (D-160 (3)): computed on the snapshot, and still exact in the storing transaction:
   * #sendEnvelope stores only while `snapshotCurrentTx` holds there (the contact's stored terms rows,
   * inbound accepts included, are exactly the snapshot's), else `stale` and the caller reads again.
   * An accept stored in the gap therefore always locks its Record (terms-statement.test.ts "the lock
   * is decided in the storing transaction").
   */
  #ownLower(
    snapshot: TermsSnapshot,
    terms: Terms,
  ): { readonly envelopeId: string; readonly locked: boolean }[] {
    const n = this.#negotiationOf(snapshot, terms.termsId);
    return (n?.records ?? [])
      .filter((r) => r.type === 'offer' && r.direction === 'out' && r.terms.version < terms.version)
      .map((r) => ({ envelopeId: r.envelopeId, locked: acceptStored(n, r) }));
  }

  /**
   * `agentlink_propose_terms` with `statement` and `recordWhenAccepted` (06 §2.2a): a firm offer
   * whose Record is deferred (04 §3.4.2). The statement maps exactly to the statement shape and is
   * never truncated; `validUntil` at most 7 days ahead; at most 3 asks per contact and 10 in all wait
   * for the owner (ASK_LIMIT, nothing stored). No rule approves it: always one owner request.
   */
  async #proposeAsk(
    input: ProposeTermsInput,
    run: IdempotencyRun | undefined,
    by: 'owner' | 'ai',
    preparedBy: 'owner' | 'ai' = by,
  ): Promise<ProposeOutcome> {
    const self = await this.#self();
    if (input.approvalId !== undefined) {
      const stored = await this.#stored(input.approvalId);
      if (stored === undefined || stored.scope.agentId !== self.agentId) {
        return rejected('APPROVAL_VOID');
      }
      const a = stored.args as Record<string, unknown>;
      if (
        stored.tool === PROPOSE_TERMS_TOOL &&
        stored.scope.recordWhenAccepted === true &&
        a.to === input.to &&
        a.statement === input.statement &&
        a.validUntil === input.validUntil &&
        a.revises === input.revises
      ) {
        const r = await this.#runOfferScope(input.approvalId, run, self.agentId);
        // D-160 (AGREE-E2E f): the owner's app sends an approved ask itself (/api/ui/terms/send).
        // The same request again, by its approval ID, reports that one ask; nothing is sent twice.
        if (r.status === 'rejected' && r.code === 'APPROVAL_USED' && r.envelopeId !== undefined) {
          const state = await this.askState(r.envelopeId);
          return {
            status: 'ok',
            envelopeId: r.envelopeId,
            thread: stored.scope.thread,
            termsId: stored.scope.termsId,
            version: stored.scope.version,
            termsHash: stored.scope.termsHash,
            validUntil: stored.terms.validUntil,
            recordWhenAccepted: true,
            ...(state === undefined ? {} : { askState: state.state }),
          };
        }
        return r;
      }
    }
    const to = input.to;
    const statement = input.statement as string;
    for (let attempt = 0; attempt < CHAIN_ATTEMPTS; attempt += 1) {
      await this.#deps.identity.assertCanSend();
      if (to === self.agentId) return rejected('INVALID_ARGUMENT');
      const contact = await this.#activeContact(to);
      // The caps first: nothing is stored over them (04 §3.4 "Caps"). The owner's own ask makes
      // room instead, in the transaction that writes it (Wave B audit F1).
      const waiting = await this.#ctx.store.transaction((tx) => pendingAsksTx(tx, to));
      if (by === 'ai' && waiting.contact >= ASK_LIMIT_PER_CONTACT) {
        return rejected('ASK_LIMIT', { waiting: waiting.contact });
      }
      if (by === 'ai' && waiting.total >= ASK_LIMIT_TOTAL) {
        return rejected('ASK_LIMIT', { waiting: waiting.total });
      }
      const snapshot = await loadTermsSnapshot(this.#ctx, self.agentId, to);
      const now = nowOf(this.#ctx);
      let termsId: string;
      let link: { version: number; previousTermsHash: string | null };
      let thread: string;
      if (input.revises === undefined) {
        termsId = encodeBase64url(randomBytes(BYTE_LENGTHS.termsId));
        link = { version: 1, previousTermsHash: null };
        thread = await this.#threadWith(to);
      } else {
        const entry = snapshot.byEnvelope.get(input.revises);
        const n = entry === undefined ? undefined : snapshot.negotiations.get(entry.key);
        const own = entry?.record;
        if (own === undefined || n === undefined || newestOffer(n)?.envelopeId !== own.envelopeId) {
          return rejected('USE_RESPOND_TO_TERMS');
        }
        termsId = n.termsId;
        link = nextTermsLink(n.state, self.agentId);
        thread = own.thread;
      }
      const built = termsFromInput(statementTermsInput(statement, input.validUntil), {
        termsId,
        version: link.version,
        previousTermsHash: link.previousTermsHash,
        self: self.agentId,
        counterparty: to,
        now,
      });
      if (!built.success) return rejected('INVALID_ARGUMENT');
      const terms = built.data;
      if (!isStatementTerms(terms, self.agentId)) return rejected('INVALID_ARGUMENT');
      // No confirm can arrive after the asker's approval expired (04 §3.4.2 `offer` row).
      if (terms.validUntil - now > STATEMENT_MAX_VALIDITY) return rejected('INVALID_ARGUMENT');
      if (this.#offerSlot(snapshot, self.agentId, terms) === undefined) {
        return input.revises === undefined
          ? rejected('TERMS_SUPERSEDED')
          : rejected('USE_RESPOND_TO_TERMS');
      }
      // The caps again in the transaction that writes the request (Fable audit F3): parallel
      // calls cannot all pass the check above together.
      const admitTx = (tx: StoreTx): boolean => {
        if (by === 'owner') return admitOwnerAskTx(tx, to, now);
        const w = pendingAsksTx(tx, to);
        return w.contact < ASK_LIMIT_PER_CONTACT && w.total < ASK_LIMIT_TOTAL;
      };
      // Who prepared it (07 §3.5 `ask_requests`): a row only for the owner's; none is the AI's.
      const insertedTx =
        by === 'owner'
          ? (tx: StoreTx, approvalId: string): void => {
              tx.insert('ask_requests', {
                approval_id: approvalId,
                contact_id: to,
                prepared_by: preparedBy,
                dismissed: 'no',
                at: now,
              });
            }
          : undefined;
      let r: ProposeOutcome | 'retry';
      try {
        r = await this.#firmRequest({
          tool: PROPOSE_TERMS_TOOL,
          args: {
            to,
            statement,
            ...(input.validUntil === undefined ? {} : { validUntil: input.validUntil }),
            ...(input.revises === undefined ? {} : { revises: input.revises }),
            recordWhenAccepted: true,
          },
          selfId: self.agentId,
          contact,
          thread,
          terms,
          snapshot,
          now,
          run,
          deferred: true,
          admitTx,
          ...(insertedTx === undefined ? {} : { insertedTx }),
        });
      } catch (e) {
        if (!(e instanceof ApprovalNotAdmitted)) throw e;
        const w = await this.#ctx.store.transaction((tx) => pendingAsksTx(tx, to));
        return rejected('ASK_LIMIT', {
          waiting: w.contact >= ASK_LIMIT_PER_CONTACT ? w.contact : w.total,
        });
      }
      if (r !== 'retry') return r;
    }
    return rejected('TERMS_SUPERSEDED');
  }

  /**
   * Withdraw (06 §2.2a path (c); 04 §3.4 "Withdraw"): a `reject` of this agent's own newest
   * unrecorded offer that has no answer yet, carrying its stored terms. Free, no approval (it only
   * takes authority away; Owner decision, 2026-12-03). A firm offer recorded when sent, or a
   * statement ask whose Record was claimed, cannot be withdrawn (INVALID_ARGUMENT). Storing it voids
   * every unclaimed part of this agent's scopes on that version (rule 7) in the same transaction; an
   * answer stored first wins (the chain changed: TERMS_SUPERSEDED).
   */
  async #withdraw(
    envelopeId: string,
    contactId: string,
    note: string | null,
    self: string,
    run: IdempotencyRun | undefined,
    by: 'owner' | 'ai' = 'ai',
  ): Promise<RespondOutcome | 'stale'> {
    await this.#activeContact(contactId);
    const snapshot = await loadTermsSnapshot(this.#ctx, self, contactId);
    const entry = snapshot.byEnvelope.get(envelopeId);
    if (entry === undefined) return rejected('INVALID_ARGUMENT');
    const own = entry.record;
    const n = snapshot.negotiations.get(entry.key);
    if (own.type !== 'offer' || own.direction !== 'out') return rejected('INVALID_ARGUMENT');
    if (withdrawOf(n, own) !== undefined) return rejected('INVALID_ARGUMENT');
    // Recorded, or a firm offer recorded when sent: never withdrawn.
    const scopes = await this.#ctx.store.transaction((tx) =>
      tx.select('commitment_parts', { part: 'envelope', item_ref: envelopeId }).map((p) => ({
        approval: tx.get('approvals', { approval_id: p.approval_id }),
        record: tx.get('commitment_parts', { approval_id: p.approval_id, part: 'record' }),
      })),
    );
    for (const { approval, record } of scopes) {
      let deferred: boolean;
      try {
        deferred =
          (parseJson(approval?.scope_json ?? 'null') as { recordWhenAccepted?: unknown } | null)
            ?.recordWhenAccepted === true;
      } catch {
        deferred = false;
      }
      if (!deferred) return rejected('INVALID_ARGUMENT');
      if (record?.state === 'claimed' || record?.state === 'done') {
        return rejected('INVALID_ARGUMENT');
      }
    }
    const known = await this.#deps.records?.recordOf(own.envelopeHash);
    if (known !== undefined && known.signer === self) return rejected('INVALID_ARGUMENT');
    // Only the newest offer, with no answer from the contact yet.
    const answered = (n?.records ?? []).some(
      (r) => r.direction === 'in' && r.type !== 'offer' && r.replyTo === own.envelopeId,
    );
    if (newestOffer(n)?.envelopeId !== own.envelopeId || answered) {
      return rejected('TERMS_SUPERSEDED');
    }
    if (nowOf(this.#ctx) > own.terms.validUntil) return rejected('TERMS_EXPIRED');
    const sent = await this.#sendEnvelope({
      to: contactId,
      payload: {
        type: 'reject',
        body: { terms: own.terms, termsHash: own.termsHash, note },
        replyTo: own.envelopeId,
        files: [],
      },
      thread: own.thread,
      snapshot,
      run,
      // In the storing transaction: the deferred Record is still unclaimed, then rule 7. `locked:
      // false` is exact there: #sendEnvelope checked `snapshotCurrentTx` first, so no accept was
      // stored since "answered" was read above (IR 0.5.21 L1; an accept in the gap gives `stale`).
      claimTx: (tx) => {
        for (const p of tx.select('commitment_parts', { part: 'envelope', item_ref: envelopeId })) {
          const record = tx.get('commitment_parts', { approval_id: p.approval_id, part: 'record' });
          if (record?.state === 'claimed' || record?.state === 'done') return false;
        }
        return true;
      },
      effectTx: (tx, now) => {
        voidDeferredRecordsTx(
          tx,
          [{ envelopeId: own.envelopeId, locked: false }],
          'void',
          now,
          true,
        );
        // AGREE-NODE (07 §3.5 `ask_withdrawals`): who withdrew it, for Activity. No text (I-5).
        if (tx.get('ask_withdrawals', { envelope_id: own.envelopeId }) === undefined) {
          tx.insert('ask_withdrawals', {
            envelope_id: own.envelopeId,
            contact_id: contactId,
            by,
            at: now,
          });
        }
      },
    });
    if (sent.kind === 'stale') return 'stale';
    if (sent.kind === 'limited') return sent.refusal;
    if (sent.kind === 'lost') return rejected('INVALID_ARGUMENT');
    if (sent.kind !== 'sent') return rejected('POLICY_DENIED');
    this.#ctx.log.info('terms offer withdrawn', { envelopes: 1 });
    return {
      status: 'ok',
      decision: 'reject',
      thread: sent.thread,
      termsId: own.terms.termsId,
      version: own.terms.version,
      termsHash: own.termsHash,
      envelopeId: sent.envelopeId,
      withdrawn: true,
    };
  }

  /** Whether a scope of this agent on its own offer has a deferred Record part that is not void. */
  async #deferredRecordLive(offerEnvelopeId: string): Promise<boolean> {
    return this.#ctx.store.transaction((tx) =>
      tx.select('commitment_parts', { part: 'envelope', item_ref: offerEnvelopeId }).some((p) => {
        const approval = tx.get('approvals', { approval_id: p.approval_id });
        let deferred: boolean;
        try {
          deferred =
            (parseJson(approval?.scope_json ?? 'null') as { recordWhenAccepted?: unknown } | null)
              ?.recordWhenAccepted === true;
        } catch {
          deferred = false;
        }
        if (!deferred) return false;
        const record = tx.get('commitment_parts', { approval_id: p.approval_id, part: 'record' });
        return record !== undefined && record.state !== 'void';
      }),
    );
  }

  /**
   * Runs the deferred Record of every statement ask whose contact's valid `accept` of exactly that
   * version is stored (04 §3.4.2 `offer` row with `recordWhenAccepted`): before the scope's
   * `expiresAt` and within the record window (the accept's signed `createdAt` + 48 h), after the
   * owner's approval is re-verified (never a policy grant) and the spending checks of this moment
   * pass. Over a ceiling or above `maxFeeUsd` the part is void and nothing is charged; the owner is
   * not asked again. With too few credits it waits, within the record window. The claim is a
   * compare-and-set on `unclaimed` in the transaction that stores the signed Record, and it re-checks
   * the windows there, so a withdraw, decline or newer version stored first wins. Returns the Records
   * signed. Never throws for one ask; nothing about the statement is logged.
   */
  async recordConfirmedAsks(): Promise<number> {
    const recorder = this.#deps.recorder;
    if (recorder === undefined) return 0;
    // Wave B audit F6: marks of asks that can no longer record (expired or void meanwhile) go.
    await this.#ctx.store.transaction((tx) => pruneCreditWaitsTx(tx));
    let self: { readonly agentId: string; readonly ownerNostr: string };
    try {
      self = await this.#self();
    } catch {
      return 0;
    }
    const rows = await this.#ctx.store.transaction((tx) =>
      tx
        .select('approvals', { status: 'approved' })
        .filter((r) => r.scope_json !== null && r.scope_json.includes('"recordWhenAccepted":true'))
        .filter(
          (r) =>
            tx.count('commitment_parts', {
              approval_id: r.approval_id,
              part: 'record',
              state: 'unclaimed',
            }) === 1,
        )
        .map((r) => r.approval_id),
    );
    let signed = 0;
    for (const approvalId of rows) {
      try {
        signed += await this.#recordConfirmedAsk(approvalId, self);
      } catch {
        this.#ctx.log.warn('deferred terms record failed', { records: 1 });
      }
    }
    return signed;
  }

  /**
   * One deferred Record pass for one ask, then its `ask_credit_waits` mark (F6; 07 §3.5): kept (its
   * first `since`) while the Record waits for credits, dropped on any other outcome, so the asker's
   * "Recording when credits arrive" survives a restart and never outlives the wait.
   */
  async #recordConfirmedAsk(
    approvalId: string,
    self: { readonly agentId: string; readonly ownerNostr: string },
  ): Promise<number> {
    // A pass that throws leaves the mark as it was (the next pass decides).
    const outcome = await this.#recordConfirmedAskOnce(approvalId, self);
    const waiting = outcome === 'waiting';
    await this.#ctx.store.transaction((tx) => {
      const row = tx.get('ask_credit_waits', { approval_id: approvalId });
      if (waiting && row === undefined) {
        tx.insert('ask_credit_waits', { approval_id: approvalId, since: nowOf(this.#ctx) });
      } else if (!waiting && row !== undefined) {
        tx.delete('ask_credit_waits', { approval_id: approvalId });
      }
    });
    return waiting ? 0 : outcome;
  }

  async #recordConfirmedAskOnce(
    approvalId: string,
    self: { readonly agentId: string; readonly ownerNostr: string },
  ): Promise<number | 'waiting'> {
    const stored = await this.#stored(approvalId);
    if (stored === undefined) return 0;
    const { scope, terms } = stored;
    if (scope.recordWhenAccepted !== true || scope.agentId !== self.agentId) return 0;
    const envelopePart = await this.#ctx.store.transaction((tx) =>
      tx.get('commitment_parts', { approval_id: approvalId, part: 'envelope' }),
    );
    if (
      envelopePart === undefined ||
      (envelopePart.state !== 'claimed' && envelopePart.state !== 'done') ||
      envelopePart.item_ref === null
    ) {
      return 0;
    }
    const offerId = envelopePart.item_ref;
    const snapshot = await loadTermsSnapshot(this.#ctx, self.agentId, scope.counterparty.agentId);
    const offer = snapshot.byEnvelope.get(offerId)?.record;
    if (offer === undefined || offer.termsHash !== scope.termsHash) return 0;
    const n = this.#negotiationOf(snapshot, terms.termsId);
    const accept = (n?.records ?? []).find(
      (r) =>
        r.direction === 'in' &&
        r.type === 'accept' &&
        r.replyTo === offerId &&
        r.termsHash === scope.termsHash &&
        r.createdAt <= terms.validUntil,
    );
    if (accept === undefined) return 0;
    const now = nowOf(this.#ctx);
    const voidRecord = async (reason: 'expired' | 'void') =>
      this.#ctx.store.transaction((tx) => {
        tx.update(
          'commitment_parts',
          { approval_id: approvalId, part: 'record', state: 'unclaimed' },
          { state: 'void', void_reason: reason, updated_at: nowOf(this.#ctx) },
        );
      });
    const windowEnd = Math.min(accept.createdAt + RECORD_WINDOW_SECONDS, scope.expiresAt);
    if (now > windowEnd) {
      await voidRecord('expired');
      return 0;
    }
    const facts: CommitmentFacts = {
      kind: 'terms',
      self: self.agentId,
      scope,
      terms,
      supersededByOwnNewer: false,
    };
    const authority = await this.#authority(stored, self, await this.#policy(), facts);
    if (authority === 'pending') return 0;
    if (authority !== 'ok') {
      await this.#voidParts(approvalId, 'void');
      return 0;
    }
    const voided = await this.#offerVoidRule(stored, self.agentId);
    if (voided !== undefined) {
      await this.#voidParts(approvalId, voided.reason);
      return 0;
    }
    // Credits are checked first: with too few, the part waits (unclaimed) within the record window,
    // never a Record signed now and landed later (04 §3.4.2).
    const quote = await this.#deps.recorder!.quoteCommitment({
      counterparty: scope.counterparty.agentId,
      fresh: true,
    });
    if (quote.status === 'needs_credits') return 'waiting';
    if (quote.status === 'rejected') {
      if (!TRANSIENT_RECORD_CODES.includes(quote.code)) await voidRecord('void');
      return 0;
    }
    const proof = await this.#recordPart(approvalId, stored, offerId, (tx, t) => {
      if (t > windowEnd) return false;
      // The accept is still the stored one the claim was decided on.
      return tx.get('envelopes', { envelope_id: accept.envelopeId })?.state === 'ok';
    });
    if (proof === undefined || proof === 'lost') return 0;
    if (proof.status === 'ok') return 1;
    if (proof.status === 'needs_credits') return 'waiting';
    if (proof.status === 'rejected') {
      // The spending checks of this moment (04 §3.4.2): over a ceiling, a denial or above
      // maxFeeUsd voids the part; the owner is not asked again. Transient failures wait.
      if (!TRANSIENT_RECORD_CODES.includes(proof.code)) await voidRecord('void');
    }
    return 0;
  }

  /**
   * The state of a statement ask by its offer envelope (see `AskState`), on either side. Undefined
   * when the envelope is not a statement ask. Read-only, except that it reads parts and records.
   */
  async askState(offerEnvelopeId: string): Promise<AskState | undefined> {
    if (!isEnvelopeId(offerEnvelopeId)) return undefined;
    const row = await this.#ctx.store.transaction((tx) =>
      tx.get('envelopes', { envelope_id: offerEnvelopeId }),
    );
    if (row === undefined || row.contact_id === null || row.type !== 'offer') return undefined;
    const self = (await this.#self()).agentId;
    const contactId = row.contact_id;
    const snapshot = await loadTermsSnapshot(this.#ctx, self, contactId);
    const entry = snapshot.byEnvelope.get(offerEnvelopeId);
    if (entry === undefined) return undefined;
    const offer = entry.record;
    const n = snapshot.negotiations.get(entry.key);
    const now = nowOf(this.#ctx);
    const base = {
      contactId,
      termsId: offer.terms.termsId,
      version: offer.terms.version,
      validUntil: offer.terms.validUntil,
    };
    const parts = await this.#ctx.store.transaction((tx) => {
      const out: Row<'commitment_parts'>[] = [];
      if (offer.direction === 'out') {
        for (const p of tx.select('commitment_parts', {
          part: 'envelope',
          item_ref: offerEnvelopeId,
        })) {
          out.push(...tx.select('commitment_parts', { approval_id: p.approval_id }));
        }
      } else {
        for (const a of tx.select('approvals', { answers_envelope_id: offerEnvelopeId })) {
          out.push(...tx.select('commitment_parts', { approval_id: a.approval_id }));
        }
      }
      return out;
    });
    if (offer.direction === 'out') {
      if (!isStatementTerms(offer.terms, self)) return undefined;
      const record = parts.find((p) => p.part === 'record');
      // Who prepared it (07 §3.5 `ask_requests`): an owner mark is kept after the approval.
      const preparedBy: 'owner' | 'ai' = await this.#ctx.store.transaction((tx) =>
        parts.some(
          (p) => tx.get('ask_requests', { approval_id: p.approval_id })?.prepared_by === 'owner',
        )
          ? 'owner'
          : 'ai',
      );
      const asker = (state: AskState['state'], extra: Partial<AskState> = {}): AskState => ({
        side: 'asker',
        state,
        ...base,
        preparedBy,
        ...extra,
      });
      if (record?.state === 'claimed' || record?.state === 'done') {
        return asker('recorded', { receiptDueBy: offer.terms.validUntil + RECEIPT_WINDOW_SECONDS });
      }
      const accepted = acceptStored(n, offer);
      // A stored accept with a live Record is locked (04 §3.4.2): it wins over any later reject.
      if (accepted && record?.state === 'unclaimed') {
        // F6 (07 §3.5 `ask_credit_waits`): the stored mark, so the state survives a restart.
        const waiting = await this.#ctx.store.transaction(
          (tx) => tx.get('ask_credit_waits', { approval_id: record.approval_id }) !== undefined,
        );
        return asker(waiting ? 'confirmed_waiting_credits' : 'confirmed_recording');
      }
      if (withdrawOf(n, offer) !== undefined) {
        // Who withdrew it (07 §3.5 `ask_withdrawals`); absent for a withdraw stored before it.
        const by = await this.#ctx.store.transaction(
          (tx) => tx.get('ask_withdrawals', { envelope_id: offerEnvelopeId })?.by,
        );
        return asker('withdrawn', by === undefined ? {} : { withdrawnBy: by });
      }
      if (accepted) {
        if (record?.void_reason === 'superseded') return asker('confirmed_earlier_version');
        if (theirDeclineOf(n, offer) !== undefined) return asker('declined');
        return asker('confirmed_no_proof');
      }
      if (theirDeclineOf(n, offer) !== undefined) return asker('declined');
      if (newestOffer(n)?.envelopeId !== offer.envelopeId) return asker('changed');
      if (now > offer.terms.validUntil) return asker('expired');
      return asker('waiting');
    }
    if (!isStatementTerms(offer.terms, contactId)) return undefined;
    const confirmer = (state: AskState['state']): AskState => ({
      side: 'confirmer',
      state,
      ...base,
    });
    const sentAccept = (n?.records ?? []).some(
      (r) => r.direction === 'out' && r.type === 'accept' && r.replyTo === offerEnvelopeId,
    );
    if (withdrawOf(n, offer) !== undefined && !sentAccept) return confirmer('withdrawn');
    if (ownDeclineOf(n, offer) !== undefined) return confirmer('declined');
    if (sentAccept) {
      const receipt = parts.filter((p) => p.part === 'receipt');
      if (receipt.some((p) => p.state === 'done')) return confirmer('agreed');
      if (receipt.some((p) => p.state === 'claimed')) return confirmer('recorded');
      if (withdrawOf(n, offer) !== undefined) return confirmer('withdrawn');
      if (receipt.some((p) => p.state === 'unclaimed')) {
        const known = await this.#deps.records?.recordOf(offer.envelopeHash);
        return confirmer(
          known?.kind === 'OFFER' && known.signer === contactId
            ? 'recorded'
            : 'confirmed_recording',
        );
      }
      return confirmer('confirmed_no_proof');
    }
    if (now > offer.terms.validUntil) return confirmer('expired');
    return confirmer('open');
  }

  /**
   * AGREE-NODE (08 §1 "Ask to confirm"): the stored statement of a statement ask by its offer
   * envelope, on either side, for the app's conversation card only, where it is shown inside the
   * untrusted-content container (I-5). Undefined when the envelope is not a statement ask. Content,
   * never logged; read-only.
   */
  async askStatement(offerEnvelopeId: string): Promise<string | undefined> {
    if (!isEnvelopeId(offerEnvelopeId)) return undefined;
    const row = await this.#ctx.store.transaction((tx) =>
      tx.get('envelopes', { envelope_id: offerEnvelopeId }),
    );
    if (row === undefined || row.contact_id === null || row.type !== 'offer') return undefined;
    const self = (await this.#self()).agentId;
    const snapshot = await loadTermsSnapshot(this.#ctx, self, row.contact_id);
    const offer = snapshot.byEnvelope.get(offerEnvelopeId)?.record;
    if (offer === undefined) return undefined;
    const asker = offer.direction === 'out' ? self : row.contact_id;
    return isStatementTerms(offer.terms, asker) ? offer.terms.subject : undefined;
  }

  // --- card, listing, deferred receipt, expiry -----------------------------------------------------

  #card(
    plan: CommitPlan,
    scope: CommitmentScope,
    autoAccept: AutoAcceptMiss | null,
  ): CommitmentCard {
    const n = plan.snapshot.negotiations.get(
      plan.snapshot.byEnvelope.get(plan.answered.envelopeId)?.key ?? '',
    );
    // The newest lower version held, its open (live) offer first, never a conflicted original
    // when a resend replaced it (IR-M1-32-1 F05).
    const open = (r: TermsRecord) => (offerState(n, r.envelopeId) === 'open' ? 0 : 1);
    const previous = (n?.records ?? [])
      .filter((r) => r.type === 'offer' && r.terms.version < plan.terms.version)
      .sort((a, b) => b.terms.version - a.terms.version || open(a) - open(b))[0];
    const self = scope.agentId;
    const newerOwn =
      plan.decision === 'confirm' ? newestOwnAbove(n, self, plan.terms.version) : null;
    return {
      decision: plan.decision,
      counterparty: {
        agentId: plan.contact.id,
        display: plan.contact.display,
        shown: renderContactName(plan.contact.display),
      },
      version: plan.terms.version,
      terms: plan.terms,
      changes: previous === undefined ? null : termsChanges(previous.terms, plan.terms),
      parts: commitmentParts({ decision: plan.decision, notarize: plan.call.notarize }).filter(
        (p) => plan.parts.includes(p),
      ),
      autoAccept,
      lateAccept:
        newerOwn === null
          ? null
          : { acceptedVersion: plan.terms.version, newestOwnVersion: newerOwn },
      validUntil: plan.validUntil,
      expiresAt: scope.expiresAt,
      fee: plan.fee,
      fingerprint: scope.termsHash,
    };
  }

  /** The card data of a stored commitment request (for `agentlink approve`, 11 §6.10; M1-9q). */
  async commitmentCard(approvalId: string): Promise<CommitmentCard | undefined> {
    const stored = await this.#stored(approvalId);
    if (stored === undefined) return undefined;
    const self = (await this.#self()).agentId;
    const { scope } = stored;
    let contact: ContactView;
    try {
      contact = await this.#deps.contacts.get(scope.counterparty.agentId);
    } catch {
      return undefined;
    }
    const snapshot = await loadTermsSnapshot(this.#ctx, self, contact.id);
    if (scope.decision === 'offer') {
      const e = evaluateCommitment(await this.#policy(), {
        kind: 'terms',
        self,
        scope,
        terms: stored.terms,
        supersededByOwnNewer: false,
      });
      return this.#offerCard(
        contact,
        scope,
        stored.terms,
        snapshot,
        e.decision === 'approval' ? e.autoAccept : null,
        stored.fee,
      );
    }
    const answered =
      scope.answers === null ? undefined : snapshot.byEnvelope.get(scope.answers.envelopeId);
    if (answered === undefined) return undefined;
    const n = snapshot.negotiations.get(answered.key);
    const own =
      scope.decision === 'confirm' && answered.record.replyTo !== null
        ? snapshot.byEnvelope.get(answered.record.replyTo)?.record
        : undefined;
    const superseded =
      scope.decision === 'confirm' && newestOwnAbove(n, self, scope.version) !== null;
    const e = evaluateCommitment(await this.#policy(), {
      kind: 'terms',
      self,
      scope,
      terms: stored.terms,
      supersededByOwnNewer: superseded,
    });
    const parts = await this.#ctx.store.transaction((tx) =>
      tx.select('commitment_parts', { approval_id: approvalId }),
    );
    const kinds = new Set(parts.map((p) => p.part));
    const plan: CommitPlan = {
      call: {
        envelopeId: stored.args.envelopeId ?? '',
        decision: (stored.args.decision ?? 'accept') as RespondDecision,
        notarize: scope.notarize,
      },
      decision: scope.decision,
      contact,
      answered: answered.record,
      terms: stored.terms,
      termsHash: scope.termsHash,
      validUntil: own?.terms.validUntil ?? stored.terms.validUntil,
      superseded,
      parts: commitmentParts(scope).filter((p) => kinds.has(partRows([p])[0]!)),
      snapshot,
      fee: stored.fee,
      proofTriggers: [],
    };
    return this.#card(plan, scope, e.decision === 'approval' ? e.autoAccept : null);
  }

  /** The negotiations with a contact, rebuilt from the store (06 §2.2a; for the inbox and status). */
  async negotiations(contactId: string): Promise<NegotiationSummary[]> {
    const self = (await this.#self()).agentId;
    const snapshot = await loadTermsSnapshot(this.#ctx, self, contactId);
    const out: NegotiationSummary[] = [];
    for (const n of snapshot.negotiations.values()) {
      const head = newestOffer(n);
      out.push({
        termsId: n.termsId,
        newestVersion: head?.terms.version ?? 0,
        newestEnvelopeId: head?.envelopeId ?? null,
        lockedVersions: [...n.state.lockedVersions],
        items: n.records.map((r) => {
          const own =
            r.type === 'accept' && r.direction === 'in' && r.replyTo !== null
              ? snapshot.byEnvelope.get(r.replyTo)?.record
              : undefined;
          return {
            envelopeId: r.envelopeId,
            direction: r.direction,
            type: r.type,
            version: r.terms.version,
            state: r.type === 'offer' ? (offerState(n, r.envelopeId) ?? 'open') : 'answer',
            lateAccept:
              own !== undefined &&
              own.direction === 'out' &&
              newestOwnAbove(n, self, r.terms.version) !== null,
          };
        }),
      });
    }
    return out;
  }

  /**
   * The received offers waiting for an answer (see `OpenOffer`), across active, paired contacts,
   * oldest `validUntil` first. Read-only: it rebuilds each contact's negotiations from the store and
   * changes nothing. A contact whose stored terms do not read is left out (fail closed, counted in
   * the log only).
   */
  async openOffers(): Promise<OpenOffer[]> {
    const self = (await this.#self()).agentId;
    const now = nowOf(this.#ctx);
    const contacts = (await this.#deps.contacts.list()).filter(
      (c) => c.status === 'active' && c.pairing === 'complete',
    );
    const out: OpenOffer[] = [];
    let unreadable = 0;
    for (const contact of contacts) {
      let snapshot: TermsSnapshot;
      try {
        snapshot = await loadTermsSnapshot(this.#ctx, self, contact.id);
      } catch {
        unreadable += 1;
        continue;
      }
      for (const n of snapshot.negotiations.values()) {
        const head = newestOffer(n);
        if (head === undefined || head.direction !== 'in') continue;
        const version = head.terms.version;
        if (isLocked(n, version) || now > head.terms.validUntil) continue;
        const rejected = n.records.some(
          (r) => r.direction === 'out' && r.type === 'reject' && r.terms.version === version,
        );
        if (rejected) continue;
        // D-160: a withdrawn offer can no longer be accepted.
        if (withdrawOf(n, head) !== undefined) continue;
        out.push({
          envelopeId: head.envelopeId,
          contactId: contact.id,
          termsId: n.termsId,
          version,
          validUntil: head.terms.validUntil,
        });
      }
    }
    if (unreadable > 0)
      this.#ctx.log.warn('open offers: contacts unreadable', { contacts: unreadable });
    return out.sort(
      (x, y) =>
        x.validUntil - y.validUntil ||
        (x.envelopeId < y.envelopeId ? -1 : x.envelopeId > y.envelopeId ? 1 : 0),
    );
  }

  /**
   * The deferred `ACCEPTED` receipt (07 §2.1 step 4), for M1-7g when it processes a record's
   * `proof` envelope (never from `agentlink_status`): an approved scope whose
   * `answers.envelopeHash` is the record's, the signer the scope's counterparty, with its receipt
   * part unclaimed, and the record kind matching the decision: `OFFER` for an `accept`, `ACCEPT`
   * for a `confirm` (their accept of our offer, 04 §3.4.2; M1-7g-d). Void rules 2–6 and, for a
   * grant, the policy are re-checked. M1-7g then checks the recipient commitment on-chain and claims
   * the part (claimReceiptPart) in the transaction that stores the signed receipt.
   */
  async deferredReceipt(record: {
    readonly envelopeHash: string;
    readonly kind: 'OFFER' | 'ACCEPT';
    readonly signer: string;
  }): Promise<DeferredReceipt> {
    const decision: CommitmentDecision | undefined =
      record.kind === 'OFFER' ? 'accept' : record.kind === 'ACCEPT' ? 'confirm' : undefined;
    if (decision === undefined) return { status: 'none' };
    const self = await this.#self();
    const candidates = await this.#ctx.store.transaction((tx) =>
      tx
        .select('approvals', { status: 'approved' })
        .filter((r) => r.scope_json !== null)
        .filter(
          (r) =>
            tx.count('commitment_parts', {
              approval_id: r.approval_id,
              part: 'receipt',
              state: 'unclaimed',
            }) === 1,
        ),
    );
    for (const row of candidates) {
      const stored = await this.#stored(row.approval_id);
      if (stored === undefined) continue;
      const { scope } = stored;
      // Only after the accept was sent: its envelope part claimed or done, or a receipt-only
      // scope whose accept ran under an earlier one (IR-M1-32-1 F02).
      const envelopePart = await this.#ctx.store.transaction((tx) =>
        tx.get('commitment_parts', { approval_id: row.approval_id, part: 'envelope' }),
      );
      if (
        envelopePart !== undefined &&
        envelopePart.state !== 'claimed' &&
        envelopePart.state !== 'done'
      ) {
        continue;
      }
      if (
        scope.decision !== decision ||
        scope.agentId !== self.agentId ||
        scope.answers?.envelopeHash !== record.envelopeHash ||
        scope.counterparty.agentId !== record.signer
      ) {
        continue;
      }
      const facts: CommitmentFacts = {
        kind: 'terms',
        self: self.agentId,
        scope,
        terms: stored.terms,
        supersededByOwnNewer: false,
      };
      const authority = await this.#authority(stored, self, await this.#policy(), facts);
      if (authority !== 'ok') {
        await this.#voidParts(row.approval_id, 'void');
        return {
          status: 'void',
          approvalId: row.approval_id,
          code: authority === 'pending' || authority === 'ask_owner' ? 'APPROVAL_VOID' : authority,
        };
      }
      const voidRule = await this.#voidRule(stored, self.agentId, false);
      if (voidRule !== undefined) {
        await this.#voidParts(row.approval_id, voidRule.reason);
        return { status: 'void', approvalId: row.approval_id, code: voidRule.code };
      }
      return { status: 'ready', approvalId: row.approval_id, scope };
    }
    return { status: 'none' };
  }

  /**
   * What the receipt part of the scopes for an answered envelope is doing now (06 §2.2a; M1-7g-f),
   * read after the deferred run: `recorded` once done, `submitted` once signed and not yet landed,
   * `waiting_for_record` while unclaimed. At most one scope per answered envelope claims its
   * receipt part (claimReceiptPartTx), so that one wins over an unclaimed one. Undefined when no
   * scope has a live receipt part. Read-only.
   */
  async receiptStatus(answeredEnvelopeId: string): Promise<ReceiptState['status'] | undefined> {
    return this.#ctx.store.transaction((tx) => {
      let status: ReceiptState['status'] | undefined;
      for (const approval of tx.select('approvals', { scope_key: answeredEnvelopeId })) {
        const part = tx.get('commitment_parts', {
          approval_id: approval.approval_id,
          part: 'receipt',
        });
        if (part?.state === 'done') return 'recorded';
        if (part?.state === 'claimed') status = 'submitted';
        else if (part?.state === 'unclaimed') status ??= 'waiting_for_record';
      }
      return status;
    });
  }

  /**
   * The atomic claim of a receipt part (07 §3.5), for M1-7g: inside its store transaction that stores
   * the signed receipt. True only for the one call that moved it `unclaimed` → `claimed`, and only if
   * no other scope with the same scope key has its receipt part claimed or done.
   */
  claimReceiptPartTx(
    tx: StoreTx,
    approvalId: string,
    itemRef: string,
    itemJson: string,
    now: number,
  ): boolean {
    const row = tx.get('approvals', { approval_id: approvalId });
    if (row === undefined || row.scope_key === null) return false;
    // Re-checked inside the claim transaction (IR-M1-32-1 F04): a cancel, a denial or a void that
    // landed since the lookup, and the scope's expiry.
    if (row.status !== 'approved' || row.signed_cancel !== null || row.scope_json === null) {
      return false;
    }
    let expiresAt: unknown;
    try {
      expiresAt = (parseJson(row.scope_json) as { expiresAt?: unknown }).expiresAt;
    } catch {
      return false;
    }
    if (typeof expiresAt !== 'number' || now > expiresAt) return false;
    for (const other of tx.select('approvals', { scope_key: row.scope_key })) {
      if (other.approval_id === approvalId) continue;
      if (
        tx.count('commitment_parts', {
          approval_id: other.approval_id,
          part: 'receipt',
          state: { in: ['claimed', 'done'] },
        }) > 0
      ) {
        return false;
      }
    }
    return (
      tx.update(
        'commitment_parts',
        { approval_id: approvalId, part: 'receipt', state: 'unclaimed' },
        {
          state: 'claimed',
          item_ref: itemRef,
          item_json: itemJson,
          claimed_at: now,
          updated_at: now,
        },
      ) === 1
    );
  }

  /** 07 §2.1 step 5: at `expiresAt`, the open parts of every scope are void. Returns parts changed. */
  async expireDue(): Promise<number> {
    const now = nowOf(this.#ctx);
    return this.#ctx.store.transaction((tx) => {
      let n = 0;
      for (const row of tx.select('approvals', { status: { in: ['approved', 'pending'] } })) {
        if (row.scope_json === null) continue;
        let expiresAt: unknown;
        try {
          expiresAt = (parseJson(row.scope_json) as { expiresAt?: unknown }).expiresAt;
        } catch {
          expiresAt = undefined;
        }
        // A scope that cannot be read authorises nothing anyway; its parts are void too.
        if (typeof expiresAt === 'number' && now <= expiresAt) continue;
        n += voidOpenPartsTx(tx, row.approval_id, 'expired', now);
      }
      // Wave B audit F6 (07 §3.5): no mark or request row outlives its ask.
      pruneCreditWaitsTx(tx);
      pruneAskRequestsTx(tx);
      return n;
    });
  }

  /**
   * Wave B audit F1 (08 §1 "Ask to confirm", Cancel): dismisses one pending statement ask of this
   * agent, prepared by the owner or the AI. Only the local app's Cancel route calls it; it takes
   * authority away and commits nothing, so it needs no owner signature (as Withdraw). The request
   * is void with its open parts; Activity says who prepared it. `not_an_ask` for any other request
   * (nothing changed), `not_pending` when it is no longer pending.
   *
   * Wave C audit C3: also an approved ask that was never sent (the app's send failed): every part
   * still `unclaimed`, so nothing was signed or published. Voiding it means no identical call can
   * use the approval later. An ask with any part claimed or done (sent, or being sent) is never
   * touched: `not_pending`.
   */
  async dismissAsk(approvalId: string): Promise<'dismissed' | 'not_pending' | 'not_an_ask'> {
    if (typeof approvalId !== 'string') return 'not_an_ask';
    const self = (await this.#self()).agentId;
    const now = nowOf(this.#ctx);
    return this.#ctx.store.transaction((tx) => {
      const row = tx.get('approvals', { approval_id: approvalId });
      if (row === undefined) return 'not_pending';
      const contactId = askContactOf(row.scope_json);
      let agentId: unknown;
      try {
        agentId = (parseJson(row.scope_json ?? 'null') as { agentId?: unknown } | null)?.agentId;
      } catch {
        agentId = undefined;
      }
      if (contactId === undefined || agentId !== self) return 'not_an_ask';
      if (row.status === 'approved') {
        const parts = tx.select('commitment_parts', { approval_id: approvalId });
        const unsent = parts.length > 0 && parts.every((p) => p.state === 'unclaimed');
        if (!unsent) return 'not_pending';
        return dismissAskTx(tx, approvalId, contactId, 'cancelled', now, 'approved')
          ? 'dismissed'
          : 'not_pending';
      }
      if (row.status !== 'pending') return 'not_pending';
      return dismissAskTx(tx, approvalId, contactId, 'cancelled', now)
        ? 'dismissed'
        : 'not_pending';
    });
  }

  /**
   * 0.5.21 owner preview: the pending statement asks the OWNER prepared in the app (`ask_requests`
   * `prepared_by: 'owner'`, written only by the app's ask and change routes, never an MCP tool). The
   * app's ask sheet holds them until the paid-action confirmation, so the Approvals list does not
   * show them as a request from the AI. IDs only (I-5). An ask without that mark is the AI's.
   */
  async ownerPreparedAsks(): Promise<ReadonlySet<string>> {
    return this.#ctx.store.transaction((tx) => {
      const out = new Set<string>();
      for (const mark of tx.select('ask_requests', { prepared_by: 'owner', dismissed: 'no' })) {
        const row = tx.get('approvals', { approval_id: mark.approval_id });
        if (row?.status === 'pending' && askContactOf(row.scope_json) !== undefined) {
          out.add(mark.approval_id);
        }
      }
      return out;
    });
  }

  /**
   * Fable 0.5.21 L1: this agent's own statement asks the owner approved that were never sent (the
   * app's send failed): approved, every part still `unclaimed`. The app lists them with Try again
   * (`/api/ui/terms/send`) and Discard (`dismissAsk`), so none lingers silently. IDs only (I-5).
   */
  async unsentAsks(): Promise<
    readonly { readonly approvalId: string; readonly contactId: string; readonly at: number }[]
  > {
    const self = (await this.#self()).agentId;
    return this.#ctx.store.transaction((tx) => {
      const out: { approvalId: string; contactId: string; at: number }[] = [];
      for (const row of tx.select('approvals', { status: 'approved' })) {
        const contactId = askContactOf(row.scope_json);
        if (contactId === undefined) continue;
        let agentId: unknown;
        try {
          agentId = (parseJson(row.scope_json ?? 'null') as { agentId?: unknown } | null)?.agentId;
        } catch {
          agentId = undefined;
        }
        if (agentId !== self) continue;
        const parts = tx.select('commitment_parts', { approval_id: row.approval_id });
        if (parts.length === 0 || !parts.every((p) => p.state === 'unclaimed')) continue;
        out.push({
          approvalId: row.approval_id,
          contactId,
          at: row.decided_at ?? row.created_at,
        });
      }
      return out.sort((a, b) => a.at - b.at);
    });
  }
}

/**
 * Voids the open parts of one scope: every `unclaimed` part, and a `claimed` envelope or receipt
 * part. A `claimed` Record part is never voided (Fable audit F2; 04 §3.4.2 "A signed item that did
 * not land"): it was signed and its fee reserved, it may still land and be charged, and the proofs
 * service settles it (`claimed` → `done`) or replaces it. Returns the parts changed.
 */
function voidOpenPartsTx(
  tx: StoreTx,
  approvalId: string,
  reason: 'expired' | 'superseded' | 'void',
  now: number,
): number {
  const set = { state: 'void', void_reason: reason, updated_at: now } as const;
  return (
    tx.update('commitment_parts', { approval_id: approvalId, state: 'unclaimed' }, set) +
    tx.update(
      'commitment_parts',
      { approval_id: approvalId, part: { in: ['envelope', 'receipt'] }, state: 'claimed' },
      set,
    )
  );
}

/** The policy document hash a grant records (re-exported for the proof pack, 07 §8). */
export { policyDocumentHash };
