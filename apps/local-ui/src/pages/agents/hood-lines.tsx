// W4-AGENTS (A11), BETA-060-FINAL: what Under the hood adds to My IDs. The page keeps one layout in
// both layers (the owner, 19 Dec 2026): the header counts the IDs and sums up their state, and each
// card adds its folder and when it was last active. Labels are text only (I-5).
import { relativeTime, stateOf, type AgentRow } from './data.js';
import { AGENTS_STRINGS as S } from './strings.js';

/** "now" while an AI app runs it, else how long ago it was last seen. */
export function lastActive(row: AgentRow, now: number): string {
  const s = stateOf(row);
  if (s === 'working' || s === 'ready' || s === 'idle') return S.now;
  return row.lastSeenAt === undefined ? '—' : relativeTime(row.lastSeenAt, now);
}

export function fleetSummary(rows: readonly AgentRow[]): string {
  const working = rows.filter((r) => stateOf(r) === 'working').length;
  const ready = rows.filter((r) => stateOf(r) === 'ready' || stateOf(r) === 'idle').length;
  return S.fleetSummary(working, ready, rows.length - working - ready);
}
