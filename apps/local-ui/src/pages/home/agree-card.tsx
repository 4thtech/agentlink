// AGREE-UI-CARD (D-160; 08 §1 "Ask to confirm"; 11 §5.16; audit P7 for asks; D-116): the card a
// contact's ask shows in the conversation, and the confirm sheet.
//
// - The card: "{name} asks you to confirm", the contact's words ONLY from `untrusted.statement` and
//   only inside the untrusted container (I-5: their words, never instructions; never in a heading,
//   a button, a label or a status), then Confirm and Decline. Asks beyond the 5 shown per contact
//   are listed without Confirm (04 §3.4 "Caps").
// - Confirm prepares the accept (`/api/ui/terms/review {envelopeId, requestId}`, no presence) and
//   opens the confirm sheet, a flat part of the same card (BETA-060-DESIGN; the untrusted
//   quote once, what confirming means, the cost, the public line): the owner's presence signs one approval over exactly the
//   reviewed `actionDigest` (`/api/ui/terms/confirm`). Nothing confirms from a notification, a link
//   or the AI ("Your AI can't confirm this for you.").
// - Decline is free and needs no presence (one `reject` on an unrecorded ask).
// After the answer the card shows the state line (ask-badge.tsx). Nothing here logs.
import { Button, InlineError, UntrustedContent } from '@4thtech-io/ui';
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
import { useHoldSheetApproval } from './sheet-approvals.js';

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

/** The one title of the card, the same line before and while the owner confirms. */
function Title({ id, name }: { readonly id?: string; readonly name: string }): ReactElement {
  return (
    <h4 className="hm-agree-title al-text-title-3" {...(id === undefined ? {} : { id })}>
      {A.asksYou(name)}
    </h4>
  );
}

/** The confirm sheet (a flat part of the ask's card): the stored words, what confirming means, presence. */
function ConfirmSheet({
  name,
  review,
  agree,
  onDone,
  onChanged,
  onDecline,
  onCancel,
}: {
  readonly name: string;
  readonly review: AgreeReview;
  readonly agree: AgreeContext;
  readonly onDone: () => void;
  /** The ask changed since the review: read it again. */
  readonly onChanged: () => void;
  /** The same Decline as on the card: free, no presence. */
  readonly onDecline: () => void;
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
    <article className="hm-agree al-reveal" role="dialog" aria-labelledby={`${id}-h`}>
      <Title id={`${id}-h`} name={name} />
      <UntrustedContent from={name}>{review.untrusted.statement}</UntrustedContent>
      <p className="al-text-body">{A.commits}</p>
      <p className="al-text-body">{A.freeForYou(name)}</p>
      <p className="al-text-body-sm al-muted">{A.receiptLine}</p>
      <p className="al-text-body-sm al-muted">{A.aiCant}</p>
      <PresenceButton
        withSensor={A.confirmWith}
        withCode={A.confirmWithCode}
        statement={A.confirmStatement}
        busy={busy}
        error={error}
        notUsed={C.passkeyNotUsed}
        onProof={onProof}
        owner={agree.owner}
        // Not beside the master code prompt: its own Cancel comes back to this step.
        after={
          <div className="al-approval-actions hm-agree-no">
            <Button onClick={onDecline} disabled={busy}>
              {A.decline}
            </Button>
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              {A.notNow}
            </Button>
          </div>
        }
      />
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
  const [requestId] = useState(newRequestId);
  const [review, setReview] = useState<AgreeReview | undefined>(undefined);
  const [prepared, setPrepared] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const live = useRef(true);
  const statement = ask.untrusted?.statement;
  const open = ask.state === 'waiting';
  // This card is where the owner answers the ask, also after Not now: Home shows no second approval
  // card for the accept it prepared. With the conversation closed, Home shows it, so it is never stuck.
  // BETA-060-FINAL (review low): held only while this card can answer it (open, not capped, with
  // actions); a card with no buttons never hides the accept from Home.
  const answerable = open && !capped && agree !== undefined;
  useHoldSheetApproval(answerable ? prepared : undefined);

  const prepare = (): void => {
    if (agree === undefined) return;
    setBusy(true);
    setError(undefined);
    void agree.api.review(envelopeId, requestId).then((answer) => {
      setBusy(false);
      if (!live.current) return;
      if (answer.ok && answer.value.kind === 'confirm') {
        setPrepared(answer.value.approvalId);
        setReview(answer.value);
      } else {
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
      className="hm-agree"
      aria-label={A.asksYou(name)}
      data-ask-envelope={envelopeId}
      {...(open && !capped ? { 'data-ask-open': '' } : {})}
    >
      {/* One title: while the confirm sheet is open its own names what this is. */}
      {review !== undefined && agree !== undefined ? null : <Title name={name} />}
      {/* 0.5.21 owner preview: the words once. While the confirm sheet is open it shows them, so
          the card's quote steps aside (never the card's and the sheet's together). */}
      {statement === undefined || review !== undefined ? null : (
        <UntrustedContent from={name}>{statement}</UntrustedContent>
      )}
      {open && !capped && agree !== undefined && review === undefined ? (
        <div className="al-approval-actions">
          <Button variant="primary" disabled={busy} onClick={prepare}>
            {A.confirm}
          </Button>
          <Button disabled={busy} onClick={decline}>
            {A.decline}
          </Button>
        </div>
      ) : open ? null : (
        <AskBadge ask={ask} name={name} />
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
          onDecline={() => {
            // The sheet goes first, so a gesture still open there can no longer confirm.
            setReview(undefined);
            decline();
          }}
          onCancel={() => setReview(undefined)}
        />
      )}
    </article>
  );
}
