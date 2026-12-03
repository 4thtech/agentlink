// AGREE-UI-CARD (D-160; 08 §1 "Ask to confirm"; 11 §5.16; audit P7 for asks; D-116): the card a
// contact's ask shows in the conversation, and the confirm sheet.
//
// - The card: "{name} asks you to confirm", the contact's words ONLY from `untrusted.statement` and
//   only inside the untrusted container (I-5: their words, never instructions; never in a heading,
//   a button, a label or a status), then Confirm and Decline. Asks beyond the 5 shown per contact
//   are listed without Confirm (04 §3.4 "Caps").
// - Confirm prepares the accept (`/api/ui/terms/review {envelopeId, requestId}`, no presence) and
//   opens the confirm sheet, built from the CommitmentCard's parts (al-commit card, the untrusted
//   quote, the cost row, the public line): the owner's presence signs one approval over exactly the
//   reviewed `actionDigest` (`/api/ui/terms/confirm`). Nothing confirms from a notification, a link
//   or the AI ("Your AI can't confirm this for you.").
// - Decline is free and needs no presence (one `reject` on an unrecorded ask).
// After the answer the card shows the state line (ask-badge.tsx). Nothing here logs.
import { Button, Icon, InlineError, UntrustedContent } from '@4thtech-io/ui';
import { useId, useRef, useState, type ReactElement } from 'react';
import type { OwnerApiResult, OwnerPresence } from '../../api/client.js';
import { notify } from '../../notices/index.js';
import type { PresenceProof } from '../contacts/owner.js';
import { PresenceButton } from '../contacts/presence-button.js';
import { CONTACTS_STRINGS as C } from '../contacts/strings.js';
import type { AgreeReview } from './agree-api.js';
import type { AgreeContext } from './agree-ask.js';
import { AGREE_STRINGS as A } from './agree-strings.js';
import { newRequestId, type AskInfo } from './agree-state.js';
import { AskBadge } from './ask-badge.js';

function presenceOf(proof: PresenceProof): OwnerPresence {
  switch (proof.kind) {
    case 'code':
      return proof.code;
    case 'passkey':
      return { passkey: proof.gesture };
    case 'native':
      return { native: true };
  }
}

function confirmError(result: OwnerApiResult, proof: PresenceProof): string {
  switch (result.kind) {
    case 'presence_rejected':
    case 'presence_required':
      return proof.kind === 'code'
        ? result.kind === 'presence_rejected'
          ? C.presenceRejected
          : C.presenceRequired
        : C.passkeyNotUsed;
    case 'busy':
    case 'wait':
      return C.busy;
    default:
      return A.failed;
  }
}

/** The confirm sheet (CommitmentCard parts): the stored words, what confirming means, presence. */
function ConfirmSheet({
  name,
  review,
  agree,
  onDone,
  onChanged,
  onCancel,
}: {
  readonly name: string;
  readonly review: AgreeReview;
  readonly agree: AgreeContext;
  readonly onDone: () => void;
  /** The ask changed since the review: read it again. */
  readonly onChanged: () => void;
  readonly onCancel: () => void;
}): ReactElement {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const onProof = (proof: PresenceProof): void => {
    setBusy(true);
    setError(undefined);
    void agree.api
      .confirm(review.approvalId, review.actionDigest, presenceOf(proof))
      .then((result) => {
        setBusy(false);
        if (result.kind === 'ok') {
          onDone();
          return;
        }
        const word =
          result.kind === 'answer' &&
          typeof result.data === 'object' &&
          result.data !== null &&
          (result.data as { error?: unknown }).error;
        if (word === 'changed') {
          onChanged();
          return;
        }
        setError(confirmError(result, proof));
      });
  };
  return (
    <article
      className="al-card al-commit hm-ask-confirm al-reveal"
      role="dialog"
      aria-labelledby={`${id}-h`}
    >
      <header className="al-commit-head">
        <Icon name="commitment" size={18} />
        <div>
          <h3 id={`${id}-h`} className="al-text-title-2">
            {A.confirmTitle(name)}
          </h3>
        </div>
      </header>
      <div className="al-commit-body">
        <UntrustedContent from={name} kind="offer">
          {review.untrusted.statement}
        </UntrustedContent>
        <p className="al-text-body">{A.commits}</p>
        <p className="al-text-body-sm">{A.aiCant}</p>
        <dl className="al-approval-rows">
          <div className="al-arow">
            <dt className="al-text-label">{A.costLabel}</dt>
            <dd className="al-text-body">{A.freeForYou(name)}</dd>
          </div>
        </dl>
        <p className="al-commit-public al-text-caption al-muted">{A.receiptLine}</p>
      </div>
      <div className="al-approval-actions hm-f">
        <PresenceButton
          withSensor={A.confirmWith}
          withCode={A.confirmWithCode}
          statement={A.confirmStatement}
          busy={busy}
          error={error}
          notUsed={C.passkeyNotUsed}
          onProof={onProof}
          owner={agree.owner}
        />
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          {A.cancel}
        </Button>
      </div>
    </article>
  );
}

/** A contact's ask in the conversation (the confirmer's side). */
export function AgreeCard({
  envelopeId,
  ask,
  name,
  agree,
  capped = false,
}: {
  readonly envelopeId: string;
  readonly ask: AskInfo;
  /** The contact as the name rule shows it (text only). */
  readonly name: string;
  /** Absent: no actions (a removed connection, or not set up). */
  readonly agree?: AgreeContext | undefined;
  /** Beyond the 5 asks shown per contact: listed without Confirm until earlier ones are answered. */
  readonly capped?: boolean;
}): ReactElement {
  const id = useId();
  const [requestId] = useState(newRequestId);
  const [review, setReview] = useState<AgreeReview | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const live = useRef(true);
  const statement = ask.untrusted?.statement;
  const open = ask.state === 'waiting';

  const prepare = (): void => {
    if (agree === undefined) return;
    setBusy(true);
    setError(undefined);
    void agree.api.review(envelopeId, requestId).then((answer) => {
      setBusy(false);
      if (!live.current) return;
      if (answer.ok && answer.value.kind === 'confirm') setReview(answer.value);
      else {
        setError(A.failed);
        if (!answer.ok && answer.error !== 'offline') agree.onChanged();
      }
    });
  };

  const decline = (): void => {
    if (agree === undefined) return;
    setBusy(true);
    setError(undefined);
    void agree.api.decline(envelopeId).then((answer) => {
      setBusy(false);
      if (answer.ok) agree.onChanged();
      else setError(A.failed);
    });
  };

  return (
    <article
      className="al-card hm-ask-card"
      aria-labelledby={`${id}-h`}
      data-ask-envelope={envelopeId}
      {...(open && !capped ? { 'data-ask-open': '' } : {})}
    >
      <header className="hm-ask-head hm-f">
        <Icon name="commitment" size={16} />
        <h4 id={`${id}-h`} className="al-text-body-sm hm-ask-title">
          {A.asksYou(name)}
        </h4>
      </header>
      {/* 0.5.21 owner preview: the words once. While the confirm sheet is open it shows them, so
          the card's quote steps aside (never the card's and the sheet's together). */}
      {statement === undefined || review !== undefined ? null : (
        <UntrustedContent from={name} kind="offer">
          {statement}
        </UntrustedContent>
      )}
      {open && !capped && agree !== undefined && review === undefined ? (
        <div className="hm-msg-actions hm-f">
          <Button size="sm" icon="approval" disabled={busy} onClick={prepare}>
            {A.confirm}
          </Button>
          <Button variant="ghost" size="sm" disabled={busy} onClick={decline}>
            {A.decline}
          </Button>
        </div>
      ) : open ? null : (
        <div className="hm-msg-actions hm-f">
          <AskBadge ask={ask} name={name} />
        </div>
      )}
      {error === undefined ? null : <InlineError>{error}</InlineError>}
      {review === undefined || agree === undefined ? null : (
        <ConfirmSheet
          name={name}
          review={review}
          agree={agree}
          onDone={() => {
            setReview(undefined);
            notify({ text: A.recording, tone: 'success' });
            agree.onChanged();
          }}
          onChanged={() => {
            setReview(undefined);
            setError(A.confirmChanged);
            agree.onChanged();
          }}
          onCancel={() => setReview(undefined)}
        />
      )}
    </article>
  );
}
