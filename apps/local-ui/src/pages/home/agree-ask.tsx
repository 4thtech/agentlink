// AGREE-UI-ASK (D-160; 08 §1 "Ask to confirm"; 11 §5.16; D-116): Ask to confirm on your own
// message, the composer's "Ask to confirm…", the ask sheet, and the asker's Waiting / Change /
// Withdraw / Ask again line.
//
// One gesture per side: the sheet prepares the ask (`/api/ui/terms/ask` or `/change`, no presence,
// nothing approved), shows the exact stored statement (only from `untrusted.statement`) once, in the
// own-words frame "Your ask" only when you typed it here (compose, change); in message mode the text is
// a message your AI sent and keeps the untrusted frame (post-final L1) (0.5.21 owner preview: the owner's own ask is never framed as "their
// words"; the text stays plain React text, I-5; an ask your AI prepared keeps the untrusted frame on
// its Approvals card), the price (formatUsd: "$0.10") and the §5.6 lines; then
// the paid-action confirmation sheet (`{flow: "proof", approvalId}`, pay-confirm) is the only place
// it is approved, with presence; then `send {approvalId}` runs it. Discard, or leaving the sheet
// without sending, cancels the prepared ask (`/api/ui/terms/cancel`), so an abandoned ask never
// counts against the per-contact cap. That includes an ask approved in the confirmation sheet whose
// send failed (Wave C audit C3): no approved request is left for an identical AI call to use. Withdraw needs no presence (D-160). Built from the designed
// parts (Button, the own message bubble, StatusChip); the sheet follows the delete sheet's layout.
// AGREE-CREDITS: an ask that needs credits on a test network waits while the server's free test
// credits claim lands ("Getting free test credits…"), then goes on (agree-api withFreeCredits).
import { Button, InlineError, ProgressBar, UntrustedContent, formatUsd } from '@4thtech-io/ui';
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { notify } from '../../notices/index.js';
import { PayConfirm } from '../../pay-confirm/index.js';
import type { SheetOptions } from '../approvals/card.js';
import type { OwnerClient } from '../contacts/owner.js';
import { withFreeCredits, type AgreeApi, type AgreeReview } from './agree-api.js';
import { AGREE_STRINGS as A } from './agree-strings.js';
import { canAskAgain, newRequestId, statementFits, type AskInfo } from './agree-state.js';
import { AskBadge } from './ask-badge.js';
import { ADD_PROOF_STRINGS as P } from './strings.js';
import { useHoldSheetApproval } from './sheet-approvals.js';
import { useSheetFocus } from './sheet-focus.js';
import '../history/history.css';

/** What the conversation hands the ask and confirm parts (absent: a removed connection). */
export interface AgreeContext {
  readonly contactId: string;
  /** Who wrote your messages, as the conversation names it ("Your AI", "You (Claude Code)"). */
  readonly ours: string;
  readonly api: AgreeApi;
  /** Reads the passkey this browser can use (the presence button). */
  readonly owner: OwnerClient;
  /** The paid-action confirmation sheet; tests pass a stand-in. */
  readonly renderPay?: (
    approvalId: string,
    onDone: () => void,
    onClose: () => void,
  ) => ReactElement;
  readonly sheet?: SheetOptions;
  /** Something changed: read the conversation again. */
  readonly onChanged: () => void;
}

export type AskMode =
  | { readonly kind: 'message'; readonly messageId: string }
  | { readonly kind: 'compose'; readonly statement?: string }
  | { readonly kind: 'change'; readonly envelopeId: string; readonly statement: string };

type Phase =
  | { readonly kind: 'compose' }
  | { readonly kind: 'preparing' }
  /** AGREE-CREDITS: free test credits were just claimed; waiting for them (then prepare or send). */
  | { readonly kind: 'credits'; readonly review?: AgreeReview }
  | { readonly kind: 'review'; readonly review: AgreeReview }
  | { readonly kind: 'paying'; readonly review: AgreeReview }
  | { readonly kind: 'sending'; readonly review: AgreeReview }
  | { readonly kind: 'unsent'; readonly review: AgreeReview; readonly error: string }
  | { readonly kind: 'failed'; readonly error: string };

function errorWords(error: string, waiting?: number, freeCredits?: 'added' | 'paused'): string {
  switch (error) {
    case 'statement_invalid':
      return A.tooLong;
    case 'ask_limit':
      return waiting === undefined ? A.limitOwner : A.limit(waiting);
    case 'needs_credits':
      return freeCredits === 'paused' ? A.creditsPaused : A.needsCredits;
    default:
      return A.failed;
  }
}

export function defaultPay(sheet: SheetOptions | undefined) {
  return (approvalId: string, onDone: () => void, onClose: () => void): ReactElement => (
    <PayConfirm
      {...(sheet?.payConfirm === undefined ? {} : { client: sheet.payConfirm })}
      {...(sheet?.platform === undefined ? {} : { platform: sheet.platform })}
      {...(sheet?.reducedMotion === undefined ? {} : { reducedMotion: sheet.reducedMotion })}
      input={{ flow: 'proof', approvalId }}
      onDone={onDone}
      onClose={onClose}
    />
  );
}

/** The owner's own ask, in the own-words frame (the own message bubble; plain React text). */
export function OwnAsk({ statement }: { readonly statement: string }): ReactElement {
  return (
    <figure className="hm-own-ask" aria-label={A.yourAsk}>
      <figcaption className="hm-msg-who">{A.yourAsk}</figcaption>
      <div className="hm-bubble">{statement}</div>
    </figure>
  );
}

/** The ask sheet: prepare, review, approve in the confirmation sheet, send. */
export function AskSheet({
  name,
  agree,
  mode,
  onClose,
}: {
  readonly name: string;
  readonly agree: AgreeContext;
  readonly mode: AskMode;
  readonly onClose: () => void;
}): ReactElement {
  const titleId = useId();
  const fieldId = useId();
  const [requestId] = useState(newRequestId);
  const [text, setText] = useState(mode.kind === 'message' ? '' : (mode.statement ?? ''));
  const [phase, setPhase] = useState<Phase>(
    mode.kind === 'message' ? { kind: 'preparing' } : { kind: 'compose' },
  );
  const sheetRef = useSheetFocus(phase.kind);
  // A prepared ask that was not sent is cancelled when the sheet goes (Discard or unmount).
  const prepared = useRef<string | undefined>(undefined);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      const id = prepared.current;
      prepared.current = undefined;
      if (id !== undefined) void agree.api.cancel(id);
    };
  }, [agree.api]);

  const prepare = (statement?: string): void => {
    setPhase({ kind: 'preparing' });
    const call = () =>
      mode.kind === 'message'
        ? agree.api.ask({ contactId: agree.contactId, messageId: mode.messageId }, requestId)
        : mode.kind === 'change'
          ? agree.api.change(mode.envelopeId, statement ?? '', requestId)
          : agree.api.ask({ contactId: agree.contactId, statement: statement ?? '' }, requestId);
    void withFreeCredits(
      call,
      () => {
        if (live.current) setPhase({ kind: 'credits' });
      },
      () => live.current,
    ).then((answer) => {
      if (!live.current) {
        if (answer.ok) void agree.api.cancel(answer.value.approvalId);
        return;
      }
      if (!answer.ok) {
        setPhase({
          kind: 'failed',
          error: errorWords(answer.error, answer.waiting, answer.freeCredits),
        });
        return;
      }
      prepared.current = answer.value.approvalId;
      setPhase({ kind: 'review', review: answer.value });
    });
  };

  useEffect(() => {
    if (mode.kind === 'message') prepare();
    // Once per sheet: the request ID makes a retry the same ask.
  }, []);

  const send = (review: AgreeReview): void => {
    setPhase({ kind: 'sending', review });
    void withFreeCredits(
      () => agree.api.send(review.approvalId),
      () => {
        if (live.current) setPhase({ kind: 'credits', review });
      },
      () => live.current,
    ).then((answer) => {
      if (!live.current) return;
      if (!answer.ok) {
        setPhase({
          kind: 'unsent',
          review,
          error: errorWords(answer.error, undefined, answer.freeCredits),
        });
        return;
      }
      prepared.current = undefined;
      notify({ text: A.sent(name), tone: 'success' });
      agree.onChanged();
      onClose();
    });
  };

  const discard = (): void => {
    const id = prepared.current;
    prepared.current = undefined;
    if (id === undefined) {
      onClose();
      return;
    }
    void agree.api.cancel(id).then(() => {
      notify({ text: A.discarded });
    });
    onClose();
  };

  const renderPay = agree.renderPay ?? defaultPay(agree.sheet);
  const fits = statementFits(text);
  const review =
    phase.kind === 'review' ||
    phase.kind === 'paying' ||
    phase.kind === 'sending' ||
    phase.kind === 'unsent' ||
    phase.kind === 'credits'
      ? phase.review
      : undefined;
  // The sheet owns its prepared ask: Home shows no second approval card for it.
  useHoldSheetApproval(review?.approvalId);
  const waitingWords =
    phase.kind === 'credits' ? A.gettingCredits : phase.kind === 'sending' ? A.sending : undefined;

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="hs-sheet hm-ask-sheet al-reveal"
    >
      <h3 id={titleId} className="al-text-h3">
        {mode.kind === 'change' ? A.changeTitle : A.sheetTitle}
      </h3>
      {phase.kind === 'compose' ? (
        <>
          <label htmlFor={fieldId} className="hs-field al-text-body-sm">
            <span>{A.statementLabel}</span>
            <textarea
              id={fieldId}
              className="al-input"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {text !== '' && !fits ? (
            <InlineError>{A.tooLong}</InlineError>
          ) : (
            <p className="al-text-caption al-muted">{A.composeHint}</p>
          )}
          <div className="hs-actions">
            <Button disabled={!fits} onClick={() => prepare(text)}>
              {A.continue}
            </Button>
            <Button variant="ghost" size="sm" onClick={onClose}>
              {A.cancel}
            </Button>
          </div>
        </>
      ) : null}
      {phase.kind === 'preparing' || (phase.kind === 'credits' && review === undefined) ? (
        <ProgressBar
          indeterminate
          label={phase.kind === 'credits' ? A.gettingCredits : A.preparing}
        />
      ) : null}
      {phase.kind === 'failed' ? (
        <>
          <InlineError>{phase.error}</InlineError>
          <div className="hs-actions">
            {mode.kind === 'message' ? null : (
              <Button variant="ghost" size="sm" onClick={() => setPhase({ kind: 'compose' })}>
                {A.change}
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={onClose}>
              {A.cancel}
            </Button>
          </div>
        </>
      ) : null}
      {review === undefined ? null : (
        <>
          {mode.kind === 'message' ? (
            // The text is a message your AI sent: the untrusted frame (I-5).
            <UntrustedContent from={agree.ours} kind="offer">
              {review.untrusted.statement}
            </UntrustedContent>
          ) : (
            <OwnAsk statement={review.untrusted.statement} />
          )}
          <p className="al-text-body">
            {A.sheetLine(name, review.feeUsd === undefined ? undefined : formatUsd(review.feeUsd))}
          </p>
          <p className="al-text-body-sm">{A.notCharged}</p>
          <p className="al-text-caption al-muted">{A.publicLine}</p>
          <p className="al-text-caption al-muted">{A.publicSecond(name)}</p>
          {phase.kind === 'unsent' ? <InlineError>{phase.error}</InlineError> : null}
          {waitingWords !== undefined ? (
            <ProgressBar indeterminate label={waitingWords} />
          ) : (
            <div className="hs-actions">
              <Button
                disabled={phase.kind === 'paying'}
                onClick={() =>
                  phase.kind === 'unsent' ? send(review) : setPhase({ kind: 'paying', review })
                }
              >
                {A.continue}
              </Button>
              {/* Wave C audit C3: also after a failed send; the approved, unsent ask is voided. */}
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

/** "Ask to confirm" on one of your own messages. */
export function AskButton({
  messageId,
  name,
  agree,
}: {
  readonly messageId: string;
  readonly name: string;
  readonly agree: AgreeContext;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon="commitment"
        className="hm-ask-action"
        title={P.askHelper(name)}
        aria-label={A.askLabel(name)}
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {A.askAction}
      </Button>
      {open ? (
        <AskSheet
          name={name}
          agree={agree}
          mode={{ kind: 'message', messageId }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** The composer's "Ask to confirm…": new words, one line. */
export function ComposerAsk({
  name,
  agree,
}: {
  readonly name: string;
  readonly agree: AgreeContext;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <div className="hm-ask-composer">
      {open ? (
        <AskSheet
          name={name}
          agree={agree}
          mode={{ kind: 'compose' }}
          onClose={() => setOpen(false)}
        />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          icon="commitment"
          title={P.askHelper(name)}
          onClick={() => setOpen(true)}
        >
          {A.askComposer}
        </Button>
      )}
    </div>
  );
}

/** The asker's line under an ask: its state, and Change / Withdraw / Ask again. */
export function AskStatus({
  envelopeId,
  ask,
  name,
  text,
  agree,
}: {
  readonly envelopeId: string;
  readonly ask: AskInfo;
  readonly name: string;
  /** Your own words of this ask, for Change and Ask again. */
  readonly text: string;
  readonly agree?: AgreeContext | undefined;
}): ReactElement {
  const [sheet, setSheet] = useState<AskMode | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const words = ask.untrusted?.statement ?? text;
  const withdraw = (): void => {
    if (agree === undefined) return;
    setBusy(true);
    setError(undefined);
    void agree.api.withdraw(envelopeId).then((answer) => {
      setBusy(false);
      if (answer.ok) agree.onChanged();
      else setError(A.failed);
    });
  };
  return (
    <div className="hm-ask-line">
      <div className="hm-msg-actions hm-f">
        <AskBadge ask={ask} name={name} />
        {agree === undefined || sheet !== undefined ? null : ask.state === 'waiting' ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => setSheet({ kind: 'change', envelopeId, statement: words })}
            >
              {A.change}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={withdraw}>
              {A.withdraw}
            </Button>
          </>
        ) : canAskAgain(ask) && statementFits(words) ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSheet({ kind: 'compose', statement: words })}
          >
            {A.askAgain}
          </Button>
        ) : null}
      </div>
      {error === undefined ? null : <InlineError>{error}</InlineError>}
      {agree === undefined || sheet === undefined ? null : (
        <AskSheet name={name} agree={agree} mode={sheet} onClose={() => setSheet(undefined)} />
      )}
    </div>
  );
}
