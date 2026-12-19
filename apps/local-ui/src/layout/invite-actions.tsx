// BETA-060-DESIGN (owner; DESIGN.md rule 2): the one invite pair. "Invite someone" (primary), then
// "Have an invite link?" (secondary): the same words, order and look on every page that offers them.
// Put it in a PageHeader's `actions`. A page that opens the screens in place (People) passes its own
// handlers; the links still work without them (a new tab, a modified click).
import { ButtonLink } from '@4thtech-io/ui';
import type { MouseEvent, ReactElement } from 'react';
import { HAVE_LINK_PATH, INVITE_PATH } from '../nav.js';
import { SHELL_STRINGS as S } from '../strings.js';

export interface InviteActionsProps {
  readonly onInvite?: (() => void) | undefined;
  readonly onHaveLink?: (() => void) | undefined;
}

function inPlace(run: (() => void) | undefined) {
  if (run === undefined) return {};
  return {
    onClick: (event: MouseEvent<HTMLAnchorElement>): void => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      run();
    },
  };
}

export function InviteActions({ onInvite, onHaveLink }: InviteActionsProps): ReactElement {
  return (
    <>
      <ButtonLink variant="primary" icon="user-plus" href={INVITE_PATH} {...inPlace(onInvite)}>
        {S.inviteSomeone}
      </ButtonLink>
      <ButtonLink href={HAVE_LINK_PATH} {...inPlace(onHaveLink)}>
        {S.haveInviteLink}
      </ButtonLink>
    </>
  );
}
