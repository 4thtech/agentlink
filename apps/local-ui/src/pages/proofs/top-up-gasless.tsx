// Add credits with Base USDC (M3-4b-t-T4-d; 11 §5, §6.7; b11 §19.6, §23 tracker; D-116: the same
// panel and three-step tracker as Add credits, nothing new drawn). At $0 the credits card shows
// the same QR code, Copy account and privacy note inline (owner decision, 4 Dec).
//
// "Send test USDC to this account [Copy]" → "Arrived · $20.00" → [Add $20.00 to your credits] →
// the existing confirm screen (Touch ID or master code) → "Adding to your credits…" → "Added to
// credits" only when the credits balance rose (never on the relay's word, I-3).
// Owner questions Q3 and Q6 are kept in top-up-gasless-api.ts (BASE_TOPUP_QUESTIONS), not decided.
import { Button, CopyButton } from '@4thtech-io/ui';
import type { ReactElement } from 'react';
import { BASE_TOPUP_QUESTIONS } from './top-up-gasless-api.js';
import type { GaslessReady } from './top-up.js';
import { AddCreditsTrack, type Funds, type Move, type Track } from './top-up.js';
import { QrCode } from './qr.js';
import { PROOFS_STRINGS as S, atATime, microsOf, sendLeast, usdOfMicros } from './strings.js';

const { leastUsd, mostUsd } = BASE_TOPUP_QUESTIONS.amount;

/** Step 2 once funds arrived: the one button, or why there is none (all from the server's read). */
function arrivedBody(
  net: GaslessReady,
): (funds: Funds, onAdd: (move: Move) => void) => ReactElement {
  return (funds, onAdd) => {
    const addable = microsOf(funds.addable.usd);
    const received = microsOf(funds.received);
    const limited = funds.limitLeftThisHour === 0;
    if (funds.belowMinimum === true || addable === 0n) {
      // The server's own figure when it sent one; the fixed $5.00 least otherwise.
      const need =
        funds.stillNeeded === undefined
          ? microsOf(leastUsd) - received
          : microsOf(funds.stillNeeded.usd);
      return (
        <p className="pf-step-note al-text-caption al-muted">
          {need > 0n ? sendLeast(usdOfMicros(need)) : S.stepWaitingHint}
        </p>
      );
    }
    return (
      <>
        {limited ? (
          <p className="pf-step-note al-text-caption al-muted">{S.baseLimit}</p>
        ) : (
          <Button
            variant="primary"
            onClick={() =>
              onAdd({
                kind: 'deposit',
                money: funds.addable,
                net: { ...net, ...funds } as GaslessReady,
              })
            }
          >
            {`Add ${funds.addable.usd} to your credits`}
          </Button>
        )}
        {(funds.capped ?? (received > addable && addable >= microsOf(mostUsd))) ? (
          <p className="pf-step-note al-text-caption al-muted">
            {atATime(funds.maximum?.usd ?? mostUsd)}
          </p>
        ) : null}
      </>
    );
  };
}

export function AddBasePanel({
  net,
  track: s,
  hidden,
  onTurn,
  onCheckAgain,
}: {
  readonly net: GaslessReady | Extract<import('./data.js').GaslessNetwork, { available: false }>;
  readonly track: Track | undefined;
  readonly hidden: boolean;
  readonly onTurn: (move: Move) => void;
  readonly onCheckAgain: () => void;
}): ReactElement {
  return (
    <section className="al-credits pf-topup" aria-label={S.addCreditsTitle}>
      <h2 className="al-text-title-3">{S.addCreditsTitle}</h2>
      <p className="al-text-body-sm">{S.baseIntro}</p>
      <p className="al-text-body-sm">{S.baseRange}</p>
      <div className="pf-details" role="group" aria-label={S.detailsLabel}>
        <QrCode value={net.address} label={S.qrLabel} exposeValue />
        <div className="al-text-caption al-muted">{S.addressLabel}</div>
        <div className="pf-address-row">
          <code className="pf-address al-text-code">{net.address}</code>
          <CopyButton
            text={net.address}
            variant="secondary"
            label={S.copyAddress}
            copiedLabel={S.copied}
            failedLabel={S.copyFailed}
          />
        </div>
      </div>
      <p className="al-text-caption al-muted">{S.privacy}</p>
      {s === undefined || !net.available ? null : (
        <AddCreditsTrack
          s={s}
          hidden={hidden}
          onAdd={onTurn}
          onCheckAgain={onCheckAgain}
          onShowDetails={() => undefined}
          arrivedBody={arrivedBody(net)}
        />
      )}
    </section>
  );
}
