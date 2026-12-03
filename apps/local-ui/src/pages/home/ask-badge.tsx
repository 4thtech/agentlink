// PROOF-BADGES (audit P2, P9; 11 §5.16; b11 §17.2): the state of one ask as designed parts only:
// a StatusChip with the 11 §5.16 words, and for `agreed` the StatusChip "Agreed" with the ProofBadge
// (proof seal colour, never the success colour). "Agreed · Proof recorded" shows only when the state
// says agreed (the confirmer's ACCEPTED receipt is known, 04 §3.4.2). Never the statement (I-5).
import { ProofBadge, StatusChip, type Status } from '@4thtech-io/ui';
import type { ReactElement } from 'react';
import { AGREE_STRINGS as A } from './agree-strings.js';
import { askWord, type AskInfo, type AskTone } from './agree-state.js';

const CHIP: Readonly<Record<Exclude<AskTone, 'agreed'>, Status>> = {
  waiting: 'waiting-to-post',
  recording: 'recording',
  done: 'accepted',
  warning: 'flagged',
  neutral: 'expired',
};

export function AskBadge({
  ask,
  name,
}: {
  readonly ask: AskInfo;
  /** The contact as the name rule shows it (text only). */
  readonly name: string;
}): ReactElement {
  const word = askWord(ask, name);
  if (word.tone === 'agreed') {
    return (
      <span className="hm-ask-state hm-f" data-ask-state={ask.state}>
        <StatusChip status="accepted">{A.agreed}</StatusChip>
        <ProofBadge state="recorded" />
      </span>
    );
  }
  return (
    <span className="hm-ask-state hm-f" data-ask-state={ask.state}>
      <StatusChip status={CHIP[word.tone]}>{word.text}</StatusChip>
    </span>
  );
}

/** PROOF-BADGES: a message with a recorded proof (the proof seal, no time known here). */
export function MessageProof(): ReactElement {
  return <ProofBadge state="recorded" />;
}
