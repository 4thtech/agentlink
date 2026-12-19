// @vitest-environment jsdom
// M1-11c-a5: the Rules page (d1 Local-rules with DESIGN-ADJ-1 RU-2…RU-6; UX audit 6a–6c; 06 §3;
// 11 §5, §6.2; D-118, D-119).
//
// - Two groups: "Everyday" (proofs, new contacts, accepting terms) and a collapsed "More rules",
//   plus the limits for accepting terms. Each row shows its current value.
// - The selling warning shows only while the owner turns selling on, with the amount filled in.
// - An unsaved-changes bar counts the changes and offers Save and Discard.
// - Saving asks the server to prepare the edit, lists every warning in plain words, and the owner
//   ticks each one before the save button works (D-119). The browser never signs: the save is one
//   POST to the presence gate with the passkey assertion or the typed master code as its body.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAY_CONFIRM_STRINGS as P } from '@4thtech-io/ui';
import { createApiClient } from '../../api/client.js';
import { createPayConfirmClient } from '../../pay-confirm/index.js';
import { mayLeave, setLeaveGuard } from '../../leave-guard.js';
import { RulesPage, type RulesPageProps } from './index.js';
import { createOwnerClient } from './owner.js';
import { RULES_STRINGS as S } from './strings.js';
import { warningText } from './warnings.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NEVER_SAY =
  /\b(wallet|address|private key|seed phrase|transactions?|tx|gas|mint|notari[sz]e|smart contract|on-chain|blockchain|base|gnosis|chains?|usdc|usdt|tokens?|deposit|faucet|hash|nostr|relays?|encryption key|decrypt|polic(y|ies)|harness|envelopes?|agent card|mcp|owner key|signature|keystore|contract|legally binding|commitments?|password)\b/i;

let host: HTMLElement;
/** The card whose heading reads `title` (the shared Card names its section by its heading). */
const sectionTitled = (title: string): HTMLElement | undefined =>
  [...host.querySelectorAll<HTMLElement>('section')].find(
    (s) => s.querySelector('h2')?.textContent === title,
  );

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

// --- a scripted server -----------------------------------------------------------------------------

class Answer {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {}
}

interface Call {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly body?: Uint8Array;
}

type Handler = (call: Call) => unknown;

function server(routes: Record<string, unknown | Handler>) {
  const calls: Call[] = [];
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const headers = new Headers(init?.headers);
    const raw = init?.body;
    const body: Uint8Array | undefined =
      raw instanceof Uint8Array ? new Uint8Array(raw) : undefined;
    const call: Call = { url, method: init?.method ?? 'GET', headers, ...(body ? { body } : {}) };
    calls.push(call);
    const key = `${call.method} ${url.split('?')[0] ?? ''}`;
    let answer = routes[key];
    if (typeof answer === 'function') answer = (answer as Handler)(call);
    if (answer === undefined) return new Response('{}', { status: 404 });
    const a = answer instanceof Answer ? answer : new Answer(200, answer);
    return new Response(JSON.stringify(a.body), {
      status: a.status,
      headers: { 'content-type': 'application/json' },
    });
  };
  return { calls, fetch: fetchFn as typeof fetch };
}

const DEFAULTS = {
  proofs: {
    notarize: 'allow',
    dailyBudgetUSD: '5',
    perActionMaxUSD: '0.2',
    allowKeyDisclosure: 'approval',
  },
  contacts: { acceptInvites: 'approval', unknownSenders: 'queue', allowed: 'paired', listed: 0 },
  files: { maxSendSizeMB: 100, maxReceiveSizeMB: 200, allowedFolders: 0 },
  receipts: { autoDelivered: false },
  commitments: {
    accept: 'approval',
    autoAcceptDirection: 'buy',
    autoAcceptMaxUSD: '0',
    autoAcceptMinUSD: null,
    autoAcceptContacts: 2,
  },
  contactRules: 0,
};

const RULES = (rules: unknown = DEFAULTS, version = 0) => ({ status: 'ok', version, rules });
const NO_PASSKEY = {
  passkey: { registered: false, rpId: 'localhost', userId: 'AA', prfSalt: 'AA' },
};
const REVIEW_OK = {
  status: 'review',
  review: 'ab'.repeat(32),
  warnings: [],
  askKeepDeliveryReceipts: false,
};

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

async function mount(routes: Record<string, unknown>, credentials?: CredentialsContainer) {
  const srv = server(routes);
  const api = createApiClient({ fetch: srv.fetch, token: 't0ken' });
  const owner = createOwnerClient({
    fetch: srv.fetch,
    token: 't0ken',
    ...(credentials ? { credentials } : {}),
  });
  const payConfirm = createPayConfirmClient({
    fetch: srv.fetch,
    token: 't0ken',
    ...(credentials ? { credentials } : {}),
  });
  act(() => root.render(createElement<RulesPageProps>(RulesPage, { api, owner, payConfirm })));
  await flush();
  return srv;
}

const text = (): string => host.textContent ?? '';
const buttonByText = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const radio = (group: string, label: string): HTMLButtonElement | undefined => {
  const g = host.querySelector(`[role="radiogroup"][aria-label="${group}"]`);
  return [...(g?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])].find((b) =>
    b.textContent?.startsWith(label),
  );
};
const click = async (el: Element | null | undefined): Promise<void> => {
  expect(el).toBeTruthy();
  act(() => {
    (el as HTMLElement).click();
  });
  await flush();
};
const type = async (input: HTMLInputElement | null, value: string): Promise<void> => {
  expect(input).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await flush();
};
const moreToggle = (): HTMLButtonElement | null =>
  host.querySelector<HTMLButtonElement>('button[aria-controls="rules-more"]');
const expandMore = async (): Promise<void> => {
  if (moreToggle()?.getAttribute('aria-expanded') !== 'true') await click(moreToggle());
};
const switchNamed = (label: string): HTMLButtonElement | undefined =>
  [...host.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find(
    (b) => document.getElementById(b.getAttribute('aria-labelledby') ?? '')?.textContent === label,
  );
const inputLabelled = (label: string): HTMLInputElement | null => {
  const l = [...host.querySelectorAll('label')].find((x) => x.textContent === label);
  const id = l?.getAttribute('for');
  return id ? (document.getElementById(id) as HTMLInputElement | null) : null;
};
const decodeInput = (call: Call | undefined): unknown => {
  const raw = call?.headers.get('x-agentlink-input') ?? '';
  const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
};
const editOf = (call: Call | undefined): unknown => {
  const url = new URL(call?.url ?? '', 'http://localhost');
  const raw = url.searchParams.get('edit') ?? '';
  const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
};

// --- the page --------------------------------------------------------------------------------------

describe('Rules: two groups, current values (UX audit 6a; RU-2…RU-6)', () => {
  it('Everyday shows four rules; More rules starts collapsed', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    expect(host.querySelector('h1')?.textContent).toBe('Rules');
    const everyday = sectionTitled(S.everyday);
    expect(everyday?.querySelectorAll('.rl-row')).toHaveLength(4);
    expect(everyday?.textContent).toContain(S.proofTitle);
    expect(everyday?.textContent).toContain(S.invitesTitle);
    expect(everyday?.textContent).toContain(S.termsTitle);
    // SEC-RECEIPTS-DEFAULT: "Send received receipts", visible and on by default.
    expect(everyday?.textContent).toContain(S.sendReceivedTitle);
    expect(moreToggle()?.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('#rules-more')).toBeNull();
    expect(radio(S.proofTitle, S.allowed)?.getAttribute('aria-checked')).toBe('true');
    expect(inputLabelled(S.budget)?.value).toBe('5');
    expect(inputLabelled(S.askOver)?.value).toBe('0.2');
    expect(radio(S.termsTitle, S.askEveryTime)?.getAttribute('aria-checked')).toBe('true');
  });

  it('every three-way rule lists Allowed, Ask me, Never in that order, and no default moves', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    const labels = (group: string): string[] =>
      [...host.querySelectorAll(`[role="radiogroup"][aria-label="${group}"] [role="radio"]`)].map(
        (r) => r.textContent?.trim() ?? '',
      );
    const checked = (group: string): string | undefined =>
      host
        .querySelector(
          `[role="radiogroup"][aria-label="${group}"] [role="radio"][aria-checked="true"]`,
        )
        ?.textContent?.trim();
    expect(labels(S.proofTitle)).toEqual([S.allowed, S.askMe, S.never]);
    expect(labels(S.termsTitle)).toEqual([S.allow, S.askEveryTime, S.never]);
    expect(labels(S.invitesTitle)).toEqual([S.allow, S.askMe]);
    // The stored values did not move with the order: these are what the signed rules hold.
    expect(checked(S.proofTitle)).toBe(S.allowed);
    expect(checked(S.termsTitle)).toBe(S.askEveryTime);
    expect(checked(S.invitesTitle)).toBe(S.askMe);
    await click(radio(S.invitesTitle, S.allow));
    expect(checked(S.invitesTitle)).toBe(S.allow);
    expect(host.querySelector('.rl-unsaved')?.textContent).toContain(S.changes(1));
  });

  it('More rules: unknown senders, who can message, files, exports, auto-accept and the limits', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    await expandMore();
    const more = host.querySelector('#rules-more');
    expect(more).not.toBeNull();
    for (const t of [S.unknownTitle, S.whoTitle, S.filesTitle, S.exportsTitle, S.limitsTitle]) {
      expect(more?.textContent).toContain(t);
    }
    expect(radio(S.unknownTitle, S.hold)?.getAttribute('aria-checked')).toBe('true');
    expect(more?.textContent).toContain(S.whoPaired);
    expect(inputLabelled(S.sendLabel)?.value).toBe('100');
    expect(inputLabelled(S.receiveLabel)?.value).toBe('200');
    expect(switchNamed(S.buyTitle)?.getAttribute('aria-checked')).toBe('false');
    expect(switchNamed(S.sellTitle)?.getAttribute('aria-checked')).toBe('false');
  });

  it('no 11 §5.1 words in the default or the expanded view', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    expect(text()).not.toMatch(NEVER_SAY);
    await expandMore();
    expect(text()).not.toMatch(NEVER_SAY);
  });

  it('the fail-closed state shows the recover step (LS-1)', async () => {
    await mount({ 'GET /api/ui/rules': { status: 'not_valid' } });
    expect(text()).toContain(S.notValid);
    expect(host.querySelector('[role="radiogroup"]')).toBeNull();
  });

  it('not set up and unavailable show their states', async () => {
    await mount({ 'GET /api/ui/rules': new Answer(409, { error: 'not_set_up' }) });
    expect(text()).toContain(S.notSetUp);
    act(() => root.unmount());
    root = createRoot(host);
    await mount({ 'GET /api/ui/rules': new Answer(503, { error: 'unavailable' }) });
    expect(text()).toContain(S.unavailable);
  });

  it('auto-accept switches are off and explained when no contacts are listed', async () => {
    await mount({
      'GET /api/ui/rules': RULES({
        ...DEFAULTS,
        commitments: { ...DEFAULTS.commitments, autoAcceptContacts: 0 },
      }),
    });
    await expandMore();
    expect(switchNamed(S.buyTitle)?.disabled).toBe(true);
    expect(switchNamed(S.sellTitle)?.disabled).toBe(true);
    expect(text()).toContain(S.noListed);
  });
});

describe('the selling warning shows only while turning it on (UX audit 6b; 06 §3)', () => {
  it('hidden while off, shown with the amount while turning it on, hidden again when off', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    await expandMore();
    expect(text()).not.toContain(S.sellWarningTitle);
    await click(switchNamed(S.sellTitle));
    expect(text()).toContain(S.sellWarningTitle);
    await type(inputLabelled(S.sellMin), '50');
    expect(text()).toContain(S.sellWarning('$50.00'));
    await click(switchNamed(S.sellTitle));
    expect(text()).not.toContain(S.sellWarningTitle);
  });

  it('not shown when selling is already on', async () => {
    await mount({
      'GET /api/ui/rules': RULES({
        ...DEFAULTS,
        commitments: {
          ...DEFAULTS.commitments,
          autoAcceptDirection: 'sell',
          autoAcceptMinUSD: '50',
        },
      }),
    });
    await expandMore();
    expect(switchNamed(S.sellTitle)?.getAttribute('aria-checked')).toBe('true');
    expect(text()).not.toContain(S.sellWarningTitle);
  });
});

describe('unsaved changes (UX audit 6c)', () => {
  it('counts changes; Discard puts the current rules back', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    expect(host.querySelector('.rl-unsaved')).toBeNull();
    await click(radio(S.proofTitle, S.askMe));
    await type(inputLabelled(S.budget), '10');
    expect(host.querySelector('.rl-unsaved')?.textContent).toContain(S.changes(2));
    await click(buttonByText(S.discard));
    expect(host.querySelector('.rl-unsaved')).toBeNull();
    expect(radio(S.proofTitle, S.allowed)?.getAttribute('aria-checked')).toBe('true');
    expect(inputLabelled(S.budget)?.value).toBe('5');
  });

  it('an amount that is not dollars blocks saving and says why', async () => {
    await mount({ 'GET /api/ui/rules': RULES() });
    await type(inputLabelled(S.budget), 'five');
    expect(text()).toContain(S.invalidAmount);
    expect(buttonByText(S.reviewSave)?.disabled).toBe(true);
  });
});

describe('saving: review every warning, then one owner operation (D-119; I-4)', () => {
  it('sends only the changed fields, normalised, with the version the page showed', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(DEFAULTS, 3),
      'GET /api/ui/rules/review': REVIEW_OK,
      'GET /api/owner/passkey': NO_PASSKEY,
    });
    await click(radio(S.proofTitle, S.askMe));
    // At most the $10 hard limit (D-156).
    await type(inputLabelled(S.budget), '9.50');
    await click(buttonByText(S.reviewSave));
    const reviewCall = srv.calls.find((c) => c.url.startsWith('/api/ui/rules/review?'));
    expect(editOf(reviewCall)).toEqual({
      base: 3,
      patch: { proofs: { notarize: 'approval', dailyBudgetUSD: '9.5' } },
    });
  });

  it('lists each warning in plain words; save works only after every one is ticked', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': {
        ...REVIEW_OK,
        warnings: [{ code: 'proofs_spend_raised' }, { code: 'commitments_allow' }],
      },
      'GET /api/owner/passkey': NO_PASSKEY,
      'POST /api/ui/rules': { status: 'saved', version: 1 },
    });
    await click(radio(S.invitesTitle, S.allow));
    await click(radio(S.termsTitle, S.allow));
    await click(buttonByText(S.reviewSave));
    const confirm = sectionTitled(S.confirmTitle);
    expect(confirm).not.toBeNull();
    const boxes = [
      ...(confirm?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? []),
    ];
    expect(boxes).toHaveLength(2);
    expect(confirm?.textContent).toContain(warningText('proofs_spend_raised'));
    expect(confirm?.textContent).toContain(warningText('commitments_allow'));
    await type(inputLabelled(S.codeLabel), 'ABCD-EFGH');
    expect(buttonByText(S.saveCode)?.disabled).toBe(true);
    await click(boxes[0]);
    expect(buttonByText(S.saveCode)?.disabled).toBe(true);
    await click(boxes[1]);
    expect(buttonByText(S.saveCode)?.disabled).toBe(false);
    await click(buttonByText(S.saveCode));

    const post = srv.calls.find((c) => c.method === 'POST');
    expect(post?.url).toBe('/api/ui/rules');
    expect(decodeInput(post)).toEqual({
      review: 'ab'.repeat(32),
      acknowledged: ['proofs_spend_raised', 'commitments_allow'],
    });
    expect(post?.headers.get('content-type')).toBe('application/octet-stream');
    expect(post?.headers.get('x-agentlink-csrf')).toBe('t0ken');
    expect(post?.headers.get('x-agentlink-presence')).toBeNull();
    expect(new TextDecoder().decode(post?.body)).toBe('ABCD-EFGH');
    expect(text()).toContain(S.saved);
    // The page reloads the rules from the server after a save.
    expect(srv.calls.filter((c) => c.url === '/api/ui/rules' && c.method === 'GET')).toHaveLength(
      2,
    );
  });

  it('no warnings: says so, and saves without ticking anything', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': REVIEW_OK,
      'GET /api/owner/passkey': NO_PASSKEY,
      'POST /api/ui/rules': { status: 'saved', version: 1 },
    });
    await click(radio(S.invitesTitle, S.allow));
    await click(buttonByText(S.reviewSave));
    expect(text()).toContain(S.noWarnings);
    await type(inputLabelled(S.codeLabel), 'ABCD-EFGH');
    await click(buttonByText(S.saveCode));
    expect(decodeInput(srv.calls.find((c) => c.method === 'POST'))).toEqual({
      review: 'ab'.repeat(32),
      acknowledged: [],
    });
  });

  it('the sell warning on the confirm screen names the amount', async () => {
    await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': { ...REVIEW_OK, warnings: [{ code: 'sell_auto_accept' }] },
      'GET /api/owner/passkey': NO_PASSKEY,
    });
    await expandMore();
    await click(switchNamed(S.sellTitle));
    await type(inputLabelled(S.sellMin), '50');
    await click(buttonByText(S.reviewSave));
    const confirm = sectionTitled(S.confirmTitle);
    expect(confirm?.textContent).toContain(warningText('sell_auto_accept', { amount: '$50.00' }));
  });

  it('with a passkey: the passkey prompt only after the click, for the ceremony of this save; its assertion is the body', async () => {
    let asked = 0;
    const credentials = {
      get: () => {
        asked += 1;
        return Promise.resolve({
          rawId: new Uint8Array([1, 2]).buffer,
          response: {
            authenticatorData: new Uint8Array(37).buffer,
            clientDataJSON: new Uint8Array(3).buffer,
            signature: new Uint8Array(4).buffer,
            userHandle: new Uint8Array([9]).buffer,
          },
          getClientExtensionResults: () => ({
            prf: { results: { first: new Uint8Array(32).fill(7).buffer } },
          }),
        });
      },
    } as unknown as CredentialsContainer;
    const srv = await mount(
      {
        'GET /api/ui/rules': RULES(),
        'GET /api/ui/rules/review': REVIEW_OK,
        'GET /api/owner/passkey': {
          passkey: {
            registered: true,
            rpId: 'localhost',
            userId: 'AA',
            prfSalt: 'AA',
            credentialId: 'AQI',
          },
        },
        'POST /api/ui/rules': (call: Call) =>
          call.headers.get('x-agentlink-presence') === 'challenge'
            ? {
                status: 'ready',
                ceremony: 'C'.repeat(22),
                publicKey: {
                  rpId: 'localhost',
                  challenge: 'AAEC',
                  allowCredentials: ['AQI'],
                  timeoutMs: 120000,
                  prfSalt: 'AA',
                },
              }
            : { status: 'saved', version: 1 },
      },
      credentials,
    );
    await click(radio(S.invitesTitle, S.allow));
    await click(buttonByText(S.reviewSave));
    expect(asked).toBe(0);
    expect(inputLabelled(S.codeLabel)).toBeNull();
    await click(buttonByText(S.save));
    expect(asked).toBe(1);
    const [ask, post] = srv.calls.filter((c) => c.method === 'POST');
    expect(ask?.headers.get('x-agentlink-presence')).toBe('challenge');
    expect(ask?.headers.get('x-agentlink-input')).toBe(post?.headers.get('x-agentlink-input'));
    expect(post?.headers.get('x-agentlink-presence')).toBe('passkey');
    expect(post?.headers.get('x-agentlink-ceremony')).toBe('C'.repeat(22));
    // credentialId, authenticatorData, clientDataJSON, signature, userHandle, PRF output: each with
    // a 16-bit length first.
    expect(post?.body?.length).toBe(2 + 2 + 2 + 37 + 2 + 3 + 2 + 4 + 2 + 1 + 2 + 32);
    expect(text()).toContain(S.saved);
  });

  it('delivery receipts on from an older default: the page asks, the answer prepares again', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': (call: Call) => {
        const edit = editOf(call) as { keepDeliveryReceipts?: boolean };
        return {
          ...REVIEW_OK,
          review: edit.keepDeliveryReceipts === true ? 'cd'.repeat(32) : 'ab'.repeat(32),
          askKeepDeliveryReceipts: true,
          warnings: edit.keepDeliveryReceipts === true ? [] : [],
        };
      },
      'GET /api/owner/passkey': NO_PASSKEY,
      'POST /api/ui/rules': { status: 'saved', version: 1 },
    });
    await click(radio(S.invitesTitle, S.allow));
    await click(buttonByText(S.reviewSave));
    expect(text()).toContain(S.keepText);
    expect(switchNamed(S.keepTitle)?.getAttribute('aria-checked')).toBe('false');
    await click(switchNamed(S.keepTitle));
    const reviews = srv.calls.filter((c) => c.url.startsWith('/api/ui/rules/review?'));
    expect(reviews).toHaveLength(2);
    expect(editOf(reviews[1])).toMatchObject({ keepDeliveryReceipts: true });
    await type(inputLabelled(S.codeLabel), 'ABCD-EFGH');
    await click(buttonByText(S.saveCode));
    expect(decodeInput(srv.calls.find((c) => c.method === 'POST'))).toMatchObject({
      review: 'cd'.repeat(32),
    });
  });

  const outcomes: [string, Answer, string][] = [
    ['a wrong master code', new Answer(403, { status: 'presence_rejected' }), S.wrongCode],
    ['too many tries', new Answer(429, { status: 'wait', retryAfter: 30 }), S.wait(30)],
    ['a refused save', new Answer(409, { status: 'refused' }), S.refused],
    ['rules changed elsewhere', new Answer(409, { error: 'stale' }), S.stale],
    ['another approval in progress', new Answer(409, { status: 'busy' }), S.busy],
    ['a server failure', new Answer(500, { status: 'failed' }), S.failed],
  ];
  for (const [name, answer, message] of outcomes) {
    it(`${name}: says so in plain words`, async () => {
      await mount({
        'GET /api/ui/rules': RULES(),
        'GET /api/ui/rules/review': REVIEW_OK,
        'GET /api/owner/passkey': NO_PASSKEY,
        'POST /api/ui/rules': answer,
      });
      await click(radio(S.invitesTitle, S.allow));
      await click(buttonByText(S.reviewSave));
      await type(inputLabelled(S.codeLabel), 'ABCD-EFGH');
      await click(buttonByText(S.saveCode));
      expect(text()).toContain(message);
      expect(text()).not.toContain(S.saved);
    });
  }

  it('Back to editing keeps the changes and sends nothing', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': REVIEW_OK,
      'GET /api/owner/passkey': NO_PASSKEY,
    });
    await click(radio(S.proofTitle, S.never));
    await click(buttonByText(S.reviewSave));
    await click(buttonByText(S.back));
    expect(radio(S.proofTitle, S.never)?.getAttribute('aria-checked')).toBe('true');
    expect(srv.calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

// M1-PAY-CONFIRM-b (04 §2.5.3 table; b11 §19.1; D-132 decision 1 (a)): a change to a spending
// limit is confirmed on the sheet with the platform check, showing old and new values. Any other
// change keeps the ordinary save above.
describe('spending limits: confirmed on the sheet (D-132)', () => {
  const READY = {
    status: 'ready',
    ceremony: 'c'.repeat(22),
    statement: {
      v: 1,
      kind: 'limits',
      amountUsd: null,
      purpose: 'limits_change',
      counterparty: null,
      changes: [{ field: 'proofs.dailyBudgetUSD', old: '5', new: '10' }],
    },
    expiresInMs: 120000,
    publicKey: {
      rpId: 'localhost',
      challenge: 'AQIDBA',
      allowCredentials: [],
      userVerification: 'required',
      timeoutMs: 120000,
      prfSalt: 'BQY',
    },
  };

  it('Save opens the sheet with the reviewed edit; it never posts the ordinary save', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': { ...REVIEW_OK, warnings: [{ code: 'proofs_spend_raised' }] },
      'GET /api/owner/passkey': NO_PASSKEY,
      'POST /api/ui/pay-confirm/begin': READY,
      'POST /api/ui/pay-confirm/finish': { status: 'applied' },
    });
    await type(inputLabelled(S.budget), '10');
    await click(buttonByText(S.reviewSave));
    // No code field on the review: the sheet asks for the check.
    expect(inputLabelled(S.codeLabel)).toBeNull();
    const box = sectionTitled(S.confirmTitle)?.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    expect(buttonByText(S.continueToConfirm)?.disabled).toBe(true);
    await click(box);
    await click(buttonByText(S.continueToConfirm));
    const begin = srv.calls.find((c) => c.url === '/api/ui/pay-confirm/begin');
    expect(decodeInput(begin)).toEqual({
      flow: 'limits',
      review: 'ab'.repeat(32),
      acknowledged: ['proofs_spend_raised'],
    });
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Change your spending limits');
    expect(dialog?.textContent).toContain('$5');
    expect(dialog?.textContent).toContain('$10');
    expect(srv.calls.some((c) => c.method === 'POST' && c.url === '/api/ui/rules')).toBe(false);

    // No passkey here: the master code on the sheet.
    const code = document.querySelector<HTMLInputElement>('[role="dialog"] input[type="password"]');
    await type(code, 'ABCD-EFGH');
    await click(
      [...document.querySelectorAll('button')].find((b) => b.textContent === P.confirmCode),
    );
    const finish = srv.calls.find((c) => c.url === '/api/ui/pay-confirm/finish');
    expect(new TextDecoder().decode(finish?.body)).toBe('ABCD-EFGH');
    expect(text()).toContain(S.saved);
  });

  it('cancelling the sheet goes back to the review and saves nothing', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(),
      'GET /api/ui/rules/review': REVIEW_OK,
      'GET /api/owner/passkey': NO_PASSKEY,
      'POST /api/ui/pay-confirm/begin': READY,
    });
    await click(radio(S.proofTitle, S.never));
    await click(buttonByText(S.reviewSave));
    await click(buttonByText(S.continueToConfirm));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === P.cancel));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(srv.calls.some((c) => c.url === '/api/ui/pay-confirm/finish')).toBe(false);
    expect(sectionTitled(S.confirmTitle)).not.toBeNull();
  });
});

describe('hard limits and sending limits (SEC-HARD-CEILING, SEC-OUTBOUND-CAPS; D-156)', () => {
  const WITH_LIMITS = {
    ...DEFAULTS,
    proofs: {
      ...DEFAULTS.proofs,
      perActionMaxUSD: '0.2',
      hardMaxPerActionUSD: '0.5',
      hardDailyUSD: '10',
    },
    outgoing: {
      messagesPerContactPerDay: 300,
      messagesPerDay: 1000,
      filesPerContactPerDay: 50,
      filesPerDay: 200,
      fileMBPerDay: 2000,
    },
  };

  it('shows the hard limits and the sending limits with their current values', async () => {
    await mount({ 'GET /api/ui/rules': RULES(WITH_LIMITS) });
    await expandMore();
    expect(text()).toContain(S.hardTitle);
    expect(text()).toContain(S.sendingTitle);
    expect(inputLabelled(S.hardPerProof)?.value).toBe('0.5');
    expect(inputLabelled(S.hardDaily)?.value).toBe('10');
    expect(inputLabelled(S.sendMessagesContact)?.value).toBe('300');
    expect(inputLabelled(S.sendMessagesDay)?.value).toBe('1000');
    expect(inputLabelled(S.sendFilesContact)?.value).toBe('50');
    expect(inputLabelled(S.sendFilesDay)?.value).toBe('200');
    expect(inputLabelled(S.sendMBDay)?.value).toBe('2000');
    expect(text()).not.toMatch(NEVER_SAY);
  });

  it('a raised hard limit goes to the review as a proofs field; a sending limit as outgoing', async () => {
    const srv = await mount({
      'GET /api/ui/rules': RULES(WITH_LIMITS, 2),
      'GET /api/ui/rules/review': REVIEW_OK,
      'GET /api/owner/passkey': NO_PASSKEY,
    });
    await expandMore();
    await type(inputLabelled(S.hardDaily), '20');
    await type(inputLabelled(S.sendMessagesDay), '2000');
    await click(buttonByText(S.reviewSave));
    const reviewCall = srv.calls.find((c) => c.url.startsWith('/api/ui/rules/review?'));
    expect(editOf(reviewCall)).toEqual({
      base: 2,
      patch: { proofs: { hardDailyUSD: '20' }, outgoing: { messagesPerDay: 2000 } },
    });
  });

  it('an "ask me above" amount over the hard limit blocks saving and says why', async () => {
    await mount({ 'GET /api/ui/rules': RULES(WITH_LIMITS) });
    await type(inputLabelled(S.askOver), '0.9');
    expect(text()).toContain(S.softAboveHard);
    expect(buttonByText(S.reviewSave)?.disabled).toBe(true);
  });

  it('a sending limit that is not a whole number in range blocks saving', async () => {
    await mount({ 'GET /api/ui/rules': RULES(WITH_LIMITS) });
    await expandMore();
    await type(inputLabelled(S.sendMessagesDay), '0');
    expect(buttonByText(S.reviewSave)?.disabled).toBe(true);
  });
});

describe('R1-UI-15: leaving with unsaved changes', () => {
  afterEach(() => setLeaveGuard(undefined));

  it('asks before the person leaves while a rule is changed, and not after Discard', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await mount({ 'GET /api/ui/rules': RULES() });
    expect(mayLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    await click(radio(S.proofTitle, S.askMe));
    expect(mayLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledWith(S.leaveWarning);
    confirm.mockReturnValue(true);
    expect(mayLeave()).toBe(true);
    // Said yes: the guard is off and the next change turns it on again.
    await click(radio(S.proofTitle, S.allowed));
    await click(radio(S.proofTitle, S.askMe));
    await click(buttonByText(S.discard));
    confirm.mockClear();
    expect(mayLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('turns the guard off when the page goes away', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await mount({ 'GET /api/ui/rules': RULES() });
    await click(radio(S.proofTitle, S.askMe));
    act(() => root.unmount());
    root = createRoot(host);
    expect(mayLeave()).toBe(true);
    confirm.mockRestore();
  });
});
