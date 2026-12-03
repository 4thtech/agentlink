// @vitest-environment jsdom
// NET-PICK (D-160 (12); 11 §5.1; AD-2): the proof network picker. Only under "Under the hood"; first
// "Automatic (recommended)", then the supported test networks; never a mainnet; a change is reviewed
// and confirmed with the owner's presence through the signed-rules route. The page never signs.
import { HoodProvider } from '@4thtech-io/ui';
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient, OwnerApiResult } from '../../../api/client.js';
import { createOwnerClient } from '../../contacts/owner.js';
import { AdvancedPage } from '../index.js';
import { WARNING_TEXT } from '../../rules/warnings.js';
import { CHAIN_OF, CHOICES, choiceOf, parseProofNetwork, patchOf } from './data.js';
import { PROOF_NETWORK_STRINGS as S } from './strings.js';
import { ProofNetwork } from './view.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const owner = createOwnerClient({
  token: 't',
  fetch: (async (input: RequestInfo | URL) =>
    new Response(
      JSON.stringify(
        String(input).includes('passkey')
          ? { passkey: { registered: false, rpId: 'localhost', userId: 'AA', prfSalt: 'AA' } }
          : {},
      ),
      { status: 200 },
    )) as typeof fetch,
});

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.querySelectorAll('.al-sheet-layer').forEach((n) => n.remove());
  vi.restoreAllMocks();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}
const rulesAnswer = (defaultChain: string, version = 3): unknown => ({
  status: 'ok',
  version,
  rules: { proofs: { notarize: 'allow', defaultChain } },
});

interface Mock {
  readonly client: ApiClient;
  readonly gets: string[];
  readonly owned: { path: string; input: unknown; presence: unknown }[];
}
function mock(chain: string, options: { review?: unknown; save?: OwnerApiResult } = {}): Mock {
  const gets: string[] = [];
  const owned: Mock['owned'] = [];
  const client: ApiClient = {
    async get(path) {
      gets.push(path);
      if (path.includes('/review')) {
        return {
          kind: 'ok',
          status: 200,
          data: options.review ?? {
            status: 'review',
            review: 'a'.repeat(64),
            warnings: [{ code: 'proofs_chain_changed' }],
            askKeepDeliveryReceipts: false,
          },
        } as never;
      }
      return { kind: 'ok', status: 200, data: rulesAnswer(chain) } as never;
    },
    async post() {
      throw new Error('no post');
    },
    async owner(path, input, presence) {
      owned.push({ path, input, presence });
      return options.save ?? { kind: 'ok', status: 200, data: { status: 'saved', version: 4 } };
    },
  };
  return { client, gets, owned };
}
async function mount(m: Mock): Promise<void> {
  await act(async () => {
    root.render(h(ProofNetwork, { client: m.client, owner }));
  });
  await settle();
}
const text = (): string => document.body.textContent ?? '';
const buttons = (): HTMLButtonElement[] => [...document.body.querySelectorAll('button')];
const button = (t: string): HTMLButtonElement | undefined =>
  buttons().find((b) => b.textContent?.trim() === t);
async function click(el: Element | undefined | null): Promise<void> {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await settle();
}
async function type(el: HTMLInputElement | null, value: string): Promise<void> {
  expect(el).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, value);
    el?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const option = (label: string): HTMLElement | undefined =>
  [...document.body.querySelectorAll<HTMLElement>('[role="radio"], button, label')].find(
    (e) => e.textContent?.trim() === label,
  );

describe('the data', () => {
  it('offers Automatic first, then the two test networks, and no mainnet', () => {
    expect(CHOICES).toEqual(['auto', 'base-sepolia', 'gnosis-chiado']);
    expect(S.options.auto).toBe('Automatic (recommended)');
    expect(Object.values(CHAIN_OF)).toEqual(['base', 'base-sepolia', 'gnosis-chiado']);
    expect(JSON.stringify([S.options, CHAIN_OF])).not.toMatch(/main/i);
  });
  it('reads the stored value: the default means Automatic, anything not offered Custom (C2)', () => {
    expect(choiceOf('base')).toBe('auto');
    expect(choiceOf(undefined)).toBe('auto');
    expect(choiceOf('gnosis')).toBe('custom');
    expect(choiceOf(7)).toBe('custom');
    expect(choiceOf('base-sepolia')).toBe('base-sepolia');
    expect(choiceOf('gnosis-chiado')).toBe('gnosis-chiado');
  });
  it('checks the rules answer before use', () => {
    expect(parseProofNetwork(rulesAnswer('gnosis-chiado', 2))).toEqual({
      kind: 'ok',
      version: 2,
      choice: 'gnosis-chiado',
    });
    expect(parseProofNetwork({ status: 'not_valid' })).toEqual({ kind: 'unavailable' });
    expect(parseProofNetwork({ status: 'ok', version: -1, rules: {} })).toEqual({
      kind: 'unavailable',
    });
    expect(patchOf('gnosis-chiado')).toEqual({ proofs: { defaultChain: 'gnosis-chiado' } });
  });
});

describe('the picker', () => {
  it('shows Automatic (recommended) first and the test networks by friendly name', async () => {
    await mount(mock('base'));
    expect(text()).toContain(S.title);
    const labels = [S.options.auto, S.options['base-sepolia'], S.options['gnosis-chiado']];
    const at = labels.map((l) => text().indexOf(l));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(text()).not.toMatch(/mainnet|wallet|\bgas\b|seed phrase|transaction/i);
  });

  it('choosing a network reviews it, and the owner confirms with presence; nothing saves before', async () => {
    const m = mock('base');
    await mount(m);
    await click(option(S.options['gnosis-chiado']));
    expect(m.gets.some((g) => g.includes('/api/ui/rules/review?edit='))).toBe(true);
    expect(text()).toContain(WARNING_TEXT.proofs_chain_changed);
    expect(text()).toContain(S.sheetBody(S.options['gnosis-chiado']));
    expect(m.owned).toHaveLength(0);
    await click(button('Save with your master code'));
    await type(document.body.querySelector<HTMLInputElement>('input[name="owner-code"]'), '123456');
    await settle();
    await click(button('Confirm with your master code'));
    expect(m.owned).toHaveLength(1);
    expect(m.owned[0]?.path).toBe('/api/ui/rules');
    expect(m.owned[0]?.input).toEqual({
      review: 'a'.repeat(64),
      acknowledged: ['proofs_chain_changed'],
    });
    expect(m.owned[0]?.presence).toBe('123456');
    expect(text()).toContain(S.saved);
  });

  it('Wave C audit C2: an unknown stored value shows Custom and resets to Automatic (base)', async () => {
    const m = mock('gnosis');
    await mount(m);
    const custom = option(S.custom);
    expect(custom).toBeTruthy();
    expect(custom?.getAttribute('aria-checked')).toBe('true');
    expect(option(S.options.auto)?.getAttribute('aria-checked')).not.toBe('true');
    expect(text()).toContain(S.customHint);
    // Choosing Custom again does nothing.
    await click(custom);
    expect(m.gets.some((g) => g.includes('/review'))).toBe(false);
    await click(option(S.options.auto));
    const url = m.gets.find((g) => g.includes('/review')) ?? '';
    const edit = new URL(url, 'http://x').searchParams.get('edit') ?? '';
    const json = JSON.parse(atob(edit.replace(/-/g, '+').replace(/_/g, '/'))) as unknown;
    expect(json).toEqual({ base: 3, patch: { proofs: { defaultChain: 'base' } } });
    expect(text()).toContain(S.sheetBody(S.options.auto));
  });

  it('says prefer, not will use: the network is a preference (C2)', () => {
    expect(S.sheetBody('X')).toContain('prefer');
    expect(S.sheetBody('X')).not.toContain('will use');
    expect(S.saved).toContain('prefer');
  });

  it('the review asks for exactly the network chosen', async () => {
    const m = mock('base');
    await mount(m);
    await click(option(S.options['gnosis-chiado']));
    const url = m.gets.find((g) => g.includes('/review')) ?? '';
    const edit = new URL(url, 'http://x').searchParams.get('edit') ?? '';
    const json = JSON.parse(atob(edit.replace(/-/g, '+').replace(/_/g, '/'))) as unknown;
    expect(json).toEqual({ base: 3, patch: { proofs: { defaultChain: 'gnosis-chiado' } } });
  });

  it('a refused save says so and changes nothing', async () => {
    const m = mock('base', { save: { kind: 'presence_rejected' } });
    await mount(m);
    await click(option(S.options['base-sepolia']));
    await click(button('Save with your master code'));
    await type(document.body.querySelector<HTMLInputElement>('input[name="owner-code"]'), '000000');
    await settle();
    await click(button('Confirm with your master code'));
    expect(text()).not.toContain(S.saved);
    expect(text()).toMatch(/code|didn't|nothing/i);
  });

  it('a review the server refuses shows a plain message and no confirm button', async () => {
    const m = mock('base', { review: { error: 'x' } });
    await mount(m);
    await click(option(S.options['gnosis-chiado']));
    expect(text()).toContain(S.failed);
    expect(button('Save with your master code')).toBeUndefined();
    expect(m.owned).toHaveLength(0);
  });

  it('choosing what is already chosen does nothing', async () => {
    const m = mock('base');
    await mount(m);
    await click(option(S.options.auto));
    expect(m.gets.some((g) => g.includes('/review'))).toBe(false);
  });
});

describe('where it shows', () => {
  const health = async (): Promise<never> =>
    ({
      kind: 'ok',
      status: 200,
      data: { agent: 'running', relays: { connected: 1, total: 1 } },
    }) as never;
  it('never outside Under the hood: no request for it either', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await act(async () =>
      root.render(h(HoodProvider, { value: false }, h(AdvancedPage, { read: health }))),
    );
    await settle();
    expect(host.querySelector('[data-proof-network]')).toBeNull();
    expect(host.textContent).not.toContain(S.title);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('under the hood the picker is on the page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(rulesAnswer('base')), { status: 200 })),
    );
    await act(async () =>
      root.render(h(HoodProvider, { value: true }, h(AdvancedPage, { read: health }))),
    );
    await settle();
    expect(host.querySelector('[data-proof-network]')).not.toBeNull();
  });
});
