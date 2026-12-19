// W4-WIRE-2 (owner Decision 52 (3)): "Have an invite link? Paste it", the Invite screen's small
// secondary way to accept an invite someone sent you. It replaces the old Add contact sheet.
//
// - The pasted text is untrusted (I-5). Only the AgentLink invite forms go on: the short link
//   `https://agentlink.4thtech.io/i#2.<43>` and the long link `https://agentlink.4thtech.io/i#<payload>`
//   (alone, without `https://`, or inside the message the inviter's app wrote). Anything else is
//   refused here, with no request. Nothing is ever navigated to or opened: the link goes only to this
//   same-origin server, through the existing accept path (`POST /api/ui/invites/check`, then the
//   owner route `POST /api/ui/invites/accept`), which resolves short links and keeps its SSRF rules.
// - Checked: the friend's card (as the join screen draws it), "{name} invites you to connect your
//   AIs", the short ID tag and the date it works until, and one Accept with Touch ID (or
//   the master code). The inviter's name is React text under the name rule; the link is never in an
//   attribute, the address, the title, a log or an error.
// - Accepted: the page shows the Connected moment once the new contact arrives (People).
import {
  Banner,
  Button,
  InlineError,
  ProgressBar,
  TextArea,
  formatContactName,
} from '@4thtech-io/ui';
import { useEffect, useId, useState, type FormEvent, type ReactElement } from 'react';
import type {
  AcceptOutcome,
  CheckOutcome,
  CheckedInvite,
  InviteApi,
  InviteRefusal,
} from '../contacts/invite-api.js';
import { passkeyProof, type PasskeyInfo, type PresenceProof } from '../contacts/owner.js';
import { usePresenceFlight } from '../contacts/presence-flight.js';
import { PresencePrompt } from '../contacts/presence-prompt.js';
import { CONTACTS_STRINGS as C, waitSeconds } from '../contacts/strings.js';
import { UseCodeInstead } from '../first-run/backup-code.js';
import { detectPlatform } from '../first-run/passkey.js';
import type { Platform } from '../first-run/strings.js';
import { JOIN_STRINGS as J } from '../join/strings.js';
import { FriendCard } from './friend-card.js';
import { FingerprintIcon } from './icons.js';
import { ClipboardOffer } from './paste-entry.js';
import { FEEDBACK_STRINGS as F, INVITE_STRINGS as S, PASTE_STRINGS as P } from './strings.js';

export { inviteLinkOf } from './invite-link-of.js';
import { inviteLinkOf } from './invite-link-of.js';

const REFUSED: Readonly<Record<InviteRefusal, string>> = {
  expired: P.expired,
  own: P.own,
  damaged: P.damaged,
  cant_use: P.cantUse,
  unavailable: P.unavailable,
};
/** BETA-060-BUGS: the next step under the sentence; `unavailable` already says it. */
const NEXT: Readonly<Record<InviteRefusal, string | undefined>> = {
  expired: P.askForNew,
  own: P.ownNext,
  damaged: P.askForNew,
  cant_use: P.askForNew,
  unavailable: undefined,
};

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export interface PasteInviteProps {
  readonly invites: InviteApi;
  /** The owner's passkey on this computer; without one, Accept asks for the master code. */
  readonly passkey?: PasskeyInfo | undefined;
  /** The passkey gesture. Default: passkeyProof. */
  readonly gesture?: (info: PasskeyInfo) => Promise<PresenceProof | undefined>;
  readonly platform?: Platform;
  /**
   * The invite was accepted; `name` is the name-rule output. The page follows the pairing.
   * W5-INVITE-FEEDBACK: `sent` is false while the accept could not leave this computer yet, and
   * `again` marks a re-pair with an existing contact.
   */
  readonly onConnected?: (
    name: string,
    info: { readonly sent: boolean; readonly again: boolean },
  ) => void;
  /**
   * W6-ACCEPT-CONNECTED: the accept is about to be sent. Over the real relays its request waits for
   * the relays while the inviter already answers, so the page notes what it knew before the accept.
   */
  readonly onAccepting?: () => void;
  /** W6-ACCEPT-CONNECTED: the accept that onAccepting announced did not start a pairing. */
  readonly onAcceptFailed?: () => void;
  /**
   * IR-W4-WIRE-2X-1: "Paste it" hands over to the page's own paste screen (one that makes no invite
   * of yours) instead of opening the field here.
   */
  readonly onOpen?: () => void;
  /** The field shows at once (the paste screen). */
  readonly startOpen?: boolean;
  /** True while the read invite's card is on screen (the paste screen then shows only the card). */
  readonly onCard?: (shown: boolean) => void;
}

type Phase =
  | { readonly k: 'closed' }
  | { readonly k: 'form' }
  | { readonly k: 'checking' }
  | { readonly k: 'who'; readonly invite: CheckedInvite; readonly code: boolean }
  | { readonly k: 'refused'; readonly why: InviteRefusal };

export function PasteInvite({
  invites,
  passkey,
  gesture = passkeyProof,
  platform: givenPlatform,
  onConnected,
  onAccepting,
  onAcceptFailed,
  onOpen,
  startOpen = false,
  onCard,
}: PasteInviteProps): ReactElement {
  const regionId = useId();
  const [platform] = useState<Platform>(() => givenPlatform ?? detectPlatform());
  const [phase, setPhase] = useState<Phase>({ k: startOpen ? 'form' : 'closed' });
  const [text, setText] = useState('');
  // The link the check answered for: the one Accept sends (never another text typed since).
  const [link, setLink] = useState('');
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // REL051-UF3 (R1-UI-06): a double click on Accept asks for the sensor once.
  const flight = usePresenceFlight(busy);
  const held = busy || flight.asking;
  const open = phase.k !== 'closed';
  const carded = phase.k === 'who';
  useEffect(() => {
    onCard?.(carded);
  }, [carded, onCard]);

  const restart = (): void => {
    setText('');
    setLink('');
    setMessage(undefined);
    setPhase({ k: 'form' });
  };

  const check = (event: FormEvent): void => {
    event.preventDefault();
    if (phase.k === 'checking') return;
    const found = inviteLinkOf(text.trim());
    if (found === undefined) {
      setMessage(P.notLink);
      return;
    }
    setMessage(undefined);
    setPhase({ k: 'checking' });
    // BETA-060-BUGS: a check that breaks is an answer too; "Checking" never stays for good.
    const checked = invites.check(found).catch((): CheckOutcome => ({ kind: 'failed' }));
    void checked.then((outcome) => {
      if (outcome.kind === 'ok') {
        setLink(found);
        setPhase({ k: 'who', invite: outcome.invite, code: false });
        return;
      }
      if (outcome.kind === 'refused') {
        setPhase({ k: 'refused', why: outcome.why });
        return;
      }
      setPhase({ k: 'form' });
      setMessage(
        outcome.kind === 'try_again' || outcome.kind === 'failed'
          ? P.busy
          : outcome.kind === 'paused'
            ? P.paused
            : outcome.kind === 'not_set_up'
              ? S.notSetUp
              : outcome.kind === 'session_expired'
                ? S.sessionExpired
                : P.offline,
      );
    });
  };

  const send = (invite: CheckedInvite, proof: PresenceProof): void => {
    if (busy) return;
    const shown = formatContactName({ name: invite.name, fingerprint: invite.fingerprint }).text;
    setBusy(true);
    setMessage(undefined);
    onAccepting?.();
    const accepted = invites.accept(link, proof).catch((): AcceptOutcome => ({ kind: 'failed' }));
    void accepted.then((outcome) => {
      setBusy(false);
      if (outcome.kind === 'pending') {
        // The pasted text goes once the invite is used.
        setText('');
        setLink('');
        setPhase({ k: 'closed' });
        onConnected?.(shown, { sent: outcome.sent !== false, again: outcome.again === true });
        return;
      }
      // W6-ACCEPT-CONNECTED: every answer but `pending` ends the accept that onAccepting began.
      onAcceptFailed?.();
      if (outcome.kind === 'presence_rejected') return setMessage(C.presenceRejected);
      if (outcome.kind === 'presence_required') return setMessage(C.presenceRequired);
      if (outcome.kind === 'wait') return setMessage(waitSeconds(outcome.seconds));
      if (outcome.kind === 'busy') return setMessage(C.busy);
      if (outcome.kind === 'try_again') return setMessage(P.acceptBusy);
      if (outcome.kind === 'refused') {
        setPhase({ k: 'refused', why: outcome.why });
        return;
      }
      setPhase({ k: 'form' });
      setMessage(
        outcome.kind === 'offline'
          ? P.offline
          : outcome.kind === 'paused'
            ? P.paused
            : outcome.kind === 'session_expired'
              ? S.sessionExpired
              : outcome.kind === 'not_set_up'
                ? S.notSetUp
                : outcome.kind === 'not_applied'
                  ? C.notApplied
                  : P.notConnected,
      );
    });
  };

  const accept = (invite: CheckedInvite): void => {
    if (busy) return;
    setMessage(undefined);
    if (passkey === undefined) {
      setPhase({ k: 'who', invite, code: true });
      return;
    }
    if (!flight.start()) return;
    void gesture(passkey)
      .catch(() => undefined)
      .then((proof) => {
        flight.done();
        // Touch ID cancelled: the card stays and nothing is sent.
        if (proof === undefined) setMessage(J.notAccepted);
        else send(invite, proof);
      });
  };

  let body: ReactElement | null = null;
  if (phase.k === 'form' || phase.k === 'checking') {
    body = (
      <form className="inv-paste-form al-reveal" onSubmit={check}>
        {/* A textarea: its value is never mirrored into an attribute. */}
        <TextArea
          label={P.label}
          hint={P.hint}
          name="invite-link"
          rows={3}
          autoComplete="off"
          spellCheck={false}
          value={text}
          readOnly={phase.k === 'checking'}
          onChange={(e) => setText(e.currentTarget.value)}
        />
        <div className="inv-paste-actions">
          <Button
            type="submit"
            variant="primary"
            className="al-press"
            disabled={text.trim() === '' || phase.k === 'checking'}
          >
            {P.go}
          </Button>
        </div>
        {phase.k === 'checking' ? <ProgressBar label={P.checking} indeterminate /> : null}
        {message === undefined ? null : <InlineError>{message}</InlineError>}
        {phase.k === 'checking' ? null : (
          <ClipboardOffer
            onFound={(found) => {
              setMessage(undefined);
              setText(found);
            }}
          />
        )}
      </form>
    );
  } else if (phase.k === 'refused') {
    body = (
      <div className="inv-paste-form al-reveal">
        <InlineError>{REFUSED[phase.why]}</InlineError>
        {NEXT[phase.why] === undefined ? null : (
          <p className="al-text-body-sm al-muted inv-paste-note">{NEXT[phase.why]}</p>
        )}
        <div className="inv-paste-actions">
          <Button variant="ghost" onClick={restart}>
            {P.another}
          </Button>
        </div>
      </div>
    );
  } else if (phase.k === 'who') {
    const { invite } = phase;
    const shown = formatContactName({ name: invite.name, fingerprint: invite.fingerprint }).text;
    const until = DAY.format(new Date(invite.expiresAt));
    body = (
      <FriendCard
        name={shown}
        detail={J.worksUntil(until)}
        label={J.regionLabel}
        notice={
          invite.already === undefined ? null : (
            // W5-INVITE-FEEDBACK (04 §2.9): a re-pair, said before Touch ID.
            <Banner tone="info" title={F.already(invite.already.name)}>
              {F.againResets}
            </Banner>
          )
        }
      >
        {phase.code ? (
          <PresencePrompt
            summary={J.statement(shown, invite.fingerprint, P.thisAgent)}
            passkey={passkey}
            codeFirst={passkey !== undefined}
            busy={busy}
            error={message}
            onSubmit={(proof) => send(invite, proof)}
            onCancel={() => setPhase({ k: 'who', invite, code: false })}
          />
        ) : (
          <>
            <div className="inv-actions">
              <Button
                variant="primary"
                size="lg"
                className="al-press"
                disabled={held}
                onClick={() => accept(invite)}
              >
                <span className="inv-btn-in">
                  {passkey === undefined ? null : <FingerprintIcon />}
                  {passkey === undefined ? J.acceptWithCode : J.acceptWith(platform)}
                </span>
              </Button>
              {/* FB-8: the master code is always a way to confirm, also with a passkey here. */}
              {passkey === undefined ? null : (
                <UseCodeInstead
                  disabled={held}
                  onClick={() => {
                    setMessage(undefined);
                    setPhase({ k: 'who', invite, code: true });
                  }}
                />
              )}
              <Button variant="ghost" disabled={held} onClick={restart}>
                {S.notNow}
              </Button>
            </div>
            {busy ? <ProgressBar label={P.connecting(shown)} indeterminate /> : null}
            {message === undefined ? null : <InlineError>{message}</InlineError>}
          </>
        )}
      </FriendCard>
    );
  }

  return (
    <div className="inv-paste">
      {/* Once the field is open the opener goes: it would only look like a live control. */}
      {open ? null : (
        <div>
          <Button
            aria-expanded={false}
            aria-controls={regionId}
            onClick={() => (onOpen !== undefined ? onOpen() : restart())}
          >
            {P.open}
          </Button>
        </div>
      )}
      <div id={regionId}>{body}</div>
    </div>
  );
}
