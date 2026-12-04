// @vitest-environment jsdom
// NET-LINK (owner feedback 4 Dec; D-160 (12)): Under the hood on Proofs & credits shows the current
// proof network, read only, with a Change link to Advanced. The picker stays the only place to choose.
import { HoodProvider } from '@4thtech-io/ui';
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../api/client.js';
import { ProofsPage, type ProofsPageProps } from './index.js';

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

const CREDITS = {
  status: 'ok',
  proofsLeft: 48,
  balance: '$4.80',
  price: '$0.25',
  test: true,
  partial: false,
};
const rules = (chain?: string): unknown => ({
  status: 'ok',
  version: 3,
  rules: chain === undefined ? { proofs: {} } : { proofs: { defaultChain: chain } },
});

async function mount(routes: Record<string, unknown>, hood: boolean): Promise<string[]> {
  const urls: string[] = [];
  const fetchFn = ((input: RequestInfo | URL): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    urls.push(url);
    const body = routes[url];
    return Promise.resolve(
      new Response(JSON.stringify(body ?? {}), {
        status: body === undefined ? 404 : 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as typeof fetch;
  const api = createApiClient({ fetch: fetchFn, token: 't' });
  const page = h<ProofsPageProps>(ProofsPage, { api });
  await act(async () => {
    root.render(hood ? h(HoodProvider, { value: true }, page) : page);
    await new Promise((r) => setTimeout(r, 0));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return urls;
}

const base = (chain?: string): Record<string, unknown> => ({
  '/api/ui/proofs?limit=20': { status: 'ok', items: [] },
  '/api/ui/proofs/credits': CREDITS,
  '/api/ui/proofs/top-up': {},
  '/api/ui/rules': rules(chain),
});

const row = (): Element | null => host.querySelector('[data-proof-network-row]');

describe('Proofs & credits: Proof network row', () => {
  it('shows the current network and a Change link to the Advanced picker', async () => {
    await mount(base(), true);
    expect(row()?.textContent).toBe('Proof networkAutomatic Change');
    const a = row()?.querySelector('a');
    expect(a?.textContent).toBe('Change');
    expect(a?.getAttribute('href')).toBe('/advanced/network#proof-network');
  });

  it('names a chosen test network in the picker words, read only', async () => {
    await mount(base('gnosis-chiado'), true);
    expect(row()?.textContent).toContain('Gnosis test network');
    expect(row()?.querySelector('input,select,button')).toBeNull();
  });

  it('is absent, and not requested, while Under the hood is off', async () => {
    const urls = await mount(base(), false);
    expect(row()).toBeNull();
    expect(urls).not.toContain('/api/ui/rules');
  });
});
