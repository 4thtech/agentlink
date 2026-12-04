// Proofs and credits (M1-11c-a4; d1 Local-proofs with DESIGN-ADJ-1 PR-1, X-4, X-6; 11 §5, §6.2).
//
// The proof list (newest first, paged) beside the credits card. Credits lead with proofs left; the
// dollar balance is small. The default view names no network, token or address, and the Agent ID is
// not on this page (PR-1: it lives in Advanced). M1-11c-a4c: where the agent can be paid (the Gnosis
// test network now, D-123), "Add credits" opens the address, its QR code and the privacy note, and
// "Withdraw credits" returns credits to the agent's own account; both changes are owner operations
// behind a confirm screen and the master code (top-up.tsx). Elsewhere the not-available line stays.
// Owner decision (4 Dec): at $0 the card itself shows the QR code, Copy account, one line on what
// to send and the privacy note; with credits they stay inside Add credits.
// UX2-e2: inside Add credits, the three-step tracker (B-11 §23) replaces "Waiting for your credits…".
// On load the page only reads.
import {
  Button,
  CopyButton,
  EmptyState,
  Icon,
  PAY_CONFIRM_STRINGS,
  ProofBadge,
  RingMeter,
  Skeleton,
  Surface,
  SuccessMoment,
} from '@4thtech-io/ui';
import { UnderTheHood } from '../../lazy/hood.js';
import { useHood } from '@4thtech-io/ui';
import { PROOF_NETWORK_STRINGS } from '../advanced/proof-network/strings.js';
import {
  RULES_PATH,
  parseProofNetwork,
  type ProofNetworkRead,
} from '../advanced/proof-network/data.js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { createApiClient, type ApiClient, type ApiResult } from '../../api/client.js';
import { AddCreditsPanel, ConfirmMove, useAddCreditsTracker, type Move } from './top-up.js';
import { QrCode } from './qr.js';
import { AddBasePanel } from './top-up-gasless.js';
import { claimFreeCredits } from './top-up-gasless-api.js';
import { PAGE_TITLES } from '../../strings.js';
import {
  CREDITS_PATH,
  TOP_UP_PATH,
  addressNetwork,
  gaslessNetwork,
  isPositive,
  listPath,
  parseCredits,
  parseList,
  parseTopUp,
  type CreditsAnswer,
  type ProofRow,
  type TopUpAnswer,
} from './data.js';
import {
  COST_WORDS,
  NETWORK_NAMES,
  PROOFS_STRINGS as S,
  inCredits,
  priceLine,
  proofsLeft,
  testCreditsLine,
  contactWords,
  whatLabel,
} from './strings.js';
import { ProofDetail, receiptsLine } from './detail.js';
import './proofs.css';

type ListState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'error' }
  | { readonly phase: 'not_set_up' }
  | {
      readonly phase: 'ok';
      readonly items: readonly ProofRow[];
      readonly next?: string;
      readonly more: 'idle' | 'loading' | 'error';
    };

/** The ring is full at this many proofs left; the words carry the exact numbers. */
const RING_FULL_AT = 100;
/** While a proof is on its way, the page looks again this often. */
const POLL_MS = 5000;

type CreditsState = { readonly kind: 'loading' } | CreditsAnswer;

const TIME = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function When({ seconds }: { seconds: number }): ReactElement {
  const date = new Date(seconds * 1000);
  return (
    <time className="al-text-code" dateTime={date.toISOString()}>
      {TIME.format(date)}
    </time>
  );
}

/**
 * One key per row, unique even when several proofs share a second: time and direction, plus how many
 * rows after it (counted from the bottom) have the same pair. The feed has no row ID, and rows in the
 * same second are ordered by a hash, so a new row can land anywhere in its group. Keys are therefore
 * only trusted for a group whose row count did not change since the last look (see `groupCounts` in
 * the page). The oldest group of a page that has more below it may be cut short: not trusted either.
 */
function keysOf(
  items: readonly ProofRow[],
  hasMore = false,
): { readonly key: string; readonly group: string; readonly cut: boolean }[] {
  const counts = new Map<string, number>();
  const oldest = items.length === 0 ? 0 : (items[items.length - 1]?.createdAt ?? 0);
  const out: { key: string; group: string; cut: boolean }[] = [];
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i] as ProofRow;
    const group = `${String(item.createdAt)}-${item.direction}`;
    const n = counts.get(group) ?? 0;
    counts.set(group, n + 1);
    out[i] = { key: `${group}-${String(n)}`, group, cut: hasMore && item.createdAt === oldest };
  }
  return out;
}

/** Row counts per group (second and direction) of a page; the cut-off oldest group is left out. */
function groupSizes(keys: ReturnType<typeof keysOf>): Map<string, number> {
  const sizes = new Map<string, number>();
  for (const k of keys) if (!k.cut) sizes.set(k.group, (sizes.get(k.group) ?? 0) + 1);
  return sizes;
}

/** The newest page from a quiet re-read on top, then the older rows already loaded below it. */
function mergeNewest(fresh: readonly ProofRow[], old: readonly ProofRow[]): readonly ProofRow[] {
  if (fresh.length === 0) return old;
  const oldest = Math.min(...fresh.map((r) => r.createdAt));
  const sameSecond = fresh.filter((r) => r.createdAt === oldest).length;
  let skipped = 0;
  const rest = old.filter((r) => {
    if (r.createdAt < oldest) return true;
    if (r.createdAt > oldest) return false;
    skipped += 1;
    return skipped > sameSecond;
  });
  return [...fresh, ...rest];
}
const inFlight = (state: string): boolean => state === 'recording' || state === 'submitted';

/** The row's "What" words (fixed, never inbound text). */
function rowLabel(item: ProofRow): string {
  return item.kind === undefined
    ? item.direction === 'sent'
      ? S.sent
      : S.received
    : whatLabel(item.kind, item.direction, contactWords(item.contact), item.version);
}

function WhatCell({
  item,
  onOpen,
}: {
  item: ProofRow;
  onOpen: (item: ProofRow) => void;
}): ReactElement {
  const label = rowLabel(item);
  const inner = (
    <span className="pf-dir">
      <Icon
        name={
          item.kind === 'agreement'
            ? 'proof-seal'
            : item.direction === 'sent'
              ? 'arrow-right'
              : 'inbox'
        }
        size={16}
      />
      {label}
    </span>
  );
  if (item.id === undefined) return inner;
  return (
    <button type="button" className="pf-open" onClick={() => onOpen(item)}>
      {inner}
    </button>
  );
}

function ProofTable({
  items,
  moments,
  onOpen,
}: {
  items: readonly ProofRow[];
  moments: ReadonlySet<string>;
  onOpen: (item: ProofRow) => void;
}): ReactElement {
  const keys = keysOf(items).map((k) => k.key);
  return (
    <div className="pf-table-wrap" role="region" tabIndex={0} aria-label={S.listCaption}>
      <table className="pf-table">
        <caption className="al-sr-only">{S.listCaption}</caption>
        <thead>
          <tr className="al-text-label">
            <th scope="col">{S.colWhat}</th>
            <th scope="col">{S.colContact}</th>
            <th scope="col">{S.colWhen}</th>
            <th scope="col">{S.colReceipts}</th>
            <th scope="col">{S.colCost}</th>
            <th scope="col">{S.colStatus}</th>
            <th scope="col">
              <span className="al-sr-only">{S.open}</span>
            </th>
          </tr>
        </thead>
        <tbody className="al-text-body">
          {items.map((item, i) => (
            <tr key={keys[i]}>
              <td>
                <WhatCell item={item} onOpen={onOpen} />
              </td>
              <td>
                {contactWords(item.contact) ?? ''}
                {item.contact?.selfDeclared === true ? (
                  <span className="al-text-caption al-muted pf-unchecked">{S.notCheckedYet}</span>
                ) : null}
              </td>
              <td>
                <When seconds={item.createdAt} />
              </td>
              <td>{receiptsLine(item)}</td>
              <td>{item.cost === undefined ? '' : COST_WORDS[item.cost]}</td>
              <td>
                <ProofBadge state={item.state} />
                {moments.has(keys[i] ?? '') ? <SuccessMoment kind="proof" /> : null}
              </td>
              <td className="pf-details">
                {item.id === undefined ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={S.openLabel(rowLabel(item))}
                    onClick={() => onOpen(item)}
                  >
                    {S.open}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The ring fills after the first paint (and glides on later changes); reduced motion: CSS. */
function useFilled(target: number): number {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setShown(target));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [target]);
  return shown;
}

function CreditsRing({ proofs, balance }: { proofs: number; balance: string }): ReactElement {
  const shown = useFilled(proofs);
  // Until the ring has filled, its 0 is a drawing step, not an answer: screen readers skip it.
  return (
    <span className="pf-ring" {...(shown === proofs ? {} : { 'aria-hidden': true })}>
      <RingMeter
        label={S.creditsLabel}
        value={shown}
        max={Math.max(RING_FULL_AT, proofs)}
        text={inCredits(balance)}
        size="lg"
      />
    </span>
  );
}

/** "$0.00" (the checked `$N.NN` balance shape) is no credits at all. */
const isZeroBalance = (balance: string): boolean => Number(balance.replace(/[^0-9.]/g, '')) === 0;

function CreditsCard({
  credits,
  actions,
  free,
  receive,
}: {
  credits: CreditsState;
  /** Owner decision (4 Dec): at $0 the account to send to shows on the card, QR code first. */
  receive?: { readonly address: string; readonly line: string } | undefined;
  /** 0.5.21 owner feedback: the one clear action at $0 on test credits. */
  free?: { readonly busy: boolean; readonly line?: string | undefined; readonly onGet: () => void };
  /** Add credits and Withdraw credits, when the agent can be paid (M1-11c-a4c). */
  actions?: ReactElement | undefined;
}): ReactElement {
  if (credits.kind === 'loading') {
    return (
      <Surface
        as="section"
        level={2}
        className="al-credits"
        aria-label={S.creditsLabel}
        aria-busy="true"
      >
        <div className="al-text-label al-muted">{S.creditsLabel}</div>
        <Skeleton loading lines={3} />
      </Surface>
    );
  }
  if (credits.kind !== 'ok') {
    return (
      <Surface as="section" level={2} className="al-credits" aria-label={S.creditsLabel}>
        <div className="al-text-label al-muted">{S.creditsLabel}</div>
        <p className="al-text-body-sm al-muted">{S.creditsUnavailable}</p>
      </Surface>
    );
  }
  return (
    <Surface
      as="section"
      level={2}
      className={credits.proofsLeft === 0 ? 'al-credits is-empty' : 'al-credits'}
      aria-label={S.creditsLabel}
    >
      <div className="al-credits-top">
        <div>
          <div className="al-text-label al-muted">
            {credits.test ? S.testCreditsLabel : S.creditsLabel}
          </div>
          <div className="al-credits-bal al-text-title-1">{proofsLeft(credits.proofsLeft)}</div>
        </div>
        <CreditsRing proofs={credits.proofsLeft} balance={credits.balance} />
      </div>
      {credits.partial ? <p className="al-text-caption al-muted">{S.creditsPartial}</p> : null}
      {credits.test ? (
        <p className="al-text-caption al-muted">{testCreditsLine(credits.price)}</p>
      ) : null}
      {/* M1-PAY-CONFIRM-b (b11 §19.4; D-132): under the credits, small. */}
      <p className="al-text-caption al-muted">{PAY_CONFIRM_STRINGS.trustCredits}</p>
      {credits.test && credits.proofsLeft === 0 && free !== undefined ? (
        <Button variant="primary" size="sm" disabled={free.busy} onClick={free.onGet}>
          {free.busy ? S.gettingFreeCredits : S.getFreeCredits}
        </Button>
      ) : null}
      {free?.line === undefined ? null : (
        <p className="al-text-body-sm" role="status">
          {free.line}
        </p>
      )}
      {receive === undefined ||
      credits.proofsLeft !== 0 ||
      !isZeroBalance(credits.balance) ? null : (
        <div className="pf-details" role="group" aria-label={S.detailsLabel}>
          <p className="al-text-body-sm">{receive.line}</p>
          <QrCode value={receive.address} label={S.qrLabel} exposeValue />
          <div className="pf-address-row">
            <CopyButton
              text={receive.address}
              variant="secondary"
              label={S.copyAddress}
              copiedLabel={S.copied}
              failedLabel={S.copyFailed}
            />
          </div>
          <p className="al-text-caption al-muted">{S.privacy}</p>
        </div>
      )}
      {/* X-6 until a network takes funds at the agent's address (M1-11c-a4c, D-123). */}
      {actions ??
        (credits.test ? null : (
          <p className="al-text-caption al-muted">{S.addCreditsNotAvailable}</p>
        ))}
      {/* No free test credits button: the agent claims them once by itself (D-120 (3), M1-36i). */}
    </Surface>
  );
}

/** 409 is the shared not-set-up answer (route-types.ts); anything else that isn't 200 is an error. */
const isNotSetUp = (res: ApiResult<unknown>): boolean => res.kind === 'error' && res.status === 409;
const problem = (res: ApiResult<unknown>): { kind: 'not_set_up' } | { kind: 'error' } =>
  isNotSetUp(res) ? { kind: 'not_set_up' } : { kind: 'error' };

export interface ProofsPageProps {
  /** For tests; the page's own same-origin client by default. */
  readonly api?: ApiClient;
}

export function ProofsPage({ api: given }: ProofsPageProps = {}): ReactElement {
  const api = useMemo(() => given ?? createApiClient(), [given]);
  const [list, setList] = useState<ListState>({ phase: 'loading' });
  const [credits, setCredits] = useState<CreditsState>({ kind: 'loading' });
  const [topUp, setTopUp] = useState<TopUpAnswer>({ kind: 'unavailable' });
  const [panel, setPanel] = useState<'none' | 'add' | 'base'>('none');
  const [free, setFree] = useState<{ busy: boolean; line?: string }>({ busy: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const [move, setMove] = useState<Move | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [openRow, setOpenRow] = useState<ProofRow | undefined>(undefined);
  // IR-M1-11c-a4c-1 L-1 (owner, 11 §14 Q7): Withdraw credits lives under Advanced.
  const [advanced, setAdvanced] = useState(false);
  // NET-LINK: the stored proof network, read only, and only while Under the hood is on. It is chosen
  // on Advanced (D-160 (12)), never here.
  const hoodOn = useHood();
  const [netRead, setNetRead] = useState<ProofNetworkRead | undefined>(undefined);
  useEffect(() => {
    if (!hoodOn) return;
    let live = true;
    void api.get(RULES_PATH).then((res) => {
      if (live) {
        setNetRead(res.kind === 'ok' ? parseProofNetwork(res.data) : { kind: 'unavailable' });
      }
    });
    return () => {
      live = false;
    };
  }, [api, hoodOn]);
  // UI-REFRESH-l: proofs that just finished (success moment).
  const [moments, setMoments] = useState<ReadonlySet<string>>(new Set());
  const seen = useRef<Map<string, string>>(new Map());
  const groupCounts = useRef<Map<string, number>>(new Map());
  // UX2-e2: the Add credits tracker; its ok credits reads update the credits card too.
  // M1-11c-a4c: the network where funds sent to the agent's address become credits, if any.
  const net = addressNetwork(topUp);
  // Open only while the panel shows: no reads for a panel that is not on screen.
  const tracker = useAddCreditsTracker(api, panel === 'add' && net !== undefined, setCredits);
  // M3-4b-t-T4-d: Add credits with Base USDC, when the server offers it (not while coming soon).
  const gnet = gaslessNetwork(topUp);
  const baseTracker = useAddCreditsTracker(
    api,
    panel === 'base' && gnet !== undefined,
    setCredits,
    gaslessNetwork,
  );

  const readMoney = useCallback(() => {
    void api.get(CREDITS_PATH).then((res) => {
      setCredits(
        res.kind === 'ok'
          ? parseCredits(res.data)
          : isNotSetUp(res)
            ? { kind: 'not_set_up' }
            : { kind: 'unavailable' },
      );
    });
    void api.get(TOP_UP_PATH).then((res) => {
      setTopUp(res.kind === 'ok' ? parseTopUp(res.data) : { kind: 'unavailable' });
    });
  }, [api]);

  /** A quiet re-read: an answer that is not ok changes nothing (old values stay). */
  const look = useCallback(() => {
    void api.get(listPath()).then((res) => {
      const answer = res.kind === 'ok' ? parseList(res.data) : undefined;
      if (answer?.kind !== 'ok') return;
      const keys = keysOf(answer.items, answer.next !== undefined);
      const sizes = groupSizes(keys);
      // A group whose row count changed (a row landed or left) cannot be matched row by row: no moment
      // from it this look, its old moments are dropped, and its marks start again from what is shown.
      const unstable = new Set(
        [...sizes].filter(([g, n]) => (groupCounts.current.get(g) ?? n) !== n).map(([g]) => g),
      );
      groupCounts.current = sizes;
      const trusted = (k: (typeof keys)[number] | undefined): k is (typeof keys)[number] =>
        k !== undefined && !k.cut && !unstable.has(k.group);
      const done = answer.items
        .map((r, i) => [r, keys[i]] as const)
        .filter(
          ([r, k]) =>
            trusted(k) && r.state === 'recorded' && inFlight(seen.current.get(k.key) ?? ''),
        )
        .map(([, k]) => k?.key ?? '');
      answer.items.forEach((r, i) => {
        const k = keys[i];
        if (k === undefined || k.cut) return;
        seen.current.set(k.key, r.state);
      });
      if (unstable.size > 0) {
        const gone = keys.filter((k) => unstable.has(k.group)).map((k) => k.key);
        setMoments((m) =>
          gone.some((k) => m.has(k)) ? new Set([...m].filter((k) => !gone.includes(k))) : m,
        );
      }
      if (done.length > 0) setMoments((m) => new Set([...m, ...done]));
      setList((old) =>
        old.phase === 'ok' ? { ...old, items: mergeNewest(answer.items, old.items) } : old,
      );
    });
    void api.get(CREDITS_PATH).then((res) => {
      const answer = res.kind === 'ok' ? parseCredits(res.data) : undefined;
      if (answer?.kind === 'ok') setCredits(answer);
    });
  }, [api]);

  const getFree = useCallback(() => {
    setFree({ busy: true });
    void claimFreeCredits(api).then((r) => {
      setFree({
        busy: false,
        line:
          r === 'added'
            ? S.freeCreditsAdded
            : r === 'paused'
              ? S.freeCreditsPaused
              : S.freeCreditsFailed,
      });
      // The credits show up a little later: look again a few times, politely.
      if (r === 'added') timers.current = [3_000, 8_000, 15_000].map((ms) => setTimeout(look, ms));
    });
  }, [api, look]);

  const pending = list.phase === 'ok' && list.items.some((r) => inFlight(r.state));
  useEffect(() => {
    if (!pending) return undefined;
    const timer = setInterval(look, POLL_MS);
    return () => clearInterval(timer);
  }, [pending, look]);

  useEffect(() => {
    let live = true;
    void api.get(listPath()).then((res) => {
      if (!live) return;
      const answer = res.kind === 'ok' ? parseList(res.data) : problem(res);
      if (answer.kind === 'ok') {
        const keys = keysOf(answer.items, answer.next !== undefined);
        groupCounts.current = groupSizes(keys);
        answer.items.forEach((r, i) => {
          const k = keys[i];
          if (k !== undefined && !k.cut) seen.current.set(k.key, r.state);
        });
        setList({
          phase: 'ok',
          items: answer.items,
          more: 'idle',
          ...(answer.next === undefined ? {} : { next: answer.next }),
        });
      } else {
        setList({ phase: answer.kind });
      }
    });
    void api.get(CREDITS_PATH).then((res) => {
      if (!live) return;
      setCredits(
        res.kind === 'ok'
          ? parseCredits(res.data)
          : isNotSetUp(res)
            ? { kind: 'not_set_up' }
            : { kind: 'unavailable' },
      );
    });
    void api.get(TOP_UP_PATH).then((res) => {
      if (!live) return;
      setTopUp(res.kind === 'ok' ? parseTopUp(res.data) : { kind: 'unavailable' });
    });
    return () => {
      live = false;
    };
  }, [api]);

  const loadMore = useCallback(() => {
    if (list.phase !== 'ok' || list.next === undefined || list.more === 'loading') return;
    const { items, next } = list;
    setList({ ...list, more: 'loading' });
    void api.get(listPath(next)).then((res) => {
      const answer = res.kind === 'ok' ? parseList(res.data) : ({ kind: 'error' } as const);
      setList(
        answer.kind === 'ok'
          ? {
              phase: 'ok',
              items: [...items, ...answer.items],
              more: 'idle',
              ...(answer.next === undefined ? {} : { next: answer.next }),
            }
          : { phase: 'ok', items, next, more: 'error' },
      );
    });
  }, [api, list]);

  // Under the hood: only what this page already receives (no record ID, network or record link yet).
  const hoodFields: unknown[] = [];
  if (list.phase === 'ok') {
    hoodFields.push({ kind: 'count', label: 'Proofs shown', value: String(list.items.length) });
  }
  if (credits.kind === 'ok') {
    if (credits.price !== undefined) {
      hoodFields.push({ kind: 'text', label: 'Proof fee', value: credits.price });
    }
    hoodFields.push({
      kind: 'text',
      label: 'Credits type',
      value: credits.test ? S.testCreditsLabel : S.creditsLabel,
    });
  }

  const title = <h1 className="al-text-title-1">{PAGE_TITLES.proofs}</h1>;

  const soon =
    topUp.kind === 'ok'
      ? topUp.networks
          .filter((n) => n.method === 'coming_soon')
          .map((n) => NETWORK_NAMES[n.network])
      : [];
  const withdrawable = net?.available === true && isPositive(net.credits.amount) ? net : undefined;
  // CREDITS-UX (audit P10): on test credits the manual top-up is a developer tool, so Add credits
  // and Withdraw live in one collapsed "Under the hood" group; the default card stays plain.
  const testNet = credits.kind === 'ok' && credits.test;
  const addButton =
    net === undefined || panel === 'add' ? null : (
      <Button
        variant={testNet ? 'secondary' : 'primary'}
        size="sm"
        onClick={() => {
          setNotice(undefined);
          setMove(undefined);
          tracker.start(net);
          setPanel('add');
        }}
      >
        {S.addCredits}
      </Button>
    );
  const withdrawButton =
    withdrawable === undefined ? null : (
      <Button
        size="sm"
        onClick={() => {
          setNotice(undefined);
          setPanel('none');
          setMove({ kind: 'withdraw', money: withdrawable.credits, net: withdrawable });
        }}
      >
        {S.withdraw}
      </Button>
    );
  // Owner feedback (0.5.21): a visible Add credits (Base USDC) on test credits; the manual flow
  // stays under Advanced.
  const baseButton =
    gnet?.available !== true || panel === 'base' ? null : (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          setNotice(undefined);
          setMove(undefined);
          baseTracker.start(gnet);
          setPanel('base');
        }}
      >
        {S.addCredits}
      </Button>
    );
  const actions =
    net === undefined && !(testNet && baseButton !== null) ? undefined : net === undefined ? (
      <div className="pf-actions">{baseButton}</div>
    ) : testNet ? (
      <div className="pf-actions">
        {baseButton}
        <div className="pf-advanced">
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={advanced}
            aria-controls="pf-advanced-actions"
            onClick={() => setAdvanced(!advanced)}
          >
            {S.advanced}
          </Button>
          {advanced ? (
            <div id="pf-advanced-actions" className="pf-actions">
              {addButton}
              {withdrawButton}
            </div>
          ) : null}
        </div>
      </div>
    ) : (
      <div className="pf-actions">
        {addButton}
        {withdrawable === undefined ? null : (
          <div className="pf-advanced">
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={advanced}
              aria-controls="pf-advanced-actions"
              onClick={() => setAdvanced(!advanced)}
            >
              {S.advancedShort}
            </Button>
            {advanced ? (
              <div id="pf-advanced-actions" className="pf-actions">
                {withdrawButton}
              </div>
            ) : null}
          </div>
        )}
      </div>
    );

  if (list.phase === 'not_set_up' || credits.kind === 'not_set_up') {
    return (
      <>
        {title}
        <EmptyState icon="info" title={S.notSetUp} />
      </>
    );
  }

  if (openRow !== undefined) {
    return (
      <>
        {title}
        <ProofDetail row={openRow} api={api} onBack={() => setOpenRow(undefined)} />
      </>
    );
  }

  return (
    <>
      {title}
      <div className="pf-layout">
        <div className="pf-list">
          <Skeleton loading={list.phase === 'loading'} lines={5}>
            {list.phase === 'error' ? (
              <EmptyState icon="circle-alert" title={S.listUnavailable} />
            ) : list.phase === 'ok' && list.items.length === 0 ? (
              <EmptyState icon="proof-seal" title={S.emptyTitle} prompt={S.emptyPrompt} />
            ) : list.phase === 'ok' ? (
              <>
                <ProofTable items={list.items} moments={moments} onOpen={setOpenRow} />
                {list.more === 'error' ? (
                  <p className="al-text-body-sm al-muted" role="status">
                    {S.listUnavailable}
                  </p>
                ) : null}
                {list.next === undefined ? null : (
                  <Button
                    className="pf-more"
                    size="sm"
                    disabled={list.more === 'loading'}
                    onClick={loadMore}
                  >
                    {S.loadMore}
                  </Button>
                )}
              </>
            ) : null}
          </Skeleton>
        </div>
        <aside className="pf-side">
          <CreditsCard
            credits={credits}
            actions={actions}
            receive={
              panel !== 'none' || move !== undefined
                ? undefined
                : gnet?.available === true
                  ? { address: gnet.address, line: S.baseIntro }
                  : net?.available === true
                    ? { address: net.address, line: S.addCreditsIntro }
                    : undefined
            }
            {...(testNet ? { free: { busy: free.busy, line: free.line, onGet: getFree } } : {})}
          />
          {notice === undefined ? null : (
            <p className="al-text-body-sm" role="status">
              {notice}
            </p>
          )}
          {move !== undefined ? (
            <ConfirmMove
              api={api}
              move={move}
              onClose={() => setMove(undefined)}
              onDone={(line, ok, changed) => {
                if (changed !== undefined) {
                  // Nothing was signed and the amount moved: stay on Arrived with the new amount.
                  baseTracker.changed(changed);
                  setMove(undefined);
                  setNotice(line);
                  return;
                }
                if (move.kind === 'deposit' && ok) {
                  // Submitted, not added: the tracker stays open on "Adding to your credits…"
                  // until the credits read shows the new value (B-11 §23.1).
                  // No account re-read here (IR-UX2-e2 M-1): a failed one would unmount the
                  // panel and lose the tracker. The tracker reads the credits itself and hands
                  // each ok answer to the credits card.
                  (move.net.method === 'sponsored' ? baseTracker : tracker).submitted();
                  setMove(undefined);
                  return;
                }
                setMove(undefined);
                setPanel('none');
                setNotice(line);
                readMoney();
              }}
            />
          ) : panel === 'base' && gnet !== undefined ? (
            <AddBasePanel
              net={gnet}
              track={baseTracker.state}
              hidden={baseTracker.hidden}
              onTurn={(m) => {
                setNotice(undefined);
                baseTracker.arm();
                setMove(m);
              }}
              onCheckAgain={baseTracker.checkAgain}
            />
          ) : panel === 'add' && net !== undefined ? (
            <AddCreditsPanel
              net={net}
              price={credits.kind === 'ok' ? credits.price : undefined}
              soon={soon}
              track={tracker.state}
              hidden={tracker.hidden}
              onTurn={(m) => {
                setNotice(undefined);
                // The credits before the owner operation, from a fresh read (IR-UX2-e2 L-1):
                // step 3 needs a credits read above this.
                tracker.arm();
                setMove(m);
              }}
              onCheckAgain={tracker.checkAgain}
            />
          ) : null}
          {credits.kind === 'ok' && !credits.test && credits.price !== undefined ? (
            <p className="al-text-body-sm al-muted">{priceLine(credits.price)}</p>
          ) : null}
        </aside>
      </div>
      <UnderTheHood fields={hoodFields} />
      {hoodOn && netRead?.kind === 'ok' ? (
        <section className="al-hood" aria-label={PROOF_NETWORK_STRINGS.title}>
          <div className="al-hood-body">
            <dl className="al-hood-list">
              <div className="al-hood-row" data-proof-network-row>
                <dt>{PROOF_NETWORK_STRINGS.title}</dt>
                <dd>
                  {netRead.choice === 'custom'
                    ? PROOF_NETWORK_STRINGS.custom
                    : PROOF_NETWORK_STRINGS.options[netRead.choice].replace(
                        ' (recommended)',
                        '',
                      )}{' '}
                  <a className="al-link" href="/advanced/network#proof-network">
                    Change
                  </a>
                </dd>
              </div>
            </dl>
          </div>
        </section>
      ) : null}
    </>
  );
}
