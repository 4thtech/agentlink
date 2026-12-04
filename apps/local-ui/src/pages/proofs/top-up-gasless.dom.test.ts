// @vitest-environment jsdom
// M3-4b-t-T4-d (S2, money path under owner presence): "Add credits with Base USDC" in the app, plus
// the credits card fixes from the owner's 0.5.21 feedback (Get free test credits, one plain price line).
// Open owner questions, kept in one place each (see top-up-gasless.tsx): Q3 one tap adds all that
// arrived ($5 least, $50 at a time); Q6 the Base option shows in Add credits on the card.
// The node answer shape follows the plan (T4-c) until its RED commit is pushed.
import axe from 'axe-core';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient, type ApiClient } from '../../api/client.js';
import { parseTopUp } from './data.js';
import { ProofsPage, type ProofsPageProps } from './index.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const LIST = '/api/ui/proofs?limit=20';
const CREDITS = '/api/ui/proofs/credits';
const TOP_UP = '/api/ui/proofs/top-up';
const FREE = 'POST /api/ui/proofs/free-credits';
const AGENT = '0x71c4000000000000000000000000000000009a2e';
const credits = (balance: string, proofsLeft: number): unknown => ({
  status: 'ok',
  proofsLeft,
  balance,
  pricePerProof: '$0.10',
  test: true,
  partial: false,
});
const BASE0 = {
  network: 'base-test',
  method: 'sponsored',
  available: true,
  address: AGENT,
  received: '$0.00',
  addable: { usd: '$0.00', amount: '0' },
  belowMinimum: false,
  stillNeeded: { usd: '$0.00', amount: '0' },
  capped: false,
  minimum: { usd: '$5.00', amount: '5000000' },
  maximum: { usd: '$50.00', amount: '50000000' },
  credits: { usd: '$0.00', amount: '0' },
  limitLeftThisHour: 5,
} as const;
const base = (over: Record<string, unknown>): unknown => ({ ...BASE0, ...over });
const topUp = (...nets: unknown[]): unknown => ({ status: 'ok', networks: nets });
const GNOSIS = {
  network: 'gnosis-test',
  method: 'address',
  available: true,
  address: AGENT,
  received: '$0.00',
  addable: { usd: '$0.00', amount: '0' },
  credits: { usd: '$0.00', amount: '0' },
};
const BANNED = /wallet|deposit|transaction|\bgas\b|seed phrase|contract/i;

type Routes = Record<string, unknown>;
function server(routes: Routes, calls: string[]): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = (init?.method ?? 'GET') === 'GET' ? url : `${init?.method ?? ''} ${url}`;
    calls.push(key);
    const body = routes[key];
    if (body === undefined) return Promise.resolve(new Response('{}', { status: 404 }));
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as typeof fetch;
}
interface Mounted {
  readonly routes: Routes;
  readonly calls: string[];
  readonly api: ApiClient;
}
async function mount(extra: Routes = {}): Promise<Mounted> {
  const routes: Routes = {
    [LIST]: { status: 'ok', items: [] },
    [CREDITS]: credits('$0.00', 0),
    [TOP_UP]: topUp(BASE0),
    ...extra,
  };
  const calls: string[] = [];
  const api = createApiClient({ fetch: server(routes, calls), token: 't' });
  await act(async () => {
    root.render(h<ProofsPageProps>(ProofsPage, { api }));
    await vi.advanceTimersByTimeAsync(0);
  });
  return { routes, calls, api };
}
const button = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === label);
const press = (label: string): Promise<void> =>
  act(async () => {
    const b = button(label);
    expect(b, label).toBeDefined();
    b?.click();
    await vi.advanceTimersByTimeAsync(0);
  });
const tick = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const typeCode = (code: string): Promise<void> =>
  act(async () => {
    const input = host.querySelector<HTMLInputElement>('input[type="password"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    set?.call(input, code);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
  });
const text = (): string => host.textContent ?? '';

describe('the Base answer is checked before use', () => {
  it('reads the gasless network; ignores odd shapes', () => {
    const ok = parseTopUp(topUp(base({ received: '$20.00' })));
    expect(ok.kind === 'ok' && ok.networks[0]).toMatchObject({
      method: 'sponsored',
      received: '$20.00',
      belowMinimum: false,
      limitLeftThisHour: 5,
    });
    const bad = parseTopUp(topUp(base({ limitLeftThisHour: -1 }), base({ address: 'x' })));
    expect(bad.kind === 'ok' && bad.networks).toEqual([]);
  });
});

describe('the credits card (owner feedback, 0.5.21)', () => {
  it('says one plain thing about test credits, with the real fee', async () => {
    await mount();
    expect(text()).toContain('Test credits are free. Each proof uses $0.10.');
    expect(text()).not.toMatch(/free during the beta/i);
    expect(text()).not.toMatch(/adds free test credits automatically/i);
  });
  it('offers Get free test credits as the primary action at $0, and shows the result', async () => {
    const m = await mount({ [FREE]: { status: 'ok', freeCredits: 'added' } });
    expect(button('Get free test credits')).toBeDefined();
    await press('Get free test credits');
    expect(m.calls).toContain(FREE);
    expect(text()).toContain('Free test credits are on the way');
  });
  it('says so when the free credits are used up', async () => {
    await mount({ [FREE]: { status: 'ok', freeCredits: 'paused' } });
    await press('Get free test credits');
    expect(text()).toContain('used up for today');
  });
  it('says so when the claim fails', async () => {
    await mount({});
    await press('Get free test credits');
    expect(text()).toContain("Couldn't get free test credits right now");
  });
  it('has no free-credits button once there are credits', async () => {
    await mount({ [CREDITS]: credits('$5.00', 50) });
    expect(button('Get free test credits')).toBeUndefined();
  });
  it('shows Add credits without opening Advanced; the manual flow stays under Advanced', async () => {
    await mount({ [TOP_UP]: topUp(BASE0, GNOSIS) });
    expect(button('Add credits')).toBeDefined();
    expect(button('Under the hood · Add test credits manually')).toBeDefined();
    expect(button('Withdraw credits')).toBeUndefined();
  });
  it('does not show Add credits when the Base option is not offered', async () => {
    await mount({ [TOP_UP]: topUp({ network: 'base-test', method: 'coming_soon' }) });
    expect(button('Add credits')).toBeUndefined();
  });
});

describe('Add credits with Base USDC', () => {
  it('shows what to send, with a Copy button, in plain words', async () => {
    await mount();
    await press('Add credits');
    expect(text()).toContain('Send test USDC to this account');
    expect(text()).toContain('AgentLink pays the network cost of adding it');
    expect(button('Copy account')).toBeDefined();
    expect(host.querySelector('.pf-track')).not.toBeNull();
    expect(host.querySelector('.pf-topup')?.textContent ?? '').not.toMatch(BANNED);
  });
  it('Arrived shows the amount and one button; nothing shows before a read proves it', async () => {
    const m = await mount();
    await press('Add credits');
    expect(text()).not.toContain('Arrived ·');
    expect(button('Add $20.00 to your credits')).toBeUndefined();
    m.routes[TOP_UP] = topUp(
      base({ received: '$20.00', addable: { usd: '$20.00', amount: '20000000' } }),
    );
    await tick(5000);
    expect(text()).toContain('Arrived · $20.00');
    expect(button('Add $20.00 to your credits')?.disabled).toBe(false);
  });
  it('under $5 no button is offered and the rest to send is said', async () => {
    await mount({
      [TOP_UP]: topUp(
        base({
          received: '$3.00',
          belowMinimum: true,
          stillNeeded: { usd: '$2.00', amount: '2000000' },
        }),
      ),
    });
    await press('Add credits');
    expect(text()).toContain('Send at least $2.00 more to add it.');
    expect(text()).not.toMatch(/Add \$[0-9.]+ to your credits/);
  });
  it('under $5: keeps reading the account, so more funds sent later are seen', async () => {
    const m = await mount({
      [TOP_UP]: topUp(
        base({
          received: '$3.00',
          belowMinimum: true,
          stillNeeded: { usd: '$2.00', amount: '2000000' },
        }),
      ),
    });
    await press('Add credits');
    expect(text()).toContain('Send at least $2.00 more to add it.');
    m.routes[TOP_UP] = topUp(
      base({ received: '$7.00', addable: { usd: '$7.00', amount: '7000000' } }),
    );
    await tick(5000);
    expect(text()).toContain('Arrived · $7.00');
    expect(button('Add $7.00 to your credits')).toBeDefined();
  });
  it('nothing addable and nothing more needed: a neutral line, not "Nothing was taken"', async () => {
    const m = await mount();
    await press('Add credits');
    m.routes[TOP_UP] = topUp(base({ received: '$6.00' }));
    await tick(5000);
    expect(text()).toContain('Arrived · $6.00');
    expect(text()).not.toContain('Nothing was taken');
    expect(text()).not.toContain("isn't available right now");
  });
  it('over $50 adds $50.00 and says the rest stays', async () => {
    await mount({
      [TOP_UP]: topUp(
        base({ received: '$80.00', capped: true, addable: { usd: '$50.00', amount: '50000000' } }),
      ),
    });
    await press('Add credits');
    expect(button('Add $50.00 to your credits')).toBeDefined();
    expect(text()).toContain(
      'You can add $50.00 at a time. The rest stays in this account for next time.',
    );
  });
  it('after the limit this hour the button is off and the limit is said', async () => {
    await mount({
      [TOP_UP]: topUp(
        base({
          received: '$20.00',
          addable: { usd: '$20.00', amount: '20000000' },
          limitLeftThisHour: 0,
        }),
      ),
    });
    await press('Add credits');
    expect(text()).toContain('limit for adding credits this hour');
    expect(text()).not.toMatch(/Add \$[0-9.]+ to your credits/);
  });

  const ARRIVED = topUp(
    base({ received: '$20.00', addable: { usd: '$20.00', amount: '20000000' } }),
  );
  async function toConfirm(m: Mounted, result: unknown): Promise<ReturnType<typeof vi.fn>> {
    const owner = vi
      .spyOn(m.api, 'owner')
      .mockResolvedValue({ kind: 'ok', status: 200, data: result } as never);
    await press('Add credits');
    await press('Add $20.00 to your credits');
    const confirm = host.querySelector('section[aria-label="Confirm"]');
    expect(confirm?.textContent).toContain('Add $20.00 to your credits');
    expect(owner).not.toHaveBeenCalled();
    await typeCode('7K2M-9QXA');
    await press('Confirm');
    return owner as never;
  }
  it('asks for owner presence, sends the shown amount, and is Added only after credits rose', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    const owner = await toConfirm(m, { status: 'pending' });
    expect(owner.mock.calls[0]?.[0]).toBe(TOP_UP);
    expect(owner.mock.calls[0]?.[1]).toEqual({ network: 'base-test', amount: '20000000' });
    expect(owner.mock.calls[0]?.[2]).toBe('7K2M-9QXA');
    expect(text()).toContain('Adding to your credits…');
    expect(text()).not.toContain('Added to credits ·');
    await tick(5000);
    expect(text()).not.toContain('Added to credits ·');
    m.routes[CREDITS] = credits('$20.00', 200);
    await tick(5000);
    expect(text()).toContain('Added to credits · $20.00 now');
  });
  it('a done answer alone is still not Added', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toConfirm(m, { status: 'done' });
    expect(text()).not.toContain('Added to credits ·');
  });
  it('unavailable says nothing was taken and adds nothing', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toConfirm(m, { status: 'unavailable' });
    expect(text()).toContain(
      "Adding credits this way isn't available right now. Nothing was taken.",
    );
    expect(text()).not.toContain('Adding to your credits…');
  });
  it('rate limited says the limit', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toConfirm(m, { status: 'rate_limited' });
    expect(text()).toContain('limit for adding credits this hour');
    expect(text()).not.toContain('Adding to your credits…');
  });
  it('a refused answer is plain, with no code shown', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toConfirm(m, { status: 'refused', code: 'amount_changed' });
    expect(text()).not.toContain('amount_changed');
    expect(text()).not.toContain('Adding to your credits…');
  });
  async function toGenericRefusal(m: Mounted, after: unknown): Promise<void> {
    vi.spyOn(m.api, 'owner').mockResolvedValue({
      kind: 'answer',
      status: 409,
      data: { status: 'refused' },
    } as never);
    await press('Add credits');
    await press('Add $20.00 to your credits');
    await typeCode('7K2M-9QXA');
    // The page is re-read after the refusal: what it shows now is the server's current view.
    m.routes[TOP_UP] = after;
    await press('Confirm');
  }
  it('a plain refusal with the limit used up says the hourly limit', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toGenericRefusal(
      m,
      topUp(
        base({
          received: '$20.00',
          addable: { usd: '$20.00', amount: '20000000' },
          limitLeftThisHour: 0,
        }),
      ),
    );
    expect(text()).toContain('limit for adding credits this hour');
    expect(text()).not.toContain('Adding to your credits…');
  });
  it('a plain refusal after the amount changed shows the new amount to add again', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toGenericRefusal(
      m,
      topUp(base({ received: '$25.00', addable: { usd: '$25.00', amount: '25000000' } })),
    );
    expect(text()).toContain('The amount changed. Check it and add again.');
    expect(text()).toContain('Arrived · $25.00');
    expect(button('Add $25.00 to your credits')).toBeDefined();
    expect(text()).not.toContain('Adding to your credits…');
  });
  it('a plain refusal with nothing different says the usual sentence', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toGenericRefusal(m, ARRIVED);
    expect(text()).toContain("That didn't go through. Nothing was taken.");
    expect(text()).not.toContain('The amount changed');
  });
  it('not_credited keeps checking; it is never Added without a credits read', async () => {
    const m = await mount({ [TOP_UP]: ARRIVED });
    await toConfirm(m, { status: 'refused', code: 'not_credited' });
    expect(text()).toContain('Adding to your credits…');
    expect(text()).not.toContain('Added to credits ·');
  });
  it('puts no account in a title or in the page address', async () => {
    await mount();
    await press('Add credits');
    expect(document.title).not.toContain(AGENT);
    expect(window.location.href).not.toContain(AGENT);
  });
});

describe('axe', () => {
  it('finds no violation on the Base panel', async () => {
    await mount();
    vi.useRealTimers();
    await act(async () => {
      button('Add credits')?.click();
      await new Promise((r) => setTimeout(r, 0));
    });
    const r = await axe.run(host, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    expect(r.violations).toEqual([]);
  });
});

// Owner feedback (4 Dec): every view that shows the account to send funds to also shows its QR code
// next to Copy, so people can scan it. Owner decision (4 Dec): at $0 the QR code, Copy account, one
// line on what to send and the privacy note show ON the credits card; with credits the QR stays
// inside Add credits.
describe('the QR code of the account, in every add-credits view', () => {
  const expectQr = (): void => {
    const qr = host.querySelector('.pf-topup svg[aria-label]');
    expect(qr?.getAttribute('aria-label')).toBe('QR code of your ID number');
    expect(qr?.getAttribute('data-value')).toBe(AGENT);
    expect(qr?.querySelectorAll('rect').length).toBeGreaterThan(50);
    expect(button('Copy account')).toBeDefined();
  };
  it('Base USDC panel', async () => {
    await mount({ [CREDITS]: credits('$5.00', 50) });
    expect(host.querySelector('svg[aria-label]')).toBeNull();
    await press('Add credits');
    expectQr();
  });
  it('manual test-credits view (Under the hood)', async () => {
    await mount({ [TOP_UP]: topUp(GNOSIS), [CREDITS]: credits('$5.00', 50) });
    expect(host.querySelector('svg[aria-label]')).toBeNull();
    await press('Under the hood · Add test credits manually');
    await press('Add credits');
    expectQr();
  });
});

const PRIVACY =
  'The account you add credits from is publicly linked to your AgentLink ID. For more privacy, use free test credits or a separate account only for AgentLink.';
describe('the QR code on the credits card at $0 (owner decision, 4 Dec)', () => {
  const card = (): Element | null => host.querySelector('.al-credits');
  const expectOnCard = (line: string, add = 'Add credits'): void => {
    const qr = card()?.querySelector('svg[aria-label]');
    expect(qr?.getAttribute('aria-label')).toBe('QR code of your ID number');
    expect(qr?.getAttribute('data-value')).toBe(AGENT);
    expect(qr?.querySelectorAll('rect').length).toBeGreaterThan(50);
    expect(button('Copy account')).toBeDefined();
    expect(card()?.textContent).toContain(line);
    expect(card()?.textContent).toContain(PRIVACY);
    // The rest of the card stays.
    expect(card()?.textContent).toContain('0 proofs left');
    expect(button('Get free test credits')).toBeDefined();
    expect(button(add)).toBeDefined();
  };
  it('Base USDC available: QR, Copy account, the Base line and the privacy note', async () => {
    await mount();
    expectOnCard('Send test USDC to this account.');
  });
  it('only the manual method: QR, Copy account, the test-credits line and the privacy note', async () => {
    await mount({ [TOP_UP]: topUp(GNOSIS) });
    expectOnCard(
      'Send test xDAI from the Gnosis test network to the account below',
      'Under the hood · Add test credits manually',
    );
  });
  it('opening Add credits does not show a second QR code', async () => {
    await mount();
    await press('Add credits');
    expect(host.querySelectorAll('svg[aria-label]').length).toBe(1);
  });
  it('with credits there is no QR on the card, only inside Add credits', async () => {
    await mount({ [CREDITS]: credits('$5.00', 50) });
    expect(host.querySelector('svg[aria-label]')).toBeNull();
    expect(text()).not.toContain('publicly linked');
  });
  it('no add-credits method: no QR code at $0', async () => {
    await mount({ [TOP_UP]: topUp({ network: 'base-test', method: 'coming_soon' }) });
    expect(host.querySelector('svg[aria-label]')).toBeNull();
  });
});
