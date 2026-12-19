// @vitest-environment jsdom
// UX2-f2: the pulse and the activity word in Contacts, and "Most active" (b11 §24; D-137).
import axe from 'axe-core';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../api/client.js';
import { resetPrefsForTests } from '../../prefs/store.js';
import { ContactsPage, type ContactsPageProps } from './index.js';
import { createOwnerClient } from './owner.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  resetPrefsForTests();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  fillers = 0;
  act(() => root.unmount());
  host.remove();
  document.documentElement.removeAttribute('data-motion');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  vi.useRealTimers();
  delete (Element.prototype as { animate?: unknown }).animate;
});

const A = '0x7f3a19c200000000000000000000000000000001';
const B = '0x4c21a0f700000000000000000000000000000002';
const C = '0x9d00000000000000000000000000000000000003';
const NOW = 1_760_000_000;
const contact = (ref: string, name: string): Record<string, unknown> => ({
  ref,
  name,
  nameSource: 'owner',
  label: 'self-declared',
  status: 'active',
  pairing: 'complete',
  since: 1_759_449_600,
});
const flat = (): number[] => Array.from({ length: 12 }, () => 0);
const busy = (): number[] => [...flat().slice(0, 11), 5];
const PULSE = {
  now: NOW,
  bucketSeconds: 7200,
  partial: false,
  contacts: [
    { contactId: C, counts: busy(), lastAt: NOW - 30, activity: 'active_now' },
    { contactId: B, counts: [...flat().slice(0, 10), 4, 4], lastAt: NOW - 4000, activity: 'today' },
  ],
};

let pulseReads = 0;
/** Extra quiet people: the sort shows only for a long list (more than 5, BETA-060-W2-PEOPLE). */
let fillers = 0;
function fetchFor(pulse: () => Response): typeof fetch {
  return (async (input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const json = (b: unknown): Response =>
      new Response(JSON.stringify(b), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    if (url === '/api/ui/contacts') {
      return json({
        status: 'ok',
        contacts: [
          contact(A, 'Ana'),
          contact(B, 'Bo'),
          contact(C, 'Cy'),
          ...Array.from({ length: fillers }, (_, i) =>
            contact(`0x${String(i + 10).padStart(40, '0')}`, `Zed ${String(i)}`),
          ),
        ],
      });
    }
    if (url === '/api/ui/messages/pulse') {
      pulseReads += 1;
      return pulse();
    }
    if (url === '/api/owner/passkey') {
      return json({
        passkey: { registered: false, rpId: 'localhost', userId: 'AA', prfSalt: 'AA' },
      });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}
const okPulse = (): Response =>
  new Response(JSON.stringify(PULSE), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}
async function mount(pulse: () => Response = okPulse): Promise<void> {
  pulseReads = 0;
  const f = fetchFor(pulse);
  const api = createApiClient({ fetch: f, token: 't' });
  const owner = createOwnerClient({ fetch: f, token: 't' });
  await act(async () => {
    root.render(createElement<ContactsPageProps>(ContactsPage, { api, owner }));
    await Promise.resolve();
  });
  await settle();
}
const rows = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>('.ct-row')];

describe('Contacts rows', () => {
  it('says when the last message was on each row line (UX 2026-11-12 §5)', async () => {
    await mount();
    expect(rows().length).toBe(3);
    expect(rows()[2]?.querySelector('.ct-line')?.textContent).toMatch(
      /^Last message just now · connected /,
    );
    expect(rows()[1]?.querySelector('.ct-line')?.textContent).toMatch(
      /^Last message 1 h ago · connected /,
    );
    expect(rows()[0]?.querySelector('.ct-line')?.textContent).toMatch(
      /^No messages yet · connected /,
    );
  });

  it('keeps the list when the read fails: no word, a flat pulse, no alert', async () => {
    await mount(() => new Response('{}', { status: 503 }));
    expect(rows().length).toBe(3);
    expect(rows()[0]?.querySelector('.ct-line')?.textContent).toMatch(/^No messages yet/);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('reads once for the whole list and again after 60 seconds, not while hidden', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await mount();
    expect(pulseReads).toBe(1);
    await act(async () => {
      vi.advanceTimersByTime(60_000);
      await Promise.resolve();
    });
    expect(pulseReads).toBe(2);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(240_000);
      await Promise.resolve();
    });
    expect(pulseReads).toBe(2);
  });
});

describe('Most active in Contacts', () => {
  it('sorts by the 24-hour count then the last exchange (b11 §24.5), and Recent restores the list order', async () => {
    fillers = 3;
    await mount();
    const radios = (): HTMLElement[] => [
      ...host.querySelectorAll<HTMLElement>(
        '[role="radiogroup"][aria-label="Sort"] [role="radio"]',
      ),
    ];
    expect(radios().map((r) => r.textContent)).toEqual(['Recent', 'Most active']);
    await act(async () => {
      radios()[1]?.click();
    });
    expect(
      rows()
        .slice(0, 3)
        .map((r) => r.textContent?.slice(0, 4)),
    ).toEqual([
      expect.stringContaining('Bo'),
      expect.stringContaining('Cy'),
      expect.stringContaining('Ana'),
    ]);
    await act(async () => {
      radios()[0]?.click();
    });
    expect(rows()[0]?.textContent).toContain('Ana');
  });
});

describe('axe', () => {
  it('finds no WCAG A/AA violation on the list with pulses and the sort', async () => {
    await mount();
    const r = await axe.run(host, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
