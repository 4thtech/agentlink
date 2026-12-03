// @vitest-environment jsdom
// Fable 0.5.21 L1 (D-160; 08 §1): an ask the owner approved that the app could not send offers Try
// again (`/api/ui/terms/send`) and Discard (`/api/ui/terms/cancel`) in place, and the Approvals page
// lists such asks, so none lingers silently. No presence for either; never the asked text (I-5).
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createApprovalsClient,
  unsentOf,
  type ApprovalsClient,
  type DismissAnswer,
  type SendAskAnswer,
  type UnsentAnswer,
} from './client.js';
import { APPROVAL_STRINGS as S } from './strings.js';
import { UnsentAskActions, UnsentAsks } from './unsent.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = `apr_${'B'.repeat(22)}`;

function clientWith(over: {
  sendAsk?: (id: string) => Promise<SendAskAnswer>;
  dismissAsk?: (id: string) => Promise<DismissAnswer>;
  unsentAsks?: () => Promise<UnsentAnswer>;
}): ApprovalsClient {
  return {
    passkey: () => Promise.resolve({ kind: 'ready', offered: false }),
    list: () => Promise.resolve({ kind: 'ok', items: [] }),
    one: () => Promise.resolve({ kind: 'offline' }),
    decide: () => new Promise(() => undefined),
    review: () => Promise.resolve({ kind: 'status', status: 'applied' }),
    ...over,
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
const click = async (name: string): Promise<void> => {
  await act(async () => {
    button(name)?.click();
  });
  await settle();
};

describe('an approved ask the app could not send (Fable 0.5.21 L1)', () => {
  it('Try again sends it once it works; a failure keeps both choices', async () => {
    const sendAsk = vi
      .fn<(id: string) => Promise<SendAskAnswer>>()
      .mockResolvedValueOnce('offline')
      .mockResolvedValueOnce('sent');
    const onSettled = vi.fn();
    await act(async () => {
      root.render(
        createElement(UnsentAskActions, {
          approvalId: ID,
          client: clientWith({ sendAsk, dismissAsk: () => Promise.resolve('cancelled') }),
          onSettled,
        }),
      );
    });
    await click(S.tryAgain);
    expect(host.textContent).toContain(S.askStillNotSent);
    expect(button(S.tryAgain)).toBeDefined();
    expect(button(S.discard)).toBeDefined();
    expect(onSettled).not.toHaveBeenCalled();
    await click(S.tryAgain);
    expect(sendAsk).toHaveBeenCalledTimes(2);
    expect(sendAsk).toHaveBeenCalledWith(ID);
    expect(host.textContent).toContain(S.askSentNow);
    expect(onSettled).toHaveBeenCalledWith('sent');
    expect(button(S.tryAgain)).toBeUndefined();
  });

  it('Discard voids it (cancel route) and says nothing was sent or charged', async () => {
    const dismissAsk = vi.fn<(id: string) => Promise<DismissAnswer>>(() =>
      Promise.resolve('cancelled'),
    );
    const sendAsk = vi.fn<(id: string) => Promise<SendAskAnswer>>();
    const onSettled = vi.fn();
    await act(async () => {
      root.render(
        createElement(UnsentAskActions, {
          approvalId: ID,
          client: clientWith({ sendAsk, dismissAsk }),
          onSettled,
        }),
      );
    });
    await click(S.discard);
    expect(dismissAsk).toHaveBeenCalledWith(ID);
    expect(sendAsk).not.toHaveBeenCalled();
    expect(host.textContent).toContain(S.askDiscarded);
    expect(onSettled).toHaveBeenCalledWith('discarded');
  });

  it('the list shows each unsent ask by name with both choices; nothing when there are none', async () => {
    await act(async () => {
      root.render(
        createElement(UnsentAsks, {
          client: clientWith({
            sendAsk: () => Promise.resolve('sent'),
            dismissAsk: () => Promise.resolve('cancelled'),
            unsentAsks: () =>
              Promise.resolve({ kind: 'ok', asks: [{ approvalId: ID, name: '“Ana”' }] }),
          }),
        }),
      );
    });
    await settle();
    expect(host.textContent).toContain(S.unsentTitle);
    expect(host.textContent).toContain('Your ask to “Ana” was approved but not sent.');
    expect(button(S.tryAgain)).toBeDefined();
    expect(button(S.discard)).toBeDefined();

    await act(async () => {
      root.render(
        createElement(UnsentAsks, {
          client: clientWith({
            unsentAsks: () => Promise.resolve({ kind: 'ok', asks: [] }),
          }),
          round: 1,
        }),
      );
    });
    await settle();
    expect(host.textContent).toBe('');
  });

  it('the client posts {} to the unsent route and checks the answer (fail closed)', async () => {
    const fetch = vi.fn<(url: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: 'ok', asks: [{ approvalId: ID, name: null }] }), {
          status: 200,
        }),
      ),
    );
    const client = createApprovalsClient({
      fetch: fetch as unknown as typeof globalThis.fetch,
      token: 't',
    });
    expect(await client.unsentAsks?.()).toEqual({
      kind: 'ok',
      asks: [{ approvalId: ID, name: null }],
    });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/ui/terms/unsent');
    expect(init?.method).toBe('POST');
    expect(new TextDecoder().decode(init?.body as Uint8Array)).toBe('{}');
    expect(unsentOf({ status: 'ok', asks: [{ approvalId: 'nope', name: null }] })).toBeUndefined();
    expect(unsentOf({ status: 'ok', asks: [{ approvalId: ID, name: 3 }] })).toBeUndefined();
    expect(unsentOf({ error: 'x' })).toBeUndefined();
  });
});
