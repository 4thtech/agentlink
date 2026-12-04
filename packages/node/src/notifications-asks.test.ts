// AGREE-NOTIFY (S2; D-160; 08 §1 "Ask to confirm" Notifications; 11 §5.16; I-5, I-7): the
// notification centre's ask items. These tests pin:
// - the kinds `confirm`, `agreed`, `declined` and `withdrawn` are person kinds: a kind, the contact's
//   ID, a count and times only; never the statement, a name or any other key (canary);
// - an ask observed for the first time after the feature arrived is only noted (no backfill);
// - coalescing: one `confirm` item per contact, its count growing; its time (and so an OS alert)
//   moves at most once per contact per 10 minutes; an ask beyond the 5 shown raises none;
// - "Agreed" only once the confirmer's ACCEPTED receipt is known (04 §3.4.2); declined; withdrawn
//   only for an ask the confirmer was told about;
// - the gatherer reads the core's ask states and never the terms text.
import {
  NOTIFICATION_CONFIRM_COALESCE_SECONDS,
  readNotificationItem,
} from '@4thtech-io/types/ui-contract/notifications';
import { describe, expect, it } from 'vitest';
import { createAskGatherer, gatherAsks, type AskSource } from './notification-asks.js';
import {
  createNotificationStore,
  memoryNotificationPersistence,
  type NotificationAsk,
  type NotificationPersistence,
} from './notifications.js';

const A = `0x${'a'.repeat(40)}`;
const B = `0x${'b'.repeat(40)}`;
const T0 = 1_800_000_000;
const CANARY = 'CANARY-statement-text-7f3a';
const env = (i: number): string => `env${String(i).padStart(40, '0')}`;

function clock(start = T0): { now: () => number; advance: (s: number) => void } {
  let t = start;
  return { now: () => t, advance: (s) => (t += s) };
}

function spy(): NotificationPersistence & { last: () => unknown } {
  const inner = memoryNotificationPersistence();
  let last: unknown;
  return {
    read: () => inner.read(),
    write: async (record) => {
      last = JSON.parse(JSON.stringify(record)) as unknown;
      await inner.write(record);
    },
    last: () => last,
  };
}

const open = (contactId: string, i: number, shown = true): NotificationAsk => ({
  contactId,
  askId: env(i),
  state: 'open',
  shown,
});
const ended = (
  contactId: string,
  i: number,
  state: 'agreed' | 'declined' | 'withdrawn',
): NotificationAsk => ({ contactId, askId: env(i), state });

/** A store whose ask memory has started (the first observe with asks only notes). */
async function started(c = clock()) {
  const persistence = spy();
  const store = createNotificationStore(persistence, { now: c.now });
  await store.observe({ asks: [] });
  return { store, persistence, c };
}

describe('the ask kinds in the schema (no content)', () => {
  it.each(['confirm', 'agreed', 'declined', 'withdrawn'])('%s is a person kind', (kind) => {
    const good = { id: `${kind}-${A}`, kind, ref: A, count: 2, at: T0, read: false };
    expect(readNotificationItem(good)).toEqual(good);
    // Without the contact's ID, or with any text, it is refused.
    expect(readNotificationItem({ id: kind, kind, count: 1, at: T0, read: false })).toBeUndefined();
    expect(readNotificationItem({ ...good, text: CANARY })).toBeUndefined();
    expect(readNotificationItem({ ...good, statement: CANARY })).toBeUndefined();
    expect(readNotificationItem({ ...good, name: 'Marko' })).toBeUndefined();
    expect(readNotificationItem({ ...good, askId: env(1) })).toBeUndefined();
  });

  it('coalesces asks over 10 minutes', () => {
    expect(NOTIFICATION_CONFIRM_COALESCE_SECONDS).toBe(600);
  });
});

describe('ask notifications in the store', () => {
  it('the first look at asks only notes them (nothing from before is backfilled)', async () => {
    const store = createNotificationStore(memoryNotificationPersistence(), { now: clock().now });
    await store.observe({ asks: [open(A, 1), ended(B, 2, 'agreed')] });
    expect(await store.list()).toEqual([]);
    // Seen again: still nothing.
    await store.observe({ asks: [open(A, 1), ended(B, 2, 'agreed')] });
    expect(await store.list()).toEqual([]);
  });

  it('a store kept from before the feature (no ask memory) does not backfill either', async () => {
    const persistence = memoryNotificationPersistence();
    await persistence.write({ v: 1, cursor: T0 - 100, items: [], seen: [] });
    const store = createNotificationStore(persistence, { now: clock().now });
    await store.observe({ asks: [open(A, 1)] });
    expect(await store.list()).toEqual([]);
  });

  it('a new ask: "{name} asks you to confirm" for that contact, counted once', async () => {
    const { store } = await started();
    await store.observe({ asks: [open(A, 1)] });
    await store.observe({ asks: [open(A, 1)] });
    expect(await store.list()).toEqual([
      { id: `confirm-${A}`, kind: 'confirm', ref: A, count: 1, at: T0, read: false },
    ]);
  });

  it('coalescing: asks within 10 minutes update the count, not the time; later ones move it', async () => {
    const { store, c } = await started();
    await store.observe({ asks: [open(A, 1)] });
    c.advance(60);
    await store.observe({ asks: [open(A, 1), open(A, 2)] });
    c.advance(120);
    await store.observe({ asks: [open(A, 1), open(A, 2), open(A, 3)] });
    let [item] = await store.list();
    expect(item).toMatchObject({ kind: 'confirm', ref: A, count: 3, at: T0, read: false });
    // Read, then another inside the 10 minutes: unread again, count 1, time unchanged (no alert).
    await store.markRead(`confirm-${A}`);
    c.advance(60);
    await store.observe({ asks: [open(A, 1), open(A, 2), open(A, 3), open(A, 4)] });
    [item] = await store.list();
    expect(item).toMatchObject({ count: 1, at: T0, read: false });
    // After the 10 minutes, the next ask moves the time (news again).
    c.advance(NOTIFICATION_CONFIRM_COALESCE_SECONDS);
    const later = c.now();
    await store.observe({ asks: [open(A, 4), open(A, 5)] });
    [item] = await store.list();
    expect(item).toMatchObject({ count: 2, at: later, read: false });
  });

  it('one item per contact: another contact has its own', async () => {
    const { store } = await started();
    await store.observe({ asks: [open(A, 1), open(B, 2), open(B, 3)] });
    const items = await store.list();
    expect(items.map((i) => [i.id, i.count]).sort()).toEqual([
      [`confirm-${A}`, 1],
      [`confirm-${B}`, 2],
    ]);
  });

  it('asks beyond the 5 shown raise no notification, now or later', async () => {
    const { store } = await started();
    const five = [1, 2, 3, 4, 5].map((i) => open(A, i));
    await store.observe({ asks: [...five, open(A, 6, false)] });
    expect((await store.list())[0]?.count).toBe(5);
    await store.observe({ asks: [open(A, 6, true)] });
    expect((await store.list())[0]?.count).toBe(5);
  });

  it('agreed and declined, once each, for the asker', async () => {
    const { store } = await started();
    await store.observe({ asks: [ended(A, 1, 'agreed'), ended(B, 2, 'declined')] });
    await store.observe({ asks: [ended(A, 1, 'agreed'), ended(B, 2, 'declined')] });
    const items = await store.list();
    expect(items.map((i) => [i.kind, i.ref, i.count]).sort()).toEqual([
      ['agreed', A, 1],
      ['declined', B, 1],
    ]);
  });

  it('withdrawn only for an ask the confirmer was told about', async () => {
    const { store } = await started();
    // Never seen open: nothing.
    await store.observe({ asks: [ended(A, 9, 'withdrawn')] });
    expect(await store.list()).toEqual([]);
    await store.observe({ asks: [open(B, 1)] });
    await store.observe({ asks: [ended(B, 1, 'withdrawn')] });
    const kinds = (await store.list()).map((i) => i.kind).sort();
    expect(kinds).toEqual(['confirm', 'withdrawn']);
  });

  it('canary: no statement text, name or ask ID in any item or in the stored record', async () => {
    const { store, persistence } = await started();
    const tainted = (a: NotificationAsk) =>
      ({ ...a, statement: CANARY, subject: CANARY, name: CANARY }) as unknown as NotificationAsk;
    await store.observe({
      asks: [tainted(open(A, 1)), tainted(ended(B, 2, 'agreed')), tainted(ended(B, 3, 'declined'))],
    });
    const items = await store.list();
    expect(items.length).toBe(3);
    expect(JSON.stringify(items)).not.toContain(CANARY);
    expect(JSON.stringify(items)).not.toContain(env(1));
    expect(JSON.stringify(persistence.last())).not.toContain(CANARY);
  });

  it('the ask memory is bounded, so the record fits the ID folder file (192 KiB)', async () => {
    const { store, persistence } = await started();
    const many = Array.from({ length: 700 }, (_, i) => ended(A, i, 'declined'));
    await store.observe({ asks: many });
    const record = persistence.last() as { asks: string[] };
    expect(record.asks.length).toBe(500);
    // Worst case: 200 items, 2,000 seen events and the full ask memory.
    const item = {
      id: `messages-${A}`,
      kind: 'messages',
      ref: A,
      count: 9999,
      at: T0,
      read: false,
    };
    const worst = {
      v: 1,
      cursor: T0,
      items: Array.from({ length: 200 }, () => item),
      seen: Array.from({ length: 2000 }, (_, i) => `m${A}:${String(T0 + i)}:9999`),
      asks: record.asks,
    };
    expect(Buffer.byteLength(`${JSON.stringify(worst)}\n`)).toBeLessThan(192 * 1024);
  });

  it('an ask with a malformed contact or ID is ignored', async () => {
    const { store } = await started();
    await store.observe({
      asks: [
        { contactId: 'Marko', askId: env(1), state: 'open', shown: true },
        { contactId: A, askId: 'x y', state: 'open', shown: true },
        { contactId: A, askId: env(2), state: 'nonsense' as 'open', shown: true },
      ],
    });
    expect(await store.list()).toEqual([]);
  });
});

/** A fake core: open offers, outgoing asks per contact, ask states and known receipts. */
function source(over: Partial<AskSource> = {}): AskSource & { proofReads: string[] } {
  const proofReads: string[] = [];
  return {
    proofReads,
    openOffers: () =>
      Promise.resolve([
        { envelopeId: env(1), contactId: A },
        { envelopeId: env(2), contactId: A },
        // An ordinary offer (not a statement): askState is undefined.
        { envelopeId: env(3), contactId: B },
      ]),
    contacts: () => Promise.resolve([A, B]),
    outgoingOffers: (contactId) =>
      Promise.resolve(contactId === B ? [env(10), env(11), env(12), env(13)] : []),
    askState: (id) => {
      const states: Record<string, { side: 'asker' | 'confirmer'; state: string }> = {
        [env(1)]: { side: 'confirmer', state: 'open' },
        [env(2)]: { side: 'confirmer', state: 'open' },
        [env(10)]: { side: 'asker', state: 'recorded' },
        [env(11)]: { side: 'asker', state: 'recorded' },
        [env(12)]: { side: 'asker', state: 'declined' },
        [env(13)]: { side: 'asker', state: 'confirmed_recording' },
      };
      const s = states[id];
      return Promise.resolve(
        s === undefined
          ? undefined
          : { ...s, contactId: id === env(1) || id === env(2) ? A : B, terms: { subject: CANARY } },
      );
    },
    receiptAccepted: (id) => {
      proofReads.push(id);
      return Promise.resolve(id === env(10));
    },
    ...over,
  };
}

describe('gatherAsks (core ask states to signals)', () => {
  it('open asks, agreed only after the receipt, declined; never the text', async () => {
    const src = source();
    const asks = await gatherAsks(src, new Set());
    expect(asks.map((a) => [a.askId, a.state, a.contactId]).sort()).toEqual(
      [
        [env(1), 'open', A],
        [env(2), 'open', A],
        // Recorded with the confirmer's ACCEPTED receipt known: agreed.
        [env(10), 'agreed', B],
        [env(12), 'declined', B],
      ].sort(),
    );
    // env(11) is recorded without a receipt; env(13) is still recording: no notification yet.
    expect(JSON.stringify(asks)).not.toContain(CANARY);
  });

  it('only the first 5 open asks per contact are shown', async () => {
    const offers = Array.from({ length: 7 }, (_, i) => ({ envelopeId: env(i + 1), contactId: A }));
    const src = source({
      openOffers: () => Promise.resolve(offers),
      outgoingOffers: () => Promise.resolve([]),
      askState: (id) => Promise.resolve({ side: 'confirmer', state: 'open', contactId: A, id }),
    });
    const asks = await gatherAsks(src, new Set());
    expect(asks.filter((a) => a.shown === true).map((a) => a.askId)).toEqual(
      offers.slice(0, 5).map((o) => o.envelopeId),
    );
    expect(asks.filter((a) => a.shown === false).length).toBe(2);
  });

  it('an ask known agreed is not read from the chain again', async () => {
    const src = source();
    const agreed = new Set<string>();
    await gatherAsks(src, agreed);
    const first = src.proofReads.length;
    await gatherAsks(src, agreed);
    expect(src.proofReads.filter((id) => id === env(10)).length).toBe(1);
    expect(src.proofReads.length).toBeGreaterThan(first);
  });

  it('a failing read leaves that part out (never throws)', async () => {
    const src = source({
      openOffers: () => Promise.reject(new Error('boom')),
      receiptAccepted: () => Promise.reject(new Error('rpc')),
    });
    const asks = await gatherAsks(src, new Set());
    expect(asks.map((a) => a.state)).toEqual(['declined']);
  });

  it('the gatherer runs at most every 30 s (undefined in between: the store keeps its items)', async () => {
    const c = clock();
    const gather = createAskGatherer(source(), { now: c.now });
    expect(await gather()).toBeDefined();
    c.advance(10);
    expect(await gather()).toBeUndefined();
    c.advance(25);
    expect(await gather()).toBeDefined();
  });
});

// Wave B audit F3: every ask kind is coalesced over 10 minutes, and the keys of asks still in the
// look are never evicted past 500 (so an open ask is never told twice).
describe('Wave B audit F3', () => {
  it('a contact cycling ask and withdraw: one withdrawn alert per 10 minutes, not one per pass', async () => {
    const { store, c } = await started();
    await store.observe({ asks: [open(A, 1)] });
    await store.observe({ asks: [ended(A, 1, 'withdrawn')] });
    const first = c.now();
    for (let i = 2; i <= 6; i += 1) {
      c.advance(30);
      await store.observe({ asks: [open(A, i)] });
      c.advance(30);
      await store.observe({ asks: [ended(A, i, 'withdrawn')] });
    }
    let withdrawn = (await store.list()).find((i) => i.kind === 'withdrawn');
    expect(withdrawn).toMatchObject({ ref: A, count: 6, at: first });
    // Agreed and declined alike.
    await store.observe({ asks: [ended(B, 20, 'declined')] });
    const declinedAt = c.now();
    c.advance(60);
    await store.observe({ asks: [ended(B, 21, 'declined')] });
    expect((await store.list()).find((i) => i.kind === 'declined')).toMatchObject({
      count: 2,
      at: declinedAt,
    });
    // Past the window the next one is news again.
    c.advance(NOTIFICATION_CONFIRM_COALESCE_SECONDS);
    await store.observe({ asks: [open(A, 7)] });
    await store.observe({ asks: [ended(A, 7, 'withdrawn')] });
    withdrawn = (await store.list()).find((i) => i.kind === 'withdrawn');
    expect(withdrawn).toMatchObject({ count: 7, at: c.now() });
  });

  it('over 500 keys: closed asks go first, an ask still open is never told again', async () => {
    const { store, persistence } = await started();
    await store.observe({ asks: [open(A, 1)] });
    await store.markRead(`confirm-${A}`);
    // 600 other asks end (agreed) while A's first ask stays open in every look.
    for (let i = 0; i < 600; i += 50) {
      const batch = Array.from({ length: 50 }, (_, j) => ended(B, 1000 + i + j, 'agreed'));
      await store.observe({ asks: [open(A, 1), ...batch] });
    }
    const keys = (persistence.last() as { asks: string[] }).asks;
    expect(keys.length).toBeLessThanOrEqual(500);
    expect(keys).toContain(`o:${env(1)}`);
    // Seen again: still read, count unchanged (no second alert).
    await store.observe({ asks: [open(A, 1)] });
    expect((await store.list()).find((i) => i.kind === 'confirm')).toMatchObject({
      count: 1,
      read: true,
    });
  });
});
