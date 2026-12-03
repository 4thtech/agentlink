// AGREE-NOTIFY (S2; D-160; 08 §1 "Ask to confirm" Notifications; 04 §3.4.2; I-5, I-7): which statement
// asks the notification store should hear about, read from the core's own ask states. Read only:
// nothing here signs, answers, records or marks anything, and no MCP tool reaches it (I-4).
//
// - Confirmer side: the open offers (core `openOffers`) whose `askState` is a confirmer's `open` ask,
//   per contact in the core's order; the first ASKS_SHOWN_PER_CONTACT are `shown`, the rest are
//   handed as not shown (noted, never told; 04 §3.4 "Caps"). An ask the asker withdrew after it was
//   seen comes from the same contact's outgoing-offer pass below (`withdrawn`, confirmer side).
// - Asker side: each active contact's own outgoing offers. `declined` as is. `recorded` becomes
//   `agreed` only once the record shows the confirmer's ACCEPTED receipt (the receipt lookup; "Agreed"
//   only after the receipt, 04 §3.4.2); an ask already found agreed is not looked up again.
// - Only the contact's ID, the offer's envelope ID and a fixed state leave here: never the terms,
//   the statement, a name or any other field of what the core answered.
// - Every read fails closed for its part (left out this time, never thrown); nothing here logs.
// - createAskGatherer runs the pass at most once per ASK_GATHER_EVERY_SECONDS per ID (the desktop
//   host asks every few seconds); in between it answers undefined and the store keeps its items.
import type { NotificationAsk } from './notifications.js';

/** 04 §3.4 "Caps": at most this many unanswered asks per contact are shown with Confirm. */
export const ASKS_SHOWN_PER_CONTACT = 5;
/** The pass runs at most this often per ID. */
export const ASK_GATHER_EVERY_SECONDS = 30;
/** The pass reads at most this many offers per negotiation and per contact and direction (cost). */
const OFFERS_PER_NEGOTIATION = 2;
const OFFERS_PER_CONTACT = 20;

/** The core's ask state as far as notifications read it (core terms-flow `AskState`). */
export interface AskStateView {
  readonly side: 'asker' | 'confirmer';
  readonly state: string;
  readonly contactId: string;
}

/** What the gatherer reads from the open ID's core (all read only). */
export interface AskSource {
  /** Received offers waiting for an answer, in the core's order (core terms `openOffers`). */
  openOffers(): Promise<readonly { readonly envelopeId: string; readonly contactId: string }[]>;
  /** The active, paired contacts' IDs. */
  contacts(): Promise<readonly string[]>;
  /** The envelope IDs of this ID's own offers to that contact (core terms `negotiations`). */
  outgoingOffers(contactId: string): Promise<readonly string[]>;
  /** Received offers from that contact, for a withdraw seen on the confirmer side. */
  incomingOffers?(contactId: string): Promise<readonly string[]>;
  /** The ask state of an offer envelope; undefined when it is not a statement ask. */
  askState(envelopeId: string): Promise<AskStateView | undefined>;
  /** True once the record of this own offer shows the confirmer's ACCEPTED receipt. */
  receiptAccepted(envelopeId: string): Promise<boolean>;
}

const REF = /^0x[0-9a-f]{40}$/;
const ASK_ID = /^[A-Za-z0-9_-]{16,64}$/;

async function safe<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch {
    return fallback;
  }
}

/**
 * One pass: the asks to hand the store (see the header). `agreed` holds the envelope IDs already
 * found agreed (kept by the caller across passes), so their receipts are not read again.
 */
export async function gatherAsks(
  source: AskSource,
  agreed: Set<string>,
): Promise<NotificationAsk[]> {
  const out: NotificationAsk[] = [];
  const push = (
    contactId: string,
    askId: string,
    state: NotificationAsk['state'],
    shown?: boolean,
  ) => {
    if (!REF.test(contactId) || !ASK_ID.test(askId)) return;
    out.push(
      Object.freeze({
        contactId,
        askId,
        state,
        ...(shown === undefined ? {} : { shown }),
      }),
    );
  };

  // Confirmer side: open asks, the first five per contact shown.
  const offers = await safe(() => source.openOffers(), []);
  const shownPer = new Map<string, number>();
  for (const offer of offers) {
    const state = await safe(() => source.askState(offer.envelopeId), undefined);
    if (state?.side !== 'confirmer' || state.state !== 'open') continue;
    const n = shownPer.get(state.contactId) ?? 0;
    shownPer.set(state.contactId, n + 1);
    push(state.contactId, offer.envelopeId, 'open', n < ASKS_SHOWN_PER_CONTACT);
  }

  // Asker side (and a withdraw on the confirmer side): per active contact.
  const contacts = await safe(() => source.contacts(), []);
  for (const contactId of contacts) {
    const own = await safe(() => source.outgoingOffers(contactId), []);
    for (const envelopeId of own) {
      if (agreed.has(envelopeId)) {
        push(contactId, envelopeId, 'agreed');
        continue;
      }
      const state = await safe(() => source.askState(envelopeId), undefined);
      if (state?.side !== 'asker') continue;
      if (state.state === 'declined') push(state.contactId, envelopeId, 'declined');
      else if (state.state === 'recorded') {
        // "Agreed" only once the confirmer's ACCEPTED receipt is known on the record.
        if (await safe(() => source.receiptAccepted(envelopeId), false)) {
          agreed.add(envelopeId);
          push(state.contactId, envelopeId, 'agreed');
        }
      }
    }
    if (source.incomingOffers === undefined) continue;
    const theirs = await safe(() => source.incomingOffers?.(contactId) ?? Promise.resolve([]), []);
    for (const envelopeId of theirs) {
      const state = await safe(() => source.askState(envelopeId), undefined);
      if (state?.side === 'confirmer' && state.state === 'withdrawn') {
        push(state.contactId, envelopeId, 'withdrawn');
      }
    }
  }
  return out;
}

/**
 * A throttled pass for one ID: undefined when the last pass was less than
 * ASK_GATHER_EVERY_SECONDS ago (the store then keeps its items as they are).
 */
export function createAskGatherer(
  source: AskSource,
  options: { readonly now: () => number },
): () => Promise<NotificationAsk[] | undefined> {
  const agreed = new Set<string>();
  let last: number | undefined;
  return async () => {
    const t = options.now();
    if (last !== undefined && t >= last && t - last < ASK_GATHER_EVERY_SECONDS) return undefined;
    last = t;
    return gatherAsks(source, agreed);
  };
}

/** The core's read API the source below uses (a part of AgentLinkClient). */
export interface AskCoreClient {
  readonly contacts: {
    list(): Promise<
      readonly { readonly id: string; readonly status: string; readonly pairing?: string }[]
    >;
  };
  readonly terms: {
    openOffers(): Promise<readonly { readonly envelopeId: string; readonly contactId: string }[]>;
    negotiations(contactId: string): Promise<
      readonly {
        readonly items: readonly {
          readonly envelopeId: string;
          readonly direction: 'in' | 'out';
          readonly type: string;
        }[];
      }[]
    >;
    askState(envelopeId: string): Promise<AskStateView | undefined>;
  };
  getProof(input: {
    readonly envelopeId: string;
  }): Promise<
    | { readonly direction: string; readonly receipts: readonly { readonly type: string }[] }
    | undefined
  >;
}

/** The AskSource over the open ID's core client. */
export function askSourceOf(client: AskCoreClient): AskSource {
  const offers = async (contactId: string, direction: 'in' | 'out'): Promise<string[]> => {
    const out: string[] = [];
    for (const n of await client.terms.negotiations(contactId)) {
      // The newest offers of each negotiation only (an older version is `changed`, never told).
      const mine = n.items.filter((i) => i.type === 'offer' && i.direction === direction);
      out.push(...mine.slice(-OFFERS_PER_NEGOTIATION).map((i) => i.envelopeId));
    }
    return out.slice(-OFFERS_PER_CONTACT);
  };
  return Object.freeze<AskSource>({
    openOffers: () => client.terms.openOffers(),
    contacts: async () =>
      (await client.contacts.list())
        .filter((c) => c.status === 'active' && (c.pairing ?? 'complete') === 'complete')
        .map((c) => c.id),
    outgoingOffers: (contactId) => offers(contactId, 'out'),
    incomingOffers: (contactId) => offers(contactId, 'in'),
    askState: async (envelopeId) => {
      const s = await client.terms.askState(envelopeId);
      return s === undefined ? undefined : { side: s.side, state: s.state, contactId: s.contactId };
    },
    receiptAccepted: async (envelopeId) => {
      const proof = await client.getProof({ envelopeId });
      return (
        proof !== undefined &&
        proof.direction === 'sent' &&
        proof.receipts.some((r) => r.type === 'ACCEPTED')
      );
    },
  });
}
