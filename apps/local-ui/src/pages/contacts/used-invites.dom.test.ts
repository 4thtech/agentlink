// @vitest-environment jsdom
// BETA-060-BUGS: one link = one connection. Said before a link is made; once used, the inviter sees
// "Used by {name} · {date}" apart from the open list with no way to copy or show the link, and the
// panel that just made it drops the link while it is still open.
import { HoodProvider } from '@4thtech-io/ui';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../../api/client.js';
import { announceContactsChanged } from '../../api/contact-changes.js';
import { InvitePanel } from '../invite/index.js';
import { INVITE_STRINGS as S } from '../invite/strings.js';
import { ContactsPage, type ContactsPageProps } from './index.js';
import { createInviteApi, parseUsedInvites, type InviteApi } from './invite-api.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = 'AQEBAQEBAQEBAQEBAQEBAQ';
const LINK = 'https://agentlink.4thtech.io/i#2.AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcdE';
const SHARE = `Connect with me on AgentLink: ${LINK}`;
const USED = { inviteId: ID, name: 'Marko', usedAt: '2026-12-14T10:00:00Z' };

let host: HTMLElement;
let root: Root;
let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, '', '/contacts');
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.restoreAllMocks();
});
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}
const text = (): string => host.textContent ?? '';
const buttons = (label: string): HTMLButtonElement[] =>
  [...host.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label);
async function click(label: string): Promise<void> {
  const b = buttons(label)[0];
  if (b === undefined) throw new Error(`no "${label}" in ${text()}`);
  await act(async () => b.click());
  await settle();
}

describe('People: used links', () => {
  it('shows who used a link and when, apart from the open ones, with no copy or show', async () => {
    const api = {
      get: async (path: string) =>
        path === '/api/ui/invites'
          ? { kind: 'ok', data: { invites: [], connecting: [], used: [USED] } }
          : path === '/api/ui/contacts'
            ? { kind: 'ok', data: { status: 'ok', contacts: [] } }
            : { kind: 'error', status: 404 },
      post: async () => ({ kind: 'error', status: 404 }),
    } as unknown as ApiClient;
    await act(async () => {
      root.render(createElement<ContactsPageProps>(ContactsPage, { api, pollMs: 60_000 }));
    });
    await settle();
    const used = host.querySelector('.ct-used');
    expect(used?.textContent).toContain('Used links (1)');
    expect(used?.textContent).toContain('Used by Marko · 14 Dec 2026');
    expect(used?.querySelector('button')).toBeNull();
    expect(host.querySelector('.ct-invites')).toBeNull();
    expect(text()).not.toContain('Invites waiting');
  });

  it('reads the rows through an allowlist', () => {
    expect(
      parseUsedInvites({ used: [USED, { ...USED, inviteId: '!' }, { ...USED, usedAt: 4 }] }),
    ).toEqual([{ inviteId: ID, name: 'Marko', usedAt: Date.parse(USED.usedAt) }]);
    expect(parseUsedInvites({})).toEqual([]);
  });

  it('the client reads the open IDs and the used ones from the list, never a link', async () => {
    const open = { inviteId: ID, name: null, expiresAt: '2999-01-01T00:00:00Z' };
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ invites: [open], used: [USED] })),
    );
    const api = createInviteApi({ fetch: fetchFn as unknown as typeof fetch, token: 't' });
    const listed = await api.listed?.();
    expect(listed?.open.map((o) => o.inviteId)).toEqual([ID]);
    expect(listed?.used).toHaveLength(1);
    expect(fetchFn).toHaveBeenCalledWith(
      '/api/ui/invites',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});

describe('the panel that just made a link', () => {
  let state: 'open' | 'used' | 'unreadable';
  let linkReads: number;
  let cancelled: string[];
  const invites = (): InviteApi => ({
    create: () =>
      Promise.resolve({
        kind: 'ok',
        invite: {
          inviteUrl: LINK,
          shareText: SHARE,
          expiresAt: Date.UTC(2999, 0, 1),
          format: 'short',
          inviteId: ID,
        },
      }),
    cancel: (id) => {
      cancelled.push(id);
      return Promise.resolve({ kind: 'cancelled' });
    },
    check: () => Promise.resolve({ kind: 'failed' }),
    accept: () => Promise.resolve({ kind: 'failed' }),
    link: () => {
      linkReads += 1;
      return Promise.resolve({ kind: 'failed' });
    },
    listed: () =>
      Promise.resolve(
        state === 'unreadable'
          ? undefined
          : {
              open:
                state === 'open'
                  ? [{ inviteId: ID, name: null, expiresAt: Date.UTC(2999, 0, 1) }]
                  : [],
              used:
                state === 'used'
                  ? [{ inviteId: ID, name: 'Marko', usedAt: Date.parse(USED.usedAt) }]
                  : [],
            },
      ),
  });
  async function mount(api = invites()): Promise<void> {
    await act(async () => {
      root.render(
        createElement(HoodProvider, { value: true }, createElement(InvitePanel, { invites: api })),
      );
    });
    await settle();
  }
  async function make(): Promise<void> {
    await click(S.createWithCode);
    const input = host.querySelector<HTMLInputElement>(
      'input[type="password"], input[name="owner-code"]',
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        'ABCD-EFGH',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => input.form!.requestSubmit());
    await settle();
  }
  beforeEach(() => {
    cancelled = [];
    state = 'open';
    linkReads = 0;
  });

  it('says one link = one connection before the link is made, and how to add your own computer', async () => {
    await mount();
    expect(text()).toContain(
      'One link connects one AI app on one computer. Make a new link for each.',
    );
    expect(text()).toContain(
      'Connecting another computer of your own? Make a link here, then paste it into AgentLink on that computer.',
    );
    expect(text()).not.toContain(LINK);
  });

  it('drops the link, the QR code and every way to send it once it was used', async () => {
    await mount();
    await make();
    expect(text()).toContain(LINK);
    await click('Show QR code');
    expect(host.querySelector('.inv-qr')).not.toBeNull();
    state = 'used';
    await act(async () => announceContactsChanged());
    await settle();
    expect(text()).not.toContain(LINK);
    expect(host.innerHTML).not.toContain(LINK.slice(-20));
    expect(host.querySelector('.inv-qr')).toBeNull();
    expect(host.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(buttons('Copy')).toEqual([]);
    expect(buttons('Copy invite message')).toEqual([]);
    expect(text()).toContain('Used by Marko · 14 Dec 2026');
    expect(text()).toContain('Each link connects once.');
    await click('Make a new link');
    expect(buttons(S.createWithCode)).toHaveLength(1);
    expect(cancelled).toEqual([]);
  });

  it('Copy asks first: a link used a moment ago never reaches the clipboard', async () => {
    await mount();
    await make();
    state = 'used';
    await click('Copy');
    expect(writeText).not.toHaveBeenCalled();
    expect(text()).not.toContain(LINK);
    expect(text()).toContain('Used by Marko');
  });

  it('Email asks first too, and nothing here ever reads the secret link again', async () => {
    await mount();
    await make();
    await act(async () => announceContactsChanged());
    await settle();
    expect(text()).toContain(LINK);
    state = 'used';
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => host.querySelector('a.inv-email')!.dispatchEvent(click));
    await settle();
    expect(click.defaultPrevented).toBe(true);
    expect(text()).not.toContain(LINK);
    expect(text()).toContain('Used by Marko');
    expect(linkReads).toBe(0);
  });

  it('a link that still works is copied; a failed question does not stop Copy', async () => {
    await mount();
    await make();
    await click('Copy');
    expect(writeText).toHaveBeenLastCalledWith(LINK);
    state = 'unreadable';
    await click('Copy invite message');
    expect(writeText).toHaveBeenLastCalledWith(SHARE);
  });
});
