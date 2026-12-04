// PROOF-LIST-DETAIL (08 §1 Proofs; 07 §8; 04 §4; I-4, I-5, I-7): the proof list's detail fields and
// the detail's Check proof and Save proof file.
//
// - `GET /api/ui/proofs` rows add an opaque `id` (the record ID as base64url, used only in the two
//   paths below), `kind`, `version` (agreements), `contact{id,name}` (the name core shows for the
//   owner's contact, never text from a message), `receipts`, a fixed `receiptNote` and a fixed `cost`
//   word. Never a file name, message text, record or envelope ID in hex, chain or token.
// - `POST /api/ui/proofs/:id/verify` and `/export` are the mark kind (session, CSRF, Origin, fetch
//   metadata, no input, no body; route-types.ts MARK_PATHS): the export is core's own
//   `exportProofPack` with no content key, no recipient and no device receipt (the MCP tool's default,
//   which needs no approval), saved by the platform's `savePack` into the rules' proofs folder (new
//   0600 file, realpath, no link followed). Verify runs the platform's 07 §8 verifier on that pack.
//   Answers are fixed: never a path, a pack, a reason text or an error's text.
import { encodeBase64url, decodeHex0x } from '@4thtech-io/crypto';
import type { ContactView, ExportProofPackInput, Page, ProofListItem } from '@4thtech-io/core';
import { describe, expect, it, vi } from 'vitest';
import type { LocalUiContext, LocalUiProofPackPort, LocalUiReadClient } from '../context.js';
import { MARK_PATHS, type LocalUiMarkRoute, type LocalUiReadRoute } from '../route-types.js';
import { createLocalUiRoutes } from '../routes.js';
import { proofsRoutes } from './proofs.js';

const AGENT = '0x71c4000000000000000000000000000000009a2e';
const CONTACT = '0x' + '5c'.repeat(20);
const RECORD = '0x' + 'ab'.repeat(32);
const RECORD_ID = encodeBase64url(decodeHex0x(RECORD, { length: 32 }));
const ENVELOPE = 'env-7f3a19c2-leak-marker';
const SAVED_PATH = '/Users/someone/AgentLink/Proofs/agentlink-proof-abab.json';

type ListFn = LocalUiReadClient['proofs']['list'];

function item(over: Partial<ProofListItem> = {}): ProofListItem {
  return {
    recordId: RECORD,
    envelopeId: ENVELOPE,
    direction: 'sent',
    status: 'recorded',
    chainId: 84532,
    chain: 'base-sepolia',
    createdAt: 1_760_270_520,
    ...over,
  };
}

function contactView(
  id: string,
  name: string,
  nameSource: 'owner' | 'counterparty' = 'owner',
): ContactView {
  return {
    id,
    name: { value: 'RAW-COUNTERPARTY-NAME', source: 'counterparty', selfDeclared: true },
    display: { name, nameSource, label: 'owner-named' },
    status: 'active',
  } as unknown as ContactView;
}

function fakeClient(
  list: ListFn,
  extra: {
    contacts?: readonly ContactView[];
    asks?: LocalUiReadClient['asks'];
    getProof?: LocalUiReadClient['getProof'];
  } = {},
): LocalUiReadClient {
  const no = () => Promise.reject(new Error('not used'));
  return {
    agentId: AGENT,
    getProof: extra.getProof ?? no,
    listActivity: no,
    messages: { conversations: no, list: no, pulseTimes: no, flowEvents: no },
    filesIo: { received: no, sent: no, savedName: no },
    policy: { load: no, prepareEdit: no, recordReceiptsKept: no },
    files: { resolvedFolders: no, preparePolicyEdit: no },
    proofs: { list, creditsBalance: no, topUp: no },
    contacts: {
      list: () => Promise.resolve(extra.contacts ?? []),
      safetyCode: no,
      prepareCheck: no,
      prepareRename: no,
      prepareRemove: no,
      prepareBlock: no,
      prepareUnblock: no,
      prepareKeep: no,
    },
    ...(extra.asks === undefined ? {} : { asks: extra.asks }),
  } as LocalUiReadClient;
}

function ctx(
  client: LocalUiReadClient | undefined,
  proofPacks?: LocalUiProofPackPort,
): LocalUiContext {
  return {
    client,
    ...(proofPacks === undefined ? {} : { proofPacks }),
    ownerContext: () => Promise.reject(new Error('not used')),
    applyOwnerAction: () => Promise.reject(new Error('not used')),
    now: () => 0,
  };
}

const listRoute = (): LocalUiReadRoute => {
  const found = proofsRoutes.find((r) => r.path === '/api/ui/proofs');
  if (found === undefined || found.presence !== false) throw new Error('no list route');
  return found;
};

function markRoute(path: string): LocalUiMarkRoute {
  const found = proofsRoutes.find((r) => r.path === path);
  if (found === undefined || found.presence !== 'mark') throw new Error(`no mark route ${path}`);
  return found;
}
const VERIFY = '/api/ui/proofs/:id/verify';
const EXPORT = '/api/ui/proofs/:id/export';

const list = async (client: LocalUiReadClient) =>
  (await listRoute().handler(ctx(client), { params: {}, query: new URLSearchParams() })).body as {
    items: Record<string, unknown>[];
  };

const PACK = Object.freeze({ v: 1, record: { kind: 1 }, marker: 'PACK-MUST-NOT-LEAK' });

function packPort(over: Partial<LocalUiProofPackPort> = {}): {
  port: LocalUiProofPackPort;
  exported: string[];
  saved: { recordId: string; json: string }[];
  verified: unknown[];
} {
  const exported: string[] = [];
  const saved: { recordId: string; json: string }[] = [];
  const verified: unknown[] = [];
  const port: LocalUiProofPackPort = {
    exportPack: (recordId) => {
      exported.push(recordId);
      return Promise.resolve({ status: 'ok', recordId, pack: PACK });
    },
    savePack: (recordId, json) => {
      saved.push({ recordId, json });
      return Promise.resolve({ ok: true, savedTo: SAVED_PATH });
    },
    verify: (pack) => {
      verified.push(pack);
      return Promise.resolve({ valid: true, verdict: 'verified' });
    },
    ...over,
  };
  return { port, exported, saved, verified };
}

describe('PROOF-LIST-DETAIL routes', () => {
  it('declares verify and export as mark routes at their mark paths, in the default registry', () => {
    expect(MARK_PATHS).toContain(VERIFY);
    expect(MARK_PATHS).toContain(EXPORT);
    expect(markRoute(VERIFY).method).toBe('POST');
    expect(markRoute(EXPORT).method).toBe('POST');
    const registry = createLocalUiRoutes();
    for (const path of [
      `/api/ui/proofs/${RECORD_ID}/verify`,
      `/api/ui/proofs/${RECORD_ID}/export`,
    ]) {
      const hit = registry.match('POST', path);
      expect(hit !== undefined && hit !== 'method' && hit.route.presence).toBe('mark');
      expect(registry.match('GET', path)).toBe('method');
    }
  });
});

describe('GET /api/ui/proofs: detail fields', () => {
  it('adds id, kind, contact (core display name), receipts and cost; never IDs in hex or raw names', async () => {
    const client = fakeClient(
      () =>
        Promise.resolve<Page<ProofListItem>>({
          items: [
            item({
              kind: 1,
              contactId: CONTACT,
              receipts: [
                { type: 1, at: 100 },
                { type: 2, at: 200 },
                { type: 4, at: 300 },
              ],
            }),
          ],
        }),
      { contacts: [contactView(CONTACT, 'Marko')] },
    );
    const body = await list(client);
    expect(body.items).toEqual([
      {
        direction: 'sent',
        state: 'recorded',
        createdAt: 1_760_270_520,
        id: RECORD_ID,
        kind: 'message',
        contact: { id: CONTACT, name: 'Marko' },
        receipts: [
          { kind: 'delivered', at: 100 },
          { kind: 'opened', at: 200 },
        ],
        cost: 'paid',
      },
    ]);
    const text = JSON.stringify(body);
    for (const marker of [RECORD, ENVELOPE, 'RAW-COUNTERPARTY-NAME', 'base-sepolia', '84532']) {
      expect(text).not.toContain(marker);
    }
  });

  it('maps kinds, and costs by state; a received proof has no cost', async () => {
    const client = fakeClient(() =>
      Promise.resolve({
        items: [
          item({ kind: 2, status: 'pending' }),
          item({ kind: 4, status: 'failed' }),
          item({ kind: 5, status: 'needs_credits' }),
          item({ kind: 1, status: 'received', direction: 'received' }),
          item({ kind: 3, status: 'signed' }),
        ],
      }),
    );
    const rows = (await list(client)).items;
    expect(rows.map((r) => [r.kind, r.cost])).toEqual([
      ['file', 'held'],
      ['agreement', 'not-charged'],
      [undefined, 'not-charged'],
      ['message', undefined],
      ['agreement', 'held'],
    ]);
  });

  it('leaves out a contact it does not know or whose name is empty; the ID only when well formed', async () => {
    const odd = '0xABCDEF';
    const client = fakeClient(
      () =>
        Promise.resolve({
          items: [
            item({ contactId: '0x' + '11'.repeat(20) }),
            item({ contactId: odd }),
            item({ contactId: CONTACT }),
            item({ contactId: '0x' + '22'.repeat(20) }),
          ],
        }),
      {
        contacts: [
          contactView(odd, 'Ana'),
          contactView(CONTACT, ''),
          // 0.5.21 owner preview: the name the conversations show (core's display name, the name
          // rule's output for a contact's own name), never the raw name (RAW-COUNTERPARTY-NAME).
          contactView('0x' + '22'.repeat(20), 'Marko', 'counterparty'),
        ],
      },
    );
    const rows = (await list(client)).items;
    expect(rows.map((r) => r.contact)).toEqual([
      undefined,
      { name: 'Ana' },
      undefined,
      // Post-final L2: the contact's own name carries the self-declared mark; the alias does not.
      { id: '0x' + '22'.repeat(20), name: 'Marko', selfDeclared: true },
    ]);
    expect(JSON.stringify(rows)).not.toContain('RAW-COUNTERPARTY-NAME');
  });

  it('agreements: the version and a fixed receipt note from the ask state, only without receipts', async () => {
    const states: Record<string, string> = {
      a: 'open',
      b: 'confirmed_waiting_credits',
      c: 'expired',
      d: 'agreed',
    };
    const client = fakeClient(
      () =>
        Promise.resolve({
          items: [
            item({ kind: 3, envelopeId: 'a' }),
            item({ kind: 3, envelopeId: 'b' }),
            item({ kind: 3, envelopeId: 'c' }),
            item({ kind: 3, envelopeId: 'd', receipts: [{ type: 3, at: 9 }] }),
            item({ kind: 1, envelopeId: 'a' }),
          ],
        }),
      {
        asks: {
          state: (id) =>
            Promise.resolve(
              states[id] === undefined
                ? undefined
                : ({
                    side: 'asker',
                    state: states[id],
                    contactId: CONTACT,
                    termsId: 'TERMS-ID-MUST-NOT-LEAK',
                    version: 2,
                    validUntil: 0,
                  } as never),
            ),
        },
      },
    );
    const rows = (await list(client)).items;
    expect(rows.map((r) => [r.version, r.receiptNote, r.receipts])).toEqual([
      [2, 'asked', undefined],
      [2, 'waiting', undefined],
      [2, 'not-confirmed', undefined],
      [2, undefined, [{ kind: 'accepted', at: 9 }]],
      [undefined, undefined, undefined],
    ]);
    expect(JSON.stringify(rows)).not.toContain('TERMS-ID');
  });

  it("my own recorded agreement: the contact's receipts from the chain (getProof's 05 §3.1 names)", async () => {
    const getProof = vi.fn(() =>
      Promise.resolve({
        receipts: [
          { type: 'DELIVERED', at: '2026-12-03T10:00:00Z' },
          { type: 'ACCEPTED', at: '2026-12-03T10:00:05Z' },
          { type: 'REJECTED', at: '2026-12-03T10:00:06Z' },
          { type: 'accepted', at: '2026-12-03T10:00:07Z' },
        ],
      }),
    ) as unknown as LocalUiReadClient['getProof'];
    const client = fakeClient(
      () =>
        Promise.resolve({
          items: [
            item({ kind: 3, envelopeId: 'mine' }),
            item({ kind: 3, envelopeId: 'theirs', direction: 'received', status: 'received' }),
            item({ kind: 1, envelopeId: 'message' }),
            item({ kind: 3, envelopeId: 'stored', receipts: [{ type: 3, at: 9 }] }),
          ],
        }),
      { getProof },
    );
    const rows = (await list(client)).items;
    expect(rows.map((r) => r.receipts)).toEqual([
      [
        { kind: 'delivered', at: 1_796_292_000 },
        { kind: 'accepted', at: 1_796_292_005 },
      ],
      undefined,
      undefined,
      [{ kind: 'accepted', at: 9 }],
    ]);
    // Only my own recorded agreement without stored receipts reads the chain.
    expect(getProof).toHaveBeenCalledTimes(1);
    expect(getProof).toHaveBeenCalledWith({ envelopeId: 'mine' });
    // An agreement with receipts on the chain carries no "no receipt yet" note.
    expect(rows[0]).not.toHaveProperty('receiptNote');
  });

  it('a failing contacts or ask read still lists the rows, without those fields', async () => {
    const client = fakeClient(
      () => Promise.resolve({ items: [item({ kind: 3, contactId: CONTACT })] }),
      {
        asks: { state: () => Promise.reject(new Error('/secret/path')) },
      },
    );
    (client.contacts as { list: unknown }).list = () => Promise.reject(new Error('/secret/path'));
    const body = await list(client);
    expect(body.items).toEqual([
      {
        direction: 'sent',
        state: 'recorded',
        createdAt: 1_760_270_520,
        id: RECORD_ID,
        kind: 'agreement',
        cost: 'paid',
      },
    ]);
  });
});

describe('POST /api/ui/proofs/:id/verify', () => {
  const run = (context: LocalUiContext, id = RECORD_ID) =>
    markRoute(VERIFY).handler(context, { id });
  const client = fakeClient(() => Promise.resolve({ items: [] }));

  it('builds the pack with core (no content key, no recipient) and runs the verifier on it', async () => {
    const p = packPort();
    const res = await run(ctx(client, p.port));
    expect(res).toEqual({ status: 200, body: { status: 'ok', result: 'valid' } });
    expect(p.exported).toEqual([RECORD]);
    expect(p.verified).toEqual([PACK]);
    expect(p.saved).toEqual([]);
  });

  it('a failed check is invalid; record_only is never a full pass', async () => {
    const bad = packPort({
      verify: () => Promise.resolve({ valid: false, verdict: 'failed', reason: 'signer_mismatch' }),
    });
    expect((await run(ctx(client, bad.port))).body).toEqual({ status: 'ok', result: 'invalid' });
    const partial = packPort({
      verify: () => Promise.resolve({ valid: true, verdict: 'record_only' }),
    });
    // Wave C audit C1: the default pack (no content) is a fixed third answer, never `valid`.
    expect((await run(ctx(client, partial.port))).body).toEqual({
      status: 'ok',
      result: 'record_only',
    });
  });

  it('a network that does not answer, or a verifier that throws, is unavailable with a fixed answer', async () => {
    for (const verify of [
      () =>
        Promise.resolve({
          valid: false as const,
          verdict: 'failed' as const,
          reason: 'chain_unavailable',
        }),
      () => Promise.reject(new Error('https://rpc.example/secret')),
    ]) {
      const res = await run(ctx(client, packPort({ verify }).port));
      expect(res).toEqual({ status: 503, body: { error: 'unavailable' } });
    }
  });

  it('refuses a malformed id before core; not set up without an agent or the port', async () => {
    const p = packPort();
    for (const id of ['', 'x', RECORD, `${RECORD_ID}A`, '../../etc', RECORD_ID.slice(1)]) {
      const res = await run(ctx(client, p.port), id);
      expect(res).toEqual({ status: 404, body: { error: 'not_found' } });
    }
    expect(p.exported).toEqual([]);
    expect(await run(ctx(undefined, p.port))).toEqual({
      status: 409,
      body: { error: 'not_set_up' },
    });
    expect(await run(ctx(client))).toEqual({ status: 409, body: { error: 'not_set_up' } });
  });

  it('a record core cannot export (received, not recorded) is a fixed refusal', async () => {
    const p = packPort({
      exportPack: () =>
        Promise.resolve({ status: 'rejected', code: 'RECORD_UNAVAILABLE' } as never),
    });
    expect(await run(ctx(client, p.port))).toEqual({
      status: 409,
      body: { error: 'not_available' },
    });
    expect(p.verified).toEqual([]);
  });
});

describe('POST /api/ui/proofs/:id/export', () => {
  const run = (context: LocalUiContext, id = RECORD_ID) =>
    markRoute(EXPORT).handler(context, { id });
  const client = fakeClient(() => Promise.resolve({ items: [] }));

  it('saves core pack JSON through the platform; answers saved, never the path or the pack', async () => {
    const p = packPort();
    const res = await run(ctx(client, p.port));
    expect(res).toEqual({ status: 200, body: { status: 'ok', saved: true } });
    expect(p.exported).toEqual([RECORD]);
    expect(p.saved).toHaveLength(1);
    expect(p.saved[0]?.recordId).toBe(RECORD);
    expect(JSON.parse(p.saved[0]?.json ?? '')).toEqual(PACK);
    const text = JSON.stringify(res);
    expect(text).not.toContain('Proofs/');
    expect(text).not.toContain('PACK-MUST-NOT-LEAK');
  });

  it('a pending approval (a content key) never saves', async () => {
    const p = packPort({
      exportPack: () => Promise.resolve({ status: 'pending_approval', approvalId: 'x' } as never),
    });
    expect(await run(ctx(client, p.port))).toEqual({
      status: 409,
      body: { error: 'not_available' },
    });
    expect(p.saved).toEqual([]);
  });

  it('a folder or rules failure is a fixed answer', async () => {
    for (const reason of ['folder', 'rules'] as const) {
      const p = packPort({ savePack: () => Promise.resolve({ ok: false, reason }) });
      expect(await run(ctx(client, p.port))).toEqual({
        status: 503,
        body: { error: 'unavailable' },
      });
    }
    const thrown = packPort({ exportPack: () => Promise.reject(new Error('/secret/path')) });
    expect(await run(ctx(client, thrown.port))).toEqual({
      status: 503,
      body: { error: 'unavailable' },
    });
  });

  it('refuses a malformed id before core', async () => {
    const p = packPort();
    expect(await run(ctx(client, p.port), 'nope')).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
    expect(p.exported).toEqual([]);
  });
});

describe('the port asks core for the default pack only', () => {
  it('proofPackPort calls exportProofPack with no content key, recipient or device receipt', async () => {
    const { proofPackPort } = await import('../context.js');
    const seen: ExportProofPackInput[] = [];
    const port = proofPackPort(
      {
        exportProofPack: (input: ExportProofPackInput) => {
          seen.push(input);
          return Promise.resolve({ status: 'ok', recordId: RECORD, pack: PACK });
        },
        ownerActions: {
          loadPolicy: () =>
            Promise.resolve({
              mode: 'verified',
              policy: { proofs: { exportFolder: '~/AgentLink/Proofs' } },
            }),
        },
      } as never,
      {
        savePack: (folder: string, recordId: string) =>
          Promise.resolve({ ok: true, savedTo: `${folder}/${recordId}` }),
        verify: () => Promise.resolve({ valid: true, verdict: 'verified' }),
      },
    );
    await port.exportPack(RECORD);
    expect(seen).toEqual([{ recordId: RECORD, includeRecipient: false }]);
    expect(await port.savePack(RECORD, '{}')).toEqual({
      ok: true,
      savedTo: `~/AgentLink/Proofs/${RECORD}`,
    });
  });

  it('under fail-closed rules nothing is saved', async () => {
    const { proofPackPort } = await import('../context.js');
    let calls = 0;
    const port = proofPackPort(
      { ownerActions: { loadPolicy: () => Promise.resolve({ mode: 'fail_closed' }) } } as never,
      {
        savePack: () => {
          calls += 1;
          return Promise.resolve({ ok: true, savedTo: 'x' });
        },
        verify: () => Promise.resolve({ valid: true, verdict: 'verified' }),
      },
    );
    expect(await port.savePack(RECORD, '{}')).toEqual({ ok: false, reason: 'rules' });
    expect(calls).toBe(0);
  });
});
