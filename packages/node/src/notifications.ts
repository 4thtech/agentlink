// N4 (S2; PLAN-NOTIFY §3.1, §3.4; D1; proposed, owner confirms at merge): the notification centre's
// store, one per ID, local only (never sent to any 4thTech service).
//
// - An item is a kind, an ID ref, a count and times (ui-contract/notifications.ts). No content: no
//   message text, subject, file name, link, code or name ever enters it; the strict reader refuses
//   any other key, on every read of the file and before every write (I-5, I-7).
// - What changes it are signals the server gathers from what core already keeps in clear: approvals
//   waiting (a number), inbound message and file events (a contact ID, a kind and a time), whether an
//   update is available and whether the network has been down for more than 10 minutes.
// - Kept for 30 days or 200 items, whichever is fewer; a state item (approvals, update, network) is
//   removed once it is no longer true.
// - DEVICES-INTERIM-2: the `devices` item's time is when the other computer was last seen (core
//   devices.ts `otherSeenAt`), shown as "Last seen {date}"; a newer sighting moves it without making
//   it news again. It is listed for as long as it holds, however old that time is.
// - The record is `{v: 1, cursor, items, seen}`. `cursor` is when the last inbound read ended; the
//   next read starts NOTIFICATION_INBOUND_OVERLAP_SECONDS before it (IR-NOTIFY-1 M-2, as flow.ts
//   IR-U3-flow-1), so a message stored late with an older time is still counted. `seen` holds the
//   events of that overlap already counted (kind, contact ID, time and the index among equal ones;
//   no content), so an event is counted once. Events from before the store existed are never
//   backfilled: the first read only notes them.
// - AGREE-NOTIFY (D-160; 08 §1; 11 §5.16): the ask kinds. The server hands the asks it found
//   (`asks`: contact ID, the ask's opaque envelope ID and a fixed state; never the statement) and the
//   record keeps which ask was already told in which state (`asks`, `<o|a|d|w>:<id>`, IDs only), so
//   each is told once. A record without that memory (new, or kept from before) only notes the asks
//   of its first look (no backfill). A contact's ask item of each kind (Wave B audit F3: `confirm`,
//   `agreed`, `declined` and `withdrawn` alike) is coalesced: asks within
//   NOTIFICATION_CONFIRM_COALESCE_SECONDS of its time add to its count and keep its time (no new
//   alert); an ask beyond the 5 shown per contact (`shown: false`) is noted and never told; a
//   withdraw is told only for an ask that was told.
// - One change at a time (a queue); nothing here logs.
import {
  NOTIFICATION_CONFIRM_COALESCE_SECONDS,
  NOTIFICATION_KEEP_SECONDS,
  NOTIFICATION_MAX_COUNT,
  NOTIFICATION_MAX_ITEMS,
  isNotificationId,
  notificationId,
  readNotificationItem,
  type NotificationItem,
  type NotificationKind,
} from '@4thtech-io/types/ui-contract/notifications';

export interface NotificationRecord {
  readonly v: 1;
  readonly cursor: number;
  readonly items: readonly NotificationItem[];
  /** The inbound events of the overlap already counted (`<m|f><ref>:<at>:<n>`). */
  readonly seen: readonly string[];
  /**
   * AGREE-NOTIFY: the asks already told (or noted), `<o|a|d|w>:<envelope ID>`, oldest first. Absent
   * until the first look at asks (which only notes them).
   */
  readonly asks?: readonly string[];
}

/**
 * AGREE-NOTIFY: at most this many ask keys are kept (the oldest dropped). About 50 bytes each, so
 * the record stays within the ID folder file's 192 KiB bound (apps/cli/src/runtime/agent-dir.ts)
 * with the 200 items and 2,000 seen events.
 */
const MAX_ASK_KEYS = 500;

/** Wave B audit F3: the keys of the asks in this look (each ask's open key and its state's key). */
function liveAskKeys(asks: readonly NotificationAsk[]): Set<string> {
  const LETTER = { open: 'o', agreed: 'a', declined: 'd', withdrawn: 'w' } as const;
  const live = new Set<string>();
  for (const a of asks) {
    if (!plainObject(a) || typeof a.askId !== 'string' || !Object.hasOwn(LETTER, a.state)) continue;
    live.add(`o:${a.askId}`);
    live.add(`${LETTER[a.state]}:${a.askId}`);
  }
  return live;
}

/**
 * Wave B audit F3: at most MAX_ASK_KEYS, dropping the oldest keys of asks no longer in the look
 * first, so an ask still open is never told again because its key was evicted. Only when the asks
 * in the look alone are over the bound are the oldest of them dropped.
 */
function trimAskKeys(keys: readonly string[], live: ReadonlySet<string>): string[] {
  let over = keys.length - MAX_ASK_KEYS;
  if (over <= 0) return [...keys];
  const out: string[] = [];
  for (const k of keys) {
    if (over > 0 && !live.has(k)) {
      over -= 1;
      continue;
    }
    out.push(k);
  }
  return out.slice(-MAX_ASK_KEYS);
}
const ASK_ID = /^[A-Za-z0-9_-]{16,64}$/;
const ASK_KEY = /^[oadw]:[A-Za-z0-9_-]{16,64}$/;

/** How far before the last read's end the next inbound read starts (a late-stored message). */
export const NOTIFICATION_INBOUND_OVERLAP_SECONDS = 15 * 60;
/** At most this many seen events are kept. */
const MAX_SEEN = 2_000;
const SEEN = /^[mf]0x[0-9a-f]{40}:([0-9]{1,16}):[0-9]{1,4}$/;
const seenAt = (key: string): number => Number(SEEN.exec(key)?.[1] ?? 0);

/** Where a store keeps its record (a JSON file under the ID folder, or memory). */
export interface NotificationPersistence {
  /** The stored record as parsed JSON, or undefined; never trusted (read strictly). */
  read(): Promise<unknown>;
  write(record: NotificationRecord): Promise<void>;
}

/** One inbound event: a contact ID, message or file, and its time (unix seconds). */
export interface NotificationInbound {
  readonly contactId: string;
  readonly kind: 'message' | 'file';
  readonly at: number;
}

/**
 * AGREE-NOTIFY: one statement ask as the server found it (core `askState`). `open`: the confirmer
 * may answer it (`shown` false beyond the 5 shown per contact: noted, never told); `agreed`: the
 * asker's record has the confirmer's ACCEPTED receipt; `declined`: the confirmer declined (asker);
 * `withdrawn`: the asker withdrew (confirmer). Never the statement or a name.
 */
export interface NotificationAsk {
  readonly contactId: string;
  /** The offer envelope's ID (opaque; kept in the record's ask memory, never in an item). */
  readonly askId: string;
  readonly state: 'open' | 'agreed' | 'declined' | 'withdrawn';
  readonly shown?: boolean;
}

/** What the server saw now; a missing field leaves that kind as it is. */
export interface NotificationSignals {
  readonly approvals?: number;
  readonly inbound?: readonly NotificationInbound[];
  /** An update: false/0 none, true/1 available, 2 ready to install (NOTIFY-UPDATE-READY). */
  readonly update?: boolean | 0 | 1 | 2;
  /** The network has been down for more than 10 minutes. */
  readonly networkDown?: boolean;
  /** DEVICES-INTERIM: this ID is also in use on another computer (core devices.ts). */
  readonly otherComputer?: boolean;
  /**
   * DEVICES-INTERIM-2: when the other computer was last seen (unix seconds, core `otherSeenAt`); the
   * devices item's time. A value that is not a whole second or is in the future is ignored.
   */
  readonly otherComputerSeenAt?: number;
  /** When the inbound read ended (unix seconds); the cursor moves there. */
  readonly scannedUntil?: number;
  /** AGREE-NOTIFY: the asks found now (absent: not looked this time; nothing changes). */
  readonly asks?: readonly NotificationAsk[];
}

export interface NotificationStore {
  /** The kept items, newest first (old ones dropped). */
  list(): Promise<readonly NotificationItem[]>;
  observe(signals: NotificationSignals): Promise<void>;
  /** False when no item has this ID. */
  markRead(id: string): Promise<boolean>;
  markAllRead(): Promise<void>;
  /** Where the next inbound read starts: the last read's end less the overlap. */
  since(): Promise<number>;
}

const REF = /^0x[0-9a-f]{40}$/;
const whole = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function plainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * The strict reading of a stored record: exactly `{v: 1, cursor, items}`; an item that is not of the
 * schema is dropped (never kept, never answered). Anything else is undefined.
 */
export function readNotificationRecord(value: unknown): NotificationRecord | undefined {
  if (!plainObject(value)) return undefined;
  const keys = Object.keys(value)
    .filter((k) => k !== 'asks')
    .sort()
    .join(',');
  if (keys !== 'cursor,items,v' && keys !== 'cursor,items,seen,v') return undefined;
  const rawSeen = value['seen'] ?? [];
  if (!Array.isArray(rawSeen)) return undefined;
  const rawAsks = value['asks'];
  if (rawAsks !== undefined && !Array.isArray(rawAsks)) return undefined;
  const askKeys =
    rawAsks === undefined
      ? undefined
      : (rawAsks as unknown[])
          .filter((k): k is string => typeof k === 'string' && ASK_KEY.test(k))
          .slice(-MAX_ASK_KEYS);
  const seenKeys = (rawSeen as unknown[])
    .filter((k): k is string => typeof k === 'string' && SEEN.test(k))
    .slice(-MAX_SEEN);
  if (value['v'] !== 1 || !whole(value['cursor']) || !Array.isArray(value['items'])) {
    return undefined;
  }
  const items: NotificationItem[] = [];
  const seen = new Set<string>();
  for (const raw of value['items'] as unknown[]) {
    const item = readNotificationItem(raw);
    if (item === undefined || seen.has(item.id)) continue;
    seen.add(item.id);
    items.push(item);
  }
  return Object.freeze({
    v: 1,
    cursor: value['cursor'],
    items: Object.freeze(items),
    seen: Object.freeze(seenKeys),
    ...(askKeys === undefined ? {} : { asks: Object.freeze(askKeys) }),
  });
}

/** A store that lives only as long as the process (outside the app host, and tests). */
export function memoryNotificationPersistence(): NotificationPersistence {
  let stored: unknown;
  return {
    read: () => Promise.resolve(stored),
    write: (record) => {
      stored = JSON.parse(JSON.stringify(record)) as unknown;
      return Promise.resolve();
    },
  };
}

/**
 * Newest first, then by ID; at most 200, none older than 30 days except the `devices` state item,
 * whose time is the last sighting, which is removed only once it no longer holds and which the
 * 200 cap never drops.
 */
function kept(items: readonly NotificationItem[], now: number): NotificationItem[] {
  const oldest = now - NOTIFICATION_KEEP_SECONDS;
  const order = (a: NotificationItem, b: NotificationItem): number =>
    b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // The `devices` item holds a place of its own: 200 newer items never push it out (its time is the
  // last sighting, often old), so it is not dropped and made news again at the next poll.
  const devices = items.filter((i) => i.kind === 'devices');
  const rest = items
    .filter((i) => i.kind !== 'devices' && i.at >= oldest)
    .sort(order)
    .slice(0, NOTIFICATION_MAX_ITEMS - devices.length);
  return [...devices, ...rest].sort(order);
}

function item(
  kind: NotificationKind,
  count: number,
  at: number,
  read: boolean,
  ref?: string,
): NotificationItem {
  // Built field by field and checked again by the one reader (no other key can reach the file).
  const built = readNotificationItem({
    id: notificationId(kind, ref),
    kind,
    ...(ref === undefined ? {} : { ref }),
    count: Math.min(Math.max(1, count), NOTIFICATION_MAX_COUNT),
    at,
    read,
  });
  if (built === undefined) throw new Error('invalid notification');
  return built;
}

export function createNotificationStore(
  persistence: NotificationPersistence,
  options: { readonly now: () => number },
): NotificationStore {
  const now = (): number => Math.floor(options.now());
  let queue: Promise<unknown> = Promise.resolve();
  /** Records started now (none was stored): written on the first observe, so the start time holds. */
  const fresh = new WeakSet<NotificationRecord>();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  };

  const load = async (): Promise<NotificationRecord> => {
    let raw: unknown;
    try {
      raw = await persistence.read();
    } catch {
      raw = undefined;
    }
    // No record (or an unreadable one): start now, so history from before is never backfilled.
    const found = readNotificationRecord(raw);
    if (found !== undefined) return found;
    const started: NotificationRecord = { v: 1, cursor: now(), items: [], seen: [] };
    fresh.add(started);
    return started;
  };
  const save = async (
    cursor: number,
    items: readonly NotificationItem[],
    seen: readonly string[],
    asks: readonly string[] | undefined,
  ): Promise<void> => {
    const record: NotificationRecord = {
      v: 1,
      cursor,
      items: kept(items, now()),
      seen,
      ...(asks === undefined ? {} : { asks }),
    };
    await persistence.write(record);
  };

  return Object.freeze<NotificationStore>({
    list: () => serial(async () => kept((await load()).items, now())),
    since: () =>
      serial(async () => Math.max(0, (await load()).cursor - NOTIFICATION_INBOUND_OVERLAP_SECONDS)),
    observe: (signals) =>
      serial(async () => {
        const record = await load();
        const t = now();
        const byId = new Map(record.items.map((i) => [i.id, i]));
        const state = (
          kind: 'approvals' | 'update' | 'network' | 'devices',
          count: number | undefined,
        ) => {
          if (count === undefined) return;
          const before = byId.get(kind);
          if (count <= 0) {
            byId.delete(kind);
            return;
          }
          if (before === undefined) byId.set(kind, item(kind, count, t, false));
          // More of the same (another approval waiting) is news again; fewer or the same is not.
          else if (count > before.count) byId.set(kind, item(kind, count, t, false));
          else if (count < before.count) byId.set(kind, item(kind, count, before.at, before.read));
        };
        const approvals = signals.approvals;
        state('approvals', whole(approvals) ? approvals : undefined);
        state('update', signals.update === undefined ? undefined : Number(signals.update));
        state(
          'network',
          signals.networkDown === undefined ? undefined : signals.networkDown ? 1 : 0,
        );
        state(
          'devices',
          signals.otherComputer === undefined ? undefined : signals.otherComputer ? 1 : 0,
        );
        // DEVICES-INTERIM-2: the devices item's time is the last sighting, when one is given.
        const lastSeen = signals.otherComputerSeenAt;
        const devices = byId.get('devices');
        if (devices !== undefined && whole(lastSeen) && lastSeen <= t && lastSeen !== devices.at) {
          byId.set('devices', item('devices', devices.count, lastSeen, devices.read));
        }
        const starting = fresh.has(record);
        const windowStart = record.cursor - NOTIFICATION_INBOUND_OVERLAP_SECONDS;
        const seen = new Set(record.seen);
        const equal = new Map<string, number>();
        for (const e of [...(signals.inbound ?? [])].sort((a, b) => a.at - b.at)) {
          if (!REF.test(e.contactId) || !whole(e.at) || e.at < windowStart) continue;
          if (e.kind !== 'message' && e.kind !== 'file') continue;
          // The event's identity: kind, person, time and its index among equal ones in this read
          // (the read returns every event of the window, so the index is stable across reads).
          const base = `${e.kind === 'file' ? 'f' : 'm'}${e.contactId}:${String(e.at)}`;
          const n = equal.get(base) ?? 0;
          equal.set(base, n + 1);
          const key = `${base}:${String(n)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          // The first read of a new store only notes what is already there (no backfill).
          if (starting && e.at <= record.cursor) continue;
          const kind: NotificationKind = e.kind === 'file' ? 'files' : 'messages';
          const id = notificationId(kind, e.contactId);
          const before = byId.get(id);
          const count = before === undefined || before.read ? 1 : before.count + 1;
          const at = Math.max(e.at, before?.at ?? 0);
          byId.set(id, item(kind, count, at, false, e.contactId));
        }
        // AGREE-NOTIFY: the asks (see NotificationAsk). The first look only notes.
        let askKeys = record.asks;
        if (signals.asks !== undefined) {
          const noting = askKeys === undefined;
          const told = new Set(askKeys ?? []);
          const added: string[] = [];
          const note = (key: string): boolean => {
            if (told.has(key)) return false;
            told.add(key);
            added.push(key);
            return !noting;
          };
          const LETTER = { open: 'o', agreed: 'a', declined: 'd', withdrawn: 'w' } as const;
          for (const a of signals.asks) {
            if (!plainObject(a) || !REF.test(a.contactId) || !ASK_ID.test(a.askId)) continue;
            if (!Object.hasOwn(LETTER, a.state)) continue;
            const letter = LETTER[a.state];
            // Told only for an ask the confirmer was told about (noted counts).
            if (a.state === 'withdrawn' && !told.has(`o:${a.askId}`)) continue;
            if (!note(`${letter}:${a.askId}`)) continue;
            if (a.state === 'open' && a.shown === false) continue;
            const kind: NotificationKind = a.state === 'open' ? 'confirm' : a.state;
            // Wave B audit F3: every ask kind is coalesced per contact over the window, so a
            // contact cycling ask and withdraw raises one alert per 10 minutes, not one per pass.
            // Wave B audit F4 (accepted as designed): an item read and then counted again inside
            // the window keeps its time, so it is unread with no new alert. Nothing commits
            // without the presence sheet, so a quieter re-count is the safe side.
            const id = notificationId(kind, a.contactId);
            const before = byId.get(id);
            const inWindow =
              before !== undefined && t - before.at < NOTIFICATION_CONFIRM_COALESCE_SECONDS;
            const count = before === undefined || before.read ? 1 : before.count + 1;
            byId.set(id, item(kind, count, inWindow ? before.at : t, false, a.contactId));
          }
          if (noting || added.length > 0) {
            askKeys = trimAskKeys([...(askKeys ?? []), ...added], liveAskKeys(signals.asks));
          }
        }
        const until = signals.scannedUntil;
        const cursor = whole(until) && until > record.cursor ? until : record.cursor;
        const keepFrom = cursor - NOTIFICATION_INBOUND_OVERLAP_SECONDS;
        const nextSeen = [...seen]
          .filter((k) => seenAt(k) >= keepFrom)
          .sort((a, b) => seenAt(a) - seenAt(b) || (a < b ? -1 : a > b ? 1 : 0))
          .slice(-MAX_SEEN);
        const items = kept([...byId.values()], t);
        // Nothing changed (the usual poll): no write.
        const same =
          !starting &&
          cursor === record.cursor &&
          askKeys === record.asks &&
          JSON.stringify(nextSeen) === JSON.stringify(record.seen) &&
          JSON.stringify(items) === JSON.stringify(kept(record.items, t));
        if (!same) await save(cursor, items, nextSeen, askKeys);
      }),
    markRead: (id) =>
      serial(async () => {
        if (!isNotificationId(id)) return false;
        const record = await load();
        const items = kept(record.items, now());
        const found = items.find((i) => i.id === id);
        if (found === undefined) return false;
        if (!found.read) {
          await save(
            record.cursor,
            items.map((i) => (i.id === id ? item(i.kind, i.count, i.at, true, i.ref) : i)),
            record.seen,
            record.asks,
          );
        }
        return true;
      }),
    markAllRead: () =>
      serial(async () => {
        const record = await load();
        if (record.items.every((i) => i.read)) return;
        await save(
          record.cursor,
          record.items.map((i) => (i.read ? i : item(i.kind, i.count, i.at, true, i.ref))),
          record.seen,
          record.asks,
        );
      }),
  });
}
