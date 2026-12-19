// @vitest-environment jsdom
// M1-11s-a: every route renders its page inside the shared layout, the menu marks the current
// section and a click changes the page without a reload.
// W4-SHELL-V2 (Decisions 49–51): the sections Home (`/`), Agents (`/agents`, `/agents/<name>`),
// Activity (`/activity`, `/activity/live`) and Settings (`/settings/<page>`); Advanced
// (`/advanced/<page>`) while Under the hood is on; Get started (`/start/<step>`) in the focused shell.
// Same routes in both layers. Old paths redirect. All routes point at today's pages; the section
// builders replace the page bodies in their own folders and never touch the router or the menu.
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setConnectionState } from './layout/index.js';
import { resetSettingsModeForTests } from './layout/settings-mode.js';
import {
  ADVANCED_SECTIONS,
  REDIRECTS,
  SECTIONS,
  SETTINGS_PAGES,
  goToEntries,
  sectionOf,
  titleOf,
} from './nav.js';
import { isAppPagePath } from '@4thtech-io/types/ui-contract/app-pages';
import { COMPACT_PATH } from './pages/compact/open.js';
import { AppRoutes, ROUTES } from './router.js';
import { detectPlatform } from './pages/first-run/passkey.js';
import { SENSOR } from './pages/first-run/strings.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  resetSettingsModeForTests();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Mounts without waiting for any read (what shows before the server answers). */
function mountNow(path: string): void {
  history.replaceState(null, '', path);
  act(() => root.render(h(AppRoutes)));
}

/** FIRSTRUN-EXIT: the shell waits for its owner read (here unanswered, so every page shows). */
async function mountAt(path: string): Promise<void> {
  history.replaceState(null, '', path);
  act(() => root.render(h(AppRoutes)));
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

const rail = (): Element | null => host.querySelector('nav.al-rail');
const currentSection = (): string | null | undefined =>
  host.querySelector('nav.al-rail a[aria-current="page"]')?.getAttribute('aria-label');

/** Path, the page's own heading (today's page), and the section marked current. */
const EXPECTED: ReadonlyArray<readonly [string, string, string | null]> = [
  ['/', 'Home', 'Home'],
  ['/agents', 'My IDs', 'My IDs'],
  // W7-ID-B3 (D-144): the same page under its new name.
  ['/ids', 'My IDs', 'My IDs'],
  ['/activity', 'Activity', 'Activity'],
  ['/activity/live', 'Live activity stream', null],
  // WP-N1 (design-1112 §2.2): `/people` is the page's path; `/contacts` stays as an alias.
  ['/people', 'People', 'People'],
  ['/contacts', 'People', 'People'],
  ['/settings', 'Settings', 'Settings'],
  ['/settings/backup', 'Backup & restore', 'Settings'],
  // UX1113 WP-S2: the title carries the sensor's word for the platform the test runs on.
  [
    '/settings/touch-id',
    `${SENSOR[detectPlatform()].replace(/^./, (c) => c.toUpperCase())} & master code`,
    'Settings',
  ],
  ['/settings/apps', 'AI apps', 'Settings'],
  ['/settings/files', 'Files', 'Settings'],
  ['/settings/storage', 'Storage', 'Settings'],
  // DESK051-UPD: Settings > Updates (listed in the desktop app only; the route always exists).
  ['/settings/updates', 'Updates', 'Settings'],
  ['/settings/appearance', 'Appearance', 'Settings'],
  // N6: Settings › Notifications is a page now (no longer a redirect to Settings home).
  ['/settings/notifications', 'Notifications', 'Settings'],
  ['/settings/rules', 'Rules', 'Settings'],
  ['/settings/proofs', 'Proofs & credits', 'Settings'],
  ['/advanced/network', 'Message network', null],
  ['/advanced/diagnostics', 'Diagnostics', null],
  ['/advanced/map', 'Connections map', null],
];
const FOCUSED = [
  '/start/app',
  '/start/connect',
  '/start/connected',
  '/start/files',
  '/start/invite',
  '/settings/join',
  '/restore/kit',
  '/restore/check',
  '/restore/move',
  // OWNER-START-OVER (D-153): start over on this computer.
  '/restore/start-over',
];

describe('routes', () => {
  it('declares exactly the shell routes', async () => {
    expect(ROUTES.map((r) => r.path).sort()).toEqual(
      [...EXPECTED.map(([p]) => p), ...FOCUSED].sort(),
    );
  });

  it.each(EXPECTED)('%s renders its page inside the layout', async (path, heading, section) => {
    await mountAt(path);
    expect(rail()).not.toBeNull();
    expect(host.querySelector('header.al-top')).not.toBeNull();
    expect(host.querySelector('footer.al-statusbar')).not.toBeNull();
    expect(host.querySelector('main h1')?.textContent).toBe(heading);
    // BETA-060-DESIGN: in Settings the menu is the settings list, so the mark is on the page itself.
    if (section === 'Settings') {
      expect(rail()?.getAttribute('aria-label')).toBe('Settings pages');
      expect(host.querySelector('nav.al-rail a[aria-current="page"]')?.getAttribute('href')).toBe(
        path,
      );
    } else if (section !== null) expect(currentSection()).toBe(section);
  });

  it.each(FOCUSED)(
    '%s renders in the focused shell: no top bar, menu or status bar',
    async (path) => {
      await mountAt(path);
      expect(rail()).toBeNull();
      expect(host.querySelector('header.al-top')).toBeNull();
      expect(host.querySelector('main.al-first-run')).not.toBeNull();
    },
  );

  it('shows one agent at /agents/<name> on the Agents page (W4-AGENTS: its own page)', async () => {
    await mountAt('/agents/work');
    expect(location.pathname).toBe('/agents/work');
    // The Agents page draws the agent's page (its heading is the agent's label once read).
    expect(host.querySelector('main .ag-page')).not.toBeNull();
    expect(currentSection()).toBe('My IDs');
  });

  it('R1-UI-17: each page sets its own document title', async () => {
    await mountAt('/people');
    expect(document.title).toBe('People · AgentLink');
    await mountAt('/activity');
    expect(document.title).toBe('Activity · AgentLink');
  });

  it('shows the not-found state for an unknown path, still in the layout', async () => {
    await mountAt('/settings/nope');
    expect(rail()).not.toBeNull();
    expect(host.querySelector('main .al-empty')).not.toBeNull();
    await mountAt('/agents/Not_A_Name');
    expect(host.querySelector('main .al-empty')).not.toBeNull();
  });

  it('shows Home at / (every approval link points there; the approval card sits on top), with Home current', async () => {
    await mountAt('/');
    expect(location.pathname).toBe('/');
    expect(host.querySelector('main h1')?.textContent).toBe('Home');
    expect(currentSection()).toBe('Home');
  });

  it('keeps /approve/<id> unchanged, with Home current', async () => {
    await mountAt(`/approve/apr_${'A'.repeat(22)}`);
    expect(location.pathname).toBe(`/approve/apr_${'A'.repeat(22)}`);
    expect(currentSection()).toBe('Home');
  });

  it('shows not-found for an /approve path that is not an approval ID', async () => {
    await mountAt('/approve/nope');
    expect(host.querySelector('main .al-empty')).not.toBeNull();
  });

  it.each([
    ['/first-run', '/start/app'],
    ['/start', '/start/app'],
    ['/settings/home', '/'],
    ['/settings/agents', '/agents'],
    ['/settings/activity', '/activity'],
    ['/settings/advanced', '/advanced/network'],
    ['/settings/about', '/advanced/diagnostics'],
    ['/settings/messages', '/'],
    ['/inbox', '/'],
    ['/settings/contacts', '/people'],
    ['/settings/passkeys', '/settings/backup'],
    ['/advanced', '/advanced/network'],
    // BETA-060: one home for Rules and for Proofs & credits.
    ['/advanced/rules', '/settings/rules'],
    ['/advanced/proofs', '/settings/proofs'],
  ])('keeps the old path %s working: it goes to %s', async (from, to) => {
    expect(REDIRECTS[from]).toBe(to);
    await mountAt(from);
    expect(location.pathname).toBe(to);
  });
});

describe('the sections (nav.ts)', () => {
  it('Home, People, My IDs, Activity, Settings; Advanced holds four pages', async () => {
    expect(SECTIONS.map((s) => [s.label, s.path])).toEqual([
      ['Home', '/'],
      ['People', '/people'],
      ['My IDs', '/ids'],
      ['Activity', '/activity'],
      ['Settings', '/settings'],
    ]);
    expect(ADVANCED_SECTIONS.map((s) => [s.label, s.path])).toEqual([
      ['Live activity', '/activity/live'],
      ['Message network', '/advanced/network'],
      ['Diagnostics', '/advanced/diagnostics'],
      ['Connections map', '/advanced/map'],
    ]);
  });

  it('Settings (A9) in order, ending with Advanced', async () => {
    expect(SETTINGS_PAGES.map((p) => p.label)).toEqual([
      'Backup & restore',
      'Touch ID & master code',
      'AI apps',
      'Files folder',
      'Storage',
      'Appearance',
      // N6.
      'Notifications',
      'Rules',
      'Proofs & credits',
      // REL051-UPD2: one Updates page in the desktop app and the browser app.
      'Updates',
      'Advanced',
    ]);
  });

  it('keeps every label in plain words (11 §5)', async () => {
    const text = [
      ...SECTIONS.map((s) => s.label),
      ...ADVANCED_SECTIONS.map((s) => s.label),
      ...SETTINGS_PAGES.map((p) => p.label),
      ...goToEntries(true).map((e) => e.label),
    ].join(' ');
    expect(text).not.toMatch(/wallet|gas|seed|transaction|chain|address|hash/i);
  });

  it('names the section of a path, and its title', async () => {
    expect(sectionOf('/')).toBe('home');
    expect(sectionOf('/agents/work')).toBe('agents');
    expect(sectionOf('/activity/live')).toBe('live');
    expect(sectionOf('/settings/rules')).toBe('settings');
    expect(sectionOf('/advanced/network')).toBe('network');
    expect(titleOf('/settings/rules')).toBe('Rules');
    expect(titleOf('/start/connect')).toBe('Get started');
    expect(titleOf('/agents/work')).toBe('My IDs');
    expect(titleOf('/ids/work')).toBe('My IDs');
    expect(sectionOf('/people')).toBe('people');
    expect(sectionOf('/contacts')).toBe('people');
    expect(titleOf('/people')).toBe('People');
    expect(sectionOf('/ids/work')).toBe('agents');
  });

  // BETA-060-DESIGN (owner): one menu at a time. In Settings (its index too) the settings list is the
  // menu, with Back on top; the app menu is not there as well.
  it('in Settings the settings list replaces the app menu', async () => {
    await mountAt('/settings/rules');
    expect(host.querySelectorAll('nav.al-rail')).toHaveLength(1);
    const side = host.querySelector('nav[aria-label="Settings pages"]');
    const hrefs = [...(side?.querySelectorAll('a') ?? [])].map((a) => a.getAttribute('href'));
    expect(hrefs.slice(0, 2)).toEqual(['/', '/settings']);
    expect(hrefs).toEqual(expect.arrayContaining(SETTINGS_PAGES.map((p) => p.path)));
    expect(side?.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe(
      '/settings/rules',
    );
    await mountAt('/settings');
    expect(host.querySelector('nav[aria-label="Sections"]')).toBeNull();
    expect(
      host
        .querySelector('nav[aria-label="Settings pages"] a[aria-current="page"]')
        ?.getAttribute('href'),
    ).toBe('/settings');
    await mountAt('/agents');
    expect(host.querySelector('nav[aria-label="Settings pages"]')).toBeNull();
    expect(host.querySelector('nav[aria-label="Sections"]')).not.toBeNull();
  });

  it('changes page on a click without a reload and moves the current mark', async () => {
    await mountAt('/');
    const link = host.querySelector<HTMLAnchorElement>('nav.al-rail a[href="/activity"]');
    act(() => {
      link?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(location.pathname).toBe('/activity');
    expect(host.querySelector('main h1')?.textContent).toBe('Activity');
    expect(currentSection()).toBe('Activity');
    expect(host.querySelectorAll('nav.al-rail [aria-current="page"]')).toHaveLength(1);
  });

  it('follows the browser back button', async () => {
    await mountAt('/activity');
    act(() => {
      history.pushState(null, '', '/settings/backup');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(host.querySelector('main h1')?.textContent).toBe('Backup & restore');
  });
});

describe('the status bar (kept)', () => {
  it('shows Checking… (never Connected or Paused) before the server reports', () => {
    mountNow('/settings/rules');
    const bar = host.querySelector('footer.al-statusbar')?.textContent ?? '';
    expect(bar).toContain('Checking…');
    expect(bar).not.toContain('Connected');
    expect(bar).not.toContain('Paused');
  });

  it('shows Not connected after offline and does not turn Connected on the online event', async () => {
    await mountAt('/settings/rules');
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(host.querySelector('footer.al-statusbar')?.textContent).toContain('Not connected');
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    const bar = host.querySelector('footer.al-statusbar')?.textContent ?? '';
    expect(bar).toContain('Checking…');
    expect(bar).not.toContain('Connected');
  });

  it('shows Connected only when the server reports healthy', async () => {
    await mountAt('/settings/rules');
    act(() => setConnectionState('connected'));
    expect(host.querySelector('footer.al-statusbar')?.textContent).toContain('Connected');
    act(() => setConnectionState('unknown'));
  });
});

describe('compact view route (UX2-h)', () => {
  it('serves /settings/compact without the shell, so a small window has no menu', async () => {
    await mountAt('/settings/compact');
    expect(rail()).toBeNull();
    expect(host.querySelector('footer.al-statusbar')).toBeNull();
  });

  it('adds no route to the shell list or the menu', async () => {
    expect(ROUTES.some((r) => r.path.includes('compact'))).toBe(false);
    expect(SECTIONS.some((s) => s.path.includes('compact'))).toBe(false);
  });
});

// UX1113-QA-HOST (B1): a reload asks the app host for the path itself, so every path the router
// shows must be on the host's one list of app pages (types ui-contract/app-pages.ts).
describe('reload: every routed path is an app page on the host', () => {
  it('ROUTES, redirects, the menus, one ID and the compact view are all on the list', async () => {
    const paths = [
      ...ROUTES.map((r) => r.path),
      ...Object.keys(REDIRECTS),
      ...Object.values(REDIRECTS),
      ...SECTIONS.map((s) => s.path),
      ...ADVANCED_SECTIONS.map((s) => s.path),
      ...SETTINGS_PAGES.map((p) => p.path),
      COMPACT_PATH,
      '/agents/work',
      '/ids/work',
    ].map((p) => p.split('?')[0] as string);
    for (const path of paths) expect(isAppPagePath(path), path).toBe(true);
  });

  it('an unknown path shows Page not found with a way back to Home', async () => {
    await mountAt('/nope');
    const main = host.querySelector('main');
    expect(main?.textContent).toContain('Page not found');
    const home = [...(main?.querySelectorAll('a') ?? [])].find(
      (a) => a.textContent === 'Go to Home',
    );
    expect(home?.getAttribute('href')).toBe('/');
  });
});
