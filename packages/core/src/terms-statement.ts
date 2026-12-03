// "Ask to confirm" (D-160; AGREE-CORE; 04 §3.4 "Statement asks", "Withdraw"; 04 §3.4.2 scope
// `recordWhenAccepted`, void rules 7 and 8; 06 §2.2a): the constants and store-transaction helpers
// the terms flow (terms-flow.ts) and the receive path (terms-store.ts) share.
//
// - A statement is recognised from the canonical terms alone (`isStatementTerms`, @4thtech-io/types).
// - The deferred Record part of a `recordWhenAccepted` scope is claimed only after a valid `accept`
//   of exactly that version is stored (terms-flow `recordConfirmedAsks`). Storing a withdraw, a
//   `reject` that answers the offer or a newer version voids it in the SAME store transaction,
//   unless that valid accept is already stored (the lock); the claim is a compare-and-set on
//   `unclaimed`. So whichever is stored first decides, and a claimed Record is never voided.
// - Nothing here reads or logs terms text (I-5, I-7): only IDs, versions and states.
import { parseJson } from '@4thtech-io/crypto';
import {
  STATEMENT_MAX_VALIDITY_SECONDS,
  STATEMENT_RECEIPT_WINDOW_SECONDS,
  STATEMENT_RECORD_WINDOW_SECONDS,
} from '@4thtech-io/types';
import type { StoreTx } from './store/store.js';
import type { Negotiation, TermsRecord } from './terms-store.js';

export { isStatementTerms, statementTermsInput } from '@4thtech-io/types';

/** validUntil of a statement ask is at most this long after creation (06 §2.2a). */
export const STATEMENT_MAX_VALIDITY = STATEMENT_MAX_VALIDITY_SECONDS;
/** The record window: accept `createdAt` + 48 h (04 §3.4.2 `offer` row). */
export const RECORD_WINDOW_SECONDS = STATEMENT_RECORD_WINDOW_SECONDS;
/** The receipt window: the confirmer's scope lasts 72 h past the offer's validity. */
export const RECEIPT_WINDOW_SECONDS = STATEMENT_RECEIPT_WINDOW_SECONDS;
/** At most this many asks per contact wait for the owner at once (04 §3.4 "Caps"). */
export const ASK_LIMIT_PER_CONTACT = 3;
/** At most this many asks in all wait for the owner at once. */
export const ASK_LIMIT_TOTAL = 10;
/** At most this many unanswered asks per contact are shown with Confirm (receiving side). */
export const ASKS_SHOWN_PER_CONTACT = 5;

/** The fields of a stored scope the helpers read (the column is canonical JSON). */
interface ScopeHead {
  readonly decision?: unknown;
  readonly recordWhenAccepted?: unknown;
  readonly termsId?: unknown;
  readonly version?: unknown;
  readonly counterparty?: { readonly agentId?: unknown };
  readonly answers?: { readonly envelopeId?: unknown } | null;
}

function scopeHead(json: string | null): ScopeHead | undefined {
  if (json === null) return undefined;
  try {
    const v = parseJson(json);
    return typeof v === 'object' && v !== null ? (v as ScopeHead) : undefined;
  } catch {
    return undefined;
  }
}

/** Whether this agent has stored a valid `accept` from the contact of its own offer (the lock). */
export function acceptStored(n: Negotiation | undefined, offer: TermsRecord): boolean {
  return (n?.records ?? []).some(
    (r) =>
      r.direction === 'in' &&
      r.type === 'accept' &&
      r.replyTo === offer.envelopeId &&
      r.termsHash === offer.termsHash &&
      r.createdAt <= offer.terms.validUntil,
  );
}

/** A `reject` whose sender also sent the offer it answers: a withdraw (04 §3.4 "Withdraw"). */
export function withdrawOf(
  n: Negotiation | undefined,
  offer: TermsRecord,
): TermsRecord | undefined {
  return (n?.records ?? []).find(
    (r) =>
      r.type === 'reject' &&
      r.direction === offer.direction &&
      r.replyTo === offer.envelopeId &&
      r.termsHash === offer.termsHash,
  );
}

/** This side's own `reject` of the contact's offer (a Decline). */
export function ownDeclineOf(
  n: Negotiation | undefined,
  offer: TermsRecord,
): TermsRecord | undefined {
  return (n?.records ?? []).find(
    (r) =>
      r.type === 'reject' &&
      r.direction === 'out' &&
      offer.direction === 'in' &&
      r.replyTo === offer.envelopeId &&
      r.termsHash === offer.termsHash,
  );
}

/** The contact's `reject` of this side's offer (their Decline). */
export function theirDeclineOf(
  n: Negotiation | undefined,
  offer: TermsRecord,
): TermsRecord | undefined {
  return (n?.records ?? []).find(
    (r) =>
      r.type === 'reject' &&
      r.direction === 'in' &&
      offer.direction === 'out' &&
      r.replyTo === offer.envelopeId &&
      r.termsHash === offer.termsHash,
  );
}

/**
 * The approved `recordWhenAccepted` scopes whose envelope part sent `offerEnvelopeId` (this agent's
 * statement asks on that offer). Inside a store transaction.
 */
function deferredScopesTx(tx: StoreTx, offerEnvelopeId: string): string[] {
  const out: string[] = [];
  for (const p of tx.select('commitment_parts', { part: 'envelope', item_ref: offerEnvelopeId })) {
    const row = tx.get('approvals', { approval_id: p.approval_id });
    if (scopeHead(row?.scope_json ?? null)?.recordWhenAccepted === true) out.push(p.approval_id);
  }
  return out;
}

/**
 * Void rules 7 and 8 on the offerer's side (04 §3.4.2), inside the transaction that stores the
 * withdraw, the contact's Decline or a newer version: the deferred Record part of every statement
 * ask on `offers` is voided while it is `unclaimed`. `locked` offers (a valid accept already stored)
 * keep it. Rule 7 (a withdraw) also voids every other unclaimed part of those scopes.
 */
export function voidDeferredRecordsTx(
  tx: StoreTx,
  offers: readonly { readonly envelopeId: string; readonly locked: boolean }[],
  reason: 'superseded' | 'void',
  now: number,
  withdraw = false,
): number {
  let n = 0;
  for (const offer of offers) {
    if (offer.locked) continue;
    for (const approvalId of deferredScopesTx(tx, offer.envelopeId)) {
      n += tx.update(
        'commitment_parts',
        withdraw
          ? { approval_id: approvalId, state: 'unclaimed' }
          : { approval_id: approvalId, part: 'record', state: 'unclaimed' },
        { state: 'void', void_reason: reason, updated_at: now },
      );
    }
  }
  return n;
}

/**
 * Void rule 7 on the receiver's side (04 §3.4.2), inside the transaction that stores the offerer's
 * withdraw (or, with `receiptOnly`, a newer version from the offerer): every scope that answers
 * `offerEnvelopeId` loses its unused parts. A pending request becomes void. Before this agent's
 * `accept` ran, every unclaimed part is void (TERMS_WITHDRAWN); after it, only the unused receipt
 * part (3), and only when `voidReceipt` (the offer had no record when the accept was sent).
 */
export function voidAnsweringScopesTx(
  tx: StoreTx,
  offerEnvelopeId: string,
  voidReceipt: boolean,
  now: number,
  receiptOnly = false,
): number {
  let n = 0;
  for (const row of tx.select('approvals', { answers_envelope_id: offerEnvelopeId })) {
    const head = scopeHead(row.scope_json);
    if (head?.decision !== 'accept') continue;
    const sent =
      tx.count('commitment_parts', {
        approval_id: row.approval_id,
        part: 'envelope',
        state: { in: ['claimed', 'done'] },
      }) > 0;
    // A receipt-only scope (its accept ran under an earlier scope) counts as sent.
    const receiptScope =
      tx.count('commitment_parts', { approval_id: row.approval_id, part: 'envelope' }) === 0;
    const acceptRan = sent || receiptScope;
    if (!acceptRan && !receiptOnly) {
      if (row.status === 'pending') {
        tx.update(
          'approvals',
          { approval_id: row.approval_id, status: 'pending' },
          { status: 'void', decided_at: now },
        );
      }
      n += tx.update(
        'commitment_parts',
        { approval_id: row.approval_id, state: 'unclaimed' },
        { state: 'void', void_reason: 'void', updated_at: now },
      );
      continue;
    }
    if (acceptRan && voidReceipt) {
      n += tx.update(
        'commitment_parts',
        { approval_id: row.approval_id, part: 'receipt', state: 'unclaimed' },
        { state: 'void', void_reason: 'void', updated_at: now },
      );
    }
  }
  return n;
}

/**
 * A Decline is final for a statement (04 §3.4 "A decline is final"): inside the transaction that
 * stores this side's `reject`, every scope that answers the offer and whose accept has not run is
 * void (a pending request too).
 */
export function voidOnDeclineTx(tx: StoreTx, offerEnvelopeId: string, now: number): number {
  return voidAnsweringScopesTx(tx, offerEnvelopeId, false, now);
}

/** How many statement asks wait for this owner: per contact, and in all (04 §3.4 "Caps"). */
export function pendingAsksTx(
  tx: StoreTx,
  contactId: string,
): { readonly contact: number; readonly total: number } {
  let contact = 0;
  let total = 0;
  for (const row of tx.select('approvals', { status: 'pending' })) {
    const head = scopeHead(row.scope_json);
    if (head?.recordWhenAccepted !== true) continue;
    total += 1;
    if (head.counterparty?.agentId === contactId) contact += 1;
  }
  return { contact, total };
}
