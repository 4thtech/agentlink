// @vitest-environment jsdom
// AGREE-NOTIFY (D-160; 08 §1; 11 §5.16; I-5): the notification centre's ask rows. A row names only
// the contact (the owner's own name, else "a contact") and a fixed phrase; never the statement. A
// click opens that person's conversation on Home (the card), never confirms anything.
import { lintVocabulary } from '@4thtech-io/ui';
import axe from 'axe-core';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationList } from '../api/notifications.js';
import { resetAttentionForTests } from './attention.js';
import { NotificationBell, targetOf } from './notification-centre.js';
import { NOTIFY_STRINGS as S } from './notification-strings.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = `0x${'a'.repeat(40)}`;
const B = `0x${'b'.repeat(40)}`;
const NOW = 1_800_000_000;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  document.head.innerHTML = '<meta name="agentlink-csrf" content="tok">';
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  resetAttentionForTests();
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response('{"status":"done"}', { status: 200 }))),
  );
  history.replaceState(null, '', '/settings');
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const ITEMS: NotificationList['items'] = [
  { id: `confirm-${A}`, kind: 'confirm', ref: A, count: 3, at: NOW - 30, read: false },
  { id: `confirm-${B}`, kind: 'confirm', ref: B, count: 1, at: NOW - 40, read: false },
  { id: `agreed-${A}`, kind: 'agreed', ref: A, count: 1, at: NOW - 50, read: false },
  { id: `declined-${A}`, kind: 'declined', ref: A, count: 1, at: NOW - 60, read: false },
  { id: `withdrawn-${A}`, kind: 'withdrawn', ref: A, count: 1, at: NOW - 70, read: false },
];
const LIST: NotificationList = { items: ITEMS, unread: ITEMS.length, approvals: 0 };

async function openCentre(): Promise<HTMLElement> {
  await act(async () => {
    root.render(
      h(NotificationBell, {
        path: '/settings',
        read: () => Promise.resolve(LIST),
        names: () => Promise.resolve(new Map([[A, 'Marko']])),
        now: () => NOW,
      }),
    );
  });
  await act(async () => {
    host.querySelector<HTMLButtonElement>('.al-nc-bell')?.click();
  });
  return host.querySelector<HTMLElement>('[role="menu"]') as HTMLElement;
}

describe('AGREE-NOTIFY: ask rows in the centre', () => {
  it('the 11 §5.16 sentences, the owner-given name only, never the text; axe clean', async () => {
    const menu = await openCentre();
    const rows = [...menu.querySelectorAll<HTMLElement>('.al-nc-row')];
    expect(rows.map((r) => r.dataset['kind'])).toEqual([
      'confirm',
      'confirm',
      'agreed',
      'declined',
      'withdrawn',
    ]);
    expect(rows[0]?.querySelector('b')?.textContent).toBe('Marko');
    expect(rows[0]?.textContent).toContain('Marko asks you to confirm 3 things');
    expect(rows[1]?.textContent).toContain('A contact asks you to confirm');
    expect(rows[1]?.querySelector('b')).toBeNull();
    expect(rows[2]?.textContent).toContain('Marko confirmed · Proof recorded');
    expect(rows[3]?.textContent).toContain('Marko declined');
    expect(rows[4]?.textContent).toContain('Marko withdrew their ask');
    expect(menu.textContent).not.toContain('0x');
    const AXE = { rules: { 'color-contrast': { enabled: false } } };
    expect((await axe.run(host, AXE)).violations).toEqual([]);
  });

  it('a click opens the person on Home at the ask card (&ask), never a confirm route', async () => {
    for (const item of ITEMS) expect(targetOf(item)).toBe(`/#person=${item.ref ?? ''}&ask`);
    const menu = await openCentre();
    await act(async () => {
      menu.querySelector<HTMLElement>('[data-kind="confirm"]')?.click();
    });
    expect(location.pathname).toBe('/');
    expect(location.hash).toBe(`#person=${A}&ask`);
  });

  it('plain words (11 §5): no contract, sign, notarize, wallet, gas or transaction', () => {
    const words = [
      S.confirm(1),
      S.confirm(4),
      S.agreed,
      S.declined,
      S.withdrawn,
      S.aContactStart,
    ].join(' ');
    expect(lintVocabulary(words)).toEqual([]);
    expect(words).not.toMatch(/contract|\bsign|notari[sz]e|legally/i);
  });
});
