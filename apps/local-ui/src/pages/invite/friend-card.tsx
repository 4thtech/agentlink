// BETA-060-W2-PEOPLE: the one "someone invites you" card, used by the pasted invite, the opened
// invite link (join) and the preview of what a friend sees. One flat card, each fact said once:
// who invites you, what the two AIs can then do, that the name is only what they say, and (below a
// hairline) the owner's confirm step with the statement of what Touch ID signs. Presentation only:
// the name is React text under the name rule (I-5); nothing here signs or sends.
import { Card, StatusChip } from '@4thtech-io/ui';
import type { ReactElement, ReactNode, Ref } from 'react';
import { INVITE_STRINGS as S, invitesYou, letterOf } from './strings.js';
import './invite.css';

export interface FriendCardProps {
  /** The inviter's name (name-rule output). */
  readonly name: string;
  /** "Works until 23 Dec", and the ID it is for. */
  readonly detail?: string;
  /** The heading is the page's h1 (the opened link) or a section's h2. */
  readonly headingLevel?: 1 | 2;
  readonly headingRef?: Ref<HTMLHeadingElement>;
  readonly label?: string;
  /** A note that must be read before the confirm step (a re-pair). */
  readonly notice?: ReactNode;
  /** What Touch ID signs, as one sentence above the confirm step (not with the master-code prompt). */
  readonly statement?: string;
  /** The confirm step: buttons, the master-code prompt, progress and errors. */
  readonly children?: ReactNode;
  readonly preview?: boolean;
}

export function FriendCard({
  name,
  detail,
  headingLevel = 2,
  headingRef,
  label,
  notice,
  statement,
  children,
  preview = false,
}: FriendCardProps): ReactElement {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <Card {...(label === undefined ? { label: S.theirsLabel } : { label })} className="inv-friend">
      <div className="inv-stack">
        <div className="inv-friend-head">
          <span
            className={`inv-avatar ${preview ? 'inv-avatar--me' : 'inv-avatar--them'}`}
            aria-hidden="true"
          >
            {letterOf(name)}
          </span>
          <div className="inv-friend-text">
            <Heading
              className="al-text-title-2"
              tabIndex={headingRef === undefined ? undefined : -1}
              ref={headingRef}
            >
              {invitesYou(name)}
            </Heading>
            <p className="inv-friend-facts al-text-body-sm al-muted">
              <StatusChip tone="neutral" icon="identity-selfdeclared">
                {S.nameBySender}
              </StatusChip>
              {detail === undefined ? null : <span>{detail}</span>}
            </p>
          </div>
        </div>
        <p className="al-text-body">{S.acceptBody(name)}</p>
        {notice}
        {children === undefined ? null : (
          <div className="inv-friend-confirm">
            {statement === undefined ? null : <p className="al-text-body">{statement}</p>}
            {children}
          </div>
        )}
      </div>
    </Card>
  );
}
