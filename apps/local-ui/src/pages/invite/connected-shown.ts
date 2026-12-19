// Which contacts' Connected screens are on screen now (BETA-060-QA). The screen says "connected" by
// itself, so the shell's toast for that same contact is not needed; for any other contact the toast
// always shows, so an unexpected connection is never silent. Refs only; nothing is kept or shown.
const shown = new Map<string, number>();
const listeners = new Set<() => void>();

/** Says the Connected screen of `ref` is on screen; call the answer when it goes. */
export function showingConnected(ref: string): () => void {
  shown.set(ref, (shown.get(ref) ?? 0) + 1);
  for (const listener of [...listeners]) listener();
  return () => {
    const left = (shown.get(ref) ?? 1) - 1;
    if (left > 0) shown.set(ref, left);
    else shown.delete(ref);
  };
}

export const isConnectedShown = (ref: string): boolean => shown.has(ref);

/** Hears a Connected screen open (the contacts read and the page's own read race each other). */
export function onConnectedShown(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
