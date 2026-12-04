// Fable 0.5.21 L1 (D-160; 08 §1 "Ask to confirm"): an ask the owner approved that the app could not
// send never lingers silently. In place on its card, and in a list on Approvals, it offers
// "Try again" (`POST /api/ui/terms/send`: core uses the owner's one approval once, I-4) and
// "Discard" (`POST /api/ui/terms/cancel`: voids an approved ask while nothing was sent). Neither
// needs presence: the owner already approved the ask, and Discard only takes authority away.
// IDs and the contact's shown name only, never the asked text (I-5).
import { Button, Surface } from '@4thtech-io/ui';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { ApprovalsClient, UnsentAsk } from './client.js';
import { Statuses } from './card.js';
import { APPROVAL_STRINGS as S, fmt } from './strings.js';

export type UnsentOutcome = 'sent' | 'discarded';

/** Try again and Discard for one approved, unsent ask; `onSettled` once it is sent or discarded. */
export function UnsentAskActions({
  approvalId,
  client,
  onSettled,
}: {
  readonly approvalId: string;
  readonly client: ApprovalsClient;
  readonly onSettled?: (outcome: UnsentOutcome) => void;
}): ReactElement {
  const [lines, setLines] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const flight = useRef(false);
  const say = (text: string): void => setLines((l) => [...l, text]);
  const run = async (step: () => Promise<void>): Promise<void> => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    try {
      await step();
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  const retry = (): Promise<void> =>
    run(async () => {
      if (client.sendAsk === undefined) return;
      if ((await client.sendAsk(approvalId)) === 'sent') {
        setDone(true);
        say(S.askSentNow);
        onSettled?.('sent');
      } else {
        say(S.askStillNotSent);
      }
    });
  const discard = (): Promise<void> =>
    run(async () => {
      if (client.dismissAsk === undefined) return;
      const a = await client.dismissAsk(approvalId);
      if (a === 'cancelled' || a === 'not_pending') {
        setDone(true);
        say(a === 'cancelled' ? S.askDiscarded : S.dismissGone);
        onSettled?.('discarded');
      } else {
        say(S.dismissFailed);
      }
    });
  return (
    <div className="al-unsent-actions" data-unsent={approvalId}>
      {done ? null : (
        <div className="al-actions">
          {client.sendAsk === undefined ? null : (
            <Button variant="primary" size="lg" disabled={busy} onClick={() => void retry()}>
              {S.tryAgain}
            </Button>
          )}
          {client.dismissAsk === undefined ? null : (
            <Button variant="ghost" size="lg" disabled={busy} onClick={() => void discard()}>
              {S.discard}
            </Button>
          )}
        </div>
      )}
      <Statuses lines={lines} />
    </div>
  );
}

/**
 * The approved asks the app could not send (`POST /api/ui/terms/unsent`), each with Try again and
 * Discard. Nothing is drawn while there are none, or when the client cannot list them.
 */
export function UnsentAsks({
  client,
  round = 0,
  onChanged,
}: {
  readonly client: ApprovalsClient;
  /** Read the list again whenever this changes. */
  readonly round?: number;
  readonly onChanged?: () => void;
}): ReactElement | null {
  const [asks, setAsks] = useState<readonly UnsentAsk[]>([]);
  useEffect(() => {
    let live = true;
    if (client.unsentAsks === undefined) return undefined;
    void client.unsentAsks().then((answer) => {
      if (live && answer.kind === 'ok') setAsks(answer.asks);
    });
    return () => {
      live = false;
    };
  }, [client, round]);
  if (asks.length === 0) return null;
  return (
    <section className="al-unsent" aria-label={S.unsentTitle}>
      <h2 className="al-section-title">{S.unsentTitle}</h2>
      {asks.map((a) => (
        <Surface as="div" level={1} key={a.approvalId} className="al-approval al-unsent-row">
          <p className="al-text-body">
            {a.name === null ? S.unsentRowNoName : fmt(S.unsentRow, { name: a.name })}
          </p>
          <UnsentAskActions
            approvalId={a.approvalId}
            client={client}
            onSettled={() => onChanged?.()}
          />
        </Surface>
      ))}
    </section>
  );
}
