// @vitest-environment jsdom
// UPD-5: Settings › Updates in the Mac app with the in-app update on: "Update now" → Downloading
// (progress bar, %) → Checking the new version → "Restart now" → Restarting; a failure says
// why and keeps a quiet download link. Both buttons are POSTs with no body; the page never builds a link.
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ApiClient, ApiResult } from '../../api/client.js';
import {
  APP_UPDATE_INSTALL_PATH,
  APP_UPDATE_PATH,
  APP_UPDATE_RESTART_PATH,
  parseUpdate,
} from './data.js';
import { SETUP_EXIT } from '../start/strings.js';
import { UpdatesPage } from './index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

const DMG =
  'https://github.com/4thtech/agentlink/releases/download/v0.5.3/AgentLink-0.5.3-mac-arm64.dmg';
const base = {
  current: '0.5.2',
  latest: '0.5.3',
  download: DMG,
  install: 'desktop',
  installable: true,
  percent: 0,
  busy: false,
};
const at = (state: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  ...base,
  state,
  ...extra,
});
const ok = (data: unknown): ApiResult<unknown> => ({ kind: 'ok', status: 200, data });

interface Calls {
  posts: { path: string; body: unknown }[];
}
async function mount(
  get: (path: string) => Promise<ApiResult<unknown>>,
  post: (path: string) => Promise<ApiResult<unknown>> = () => Promise.resolve(ok(at('available'))),
): Promise<Calls> {
  const calls: Calls = { posts: [] };
  const api = {
    get,
    post: (path: string, body?: unknown) => {
      calls.posts.push({ path, body });
      return post(path);
    },
  } as unknown as ApiClient;
  await act(async () => {
    root.render(h(UpdatesPage, { api, pollMs: 0 }));
  });
  await settle();
  return calls;
}
const text = (): string => host.textContent ?? '';
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === label);
const fixed =
  (state: string, extra: Record<string, unknown> = {}) =>
  () =>
    Promise.resolve(ok(at(state, extra)));

describe('Settings › Updates, in-app update (UPD-5)', () => {
  it('Update available: the version and Update now', async () => {
    await mount(fixed('available'));
    expect(text()).toContain('AgentLink 0.5.3 is available');
    expect(button('Update now')).toBeDefined();
    expect(text()).not.toContain('Drag AgentLink to the Applications folder');
  });

  it('Up to date', async () => {
    await mount(fixed('current', { latest: '', download: '', installable: false }));
    expect(text()).toContain('AgentLink is up to date.');
    expect(button('Update now')).toBeUndefined();
  });

  it('Update now posts once, with no body, and shows Downloading', async () => {
    let state = 'available';
    const calls = await mount(
      () => Promise.resolve(ok(at(state, state === 'downloading' ? { percent: 10 } : {}))),
      () => {
        state = 'downloading';
        return Promise.resolve(ok(at('downloading', { percent: 0 })));
      },
    );
    await act(async () => {
      button('Update now')?.click();
    });
    await settle();
    expect(calls.posts).toEqual([{ path: APP_UPDATE_INSTALL_PATH, body: undefined }]);
    expect(text()).toContain('Downloading');
  });

  it('Downloading: a progress bar with the percentage', async () => {
    await mount(fixed('downloading', { percent: 42 }));
    const bar = host.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('42');
    expect(bar?.getAttribute('aria-valuemax')).toBe('100');
    expect(text()).toContain('42%');
    expect(button('Update now')).toBeUndefined();
  });

  it('Checking the new version', async () => {
    await mount(fixed('verifying'));
    expect(text()).toContain('Checking the new version');
    expect(button('Restart now')).toBeUndefined();
  });

  it('Ready: Restart now posts once, then Restarting', async () => {
    let state = 'ready';
    const calls = await mount(
      () => Promise.resolve(ok(at(state))),
      () => {
        state = 'restarting';
        return Promise.resolve(ok(at('restarting')));
      },
    );
    expect(text()).toContain('AgentLink 0.5.3 is ready');
    expect(text()).not.toContain('waiting for your approval');
    await act(async () => {
      button('Restart now')?.click();
    });
    await settle();
    expect(calls.posts).toEqual([{ path: APP_UPDATE_RESTART_PATH, body: undefined }]);
    expect(text()).toContain('Restarting');
    expect(button('Restart now')).toBeUndefined();
  });

  it('Ready while the AI waits for the owner: says so before Restart now', async () => {
    await mount(fixed('ready', { busy: true }));
    expect(text()).toContain('waiting for your approval');
    expect(button('Restart now')).toBeDefined();
  });

  it('Restarting', async () => {
    await mount(fixed('restarting'));
    expect(text()).toContain('Restarting');
  });

  // BETA-060-BUGS: after a real failure only: why, in plain words, and the exact file as a quiet link.
  it('a failed update: the reason, how to try again, and a quiet link to the exact file', async () => {
    await mount(fixed('install_failed', { installable: false }));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'AgentLink couldn’t update itself.',
    );
    expect(text()).toContain('You still have AgentLink 0.5.2.');
    expect(text()).toContain('To try again, choose Check for updates.');
    const link = host.querySelector(`a[href="${DMG}"]`);
    expect(link?.textContent).toBe('Download AgentLink 0.5.3');
    expect(link?.className).not.toContain('al-btn');
    expect(link?.closest('details')?.open).toBe(false);
    expect(button('Update now')).toBeUndefined();
  });

  it.each([
    [
      'downloading',
      'The new version couldn’t be downloaded, or AgentLink isn’t allowed to replace itself here.',
    ],
    ['verifying', 'The new version didn’t pass AgentLink’s checks, so it wasn’t installed.'],
    // The shell can still refuse at the last moment (the signed update is checked once more).
    ['restarting', 'AgentLink couldn’t switch to the new version.'],
  ])('a failure seen while %s says where it stopped', async (state, reason) => {
    let reads = 0;
    await mount(() => {
      reads += 1;
      return Promise.resolve(
        ok(reads > 2 ? at('install_failed', { installable: false }) : at(state)),
      );
    });
    expect(text()).toContain(reason);
  });

  it('can’t update where it is open: what to do, a quiet link and no Update now', async () => {
    await mount(fixed('available', { installable: false }));
    expect(button('Update now')).toBeUndefined();
    expect(host.querySelector('a.al-btn')).toBeNull();
    expect(host.querySelector(`a[href="${DMG}"]`)?.closest('details')?.open).toBe(false);
    expect(text()).toContain('Move AgentLink to Applications, then open it again.');
  });

  it('follows the signed check: "checking" first, then Update now; never a download', async () => {
    const seen: string[] = [];
    let reads = 0;
    await mount(() => {
      reads += 1;
      seen.push(text());
      return Promise.resolve(
        ok(
          reads < 3
            ? at('checking', { latest: '', download: '', installable: false })
            : at('available'),
        ),
      );
    });
    expect(button('Update now')).toBeDefined();
    expect(seen.join(' ')).not.toContain('Download');
  });

  it('the page reads the in-app fields strictly', () => {
    expect(parseUpdate(at('downloading', { percent: 101 }))).toBeUndefined();
    expect(parseUpdate(at('downloading', { percent: '5' }))).toBeUndefined();
    expect(parseUpdate(at('available', { percent: 5 }))).toBeUndefined();
    expect(parseUpdate(at('ready', { installable: false }))).toBeUndefined();
    expect(parseUpdate(at('install_failed'))).toBeUndefined();
    expect(parseUpdate(at('ready', { download: 'https://evil.example/x.dmg' }))).toBeUndefined();
    // BROWSER-UPDATE: the browser app has the in-app states too, but only when installable and
    // never with a link (updates-browser.dom.test.ts has the positive cases).
    expect(
      parseUpdate(at('ready', { install: 'npx', download: '', installable: false })),
    ).toBeUndefined();
    expect(parseUpdate(at('ready', { install: 'npx' }))).toBeUndefined();
    expect(parseUpdate(at('ready', { busy: 'yes' }))).toBeUndefined();
    expect(parseUpdate(at('ready'))).toMatchObject({ state: 'ready', installable: true });
    expect(APP_UPDATE_PATH).toBe('/api/ui/app-update');
  });
});

// WIN-INAPP-UPDATE: the Windows app gets the same Update now; the setup link only after a failure.
describe('the Windows app: Update now, the download link only as the fallback', () => {
  const SETUP =
    'https://github.com/4thtech/agentlink/releases/download/v0.5.3/AgentLink-0.5.3-win-x64-setup.exe';
  it('shows Update now (no download steps) and posts the install', async () => {
    const calls = await mount(() => Promise.resolve(ok(at('available', { download: SETUP }))));
    expect(button('Update now')).toBeDefined();
    expect(text()).not.toContain('Download update');
    expect(text()).not.toContain('Run anyway');
    await act(async () => {
      button('Update now')!.click();
    });
    await settle();
    expect(calls.posts.map((c) => c.path)).toContain(APP_UPDATE_INSTALL_PATH);
  });
  // WIN-UPDATE (owner, 21 Nov 2026): in the Windows app window, an installable update shows
  // Update now and never the manual "Download the new version" card beside it.
  it('in the Windows app window: Update now and no manual download card', async () => {
    const get = (): Promise<ApiResult<unknown>> =>
      Promise.resolve(ok(at('available', { download: SETUP })));
    await act(async () => {
      root.render(
        h(UpdatesPage, {
          api: { get } as unknown as ApiClient,
          pollMs: 0,
          os: 'windows',
          desktop: true,
        }),
      );
    });
    await settle();
    expect(button('Update now')).toBeDefined();
    expect(text()).toContain('AgentLink 0.5.3 is available');
    expect(
      [...host.querySelectorAll('a')].find(
        (a) => a.textContent?.trim() === SETUP_EXIT.windowsDownload,
      ),
    ).toBeUndefined();
  });
  it('after a failed update: the reason with the setup link', async () => {
    await mount(() =>
      Promise.resolve(ok(at('install_failed', { download: SETUP, installable: false }))),
    );
    expect(text()).toContain('AgentLink couldn’t update itself.');
    expect(host.querySelector(`a[href="${SETUP}"]`)).not.toBeNull();
    expect(button('Update now')).toBeUndefined();
  });
});
