// NET-PICK (D-160 (12); 11 §5.1; AD-2): "Proof network" under "Under the hood" (Advanced), the only
// place a network is chosen. "Automatic (recommended)" first, then the supported test networks. The
// choice is `proofs.defaultChain`, saved through the signed-rules route: a review, then one owner
// step with the owner's presence (the same gate as every other rules change). The page never signs.
import { Banner, Card, InlineError, Segmented, Sheet, Skeleton } from '@4thtech-io/ui';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { createApiClient, type ApiClient, type OwnerPresence } from '../../../api/client.js';
import { OwnerButton, gateMessage } from '../../agents/owner-gate.js';
import { createOwnerClient, type OwnerClient, type PresenceProof } from '../../contacts/owner.js';
import { WARNING_TEXT } from '../../rules/warnings.js';
import {
  CHOICES,
  RULES_PATH,
  parseProofNetwork,
  parseReview,
  patchOf,
  reviewPath,
  type NetworkChoice,
  type ProofNetworkRead,
} from './data.js';
import { notify } from '../../../notices/index.js';
import { PROOF_NETWORK_STRINGS as S } from './strings.js';

export interface ProofNetworkProps {
  readonly client?: ApiClient;
  readonly owner?: OwnerClient;
}

const defaultClient = createApiClient();
const defaultOwner = createOwnerClient();

const presenceOf = (proof: PresenceProof): OwnerPresence =>
  proof.kind === 'code'
    ? proof.code
    : proof.kind === 'passkey'
      ? { passkey: proof.gesture }
      : { native: true };

type Read = { readonly kind: 'loading' } | ProofNetworkRead;

export function ProofNetwork({
  client = defaultClient,
  owner = defaultOwner,
}: ProofNetworkProps): ReactElement {
  const [read, setRead] = useState<Read>({ kind: 'loading' });
  const [pending, setPending] = useState<NetworkChoice | undefined>(undefined);
  const [review, setReview] = useState<
    { readonly id: string; readonly codes: readonly string[] } | undefined
  >(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [done, setDone] = useState(false);
  const sent = useRef(false);
  const live = useRef(true);

  const load = useCallback(async (): Promise<void> => {
    const res = await client.get(RULES_PATH);
    if (!live.current) return;
    setRead(res.kind === 'ok' ? parseProofNetwork(res.data) : { kind: 'unavailable' });
  }, [client]);

  useEffect(() => {
    live.current = true;
    void load();
    return () => {
      live.current = false;
    };
  }, [load]);

  // NET-LINK: arriving from Proofs & credits (`#proof-network`), bring the picker into view.
  useEffect(() => {
    if (read.kind === 'ok' && location.hash === '#proof-network') {
      document.getElementById('proof-network')?.scrollIntoView?.({ block: 'start' });
    }
  }, [read.kind]);

  const close = (): void => {
    setPending(undefined);
    setReview(undefined);
    setError(undefined);
    sent.current = false;
  };

  const choose = async (next: NetworkChoice | 'custom'): Promise<void> => {
    if (read.kind !== 'ok' || next === read.choice || next === 'custom') return;
    setDone(false);
    setError(undefined);
    setPending(next);
    setReview(undefined);
    const res = await client.get(reviewPath(read.version, patchOf(next)));
    if (!live.current) return;
    const parsed = res.kind === 'ok' ? parseReview(res.data) : undefined;
    if (parsed === undefined) {
      setError(res.kind === 'error' && res.status === 409 ? S.stale : S.failed);
      return;
    }
    setReview({ id: parsed.review, codes: parsed.warnings.map((w) => w.code) });
  };

  const confirm = (proof: PresenceProof): void => {
    if (busy || sent.current || review === undefined) return;
    sent.current = true;
    setBusy(true);
    setError(undefined);
    void client
      .owner(RULES_PATH, { review: review.id, acknowledged: review.codes }, presenceOf(proof))
      .then(async (res) => {
        if (!live.current) return;
        setBusy(false);
        sent.current = false;
        const body = res.kind === 'ok' ? (res.data as { status?: unknown } | null) : null;
        if (res.kind === 'ok' && body?.status === 'saved') {
          setPending(undefined);
          setReview(undefined);
          setDone(true);
          notify({ text: S.saved, tone: 'success' });
          await load();
          return;
        }
        if (res.kind === 'answer' && res.status === 409) {
          setError(S.stale);
          return;
        }
        const word =
          res.kind === 'presence_rejected'
            ? 'rejected'
            : res.kind === 'presence_required'
              ? 'required'
              : res.kind === 'session_expired'
                ? 'session'
                : res.kind === 'wait' || res.kind === 'busy' || res.kind === 'offline'
                  ? res.kind
                  : undefined;
        setError((word === undefined ? undefined : gateMessage({ kind: word })) ?? S.failed);
      });
  };

  return (
    <div id="proof-network" className="ad-proof-network" data-proof-network>
      <Card title={S.title}>
        <div className="ad-proof-network-body">
          <p className="al-text-body al-muted">{S.intro}</p>
          <Skeleton loading={read.kind === 'loading'} lines={2}>
            {read.kind === 'unavailable' ? (
              <p className="al-text-body al-muted">{S.unavailable}</p>
            ) : read.kind === 'ok' ? (
              <Segmented
                label={S.groupLabel}
                value={read.choice}
                onChange={(v) => void choose(v as NetworkChoice | 'custom')}
                options={[
                  ...CHOICES.map((c) => ({ value: c, label: S.options[c] })),
                  // Wave C audit C2: an unknown stored value shows as Custom (selecting it does nothing).
                  ...(read.choice === 'custom' ? [{ value: 'custom', label: S.custom }] : []),
                ]}
              />
            ) : null}
          </Skeleton>
          {read.kind === 'ok' && read.choice === 'auto' ? (
            <p className="al-text-body-sm al-muted">{S.autoHint}</p>
          ) : null}
          {read.kind === 'ok' && read.choice === 'custom' ? (
            <p className="al-text-body-sm al-muted">{S.customHint}</p>
          ) : null}
          {done ? (
            // N1 notice lint: the shared toast announces it; the line stays as the page's own record.
            <p className="al-text-body-sm">{S.saved}</p>
          ) : null}
        </div>
      </Card>
      {pending !== undefined ? (
        <Sheet open title={S.sheetTitle} onClose={close} closeLabel={S.close}>
          <div className="ad-proof-network-sheet">
            <p className="al-text-body">{S.sheetBody(S.options[pending])}</p>
            {review?.codes.map((code) => (
              <Banner key={code} tone="warning" title={S.title}>
                {(WARNING_TEXT as Record<string, string>)[code] ?? S.failed}
              </Banner>
            ))}
            {review === undefined ? (
              error === undefined ? (
                <p className="al-text-body-sm al-muted">{S.loading}</p>
              ) : (
                <InlineError>{error}</InlineError>
              )
            ) : (
              <OwnerButton
                owner={owner}
                statement={S.statement}
                withSensor={S.withSensor}
                withCode={S.withCode}
                busy={busy}
                error={error}
                onProof={confirm}
              />
            )}
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
