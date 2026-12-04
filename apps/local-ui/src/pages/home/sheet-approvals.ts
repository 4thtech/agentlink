// 0.5.22 owner preview: the requests the owner is deciding in an open sheet right now (Add proof,
// Ask to confirm). The sheet and its pay sheet own such a request, so Home shows no second approval
// card for it (a duplicate path with only Deny, Review and Dismiss). Page state only: a request
// whose sheet went away without cancelling it (a reload) shows on Home again, so it is never stuck.
// Approval IDs only; nothing is sent, stored or logged.
import { useEffect, useSyncExternalStore } from 'react';

const held = new Map<string, number>();
let snapshot: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function changed(): void {
  snapshot = new Set(held.keys());
  for (const listener of [...listeners]) listener();
}

/** Marks `approvalId` as owned by an open sheet; the returned function lets it go (once). */
export function holdSheetApproval(approvalId: string): () => void {
  held.set(approvalId, (held.get(approvalId) ?? 0) + 1);
  changed();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = (held.get(approvalId) ?? 1) - 1;
    if (count <= 0) held.delete(approvalId);
    else held.set(approvalId, count);
    changed();
  };
}

/** The approval IDs open sheets own now. */
export function sheetApprovals(): ReadonlySet<string> {
  return snapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The approval IDs open sheets own, re-rendering when that changes. */
export function useSheetApprovals(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, sheetApprovals, sheetApprovals);
}

/** A sheet holds its prepared request while it shows it (undefined: none prepared). */
export function useHoldSheetApproval(approvalId: string | undefined): void {
  useEffect(
    () => (approvalId === undefined ? undefined : holdSheetApproval(approvalId)),
    [approvalId],
  );
}
