// M1-11c-a4c: Add credits by QR (Chiado now) and Withdraw credits, the local UI API (D-122, D-123;
// 08 §1; 11 §5.6; 12 §4.1, §4.4; 04 §2.5, §2.5.1; I-4, I-7).
//
// - `GET /api/ui/proofs/top-up` (no presence): per network a fixed word and, on the Gnosis test
//   network (Chiado) only, the agent's address for the QR code and copy button, with what arrived,
//   what can become credits and the credits that can be withdrawn, in dollars and in base units. Any
//   other testnet is "coming soon"; a mainnet is never listed.
// - `POST /api/ui/proofs/top-up` and `POST /api/ui/proofs/withdraw` are owner operations: both
//   `presence: true`, so the central presence gate runs first (routes.ts, approval-server.ts). Each
//   signs exactly one owner action, `credits.deposit` or `credits.withdraw`, after checking its input
//   against a fresh read: the network, the exact amount it confirmed and, for a withdrawal, the agent's
//   own account as the recipient (the only one allowed until the recipient grant, IR-M1-4c-b-1 M-1).
//   Bad input signs nothing, so the gate answers 409 and core is never called.
// - Answers are fixed words and dollar amounts: never a key, a hash, a URL or an error's text.
import type { CreditsMoveResult, TopUpView } from '@4thtech-io/core';
import {
  TAGS,
  bip340Verify,
  canonicalizeToBytes,
  decodeHex,
  encodeUtf8,
  sha256,
  taggedHash,
  type JsonObject,
  type OwnerPresence,
} from '@4thtech-io/crypto';
import { MemoryOwnerKeyStore } from '@4thtech-io/crypto/testing';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  readOnlyClient,
  type LocalUiContext,
  type LocalUiCreditsPort,
  type LocalUiReadClient,
} from '../context.js';
import type {
  LocalUiOwnerOperation,
  LocalUiOwnerRoute,
  LocalUiReadRoute,
  LocalUiRequest,
} from '../route-types.js';
import { createLocalUiRoutes } from '../routes.js';
import { OWNER_ACTION_OPS } from '../../owner-allowlist.js';
import type { OwnerReview, OwnerSignRequest, OwnerSignature } from '../../owner-operation.js';
import { proofsRoutes } from './proofs.js';

const AGENT = '0x71c4000000000000000000000000000000009a2e';
const OTHER = '0x' + '22'.repeat(20);
const XDAI = 10n ** 18n;
const presence = (): OwnerPresence => ({ kind: 'passphrase', secret: encodeUtf8('master code') });
const OWNER = new MemoryOwnerKeyStore(new Uint8Array(32).fill(7), presence());
let OWNER_NOSTR: Uint8Array = new Uint8Array(32);
beforeAll(async () => {
  OWNER_NOSTR = (await OWNER.getPublicKeys()).ownerNostr;
});

function chiado(over: Partial<Record<string, unknown>> = {}) {
  return {
    chainId: 10200,
    chain: 'gnosis-chiado',
    method: 'address' as const,
    available: true as const,
    token: 'NATIVE',
    received: { amount: (5n * XDAI).toString(), usd: '5' },
    addable: { amount: (5n * XDAI - 10n ** 16n).toString(), usd: '4.99' },
    credits: { amount: (2n * XDAI).toString(), usd: '2' },
    // CHIADO-ON: from the chain quote (0.001 xDAI per proof) and the kept-back reserve.
    pricePerProof: { amount: (10n ** 15n).toString(), usd: '0.001' },
    minimum: { amount: (10n ** 15n).toString(), usd: '0.001' },
    reserve: { amount: (10n ** 16n).toString(), usd: '0.01' },
    ...over,
  };
}

/** What the page gets for the default Chiado entry's price, minimum, reserve and suggestions. */
const PRICING = {
  pricePerProof: { usd: '$0.001', amount: (10n ** 15n).toString() },
  minimum: { usd: '$0.001', amount: (10n ** 15n).toString() },
  reserve: { usd: '$0.01', amount: (10n ** 16n).toString() },
  // To send, reserve included: n proofs at the quote (at least the minimum) plus the reserve.
  suggestedAmounts: [
    { proofs: 10, usd: '$0.02', amount: (2n * 10n ** 16n).toString() },
    { proofs: 50, usd: '$0.06', amount: (6n * 10n ** 16n).toString() },
    { proofs: 100, usd: '$0.11', amount: (11n * 10n ** 16n).toString() },
  ],
};

const base = { chainId: 84532, chain: 'base-sepolia', method: 'coming_soon' as const };

function okView(chains: readonly unknown[] = [base, chiado()]): TopUpView {
  return { status: 'ok', agentId: AGENT, chains } as TopUpView;
}

function fakeClient(topUp: () => Promise<TopUpView>): LocalUiReadClient {
  return {
    agentId: AGENT,
    getProof: () => Promise.reject(new Error('not used')),
    listActivity: () => Promise.reject(new Error('not used')),
    messages: {
      conversations: () => Promise.reject(new Error('not used')),
      list: () => Promise.reject(new Error('not used')),
      pulseTimes: () => Promise.reject(new Error('not used')),
      flowEvents: () => Promise.reject(new Error('not used')),
    },
    filesIo: {
      received: () => Promise.reject(new Error('not used')),
      sent: () => Promise.reject(new Error('not used')),
      savedName: () => Promise.reject(new Error('not used')),
    },
    policy: {
      load: () => Promise.reject(new Error('not used')),
      prepareEdit: () => Promise.reject(new Error('not used')),
      recordReceiptsKept: () => Promise.reject(new Error('not used')),
    },
    files: {
      resolvedFolders: () => Promise.reject(new Error('not used')),
      preparePolicyEdit: () => Promise.reject(new Error('not used')),
    },
    proofs: {
      list: () => Promise.resolve({ items: [] }),
      creditsBalance: () => Promise.resolve({ status: 'unavailable' }),
      topUp,
    },
    contacts: {
      list: () => Promise.reject(new Error('not used')),
      safetyCode: () => Promise.reject(new Error('not used')),
      prepareCheck: () => Promise.reject(new Error('not used')),
      prepareRename: () => Promise.reject(new Error('not used')),
      prepareRemove: () => Promise.reject(new Error('not used')),
      prepareBlock: () => Promise.reject(new Error('not used')),
      prepareUnblock: () => Promise.reject(new Error('not used')),
      prepareKeep: () => Promise.reject(new Error('not used')),
    },
  };
}

interface Calls {
  deposit: unknown[];
  withdraw: unknown[];
}

function ctx(
  view: TopUpView | (() => Promise<TopUpView>),
  answer: CreditsMoveResult = { status: 'done' },
  calls: Calls = { deposit: [], withdraw: [] },
): { context: LocalUiContext; calls: Calls } {
  const topUp = typeof view === 'function' ? view : () => Promise.resolve(view);
  const credits: LocalUiCreditsPort = {
    addReceivedFunds: (signed) => {
      calls.deposit.push(signed);
      return Promise.resolve(answer);
    },
    withdrawCredits: (signed) => {
      calls.withdraw.push(signed);
      return Promise.resolve(answer);
    },
  };
  return {
    context: {
      client: fakeClient(topUp),
      credits,
      ownerContext: () =>
        Promise.resolve({
          agent: AGENT,
          owner: {
            ownerEvm: new Uint8Array(20),
            ownerNostr: OWNER_NOSTR,
            ownerEnc: new Uint8Array(32),
          },
        }),
      applyOwnerAction: () => Promise.reject(new Error('not used')),
      now: () => 1_800_000_000_000,
    },
    calls,
  };
}

/** A presence-backed owner operation that signs with a fixed owner key and records what it saw. */
function ownerOp(): LocalUiOwnerOperation & {
  reviews: OwnerReview[];
  requests: OwnerSignRequest[];
} {
  const reviews: OwnerReview[] = [];
  const requests: OwnerSignRequest[] = [];
  return {
    reviews,
    requests,
    async sign(review, reqs): Promise<readonly OwnerSignature[]> {
      reviews.push(review);
      requests.push(...reqs);
      const session = await OWNER.unlock(presence());
      try {
        const out: OwnerSignature[] = [];
        for (const r of reqs) {
          if (r.kind !== 'owner-action') throw new Error('owner actions only');
          out.push({
            kind: 'owner-action',
            signed: { body: r.action, sig: await session.signOwnerAction(r.action) },
          });
        }
        return out;
      } finally {
        await session.close();
      }
    },
  };
}

function readRoute(path: string): LocalUiReadRoute {
  const found = proofsRoutes.find((r) => r.path === path && r.method === 'GET');
  if (found === undefined || found.presence) throw new Error(`no read route ${path}`);
  return found;
}

function ownerRoute(path: string): LocalUiOwnerRoute {
  const found = proofsRoutes.find((r) => r.path === path && r.method === 'POST');
  if (found === undefined || found.presence !== true) throw new Error(`no owner route ${path}`);
  return found;
}

const req = (input?: unknown): LocalUiRequest => ({
  params: {},
  query: new URLSearchParams(),
  ...(input === undefined ? {} : { input: input as never }),
});

const SECRETISH =
  /seed|secret|private|sig\b|signature|url|https?:|key\b|txHash|tx_?hash|wallet|gas|0x[0-9a-f]{64}/i;

describe('routes (M1-11c-a4c)', () => {
  it('adds one read and two owner routes, both behind the presence gate', () => {
    expect(proofsRoutes.map((r) => [r.method, r.path, r.presence])).toEqual([
      ['GET', '/api/ui/proofs', false],
      ['GET', '/api/ui/proofs/credits', false],
      ['GET', '/api/ui/proofs/top-up', false],
      ['POST', '/api/ui/proofs/top-up', true],
      ['POST', '/api/ui/proofs/withdraw', true],
      // PROOF-LIST-DETAIL: Check proof and Save proof file (mark kind, proofs-detail.test.ts).
      ['POST', '/api/ui/proofs/:id/verify', 'mark'],
      ['POST', '/api/ui/proofs/:id/export', 'mark'],
      // PROOF-ADD-OWN-a: Get free test credits (mark kind, proofs-free-credits.test.ts).
      ['POST', '/api/ui/proofs/free-credits', 'mark'],
    ]);
    const registry = createLocalUiRoutes();
    for (const [method, path] of [
      ['GET', '/api/ui/proofs/top-up'],
      ['POST', '/api/ui/proofs/top-up'],
      ['POST', '/api/ui/proofs/withdraw'],
    ] as const) {
      const hit = registry.match(method, path);
      expect(hit !== undefined && hit !== 'method' && hit.route.presence).toBe(method === 'POST');
    }
    expect(registry.match('GET', '/api/ui/proofs/withdraw')).toBe('method');
  });

  it('the owner key may sign the two credits ops (owner allowlist)', () => {
    expect(OWNER_ACTION_OPS).toContain('credits.deposit');
    expect(OWNER_ACTION_OPS).toContain('credits.withdraw');
  });

  it('the read-only client view gains the top-up read and nothing that moves funds', () => {
    let asked = 0;
    const client = {
      agentId: AGENT,
      getProof: () => Promise.reject(new Error('x')),
      proofs: {
        list: () => Promise.resolve({ items: [] }),
        creditsBalance: () => Promise.resolve({ status: 'unavailable' }),
        receiveOptions: () => {
          asked += 1;
          return Promise.resolve({ status: 'unavailable' });
        },
        addReceivedFunds: () => Promise.reject(new Error('never')),
        withdrawCredits: () => Promise.reject(new Error('never')),
        requestFaucet: () => Promise.reject(new Error('never')),
      },
    };
    const view = readOnlyClient(client as never);
    expect(Object.keys(view.proofs).sort()).toEqual(['creditsBalance', 'list', 'topUp']);
    void view.proofs.topUp();
    expect(asked).toBe(1);
  });
});

describe('GET /api/ui/proofs/top-up', () => {
  it('a sub-cent amount keeps its digits, never $0.00', async () => {
    const addable = { amount: (4n * 10n ** 15n).toString(), usd: '0.004' };
    const { context } = ctx(okView([chiado({ addable })]));
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect(JSON.stringify(res.body)).toContain('"usd":"$0.004"');
  });

  it('Chiado: the address for the QR code and the amounts; Base Sepolia coming soon', async () => {
    const { context } = ctx(okView());
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect(res).toEqual({
      status: 200,
      body: {
        status: 'ok',
        networks: [
          { network: 'base-test', method: 'coming_soon' },
          {
            network: 'gnosis-test',
            method: 'address',
            available: true,
            address: AGENT,
            received: '$5.00',
            addable: { usd: '$4.99', amount: (5n * XDAI - 10n ** 16n).toString() },
            credits: { usd: '$2.00', amount: (2n * XDAI).toString() },
            ...PRICING,
          },
        ],
      },
    });
  });

  it('the price, minimum and suggestions follow the chain quote, never a fixed 0.1 xDAI (CHIADO-ON)', async () => {
    const { context } = ctx(
      okView([
        chiado({
          pricePerProof: { amount: (10n ** 17n).toString(), usd: '0.1' },
          minimum: { amount: (10n ** 17n).toString(), usd: '0.1' },
        }),
      ]),
    );
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect((res.body as { networks: unknown[] }).networks[0]).toMatchObject({
      pricePerProof: { usd: '$0.10', amount: (10n ** 17n).toString() },
      minimum: { usd: '$0.10', amount: (10n ** 17n).toString() },
      reserve: { usd: '$0.01', amount: (10n ** 16n).toString() },
      suggestedAmounts: [
        { proofs: 10, usd: '$1.01', amount: (101n * 10n ** 16n).toString() },
        { proofs: 50, usd: '$5.01', amount: (501n * 10n ** 16n).toString() },
        { proofs: 100, usd: '$10.01', amount: (1001n * 10n ** 16n).toString() },
      ],
    });
  });

  it('leaves out a Gnosis entry whose price, minimum or reserve is missing or malformed', async () => {
    for (const over of [
      { pricePerProof: undefined },
      { minimum: { amount: '1e15', usd: '0.001' } },
      { reserve: { amount: '1', usd: 'x' } },
      { pricePerProof: { amount: '0', usd: '0' } },
    ]) {
      const { context } = ctx(okView([chiado(over)]));
      const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
      expect(res.body).toEqual({ status: 'ok', networks: [] });
    }
  });

  it('the address appears only for the Gnosis test network', async () => {
    const { context } = ctx(okView([base]));
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect(JSON.stringify(res.body)).not.toContain(AGENT);
    expect(JSON.stringify(res.body)).not.toContain(AGENT.slice(2, 10));
  });

  it('leaves out a mainnet, an unknown chain and a malformed entry', async () => {
    const { context } = ctx(
      okView([
        { chainId: 100, chain: 'gnosis', method: 'address', available: true },
        { chainId: 1, chain: 'ethereum', method: 'coming_soon' },
        chiado({ addable: { amount: '12abc', usd: '1' } }),
        base,
      ]),
    );
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect(res).toEqual({
      status: 200,
      body: { status: 'ok', networks: [{ network: 'base-test', method: 'coming_soon' }] },
    });
  });

  it('a Gnosis read that failed keeps the address and says not available', async () => {
    const { context } = ctx(
      okView([{ chainId: 10200, chain: 'gnosis-chiado', method: 'address', available: false }]),
    );
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect(res.body).toEqual({
      status: 'ok',
      networks: [{ network: 'gnosis-test', method: 'address', available: false, address: AGENT }],
    });
  });

  it('not set up, unavailable and a thrown error are the shared fixed answers', async () => {
    const route = readRoute('/api/ui/proofs/top-up');
    const none = { ...ctx(okView()).context, client: undefined };
    expect(await route.handler(none, req())).toEqual({
      status: 409,
      body: { error: 'not_set_up' },
    });
    expect(await route.handler(ctx({ status: 'unavailable' }).context, req())).toEqual({
      status: 503,
      body: { error: 'unavailable' },
    });
    const thrown = ctx(() => Promise.reject(new Error('https://rpc.example/KEY'))).context;
    const res = await route.handler(thrown, req());
    expect(res).toEqual({ status: 503, body: { error: 'unavailable' } });
  });

  it('carries no secret', async () => {
    const res = await readRoute('/api/ui/proofs/top-up').handler(ctx(okView()).context, req());
    expect(JSON.stringify(res.body)).not.toMatch(SECRETISH);
  });
});

describe('POST /api/ui/proofs/top-up: turn received funds into credits', () => {
  const amount = (5n * XDAI - 10n ** 16n).toString();

  it('signs exactly one credits.deposit for the confirmed amount, then core applies it', async () => {
    const { context, calls } = ctx(okView());
    const owner = ownerOp();
    const res = await ownerRoute('/api/ui/proofs/top-up').handler(
      context,
      req({ network: 'gnosis-test', amount }),
      owner,
    );
    expect(res).toEqual({ status: 200, body: { status: 'done' } });
    expect(owner.requests).toHaveLength(1);
    const action = (owner.requests[0] as { action: JsonObject }).action;
    expect(Object.keys(action).sort()).toEqual(
      ['agent', 'expiresAt', 'issuedAt', 'nonce', 'op', 'owner', 'params', 'v'].sort(),
    );
    expect(action).toMatchObject({
      v: 1,
      agent: AGENT,
      owner: Buffer.from(OWNER_NOSTR).toString('hex'),
      op: 'credits.deposit',
      params: { chainId: 10200, token: 'NATIVE', amount },
      issuedAt: 1_800_000_000,
      expiresAt: 1_800_000_600,
    });
    expect(action['nonce']).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // The page was the confirmation: the review names the amount in dollars and the network.
    expect(owner.reviews[0]?.lines.join(' ')).toContain('$4.99');
    expect(owner.reviews[0]?.lines.join(' ')).toContain('Gnosis test network');
    expect(calls.deposit).toHaveLength(1);
    const signed = calls.deposit[0] as { body: JsonObject; sig: string };
    expect(signed.body).toEqual(action);
    const digest = taggedHash(TAGS.ownerAction, sha256(canonicalizeToBytes(signed.body)));
    expect(bip340Verify(OWNER_NOSTR, digest, decodeHex(signed.sig, { length: 64 }))).toBe(true);
  });

  it('signs nothing for bad input, another network or more than can be added', async () => {
    for (const input of [
      undefined,
      null,
      'gnosis-test',
      {},
      { network: 'gnosis-test' },
      { network: 'gnosis-test', amount: Number(amount) },
      { network: 'gnosis-test', amount: '0' },
      { network: 'gnosis-test', amount: '01' },
      { network: 'gnosis-test', amount: '-1' },
      { network: 'gnosis-test', amount: (5n * XDAI).toString() },
      { network: 'gnosis-test', amount, extra: 1 },
      { network: 'gnosis-test', amount, to: OTHER },
      { network: 'base-test', amount },
      { network: 'gnosis', amount },
    ]) {
      const { context, calls } = ctx(okView());
      const owner = ownerOp();
      await ownerRoute('/api/ui/proofs/top-up').handler(context, req(input), owner);
      expect(owner.requests, JSON.stringify(input)).toHaveLength(0);
      expect(calls.deposit).toHaveLength(0);
    }
  });

  it('signs nothing while nothing can be added or the read fails', async () => {
    for (const view of [
      okView([chiado({ addable: { amount: '0', usd: '0' } })]),
      okView([{ chainId: 10200, chain: 'gnosis-chiado', method: 'address', available: false }]),
      { status: 'unavailable' } as TopUpView,
    ]) {
      const { context, calls } = ctx(view);
      const owner = ownerOp();
      await ownerRoute('/api/ui/proofs/top-up').handler(
        context,
        req({ network: 'gnosis-test', amount }),
        owner,
      );
      expect(owner.requests).toHaveLength(0);
      expect(calls.deposit).toHaveLength(0);
    }
  });

  it("maps core's outcome to fixed answers, never echoing anything else", async () => {
    const cases: [CreditsMoveResult, number, unknown][] = [
      [{ status: 'pending' }, 202, { status: 'pending' }],
      [{ status: 'refused', reason: 'amount_unavailable' }, 409, { error: 'amount_changed' }],
      [{ status: 'refused', reason: 'nonce_used' }, 409, { error: 'refused' }],
      [{ status: 'refused', reason: 'not_available' }, 409, { error: 'refused' }],
      [{ status: 'failed', reason: 'no_funds_for_fee' }, 502, { error: 'no_funds_for_fee' }],
      [{ status: 'failed', reason: 'reverted' }, 502, { error: 'failed' }],
      [{ status: 'failed', reason: 'unavailable' }, 503, { error: 'unavailable' }],
    ];
    for (const [answer, status, body] of cases) {
      const { context } = ctx(okView(), answer);
      const res = await ownerRoute('/api/ui/proofs/top-up').handler(
        context,
        req({ network: 'gnosis-test', amount }),
        ownerOp(),
      );
      expect(res).toEqual({ status, body });
      expect(JSON.stringify(res.body)).not.toMatch(SECRETISH);
    }
  });
});

describe('POST /api/ui/proofs/withdraw: credits back to the agent account', () => {
  const amount = (2n * XDAI).toString();

  it("signs one credits.withdraw to the agent's own account, then core applies it", async () => {
    const { context, calls } = ctx(okView());
    const owner = ownerOp();
    const res = await ownerRoute('/api/ui/proofs/withdraw').handler(
      context,
      req({ network: 'gnosis-test', amount }),
      owner,
    );
    expect(res).toEqual({ status: 200, body: { status: 'done' } });
    const action = (owner.requests[0] as { action: JsonObject }).action;
    expect(action).toMatchObject({
      op: 'credits.withdraw',
      agent: AGENT,
      params: { chainId: 10200, token: 'NATIVE', amount, to: AGENT },
    });
    expect(owner.reviews[0]?.lines.join(' ')).toContain('$2.00');
    expect(owner.reviews[0]?.lines.join(' ')).toContain("this ID's own account");
    expect(calls.withdraw).toHaveLength(1);
    expect(calls.deposit).toHaveLength(0);
  });

  it('signs nothing for another recipient, more than the credits or bad input', async () => {
    for (const input of [
      { network: 'gnosis-test', amount, to: OTHER },
      { network: 'gnosis-test', amount, to: AGENT },
      { network: 'gnosis-test', amount: (2n * XDAI + 1n).toString() },
      { network: 'gnosis-test', amount: '0' },
      { network: 'base-test', amount },
      { amount },
      [],
    ]) {
      const { context, calls } = ctx(okView());
      const owner = ownerOp();
      await ownerRoute('/api/ui/proofs/withdraw').handler(context, req(input), owner);
      expect(owner.requests, JSON.stringify(input)).toHaveLength(0);
      expect(calls.withdraw).toHaveLength(0);
    }
  });

  it('without the owner context or the credits port, signs nothing', async () => {
    const { context } = ctx(okView());
    const owner = ownerOp();
    await ownerRoute('/api/ui/proofs/withdraw').handler(
      { ...context, ownerContext: () => Promise.resolve(undefined) },
      req({ network: 'gnosis-test', amount }),
      owner,
    );
    const noPort: LocalUiContext = { ...context };
    delete (noPort as { credits?: unknown }).credits;
    await ownerRoute('/api/ui/proofs/withdraw').handler(
      noPort,
      req({ network: 'gnosis-test', amount }),
      owner,
    );
    expect(owner.requests).toHaveLength(0);
  });
});

// ---- M3-4b-t-T4-c: Base test USDC, the gasless top-up (frozen answer shape) -------------------
//
// GET  /api/ui/proofs/top-up, the Base entry while core lists it as gasless (the page's word is
//   `sponsored`: AgentLink pays the network cost):
//   {network: 'base-test', method: 'sponsored', available: false, address}
//   {network: 'base-test', method: 'sponsored', available: true, address,
//    received: '$20.00', addable: {usd, amount}, belowMinimum: boolean,
//    stillNeeded: {usd, amount}, capped: boolean, minimum: {usd, amount}, maximum: {usd, amount},
//    credits: {usd, amount}, limitLeftThisHour: number}
//   (`coming_soon` as before while the kill switch is off.)
// POST /api/ui/proofs/top-up {network: 'base-test', amount} (presence; amount = exactly `addable`):
//   200 {status: 'done'} | 202 {status: 'pending'} | 429 {status: 'rate_limited', retryAfter?}
//   | 503 {status: 'unavailable'} | 409 {status: 'refused', code} | 502 {status: 'refused',
//   code: 'not_credited'}; code one of below_minimum, above_maximum, amount_changed, busy,
//   not_accepted. Never a hash, a key, a URL or an error's text.
const USD6 = 1_000_000n;

function baseGasless(over: Partial<Record<string, unknown>> = {}) {
  return {
    chainId: 84532,
    chain: 'base-sepolia',
    method: 'gasless' as const,
    available: true as const,
    token: 'USDC',
    received: { amount: (20n * USD6).toString(), usd: '20' },
    addable: { amount: (20n * USD6).toString(), usd: '20' },
    belowMinimum: false,
    shortfall: { amount: '0', usd: '0' },
    minimum: { amount: (5n * USD6).toString(), usd: '5' },
    maximum: { amount: (50n * USD6).toString(), usd: '50' },
    credits: { amount: (3n * USD6).toString(), usd: '3' },
    limitLeftThisHour: 5,
    ...over,
  };
}

describe('GET /api/ui/proofs/top-up: Base test USDC (M3-4b-t-T4-c)', () => {
  it('the gasless entry: address, what arrived, what one tap adds, the bounds and the limit', async () => {
    const { context } = ctx(okView([baseGasless(), chiado()]));
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect((res.body as { networks: unknown[] }).networks[0]).toEqual({
      network: 'base-test',
      method: 'sponsored',
      available: true,
      address: AGENT,
      received: '$20.00',
      addable: { usd: '$20.00', amount: (20n * USD6).toString() },
      belowMinimum: false,
      stillNeeded: { usd: '$0.00', amount: '0' },
      capped: false,
      minimum: { usd: '$5.00', amount: (5n * USD6).toString() },
      maximum: { usd: '$50.00', amount: (50n * USD6).toString() },
      credits: { usd: '$3.00', amount: (3n * USD6).toString() },
      limitLeftThisHour: 5,
    });
    expect(JSON.stringify(res.body)).not.toMatch(SECRETISH);
  });

  it('$4.99 arrived: nothing to add, $0.01 still needed', async () => {
    const { context } = ctx(
      okView([
        baseGasless({
          received: { amount: '4990000', usd: '4.99' },
          addable: { amount: '0', usd: '0' },
          belowMinimum: true,
          shortfall: { amount: '10000', usd: '0.01' },
        }),
      ]),
    );
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect((res.body as { networks: unknown[] }).networks[0]).toMatchObject({
      received: '$4.99',
      addable: { usd: '$0.00', amount: '0' },
      belowMinimum: true,
      stillNeeded: { usd: '$0.01', amount: '10000' },
      capped: false,
    });
  });

  it('$80 arrived: one tap adds $50, capped', async () => {
    const { context } = ctx(
      okView([
        baseGasless({
          received: { amount: (80n * USD6).toString(), usd: '80' },
          addable: { amount: (50n * USD6).toString(), usd: '50' },
        }),
      ]),
    );
    const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
    expect((res.body as { networks: unknown[] }).networks[0]).toMatchObject({
      received: '$80.00',
      addable: { usd: '$50.00', amount: (50n * USD6).toString() },
      capped: true,
    });
  });

  it('a failed read keeps the address and says not available; a malformed entry is left out', async () => {
    const failed = ctx(
      okView([{ chainId: 84532, chain: 'base-sepolia', method: 'gasless', available: false }]),
    ).context;
    expect((await readRoute('/api/ui/proofs/top-up').handler(failed, req())).body).toEqual({
      status: 'ok',
      networks: [{ network: 'base-test', method: 'sponsored', available: false, address: AGENT }],
    });
    for (const over of [
      { addable: { amount: '12abc', usd: '1' } },
      { limitLeftThisHour: -1 },
      { limitLeftThisHour: 'five' },
      { belowMinimum: 'no' },
      { maximum: undefined },
    ]) {
      const { context } = ctx(okView([baseGasless(over)]));
      const res = await readRoute('/api/ui/proofs/top-up').handler(context, req());
      expect(res.body, JSON.stringify(over)).toEqual({ status: 'ok', networks: [] });
    }
    // Gasless is the Base network's only; a Gnosis entry calling itself gasless is left out.
    const wrong = ctx(okView([baseGasless({ chainId: 10200 })])).context;
    expect((await readRoute('/api/ui/proofs/top-up').handler(wrong, req())).body).toEqual({
      status: 'ok',
      networks: [],
    });
  });
});

describe('POST /api/ui/proofs/top-up: Base test USDC (M3-4b-t-T4-c)', () => {
  const amount = (20n * USD6).toString();
  const view = () => okView([baseGasless(), chiado()]);

  it('the route stays behind the central presence gate', () => {
    expect(ownerRoute('/api/ui/proofs/top-up').presence).toBe(true);
  });

  it('signs exactly one credits.deposit for USDC on Base, the amount the page showed', async () => {
    const { context, calls } = ctx(view());
    const owner = ownerOp();
    const res = await ownerRoute('/api/ui/proofs/top-up').handler(
      context,
      req({ network: 'base-test', amount }),
      owner,
    );
    expect(res).toEqual({ status: 200, body: { status: 'done' } });
    expect(owner.requests).toHaveLength(1);
    const action = (owner.requests[0] as { action: JsonObject }).action;
    expect(action).toMatchObject({
      v: 1,
      agent: AGENT,
      op: 'credits.deposit',
      params: { chainId: 84532, token: 'USDC', amount },
      issuedAt: 1_800_000_000,
      expiresAt: 1_800_000_600,
    });
    expect(owner.reviews[0]?.lines.join(' ')).toContain('$20.00');
    expect(owner.reviews[0]?.lines.join(' ')).toContain('Base test network');
    expect(owner.reviews[0]?.lines.join(' ')).not.toMatch(/wallet|gas|transaction/i);
    expect(calls.deposit).toHaveLength(1);
    expect((calls.deposit[0] as { body: JsonObject }).body).toEqual(action);
  });

  it('signs nothing for another amount, nothing addable, no top-ups left, or not available', async () => {
    const cases: [TopUpView, unknown][] = [
      [view(), { network: 'base-test', amount: (19n * USD6).toString() }],
      [view(), { network: 'base-test', amount: (50n * USD6).toString() }],
      [view(), { network: 'base-test', amount, extra: 1 }],
      [
        okView([baseGasless({ addable: { amount: '0', usd: '0' }, belowMinimum: true })]),
        { network: 'base-test', amount: '0' },
      ],
      [okView([baseGasless({ limitLeftThisHour: 0 })]), { network: 'base-test', amount }],
      [
        okView([{ chainId: 84532, chain: 'base-sepolia', method: 'gasless', available: false }]),
        { network: 'base-test', amount },
      ],
      [okView([base]), { network: 'base-test', amount }],
      [{ status: 'unavailable' } as TopUpView, { network: 'base-test', amount }],
    ];
    for (const [v, input] of cases) {
      const { context, calls } = ctx(v);
      const owner = ownerOp();
      await ownerRoute('/api/ui/proofs/top-up').handler(context, req(input), owner);
      expect(owner.requests, JSON.stringify(input)).toHaveLength(0);
      expect(calls.deposit).toHaveLength(0);
    }
  });

  it('pre-sign refusals answer {status: refused, code}, never the old {error} body (Fable L2)', async () => {
    const cases: [TopUpView, unknown, string][] = [
      [view(), { network: 'base-test', amount: (19n * USD6).toString() }, 'amount_changed'],
      [
        okView([baseGasless({ addable: { amount: '0', usd: '0' }, belowMinimum: true })]),
        { network: 'base-test', amount },
        'amount_changed',
      ],
      [
        okView([{ chainId: 84532, chain: 'base-sepolia', method: 'gasless', available: false }]),
        { network: 'base-test', amount },
        'not_accepted',
      ],
      [okView([base]), { network: 'base-test', amount }, 'not_accepted'],
    ];
    for (const [v, input, code] of cases) {
      const { context } = ctx(v);
      const owner = ownerOp();
      const res = await ownerRoute('/api/ui/proofs/top-up').handler(context, req(input), owner);
      expect(res, JSON.stringify(input)).toEqual({
        status: 409,
        body: { status: 'refused', code },
      });
      expect(owner.requests).toHaveLength(0);
    }
  });

  it('no top-ups left this hour answers rate_limited before signing', async () => {
    const { context } = ctx(okView([baseGasless({ limitLeftThisHour: 0 })]));
    const res = await ownerRoute('/api/ui/proofs/top-up').handler(
      context,
      req({ network: 'base-test', amount }),
      ownerOp(),
    );
    expect(res).toEqual({ status: 429, body: { status: 'rate_limited' } });
  });

  it('a withdrawal on Base is still refused (Gnosis only)', async () => {
    const { context, calls } = ctx(view());
    const owner = ownerOp();
    await ownerRoute('/api/ui/proofs/withdraw').handler(
      context,
      req({ network: 'base-test', amount: (3n * USD6).toString() }),
      owner,
    );
    expect(owner.requests).toHaveLength(0);
    expect(calls.withdraw).toHaveLength(0);
  });

  it("maps core's outcome to the fixed words, never a hash or anything else", async () => {
    const cases: [CreditsMoveResult, number, unknown][] = [
      [{ status: 'done' }, 200, { status: 'done' }],
      [{ status: 'pending' }, 202, { status: 'pending' }],
      [
        { status: 'rate_limited', retryAfter: 3_540 },
        429,
        { status: 'rate_limited', retryAfter: 3_540 },
      ],
      [{ status: 'rate_limited' }, 429, { status: 'rate_limited' }],
      [{ status: 'failed', reason: 'unavailable' }, 503, { status: 'unavailable' }],
      [{ status: 'refused', reason: 'not_available' }, 503, { status: 'unavailable' }],
      [
        { status: 'refused', reason: 'below_minimum' },
        409,
        { status: 'refused', code: 'below_minimum' },
      ],
      [
        { status: 'refused', reason: 'above_maximum' },
        409,
        { status: 'refused', code: 'above_maximum' },
      ],
      [
        { status: 'refused', reason: 'amount_unavailable' },
        409,
        { status: 'refused', code: 'amount_changed' },
      ],
      [{ status: 'refused', reason: 'busy' }, 409, { status: 'refused', code: 'busy' }],
      [
        { status: 'refused', reason: 'nonce_used' },
        409,
        { status: 'refused', code: 'not_accepted' },
      ],
      [
        { status: 'refused', reason: 'signature_invalid' },
        409,
        { status: 'refused', code: 'not_accepted' },
      ],
      [
        { status: 'failed', reason: 'not_credited' },
        502,
        { status: 'refused', code: 'not_credited' },
      ],
      [
        { status: 'pending', txHash: '0x' + 'ab'.repeat(32) } as unknown as CreditsMoveResult,
        202,
        { status: 'pending' },
      ],
    ];
    for (const [answer, status, body] of cases) {
      const { context } = ctx(view(), answer);
      const res = await ownerRoute('/api/ui/proofs/top-up').handler(
        context,
        req({ network: 'base-test', amount }),
        ownerOp(),
      );
      expect(res, JSON.stringify(answer)).toEqual({ status, body });
      expect(JSON.stringify(res.body)).not.toMatch(SECRETISH);
    }
  });

  it('I-4: no MCP tool source reaches the credits moves', () => {
    const root = fileURLToPath(new URL('../../../../mcp-tools/src', import.meta.url));
    const files = (readdirSync(root, { recursive: true }) as string[]).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
    expect(files.length).toBeGreaterThan(20);
    const reach =
      /addReceivedFunds|withdrawCredits|credits\.deposit|credits\.withdraw|proofs\/top-up|proofs\/withdraw/;
    for (const file of files) {
      expect(readFileSync(join(root, file), 'utf8'), file).not.toMatch(reach);
    }
  });
});
