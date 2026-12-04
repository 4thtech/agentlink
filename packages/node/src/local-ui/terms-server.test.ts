// AGREE-NODE (D-160 "Ask to confirm"; 08 §1; 04 §2.5; I-4, I-5, I-7): the terms routes behind the
// real approval server. The terms-answer kind (ask, change, review, send, decline, withdraw) takes
// the same session cookie, CSRF header, exact Host, Origin, fetch-metadata and octet-stream checks as
// every /api/ui/ write, refuses a query, an operation input and a presence header, and reads at most
// a small body; it never asks for presence. Confirm is an ordinary owner route: without presence it
// is refused before its handler runs. None of them is an MCP tool or reachable from a URL alone.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OwnerActionOutcome } from '@4thtech-io/core';
import { encodeBase64url, encodeUtf8 } from '@4thtech-io/crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  startApprovalServerWith,
  type ApprovalServer,
  type ApprovalServerSource,
} from '../approval-server.js';
import { ownerWorld, send, type OwnerWorld } from '../approval-ui.fixture.js';
import { KeychainOwnerKeyStore } from '../owner-keystore.js';
import type { LocalUiAssets } from './context.js';
import { LocalUiRouteRegistry } from './routes.js';
import { TERMS_CONFIRM_PATH, TERMS_PATHS } from './route-types.js';
import { termsRoutes } from './api/terms.js';

let world: OwnerWorld;
beforeAll(async () => {
  world = await ownerWorld('agentlink-terms-');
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

async function harness() {
  const routes = new LocalUiRouteRegistry();
  for (const route of termsRoutes) routes.register(route);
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
const OFFER = 'OfferEnvelopeId_000001';
const CANARY = 'CANARY-STATEMENT-SERVER';

describe('AGREE-NODE: the terms-answer gate', () => {
  it('reaches the handler behind the page session, with no presence (here: not set up)', async () => {
    const h = await harness();
    for (const step of ['decline', 'withdraw'] as const) {
      const res = await h.post(TERMS_PATHS[step], json({ envelopeId: OFFER }));
      expect(res.status).toBe(409);
      expect(JSON.parse(res.body)).toEqual({ error: 'not_set_up' });
    }
    // Wave B audit F1: Cancel is the same kind, behind the same session, CSRF and Origin checks.
    {
      const res = await h.post(TERMS_PATHS.cancel, json({ approvalId: `apr_${'A'.repeat(22)}` }));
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
  ] as const)('refuses %s before the handler', async (_name, extra, omit) => {
    const h = await harness();
    const res = await h.post(TERMS_PATHS.withdraw, json({ envelopeId: OFFER }), extra, omit);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body).not.toContain('not_set_up');
    const cancel = await h.post(
      TERMS_PATHS.cancel,
      json({ approvalId: `apr_${'A'.repeat(22)}` }),
      extra,
      omit,
    );
    expect(cancel.status).toBeGreaterThanOrEqual(400);
    expect(cancel.body).not.toContain('not_set_up');
  });

  it('refuses a query, a body over its cap and a body that is not one JSON object', async () => {
    const h = await harness();
    expect((await h.post(`${TERMS_PATHS.ask}?x=1`, json({}))).status).toBe(400);
    expect((await h.post(TERMS_PATHS.ask, new Uint8Array(4096).fill(32))).status).toBe(413);
    expect((await h.post(TERMS_PATHS.ask, encodeUtf8('[1]'))).status).toBe(400);
    expect((await h.post(TERMS_PATHS.ask, encodeUtf8('{nope'))).status).toBe(400);
  });

  it('a GET is not an action, and never echoes a statement', async () => {
    const h = await harness();
    const res = await send(h.port, TERMS_PATHS.ask, { headers: { Cookie: h.cookie } });
    expect(res.status).not.toBe(200);
    const big = await h.post(
      TERMS_PATHS.ask,
      json({ contactId: `0x${'3d'.repeat(20)}`, statement: CANARY.repeat(100), requestId: 'x' }),
    );
    expect(big.body).not.toContain('CANARY');
  });
});

describe('AGREE-NODE: Confirm needs owner presence', () => {
  it('without presence it is refused before its handler; nothing is applied', async () => {
    const h = await harness();
    const input = encodeBase64url(
      encodeUtf8(
        JSON.stringify({ approvalId: `apr_${'A'.repeat(22)}`, actionDigest: 'f'.repeat(64) }),
      ),
    );
    const res = await h.post(TERMS_CONFIRM_PATH, new Uint8Array(0), { 'X-AgentLink-Input': input });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(h.applied).toHaveLength(0);
  });
});

describe('AGREE-NODE: no MCP or URL path (I-4)', () => {
  it('no MCP source names a terms route', () => {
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
    for (const file of files) expect(readFileSync(file, 'utf8')).not.toContain('/api/ui/terms');
  });
});
