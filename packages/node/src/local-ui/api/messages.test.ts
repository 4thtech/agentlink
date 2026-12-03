// MSG-FILES-IO-c: the Messages page's API (08 §1; 04 §2.5; D-133, D-134; plan
// project/process/proposals/MSG-FILES-IO.md §4; I-4, I-5, I-7).
//
// What these tests hold the routes to:
// - two read routes (`GET`, `presence: false`) in the default registry; no other method on their
//   paths, and nothing that writes: the handlers reach only the read-only `messages` view
//   (`conversations`, `list`), never a read mark (the AI's `read_at` stays as it was, I-4);
// - every item is built from an allowlist with an exact key set: no URL, file key, locator, hash,
//   envelope JSON or any other field core may carry rides along (zero access, I-7);
// - a bad `box`, `limit`, cursor, contact or an unknown query key is 400 `bad_request` before core
//   is asked, and the answer never echoes the input; an unknown or removed contact is 404
//   `not_found`; any other failure is 503 `unavailable`, never an error's text (I-5, I-7);
// - message text is passed as data only (a plain string, never interpreted here; the page renders
//   it as untrusted text).
import {
  CoreError,
  type Conversation,
  type MessageBox,
  type MessageItem,
  type Page,
  type PageQuery,
} from '@4thtech-io/core';
import { describe, expect, it, vi } from 'vitest';
import { readOnlyClient, type LocalUiContext, type LocalUiReadClient } from '../context.js';
import type { LocalUiReadRoute, LocalUiResult } from '../route-types.js';
import { createLocalUiRoutes } from '../routes.js';
import { messagesRoutes } from './messages.js';

const LIST = '/api/ui/messages';
const BOX = '/api/ui/messages/:contactId';
const listRoute = messagesRoutes.find((r) => r.path === LIST) as LocalUiReadRoute;
const boxRoute = messagesRoutes.find((r) => r.path === BOX) as LocalUiReadRoute;

const BOB = `0x${'b0'.repeat(20)}`;
const CAROL = `0x${'c0'.repeat(20)}`;
const CANARY_URL = 'https://drop.agentlink.example/o/CANARY-DROP-URL';
const CANARY_KEY = 'CANARY-FILE-KEY-MUST-NOT-LEAK';
const CANARY_TEXT = 'CANARY-INPUT-MUST-NOT-ECHO';

interface Messages {
  conversations: () => Promise<readonly Conversation[]>;
  list: (contactId: string, box: MessageBox, query: PageQuery) => Promise<Page<MessageItem>>;
}

function contextWith(messages: Partial<Messages> | undefined): LocalUiContext {
  const client =
    messages === undefined
      ? undefined
      : ({
          agentId: 'a',
          getProof: vi.fn(),
          messages: {
            conversations: messages.conversations ?? (() => Promise.reject(new Error('unused'))),
            list: messages.list ?? (() => Promise.reject(new Error('unused'))),
          },
        } as unknown as LocalUiReadClient);
  return {
    client,
    ownerContext: () => Promise.resolve(undefined),
    applyOwnerAction: () => Promise.reject(new Error('no')),
    now: () => 0,
  };
}

const callList = (context: LocalUiContext, query = ''): Promise<LocalUiResult> =>
  listRoute.handler(context, { params: {}, query: new URLSearchParams(query) });

const callBox = (
  context: LocalUiContext,
  contactId: string,
  query = 'box=in',
): Promise<LocalUiResult> =>
  boxRoute.handler(context, { params: { contactId }, query: new URLSearchParams(query) });

const display = (name: string, extra: Record<string, unknown> = {}) =>
  ({ name, nameSource: 'owner', label: 'self-declared', ...extra }) as never;

const CONVERSATIONS: Conversation[] = [
  {
    contactId: BOB,
    display: display('Bob', { fingerprint: 'AB12·CD34', card: { url: CANARY_URL } }),
    lastAt: 1_800_000_100,
    lastInAt: 1_800_000_050,
  },
  { contactId: CAROL, display: display('Carol'), lastAt: null, lastInAt: null },
];

/** Core items carrying extra fields that must never leave the server. */
const INBOX: MessageItem[] = [
  {
    id: 'env_AAAAAAAAAAAAAAAAAAAAAA',
    at: 1_800_000_050,
    type: 'text',
    text: '<img src=x onerror=alert(1)> **hi** [link](javascript:alert(1))',
    files: [{ name: 'report.pdf', size: 1234, url: CANARY_URL, fileKey: CANARY_KEY } as never],
    proof: true,
    size: 77,
    url: CANARY_URL,
    envelope_json: '{"CANARY":1}',
  } as MessageItem,
  {
    id: 'env_BBBBBBBBBBBBBBBBBBBBBB',
    at: 1_800_000_040,
    type: 'offer',
    text: '',
    files: [],
    proof: false,
    size: 12,
  },
];

const SENT: MessageItem[] = [
  {
    id: 'env_CCCCCCCCCCCCCCCCCCCCCC',
    at: 1_800_000_100,
    type: 'note',
    text: '{\n  "a": 1\n}',
    files: [],
    proof: false,
    size: 9,
    status: 'not_delivered',
    receipt: false,
    locator: CANARY_URL,
  } as MessageItem,
  {
    id: 'env_DDDDDDDDDDDDDDDDDDDDDD',
    at: 1_800_000_090,
    type: 'file',
    text: 'here',
    files: [{ name: 'a.txt', size: 3 }],
    proof: true,
    size: 40,
    status: 'sent',
    receipt: true,
  },
];

const IN_KEYS = ['at', 'files', 'id', 'proof', 'size', 'text', 'type'];
const OUT_KEYS = [...IN_KEYS, 'receipt', 'status'].sort();

const bodyOf = (res: LocalUiResult): Record<string, unknown> => res.body as Record<string, unknown>;

describe('the Messages routes (MSG-FILES-IO-c)', () => {
  it('are two GET routes without presence, in the default registry, with no other method', () => {
    expect(messagesRoutes).toHaveLength(2);
    for (const route of messagesRoutes) {
      expect(route.method).toBe('GET');
      expect(route.presence).toBe(false);
    }
    const registry = createLocalUiRoutes();
    expect(registry.routes()).toEqual(expect.arrayContaining([listRoute, boxRoute]));
    const onPaths = registry
      .routes()
      .filter((r) => r.path === LIST || r.path === BOX)
      .map((r) => r.method);
    expect(onPaths).toEqual(['GET', 'GET']);
    const hit = registry.match('GET', `/api/ui/messages/${BOB}`);
    expect(hit).not.toBe('method');
    expect(hit === undefined || hit === 'method' ? undefined : hit.params).toEqual({
      contactId: BOB,
    });
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(registry.match(method, LIST)).toBe('method');
      expect(registry.match(method, `/api/ui/messages/${BOB}`)).toBe('method');
    }
  });
});

describe('GET /api/ui/messages (MSG-FILES-IO-c)', () => {
  it('lists conversations with exactly contactId, name, lastAt and lastInAt', async () => {
    const res = await callList(
      contextWith({ conversations: () => Promise.resolve(CONVERSATIONS) }),
    );
    expect(res.status).toBe(200);
    expect(Object.keys(bodyOf(res))).toEqual(['conversations']);
    expect(res.body).toEqual({
      conversations: [
        { contactId: BOB, name: 'Bob', lastAt: 1_800_000_100, lastInAt: 1_800_000_050 },
        { contactId: CAROL, name: 'Carol', lastAt: null, lastInAt: null },
      ],
    });
    for (const c of bodyOf(res)['conversations'] as Record<string, unknown>[]) {
      expect(Object.keys(c).sort()).toEqual(['contactId', 'lastAt', 'lastInAt', 'name']);
    }
    expect(JSON.stringify(res.body)).not.toContain('CANARY');
  });

  it('leaves out a conversation with a value outside its allowlist (fail closed)', async () => {
    const bad: Conversation[] = [
      { contactId: 'not-an-address', display: display('X'), lastAt: 1, lastInAt: 1 },
      { contactId: BOB, display: display('x'.repeat(129)), lastAt: 1, lastInAt: 1 },
      { contactId: BOB, display: display('Y'), lastAt: -1, lastInAt: null },
      { contactId: BOB, display: display('Z'), lastAt: 1.5, lastInAt: null },
      { contactId: BOB, display: { name: 7 } as never, lastAt: 1, lastInAt: null },
      CONVERSATIONS[1] as Conversation,
    ];
    const res = await callList(contextWith({ conversations: () => Promise.resolve(bad) }));
    expect(res.body).toEqual({
      conversations: [{ contactId: CAROL, name: 'Carol', lastAt: null, lastInAt: null }],
    });
  });

  it('refuses any query parameter with bad_request, never echoing it', async () => {
    const conversations = vi.fn(() => Promise.resolve(CONVERSATIONS));
    for (const query of ['limit=5', `x=${CANARY_TEXT}`, 'cursor=abc']) {
      const res = await callList(contextWith({ conversations }), query);
      expect(res).toEqual({ status: 400, body: { error: 'bad_request' } });
    }
    expect(conversations).not.toHaveBeenCalled();
  });

  it('answers 409 not_set_up without an agent and 503 unavailable on a failure, no error text', async () => {
    expect(await callList(contextWith(undefined))).toEqual({
      status: 409,
      body: { error: 'not_set_up' },
    });
    const res = await callList(
      contextWith({ conversations: () => Promise.reject(new Error(`/Users/x ${CANARY_TEXT}`)) }),
    );
    expect(res).toEqual({ status: 503, body: { error: 'unavailable' } });
  });
});

describe('GET /api/ui/messages/:contactId (MSG-FILES-IO-c)', () => {
  it('returns Inbox items with the exact inbound key set and the text as a plain string', async () => {
    const list = vi.fn(() => Promise.resolve({ items: INBOX, nextCursor: 'cur_1' }));
    const res = await callBox(contextWith({ list }), BOB, 'box=in&limit=2');
    expect(list).toHaveBeenCalledWith(BOB, 'in', { limit: 2 });
    expect(res.status).toBe(200);
    expect(Object.keys(bodyOf(res)).sort()).toEqual(['items', 'next']);
    expect(bodyOf(res)['next']).toBe('cur_1');
    const items = bodyOf(res)['items'] as Record<string, unknown>[];
    expect(items).toHaveLength(2);
    for (const item of items) expect(Object.keys(item).sort()).toEqual(IN_KEYS);
    expect(items[0]).toEqual({
      id: 'env_AAAAAAAAAAAAAAAAAAAAAA',
      at: 1_800_000_050,
      type: 'text',
      text: '<img src=x onerror=alert(1)> **hi** [link](javascript:alert(1))',
      files: [{ name: 'report.pdf', size: 1234 }],
      proof: true,
      size: 77,
    });
    expect(Object.keys((items[0]?.['files'] as object[])[0] as object).sort()).toEqual([
      'name',
      'size',
    ]);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain('CANARY');
    expect(json).not.toContain('drop.agentlink');
  });

  it('returns Sent items with status and receipt, and no next on the last page', async () => {
    const list = vi.fn(() => Promise.resolve({ items: SENT }));
    const res = await callBox(contextWith({ list }), BOB, 'box=out');
    expect(list).toHaveBeenCalledWith(BOB, 'out', { limit: 20 });
    expect(Object.keys(bodyOf(res))).toEqual(['items']);
    const items = bodyOf(res)['items'] as Record<string, unknown>[];
    for (const item of items) expect(Object.keys(item).sort()).toEqual(OUT_KEYS);
    expect(items.map((i) => [i['status'], i['receipt']])).toEqual([
      ['not_delivered', false],
      ['sent', true],
    ]);
    expect(JSON.stringify(res.body)).not.toContain('CANARY');
  });

  it('passes the cursor through and accepts the limits 1 and 100', async () => {
    const list = vi.fn(() => Promise.resolve({ items: [] }));
    const context = contextWith({ list });
    await callBox(context, BOB, 'box=in&limit=1&cursor=abc_-DEF');
    await callBox(context, BOB, `cursor=${'c'.repeat(256)}&box=out&limit=100`);
    expect(list.mock.calls).toEqual([
      [BOB, 'in', { limit: 1, cursor: 'abc_-DEF' }],
      [BOB, 'out', { limit: 100, cursor: 'c'.repeat(256) }],
    ]);
  });

  it('leaves out an item with a value outside its allowlist (fail closed)', async () => {
    const base = INBOX[1] as MessageItem;
    const bad = [
      { ...base, id: 'has.dot' },
      { ...base, at: -1 },
      { ...base, type: 'ack' },
      { ...base, text: 7 },
      { ...base, files: [{ name: 'a', size: -1 }] },
      { ...base, files: [{ name: 1, size: 1 }] },
      { ...base, proof: 'yes' },
      { ...base, size: 1.5 },
      base,
    ] as MessageItem[];
    const res = await callBox(contextWith({ list: () => Promise.resolve({ items: bad }) }), BOB);
    expect((bodyOf(res)['items'] as unknown[]).length).toBe(1);
    const sent = [
      { ...(SENT[1] as MessageItem), status: 'delivered' },
      { ...(SENT[1] as MessageItem), receipt: 1 },
      { ...(SENT[1] as MessageItem), status: undefined },
      SENT[1],
    ] as MessageItem[];
    const out = await callBox(
      contextWith({ list: () => Promise.resolve({ items: sent }) }),
      BOB,
      'box=out',
    );
    expect((bodyOf(out)['items'] as unknown[]).length).toBe(1);
  });

  it('MSG-ORDER-1: passes the local order `seq` through, and leaves out an item with a bad one', async () => {
    const base = INBOX[1] as MessageItem;
    const items = [
      { ...base, seq: 7 },
      { ...base, seq: -1 },
      { ...base, seq: 1.5 },
      { ...base, seq: '3' },
      base,
    ] as MessageItem[];
    const res = await callBox(contextWith({ list: () => Promise.resolve({ items }) }), BOB);
    const shown = bodyOf(res)['items'] as Record<string, unknown>[];
    expect(shown).toHaveLength(2);
    expect(shown[0]?.['seq']).toBe(7);
    expect(Object.keys(shown[0] ?? {}).sort()).toEqual([...IN_KEYS, 'seq'].sort());
    expect(Object.keys(shown[1] ?? {}).sort()).toEqual(IN_KEYS);
    const out = await callBox(
      contextWith({
        list: () => Promise.resolve({ items: [{ ...(SENT[1] as MessageItem), seq: 2 }] }),
      }),
      BOB,
      'box=out',
    );
    expect((bodyOf(out)['items'] as Record<string, unknown>[])[0]?.['seq']).toBe(2);
  });

  it('refuses a bad box, limit, cursor, contact or query key with bad_request, never echoing it', async () => {
    const list = vi.fn(() => Promise.resolve({ items: [] }));
    const context = contextWith({ list });
    const queries = [
      '',
      'limit=5',
      'box=both',
      'box=IN',
      'box=in&box=out',
      'box=in&limit=0',
      'box=in&limit=101',
      'box=in&limit=05',
      'box=in&limit=1.5',
      'box=in&limit=',
      'box=in&limit=1&limit=2',
      'box=in&cursor=',
      `box=in&cursor=${'c'.repeat(257)}`,
      'box=in&cursor=a&cursor=b',
      `box=in&q=${CANARY_TEXT}`,
      `box=in&contactId=${CAROL}`,
    ];
    for (const query of queries) {
      const res = await callBox(context, BOB, query);
      expect(res, query).toEqual({ status: 400, body: { error: 'bad_request' } });
    }
    for (const contact of [
      '',
      'bob',
      `0x${'B0'.repeat(20)}`,
      `0x${'b0'.repeat(19)}`,
      CANARY_TEXT,
    ]) {
      const res = await callBox(context, contact, 'box=in');
      expect(res, contact).toEqual({ status: 400, body: { error: 'bad_request' } });
    }
    expect(list).not.toHaveBeenCalled();
  });

  it('maps core refusals to fixed codes, never an error text', async () => {
    const failWith = (error: unknown) =>
      callBox(contextWith({ list: () => Promise.reject(error) }), BOB);
    expect(await failWith(new CoreError('contact_not_found', CANARY_TEXT))).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
    expect(await failWith(new CoreError('page_query_invalid', CANARY_TEXT))).toEqual({
      status: 400,
      body: { error: 'bad_request' },
    });
    expect(await failWith(new CoreError('store_locked' as never, CANARY_TEXT))).toEqual({
      status: 503,
      body: { error: 'unavailable' },
    });
    expect(await failWith(new Error(CANARY_TEXT))).toEqual({
      status: 503,
      body: { error: 'unavailable' },
    });
  });

  it('answers 409 not_set_up without an agent', async () => {
    expect(await callBox(contextWith(undefined), BOB)).toEqual({
      status: 409,
      body: { error: 'not_set_up' },
    });
  });
});

describe('the read-only messages view (context.ts, MSG-FILES-IO-c; I-4)', () => {
  it('exposes only conversations, list, (UX2-f1) pulseTimes and (U3-flow) flowEvents, bound to core, and never a read mark', async () => {
    const markRead = vi.fn();
    const conversations = vi.fn(() => Promise.resolve(CONVERSATIONS));
    const list = vi.fn(() => Promise.resolve({ items: [] }));
    const pulseTimes = vi.fn(() => Promise.resolve({ times: [], capped: false }));
    const flowEvents = vi.fn(() => Promise.resolve({ events: [], capped: false }));
    const full = {
      agentId: 'agent-1',
      messages: { conversations, list, pulseTimes, flowEvents, markRead, store: {} },
      inbox: { list: markRead, page: markRead },
    };
    const view = readOnlyClient(full as never);
    expect(Object.keys(view.messages).sort()).toEqual([
      'conversations',
      'flowEvents',
      'list',
      'pulseTimes',
    ]);
    expect(Object.isFrozen(view.messages)).toBe(true);
    expect(view.messages).not.toBe(full.messages);
    await view.messages.conversations();
    await view.messages.list(BOB, 'out', { limit: 3 });
    await view.messages.pulseTimes(10, 20);
    await view.messages.flowEvents(30, 40);
    expect(conversations).toHaveBeenCalledTimes(1);
    expect(flowEvents).toHaveBeenCalledWith(30, 40);
    expect(list).toHaveBeenCalledWith(BOB, 'out', { limit: 3 });
    expect(pulseTimes).toHaveBeenCalledWith(10, 20);
    expect(markRead).not.toHaveBeenCalled();
  });
});

describe('DELIVERY-DETAILS: relay counts on a Sent item', () => {
  const sentWith = (relays: unknown, status = 'sent'): MessageItem =>
    ({ ...(SENT[1] as MessageItem), status, relays }) as unknown as MessageItem;
  const run = async (item: MessageItem) =>
    bodyOf(
      await callBox(
        contextWith({ list: () => Promise.resolve({ items: [item] }) }),
        BOB,
        'box=out',
      ),
    )['items'] as Record<string, unknown>[];

  it('passes two whole counts through for a sent message', async () => {
    const items = await run(sentWith({ accepted: 3, available: 2 }));
    expect(items[0]).toMatchObject({ status: 'sent', relays: { accepted: 3, available: 2 } });
  });

  it('keeps only the two numbers: no extra field, no relay address', async () => {
    const items = await run(sentWith({ accepted: 2, available: 1, urls: ['wss://r.example'] }));
    expect(items[0]?.['relays']).toEqual({ accepted: 2, available: 1 });
    expect(JSON.stringify(items)).not.toContain('wss');
  });

  it('leaves the counts out when malformed, more available than accepted, or not sent', async () => {
    for (const bad of [
      { accepted: -1, available: 0 },
      { accepted: 1.5, available: 1 },
      { accepted: '2', available: 1 },
      { accepted: 1, available: 2 },
      'many',
    ]) {
      const items = await run(sentWith(bad));
      expect(items[0]).toBeDefined();
      expect(items[0]).not.toHaveProperty('relays');
    }
    const queued = await run(sentWith({ accepted: 1, available: 1 }, 'queued'));
    expect(queued[0]).not.toHaveProperty('relays');
  });
});

describe('SEC-RECEIPTS-DEFAULT: an older app receipt', () => {
  it('passes receivedOlder through for a Sent item, and only `true`', async () => {
    const older = { ...(SENT[1] as MessageItem), receipt: false, receivedOlder: true };
    const res = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [older] }) }),
      BOB,
      'box=out',
    );
    const items = bodyOf(res)['items'] as Record<string, unknown>[];
    expect(items[0]).toMatchObject({ receipt: false, receivedOlder: true });
    const bad = { ...(SENT[1] as MessageItem), receivedOlder: 'yes' };
    const out = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [bad] }) }),
      BOB,
      'box=out',
    );
    expect(bodyOf(out)['items']).toEqual([]);
  });
});

describe('RESTORE-TRACES: received again after a restore', () => {
  it('passes receivedAgain through for an Inbox item, only `true`, never on a Sent item', async () => {
    const again = { ...(INBOX[1] as MessageItem), receivedAgain: true } as MessageItem;
    const res = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [again] }) }),
      BOB,
    );
    const items = bodyOf(res)['items'] as Record<string, unknown>[];
    expect(items[0]).toMatchObject({ receivedAgain: true });
    const plain = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [INBOX[1] as MessageItem] }) }),
      BOB,
    );
    expect((bodyOf(plain)['items'] as Record<string, unknown>[])[0]).not.toHaveProperty(
      'receivedAgain',
    );
    const bad = { ...(INBOX[1] as MessageItem), receivedAgain: 'yes' } as unknown as MessageItem;
    const dropped = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [bad] }) }),
      BOB,
    );
    expect(bodyOf(dropped)['items']).toEqual([]);
    const sent = { ...(SENT[1] as MessageItem), receivedAgain: true } as MessageItem;
    const out = await callBox(
      contextWith({ list: () => Promise.resolve({ items: [sent] }) }),
      BOB,
      'box=out',
    );
    expect((bodyOf(out)['items'] as Record<string, unknown>[])[0]).not.toHaveProperty(
      'receivedAgain',
    );
  });
});

// AGREE-NODE (D-160; 08 §1 "Ask to confirm"): per message, the ask state (fixed values) beside the
// item; the stored statement only in `ask.untrusted.statement` (I-5, I-7).
describe('AGREE-NODE: the ask state per message', () => {
  const ASK_IN = INBOX[1] as MessageItem;
  const ASK_OUT: MessageItem = {
    id: 'env_EEEEEEEEEEEEEEEEEEEEEE',
    at: 1_800_000_080,
    type: 'offer',
    text: 'CANARY-ASK-TEXT',
    files: [],
    proof: false,
    size: 30,
    status: 'sent',
    receipt: false,
  };
  const VALID = 1_800_600_000;

  function askContext(
    items: MessageItem[],
    states: Record<string, Record<string, unknown> | undefined>,
    receipts: readonly string[] = [],
    now = 1_800_000_000_000,
    statements: Record<string, string> = {},
  ): LocalUiContext {
    const client = {
      agentId: 'a',
      getProof: vi.fn(() =>
        Promise.resolve({
          direction: 'sent',
          status: 'recorded',
          receipts: receipts.map((type) => ({ type, at: '2026-12-03T00:00:00Z' })),
        }),
      ),
      messages: {
        conversations: () => Promise.reject(new Error('unused')),
        list: () => Promise.resolve({ items }),
      },
      asks: {
        state: (id: string) => Promise.resolve(states[id]),
        statement: (id: string) => Promise.resolve(statements[id]),
      },
    } as unknown as LocalUiReadClient;
    return {
      client,
      ownerContext: () => Promise.resolve(undefined),
      applyOwnerAction: () => Promise.reject(new Error('no')),
      now: () => now,
    };
  }

  const ask = (side: string, state: string, extra: Record<string, unknown> = {}) => ({
    side,
    state,
    contactId: BOB,
    termsId: 'T'.repeat(22),
    version: 2,
    validUntil: VALID,
    ...extra,
  });

  const itemsOf = (res: LocalUiResult) => bodyOf(res)['items'] as Record<string, unknown>[];

  it("the contact's open ask: side confirmer, state waiting; the statement only as untrusted", async () => {
    const res = await callBox(
      askContext([ASK_IN], { [ASK_IN.id]: ask('confirmer', 'open') }, [], undefined, {
        [ASK_IN.id]: 'CANARY-THEIR-STATEMENT',
      }),
      BOB,
    );
    expect(itemsOf(res)[0]).toEqual({
      id: ASK_IN.id,
      at: ASK_IN.at,
      type: 'offer',
      text: '',
      files: [],
      proof: false,
      size: 12,
      ask: {
        side: 'confirmer',
        state: 'waiting',
        version: 2,
        validUntil: VALID,
        untrusted: { statement: 'CANARY-THEIR-STATEMENT' },
      },
    });
  });

  it('maps each core state to the 08 §1 list (asker-only states only on the asker)', async () => {
    const cases: [string, string, string, Record<string, unknown>?][] = [
      ['asker', 'waiting', 'waiting'],
      ['asker', 'declined', 'declined'],
      ['asker', 'withdrawn', 'withdrawn', { withdrawnBy: 'owner' }],
      ['asker', 'changed', 'changed'],
      ['asker', 'expired', 'expired'],
      ['asker', 'confirmed_recording', 'confirmed_recording'],
      ['asker', 'confirmed_waiting_credits', 'confirmed_waiting_credits'],
      ['asker', 'confirmed_no_proof', 'confirmed_no_proof'],
      ['asker', 'confirmed_earlier_version', 'confirmed_earlier_version'],
      ['confirmer', 'open', 'waiting'],
      ['confirmer', 'declined', 'declined'],
      ['confirmer', 'withdrawn', 'withdrawn'],
      ['confirmer', 'expired', 'expired'],
      ['confirmer', 'confirmed_recording', 'confirmed_recording'],
      ['confirmer', 'recorded', 'confirmed_recording'],
      ['confirmer', 'confirmed_no_proof', 'confirmed_no_proof'],
      ['confirmer', 'agreed', 'agreed'],
    ];
    for (const [side, core, shown, extra] of cases) {
      const res = await callBox(
        askContext([ASK_OUT], { [ASK_OUT.id]: ask(side, core, extra) }),
        BOB,
        'box=out',
      );
      expect(itemsOf(res)[0]?.['ask']).toMatchObject({ side, state: shown });
    }
  });

  it('names who withdrew: you (the app) or your AI', async () => {
    for (const [by, shown] of [
      ['owner', 'you'],
      ['ai', 'ai'],
    ] as const) {
      const res = await callBox(
        askContext([ASK_OUT], { [ASK_OUT.id]: ask('asker', 'withdrawn', { withdrawnBy: by }) }),
        BOB,
        'box=out',
      );
      expect(itemsOf(res)[0]?.['ask']).toEqual({
        side: 'asker',
        state: 'withdrawn',
        version: 2,
        validUntil: VALID,
        withdrawnBy: shown,
        preparedBy: 'ai',
      });
    }
  });

  it('post-final L1: preparedBy is you only for an ask the owner typed; anything else is the AI', async () => {
    for (const [mark, shown] of [
      ['owner', 'you'],
      ['ai', 'ai'],
      [undefined, 'ai'],
      ['bogus', 'ai'],
    ] as const) {
      const res = await callBox(
        askContext([ASK_OUT], {
          [ASK_OUT.id]: ask('asker', 'waiting', mark === undefined ? {} : { preparedBy: mark }),
        }),
        BOB,
        'box=out',
      );
      expect(itemsOf(res)[0]?.['ask']).toMatchObject({ side: 'asker', preparedBy: shown });
    }
    // The confirmer side never carries it.
    const res = await callBox(
      askContext([ASK_IN], { [ASK_IN.id]: ask('confirmer', 'open', { preparedBy: 'owner' }) }),
      BOB,
      'box=in',
    );
    expect(itemsOf(res)[0]?.['ask']).not.toHaveProperty('preparedBy');
  });

  it('asker, recorded: agreed only once their ACCEPTED receipt is known', async () => {
    const due = VALID + 259_200;
    const recorded = { [ASK_OUT.id]: ask('asker', 'recorded', { receiptDueBy: due }) };
    // getProof names receipt types as 05 §3.1 does (core's ReceiptTypeName): 'ACCEPTED'.
    const agreed = await callBox(askContext([ASK_OUT], recorded, ['ACCEPTED']), BOB, 'box=out');
    expect(itemsOf(agreed)[0]?.['ask']).toMatchObject({ state: 'agreed' });
    // A lowercase name is not a receipt type getProof returns: never Agreed from it.
    const odd = await callBox(askContext([ASK_OUT], recorded, ['accepted']), BOB, 'box=out');
    expect(itemsOf(odd)[0]?.['ask']).toMatchObject({ state: 'confirmed_recording' });
    const waiting = await callBox(askContext([ASK_OUT], recorded, []), BOB, 'box=out');
    expect(itemsOf(waiting)[0]?.['ask']).toEqual({
      side: 'asker',
      state: 'confirmed_recording',
      preparedBy: 'ai',
      version: 2,
      validUntil: VALID,
      receiptDueBy: due,
    });
    const missing = await callBox(
      askContext([ASK_OUT], recorded, ['DELIVERED'], (due + 1) * 1000),
      BOB,
      'box=out',
    );
    expect(itemsOf(missing)[0]?.['ask']).toMatchObject({ state: 'recorded_receipt_missing' });
  });

  it('no ask field when the offer is not a statement ask or the state is unknown', async () => {
    const plain = await callBox(askContext([ASK_OUT], {}), BOB, 'box=out');
    expect(itemsOf(plain)[0]).not.toHaveProperty('ask');
    const odd = await callBox(
      askContext([ASK_OUT], { [ASK_OUT.id]: ask('asker', 'bogus') }),
      BOB,
      'box=out',
    );
    expect(itemsOf(odd)[0]).not.toHaveProperty('ask');
    // A text item is never asked about.
    const text = await callBox(askContext([INBOX[0] as MessageItem], {}), BOB);
    expect(itemsOf(text)[0]).not.toHaveProperty('ask');
  });

  it('the ask field carries fixed values only besides `untrusted`: no contact or terms ID', async () => {
    const res = await callBox(
      askContext([ASK_OUT], { [ASK_OUT.id]: ask('asker', 'waiting') }),
      BOB,
      'box=out',
    );
    const shown = itemsOf(res)[0]?.['ask'];
    expect(JSON.stringify(shown)).not.toContain('CANARY');
    // A statement that is not a string of at most 160 code points is left out, never shortened.
    const long = await callBox(
      askContext([ASK_OUT], { [ASK_OUT.id]: ask('asker', 'waiting') }, [], undefined, {
        [ASK_OUT.id]: 'z'.repeat(161),
      }),
      BOB,
      'box=out',
    );
    expect(itemsOf(long)[0]?.['ask']).not.toHaveProperty('untrusted');
    expect(JSON.stringify(shown)).not.toContain(BOB);
    expect(JSON.stringify(shown)).not.toContain('TTTT');
  });
});

// Wave B audit F5: the receipt reads of one Messages page share one time budget (3 s in all), so a
// page with many recorded asks never waits 3 s per ask.
describe('Wave B audit F5: one receipt budget per page', () => {
  it('five recorded asks whose receipt read hangs: the page answers after about 3 s in all', async () => {
    vi.useFakeTimers();
    try {
      const VALID = 1_800_600_000;
      const items: MessageItem[] = [1, 2, 3, 4, 5].map((n) => ({
        id: `env_${String(n).repeat(22)}`,
        at: 1_800_000_000 + n,
        type: 'offer',
        text: '',
        files: [],
        proof: false,
        size: 30,
        status: 'sent',
        receipt: false,
      }));
      const getProof = vi.fn(() => new Promise<never>(() => undefined));
      const client = {
        agentId: 'a',
        getProof,
        messages: {
          conversations: () => Promise.reject(new Error('unused')),
          list: () => Promise.resolve({ items }),
        },
        asks: {
          state: () =>
            Promise.resolve({
              side: 'asker',
              state: 'recorded',
              contactId: BOB,
              termsId: 'T'.repeat(22),
              version: 1,
              validUntil: VALID,
              receiptDueBy: VALID + 259_200,
            }),
        },
      } as unknown as LocalUiReadClient;
      const context: LocalUiContext = {
        client,
        ownerContext: () => Promise.resolve(undefined),
        applyOwnerAction: () => Promise.reject(new Error('no')),
        now: () => 1_800_000_000_000,
      };
      let done: LocalUiResult | undefined;
      void callBox(context, BOB, 'box=out').then((r) => {
        done = r;
      });
      await vi.advanceTimersByTimeAsync(3_000);
      expect(done).toBeDefined();
      // Only the first read ran; the rest had no time left and show as still recording.
      expect(getProof).toHaveBeenCalledTimes(1);
      const shown = (bodyOf(done!)['items'] as Record<string, unknown>[]).map(
        (i) => (i['ask'] as Record<string, unknown>)['state'],
      );
      expect(shown).toEqual(Array(5).fill('confirmed_recording'));
    } finally {
      vi.useRealTimers();
    }
  });
});
