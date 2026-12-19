// BETA-060-DEEPLINK (S2; 08 §4 "Opening the app from the page", 04 §3.6.2, 07 §5.4): the page tries
// the app once per visit, never on a phone, a reload or the Back button, and a tab's reloads never
// use up the invite's downloads (8 per invite, counted by the drop), so the app can still fetch it.
import { CoreError, clearShortInviteCache } from '@4thtech-io/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import pageHtml from '../site/i/index.html?raw';
import viteConfig from '../vite.config.ts?raw';
import mainSource from './main.ts?raw';
import {
  MAX_PAGE_FETCHES,
  afterLoad,
  openVisit,
  tryAppOnce,
  type HistoryLike,
} from './app-open.js';
import { inviteFetcher } from './drop-fetch.js';
import { evaluateFragment, type InviteView } from './invite-state.js';
import { NOW, dropResponse, shortFor } from './testing/fixtures.js';

/** One history entry: its state outlives a reload, as in a browser. */
function fakeHistory(state: unknown = null): HistoryLike & { state: unknown; urls: unknown[] } {
  const urls: unknown[] = [];
  return {
    state,
    urls,
    replaceState(next: unknown, _unused: string, url?: unknown) {
      this.state = structuredClone(next);
      urls.push(url);
    },
  };
}

const page = (visible = true) => {
  const listeners: (() => void)[] = [];
  return {
    visibilityState: visible ? 'visible' : 'hidden',
    addEventListener: (_: string, l: () => void) => void listeners.push(l),
    removeEventListener: (_: string, l: () => void) => {
      const at = listeners.indexOf(l);
      if (at >= 0) listeners.splice(at, 1);
    },
    show(this: { visibilityState: string }) {
      this.visibilityState = 'visible';
      for (const l of [...listeners]) l();
    },
  };
};

async function readyView(): Promise<Extract<InviteView, { kind: 'ready' }>> {
  const short = await shortFor();
  const view = await evaluateFragment(
    short.code,
    NOW,
    inviteFetcher(() => Promise.resolve(dropResponse(short.object))),
  );
  if (view.kind !== 'ready') throw new Error(view.kind);
  return view;
}

beforeEach(() => {
  clearShortInviteCache();
});

describe('tryAppOnce', () => {
  it('opens exactly the app link of the checked invite, once', async () => {
    const view = await readyView();
    const go = vi.fn();
    const visit = openVisit(fakeHistory());
    const options = { enabled: true, phone: false, safari: false, visit, page: page(), go };
    tryAppOnce(view, options);
    tryAppOnce(view, options);
    expect(go.mock.calls).toEqual([[view.appLink]]);
    expect(view.appLink).toMatch(/^agentlink:\/\/join#2\.[A-Za-z0-9_-]{43}$/);
  });

  it('never again after a reload or Back (the mark is kept with the history entry)', async () => {
    const view = await readyView();
    const history = fakeHistory();
    const go = vi.fn();
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit: openVisit(history),
      page: page(),
      go,
    });
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit: openVisit(history),
      page: page(),
      go,
    });
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('marks the visit before it opens the app, and does nothing when it cannot be marked', async () => {
    const view = await readyView();
    const history = fakeHistory();
    let marked: unknown;
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit: openVisit(history),
      page: page(),
      go: () => {
        marked = history.state;
      },
    });
    expect(marked).toMatchObject({ tried: true });
    const go = vi.fn();
    const broken: HistoryLike = {
      state: null,
      replaceState: () => {
        throw new Error('SecurityError');
      },
    };
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit: openVisit(broken),
      page: page(),
      go,
    });
    expect(go).not.toHaveBeenCalled();
  });

  it('never on a phone, in Safari on a Mac, with the switch off, or without a checked invite', async () => {
    const view = await readyView();
    const go = vi.fn();
    const base = { enabled: true, phone: false, safari: false, page: page(), go };
    tryAppOnce(view, { ...base, visit: openVisit(fakeHistory()), safari: true });
    tryAppOnce(view, { ...base, visit: openVisit(fakeHistory()), phone: true });
    tryAppOnce(view, { ...base, visit: openVisit(fakeHistory()), enabled: false });
    for (const kind of ['none', 'oversized', 'damaged', 'unavailable', 'unreachable', 'expired'])
      tryAppOnce({ kind } as InviteView, { ...base, visit: openVisit(fakeHistory()) });
    expect(go).not.toHaveBeenCalled();
  });

  it('in a background tab, waits until the person looks at it, then tries once', async () => {
    const view = await readyView();
    const go = vi.fn();
    const tab = page(false);
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit: openVisit(fakeHistory()),
      page: tab,
      go,
    });
    expect(go).not.toHaveBeenCalled();
    tab.show();
    tab.show();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('a throwing browser never breaks the page', async () => {
    const view = await readyView();
    expect(() => {
      tryAppOnce(view, {
        enabled: true,
        phone: false,
        safari: false,
        visit: openVisit(fakeHistory()),
        page: page(),
        go: () => {
          throw new Error('blocked');
        },
      });
    }).not.toThrow();
  });
});

describe('afterLoad', () => {
  it('runs at once on a loaded page, otherwise only after its load event', async () => {
    const then = vi.fn();
    let load: (() => void) | undefined;
    const target = { addEventListener: (_: 'load', l: () => void) => void (load = l) };
    afterLoad(target, { readyState: 'complete' }, then);
    expect(then).toHaveBeenCalledTimes(1);
    afterLoad(target, { readyState: 'interactive' }, then);
    expect(then).toHaveBeenCalledTimes(1);
    load?.();
    expect(then).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(then).toHaveBeenCalledTimes(2);
  });
});

describe('the visit mark holds nothing of the invite (I-2, I-7)', () => {
  it('is one boolean and one small number, and never changes the address', async () => {
    const short = await shortFor();
    const history = fakeHistory();
    const visit = openVisit(history);
    const view = await evaluateFragment(
      short.code,
      NOW,
      visit.limit(inviteFetcher(() => Promise.resolve(dropResponse(short.object)))),
    );
    tryAppOnce(view, {
      enabled: true,
      phone: false,
      safari: false,
      visit,
      page: page(),
      go: () => undefined,
    });
    expect(history.state).toEqual({ tried: true, fetches: 1 });
    expect(history.urls.every((url) => url === undefined)).toBe(true);
  });

  it('reads a strange state as used up or fresh, never throws', () => {
    for (const state of [null, undefined, 1, 'x', [], { tried: 'yes' }, { fetches: -1 }]) {
      expect(openVisit(fakeHistory(state)).tried()).toBe(false);
    }
    expect(openVisit(fakeHistory({ tried: true })).tried()).toBe(true);
  });
});

describe('opening the page never uses up the invite for the app', () => {
  it('reloading many times takes at most MAX_PAGE_FETCHES of the 20 downloads', async () => {
    const short = await shortFor();
    const fetch = vi.fn(() => Promise.resolve(dropResponse(short.object)));
    const history = fakeHistory();
    for (let load = 0; load < 20; load++) {
      clearShortInviteCache(); // a reload starts with empty memory
      const view = await evaluateFragment(
        short.code,
        NOW,
        openVisit(history).limit(inviteFetcher(fetch)),
      );
      expect(view.kind, String(load)).toBe('ready');
      if (view.kind !== 'ready') return;
      // Past the limit the page still opens the same invite; it only knows no name or expiry.
      expect(view.inviteUrl).toBe(short.link);
      expect(view.inviter === undefined).toBe(load >= MAX_PAGE_FETCHES);
    }
    expect(fetch).toHaveBeenCalledTimes(MAX_PAGE_FETCHES);
    expect(MAX_PAGE_FETCHES).toBeLessThanOrEqual(3);
  });

  it('a failed fetch uses no download and can be tried again', async () => {
    const history = fakeHistory();
    const failing = openVisit(history).limit(() =>
      Promise.reject(new CoreError('invite_fetch_failed', 'x')),
    );
    const short = await shortFor();
    for (let i = 0; i < 6; i++)
      expect((await evaluateFragment(short.code, NOW, failing)).kind).toBe('unreachable');
    expect(history.state).toBeNull();
  });

  it('past the limit a link that is not exactly a short link is still damaged', async () => {
    const history = fakeHistory({ tried: true, fetches: MAX_PAGE_FETCHES });
    const limited = openVisit(history).limit(() => Promise.reject(new Error('never called')));
    for (const bad of [`2.${'A'.repeat(42)}`, `2.${'A'.repeat(42)}B`, `2.${'A'.repeat(43)}'`])
      expect((await evaluateFragment(bad, NOW, limited)).kind, bad).toBe('damaged');
  });
});

describe('the page as built', () => {
  it('has the app links switched on', () => {
    expect(viteConfig).toMatch(/__AGENTLINK_DESKTOP_APP_LINKS__: 'true'/);
  });

  it('never reads the clipboard and keeps nothing in browser storage', () => {
    for (const text of [mainSource, pageHtml]) {
      expect(text).not.toMatch(/clipboard\.read|localStorage|sessionStorage|indexedDB|cookie/i);
    }
  });
});
