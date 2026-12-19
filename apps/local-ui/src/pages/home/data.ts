// Home's reads, checked before use (UI-REFRESH-g; I-5). Home reads only routes that exist
// (plan §6) and keeps from each answer only what its tile shows: a fixed word, a number, a time, or
// one short line of text (an approval's summary), clamped. Anything else in a body is dropped here,
// so nothing else can reach the page.
import type { ApiResult } from '../../api/client.js';
import { parseHealth, type HealthState } from '../../layout/health.js';
import type { ApprovalItem } from '../approvals/client.js';
import { parseCredits } from '../proofs/data.js';

export const SUMMARY_MAX = 80;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isSeconds = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export interface HealthSnapshot {
  /** The agent itself (REL051-CF2: an unreachable network is in `relays`, not here). */
  readonly agent: Exclude<HealthState, 'unreachable' | 'checking'>;
  readonly relays: { readonly connected: number; readonly total: number } | null;
  /** Unix seconds of the last time a relay answered a check from this computer (REL051-CF2). */
  readonly lastSyncAt: number | null;
  readonly version: string | null;
}

/** The health answer as Home uses it, or undefined when it is not a well-formed answer. */
export function parseHealthSnapshot(result: ApiResult<unknown>): HealthSnapshot | undefined {
  const answer = parseHealth(result);
  if (answer === undefined || result.kind !== 'ok' || !isRecord(result.data)) return undefined;
  const { relays, lastSyncAt } = result.data;
  let routes: HealthSnapshot['relays'] = null;
  if (isRecord(relays)) {
    const { connected, total } = relays;
    if (
      typeof connected === 'number' &&
      typeof total === 'number' &&
      Number.isInteger(connected) &&
      Number.isInteger(total) &&
      connected >= 0 &&
      total >= connected &&
      total <= 32
    ) {
      routes = { connected, total };
    }
  }
  return {
    // REL051-CF2: the agent runs; Home's network tile reads the relay counts itself.
    agent:
      answer.state === 'unreachable' || answer.state === 'checking' ? 'connected' : answer.state,
    relays: routes,
    lastSyncAt: isSeconds(lastSyncAt) ? lastSyncAt : null,
    version: answer.version ?? null,
  };
}

export interface CreditsView {
  readonly proofsLeft: number;
  readonly balance: string;
}

export function creditsOf(data: unknown): CreditsView | 'unavailable' {
  const answer = parseCredits(data);
  return answer.kind === 'ok'
    ? { proofsLeft: answer.proofsLeft, balance: answer.balance }
    : 'unavailable';
}

export interface WaitingView {
  readonly count: number;
  /** The soonest item: its summary (plain text, clamped) and when it expires (unix seconds). */
  readonly soonest: { readonly summary: string; readonly expiresAt: number } | null;
}

/** Clamp inbound text to one short line; it is rendered as React text only. */
export function clampLine(text: string, max = SUMMARY_MAX): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

export function waitingOf(items: readonly ApprovalItem[]): WaitingView {
  const soonest = [...items].sort((a, b) => a.expiresAt - b.expiresAt)[0];
  return {
    count: items.length,
    soonest:
      soonest === undefined
        ? null
        : { summary: clampLine(soonest.summary), expiresAt: soonest.expiresAt },
  };
}
