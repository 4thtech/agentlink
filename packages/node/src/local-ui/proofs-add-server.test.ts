// PROOF-ADD-OWN-a (08 §1 "Add proof"; 04 §2.5.3; I-4, I-7): the Add proof routes behind the real
// approval server. They are the terms-answer kind: the same session cookie, CSRF header, Origin,
// fetch-metadata and octet-stream checks as every /api/ui/ write; a query, an operation input and a
// presence header are refused; no presence is asked (the owner commits only in the pay sheet). No
// MCP source names them.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OwnerActionOutcome } from '@4thtech-io/core';
import { encodeUtf8 } from '@4thtech-io/crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  startApprovalServerWith,
  type ApprovalServer,
  type ApprovalServerSource,
} from '../approval-server.js';
import { ownerWorld, send, type OwnerWorld } from '../approval-ui.fixture.js';
import { KeychainOwnerKeyStore } from '../owner-keystore.js';
import type { LocalUiAssets, LocalUiOptions } from './context.js';
import { LocalUiRouteRegistry } from './routes.js';
import { PROOF_ADD_PATHS, proofsAddRoutes } from './api/proofs-add.js';
import { FREE_CREDITS_PATH, proofsFreeCreditsRoute } from './api/proofs.js';

let world: OwnerWorld;
beforeAll(async () => {
  world = await ownerWorld('agentlink-proof-add-');
}, 60_000);
afterAll(() => world.cleanup());

const INDEX_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="agentlink-csrf" content="" /><title>AgentLink</title></head>' +
  '<body><div id="root"></div></body></html>';

const servers: ApprovalServer[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

async function harness(extra: Partial<LocalUiOptions> = {}) {
  const routes = new LocalUiRouteRegistry();
  for (const route of proofsAddRoutes) routes.register(route);
  routes.register(proofsFreeCreditsRoute);
  const applied: unknown[] = [];
  const source: ApprovalServerSource = {
    context: () => Promise.resolve({ agent: world.agentId, owner: world.owner }),
    list: () => Promise.resolve([]),
    get: () => Promise.resolve(undefined),
    apply: (signed) => {
      applied.push(signed);
      return Promise.resolve({ status: 'refused', op: 'x' } as unknown as OwnerActionOutcome);
    },
  };
  const opened: string[] = [];
  const server = await startApprovalServerWith(
    {
      source,
      localUi: {
        assets: {
          files: new Map([['index.html', encodeUtf8(INDEX_HTML)]]),
        } satisfies LocalUiAssets,
        ...extra,
      },
    },
    {
      keychain: world.keychain,
      openOwnerStore: (expected) => KeychainOwnerKeyStore.open(world.keychain, expected),
      opener: (url) => {
        opened.push(url);
        return Promise.resolve(true);
      },
      notifier: () => Promise.resolve(true),
      routes,
    },
  );
  servers.push(server);
  const port = server.port;
  await server.open();
  const token = new URL(opened[0] ?? '').searchParams.get('t') ?? '';
  const login = await send(port, `/?t=${token}`);
  const cookie = (login.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '';
  const page = await send(port, '/', { headers: { Cookie: cookie } });
  const csrf = /<meta name="agentlink-csrf" content="([A-Za-z0-9_-]+)">/.exec(page.body)?.[1] ?? '';
  const post = (
    p: string,
    body: Uint8Array,
    extra: Record<string, string> = {},
    omit: readonly string[] = [],
  ) => {
    const headers: Record<string, string> = {
      Cookie: cookie,
      Origin: server.origin,
      'X-AgentLink-CSRF': csrf,
      'Content-Type': 'application/octet-stream',
      'Sec-Fetch-Site': 'same-origin',
      'Content-Length': String(body.length),
      ...extra,
    };
    for (const name of omit) Reflect.deleteProperty(headers, name);
    return send(port, p, { method: 'POST', headers, body });
  };
  return { post, port, cookie, applied };
}

const json = (value: unknown): Uint8Array => encodeUtf8(JSON.stringify(value));
const APPROVAL = `apr_${'A'.repeat(22)}`;
const ADD = { envelopeId: 'MessageEnvelope_000001', requestId: 'req_0123456789abcdef' };

describe('PROOF-ADD-OWN-a: the Add proof routes behind the terms-answer gate', () => {
  it('reach the handler behind the page session, with no presence (here: not set up)', async () => {
    const h = await harness();
    for (const [p, body] of [
      [PROOF_ADD_PATHS.add, ADD],
      [PROOF_ADD_PATHS.send, { approvalId: APPROVAL }],
      [PROOF_ADD_PATHS.cancel, { approvalId: APPROVAL }],
    ] as const) {
      const res = await h.post(p, json(body));
      expect(res.status).toBe(409);
      expect(JSON.parse(res.body)).toEqual({ error: 'not_set_up' });
    }
  });

  it.each([
    ['no CSRF header', {}, ['X-AgentLink-CSRF']],
    ['no session cookie', {}, ['Cookie']],
    ['another Origin', { Origin: 'http://evil.example' }, []],
    ['cross-site fetch', { 'Sec-Fetch-Site': 'cross-site' }, []],
    ['a presence header', { 'X-AgentLink-Presence': 'passkey' }, []],
    ['an operation input', { 'X-AgentLink-Input': 'e30' }, []],
    ['a body that is not octet-stream', { 'Content-Type': 'application/json' }, []],
  ] as const)('refuses %s before the handler', async (_name, extra, omit) => {
    const h = await harness();
    for (const p of [PROOF_ADD_PATHS.add, PROOF_ADD_PATHS.send, PROOF_ADD_PATHS.cancel]) {
      const res = await h.post(p, json({ approvalId: APPROVAL }), extra, omit);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body).not.toContain('not_set_up');
    }
  });

  it('refuses a query and a body that is not one JSON object', async () => {
    const h = await harness();
    expect((await h.post(`${PROOF_ADD_PATHS.send}?approvalId=${APPROVAL}`, json({}))).status).toBe(
      400,
    );
    expect((await h.post(PROOF_ADD_PATHS.add, encodeUtf8('[1]'))).status).toBe(400);
    expect((await h.post(PROOF_ADD_PATHS.add, encodeUtf8('{nope'))).status).toBe(400);
  });

  it('a GET is not an action', async () => {
    const h = await harness();
    const res = await send(h.port, PROOF_ADD_PATHS.send, { headers: { Cookie: h.cookie } });
    expect(res.status).not.toBe(200);
  });
});

describe('free test credits: the server wires the claim it is given (0.5.22 preview)', () => {
  // The owner's 0.5.22 preview answered 409 not_set_up: the route reads `freeTestCredits`, which the
  // server builds only from the `localUi.freeCredits` claim the CLI hands it (local-ui-wiring.ts).
  it('a localUi freeCredits claim reaches the route: 200 added, the claim made once', async () => {
    const claimed: number[] = [];
    const client = {
      agentId: world.agentId,
      proofs: {
        creditsBalance: () =>
          Promise.resolve({
            status: 'ok',
            chains: [
              {
                chainId: 10200,
                chain: 'gnosis-chiado',
                testnet: true,
                freeCredits: true,
                starting: true,
                available: true,
                credits: [],
              },
            ],
          }),
      },
    };
    const h = await harness({
      client: client as unknown as NonNullable<LocalUiOptions['client']>,
      freeCredits: (chainId: number) => {
        claimed.push(chainId);
        return Promise.resolve('added' as const);
      },
    });
    const res = await h.post(FREE_CREDITS_PATH, new Uint8Array(0));
    expect(JSON.parse(res.body)).toEqual({ freeCredits: 'added' });
    expect(res.status).toBe(200);
    expect(claimed).toEqual([10200]);
  });
});

describe('free test credits: the mark kind behind the page session', () => {
  it('reaches the handler with an empty body and no presence (here: not set up)', async () => {
    const h = await harness();
    const res = await h.post(FREE_CREDITS_PATH, new Uint8Array(0));
    expect(res.status).toBe(409);
    expect(JSON.parse(res.body)).toEqual({ error: 'not_set_up' });
  });

  it.each([
    ['no CSRF header', {}, ['X-AgentLink-CSRF']],
    ['no session cookie', {}, ['Cookie']],
    ['another Origin', { Origin: 'http://evil.example' }, []],
    ['cross-site fetch', { 'Sec-Fetch-Site': 'cross-site' }, []],
    ['a presence header', { 'X-AgentLink-Presence': 'passkey' }, []],
  ] as const)('refuses %s before the handler', async (_name, extra, omit) => {
    const h = await harness();
    const res = await h.post(FREE_CREDITS_PATH, new Uint8Array(0), extra, omit);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body).not.toContain('not_set_up');
  });

  it('refuses a body and a query', async () => {
    const h = await harness();
    expect((await h.post(FREE_CREDITS_PATH, json({}))).status).toBe(400);
    expect((await h.post(`${FREE_CREDITS_PATH}?chain=1`, new Uint8Array(0))).status).toBe(400);
  });
});

describe('PROOF-ADD-OWN-a: no MCP path (I-4)', () => {
  it('no MCP source names the Add proof routes or the owner proof flow', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const mcpRoot = path.resolve(here, '../../../mcp-tools/src');
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (name.endsWith('.ts')) files.push(full);
      }
    };
    walk(mcpRoot);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      expect(text).not.toContain('/api/ui/proofs/add');
      expect(text).not.toContain('/api/ui/proofs/free-credits');
      expect(text).not.toMatch(/ownerProof|OwnerProof|owner-proof|prepareOwnerProof|runOwnerProof/);
    }
  });
});
