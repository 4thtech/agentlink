// NOTIFY-DEEPLINK: a click on a message or file notification opens Home at `/#person=<id>`. The id is
// an opaque local contact ID, in the fragment so it never reaches the server. Home checks it against
// its own people before it opens anything; anything else is ignored (never a path, never content).
// AGREE-UI-CARD (D-160): `#person=<id>&ask` opens that person and scrolls to their open ask card.
// It only scrolls: nothing confirms from a link (11 §5.16).
const PERSON_HASH = /^#person=(0x[0-9a-f]{40})(&files|&ask)?$/;

/** The contact ID the address asks to open, or undefined (no, or any other, fragment). */
export function personFromHash(hash: string): string | undefined {
  return PERSON_HASH.exec(hash)?.[1];
}

/** OWNER-FB-0512: true when the address asks for the person's new file (`#person=<id>&files`). */
export function filesFromHash(hash: string): boolean {
  return PERSON_HASH.exec(hash)?.[2] === '&files';
}

/** AGREE-UI-CARD: true when the address asks for the person's open ask (`#person=<id>&ask`). */
export function askFromHash(hash: string): boolean {
  return PERSON_HASH.exec(hash)?.[2] === '&ask';
}

/** Removes the fragment from the address (the person is open; a reload must not reopen it). */
export function clearPersonHash(): void {
  try {
    history.replaceState(history.state, '', location.pathname + location.search);
  } catch {
    // Best effort.
  }
}
