// @vitest-environment jsdom
// D-160 (Wave B audit F1; 08 §1 Cancel; 11 §5.16): an ask to confirm the AI prepared has Dismiss on
// its approval card. Dismiss needs no presence, posts `/api/ui/terms/cancel {approvalId}` only, and
// is offered on nothing else.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SingleApproval } from './card.js';
import {
  createApprovalsClient,
  isAsk,
  type ApprovalItem,
  type ApprovalsClient,
  type DismissAnswer,
} from './client.js';
import { APPROVAL_STRINGS as S } from './strings.js';
import { PresenceSeamsContext } from '../contacts/presence-button.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = `apr_${'A'.repeat(22)}`;

function item(ask: boolean): ApprovalItem {
  return {
    approvalId: ID,
    summary: 'Send a firm offer · Ana · $0.10',
    actionDigest: 'a'.repeat(64),
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    commitment: true,
    paid: true,
    details: {
      headline: 'Send a firm offer',
      who: 'Ana',
      what: 'Send a firm offer',
      cost: '$0.10',
      expires: 'in 1 hour',
      rule: 'Ask me',
      fromAi: ask
        ? [
            { name: 'to', value: 'Ana' },
            { name: 'statement', value: 'Delivery 15 Dec' },
            { name: 'recordWhenAccepted', value: 'true' },
          ]
        : [{ name: 'to', value: 'Ana' }],
    },
  };
}

function clientWith(dismissAsk?: (id: string) => Promise<DismissAnswer>): ApprovalsClient {
  return {
    passkey: () => Promise.resolve({ kind: 'ready', offered: false }),
    list: () => Promise.resolve({ kind: 'ok', items: [] }),
    one: () => Promise.resolve({ kind: 'offline' }),
    decide: () => new Promise(() => undefined),
    review: () => Promise.resolve({ kind: 'status', status: 'applied' }),
    ...(dismissAsk === undefined ? {} : { dismissAsk }),
  };
}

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

const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2));
    });
  }
};
const button = (name: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === name);

async function mount(it: ApprovalItem, client: ApprovalsClient): Promise<void> {
  await act(async () => {
    root.render(
      createElement(
        PresenceSeamsContext.Provider,
        { value: { nativeStatus: () => Promise.resolve({ available: false, registered: false }) } },
        createElement(SingleApproval, { item: it, owner: { ready: true }, client, sheet: {} }),
      ),
    );
  });
  await settle();
}

describe('Approvals: Dismiss an ask the AI prepared (D-160)', () => {
  it('knows an ask by its argument names only', () => {
    expect(isAsk(item(true))).toBe(true);
    expect(isAsk(item(false))).toBe(false);
    expect(isAsk({ ...item(true), commitment: false })).toBe(false);
  });

  it('Dismiss cancels the ask without presence and says nothing was sent', async () => {
    const dismissAsk = vi.fn<(id: string) => Promise<DismissAnswer>>(() =>
      Promise.resolve('cancelled'),
    );
    await mount(item(true), clientWith(dismissAsk));
    const dismiss = button(S.dismiss);
    expect(dismiss).toBeDefined();
    await act(async () => {
      dismiss?.click();
    });
    await settle();
    expect(dismissAsk).toHaveBeenCalledWith(ID);
    expect(host.textContent).toContain(S.dismissed);
    expect(host.querySelector('[data-outcome="dismissed"]')).not.toBeNull();
  });

  it('a failed Dismiss says so and keeps the buttons', async () => {
    await mount(
      item(true),
      clientWith(() => Promise.resolve('failed')),
    );
    await act(async () => {
      button(S.dismiss)?.click();
    });
    await settle();
    expect(host.textContent).toContain(S.dismissFailed);
    expect(button(S.dismiss)).toBeDefined();
  });

  it('is not offered on any other request', async () => {
    await mount(
      item(false),
      clientWith(() => Promise.resolve('cancelled')),
    );
    expect(button(S.dismiss)).toBeUndefined();
  });

  it('the client posts only {approvalId} to the cancel route', async () => {
    const fetch = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response(JSON.stringify({ status: 'cancelled' }), { status: 200 })),
    );
    const client = createApprovalsClient({
      fetch: fetch as unknown as typeof globalThis.fetch,
      token: 't',
    });
    expect(await client.dismissAsk?.(ID)).toBe('cancelled');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/ui/terms/cancel');
    expect(init?.method).toBe('POST');
    expect(new TextDecoder().decode(init?.body as Uint8Array)).toBe(
      JSON.stringify({ approvalId: ID }),
    );
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'not_pending' }), { status: 409 }),
    );
    expect(await client.dismissAsk?.(ID)).toBe('not_pending');
    expect(await client.dismissAsk?.('nope')).toBe('failed');
  });
});
