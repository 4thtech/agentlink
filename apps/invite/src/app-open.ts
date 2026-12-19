// BETA-060-DEEPLINK (S2; 08 §4 "Opening the app from the page"): one automatic try to open the
// AgentLink app, and the bound on this tab's invite fetches.
//
// Both need to outlive a reload and the Back button, or a reload would ask the person again, and a
// few reloads would use up the invite's 20 downloads (07 §5.4) before the app could fetch it. They
// live in this history entry's `history.state`: one boolean and one small number, with nothing from
// or derived from the invite (I-2). The page keeps nothing else anywhere.
//
// A browser may block the try and cannot say whether an app opened, so nothing here reports a
// result: the page shows the button and the install choice either way. No timer, no second try.
import type { ShortInviteFetch } from '@4thtech-io/core';
import type { InviteView } from './invite-state.js';

/** The most fetches that bring an invite object, per tab and link; the drop serves 8 in all. */
export const MAX_PAGE_FETCHES = 3;

/** The part of `window.history` used here. */
export interface HistoryLike {
  readonly state: unknown;
  replaceState(state: unknown, unused: string): void;
}

/** The part of `document` used here. */
export interface PageLike {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * The page's fetcher with this tab's limit. When `allowed` is false the page does not fetch: a short
 * link is then shown without the inviter's details (invite-state.ts).
 */
export interface LimitedFetch {
  readonly fetch: ShortInviteFetch;
  /** True while this tab may still fetch. */
  allowed(): boolean;
}

/** This history entry's marks. */
export interface Visit {
  /** True when the app was already tried for this entry. */
  tried(): boolean;
  /** Sets the mark; false when the browser refuses (then the page must not try). */
  markTried(): boolean;
  /** `fetch` with this tab's count and limit. A fetch that fails is not counted. */
  limit(fetch: ShortInviteFetch): LimitedFetch;
}

interface Marks {
  readonly tried: boolean;
  readonly fetches: number;
}

function marksOf(state: unknown): Marks {
  if (typeof state !== 'object' || state === null) return { tried: false, fetches: 0 };
  const { tried, fetches } = state as { tried?: unknown; fetches?: unknown };
  return {
    tried: tried === true,
    fetches: Number.isSafeInteger(fetches) && (fetches as number) > 0 ? (fetches as number) : 0,
  };
}

export function openVisit(history: HistoryLike): Visit {
  const save = (marks: Marks): boolean => {
    try {
      // No address argument: the link in the address bar is never touched.
      history.replaceState(marks, '');
      return true;
    } catch {
      return false;
    }
  };
  return {
    tried: () => marksOf(history.state).tried,
    markTried: () => save({ ...marksOf(history.state), tried: true }),
    limit: (fetch) => ({
      allowed: () => marksOf(history.state).fetches < MAX_PAGE_FETCHES,
      fetch: async (lookupId) => {
        const object = await fetch(lookupId);
        const marks = marksOf(history.state);
        save({ ...marks, fetches: marks.fetches + 1 });
        return object;
      },
    }),
  };
}

export interface TryAppOptions {
  /** The build switch (flags.ts). */
  readonly enabled: boolean;
  /** A phone or tablet: AgentLink does not run there, so there is nothing to open. */
  readonly phone: boolean;
  /** Safari on a Mac: it shows an error when no app handles the link, so only the button opens it. */
  readonly safari: boolean;
  readonly visit: Visit;
  readonly page: PageLike;
  /** Opens an address (`location.assign`). */
  readonly go: (address: string) => void;
}

/**
 * Opens the app on a checked invite, at most once per history entry. The address is the view's
 * `appLink` only. The mark is set first, so nothing the browser does next can make it try again.
 */
export function tryAppOnce(view: InviteView, options: TryAppOptions): void {
  const { enabled, phone, safari, visit, page, go } = options;
  if (!enabled || phone || safari || view.kind !== 'ready' || visit.tried()) return;
  const { appLink } = view;
  const attempt = (): void => {
    if (visit.tried() || !visit.markTried()) return;
    try {
      go(appLink);
    } catch {
      // Blocked: the button and the install choice are on the page.
    }
  };
  if (page.visibilityState === 'visible') {
    attempt();
    return;
  }
  // Opened in the background: wait until the person looks at this tab.
  const onChange = (): void => {
    if (page.visibilityState !== 'visible') return;
    page.removeEventListener('visibilitychange', onChange);
    attempt();
  };
  page.addEventListener('visibilitychange', onChange);
}

/**
 * Runs `then` once the page has loaded. A try before that makes the browser give up loading the rest
 * of the page (Chromium: the page's `load` never comes).
 */
export function afterLoad(
  target: { addEventListener(type: 'load', l: () => void, o: { once: true }): void },
  page: { readonly readyState: string },
  then: () => void,
): void {
  if (page.readyState === 'complete') {
    then();
    return;
  }
  // The next task: `load` itself is over by then.
  target.addEventListener('load', () => setTimeout(then, 0), { once: true });
}
