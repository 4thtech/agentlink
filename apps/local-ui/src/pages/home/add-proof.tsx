// PROOF-ADD-OWN-b (S2; 06 §2.4, 04 §2.5.3, 11 §5.6, b11 §19; D-116): "Add proof" on your own sent
// messages. The sheet shows what is public and the optional "Ask {name} to confirm delivery"
// (nothing is prepared yet), then prepares the proof (`/api/ui/proofs/add`, no presence, nothing
// approved), shows the cost, the purpose and where it is paid from, and only the paid-action
// confirmation sheet (`{flow: "proof", approvalId}`, Touch ID) approves it; then `send` runs it.
// Closing the sheet after it was prepared cancels it. While it records the message shows the
// Recording badge; the next read of the conversation shows Recorded. Built from designed parts
// only (Button, ProofBadge, InlineError, ProgressBar); the sheet follows the Ask sheet's layout.
// Message text is never shown, sent or put in a label here (I-5).
import { Button, InlineError, ProgressBar, ProofBadge, formatUsd } from '@4thtech-io/ui';
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { notify } from '../../notices/index.js';
import type { SheetOptions } from '../approvals/card.js';
import type { AddProofApi, AddProofReview } from './add-proof-api.js';
import { defaultPay } from './agree-ask.js';
import { AGREE_STRINGS as A } from './agree-strings.js';
import { newRequestId } from './agree-state.js';
import { useHoldSheetApproval } from './sheet-approvals.js';
import { useSheetFocus } from './sheet-focus.js';
import { ADD_PROOF_STRINGS as P } from './strings.js';
import '../history/history.css';

/**
 * Open owner questions (plan-0522 §5). Kept in one place; NOT decided. Q1: when the rules say
 * Proofs: Never, the action is unavailable with a link to Rules (recommended; option 2 would let
 * the owner's Touch ID override). Q2: always the Touch ID pay sheet (recommended; option 2 would
 * skip it inside the AI's limits).
 */
export const ADD_PROOF_OWNER_QUESTIONS = Object.freeze({
  q1: 'unavailable-with-rules-link',
  q2: 'always-pay-sheet',
});

export const RULES_HREF = '/settings/rules';
export const CREDITS_HREF = '/settings/proofs';

/** What the conversation hands the Add proof parts (absent: a removed connection). */
export interface AddProofContext {
  readonly contactId: string;
  readonly api: AddProofApi;
  /** The proof fee in dollars ("0.10") from the app's price; absent when not known. */
  readonly feeUsd?: string | undefined;
  /** Q1: the rules say Proofs: Never. */
  readonly proofsOff?: boolean | undefined;
  readonly renderPay?: (
    approvalId: string,
    onDone: () => void,
    onClose: () => void,
  ) => ReactElement;
  readonly sheet?: SheetOptions | undefined;
  /** Messages that are being recorded now (shared by every Add proof button of the conversation). */
  readonly recording?: ReadonlySet<string> | undefined;
  readonly markRecording?: ((envelopeId: string) => void) | undefined;
  /** Something changed: read the conversation again. */
  readonly onChanged: () => void;
}

type Phase =
  | { readonly kind: 'choose' }
  | { readonly kind: 'preparing' }
  | { readonly kind: 'review'; readonly review: AddProofReview }
  | { readonly kind: 'paying'; readonly review: AddProofReview }
  | { readonly kind: 'sending'; readonly review: AddProofReview }
  | {
      readonly kind: 'unsent';
      readonly review: AddProofReview;
      readonly code: string;
      readonly error: string;
    }
  | { readonly kind: 'failed'; readonly error: string };

function errorWords(error: string): string {
  switch (error) {
    case 'needs_credits':
      return P.needsCredits;
    case 'already_recorded':
      return P.alreadyRecorded;
    case 'proofs_off':
      return P.proofsOff;
    default:
      return P.failed;
  }
}

const priceOf = (fee: string | undefined): string | undefined =>
  fee === undefined ? undefined : formatUsd(fee);

/** The Add proof sheet. */
export function AddProofSheet({
  name,
  envelopeId,
  ctx,
  onClose,
  onRecording,
}: {
  readonly name: string;
  readonly envelopeId: string;
  readonly ctx: AddProofContext;
  readonly onClose: () => void;
  readonly onRecording: () => void;
}): ReactElement {
  const titleId = useId();
  const boxId = useId();
  const [requestId] = useState(newRequestId);
  const [receipt, setReceipt] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const sheetRef = useSheetFocus(phase.kind);
  const prepared = useRef<string | undefined>(undefined);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      const id = prepared.current;
      prepared.current = undefined;
      if (id !== undefined) void ctx.api.cancel(id);
    };
  }, [ctx.api]);

  const prepare = (): void => {
    setPhase({ kind: 'preparing' });
    void ctx.api.add(envelopeId, requestId, receipt).then((answer) => {
      if (!live.current) {
        if (answer.ok) void ctx.api.cancel(answer.value.approvalId);
        return;
      }
      if (!answer.ok) {
        setPhase({ kind: 'failed', error: errorWords(answer.error) });
        return;
      }
      prepared.current = answer.value.approvalId;
      setPhase({ kind: 'review', review: answer.value });
    });
  };

  const send = (review: AddProofReview): void => {
    // Approved and on its way: leaving now must not cancel it.
    prepared.current = undefined;
    setPhase({ kind: 'sending', review });
    void ctx.api.send(review.approvalId).then((answer) => {
      if (!live.current) return;
      if (!answer.ok) {
        prepared.current = review.approvalId;
        setPhase({
          kind: 'unsent',
          review,
          code: answer.error,
          error: errorWords(answer.error),
        });
        return;
      }
      onRecording();
      ctx.onChanged();
      onClose();
    });
  };

  const discard = (): void => {
    const id = prepared.current;
    prepared.current = undefined;
    if (id !== undefined) {
      void ctx.api.cancel(id).then(() => {
        notify({ text: P.discarded });
      });
    }
    onClose();
  };

  const review =
    phase.kind === 'review' ||
    phase.kind === 'paying' ||
    phase.kind === 'sending' ||
    phase.kind === 'unsent'
      ? phase.review
      : undefined;
  // The sheet owns its prepared request: Home shows no second approval card for it.
  useHoldSheetApproval(review?.approvalId);
  const price = priceOf(review?.feeUsd ?? ctx.feeUsd);
  const renderPay = ctx.renderPay ?? defaultPay(ctx.sheet);

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="hs-sheet hm-ask-sheet al-reveal"
    >
      <h3 id={titleId} className="al-text-h3">
        {P.title}
      </h3>
      {phase.kind === 'choose' ? (
        <>
          <p className="al-text-body">{P.helper(price)}</p>
          {price === undefined ? null : <p className="al-text-body-sm">{P.recordLine(price)}</p>}
          <p className="al-text-caption al-muted">{A.publicLine}</p>
          <label htmlFor={boxId} className="hs-field al-text-body-sm">
            <input
              id={boxId}
              type="checkbox"
              checked={receipt}
              onChange={(e) => setReceipt(e.target.checked)}
            />{' '}
            <span>{P.askDelivery(name)}</span>
          </label>
          <div className="hs-actions">
            <Button onClick={prepare}>{P.continue}</Button>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {A.cancel}
            </Button>
          </div>
        </>
      ) : null}
      {phase.kind === 'preparing' ? <ProgressBar indeterminate label={P.preparing} /> : null}
      {phase.kind === 'failed' ? (
        <>
          <InlineError>{phase.error}</InlineError>
          <div className="hs-actions">
            {phase.error === P.needsCredits ? (
              <a className="al-btn al-btn-secondary al-btn-sm" href={CREDITS_HREF}>
                {P.addCredits}
              </a>
            ) : null}
            {phase.error === P.proofsOff ? (
              <a className="al-btn al-btn-secondary al-btn-sm" href={RULES_HREF}>
                {P.openRules}
              </a>
            ) : null}
            <Button variant="ghost" size="sm" onClick={onClose}>
              {A.cancel}
            </Button>
          </div>
        </>
      ) : null}
      {review === undefined ? null : (
        <>
          <p className="al-text-body">{price === undefined ? P.record : P.recordLine(price)}</p>
          <p className="al-text-body-sm">{P.forLine(name)}</p>
          <p className="al-text-body-sm">{P.paidFrom}</p>
          <p className="al-text-caption al-muted">{A.publicLine}</p>
          {phase.kind === 'unsent' ? <InlineError>{phase.error}</InlineError> : null}
          {phase.kind === 'sending' ? (
            <ProgressBar indeterminate label={P.recording} />
          ) : (
            <div className="hs-actions">
              <Button
                disabled={phase.kind === 'paying'}
                onClick={() =>
                  phase.kind === 'unsent' && phase.code !== 'not_approved'
                    ? send(review)
                    : setPhase({ kind: 'paying', review })
                }
              >
                {P.record}
              </Button>
              <Button variant="ghost" size="sm" onClick={discard}>
                {A.discard}
              </Button>
            </div>
          )}
          {phase.kind === 'paying'
            ? renderPay(
                review.approvalId,
                () => send(review),
                () => setPhase((p) => (p.kind === 'paying' ? { kind: 'review', review } : p)),
              )
            : null}
        </>
      )}
    </div>
  );
}

/**
 * "Add proof" for one own sent message: a visible secondary button (or, in the details line, a
 * small one in place of "None"); while it records, the Recording badge. Rules say Never: the
 * action is unavailable, with a link to Rules (Q1).
 */
export function AddProofAction({
  envelopeId,
  name,
  ctx,
  inDetails = false,
}: {
  readonly envelopeId: string;
  readonly name: string;
  readonly ctx: AddProofContext;
  readonly inDetails?: boolean;
}): ReactElement | null {
  const [open, setOpen] = useState(false);
  const [localRecording, setLocalRecording] = useState(false);
  const recording = localRecording || ctx.recording?.has(envelopeId) === true;
  if (recording) return <ProofBadge state="recording" />;
  if (ctx.proofsOff === true) {
    if (inDetails) return null;
    return (
      <span className="hm-f al-text-body-sm al-muted">
        {P.proofsOff}{' '}
        <a className="al-btn al-btn-secondary al-btn-sm" href={RULES_HREF}>
          {P.openRules}
        </a>
      </span>
    );
  }
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon="proof-seal"
        title={P.helper(priceOf(ctx.feeUsd))}
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {P.action}
      </Button>
      {open ? (
        <AddProofSheet
          name={name}
          envelopeId={envelopeId}
          ctx={ctx}
          onClose={() => setOpen(false)}
          onRecording={() => {
            setLocalRecording(true);
            ctx.markRecording?.(envelopeId);
          }}
        />
      ) : null}
    </>
  );
}
