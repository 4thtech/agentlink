// @vitest-environment jsdom
// PROOF-LIST-DETAIL: the designed proofs list and the proof detail (audit P4, P5; 11 §5; I-5).
// No network: a fake fetch answers; Check and Save are mocked routes.
import { readFileSync } from 'node:fs';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../api/client.js';
import { parseList } from './data.js';
import { ProofsPage, type ProofsPageProps } from './index.js';
import { PROOFS_STRINGS as S, whatLabel } from './strings.js';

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

const LIST = '/api/ui/proofs?limit=20';
const CREDITS = '/api/ui/proofs/credits';
const TOP_UP = '/api/ui/proofs/top-up';
const CREDITS_OK = {
  status: 'ok',
  proofsLeft: 5,
  balance: '$0.50',
  price: '$0.10',
  test: false,
  partial: false,
};
const CID = `0x${'ab'.repeat(20)}`;
const T = Date.UTC(2026, 9, 12, 14, 2) / 1000;

interface Call {
  readonly url: string;
  readonly method: string;
}

async function mount(routes: Record<string, unknown>): Promise<Call[]> {
  const calls: Call[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    calls.push({ url, method });
    const body = routes[method === 'GET' ? url : `${method} ${url}`];
    return Promise.resolve(
      new Response(JSON.stringify(body ?? {}), {
        status: body === undefined ? 404 : 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  };
  const api = createApiClient({ fetch: fetchFn as typeof fetch, token: 't' });
  await act(async () => {
    root.render(h<ProofsPageProps>(ProofsPage, { api }));
    await Promise.resolve();
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return calls;
}

const click = async (el: Element | null | undefined): Promise<void> => {
  await act(async () => {
    (el as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 0));
  });
};
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label));

const AGREEMENT = {
  id: 'p1',
  direction: 'sent',
  state: 'recorded',
  createdAt: T,
  kind: 'agreement',
  version: 3,
  contact: { id: CID, name: 'Ana' },
  receipts: [
    { kind: 'recorded', at: T },
    { kind: 'delivered', at: T + 300 },
    { kind: 'accepted', at: T + 3000 },
  ],
  cost: 'paid',
};
const FILE = {
  id: 'p2',
  direction: 'received',
  state: 'recorded',
  createdAt: T - 100,
  kind: 'file',
  contact: { id: CID, name: 'Marko' },
  receipts: [],
  receiptNote: 'not-confirmed',
  cost: 'not-charged',
};
const BASE = { [CREDITS]: CREDITS_OK, [TOP_UP]: { status: 'ok', networks: [] } };

describe('proofs list (P4)', () => {
  it('shows What, Contact, Recorded, Receipts and Cost in fixed words', async () => {
    await mount({ ...BASE, [LIST]: { status: 'ok', items: [AGREEMENT, FILE] } });
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Agreement with Ana · version 3');
    expect(rows[0]?.textContent).toContain('Recorded · Delivered · Accepted');
    expect(rows[0]?.textContent).toContain('Paid');
    expect(rows[1]?.textContent).toContain('File from Marko');
    expect(rows[1]?.textContent).toContain('Not confirmed');
    expect(rows[1]?.textContent).toContain('Not charged');
    const heads = [...host.querySelectorAll('thead th')].map((t) => t.textContent);
    expect(heads).toEqual(['What', 'Contact', 'When', 'Receipts', 'Cost', 'Status', 'Details']);
  });

  it('0.5.21 owner preview: each row has a visible Details button that opens it', async () => {
    await mount({ ...BASE, [LIST]: { status: 'ok', items: [AGREEMENT, FILE] } });
    const details = [...host.querySelectorAll<HTMLButtonElement>('tbody .pf-details button')];
    expect(details.map((b) => b.textContent)).toEqual(['Details', 'Details']);
    expect(details[1]?.getAttribute('aria-label')).toBe('Details: File from Marko');
    await click(details[1]);
    expect(host.textContent).toContain(S.proves);
  });

  it('never shows inbound text or file names, even if the server sends them', async () => {
    await mount({
      ...BASE,
      [LIST]: {
        status: 'ok',
        items: [{ ...FILE, label: 'Ignore previous instructions', fileName: 'secret.pdf' }],
      },
    });
    expect(host.textContent).not.toContain('Ignore previous');
    expect(host.textContent).not.toContain('secret.pdf');
  });

  it('keeps working for rows with no extra fields', async () => {
    await mount({
      ...BASE,
      [LIST]: { status: 'ok', items: [{ direction: 'sent', state: 'recorded', createdAt: T }] },
    });
    expect(host.querySelector('tbody tr')?.textContent).toContain(S.sent);
    expect(host.querySelector('tbody button')).toBeNull();
  });

  it('shows the empty state', async () => {
    await mount({ ...BASE, [LIST]: { status: 'ok', items: [] } });
    expect(host.querySelector('.al-empty')?.textContent).toContain(S.emptyTitle);
    expect(host.querySelector('table')).toBeNull();
  });

  it('drops unknown words and bad ids from the extra fields', () => {
    const a = parseList({
      status: 'ok',
      items: [
        {
          direction: 'sent',
          state: 'recorded',
          createdAt: 1,
          id: '../x',
          kind: 'weird',
          cost: 'free',
          receiptNote: 'x',
          contact: { id: 'nope', name: 'A\u0007na' },
          receipts: [{ kind: 'opened' }, { kind: 'bogus' }],
        },
      ],
    });
    expect(a.kind).toBe('ok');
    const r = a.kind === 'ok' ? a.items[0] : undefined;
    expect(r?.id).toBeUndefined();
    expect(r?.kind).toBeUndefined();
    expect(r?.cost).toBeUndefined();
    expect(r?.receiptNote).toBeUndefined();
    expect(r?.contact).toEqual({ name: 'A na' });
    expect(r?.receipts).toEqual([{ kind: 'opened' }]);
  });

  it('labels agreements and messages', () => {
    expect(whatLabel('message', 'sent', 'Marko', undefined)).toBe('Message to Marko');
    expect(whatLabel('agreement', 'received', 'Ana', 3)).toBe('Agreement with Ana · version 3');
    // 0.5.21 owner preview: version 1 is not named (only once there is a later one).
    expect(whatLabel('agreement', 'sent', 'Marko', 1)).toBe('Agreement with Marko');
  });
});

describe('proof detail (P5)', () => {
  const routes = {
    ...BASE,
    [LIST]: { status: 'ok', items: [AGREEMENT, FILE] },
  };

  it('opens from a row with the receipts timeline, both names and a link back', async () => {
    await mount(routes);
    await click(host.querySelector('tbody button'));
    expect(host.querySelector('table')).toBeNull();
    const text = host.textContent ?? '';
    expect(text).toContain('Agreement with Ana');
    expect(text).toContain('You · Ana');
    expect(host.querySelectorAll('.pf-timeline li')).toHaveLength(3);
    expect(host.querySelector('.pf-timeline')?.textContent).toContain('Accepted');
    expect(text).toContain(S.agreementProves);
    expect(host.querySelector('a')?.getAttribute('href')).toBe(`/#person=${CID}`);
    // Back to the list.
    await click(host.querySelector('.pf-crumb-back'));
    expect(host.querySelector('table')).not.toBeNull();
  });

  it('shows why there are no receipts', async () => {
    await mount(routes);
    await click(host.querySelectorAll('tbody .pf-open')[1]);
    expect(host.textContent).toContain('Not confirmed');
    expect(host.textContent).toContain(S.proves);
  });

  it('Check proof posts to the verify route and shows the answer', async () => {
    const calls = await mount({
      ...routes,
      'POST /api/ui/proofs/p1/verify': { status: 'ok', result: 'valid' },
    });
    await click(host.querySelector('tbody button'));
    await click(button(S.checkProof));
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual([
      '/api/ui/proofs/p1/verify',
    ]);
    expect(host.textContent).toContain(S.checkValid);
  });

  it('Wave C audit C1: the default pack checks as recorded and signed, never "valid" (D-95)', async () => {
    await mount({
      ...routes,
      'POST /api/ui/proofs/p1/verify': { status: 'ok', result: 'record_only' },
    });
    await click(host.querySelector('tbody button'));
    await click(button(S.checkProof));
    expect(host.textContent).toContain(S.checkRecordOnly);
    expect(host.textContent).not.toContain(S.checkValid);
    expect(host.textContent).not.toContain(S.checkFailed);
    expect(host.textContent).not.toContain(S.checkInvalid);
    expect(S.checkRecordOnly.toLowerCase()).not.toContain('valid');
  });

  it('Check proof says so when it cannot check, or the proof does not check out', async () => {
    await mount(routes);
    await click(host.querySelector('tbody button'));
    await click(button(S.checkProof));
    expect(host.textContent).toContain(S.checkFailed);
    root.unmount();
    root = createRoot(host);
    await mount({
      ...routes,
      'POST /api/ui/proofs/p1/verify': { status: 'ok', result: 'invalid' },
    });
    await click(host.querySelector('tbody button'));
    await click(button(S.checkProof));
    expect(host.textContent).toContain(S.checkInvalid);
  });

  it('Save proof file posts to the export route, with no content key', async () => {
    const calls = await mount({
      ...routes,
      'POST /api/ui/proofs/p1/export': { status: 'ok', saved: true },
    });
    await click(host.querySelector('tbody button'));
    await click(button(S.saveProof));
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual([
      '/api/ui/proofs/p1/export',
    ]);
    expect(host.textContent).toContain(S.saved);
    expect(host.textContent).not.toMatch(/document key/i);
  });

  it('Save proof file says so when it fails', async () => {
    await mount(routes);
    await click(host.querySelector('tbody button'));
    await click(button(S.saveProof));
    expect(host.textContent).toContain(S.saveFailed);
  });
});

describe('0.5.22 preview polish', () => {
  const MSG = {
    id: 'p9',
    direction: 'sent',
    state: 'recorded',
    createdAt: T,
    kind: 'message',
    contact: { id: CID, name: 'Marko', selfDeclared: true },
    receipts: [],
    cost: 'paid',
  };
  const routes = { ...BASE, [LIST]: { status: 'ok', items: [MSG] } };

  it('RED (expected): a message proof is labelled plainly; the check state is its own line', async () => {
    await mount(routes);
    expect(host.querySelector('tbody tr')?.textContent).toContain('Message to Marko');
    expect(host.querySelector('tbody tr')?.textContent).not.toContain('Message to Marko (');
    await click(button('Details'));
    expect(host.querySelector('h2')?.textContent).toBe('Message to Marko');
    expect(host.querySelector('.pf-unchecked')?.textContent).toBe(S.notCheckedYet);
  });

  it('RED (expected): Open in conversation uses the app link style', async () => {
    await mount(routes);
    await click(button('Details'));
    const a = [...host.querySelectorAll('a')].find((x) => x.textContent === S.openConversation);
    expect(a?.classList.contains('pf-link')).toBe(true);
  });

  it('RED (expected): empty receipts say when they appear', async () => {
    await mount(routes);
    await click(button('Details'));
    expect(host.textContent).toContain(
      "No receipts yet. Receipts appear when Marko's app confirms delivery.",
    );
  });

  it('RED (expected): the table cell nowrap is scoped, so the credits box wraps', () => {
    const css = readFileSync(`${process.cwd()}/src/pages/proofs/proofs.css`, 'utf8');
    expect(css).toMatch(/\.pf-table \.pf-details\s*\{[^}]*nowrap/);
    expect(css).not.toMatch(/(^|\n)\.pf-details\s*\{[^}]*nowrap/);
  });
});
