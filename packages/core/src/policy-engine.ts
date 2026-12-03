// The policy engine (07 §2; 06 §3; G-6). `evaluate(policy, action, context)` is pure: no clock, no
// store, no I/O, and it never changes its inputs, so every rule has a table test.
//
// Rules: contacts and envelopes; the `commitments` rule with its auto-accept limits (M1-20,
// commitments.ts); key disclosure; automatic receipts; and (M1-7i) files (allowed folders, size
// caps, `files.storage`, D-48) and proofs (`notarize`, `perActionMaxUSD`, `dailyBudgetUSD` over the
// rolling 24 h window of G-7, and the per-contact rules of G-32 in the 06 §3 evaluation steps). The
// budget ledger and the resolved folders come in as context; the check and the reservation run in
// one store transaction in budget.ts.
//
// G-6 (06 §3): the loaded policy is one of three modes. `defaults` only while no version was ever
// applied and no row exists; `signed` for a stored policy that verified on load; `fail_closed`
// otherwise. A fail-closed policy carries no document, so no decision value can be read from the
// defaults or from an invalid row: every paid action, commitment and owner-gated action needs
// approval, unknown senders are queued, no `contacts.allowed` list, contact rule or auto-accept
// applies (an unreadable deny becomes approval, never allow), and limits that grant nothing stay at
// the built-in hard caps of FAIL_CLOSED_LIMITS.
import {
  MAX_INLINE_FILE_BYTES,
  OUTGOING_DEFAULTS,
  POLICY_DEFAULTS,
  PROOF_CEILING_DEFAULTS,
  isUsdAmount,
  outgoingOf,
  parseUsd,
  proofCeilingsOf,
  type OutgoingPolicy,
  type Policy,
  type ProofCeilings,
} from '@4thtech-io/types';
import { evaluateCommitment, isStatementCommitment, type CommitmentFacts } from './commitments.js';
import { isInsideFolder } from './path-guard.js';
import { CoreError } from './errors.js';

/** A policy document as the engine reads it (06 §3 JSON form). */
export type PolicyDocument = Policy | typeof POLICY_DEFAULTS;

/** Why a stored policy is not used (G-6). Fixed codes. */
export type PolicyProblem =
  | 'mark_unavailable'
  | 'missing'
  | 'unreadable'
  | 'invalid'
  | 'agent_mismatch'
  | 'owner_mismatch'
  | 'signature_invalid'
  | 'rolled_back'
  | 'mark_mismatch'
  | 'tampered'
  | 'identity_unavailable';

export type EffectivePolicy =
  | { readonly mode: 'defaults'; readonly policy: PolicyDocument }
  | { readonly mode: 'signed'; readonly policy: PolicyDocument; readonly version: number }
  | { readonly mode: 'fail_closed'; readonly problem: PolicyProblem };

export type PolicyDecision = 'allow' | 'approval' | 'deny';

/** What the core is about to do. Built by the core from verified data, never from inbound text. */
export type PolicyAction =
  /** `agentlink_accept_invite` (contacts.acceptInvites). */
  | { readonly kind: 'invite.accept' }
  /** An inbound envelope after its signature checks: from a paired contact or an unknown sender. */
  | {
      readonly kind: 'envelope.receive';
      readonly sender:
        { readonly kind: 'contact'; readonly contact: string } | { readonly kind: 'unknown' };
      readonly sizeBytes: number;
    }
  /** An outbound envelope to a paired contact. */
  | { readonly kind: 'envelope.send'; readonly contact: string; readonly sizeBytes: number }
  /**
   * A commitment: its scope and stored terms, or a receipt without terms (04 §3.4.2, M1-20). The
   * decision only: execution uses evaluateCommitment and recheckCommitmentGrant (IR-M1-20-1 F02).
   */
  | { readonly kind: 'commitment'; readonly facts: CommitmentFacts }
  /** A paid proof action (06 §3 `proofs`, contact rules, daily budget). */
  | ProofAction
  /** Sending a local file (`agentlink_send` with `path`): folder, size cap and storage. */
  | FileSendAction
  /** Saving a received file (`agentlink_fetch_file`): the size cap. */
  | { readonly kind: 'file.receive'; readonly sizeBytes: number }
  /** Disclosing a content key (proofs.allowKeyDisclosure). */
  | { readonly kind: 'key.disclose' }
  /** Signing a DELIVERED or OPENED receipt without being asked (receipts.*). */
  | ReceiptAutoAction;

/**
 * Signing a receipt without being asked (06 §3 `receipts`, D-109). For DELIVERED, `counterparty`
 * is the record's signer as the contact book holds it, built by the core from verified data:
 * `ruleEligible` is true only while it is a paired contact that is not blocked or revoked. Its
 * contact rule's `receipts.autoDelivered` then replaces the global value. Absent or null: no rule.
 */
export interface ReceiptAutoAction {
  readonly kind: 'receipt.auto';
  readonly receipt: 'delivered' | 'opened';
  readonly counterparty?: { readonly contact: string; readonly ruleEligible: boolean } | null;
}

/**
 * A paid proof. Built by the core from verified data: the fee quote and the counterparty's state in
 * the contact book, never from inbound text.
 */
export interface ProofAction {
  readonly kind: 'proof';
  /** The fee in USD, the total including any integrator fee (06 §3 step 3). A USD amount. */
  readonly feeUsd: string;
  /** The Record's `maxFee` valued 1:1 in USD (D-46): what the ledger reserves (step 4). */
  readonly maxFeeUsd: string;
  /**
   * The other agent of the envelope being recorded, or null. `ruleEligible` is true only while it is
   * a paired contact that is not blocked or revoked (06 §3 "Where it applies").
   */
  readonly counterparty: { readonly contact: string; readonly ruleEligible: boolean } | null;
}

/** A local file to send. `realpath` is the path resolved with realpath by the core (04 §4). */
export interface FileSendAction {
  readonly kind: 'file.send';
  readonly sizeBytes: number;
  readonly realpath: string;
}

/** One budget ledger row as the engine reads it (07 §3.5). Validated here, never trusted. */
export interface BudgetEntryView {
  readonly t: number;
  readonly ledgerEpoch: number;
  readonly state: 'reserved' | 'charged' | 'released';
  readonly reservedUsd: string;
  readonly chargedUsd: string | null;
}

/** The budget ledger of the current epoch (07 §3.5), or broken (missing, unreadable, marked). */
export type BudgetLedgerView =
  | { readonly status: 'broken' }
  | {
      readonly status: 'ok';
      readonly epoch: number;
      readonly newestT: number;
      readonly entries: readonly BudgetEntryView[];
    };

/** Facts the core passes in, so `evaluate` stays pure. */
export interface PolicyContext {
  /**
   * Envelopes already accepted from this contact in the sliding hour (07 §3.2 rate_counters), not
   * counting this one. Required for `envelope.receive` from a contact.
   */
  readonly contactEnvelopesLastHour?: number;
  /** Unix seconds. Required for a proof under a verified policy (the budget window). */
  readonly now?: number;
  /** The budget ledger. Required for a proof under a verified policy. */
  readonly ledger?: BudgetLedgerView;
  /**
   * SEC-RESTORE-GUARD (D-156): the ID was restored less than 24 h ago, or its restore mark cannot be
   * read (restore-guard.ts). A proof then asks the owner (the hard ceilings still refuse).
   */
  readonly restoreWindow?: boolean;
  /** Why the window is open, for the card copy only: `update` gives the trigger `updated`. */
  readonly restoreReason?: 'update';
  /**
   * The policy's `files.allowedFolders`, each resolved with realpath by the core (04 §4). Required
   * for `file.send` when the policy allows a folder; ignored when it allows none or fails closed.
   */
  readonly allowedFolderRealpaths?: readonly string[];
  /** Own storage is configured and selected (07 §5.6). Required above the inline size. */
  readonly ownStorageConfigured?: boolean;
  /** The encrypted drop can take this file now (size cap and weekly quota, D-48). Same. */
  readonly dropCanTake?: boolean;
}

/** The defaults (06 §3), only while no policy version was ever applied and no row exists (G-6). */
export const POLICY_DEFAULTS_EFFECTIVE: EffectivePolicy = Object.freeze({
  mode: 'defaults',
  policy: POLICY_DEFAULTS,
});

/** The limits that grant nothing, as the engine and the core apply them (06 §3). */
export interface PolicyLimits {
  readonly maxEnvelopeBytes: number;
  readonly maxSendBytes: number;
  readonly maxReceiveBytes: number;
  readonly rateLimitPerContactPerHour: number;
  readonly defaultExpiryDays: number;
  readonly deleteAfter: 'expiry' | 'receipt';
  readonly allowedFolders: readonly string[];
  readonly autoDelivered: boolean;
  readonly autoOpened: boolean;
}

const KB = 1024;
const MB = 1024 * 1024;

/**
 * The hard caps under G-6 fail closed (06 §3): the built-in values of the 06 §3 listing, written out
 * here so the fail-closed path never reads the defaults document. No folder, no automatic receipt.
 */
export const FAIL_CLOSED_LIMITS: PolicyLimits = Object.freeze({
  maxEnvelopeBytes: 24 * KB,
  maxSendBytes: 100 * MB,
  maxReceiveBytes: 200 * MB,
  rateLimitPerContactPerHour: 120,
  defaultExpiryDays: 7,
  deleteAfter: 'expiry',
  allowedFolders: Object.freeze([]) as readonly string[],
  autoDelivered: false,
  autoOpened: false,
});

/** The limits of a loaded policy: its own when verified or defaults, the hard caps otherwise. */
export function policyLimits(effective: EffectivePolicy): PolicyLimits {
  if (effective.mode === 'fail_closed') return FAIL_CLOSED_LIMITS;
  const p = effective.policy;
  return {
    maxEnvelopeBytes: p.envelopes.maxEnvelopeKB * KB,
    maxSendBytes: p.files.maxSendSizeMB * MB,
    maxReceiveBytes: p.files.maxReceiveSizeMB * MB,
    rateLimitPerContactPerHour: p.contacts.rateLimitPerContactPerHour,
    defaultExpiryDays: p.files.defaultExpiryDays,
    deleteAfter: p.files.deleteAfter,
    allowedFolders: p.files.allowedFolders,
    autoDelivered: p.receipts.autoDelivered,
    autoOpened: p.receipts.autoOpened,
  };
}

/**
 * 06 §3 "Delivery receipts" (D-109): the effective `autoDelivered` for a record from contact `c` is
 * its contact rule's value if present, else the global one; OPENED reads only the global flag. Under
 * fail closed (no verified document) both are false and no rule applies.
 */
function autoReceipt(
  policy: PolicyDocument | undefined,
  limits: PolicyLimits,
  action: ReceiptAutoAction,
): PolicyDecision {
  if (action.receipt === 'opened') return limits.autoOpened ? 'allow' : 'deny';
  if (policy === undefined) return 'deny';
  const cp = action.counterparty;
  const rule =
    cp !== undefined && cp !== null && cp.ruleEligible
      ? policy.contactRules.find((r) => r.contact === cp.contact)
      : undefined;
  return (rule?.receipts?.autoDelivered ?? limits.autoDelivered) ? 'allow' : 'deny';
}

function hourlyCount(context: PolicyContext | undefined): number {
  const n = context?.contactEnvelopesLastHour;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new CoreError(
      'policy_context_invalid',
      'The policy check needs the hourly envelope count for this contact.',
    );
  }
  return n;
}

/** `contacts.allowed`: "paired", or a sorted list of agent IDs (06 §3). */
function isAllowedContact(policy: PolicyDocument, contact: string): boolean {
  const allowed = policy.contacts.allowed;
  return allowed === 'paired' || (allowed as readonly string[]).includes(contact);
}

/**
 * What a paired contact's envelope gets while the policy fails closed (06 §3, G-6; D-70, decided by
 * the owner on 2026-10-15, IR-M1-7d-1 F-1): `contacts.allowed` reads as "paired", so a paired
 * contact may Talk (receive and send) without approval, within the hard caps. Residual: a narrower
 * `allowed` list is not honoured while the policy is invalid. Commitments, paid actions and
 * owner-gated actions still need approval, and unknown senders are still queued.
 */
export const FAIL_CLOSED_CONTACTS = 'paired' as 'strict' | 'paired';

/** A paired contact's envelope while the policy fails closed (see FAIL_CLOSED_CONTACTS). */
const failClosedContact = (): PolicyDecision =>
  FAIL_CLOSED_CONTACTS === 'paired' ? 'allow' : 'approval';

const unknownSender = (policy: PolicyDocument): PolicyDecision =>
  policy.contacts.unknownSenders === 'drop' ? 'deny' : 'approval';

const contextInvalid = (): CoreError =>
  new CoreError('policy_context_invalid', 'The policy check is missing a required fact.');

// --- proofs (06 §3 `proofs`, "Per-contact rules", "Daily budget window"; G-7, G-32) ---------------

/** The rolling budget window (06 §3, G-7): an entry counts while `t > now − 86 400`. */
export const BUDGET_WINDOW_SECONDS = 86_400;

/** Why a proof needs the owner, for the approval card and "Remember for this contact" (06 §3). */
export type ProofTrigger =
  | 'policy_invalid'
  | 'notarize'
  | 'per_action'
  | 'budget'
  | 'ledger_broken'
  /** SEC-RESTORE-GUARD: the restore window is open (`updated`: started by an update; copy only). */
  | 'restored'
  | 'updated';

/** Which hard ceiling refused a proof (D-156): one Record, or the rolling 24 h window. */
export type ProofCeiling = 'per_action' | 'daily';

export interface ProofEvaluation {
  readonly decision: PolicyDecision;
  readonly triggers: readonly ProofTrigger[];
  /**
   * D-156: set only on a `deny` from a hard ceiling. Such a deny is never an approval: no card is
   * offered and an owner approval does not pass it; only an owner-signed `policy.set` raises it.
   */
  readonly ceiling?: ProofCeiling;
  /** The ceiling's amount (a USD amount), with `ceiling`. */
  readonly limitUsd?: string;
}

/**
 * The hard ceilings under G-6 fail closed (D-156): the built-in defaults, so an unreadable policy
 * never lifts them.
 */
export const FAIL_CLOSED_PROOF_CEILINGS: ProofCeilings = Object.freeze({
  ...PROOF_CEILING_DEFAULTS,
});

/** The hard ceilings in force: the policy's own (absent: the defaults), or the fail-closed ones. */
export function proofCeilings(effective: EffectivePolicy): ProofCeilings {
  return effective.mode === 'fail_closed'
    ? FAIL_CLOSED_PROOF_CEILINGS
    : proofCeilingsOf(effective.policy);
}

const minMicros = (a: bigint, b: bigint): bigint => (a < b ? a : b);

const LEDGER_STATES: readonly string[] = ['reserved', 'charged', 'released'];
const isTime = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/**
 * The amount spent in the window, as exact micro-dollars, or 'broken' (07 §3.5 "Broken ledger"):
 * a state outside the enum, an amount that is not a USD amount, a `charged` row without its amount,
 * a row from a later epoch, or `now` before `newestT`. A broken ledger is never an empty sum.
 */
export function budgetSpentMicros(view: BudgetLedgerView, now: number): bigint | 'broken' {
  if (view.status !== 'ok') return 'broken';
  if (!isTime(view.epoch) || !isTime(view.newestT) || !isTime(now) || now < view.newestT) {
    return 'broken';
  }
  let spent = 0n;
  for (const e of view.entries) {
    if (!isTime(e.t) || !isTime(e.ledgerEpoch) || e.ledgerEpoch > view.epoch) return 'broken';
    if (!LEDGER_STATES.includes(e.state) || !isUsdAmount(e.reservedUsd)) return 'broken';
    if (e.chargedUsd !== null && !isUsdAmount(e.chargedUsd)) return 'broken';
    if (e.state === 'charged' && e.chargedUsd === null) return 'broken';
    if (e.ledgerEpoch !== view.epoch || e.t <= now - BUDGET_WINDOW_SECONDS) continue;
    if (e.state === 'reserved') spent += parseUsd(e.reservedUsd);
    else if (e.state === 'charged' && e.chargedUsd !== null) spent += parseUsd(e.chargedUsd);
  }
  return spent;
}

/**
 * The rolling spend of a ledger that cannot be summed at `now` only because `now` is earlier than
 * its newest entry: summed at that newest time instead, so the hard daily ceiling still holds. A
 * ledger broken in any other way gives 'broken'.
 */
function spentAtNewest(view: BudgetLedgerView | undefined): bigint | 'broken' {
  if (view === undefined || view.status !== 'ok' || !isTime(view.newestT)) return 'broken';
  return budgetSpentMicros(view, view.newestT);
}

function proofFees(action: ProofAction): { fee: bigint; maxFee: bigint } {
  if (!isUsdAmount(action.feeUsd) || !isUsdAmount(action.maxFeeUsd)) throw contextInvalid();
  const fee = parseUsd(action.feeUsd);
  const maxFee = parseUsd(action.maxFeeUsd);
  // The reservation must cover the fee, or the window would under-count it.
  if (fee > maxFee) throw contextInvalid();
  return { fee, maxFee };
}

/**
 * The 06 §3 evaluation for a proof action: the strictest outcome of the steps, with every step that
 * asked for the owner. Pure. Rules are read only from a verified policy; under G-6 fail closed the
 * result is approval (an unreadable deny is not trusted), and no rule or budget is read.
 */
export function evaluateProof(
  effective: EffectivePolicy,
  action: ProofAction,
  context?: PolicyContext,
): ProofEvaluation {
  const { fee, maxFee } = proofFees(action);
  // D-156: the hard per-Record ceiling first, in every mode: it refuses, it never asks. The Record's
  // maxFee is what can be charged, so it is what is compared.
  const ceilings = proofCeilings(effective);
  const hardPerAction = parseUsd(ceilings.hardMaxPerActionUSD);
  if (maxFee > hardPerAction) {
    return {
      decision: 'deny',
      triggers: [],
      ceiling: 'per_action',
      limitUsd: ceilings.hardMaxPerActionUSD,
    };
  }
  const hardDaily = parseUsd(ceilings.hardDailyUSD);
  if (effective.mode === 'fail_closed') {
    // D-156: the built-in daily ceiling holds too, over a ledger that can be summed. A broken
    // ledger cannot be: every paid action then asks the owner (06 §3 "Fail closed").
    const view = context?.ledger;
    const now = context?.now;
    if (view !== undefined && isTime(now)) {
      let spent = budgetSpentMicros(view, now);
      if (spent === 'broken') spent = spentAtNewest(view);
      if (spent !== 'broken' && spent + maxFee > hardDaily) {
        return {
          decision: 'deny',
          triggers: [],
          ceiling: 'daily',
          limitUsd: ceilings.hardDailyUSD,
        };
      }
    }
    return { decision: 'approval', triggers: ['policy_invalid'] };
  }
  const proofs = effective.policy.proofs;
  // Step 1: a global deny always wins.
  if (proofs.notarize === 'deny') return { decision: 'deny', triggers: ['notarize'] };
  const cp = action.counterparty;
  const rule =
    cp !== null && cp.ruleEligible
      ? effective.policy.contactRules.find((r) => r.contact === cp.contact)
      : undefined;
  // Step 2: the rule's notarize replaces the global one.
  const notarize = rule?.proofs?.notarize ?? proofs.notarize;
  if (notarize === 'deny') return { decision: 'deny', triggers: ['notarize'] };
  const now = context?.now;
  const view = context?.ledger;
  if (!isTime(now) || view === undefined) throw contextInvalid();
  const triggers: ProofTrigger[] = [];
  if (notarize === 'approval') triggers.push('notarize');
  // Step 3: the rule's per-action maximum replaces the global one; the fee is compared. Either is
  // read as at most the hard ceiling (D-156: a rule or an older policy never lifts it).
  const perActionMax = minMicros(
    parseUsd(rule?.proofs?.perActionMaxUSD ?? proofs.perActionMaxUSD),
    hardPerAction,
  );
  if (fee > perActionMax) triggers.push('per_action');
  // Step 4: always the global budget over the rolling window. Above the hard daily ceiling the proof
  // is refused (D-156); above the soft budget (read as at most the ceiling) it asks the owner. A
  // broken ledger cannot be summed: it asks (the per-Record ceiling above still refuses).
  const spent = budgetSpentMicros(view, now);
  if (spent === 'broken') {
    // D-156: a ledger that cannot be summed asks the owner, but never past the hard daily ceiling
    // where its entries can still be summed.
    const known = spentAtNewest(view);
    if (known !== 'broken' && known + maxFee > hardDaily) {
      return { decision: 'deny', triggers: [], ceiling: 'daily', limitUsd: ceilings.hardDailyUSD };
    }
    triggers.push('ledger_broken');
  } else if (spent + maxFee > hardDaily) {
    return { decision: 'deny', triggers: [], ceiling: 'daily', limitUsd: ceilings.hardDailyUSD };
  } else if (spent + maxFee > minMicros(parseUsd(proofs.dailyBudgetUSD), hardDaily)) {
    triggers.push('budget');
  }
  // SEC-RESTORE-GUARD: the spending before a restore is not known here; the owner decides.
  if (context?.restoreWindow === true) {
    triggers.push(context.restoreReason === 'update' ? 'updated' : 'restored');
  }
  return { decision: triggers.length === 0 ? 'allow' : 'approval', triggers };
}

// --- outgoing caps (06 §3 `outgoing`, 07 §3.2; D-156) ----------------------------------------------

/** Which outgoing cap refused a send (D-156). */
export type OutgoingLimit =
  'messages_contact' | 'messages_day' | 'files_contact' | 'files_day' | 'file_mb_day';

/** One `agentlink_send`: the contact, how many files it attaches and their bytes. */
export interface OutgoingAction {
  readonly contact: string;
  readonly files: number;
  readonly bytes: number;
}

/**
 * What this agent sent with `agentlink_send` in the rolling 24 h window, not counting this send
 * (outgoing-limits.ts reads it from the store, in the transaction that stores the envelope).
 */
export interface OutgoingUsage {
  readonly contactMessages: number;
  readonly messages: number;
  readonly contactFiles: number;
  readonly files: number;
  readonly bytes: number;
}

export type OutgoingEvaluation =
  | { readonly decision: 'allow' }
  | { readonly decision: 'deny'; readonly limit: OutgoingLimit; readonly max: number };

/** The caps under G-6 fail closed: the built-in defaults (an unreadable policy never lifts them). */
export const FAIL_CLOSED_OUTGOING: OutgoingPolicy = Object.freeze({ ...OUTGOING_DEFAULTS });

/** The outgoing caps in force: the policy's own (absent: the defaults), or the fail-closed ones. */
export function outgoingCaps(effective: EffectivePolicy): OutgoingPolicy {
  return effective.mode === 'fail_closed' ? FAIL_CLOSED_OUTGOING : outgoingOf(effective.policy);
}

/**
 * SEC-RESTORE-GUARD (D-156): in the 24 h after a restore the sending before it is not known here, so
 * every outgoing cap is halved (at least 1).
 */
export function restoreCaps(caps: OutgoingPolicy, windowOpen: boolean): OutgoingPolicy {
  if (!windowOpen) return caps;
  const half = (n: number): number => Math.max(1, Math.floor(n / 2));
  return {
    ...caps,
    messagesPerContactPerDay: half(caps.messagesPerContactPerDay),
    messagesPerDay: half(caps.messagesPerDay),
    filesPerContactPerDay: half(caps.filesPerContactPerDay),
    filesPerDay: half(caps.filesPerDay),
    fileMBPerDay: half(caps.fileMBPerDay),
  };
}

const isCount = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/**
 * The outgoing caps for one send (D-156): the Nth message or file of the window passes, the N + 1th
 * is refused; a message with files counts as one message and each file once. Pure. Over a cap the
 * answer is `deny`, never an approval: only an owner-signed `policy.set` raises a cap.
 */
export function evaluateOutgoing(
  effective: EffectivePolicy,
  action: OutgoingAction,
  usage: OutgoingUsage,
  options: { readonly restoreWindow?: boolean } = {},
): OutgoingEvaluation {
  if (!isCount(action.files) || !isCount(action.bytes)) throw contextInvalid();
  for (const n of [usage.contactMessages, usage.messages, usage.contactFiles, usage.files]) {
    if (!isCount(n)) throw contextInvalid();
  }
  if (!isCount(usage.bytes)) throw contextInvalid();
  const caps = restoreCaps(outgoingCaps(effective), options.restoreWindow === true);
  const deny = (limit: OutgoingLimit, max: number): OutgoingEvaluation => ({
    decision: 'deny',
    limit,
    max,
  });
  if (usage.contactMessages + 1 > caps.messagesPerContactPerDay) {
    return deny('messages_contact', caps.messagesPerContactPerDay);
  }
  if (usage.messages + 1 > caps.messagesPerDay) return deny('messages_day', caps.messagesPerDay);
  if (action.files > 0) {
    if (usage.contactFiles + action.files > caps.filesPerContactPerDay) {
      return deny('files_contact', caps.filesPerContactPerDay);
    }
    if (usage.files + action.files > caps.filesPerDay) return deny('files_day', caps.filesPerDay);
    if (usage.bytes + action.bytes > caps.fileMBPerDay * MB) {
      return deny('file_mb_day', caps.fileMBPerDay);
    }
  }
  return { decision: 'allow' };
}

// --- files (06 §2.3, §3 `files`, D-48) ------------------------------------------------------------

export type FileStorage = 'inline' | 'drop' | 'own';
export type FileSendRefusal = 'too_large' | 'no_folder' | 'outside_folder' | 'needs_storage';
export type FileSendEvaluation =
  | { readonly decision: 'allow'; readonly storage: FileStorage }
  | { readonly decision: 'deny'; readonly reason: FileSendRefusal };

function storageFor(
  policy: PolicyDocument,
  sizeBytes: number,
  context: PolicyContext | undefined,
): FileSendEvaluation {
  if (sizeBytes <= MAX_INLINE_FILE_BYTES) return { decision: 'allow', storage: 'inline' };
  const own = context?.ownStorageConfigured;
  const drop = context?.dropCanTake;
  if (typeof own !== 'boolean' || typeof drop !== 'boolean') throw contextInvalid();
  const needs = { decision: 'deny', reason: 'needs_storage' } as const;
  switch (policy.files.storage) {
    case 'own':
      return own ? { decision: 'allow', storage: 'own' } : needs;
    case 'drop':
      return drop ? { decision: 'allow', storage: 'drop' } : needs;
    case 'auto':
      // Own storage when configured; no silent fallback from configured own storage to the drop.
      if (own) return { decision: 'allow', storage: 'own' };
      return drop ? { decision: 'allow', storage: 'drop' } : needs;
  }
}

/**
 * `agentlink_send` with `path` (06 §2.3, §3): the size cap, then an allowed folder (none by default,
 * which the tool reports as needs_setup), then where the file goes (`files.storage`, D-48). Under
 * G-6 fail closed no folder is allowed, so nothing is uploaded. Pure.
 */
export function evaluateFileSend(
  effective: EffectivePolicy,
  action: FileSendAction,
  context?: PolicyContext,
): FileSendEvaluation {
  const limits = policyLimits(effective);
  if (!Number.isSafeInteger(action.sizeBytes) || action.sizeBytes < 0) throw contextInvalid();
  if (action.sizeBytes > limits.maxSendBytes) return { decision: 'deny', reason: 'too_large' };
  if (effective.mode === 'fail_closed' || limits.allowedFolders.length === 0) {
    return { decision: 'deny', reason: 'no_folder' };
  }
  const folders: unknown = context?.allowedFolderRealpaths;
  if (!Array.isArray(folders)) throw contextInvalid();
  const inside = folders.some(
    // The unified helper (path-guard.ts): a file strictly below the folder, never the folder itself.
    (f: unknown) =>
      typeof f === 'string' && isInsideFolder(action.realpath, f, { self: 'outside' }),
  );
  if (!inside) return { decision: 'deny', reason: 'outside_folder' };
  return storageFor(effective.policy, action.sizeBytes, context);
}

/**
 * allow | approval | deny for one action. Pure and deterministic. Throws only when a required
 * context fact is missing (`policy_context_invalid`), never guesses one.
 */
export function evaluate(
  effective: EffectivePolicy,
  action: PolicyAction,
  context?: PolicyContext,
): PolicyDecision {
  const limits = policyLimits(effective);
  const policy = effective.mode === 'fail_closed' ? undefined : effective.policy;

  switch (action.kind) {
    case 'invite.accept':
      return policy?.contacts.acceptInvites === 'auto' ? 'allow' : 'approval';

    case 'envelope.receive': {
      if (action.sizeBytes > limits.maxEnvelopeBytes) return 'deny';
      if (action.sender.kind === 'unknown') {
        // Fail closed: queued for the owner, never dropped (06 §3).
        return policy === undefined ? 'approval' : unknownSender(policy);
      }
      const count = hourlyCount(context);
      // The Nth envelope of the hour passes; the N + 1th is dropped (07 §3.2, decided at #44).
      if (count >= limits.rateLimitPerContactPerHour) return 'deny';
      if (policy === undefined) return failClosedContact();
      return isAllowedContact(policy, action.sender.contact) ? 'allow' : unknownSender(policy);
    }

    case 'envelope.send':
      if (action.sizeBytes > limits.maxEnvelopeBytes) return 'deny';
      if (policy === undefined) return failClosedContact();
      return isAllowedContact(policy, action.contact) ? 'allow' : 'deny';

    case 'commitment': {
      // Only the decision. Running a commitment must use evaluateCommitment, which returns the grant
      // to record, and recheckCommitmentGrant before each part (M1-32; IR-M1-20-1 F02). A void
      // (APPROVAL_VOID) reads as deny here: nothing is sent or signed.
      const d = evaluateCommitment(effective, action.facts).decision;
      if (d === 'void') return 'deny';
      // AGREE-POLICY (D-160 (7)): an Ask to confirm, or any answer to one, is never allowed by a
      // rule; the owner approves it with presence. Checked here too, so no path through the engine
      // can return allow for one.
      if (d === 'allow' && isStatementCommitment(action.facts)) return 'approval';
      return d;
    }

    case 'proof':
      return evaluateProof(effective, action, context).decision;

    case 'file.send':
      return evaluateFileSend(effective, action, context).decision;

    case 'file.receive':
      if (!Number.isSafeInteger(action.sizeBytes) || action.sizeBytes < 0) throw contextInvalid();
      if (action.sizeBytes > limits.maxReceiveBytes) return 'deny';
      // Under fail closed, file access is owner-gated and no inbox folder can be read (06 §3).
      return policy === undefined ? 'approval' : 'allow';

    case 'key.disclose':
      return policy?.proofs.allowKeyDisclosure === 'deny' ? 'deny' : 'approval';

    case 'receipt.auto':
      return autoReceipt(policy, limits, action);
  }
}
