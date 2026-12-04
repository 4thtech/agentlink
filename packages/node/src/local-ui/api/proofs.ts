// M1-11c-a4: the Proofs and credits page's API (08 §1; 11 §5, §6.2; D-118; I-4, I-5, I-7).
//
// Two read routes, both `presence: false`, both through the read-only client view (context.ts):
// - `GET /api/ui/proofs?limit=&cursor=`: the stored proofs, newest first, paged by core.
// - `GET /api/ui/proofs/credits`: proofs left and the dollar balance over every proof network.
//
// Only what the default view shows leaves (UX north star; DESIGN-ADJ-1 PR-1, X-6): a proof row is
// its direction, one fixed display state and its time; credits are proofs left, a dollar balance,
// the price of one proof and two flags. Proofs left and the price come from each network's own
// on-chain quote (CHIADO-ON: 0.001 xDAI on Gnosis Chiado, $0.10 on Base Sepolia), never a fixed
// price: proofs left is the sum, per network and token, of its credits over its price, rounded
// down; `pricePerProof` is the price on the network that pays next (the cheapest one with a proof
// left, 07 §6.3; with none, the starting network's, where new users start, D-160 (12)). Never
// a record, envelope or agent ID, a network, a token or an address (those stay in Advanced), and
// never an error's text (it could name a path or an RPC URL, 07 §6.1). A row core gives with a
// status or time this file does not know is left out, so nothing free-form reaches the page. The
// cursor is core's own opaque value, passed back unchanged.
//
// Free test credits (PROOF-ADD-OWN-a, for the 0.5.22 credits card's "Get free test credits"):
// `POST /api/ui/proofs/free-credits` is the mark kind (session, CSRF, Origin, fetch metadata, no query,
// input, presence header or body). It makes the same claim the AI's first proof makes (D-120 (3),
// M1-36i; AGREE-CREDITS): testnets only, once per agent and vault, the faucet's own per-IP and per-ID
// limits; it moves none of the owner's money. One test network is asked: the owner's preferred one,
// else the starting one, else the first that offers free credits. Answers 200 `{freeCredits:
// 'added' | 'paused'}`, else a fixed code; never a chain, an address or an error's text.
//
// M1-11c-a4c (D-122, D-123; 12 §4.1, §4.4; 11 §5.6; 04 §2.5): Add credits by QR and Withdraw credits.
// - `GET /api/ui/proofs/top-up` (no presence): per network one fixed word. On the Gnosis test
//   network (Chiado, the one top-up network for now) also the agent's address, for the QR code and
//   the copy button the owner opens (the only route that returns it: funds are sent there), what
//   arrived, what can become credits and the credits that can be withdrawn, in dollars and base
//   units; and, from the chain's quote (CHIADO-ON), `pricePerProof`, `minimum` (the least that
//   becomes credits at once), `reserve` (kept in the account for later network fees) and
//   `suggestedAmounts` (what to send for 10, 50 and 100 proofs, reserve included). Base Sepolia is
//   "coming soon"; a mainnet or unknown chain is left out.
// - `POST /api/ui/proofs/top-up` and `POST /api/ui/proofs/withdraw` are owner operations
//   (`presence: true`: the central presence gate runs first). Each checks its input against a fresh
//   read (the network, the exact amount the page showed and the owner confirmed), signs exactly one
//   `credits.deposit` or `credits.withdraw` with the owner key, and hands it to core, which verifies
//   it again and sends the agent's own `deposit` or `withdraw`. A withdrawal always goes to the
//   agent's own account (the recipient grant is a later card, IR-M1-4c-b-1 M-1). Bad input signs
//   nothing, and the gate answers 409 `refused`.
//
// M3-4b-t-T4-c (12 §4.1; 07 §7; 04 §2.5, §2.5.1; I-3, I-4, I-7): Base test USDC, one tap.
// - While core lists Base Sepolia as `gasless` (the chain package's kill switch lets it through),
//   the read gives `{network: 'base-test', method: 'sponsored'}` (AgentLink pays the network cost)
//   with the address, what arrived, what one tap adds (`addable`: all that arrived, at most $50,
//   nothing below $5; owner question Q3, the recommended default, not decided), `belowMinimum`,
//   `stillNeeded`, `capped`, the bounds, the credits and `limitLeftThisHour`.
// - `POST /api/ui/proofs/top-up {network: 'base-test', amount}` signs one `credits.deposit`
//   `{chainId: 84532, token: 'USDC', amount}` for exactly the `addable` the page showed, and only
//   while a top-up is left this hour (else 429 before signing). Core verifies, records the nonce and
//   has the agent key sign; `done` only once the credits rose on chain. Answers are fixed words:
//   `{status: done | pending | rate_limited | unavailable | refused, code?, retryAfter?}`; a
//   refusal before signing is `{status: 'refused', code}` too (`amount_changed` when the amount is
//   not the `addable` shown, else `not_accepted`). The central presence gate answers any route that
//   signed nothing with 409 `{status: 'refused'}` (fail closed), so over HTTP those carry no code.
//
// PROOF-LIST-DETAIL (08 §1 Proofs; 07 §8; 04 §4; I-5, I-7): the list's detail and its two actions.
// - A list row also carries: `id`, the record ID's 32 bytes as base64url (an opaque handle for the
//   two paths below, never shown); `kind` (`message`, `file`, `agreement`) from the Record kind;
//   `contact` {id, name, selfDeclared?}, the owner's alias, or the contact's own name through the
//   name rule with `selfDeclared: true` (post-final L2; the page labels it "Not checked yet", I-5),
//   never text from a message or a file name;
//   `receipts` [{kind, at}] (delivered, opened, accepted); for an agreement its `version` and, with
//   no receipt yet, one fixed `receiptNote` from the ask's state; and one fixed `cost` word
//   (held, paid, not-charged; none for a proof a contact made). A failing contacts or ask read
//   leaves those fields out; the row stays.
// - `POST /api/ui/proofs/:id/verify` and `/export` are the mark kind (session, CSRF, Origin, fetch
//   metadata, no query, input or body; no presence): both have core build the default pack of one
//   own record (no content key, recipient or device receipt; 06 §2.4: no approval). Verify runs
//   the platform's 07 §8 verifier on it (`valid` only for a full pass; D-95). Export has the
//   platform write it as a new 0600 file into the rules' proofs folder (realpath, no link followed,
//   never overwriting). Answers are fixed: never the path, the pack, a reason or an error's text.
// Fixed answers: route-types.ts and below. Never an error's text, a key or a transaction hash.
import { CoreError, type CreditsView, type ProofListItem } from '@4thtech-io/core';
import {
  decodeBase64url,
  decodeHex0x,
  encodeBase64url,
  encodeHex,
  randomBytes,
  type JsonObject,
  type JsonValue,
} from '@4thtech-io/crypto';
import type { CreditsMoveResult, TopUpChain, TopUpView } from '@4thtech-io/core';
import { RECEIPT_TYPE_NAMES, type ReceiptTypeName } from '@4thtech-io/types';
import type { LocalUiContext } from '../context.js';
import {
  UI_INVALID_QUERY,
  UI_NOT_SET_UP,
  UI_UNAVAILABLE,
  type LocalUiMarkRoute,
  type LocalUiOwnerOperation,
  type LocalUiOwnerRoute,
  type LocalUiReadRoute,
  type LocalUiRequest,
  type LocalUiResult,
  type LocalUiRoute,
} from '../route-types.js';

/** The proof states the page draws (ui ProofBadge). */
export type ProofRowState = 'recording' | 'submitted' | 'recorded' | 'needs-credits' | 'failed';

const STATE: Readonly<Record<string, ProofRowState>> = Object.freeze({
  signed: 'recording',
  pending: 'submitted',
  needs_credits: 'needs-credits',
  failed: 'failed',
  conflict: 'failed',
  released: 'failed',
  recorded: 'recorded',
  announced: 'recorded',
  received: 'recorded',
});

const DEFAULT_LIMIT = 20;
const LIMIT = /^[1-9][0-9]{0,2}$/;
const MAX_LIMIT = 100;
/** Printable ASCII, as core's cursor; core parses it strictly. */
const CURSOR = /^[\x21-\x7e]{1,220}$/;
const QUERY_KEYS: ReadonlySet<string> = new Set(['limit', 'cursor']);

/** limit and cursor, each at most once and well formed; nothing else. */
function parseQuery(query: URLSearchParams): { limit: number; cursor?: string } | undefined {
  for (const key of query.keys()) {
    if (!QUERY_KEYS.has(key)) return undefined;
  }
  const limits = query.getAll('limit');
  const cursors = query.getAll('cursor');
  if (limits.length > 1 || cursors.length > 1) return undefined;
  let limit = DEFAULT_LIMIT;
  const rawLimit = limits[0];
  if (rawLimit !== undefined) {
    if (!LIMIT.test(rawLimit)) return undefined;
    limit = Number(rawLimit);
    if (limit > MAX_LIMIT) return undefined;
  }
  const cursor = cursors[0];
  if (cursor !== undefined && !CURSOR.test(cursor)) return undefined;
  return cursor === undefined ? { limit } : { limit, cursor };
}

// ---- PROOF-LIST-DETAIL ---------------------------------------------------------------------------

const RECORD_HEX = /^0x[0-9a-f]{64}$/;
/** 32 bytes as base64url without padding: 43 characters, the last one of 16. */
const PROOF_ID = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const CONTACT_ID = /^0x[0-9a-f]{40}$/;
const MAX_NAME_CHARS = 64;

/** Record kinds (05 §3.1) as the page's words: MESSAGE, FILE, OFFER and ACCEPT. */
const KIND: Readonly<Record<number, 'message' | 'file' | 'agreement'>> = Object.freeze({
  1: 'message',
  2: 'file',
  3: 'agreement',
  4: 'agreement',
});
/** Receipt types (05 §3.1): DELIVERED, OPENED, ACCEPTED. REJECTED is not a receipt line. */
const RECEIPT: Readonly<Record<number, 'delivered' | 'opened' | 'accepted'>> = Object.freeze({
  1: 'delivered',
  2: 'opened',
  3: 'accepted',
});
/**
 * The contact's receipts on my own record come from the chain (getProof, 05 §3.1 names), not from
 * the store, which holds only the receipts this agent signed. REJECTED is not a receipt line.
 */
const CHAIN_RECEIPT: Readonly<Record<string, 'delivered' | 'opened' | 'accepted'>> = Object.freeze(
  Object.fromEntries(
    (RECEIPT_TYPE_NAMES as readonly ReceiptTypeName[])
      .filter((name) => name !== 'REJECTED')
      .map((name) => [name, name.toLowerCase() as 'delivered' | 'opened' | 'accepted']),
  ),
);
/** How long one chain read of an own agreement's receipts may take. */
const RECEIPT_READ_MS = 3_000;
/** All such reads of one list page share this budget (they run one after another). */
export const PROOF_RECEIPTS_BUDGET_MS = 4_000;
/** What an own proof costs, by core status: reserved, charged, or nothing taken. */
const COST: Readonly<Record<string, 'held' | 'paid' | 'not-charged'>> = Object.freeze({
  signed: 'held',
  pending: 'held',
  recorded: 'paid',
  announced: 'paid',
  needs_credits: 'not-charged',
  failed: 'not-charged',
  conflict: 'not-charged',
  released: 'not-charged',
});
/** An agreement with no receipt yet: why, by the ask's state (D-160). */
const NOTE: Readonly<Record<string, 'asked' | 'waiting' | 'not-confirmed'>> = Object.freeze({
  waiting: 'asked',
  open: 'asked',
  confirmed_recording: 'waiting',
  confirmed_waiting_credits: 'waiting',
  declined: 'not-confirmed',
  withdrawn: 'not-confirmed',
  changed: 'not-confirmed',
  expired: 'not-confirmed',
  confirmed_no_proof: 'not-confirmed',
  confirmed_earlier_version: 'not-confirmed',
});

const fromTable = <T>(table: Readonly<Record<string | number, T>>, key: string | number) =>
  Object.hasOwn(table, key) ? table[key] : undefined;

/** The page's opaque handle of a record ID, or undefined for one that is not 32 bytes of hex. */
function proofIdOf(recordId: string): string | undefined {
  if (!RECORD_HEX.test(recordId)) return undefined;
  return encodeBase64url(decodeHex0x(recordId, { length: 32 }));
}

/** The record ID of a well-formed handle, or undefined. */
function recordIdOf(id: string | undefined): string | undefined {
  if (id === undefined || !PROOF_ID.test(id)) return undefined;
  try {
    const bytes = decodeBase64url(id);
    if (bytes.length !== 32) return undefined;
    const recordId = `0x${encodeHex(bytes)}`;
    return proofIdOf(recordId) === id ? recordId : undefined;
  } catch {
    return undefined;
  }
}

/** The contact names core shows, by contact ID (control characters out, bounded). */
type Names = ReadonlyMap<string, { readonly name: string; readonly selfDeclared: boolean }>;

function cleanName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = [...value]
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
    .join('')
    .trim()
    .slice(0, MAX_NAME_CHARS);
  return name === '' ? undefined : name;
}

async function contactNames(
  client: NonNullable<LocalUiContext['client']>,
  items: readonly ProofListItem[],
): Promise<Names> {
  if (!items.some((i) => typeof i.contactId === 'string')) return new Map();
  try {
    const names: Map<string, { name: string; selfDeclared: boolean }> = new Map();
    for (const view of await client.contacts.list()) {
      // The name the conversations show (core's display name: the owner's alias, else the contact's
      // own name through the name rule, restrictName; I-5), never raw. Post-final L2: a name the
      // owner did not give carries `selfDeclared`, so the page shows "Not checked yet" with it.
      const name = cleanName(view.display?.name);
      if (typeof view.id === 'string' && name !== undefined) {
        names.set(view.id, { name, selfDeclared: view.display?.nameSource !== 'owner' });
      }
    }
    return names;
  } catch {
    // Never the error's text; the rows stay without a contact.
    return new Map();
  }
}

/** An agreement's version and its receipt note from the ask's state (store read), or nothing. */
async function askOf(
  client: NonNullable<LocalUiContext['client']>,
  envelopeId: string,
): Promise<{ version?: number; note?: string }> {
  const asks = client.asks;
  if (asks === undefined) return {};
  try {
    const ask = await asks.state(envelopeId);
    if (ask === undefined) return {};
    const version =
      Number.isSafeInteger(ask.version) && ask.version >= 1 ? { version: ask.version } : {};
    const note = fromTable(NOTE, ask.state);
    return { ...version, ...(note === undefined ? {} : { note }) };
  } catch {
    return {};
  }
}

const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/**
 * The contact's receipts on my own recorded agreement, read from the chain through getProof
 * (bounded by the page's budget); empty when unknown. Only kinds and times leave.
 */
async function chainReceipts(
  client: NonNullable<LocalUiContext['client']>,
  envelopeId: string,
  budget: { readonly until: number },
): Promise<JsonObject[]> {
  const left = Math.min(RECEIPT_READ_MS, budget.until - Date.now());
  if (left <= 0) return [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const view = await Promise.race([
      client.getProof({ envelopeId }),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), left);
      }),
    ]);
    const receipts = (view as { receipts?: unknown } | undefined)?.receipts;
    if (!Array.isArray(receipts)) return [];
    const out: JsonObject[] = [];
    const seen = new Set<string>();
    for (const r of receipts as unknown[]) {
      if (typeof r !== 'object' || r === null) continue;
      const { type, at } = r as { type?: unknown; at?: unknown };
      if (typeof type !== 'string') continue;
      const word = fromTable(CHAIN_RECEIPT, type);
      if (word === undefined || seen.has(word)) continue;
      seen.add(word);
      const ms = typeof at === 'string' && ISO_SECONDS.test(at) ? Date.parse(at) : Number.NaN;
      out.push(
        Number.isFinite(ms) && ms >= 0 ? { kind: word, at: Math.floor(ms / 1000) } : { kind: word },
      );
    }
    return out;
  } catch {
    return [];
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function row(
  client: NonNullable<LocalUiContext['client']>,
  item: ProofListItem,
  names: Names,
  budget: { readonly until: number } = { until: 0 },
): Promise<JsonObject | undefined> {
  const state = Object.hasOwn(STATE, item.status) ? STATE[item.status] : undefined;
  if (state === undefined) return undefined;
  if (item.direction !== 'sent' && item.direction !== 'received') return undefined;
  if (!Number.isSafeInteger(item.createdAt) || item.createdAt < 0) return undefined;
  const out: Record<string, JsonValue> = {
    direction: item.direction,
    state,
    createdAt: item.createdAt,
  };
  const id = proofIdOf(item.recordId);
  if (id !== undefined) out.id = id;
  const kind = item.kind === undefined ? undefined : fromTable(KIND, item.kind);
  if (kind !== undefined) out.kind = kind;
  if (typeof item.contactId === 'string') {
    const known = names.get(item.contactId);
    if (known !== undefined) {
      const { name } = known;
      const mark = known.selfDeclared ? { selfDeclared: true } : {};
      out.contact = CONTACT_ID.test(item.contactId)
        ? { id: item.contactId, name, ...mark }
        : { name, ...mark };
    }
  }
  const receipts: JsonObject[] = [];
  for (const r of item.receipts ?? []) {
    const word = fromTable(RECEIPT, r.type);
    if (word === undefined) continue;
    receipts.push(
      Number.isSafeInteger(r.at) && r.at >= 0 ? { kind: word, at: r.at } : { kind: word },
    );
  }
  // My own recorded agreement: the confirmer's receipts are on the chain, not in the store.
  if (
    receipts.length === 0 &&
    kind === 'agreement' &&
    item.direction === 'sent' &&
    (item.status === 'recorded' || item.status === 'announced')
  ) {
    receipts.push(...(await chainReceipts(client, item.envelopeId, budget)));
  }
  if (receipts.length > 0) out.receipts = receipts;
  if (kind === 'agreement') {
    const ask = await askOf(client, item.envelopeId);
    if (ask.version !== undefined) out.version = ask.version;
    if (receipts.length === 0 && ask.note !== undefined) out.receiptNote = ask.note;
  }
  if (item.direction === 'sent') {
    const cost = fromTable(COST, item.status);
    if (cost !== undefined) out.cost = cost;
  }
  return out;
}

const PROOF_NOT_FOUND: LocalUiResult = Object.freeze({
  status: 404,
  body: Object.freeze({ error: 'not_found' }),
});
const PROOF_NOT_AVAILABLE: LocalUiResult = Object.freeze({
  status: 409,
  body: Object.freeze({ error: 'not_available' }),
});

/**
 * Core's default pack of one own record (no content key, recipient or device receipt), or a fixed
 * answer. Never the error's text.
 */
async function defaultPack(
  context: LocalUiContext,
  params: Readonly<Record<string, string>>,
): Promise<
  | { readonly recordId: string; readonly pack: Readonly<Record<string, unknown>> }
  | { readonly result: LocalUiResult }
> {
  const recordId = recordIdOf(params.id);
  if (recordId === undefined) return { result: PROOF_NOT_FOUND };
  const port = context.proofPacks;
  if (context.client === undefined || port === undefined) return { result: UI_NOT_SET_UP };
  try {
    const built = await port.exportPack(recordId);
    // A pending approval (never asked for here) or a refusal: nothing to check or save.
    if (built.status !== 'ok') return { result: PROOF_NOT_AVAILABLE };
    return { recordId: built.recordId, pack: built.pack };
  } catch {
    return { result: UI_UNAVAILABLE };
  }
}

async function verifyProof(
  context: LocalUiContext,
  params: Readonly<Record<string, string>>,
): Promise<LocalUiResult> {
  const built = await defaultPack(context, params);
  if ('result' in built) return built.result;
  const port = context.proofPacks;
  if (port === undefined) return UI_NOT_SET_UP;
  try {
    const check = await port.verify(built.pack);
    if (check.valid) {
      // D-95: only a full pass reads as valid; a record-only result is never one.
      return {
        status: 200,
        body: { status: 'ok', result: check.verdict === 'verified' ? 'valid' : 'record_only' },
      };
    }
    // The verifier could not reach the network, or could not read the pack: not a verdict.
    if (
      check.reason === 'chain_unavailable' ||
      check.reason === 'malformed_pack' ||
      check.reason === 'unsupported_pack' ||
      check.reason === 'pack_too_large'
    ) {
      return UI_UNAVAILABLE;
    }
    return { status: 200, body: { status: 'ok', result: 'invalid' } };
  } catch {
    return UI_UNAVAILABLE;
  }
}

async function exportProof(
  context: LocalUiContext,
  params: Readonly<Record<string, string>>,
): Promise<LocalUiResult> {
  const built = await defaultPack(context, params);
  if ('result' in built) return built.result;
  const port = context.proofPacks;
  if (port === undefined) return UI_NOT_SET_UP;
  try {
    const json = `${JSON.stringify(built.pack, null, 2)}\n`;
    const saved = await port.savePack(built.recordId, json);
    // Never the saved path: the page names the folder in fixed words.
    return saved.ok ? { status: 200, body: { status: 'ok', saved: true } } : UI_UNAVAILABLE;
  } catch {
    return UI_UNAVAILABLE;
  }
}

async function listProofs(
  context: LocalUiContext,
  request: LocalUiRequest,
): Promise<LocalUiResult> {
  const client = context.client;
  if (client === undefined) return UI_NOT_SET_UP;
  const query = parseQuery(request.query);
  if (query === undefined) return UI_INVALID_QUERY;
  try {
    const page = await client.proofs.list(query);
    const names = await contactNames(client, page.items);
    const items: JsonObject[] = [];
    const budget = { until: Date.now() + PROOF_RECEIPTS_BUDGET_MS };
    for (const item of page.items) {
      const r = await row(client, item, names, budget);
      if (r !== undefined) items.push(r);
    }
    const next = page.nextCursor;
    return {
      status: 200,
      body: {
        status: 'ok',
        items,
        ...(typeof next === 'string' && CURSOR.test(next) ? { nextCursor: next } : {}),
      },
    };
  } catch (error) {
    // Never the error's text: it could name a path.
    if (error instanceof CoreError && error.code === 'page_query_invalid') return UI_INVALID_QUERY;
    return UI_UNAVAILABLE;
  }
}

const USD = /^(0|[1-9][0-9]{0,30})(?:\.([0-9]{1,18}))?$/;

/** A core USD amount in micro-dollars, rounded down; undefined when malformed. */
function usdMicros(value: string | null): bigint | undefined {
  if (value === null) return undefined;
  const m = USD.exec(value);
  if (m === null) return undefined;
  const frac = ((m[2] ?? '') + '000000').slice(0, 6);
  return BigInt(m[1] as string) * 1_000_000n + BigInt(frac);
}

/** `$4.80`: whole dollars and cents, rounded down; a sub-cent amount keeps its digits (`$0.004`). */
function dollars(micros: bigint): string {
  if (micros > 0n && micros < 10_000n) return subCent(micros);
  const cents = micros / 10_000n;
  return `$${(cents / 100n).toString()}.${(cents % 100n).toString().padStart(2, '0')}`;
}

/** `$0.004`: below a cent, down to the micro-dollar, so a real amount never shows as `$0.00`. */
function subCent(micros: bigint): string {
  return `$0.${micros.toString().padStart(6, '0').replace(/0+$/, '')}`;
}

/**
 * A price: `$0.10` in whole cents, or down to the micro-dollar below a cent's precision (`$0.001`),
 * so a sub-cent price never shows as `$0.00`.
 */
function price(micros: bigint): string {
  if (micros % 10_000n === 0n) return dollars(micros);
  const frac = (micros % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, '');
  return `$${(micros / 1_000_000n).toString()}.${frac.padEnd(2, '0')}`;
}

const UNITS = /^(0|[1-9][0-9]{0,77})$/;

/** A core proof price as base units and micro-dollars, or undefined when absent or malformed. */
function proofPriceOf(value: unknown): { units: bigint; micros: bigint } | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { amount, usd } = value as { amount?: unknown; usd?: unknown };
  if (typeof amount !== 'string' || !UNITS.test(amount) || typeof usd !== 'string') {
    return undefined;
  }
  const micros = usdMicros(usd);
  const units = BigInt(amount);
  return micros === undefined || micros === 0n || units === 0n ? undefined : { units, micros };
}

function creditsBody(view: CreditsView): JsonObject | undefined {
  if (view.status !== 'ok' || view.chains.length === 0) return undefined;
  let total = 0n;
  let left = 0n;
  let partial = false;
  let read = 0;
  /** The price on a network with a proof left; on the starting network; on any network. */
  let funded: bigint | undefined;
  /** The owner's default network, when it holds a proof's worth: it is charged first (07 §6.3). */
  let preferred: bigint | undefined;
  let starting: bigint | undefined;
  let any: bigint | undefined;
  const lower = (a: bigint | undefined, b: bigint): bigint => (a === undefined || b < a ? b : a);
  for (const chain of view.chains) {
    if (!chain.available) {
      partial = true;
      continue;
    }
    read += 1;
    for (const credit of chain.credits) {
      const micros = usdMicros(credit.usd);
      const units =
        typeof credit.amount === 'string' && UNITS.test(credit.amount)
          ? BigInt(credit.amount)
          : undefined;
      if (micros === undefined || units === undefined) {
        partial = true;
        continue;
      }
      total += micros;
      const each = proofPriceOf(credit.proofPrice);
      if (each === undefined) {
        // No price read for this network just now: its proofs are not counted.
        partial = true;
        continue;
      }
      const here = units / each.units;
      left += here;
      any = lower(any, each.micros);
      if (chain.starting === true) starting = lower(starting, each.micros);
      if (here > 0n) funded = lower(funded, each.micros);
      if (here > 0n && chain.preferred === true) preferred = lower(preferred, each.micros);
    }
  }
  if (read === 0) return undefined;
  const shown = preferred ?? funded ?? starting ?? any;
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  // Never a made-up price: with none read from any network the balance still shows, marked partial.
  if (shown === undefined) {
    return {
      status: 'ok',
      proofsLeft: Number(left > max ? max : left),
      balance: dollars(total),
      test: view.chains.every((c) => c.testnet),
      partial: true,
    };
  }
  return {
    status: 'ok',
    proofsLeft: Number(left > max ? max : left),
    balance: dollars(total),
    pricePerProof: price(shown),
    // The same value under the name the page read before CHIADO-ON.
    price: price(shown),
    test: view.chains.every((c) => c.testnet),
    partial,
  };
}

async function readCredits(context: LocalUiContext): Promise<LocalUiResult> {
  const client = context.client;
  if (client === undefined) return UI_NOT_SET_UP;
  try {
    const body = creditsBody(await client.proofs.creditsBalance());
    return body === undefined ? UI_UNAVAILABLE : { status: 200, body };
  } catch {
    // Never the error's text: it could name an RPC URL (07 §6.1).
    return UI_UNAVAILABLE;
  }
}

// ---- Add credits and Withdraw credits (M1-11c-a4c) ----------------------------------------------

/** The networks the page names, by chain ID: a fixed word, and its plain name for the review. */
const NETWORKS: Readonly<Record<number, { readonly word: string; readonly name: string }>> =
  Object.freeze({
    10200: Object.freeze({ word: 'gnosis-test', name: 'Gnosis test network' }),
    84532: Object.freeze({ word: 'base-test', name: 'Base test network' }),
  });
/** The one network where funds sent to the agent's address become credits (D-123). */
const ADDRESS_NETWORK = 10200;
/** M3-4b-t-T4-c: the network where test USDC becomes credits by the gasless top-up. */
const USDC_NETWORK = 84532;
const EVM_ADDRESS = /^0x[0-9a-f]{40}$/;
/** The suggested top-ups, in proofs (`suggestedAmounts`); each also keeps the reserve. */
const SUGGESTED_PROOFS: readonly number[] = Object.freeze([10, 50, 100]);
/** A credits move's lifetime: confirmed on the page and sent at once (L(op) = 600 s). */
const MOVE_LIFETIME_S = 600;

type Ready = Extract<TopUpChain, { method: 'address'; available: true }>;
type UsdcReady = Extract<TopUpChain, { method: 'gasless'; available: true }>;

const networkOf = (chainId: number) =>
  Object.hasOwn(NETWORKS, chainId) ? NETWORKS[chainId] : undefined;

/** `{usd: '$4.99', amount}` from a core amount, or undefined when malformed. */
function moneyOf(value: unknown): { usd: string; amount: string } | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { amount, usd } = value as { amount?: unknown; usd?: unknown };
  if (typeof amount !== 'string' || !UNITS.test(amount) || typeof usd !== 'string') {
    return undefined;
  }
  const micros = usdMicros(usd);
  return micros === undefined ? undefined : { usd: dollars(micros), amount };
}

/** Like `moneyOf`, for a price or minimum: sub-cent precision kept (`$0.001`), never zero. */
function priceOf(value: unknown): { usd: string; amount: string; micros: bigint } | undefined {
  const parsed = proofPriceOf(value);
  if (parsed === undefined) return undefined;
  return { usd: price(parsed.micros), amount: parsed.units.toString(), micros: parsed.micros };
}

/**
 * What to send for n proofs, reserve included: n proofs at the chain price (at least the minimum)
 * plus the reserve, in base units and dollars (the network's coin is a US-dollar coin, D-46).
 */
function suggestions(
  each: { units: bigint; micros: bigint },
  minimum: { units: bigint; micros: bigint },
  reserve: { units: bigint; micros: bigint },
): JsonObject[] {
  return SUGGESTED_PROOFS.map((proofs) => {
    const n = BigInt(proofs);
    const base = each.units * n >= minimum.units ? each : minimum;
    const times = base === each ? n : 1n;
    return {
      proofs,
      usd: price(base.micros * times + reserve.micros),
      amount: (base.units * times + reserve.units).toString(),
    };
  });
}

/** M3-4b-t-T4-c: the Base test USDC entry (`sponsored`), or undefined when malformed. */
function usdcEntry(chain: UsdcReady, word: string, address: string): JsonObject | undefined {
  const received = moneyOf(chain.received);
  const addable = moneyOf(chain.addable);
  const stillNeeded = moneyOf(chain.shortfall);
  const minimum = moneyOf(chain.minimum);
  const maximum = moneyOf(chain.maximum);
  const credits = moneyOf(chain.credits);
  const left: unknown = chain.limitLeftThisHour;
  if (
    received === undefined ||
    addable === undefined ||
    stillNeeded === undefined ||
    minimum === undefined ||
    maximum === undefined ||
    credits === undefined ||
    typeof chain.belowMinimum !== 'boolean' ||
    typeof left !== 'number' ||
    !Number.isSafeInteger(left) ||
    left < 0
  ) {
    return undefined;
  }
  return {
    network: word,
    method: 'sponsored',
    available: true,
    address,
    received: received.usd,
    addable,
    belowMinimum: chain.belowMinimum,
    stillNeeded,
    capped: BigInt(received.amount) > BigInt(maximum.amount),
    minimum,
    maximum,
    credits,
    limitLeftThisHour: left,
  };
}

/** One network as the page gets it, or undefined (left out). */
function networkEntry(chain: TopUpChain, address: string): JsonObject | undefined {
  const network = networkOf(chain.chainId);
  if (network === undefined) return undefined;
  if (chain.method === 'coming_soon') return { network: network.word, method: 'coming_soon' };
  if (chain.method === 'gasless') {
    if (chain.chainId !== USDC_NETWORK || !EVM_ADDRESS.test(address)) return undefined;
    if (chain.available !== true) {
      return { network: network.word, method: 'sponsored', available: false, address };
    }
    return usdcEntry(chain, network.word, address);
  }
  if (chain.method !== 'address' || chain.chainId !== ADDRESS_NETWORK) return undefined;
  if (!EVM_ADDRESS.test(address)) return undefined;
  if (chain.available !== true) {
    return { network: network.word, method: 'address', available: false, address };
  }
  const received = moneyOf(chain.received);
  const addable = moneyOf(chain.addable);
  const credits = moneyOf(chain.credits);
  const each = priceOf(chain.pricePerProof);
  const minimum = priceOf(chain.minimum);
  const reserve = moneyOf(chain.reserve);
  if (
    received === undefined ||
    addable === undefined ||
    credits === undefined ||
    each === undefined ||
    minimum === undefined ||
    reserve === undefined
  ) {
    return undefined;
  }
  const reserveMicros = usdMicros((chain.reserve as { usd: string }).usd) as bigint;
  return {
    network: network.word,
    method: 'address',
    available: true,
    address,
    received: received.usd,
    addable,
    credits,
    pricePerProof: { usd: each.usd, amount: each.amount },
    minimum: { usd: minimum.usd, amount: minimum.amount },
    reserve,
    suggestedAmounts: suggestions(
      { units: BigInt(each.amount), micros: each.micros },
      { units: BigInt(minimum.amount), micros: minimum.micros },
      { units: BigInt(reserve.amount), micros: reserveMicros },
    ),
  };
}

async function readTopUpView(
  context: LocalUiContext,
): Promise<{ view: Extract<TopUpView, { status: 'ok' }> } | { result: LocalUiResult }> {
  const client = context.client;
  if (client === undefined) return { result: UI_NOT_SET_UP };
  try {
    const view = await client.proofs.topUp();
    return view.status === 'ok' ? { view } : { result: UI_UNAVAILABLE };
  } catch {
    // Never the error's text: it could name an RPC URL (07 §6.1).
    return { result: UI_UNAVAILABLE };
  }
}

async function topUpRead(context: LocalUiContext): Promise<LocalUiResult> {
  const read = await readTopUpView(context);
  if ('result' in read) return read.result;
  const networks: JsonObject[] = [];
  for (const chain of read.view.chains) {
    const entry = networkEntry(chain, read.view.agentId);
    if (entry !== undefined) networks.push(entry);
  }
  return { status: 200, body: { status: 'ok', networks } };
}

/**
 * A move's input: exactly `{network, amount}` on the address network (or, for a deposit, the USDC
 * network, M3-4b-t-T4-c), else undefined.
 */
function moveInput(
  input: JsonValue | undefined,
  kind: 'deposit' | 'withdraw',
): { chainId: number; amount: string } | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return undefined;
  const keys = Object.keys(input).sort();
  if (keys.length !== 2 || keys[0] !== 'amount' || keys[1] !== 'network') return undefined;
  const { network, amount } = input as { network: unknown; amount: unknown };
  const chainId =
    network === networkOf(ADDRESS_NETWORK)?.word
      ? ADDRESS_NETWORK
      : kind === 'deposit' && network === networkOf(USDC_NETWORK)?.word
        ? USDC_NETWORK
        : undefined;
  if (chainId === undefined) return undefined;
  if (typeof amount !== 'string' || !UNITS.test(amount) || amount === '0') return undefined;
  return { chainId, amount };
}

const MOVE_REFUSED: LocalUiResult = Object.freeze({
  status: 409,
  body: Object.freeze({ error: 'refused' }),
});

/** Core's outcome as a fixed answer. */
function moveAnswer(result: CreditsMoveResult): LocalUiResult {
  switch (result.status) {
    case 'done':
      return { status: 200, body: { status: 'done' } };
    case 'pending':
      return { status: 202, body: { status: 'pending' } };
    case 'refused':
      return result.reason === 'amount_unavailable'
        ? { status: 409, body: { error: 'amount_changed' } }
        : MOVE_REFUSED;
    case 'failed':
      if (result.reason === 'no_funds_for_fee') {
        return { status: 502, body: { error: 'no_funds_for_fee' } };
      }
      return result.reason === 'reverted'
        ? { status: 502, body: { error: 'failed' } }
        : UI_UNAVAILABLE;
    default:
      return MOVE_REFUSED;
  }
}

/**
 * One credits move: the input against a fresh read, then one owner signature over exactly the
 * `credits.deposit` or `credits.withdraw` the page confirmed, then core. Returning before `sign`
 * performs no owner operation (the gate answers 409).
 */
async function moveCredits(
  kind: 'deposit' | 'withdraw',
  context: LocalUiContext,
  request: LocalUiRequest,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  const input = moveInput(request.input, kind);
  if (input === undefined) return MOVE_REFUSED;
  const port = context.credits;
  if (context.client === undefined || port === undefined) return UI_NOT_SET_UP;
  const who = await context.ownerContext();
  if (who === undefined || who.agent !== context.client.agentId) return UI_NOT_SET_UP;
  const read = await readTopUpView(context);
  if ('result' in read) return read.result;
  if (read.view.agentId !== who.agent) return MOVE_REFUSED;
  if (input.chainId === USDC_NETWORK) {
    return addUsdc(read.view, input.amount, port, who, context, owner);
  }
  const chain = read.view.chains.find(
    (c): c is Ready =>
      c.chainId === ADDRESS_NETWORK && c.method === 'address' && c.available === true,
  );
  if (chain === undefined) return MOVE_REFUSED;
  const shown = moneyOf(kind === 'deposit' ? chain.addable : chain.credits);
  // Exactly the amount the page showed and the owner confirmed; anything else is a new review.
  if (shown === undefined || shown.amount !== input.amount) return MOVE_REFUSED;
  const network = (networkOf(ADDRESS_NETWORK) as { name: string }).name;
  const issuedAt = Math.floor(context.now() / 1000);
  const params: JsonObject =
    kind === 'deposit'
      ? { chainId: ADDRESS_NETWORK, token: 'NATIVE', amount: input.amount }
      : { chainId: ADDRESS_NETWORK, token: 'NATIVE', amount: input.amount, to: who.agent };
  const action: JsonObject = {
    v: 1,
    agent: who.agent,
    owner: encodeHex(who.owner.ownerNostr),
    op: kind === 'deposit' ? 'credits.deposit' : 'credits.withdraw',
    params,
    nonce: encodeBase64url(randomBytes(16)),
    issuedAt,
    expiresAt: issuedAt + MOVE_LIFETIME_S,
  };
  const lines =
    kind === 'deposit'
      ? [`Add ${shown.usd} to your credits from funds this ID received on the ${network}.`]
      : [`Withdraw ${shown.usd} of credits to this ID's own account on the ${network}.`];
  const [signature] = await owner.sign({ lines }, [{ kind: 'owner-action', action }]);
  if (signature?.kind !== 'owner-action') return MOVE_REFUSED;
  const result =
    kind === 'deposit'
      ? await port.addReceivedFunds(signature.signed)
      : await port.withdrawCredits(signature.signed);
  return moveAnswer(result);
}

export const FREE_CREDITS_PATH = '/api/ui/proofs/free-credits';

/** The one test network to ask: preferred, else starting, else the first offering free credits. */
function freeCreditsChainOf(view: CreditsView): number | undefined {
  if (view.status !== 'ok') return undefined;
  const eligible = view.chains.filter((c) => c.testnet && c.freeCredits);
  const pick =
    eligible.find((c) => c.preferred === true) ?? eligible.find((c) => c.starting) ?? eligible[0];
  return pick?.chainId;
}

async function claimFreeCredits(context: LocalUiContext): Promise<LocalUiResult> {
  const port = context.freeTestCredits;
  if (port === undefined) return UI_NOT_SET_UP;
  try {
    const view = await port.credits();
    if (view.status !== 'ok') return Object.freeze({ status: 503, body: { error: 'unavailable' } });
    const chainId = freeCreditsChainOf(view);
    const outcome = chainId === undefined ? 'none' : await port.claim(chainId);
    if (outcome === 'added' || outcome === 'paused') {
      return Object.freeze({ status: 200, body: Object.freeze({ freeCredits: outcome }) });
    }
    return Object.freeze({ status: 409, body: { error: 'not_available' } });
  } catch {
    // Never the error's text (it could name an RPC URL or a path, 07 §6.1).
    return Object.freeze({ status: 500, body: { error: 'failed' } });
  }
}

/** PROOF-ADD-OWN-a: Get free test credits, the mark kind (route-types.ts MARK_PATHS). */
export const proofsFreeCreditsRoute: LocalUiMarkRoute = Object.freeze<LocalUiMarkRoute>({
  method: 'POST',
  path: FREE_CREDITS_PATH,
  presence: 'mark',
  handler: (context) => claimFreeCredits(context),
});

// ---- M3-4b-t-T4-c: Base test USDC, one tap -------------------------------------------------------

const usdcAnswer = (status: number, body: JsonObject): LocalUiResult =>
  Object.freeze({ status, body: Object.freeze(body) });
const USDC_UNAVAILABLE = usdcAnswer(503, { status: 'unavailable' });
const usdcRefused = (code: string, status = 409): LocalUiResult =>
  usdcAnswer(status, { status: 'refused', code });

/** Core's outcome of a USDC top-up as one of the fixed words (never anything core passed along). */
function usdcMoveAnswer(result: CreditsMoveResult): LocalUiResult {
  switch (result.status) {
    case 'done':
      return usdcAnswer(200, { status: 'done' });
    case 'pending':
      return usdcAnswer(202, { status: 'pending' });
    case 'rate_limited': {
      const after = result.retryAfter;
      return typeof after === 'number' && Number.isSafeInteger(after) && after > 0
        ? usdcAnswer(429, { status: 'rate_limited', retryAfter: after })
        : usdcAnswer(429, { status: 'rate_limited' });
    }
    case 'refused':
      switch (result.reason) {
        case 'not_available':
          return USDC_UNAVAILABLE;
        case 'below_minimum':
        case 'above_maximum':
        case 'busy':
          return usdcRefused(result.reason);
        case 'amount_unavailable':
          return usdcRefused('amount_changed');
        default:
          return usdcRefused('not_accepted');
      }
    case 'failed':
      return result.reason === 'not_credited' ? usdcRefused('not_credited', 502) : USDC_UNAVAILABLE;
    default:
      return USDC_UNAVAILABLE;
  }
}

/**
 * One tap: the amount must be exactly the `addable` the page showed (the Q3 default: all that
 * arrived, at most $50; a $5..$50 picker would accept any amount from the minimum to `addable`
 * here instead), and a top-up must be left this hour. Then one owner signature over exactly that
 * `credits.deposit`, then core. Returning before `sign` performs no owner operation.
 */
async function addUsdc(
  view: Extract<TopUpView, { status: 'ok' }>,
  amount: string,
  port: NonNullable<LocalUiContext['credits']>,
  who: NonNullable<Awaited<ReturnType<LocalUiContext['ownerContext']>>>,
  context: LocalUiContext,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  const chain = view.chains.find(
    (c): c is UsdcReady =>
      c.chainId === USDC_NETWORK && c.method === 'gasless' && c.available === true,
  );
  if (chain === undefined) return usdcRefused('not_accepted');
  const shown = moneyOf(chain.addable);
  // Not what the page showed (or nothing to add any more): the page reads again.
  if (shown === undefined || shown.amount === '0' || shown.amount !== amount) {
    return usdcRefused('amount_changed');
  }
  if (!Number.isSafeInteger(chain.limitLeftThisHour) || chain.limitLeftThisHour <= 0) {
    return usdcAnswer(429, { status: 'rate_limited' });
  }
  const network = (networkOf(USDC_NETWORK) as { name: string }).name;
  const issuedAt = Math.floor(context.now() / 1000);
  const action: JsonObject = {
    v: 1,
    agent: who.agent,
    owner: encodeHex(who.owner.ownerNostr),
    op: 'credits.deposit',
    params: { chainId: USDC_NETWORK, token: 'USDC', amount },
    nonce: encodeBase64url(randomBytes(16)),
    issuedAt,
    expiresAt: issuedAt + MOVE_LIFETIME_S,
  };
  const lines = [
    `Add ${shown.usd} to your credits from test USDC this ID received on the ${network}.`,
    'AgentLink pays the network cost of adding it.',
  ];
  const [signature] = await owner.sign({ lines }, [{ kind: 'owner-action', action }]);
  if (signature?.kind !== 'owner-action') return usdcRefused('not_accepted');
  return usdcMoveAnswer(await port.addReceivedFunds(signature.signed));
}

export const proofsRoutes: readonly LocalUiRoute[] = Object.freeze([
  Object.freeze<LocalUiReadRoute>({
    method: 'GET',
    path: '/api/ui/proofs',
    presence: false,
    handler: listProofs,
  }),
  Object.freeze<LocalUiReadRoute>({
    method: 'GET',
    path: '/api/ui/proofs/credits',
    presence: false,
    handler: (context) => readCredits(context),
  }),
  Object.freeze<LocalUiReadRoute>({
    method: 'GET',
    path: '/api/ui/proofs/top-up',
    presence: false,
    handler: (context) => topUpRead(context),
  }),
  Object.freeze<LocalUiOwnerRoute>({
    method: 'POST',
    path: '/api/ui/proofs/top-up',
    presence: true,
    handler: (context, request, owner) => moveCredits('deposit', context, request, owner),
  }),
  Object.freeze<LocalUiOwnerRoute>({
    method: 'POST',
    path: '/api/ui/proofs/withdraw',
    presence: true,
    handler: (context, request, owner) => moveCredits('withdraw', context, request, owner),
  }),
  // PROOF-LIST-DETAIL: the mark kind (route-types.ts MARK_PATHS): no presence, no input.
  Object.freeze<LocalUiMarkRoute>({
    method: 'POST',
    path: '/api/ui/proofs/:id/verify',
    presence: 'mark',
    handler: verifyProof,
  }),
  Object.freeze<LocalUiMarkRoute>({
    method: 'POST',
    path: '/api/ui/proofs/:id/export',
    presence: 'mark',
    handler: exportProof,
  }),
  // PROOF-ADD-OWN-a: Get free test credits (mark kind, proofs-free-credits.test.ts).
  proofsFreeCreditsRoute,
]);
