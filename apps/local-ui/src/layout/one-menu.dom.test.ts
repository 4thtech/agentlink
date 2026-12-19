// @vitest-environment jsdom
// BETA-060-DESIGN (owner decisions; DESIGN.md): one menu at a time (in Settings the settings list is
// the menu, Back on top, collapsed and on a phone too), the sun and moon beside Under the hood, and
// the one invite pair, in Go to as well.
import axe from 'axe-core';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { goToEntries, HAVE_LINK_PATH, INVITE_PATH, SETTINGS_PAGES } from '../nav.js';
import { PASTE_HREF } from '../pages/invite/paste-entry.js';
import { getPrefs, resetPrefsForTests, setPref } from '../prefs/index.js';
import { InviteActions } from './invite-actions.js';
import { SectionRail, SectionSheet } from './section-menu.js';
import { resetSettingsModeForTests, settingsMode } from './settings-mode.js';
import { themeShown, toggleTheme } from './theme.js';
import { ThemeButton } from './top-bar.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  resetPrefsForTests();
  resetSettingsModeForTests();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  resetPrefsForTests();
});

const rail = (path: string, expanded: boolean, hood = false): void => {
  act(() =>
    root.render(
      h(SectionRail, {
        path,
        hood,
        expanded,
        onToggle: () => undefined,
        settings: settingsMode(path, hood, true),
      }),
    ),
  );
};
const links = (): HTMLAnchorElement[] => [...host.querySelectorAll<HTMLAnchorElement>('a')];

describe('settingsMode: which menu, and where Back goes', () => {
  it('Back goes to the last page outside Settings, Home at first', () => {
    expect(settingsMode('/settings', false, true)).toMatchObject({ on: true, back: '/' });
    expect(settingsMode('/people', false, true).on).toBe(false);
    settingsMode('/settings', false, true);
    expect(settingsMode('/settings/rules', false, true)).toMatchObject({
      on: true,
      back: '/people',
    });
  });
  it('Message network keeps the menu it was opened from', () => {
    settingsMode('/settings', true, true);
    expect(settingsMode('/advanced/network', true, true).on).toBe(true);
    settingsMode('/advanced/diagnostics', true, true);
    expect(settingsMode('/advanced/network', true, true).on).toBe(false);
    resetSettingsModeForTests();
    expect(settingsMode('/advanced/network', false, true).on).toBe(true);
  });
  it('Back to Message network leaves Settings', () => {
    settingsMode('/advanced/diagnostics', true, true);
    settingsMode('/advanced/network', true, true);
    expect(settingsMode('/settings', true, true).back).toBe('/advanced/network');
    expect(settingsMode('/advanced/network', true, true).on).toBe(false);
  });
});

describe('Back never leaves the app (a Back link is a raw address)', () => {
  // The address bar decides the path: "//evil.example" as a link is another site.
  for (const address of [
    '//evil.example',
    '/\\evil.example',
    '/%2F%2Fevil.example',
    '/%5Cevil.example',
    '/no-such-page',
  ]) {
    it(`${address} is not kept; Back stays on the last page of the app`, async () => {
      // The whole app at that address, then Settings, as the router draws them.
      vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
      const { AppRoutes } = await import('../router.js');
      // jsdom refuses `pushState(null, '', '//evil.example')` on origin grounds, so name the origin.
      const go = async (path: string): Promise<void> => {
        await act(async () => {
          history.pushState(null, '', `${location.origin}${path}`);
          window.dispatchEvent(new PopStateEvent('popstate'));
        });
      };
      await go('/activity');
      await act(async () => root.render(h(AppRoutes)));
      await go(address);
      await go('/settings');
      const back = host.querySelector<HTMLAnchorElement>('.al-rail-back');
      expect(back?.getAttribute('href')).toBe('/activity');
      expect(back === null ? '' : new URL(back.href).origin).toBe(location.origin);
      await go('/');
    });
  }
});

describe('the settings menu', () => {
  it('open: Back first, then every settings page once, in named groups', () => {
    rail('/settings/backup', true);
    expect(links()[0]?.textContent).toBe('Back');
    const hrefs = links().map((a) => a.getAttribute('href'));
    for (const p of SETTINGS_PAGES) expect(hrefs.filter((x) => x === p.path)).toHaveLength(1);
    expect([...host.querySelectorAll('[role="group"]')].map((g) => g.ariaLabel)).toEqual([
      'Safety',
      'Your AI',
      'This app',
    ]);
    expect(host.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });
  it('collapsed: every icon keeps its name and a tooltip, Back too', async () => {
    rail('/settings/backup', false);
    for (const a of links()) {
      expect(a.textContent).toBe('');
      expect(a.getAttribute('aria-label')).toBeTruthy();
      expect(a.title).toBe(a.getAttribute('aria-label'));
    }
    expect(links()[0]?.title).toBe('Back');
    expect((await axe.run(host, { runOnly: ['wcag2a', 'wcag2aa'] })).violations).toEqual([]);
  });
  it('Back carries the approvals waiting, so Settings never hides them', () => {
    act(() =>
      root.render(
        h(SectionRail, {
          path: '/settings',
          hood: false,
          expanded: false,
          waiting: 2,
          onToggle: () => undefined,
          settings: settingsMode('/settings', false, true),
        }),
      ),
    );
    expect(links()[0]?.getAttribute('aria-label')).toBe('Back, 2 waiting for you');
  });
  it('is one list of plain links and one button, in reading order for the keyboard', () => {
    rail('/settings/backup', true);
    const stops = [...host.querySelectorAll<HTMLElement>('a, button')];
    expect(stops.every((el) => el.tabIndex === 0)).toBe(true);
    expect(host.querySelectorAll('button')).toHaveLength(1);
  });
  it('on a phone the sheet is the settings list, with Back', () => {
    act(() =>
      root.render(
        h(SectionSheet, {
          path: '/settings/rules',
          hood: false,
          settings: settingsMode('/settings/rules', false, true),
        }),
      ),
    );
    act(() => host.querySelector<HTMLButtonElement>('.al-topnav-btn')?.click());
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Settings pages');
    expect(links()[0]?.textContent).toBe('Back');
    expect(links().some((a) => a.textContent === 'People')).toBe(false);
    expect(document.activeElement?.textContent).toBe('Rules');
  });
});

describe('the theme button', () => {
  const light = (matches: boolean): void => {
    vi.stubGlobal('matchMedia', () => ({
      matches,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  };
  it('switches to the other theme and names what it does', () => {
    light(true);
    act(() => root.render(h(ThemeButton)));
    const button = host.querySelector('button');
    expect(button?.getAttribute('aria-label')).toBe('Switch to dark theme');
    act(() => button?.click());
    expect(getPrefs().theme).toBe('dark');
    expect(button?.getAttribute('aria-label')).toBe('Switch to light theme');
  });
  it('follows the computer until a theme is chosen', () => {
    light(false);
    expect(themeShown()).toBe('dark');
    setPref('theme', 'light');
    expect(themeShown()).toBe('light');
    toggleTheme();
    expect(getPrefs().theme).toBe('dark');
  });
});

describe('the invite pair', () => {
  it('is Invite someone (primary), then Have an invite link? (secondary)', () => {
    act(() => root.render(h(InviteActions)));
    expect(links().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Invite someone', INVITE_PATH],
      ['Have an invite link?', HAVE_LINK_PATH],
    ]);
    expect(links()[0]?.className).toContain('al-btn-primary');
    expect(links()[1]?.className).toContain('al-btn-secondary');
    expect(HAVE_LINK_PATH).toBe(PASTE_HREF);
  });
  it('a page can open them in place; a modified click still opens a tab', () => {
    const onInvite = vi.fn();
    act(() => root.render(h(InviteActions, { onInvite })));
    const click = (init: MouseEventInit): boolean =>
      links()[0]!.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ...init }),
      );
    act(() => void click({}));
    expect(onInvite).toHaveBeenCalledTimes(1);
    host.addEventListener('click', (e) => e.preventDefault());
    act(() => void click({ metaKey: true }));
    expect(onInvite).toHaveBeenCalledTimes(1);
  });
  it('both are in Go to, with Switch theme', () => {
    const labels = goToEntries(false).map((e) => e.label);
    expect(labels).toEqual(
      expect.arrayContaining(['Invite someone', 'Have an invite link?', 'Switch theme']),
    );
  });
});
