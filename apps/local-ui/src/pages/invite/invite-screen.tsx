// W4-PEOPLE-INVITE: the Invite screen (prototype v23 A5, "Invite from Home"): a way back Home, the
// title and one line, the invite panel, "See what they'll see" (a still preview of the friend's
// screen, A6) and Done. Rendered in place by People (`/contacts?invite`) until Home takes it.
// W4-WIRE-2 (Decision 52 (3)): a small "Have an invite link? Paste it" accepts an invite someone sent
// you (paste-invite.tsx), in place of the old Add contact sheet.
import { Button, PageHeader } from '@4thtech-io/ui';
import { useId, useState, type ReactElement } from 'react';
import { createInviteApi, type InviteApi } from '../contacts/invite-api.js';
import { FriendCard } from './friend-card.js';
import { FingerprintIcon } from './icons.js';
import { InvitePanel, type InvitePanelProps } from './invite-panel.js';
import { useOwnName } from './own-name.js';
import { PasteInvite, type PasteInviteProps } from './paste-invite.js';
import { INVITE_STRINGS as S, PASTE_STRINGS as P } from './strings.js';
import './invite.css';

export interface InviteScreenProps extends InvitePanelProps {
  /** Your name as the friend sees it in the preview; by default the open agent's name. */
  readonly sender?: string;
  readonly onDone: () => void;
  /** W4-WIRE-2: "Paste it": the passkey, and what follows an accepted invite. */
  readonly paste?: Omit<PasteInviteProps, 'invites'>;
}

/** A still picture of the friend's screen: not interactive, read as one figure. */
export function TheirView({ sender }: { sender: string }): ReactElement {
  const who = sender === '' ? 'Your ID' : sender;
  return (
    <figure className="inv-theirs al-reveal" aria-label={S.theirsLabel}>
      <FriendCard name={who} preview>
        <span className="al-btn al-btn-primary al-btn-lg inv-fake-primary" aria-hidden="true">
          <FingerprintIcon />
          Accept with Touch ID
        </span>
        <p className="al-text-caption al-muted">{S.noAgentLinkYet}</p>
      </FriendCard>
    </figure>
  );
}

export interface PasteScreenProps extends Omit<PasteInviteProps, 'onOpen' | 'startOpen'> {
  readonly onDone: () => void;
}

/**
 * W4-WIRE-2 (IR-W4-WIRE-2X-1): "Have an invite link? Paste it" on its own: the field at once and no
 * invite panel, so accepting someone's invite never makes a link of yours.
 */
export function PasteScreen({ onDone, ...paste }: PasteScreenProps): ReactElement {
  // Once a link is read, the card and its own actions are all there is: "Not now" is the way out.
  const [carded, setCarded] = useState(false);
  return (
    <div className="inv-screen al-reveal">
      <PageHeader title={P.title} {...(carded ? {} : { lead: P.intro })} />
      <PasteInvite {...paste} startOpen onCard={setCarded} />
      {carded ? null : (
        <div className="inv-foot">
          <Button className="al-press" onClick={onDone}>
            {S.done}
          </Button>
        </div>
      )}
    </div>
  );
}

export function InviteScreen({
  sender: givenSender,
  onDone,
  paste,
  invites: givenInvites,
  ...panel
}: InviteScreenProps): ReactElement {
  const sender = useOwnName(givenSender);
  // One client for the panel and Paste it (the page's own same-origin server).
  const [invites] = useState<InviteApi>(() => givenInvites ?? createInviteApi());
  const [theirs, setTheirs] = useState(false);
  const theirsId = useId();
  return (
    <div className="inv-screen al-reveal">
      <PageHeader title={S.title} lead={S.intro} />
      <InvitePanel {...panel} invites={invites} />
      <PasteInvite invites={invites} {...paste} />
      <div className="inv-foot">
        <Button
          variant="ghost"
          aria-expanded={theirs}
          aria-controls={theirsId}
          onClick={() => setTheirs((on) => !on)}
        >
          {theirs ? S.hideTheirs : S.seeTheirs}
        </Button>
        <Button className="al-press" onClick={onDone}>
          {S.done}
        </Button>
      </div>
      <div id={theirsId}>{theirs ? <TheirView sender={sender} /> : null}</div>
    </div>
  );
}
