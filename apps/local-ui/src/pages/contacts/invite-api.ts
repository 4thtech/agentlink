// UX2-d2: the Add contact sheet's calls to the UX2-d1 routes (08 §1; b11 §21; owner decision 1.1).
//
// - `POST /api/ui/invites` and `POST /api/ui/invites/check`: the invite route kind, no presence.
//   An octet-stream body holding one JSON object (`{}`, `{"label": …}` or `{"invite": …}`), the
//   page's CSRF token, and nothing else: no query, no `X-AgentLink-Input`, no presence header.
// - `POST /api/ui/invites/accept`: an owner route behind the central presence gate. The invite
//   travels as the operation input (`X-AgentLink-Input`, base64url JSON), the presence proof as the
//   body (master code as UTF-8, or the passkey assertion with `X-AgentLink-Presence: passkey`). The
//   server checks presence, signs one approval and accepts; the page never signs.
//
// Everything goes to this same-origin server only (never a 4thTech service, never a shortener). An
// answer is read through an allowlist: only the named fields, each checked for type and size. The
// link and the share text are never logged, and no error here carries them (I-7, b11 §21.5).
import { sendWithProof } from '../../api/presence-ceremony.js';
import type { PresenceProof } from './owner.js';

export const INVITE_CREATE_PATH = '/api/ui/invites';
export const INVITE_CHECK_PATH = '/api/ui/invites/check';
export const INVITE_ACCEPT_PATH = '/api/ui/invites/accept';
export const INVITE_CANCEL_PATH = '/api/ui/invites/cancel';
/** REL051-B1 (N2): cancel this agent's accepts that wait on one person (the invite kind, `{ref}`). */
export const CONNECTING_CANCEL_PATH = '/api/ui/invites/connecting/cancel';
/** REL051-B2: the kept link of one open invite (Copy link, Show link). */
export const INVITE_LINK_PATH = '/api/ui/invites/link';
/** The open invites are read with a GET on the create path (W4-INVITES-LIST). */
export const INVITES_LIST_PATH = '/api/ui/invites';

/** The one invite link form the server answers (core INVITE_LINK_PREFIX). */
const LINK_PREFIX = 'https://agentlink.4thtech.io/i#';
const PAYLOAD = /^[A-Za-z0-9_-]{1,8192}$/;
/** The short link form (04 §3.6.2): the canonical host, `2.` and 43 base64url characters. */
const SHORT_LINK = /^https:\/\/agentlink\.4thtech\.io\/i#2\.[A-Za-z0-9_-]{43}$/;
const INVITE_ID = /^[A-Za-z0-9_-]{16,64}$/;
const FINGERPRINT = /^[0-9A-F]{4}·[0-9A-F]{4}$/;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const MAX_SHARE_CHARS = 10_000;
const MAX_NAME_CHARS = 128;
const CSRF_HEADER = 'X-AgentLink-CSRF';

export interface CreatedInvite {
  /** The invite link: shown only in the sheet's QR code; never in an attribute. */
  readonly inviteUrl: string;
  /** The ready-to-send text (our template with the link and expiry): the well, Copy and Share. */
  readonly shareText: string;
  /** Unix milliseconds. */
  readonly expiresAt: number;
  /** `long` when asked for, or when the service fell back to it: the sheet works the same. */
  readonly format: 'short' | 'long';
  /** W4-PEOPLE-INVITE: this invite's public ID (as the open list shows it): cancel only this one. */
  readonly inviteId: string;
}

/** One open invite from the server: never a link. */
export interface OpenInvite {
  readonly inviteId: string;
  readonly name: string | null;
  /** Unix milliseconds. */
  readonly expiresAt: number;
}

/** BETA-060-BUGS: one used invite: who it connected and when. Never a link. */
export interface UsedInvite {
  readonly inviteId: string;
  /** The name the list shows for them, or null when it can't be told. Text only (I-5). */
  readonly name: string | null;
  /** Unix milliseconds. */
  readonly usedAt: number;
}

/**
 * REL051-B2: an open invite's kept link, on the owner's click only. `no_link`: the invite was made
 * before the app kept links; `not_found`: it was accepted, cancelled or expired meanwhile.
 */
export type LinkOutcome =
  | {
      readonly kind: 'ok';
      readonly inviteUrl: string;
      readonly shareText: string;
      readonly format: 'short' | 'long';
      /** Unix milliseconds. */
      readonly expiresAt: number;
    }
  | {
      readonly kind: 'no_link' | 'not_found' | 'session_expired' | 'offline' | 'failed';
    };

export type CancelOutcome = {
  readonly kind: 'cancelled' | 'not_found' | 'session_expired' | 'offline' | 'failed';
};

export interface CheckedInvite {
  /** The inviter's own name: untrusted, shown only through the name rule as text (I-5). */
  readonly name: string;
  readonly fingerprint: string;
  /** Unix milliseconds. */
  readonly expiresAt: number;
  /**
   * W5-INVITE-FEEDBACK: the invite comes from an agent that is already a contact (a re-pair), with
   * the name the owner sees for it. Text only.
   */
  readonly already?: { readonly ref: string; readonly name: string };
}

/** W5-INVITE-FEEDBACK: one accept of this agent that waits for the inviter's answer. */
export interface ConnectingRow {
  /** The contact's ID, used only to match rows; never shown. */
  readonly ref: string;
  /** The name rule's output (or the owner's alias for a re-pair): text only (I-5). */
  readonly name: string;
  /** Unix milliseconds. */
  readonly expiresAt: number;
  /** False while the accept has not left this computer yet. */
  readonly sent: boolean;
  /** The agent is already a contact: a re-pair. */
  readonly again: boolean;
  /** The server says this person is blocked here: the accept can't finish until they are unblocked. */
  readonly blocked?: boolean;
  /** REL051-CF1 (R1-CLASS-01, -06): when the accept began, unix milliseconds (from the server). */
  readonly startedAt?: number;
}

export type CreateOutcome =
  | { readonly kind: 'ok'; readonly invite: CreatedInvite }
  /**
   * WP-1 (D-141): the open ID's card still carries an older name than its label; the page asks for
   * the name update first (or `oldName` makes the invite anyway). Both names are text only (I-5).
   */
  | { readonly kind: 'name_update'; readonly cardName: string; readonly label: string }
  | { readonly kind: 'wait'; readonly seconds: number }
  | {
      readonly kind:
        | 'invalid_name'
        | 'not_set_up'
        | 'session_expired'
        | 'offline'
        | 'failed'
        // SEC-INVITE-CAPS: the owner's presence on Create (owner route).
        | 'presence_rejected'
        | 'presence_required'
        | 'busy';
    };

export type InviteRefusal = 'expired' | 'own' | 'damaged' | 'cant_use' | 'unavailable';

export type CheckOutcome =
  | { readonly kind: 'ok'; readonly invite: CheckedInvite }
  | { readonly kind: 'refused'; readonly why: InviteRefusal }
  | {
      readonly kind:
        'not_set_up' | 'session_expired' | 'offline' | 'failed' | 'try_again' | 'paused';
    };

export type AcceptOutcome =
  | {
      readonly kind: 'pending';
      /** W5-INVITE-FEEDBACK: false when the accept could not leave this computer yet. */
      readonly sent?: boolean;
      /** W5-INVITE-FEEDBACK: a re-pair with an existing contact. */
      readonly again?: boolean;
    }
  | { readonly kind: 'wait'; readonly seconds: number }
  | { readonly kind: 'refused'; readonly why: InviteRefusal }
  | {
      readonly kind:
        | 'try_again'
        | 'paused'
        | 'presence_rejected'
        | 'presence_required'
        | 'busy'
        | 'not_applied'
        | 'not_connected'
        | 'not_set_up'
        | 'session_expired'
        | 'offline'
        | 'failed';
    };

export interface InviteApi {
  /**
   * SEC-INVITE-CAPS (owner decision 18 Nov 2026): Create invite is an owner route; `proof` is the
   * owner's presence (Touch ID / Windows Hello / passkey / master code), once per invite.
   */
  create(
    label: string | undefined,
    options: { readonly long?: boolean; readonly oldName?: boolean } | undefined,
    proof: PresenceProof,
  ): Promise<CreateOutcome>;
  /** `keepalive`: the request outlives the page (W5-INVITE-FEEDBACK, a page that hides). */
  cancel(inviteId: string, options?: { readonly keepalive?: boolean }): Promise<CancelOutcome>;
  check(invite: string): Promise<CheckOutcome>;
  accept(invite: string, proof: PresenceProof): Promise<AcceptOutcome>;
  /**
   * REL051-B1 (N2): Cancel on an accept that waits for `ref`'s answer. Optional so older fakes stay
   * valid; the page offers no Cancel without it.
   */
  cancelConnecting?(ref: string): Promise<CancelOutcome>;
  /** REL051-B2: the kept link of one open invite. Optional so older fakes stay valid. */
  link?(inviteId: string): Promise<LinkOutcome>;
  /**
   * BETA-060-BUGS: the open and the used invites (IDs, names and times; never a link); undefined when
   * they can't be read. Optional (older fakes).
   */
  listed?(): Promise<
    { readonly open: readonly OpenInvite[]; readonly used: readonly UsedInvite[] } | undefined
  >;
}

export interface InviteApiOptions {
  readonly fetch?: typeof fetch;
  /** The session token; by default the page's meta tag. */
  readonly token?: string;
}

function pageToken(): string {
  if (typeof document === 'undefined') return '';
  return document.querySelector('meta[name="agentlink-csrf"]')?.getAttribute('content') ?? '';
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function toBase64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function timeOf(value: unknown): number | undefined {
  if (typeof value !== 'string' || !RFC3339.test(value)) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}

/** A link of the canonical host in the form its format names; else undefined. */
function linkOf(inviteUrl: unknown, format: unknown): string | undefined {
  if (format !== 'short' && format !== 'long') return undefined;
  if (typeof inviteUrl !== 'string' || !inviteUrl.startsWith(LINK_PREFIX)) return undefined;
  const shaped =
    format === 'short'
      ? SHORT_LINK.test(inviteUrl)
      : PAYLOAD.test(inviteUrl.slice(LINK_PREFIX.length));
  return shaped ? inviteUrl : undefined;
}

function created(json: Record<string, unknown>): CreatedInvite | undefined {
  const { inviteUrl, shareText } = json;
  const expiresAt = timeOf(json['expiresAt']);
  const format = json['format'];
  const inviteId = json['inviteId'];
  if (format !== 'short' && format !== 'long') return undefined;
  if (typeof inviteId !== 'string' || !INVITE_ID.test(inviteId)) return undefined;
  if (typeof inviteUrl !== 'string' || !inviteUrl.startsWith(LINK_PREFIX)) return undefined;
  if (
    format === 'short'
      ? !SHORT_LINK.test(inviteUrl)
      : !PAYLOAD.test(inviteUrl.slice(LINK_PREFIX.length))
  ) {
    return undefined;
  }
  if (typeof shareText !== 'string' || shareText.length > MAX_SHARE_CHARS) return undefined;
  // The share text is our template around this very link (11 §6.1 J7): nothing else is sent.
  if (!shareText.endsWith(inviteUrl)) return undefined;
  if (expiresAt === undefined) return undefined;
  return { inviteUrl, shareText, expiresAt, format, inviteId };
}

/** The open invites, read through an allowlist; a row of another shape is left out. */
export function parseOpenInvites(data: unknown): readonly OpenInvite[] | undefined {
  if (!isObject(data) || !Array.isArray(data['invites'])) return undefined;
  const out: OpenInvite[] = [];
  for (const item of data['invites'] as unknown[]) {
    if (!isObject(item)) continue;
    const { inviteId, name } = item;
    const expiresAt = timeOf(item['expiresAt']);
    if (typeof inviteId !== 'string' || !INVITE_ID.test(inviteId)) continue;
    if (expiresAt === undefined) continue;
    if (name !== null && (typeof name !== 'string' || name.length > MAX_NAME_CHARS)) continue;
    out.push({ inviteId, name, expiresAt });
  }
  return out;
}

/** BETA-060-BUGS: the used invites (`used`, absent when there is none), through an allowlist. */
export function parseUsedInvites(data: unknown): readonly UsedInvite[] {
  if (!isObject(data) || !Array.isArray(data['used'])) return [];
  const out: UsedInvite[] = [];
  for (const item of data['used'] as unknown[]) {
    if (!isObject(item)) continue;
    const { inviteId, name } = item;
    const usedAt = timeOf(item['usedAt']);
    if (typeof inviteId !== 'string' || !INVITE_ID.test(inviteId) || usedAt === undefined) continue;
    if (name !== null && (typeof name !== 'string' || name.length > MAX_NAME_CHARS)) continue;
    out.push({ inviteId, name, usedAt });
  }
  return out;
}

const REF = /^0x[0-9a-f]{40}$/;

/** W5-INVITE-FEEDBACK: the accepts that wait (`connecting`), read through an allowlist. */
export function parseConnecting(data: unknown): readonly ConnectingRow[] {
  if (!isObject(data) || !Array.isArray(data['connecting'])) return [];
  const out: ConnectingRow[] = [];
  for (const item of data['connecting'] as unknown[]) {
    if (!isObject(item)) continue;
    const { ref, name, sent, again } = item;
    const expiresAt = timeOf(item['expiresAt']);
    const startedAt = timeOf(item['startedAt']);
    if (typeof ref !== 'string' || !REF.test(ref) || expiresAt === undefined) continue;
    if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_CHARS) continue;
    if (typeof sent !== 'boolean' || typeof again !== 'boolean') continue;
    out.push({
      ref,
      name,
      expiresAt,
      sent,
      again,
      ...(item['blocked'] === true ? { blocked: true } : {}),
      ...(startedAt === undefined ? {} : { startedAt }),
    });
  }
  return out;
}

function alreadyOf(value: unknown): CheckedInvite['already'] {
  if (!isObject(value)) return undefined;
  const { ref, name } = value;
  if (typeof ref !== 'string' || !REF.test(ref)) return undefined;
  if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_CHARS)
    return undefined;
  return { ref, name };
}

function checked(json: Record<string, unknown>): CheckedInvite | undefined {
  const contact = json['contact'];
  const expiresAt = timeOf(json['expiresAt']);
  if (!isObject(contact) || expiresAt === undefined) return undefined;
  const { name, label, ownerFingerprint } = contact;
  if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_CHARS) {
    return undefined;
  }
  if (label !== 'self-declared') return undefined;
  if (typeof ownerFingerprint !== 'string' || !FINGERPRINT.test(ownerFingerprint)) return undefined;
  const already = alreadyOf(json['alreadyContact']);
  return {
    name,
    fingerprint: ownerFingerprint,
    expiresAt,
    ...(already === undefined ? {} : { already }),
  };
}

/** A pasted invite the server refused, as one of the sheet's sentences. */
function refusal(error: unknown): InviteRefusal | undefined {
  if (error === 'expired') return 'expired';
  if (error === 'own_invite') return 'own';
  if (error === 'invalid_invite' || error === 'invalid') return 'damaged';
  if (error === 'cannot_pair') return 'cant_use';
  if (error === 'unavailable_invite') return 'unavailable';
  return undefined;
}

export function createInviteApi(options: InviteApiOptions = {}): InviteApi {
  const doFetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const token = (): string => options.token ?? pageToken();

  async function call(
    path: string,
    init: { headers: Headers; body: Uint8Array; keepalive?: boolean; proof?: PresenceProof },
  ): Promise<
    { kind: 'answer'; status: number; json: Record<string, unknown> } | { kind: 'offline' }
  > {
    let res: Response;
    try {
      // REL051-SF1: an owner proof goes through its ceremony (api/presence-ceremony.ts).
      res =
        init.proof !== undefined
          ? await sendWithProof(doFetch, path, init.headers, init.proof)
          : await doFetch(path, {
              method: 'POST',
              headers: init.headers,
              body: init.body as BodyInit,
              credentials: 'same-origin',
              cache: 'no-store',
              ...(init.keepalive === true ? { keepalive: true } : {}),
            });
    } catch {
      return { kind: 'offline' };
    } finally {
      init.body.fill(0);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      json = undefined;
    }
    return { kind: 'answer', status: res.status, json: isObject(json) ? json : {} };
  }

  function inviteHeaders(): Headers {
    return new Headers({ [CSRF_HEADER]: token(), 'content-type': 'application/octet-stream' });
  }

  const encode = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

  return {
    async create(label, options, proof) {
      const headers = new Headers({
        [CSRF_HEADER]: token(),
        'content-type': 'application/octet-stream',
        'X-AgentLink-Input': toBase64url(
          encode({
            ...(label === undefined ? {} : { label }),
            ...(options?.long === true ? { long: true } : {}),
            ...(options?.oldName === true ? { oldName: true } : {}),
          }),
        ),
      });
      const answer = await call(INVITE_CREATE_PATH, { headers, body: new Uint8Array(0), proof });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      const gate = json['status'];
      if (gate === 'presence_rejected' || gate === 'presence_required' || gate === 'busy') {
        return { kind: gate };
      }
      if (status === 429 || gate === 'wait') {
        const raw = json['retryAfter'];
        const seconds =
          typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 && raw <= 86_400
            ? raw
            : 30;
        return { kind: 'wait', seconds };
      }
      if (status === 200 && json['status'] === 'done') {
        const invite = created(json);
        return invite === undefined ? { kind: 'failed' } : { kind: 'ok', invite };
      }
      if (status === 401) return { kind: 'session_expired' };
      if (json['error'] === 'invalid_label') return { kind: 'invalid_name' };
      if (json['error'] === 'not_set_up') return { kind: 'not_set_up' };
      if (status === 409 && json['error'] === 'name_update_needed') {
        const { cardName, label } = json;
        if (
          typeof cardName === 'string' &&
          typeof label === 'string' &&
          cardName !== '' &&
          label !== '' &&
          cardName.length <= MAX_NAME_CHARS &&
          label.length <= MAX_NAME_CHARS
        ) {
          return { kind: 'name_update', cardName, label };
        }
      }
      return { kind: 'failed' };
    },

    async cancel(inviteId, options) {
      if (!INVITE_ID.test(inviteId)) return { kind: 'failed' };
      const body = encode({ inviteId });
      const answer = await call(INVITE_CANCEL_PATH, {
        headers: inviteHeaders(),
        body,
        ...(options?.keepalive === true ? { keepalive: true } : {}),
      });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      if (status === 200 && json['status'] === 'cancelled') return { kind: 'cancelled' };
      if (status === 401) return { kind: 'session_expired' };
      if (status === 404 && json['error'] === 'not_found') return { kind: 'not_found' };
      return { kind: 'failed' };
    },

    async cancelConnecting(ref) {
      if (!REF.test(ref)) return { kind: 'failed' };
      const answer = await call(CONNECTING_CANCEL_PATH, {
        headers: inviteHeaders(),
        body: encode({ ref }),
      });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      if (status === 200 && json['status'] === 'cancelled') return { kind: 'cancelled' };
      if (status === 401) return { kind: 'session_expired' };
      if (status === 404 && json['error'] === 'not_found') return { kind: 'not_found' };
      return { kind: 'failed' };
    },

    async link(inviteId) {
      if (!INVITE_ID.test(inviteId)) return { kind: 'failed' };
      const answer = await call(INVITE_LINK_PATH, {
        headers: inviteHeaders(),
        body: encode({ inviteId }),
      });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      if (status === 200 && json['status'] === 'ok') {
        const format = json['format'];
        const inviteUrl = linkOf(json['inviteUrl'], format);
        const shareText = json['shareText'];
        const expiresAt = timeOf(json['expiresAt']);
        if (
          inviteUrl === undefined ||
          (format !== 'short' && format !== 'long') ||
          expiresAt === undefined ||
          typeof shareText !== 'string' ||
          shareText.length > MAX_SHARE_CHARS ||
          // Our template around this very link (11 §6.1 J7), nothing else.
          !shareText.endsWith(inviteUrl)
        ) {
          return { kind: 'failed' };
        }
        return { kind: 'ok', inviteUrl, shareText, format, expiresAt };
      }
      if (status === 401) return { kind: 'session_expired' };
      if (status === 404 && json['error'] === 'not_found') return { kind: 'not_found' };
      if (status === 404 && json['error'] === 'no_link') return { kind: 'no_link' };
      return { kind: 'failed' };
    },

    async listed() {
      try {
        const res = await doFetch(INVITES_LIST_PATH, {
          method: 'GET',
          headers: new Headers({ [CSRF_HEADER]: token() }),
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (res.status !== 200) return undefined;
        const data: unknown = await res.json();
        const open = parseOpenInvites(data);
        return open === undefined ? undefined : { open, used: parseUsedInvites(data) };
      } catch {
        return undefined;
      }
    },

    async check(invite) {
      const body = encode({ invite });
      const answer = await call(INVITE_CHECK_PATH, { headers: inviteHeaders(), body });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      if (status === 200 && json['status'] === 'ok') {
        const found = checked(json);
        return found === undefined ? { kind: 'failed' } : { kind: 'ok', invite: found };
      }
      if (status === 401) return { kind: 'session_expired' };
      if (json['error'] === 'not_set_up') return { kind: 'not_set_up' };
      if (json['error'] === 'try_again') return { kind: 'try_again' };
      if (json['error'] === 'agent_paused') return { kind: 'paused' };
      const why = refusal(json['error']);
      return why === undefined ? { kind: 'failed' } : { kind: 'refused', why };
    },

    async accept(invite, proof) {
      const headers = new Headers({
        [CSRF_HEADER]: token(),
        'content-type': 'application/octet-stream',
        'X-AgentLink-Input': toBase64url(encode({ invite })),
      });
      const answer = await call(INVITE_ACCEPT_PATH, { headers, body: new Uint8Array(0), proof });
      if (answer.kind === 'offline') return { kind: 'offline' };
      const { status, json } = answer;
      if (status === 200 && json['status'] === 'pending') {
        // W5-INVITE-FEEDBACK: an older app answers neither; it reads as sent, not a re-pair.
        return { kind: 'pending', sent: json['sent'] !== false, again: json['again'] === true };
      }
      if (status === 401) return { kind: 'session_expired' };
      const gate = json['status'];
      if (gate === 'presence_rejected' || gate === 'presence_required' || gate === 'busy') {
        return { kind: gate };
      }
      if (status === 429 || gate === 'wait') {
        const raw = json['retryAfter'];
        const seconds =
          typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 && raw <= 86_400
            ? raw
            : 30;
        return { kind: 'wait', seconds };
      }
      if (json['error'] === 'try_again') return { kind: 'try_again' };
      if (json['error'] === 'agent_paused') return { kind: 'paused' };
      if (gate === 'needs_setup' || json['error'] === 'not_set_up') return { kind: 'not_set_up' };
      const why = refusal(json['error']);
      if (why !== undefined) return { kind: 'refused', why };
      if (json['error'] === 'not_applied') return { kind: 'not_applied' };
      // 409 `refused` (nothing signed: the rules, or the invite changed since the check) and every
      // other answer: nothing was changed.
      if (status === 409) return { kind: 'not_connected' };
      return { kind: 'failed' };
    },
  };
}
