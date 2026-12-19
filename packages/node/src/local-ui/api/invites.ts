// UX2-d1: the local app's invite routes (08 §1; 04 §3.6, §3.6.1, §4; 06 §2.1; b11 §21; owner
// decision 1.1; I-1, I-4, I-5, I-7).
//
// SEC-INVITE-CAPS (owner decision 18 Nov 2026): Create invite is an owner route (`presence: true`,
// behind the central presence gate):
// - `POST /api/ui/invites`, input `{}` or `{"label": "<name>"}` (WP-1: also `"oldName": true`; Advanced:
//   `"long": true`): core prepares `invite.create` `{}`, the owner's presence signs it once with
//   fixed review lines, and core `createOwnerInvite` verifies it before it makes the invite (not
//   capped, its contact kept). Answers `status: 'done'` with what `agentlink_create_invite` answers:
//   the link, the ready-to-send text, the owner's short fingerprint and the expiry. The label is
//   stored sealed as a suggested alias and stays one until the owner confirms the contact (06 §2.1
//   rule 1); it is never echoed here or in the review lines.
//
// Invite kind (`presence: 'invite'`; no owner presence, nothing signed; the server's invite gate
// checked the session, CSRF, Origin, fetch metadata and the octet-stream type, refused a query, an
// operation input and a presence header, and parsed the body):
// - `POST /api/ui/invites/check`, body `{"invite": "<link>"}`: core's accept step 1 only (the one D-69
//   codec, strict schema, expiry, both card signatures, name and relays against the card, the relay
//   URL rule of 04 §4). It stores nothing and answers who it is, so the page can ask "Is this who you
//   expected?" before Touch ID (b11 §21.4).
//
// Owner route (`presence: true`, behind the central presence gate):
// - `POST /api/ui/invites/accept`, input `{"invite": "<link>"}`: step 1 again, then
//   `contacts.acceptInvites`. A `deny` rule signs nothing. Otherwise the owner's presence signs one
//   `approval.decide` (approve) for the accept action, the same action the MCP tool and the CLI build,
//   under the open request for it or a new one; core verifies and applies it, uses it once, and only
//   then stages the pairing (04 §3.6 Accept steps 2 and 3; I-4). The pairing stays pending until the
//   inviter's agent answers; the 12 digits follows as on Contacts.
//
// W4-SHORT-INVITE and W4-INVITES-LIST (D-139; 04 §3.6.2; 08 §1):
// - create takes `{"long": true}` from Advanced only (D-139 (7)) and answers the link `format` and
//   (W4-PEOPLE-INVITE) the invite's public `inviteId`;
// - `GET /api/ui/invites` (a read) answers the open invites: ID, name (the invite label) and expiry,
//   never a link, a secret or a lookup ID;
// - `POST /api/ui/invites/cancel`, the invite kind, step `cancel`, body exactly `{"inviteId"}`: core
//   `cancelInvite`, which refuses a later answer and deletes a short link's drop object;
// - check and accept also take the short link `…/i#2.<43>` (or the bare `2.<43>`): core resolves it
//   with one GET from the configured drop host; accept resolves it FIRST and uses the resolved invite
//   for every step, so the approval action keeps it sealed and nothing re-fetches it. A gone object
//   is `unavailable_invite`, an unreachable drop `try_again`.
//
// WP-1 Rename truth (D-141, Decision 46; 08 §1): create answers 409 `name_update_needed` with
// `cardName` and `label` while the open agent's verified label differs from the name in its card
// (an ID renamed before D-141, or made in the terminal and renamed later): the invite would carry
// the card's old name, so the page asks for "Update contacts" (the rename gesture) first. The body
// `{"oldName": true}` makes the invite anyway, under the card's name. Nothing is signed either way;
// the check reads only, and a read that fails never blocks an invite.
//
// W5-INVITE-FEEDBACK (08 §1): the list also answers `connecting` (the accepts that wait: ref, name,
// expiry, `sent`, `again`), check answers `alreadyContact` `{ref, name}` for an invite from a paired
// contact, and accept answers `again` next to `sent`.
//
// REL051-B1 (N2; 08 §1): a `connecting` row also answers `blocked: true` while core says the person
// is blocked here (their answer is dropped; Unblock is `POST /api/ui/contacts/:ref/unblock`), and
// `POST /api/ui/invites/connecting/cancel`, the invite kind, step `cancel-connecting`, body exactly
// `{"ref"}`, drops this agent's accepts that wait for that contact (core `cancelConnecting`; nothing
// is signed or sent), as Cancel on an open invite does for the other side.
// REL051-B2 (owner test, 13 Nov; 04 §3.6; 08 §1): `POST /api/ui/invites/link`, the invite kind, step
// `link`, body exactly `{"inviteId"}`: core `inviteLink`, the link an open invite was handed out as
// (kept sealed on this computer), with its share text, format and expiry, for Copy link and Show
// link on Home and People. 404 `not_found` for a used, cancelled, expired or unknown invite; 404
// `no_link` for one stored before links were kept. A POST behind the invite gate (session, CSRF,
// Origin, fetch metadata), answered `no-store`; no event, no log line (I-7). No MCP tool reads it.
//
// REL051-CF1 (R1-CLASS-01, -06): a `connecting` row also answers `startedAt` (RFC 3339, from core's
// staged row), so the app can move from "Connecting" to a "still waiting" hint and, after a bounded
// time, to "no answer: ask for a new invite", with Cancel on every row.
//
// BETA-060-BUGS: the list also answers `used` (only when there is one): the newest used invites, each
// `{inviteId, name, usedAt}`: who it connected (the name the list shows, or null) and when. Never a
// link: a used invite's link is no longer kept (04 §3.6).
//
// Only the canonical link `https://agentlink.4thtech.io/i#<payload>` or the bare payload ever reaches
// core: any other host, scheme, path, percent-escape, whitespace or size is refused here first, and
// nothing in these routes fetches anything (04 §4). The link holds the invite secret: it is answered
// only by create, only to the page, and never put in an error, an event or a log line (I-7).
import {
  CoreError,
  INVITE_LINK_PREFIX,
  INVITE_MAX_PAYLOAD_CHARS,
  acceptInviteSummary,
  shortInviteSecretOf,
  inviteShareText,
  type CreatedInvite,
  type PendingContact,
  type PreparedOwnerAction,
} from '@4thtech-io/core';
import {
  canonicalizeToBytes,
  encodeHex,
  sha256,
  type JsonObject,
  type JsonValue,
} from '@4thtech-io/crypto';
import { buildApprovalOperation } from '../../owner-approval.js';
import type { LocalUiContext, LocalUiInviteAcceptPort } from '../context.js';
import {
  INVITE_ACCEPT_PATH,
  INVITE_CANCEL_PATH,
  INVITE_CHECK_PATH,
  INVITE_CONNECTING_CANCEL_PATH,
  INVITE_CREATE_PATH,
  INVITE_LINK_PATH,
  INVITES_LIST_PATH,
} from '../invite-paths.js';
import {
  LOCAL_UI_MAX_INPUT_CHARS,
  UI_NOT_SET_UP,
  type LocalUiCheckedInvite,
  type LocalUiInviteDesk,
  type LocalUiInviteRoute,
  type LocalUiOwnerOperation,
  type LocalUiOwnerRoute,
  type LocalUiReadRoute,
  type LocalUiRequest,
  type LocalUiResult,
  type LocalUiRoute,
} from '../route-types.js';

/**
 * The longest invite check and accept take (IR UX2-d1 L): the longest link the accept route's
 * operation input can carry as `{"invite":"<link>"}` (LOCAL_UI_MAX_INPUT_CHARS of base64url, so at
 * most 3/4 of that in JSON bytes, less the 13 bytes around the link; a link is ASCII). Check uses
 * the same bound, so an invite check takes is never one accept cannot carry; both refuse a longer
 * one with `invalid_invite`. AgentLink's own invites are far smaller; a longer one is accepted
 * through the AI or `agentlink accept` (08 §1).
 */
export const INVITE_LINK_MAX_CHARS =
  Math.floor((LOCAL_UI_MAX_INPUT_CHARS * 3) / 4) - JSON.stringify({ invite: '' }).length;
/** A payload's characters: strict base64url (the codec checks the rest). */
const PAYLOAD = /^[A-Za-z0-9_-]+$/;
/** The longest name typed for an invite; core checks the restricted form (06 §2.1). */
const MAX_LABEL_CHARS = 128;
const MAX_NAME_CHARS = 128;
/** The short ID tag core shows (04 §2.9). */
const FINGERPRINT = /^[0-9A-F]{4}·[0-9A-F]{4}$/;

const fixed = (status: number, error: string): LocalUiResult =>
  Object.freeze({ status, body: Object.freeze({ error }) });

/** 400: the body or input is not the one shape this route takes; nothing is echoed. */
const INVALID = fixed(400, 'invalid');
const INVALID_INVITE = fixed(400, 'invalid_invite');
const INVALID_LABEL = fixed(400, 'invalid_label');
const EXPIRED = fixed(400, 'expired');
const OWN_INVITE = fixed(400, 'own_invite');
/** The agent cannot send now (revoked, or a key rotation in progress). */
const CANNOT_SEND = fixed(409, 'cannot_send');
/** Core refuses to pair with this card (revoked, conflicting or downgraded contact). */
const CANNOT_PAIR = fixed(409, 'cannot_pair');
/** The rules refuse invites (the gate answers 409 `refused`: nothing was signed). */
const POLICY_DENIED = fixed(409, 'policy_denied');
/** Signed, but core did not apply it. */
const NOT_APPLIED = fixed(409, 'not_applied');
/** Applied, but core would not use it (void, expired, or the rule changed in between). */
const NOT_USED = fixed(409, 'refused');
const UNAVAILABLE = fixed(503, 'unavailable');
/** W4-SHORT-INVITE: the short link's object is gone (expired, used, cancelled or deleted). */
const UNAVAILABLE_INVITE = fixed(400, 'unavailable_invite');
/** W4-SHORT-INVITE: the drop could not be reached; retryable. */
const TRY_AGAIN = fixed(503, 'try_again');
const NOT_FOUND = fixed(404, 'not_found');
/** W4-PAUSE (06 §6, 08 §1): the owner paused the agent; invites wait until Resume. */
const AGENT_PAUSED = fixed(409, 'agent_paused');
/** An invite ID (16 bytes, base64url), as Cancel names it. */
const INVITE_ID = /^[A-Za-z0-9_-]{22}$/;

const INVALID_INVITE_CODES: ReadonlySet<string> = new Set([
  'invite_invalid',
  'invite_too_large',
  'card_invalid',
  'card_owner_signature_invalid',
  'card_agent_signature_invalid',
  'card_expired',
  'name_invalid',
  'relays_invalid',
]);
const CANNOT_SEND_CODES: ReadonlySet<string> = new Set([
  'identity_revoked',
  'rotation_pending',
  'key_epoch_mismatch',
  'concurrent_rotation',
]);
const CANNOT_PAIR_CODES: ReadonlySet<string> = new Set([
  'contact_revoked',
  'contact_conflict',
  'repair_owner_changed',
  'repair_epoch_lower',
]);

/** A core refusal of a pasted invite as one fixed answer; undefined for anything else. */
function inviteRefusal(error: unknown): LocalUiResult | undefined {
  if (!(error instanceof CoreError)) return undefined;
  const code: string = error.code;
  if (code === 'agent_paused') return AGENT_PAUSED;
  if (code === 'invite_expired') return EXPIRED;
  if (code === 'invite_unavailable') return UNAVAILABLE_INVITE;
  if (code === 'invite_fetch_failed') return TRY_AGAIN;
  if (code === 'contact_is_self') return OWN_INVITE;
  if (INVALID_INVITE_CODES.has(code)) return INVALID_INVITE;
  if (CANNOT_PAIR_CODES.has(code)) return CANNOT_PAIR;
  if (code === 'identity_missing') return UI_NOT_SET_UP;
  if (CANNOT_SEND_CODES.has(code)) return CANNOT_SEND;
  return undefined;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The invite from `{"invite": "<link>"}`: `'invalid'` for any other shape, `'not_a_link'` for a
 * string that is not the canonical link or a bare payload (04 §3.6 decoder step 1, 04 §4).
 */
function inviteOf(value: unknown): string | 'invalid' | 'not_a_link' {
  if (!isObject(value)) return 'invalid';
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'invite') return 'invalid';
  const link = value['invite'];
  if (typeof link !== 'string') return 'invalid';
  if (link.length === 0 || link.length > INVITE_LINK_MAX_CHARS) return 'not_a_link';
  // W4-SHORT-INVITE: link format 2, parsed strictly by core's one codec (04 §3.6.2 step 1).
  try {
    if (shortInviteSecretOf(link) !== undefined) return link;
  } catch {
    return 'not_a_link';
  }
  const payload = link.startsWith(INVITE_LINK_PREFIX)
    ? link.slice(INVITE_LINK_PREFIX.length)
    : link;
  if (payload.length === 0 || payload.length > INVITE_MAX_PAYLOAD_CHARS) return 'not_a_link';
  return PAYLOAD.test(payload) ? link : 'not_a_link';
}

/** RFC 3339 in UTC, no fraction (as `agentlink_create_invite`), or undefined for a bad time. */
function rfc3339(unixSeconds: unknown): string | undefined {
  if (typeof unixSeconds !== 'number' || !Number.isSafeInteger(unixSeconds) || unixSeconds < 0) {
    return undefined;
  }
  const at = new Date(unixSeconds * 1000);
  if (Number.isNaN(at.getTime())) return undefined;
  return at.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Who a pasted invite names, as the page shows it (11 §5.2, §6.5): name-rule name, label, short fingerprint. */
function contactOut(contact: PendingContact): JsonObject | undefined {
  const name: unknown = contact.display.name;
  const short: unknown = contact.ownerFingerprint.short;
  if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_CHARS) {
    return undefined;
  }
  if (typeof short !== 'string' || !FINGERPRINT.test(short)) return undefined;
  // A pending contact is never safety-code checked (04 §3.6.1): its own name is self-declared.
  return { name, label: 'self-declared', ownerFingerprint: short };
}

/** A contact's ID: its agent's EVM address, lowercase (04 §2.9). */
const REF = /^0x[0-9a-f]{40}$/;

/**
 * W5-INVITE-FEEDBACK (04 §2.9 re-pair): the active, paired contact with this agent ID, as `{ref,
 * name}` under the name the owner sees for it (core's display name), or undefined. A failed read is
 * undefined: it never changes the answer otherwise.
 */
async function existingContact(
  context: LocalUiContext,
  id: string,
): Promise<{ readonly ref: string; readonly name: string } | undefined> {
  if (!REF.test(id)) return undefined;
  try {
    const views = (await context.client?.contacts.list()) ?? [];
    const found = views.find(
      (v) => v.id === id && v.status === 'active' && v.pairing === 'complete',
    );
    const name: unknown = found?.display.name;
    if (found === undefined || typeof name !== 'string' || name.length === 0) return undefined;
    if (name.length > MAX_NAME_CHARS) return undefined;
    return { ref: found.id, name };
  } catch {
    return undefined;
  }
}

// --- create -----------------------------------------------------------------------------------

/** The longest card name or label the refusal names (the label rule allows 32 code points). */
const MAX_SHOWN_NAME_CHARS = 128;

/**
 * WP-1: the refusal while the open agent's verified label differs from its card's name, else
 * undefined. Reads only; a failed read never blocks an invite.
 */
async function nameUpdateNeeded(context: LocalUiContext): Promise<LocalUiResult | undefined> {
  const agent = context.client?.agent;
  if (agent?.cardName === undefined) return undefined;
  try {
    const reading = await agent.label();
    if (reading.status !== 'verified') return undefined;
    const cardName = await agent.cardName();
    if (
      typeof cardName !== 'string' ||
      cardName === reading.label ||
      cardName.length > MAX_SHOWN_NAME_CHARS ||
      reading.label.length > MAX_SHOWN_NAME_CHARS
    ) {
      return undefined;
    }
    return Object.freeze({
      status: 409,
      body: Object.freeze({ error: 'name_update_needed', cardName, label: reading.label }),
    });
  } catch {
    return undefined;
  }
}

/** SEC-INVITE-CAPS: what the owner confirms (fixed text: never the label, I-5). */
const CREATE_LINES = Object.freeze([
  'Create an invite from you. Whoever uses it first is connected with this ID as your contact.',
]);

async function createInvite(
  context: LocalUiContext,
  request: LocalUiRequest,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  const invites = context.invites;
  if (invites === undefined) return UI_NOT_SET_UP;
  if ([...request.query.keys()].length > 0) return INVALID;
  const input = request.input ?? {};
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return INVALID;
  const body = input as JsonObject;
  const keys = Object.keys(body);
  if (keys.some((k) => k !== 'label' && k !== 'long' && k !== 'oldName')) return INVALID;
  // WP-1: only `true` makes the invite under the card's old name.
  if (keys.includes('oldName') && body['oldName'] !== true) return INVALID;
  if (body['oldName'] !== true) {
    const refusal = await nameUpdateNeeded(context);
    if (refusal !== undefined) return refusal;
  }
  let label: string | undefined;
  if (keys.includes('label')) {
    const value: JsonValue | undefined = body['label'];
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_LABEL_CHARS) {
      return INVALID;
    }
    label = value;
  }
  // W4-SHORT-INVITE (D-139 (7)): only `true` asks for the long link.
  if (keys.includes('long') && body['long'] !== true) return INVALID;
  const long = body['long'] === true;
  let prepared: PreparedOwnerAction;
  try {
    prepared = await invites.prepareCreate();
  } catch {
    return UNAVAILABLE;
  }
  if (prepared.status !== 'prepared' || prepared.body.op !== 'invite.create') {
    return UI_NOT_SET_UP;
  }
  const signatures = await owner.sign({ lines: CREATE_LINES }, [
    { kind: 'owner-action', action: prepared.body as unknown as JsonObject },
  ]);
  const first = signatures[0];
  if (signatures.length !== 1 || first === undefined || first.kind !== 'owner-action') {
    return UNAVAILABLE;
  }
  let created: CreatedInvite;
  try {
    created = await invites.createOwner(first.signed, {
      ...(label === undefined ? {} : { label }),
      ...(long ? { long: true as const } : {}),
    });
  } catch (error) {
    if (error instanceof CoreError) {
      if (error.code === 'agent_paused') return AGENT_PAUSED;
      if (error.code === 'name_invalid') return INVALID_LABEL;
      if (error.code === 'identity_missing') return UI_NOT_SET_UP;
      if (CANNOT_SEND_CODES.has(error.code)) return CANNOT_SEND;
    }
    return UNAVAILABLE;
  }
  const { inviteId, inviteUrl, expiresAt, format } = created;
  const short: unknown = created.ownerFingerprint.short;
  const when = rfc3339(expiresAt);
  if (
    typeof inviteUrl !== 'string' ||
    !inviteUrl.startsWith(INVITE_LINK_PREFIX) ||
    typeof short !== 'string' ||
    !FINGERPRINT.test(short) ||
    when === undefined ||
    (format !== 'short' && format !== 'long') ||
    typeof inviteId !== 'string' ||
    !INVITE_ID.test(inviteId)
  ) {
    return UNAVAILABLE;
  }
  return Object.freeze({
    status: 200,
    body: Object.freeze({
      // SEC-INVITE-CAPS: an owner route answers `done` (the presence gate's success word).
      status: 'done',
      inviteUrl,
      shareText: inviteShareText(inviteUrl, expiresAt),
      ownerFingerprint: short,
      expiresAt: when,
      format,
      // W4-PEOPLE-INVITE: the public ID of this invite (as the open list shows it), so the page
      // cancels exactly the invite it made. Never a secret or a lookup ID.
      inviteId,
    }),
  });
}

// --- open invites and cancel (W4-INVITES-LIST) -------------------------------------------------

async function listInvites(
  context: LocalUiContext,
  request: LocalUiRequest,
): Promise<LocalUiResult> {
  if ([...request.query.keys()].length > 0) return INVALID;
  const port = context.invites;
  if (port === undefined) return UI_NOT_SET_UP;
  let open: Awaited<ReturnType<typeof port.list>>;
  try {
    open = await port.list();
  } catch (error) {
    if (error instanceof CoreError && error.code === 'identity_missing') return UI_NOT_SET_UP;
    return UNAVAILABLE;
  }
  const invites: JsonObject[] = [];
  for (const item of open) {
    const when = rfc3339(item.expiresAt);
    if (!INVITE_ID.test(item.inviteId) || when === undefined) continue;
    // The label is the name the invite was made for (a suggested alias, 06 §2.1): text only.
    const name =
      typeof item.label === 'string' &&
      item.label.length > 0 &&
      item.label.length <= MAX_LABEL_CHARS
        ? item.label
        : null;
    invites.push({ inviteId: item.inviteId, name, expiresAt: when });
  }
  const usedRows = await usedInvites(port);
  const used = usedRows.length === 0 ? {} : { used: usedRows };
  if (port.connecting === undefined) {
    return Object.freeze({ status: 200, body: Object.freeze({ invites, ...used }) });
  }
  // W5-INVITE-FEEDBACK: the accepts that wait for the inviter's answer (the invitee side). A read
  // that fails answers none: the open invites still show.
  const connecting: JsonObject[] = [];
  try {
    for (const item of await port.connecting()) {
      const when = rfc3339(item.expiresAt);
      const started = rfc3339(item.startedAt);
      const name: unknown = item.display.name;
      if (typeof item.id !== 'string' || !REF.test(item.id) || when === undefined) continue;
      if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_CHARS) continue;
      connecting.push({
        ref: item.id,
        name,
        expiresAt: when,
        sent: item.sent === true,
        again: item.again === true,
        // REL051-B1 (N2): only while core says this person is blocked here.
        ...(item.blocked === true ? { blocked: true } : {}),
        // REL051-CF1 (R1-CLASS-01, -06): when the accept began, so the app can say "still waiting"
        // and, after a bounded time, "no answer" (also after a restart).
        ...(started === undefined ? {} : { startedAt: started }),
      });
    }
  } catch {
    connecting.length = 0;
  }
  return Object.freeze({ status: 200, body: Object.freeze({ invites, connecting, ...used }) });
}

/** BETA-060-BUGS: the used invites' rows; a read that fails answers none (the open ones still show). */
async function usedInvites(port: LocalUiInviteAcceptPort): Promise<JsonObject[]> {
  if (port.used === undefined) return [];
  const out: JsonObject[] = [];
  try {
    for (const item of await port.used()) {
      const usedAt = rfc3339(item.usedAt);
      if (!INVITE_ID.test(item.inviteId) || usedAt === undefined) continue;
      const name =
        typeof item.name === 'string' && item.name.length > 0 && item.name.length <= MAX_NAME_CHARS
          ? item.name
          : null;
      out.push({ inviteId: item.inviteId, name, usedAt });
    }
  } catch {
    return [];
  }
  return out;
}

async function cancelInvite(
  _context: LocalUiContext,
  body: JsonObject,
  invites: LocalUiInviteDesk | undefined,
): Promise<LocalUiResult> {
  if (invites === undefined) return UI_NOT_SET_UP;
  const keys = Object.keys(body);
  const inviteId = body['inviteId'];
  if (keys.length !== 1 || typeof inviteId !== 'string' || !INVITE_ID.test(inviteId)) {
    return INVALID;
  }
  let outcome: 'cancelled' | 'not_found';
  try {
    outcome = await invites.cancel(inviteId);
  } catch (error) {
    if (error instanceof CoreError && error.code === 'identity_missing') return UI_NOT_SET_UP;
    return UNAVAILABLE;
  }
  if (outcome === 'not_found') return NOT_FOUND;
  return Object.freeze({ status: 200, body: Object.freeze({ status: 'cancelled' }) });
}

/**
 * REL051-B1 (N2): Cancel on an accept that waits (the invite kind, step `cancel-connecting`): body
 * exactly `{"ref"}`, the contact ID the `connecting` row carries. Core drops this agent's staged
 * accepts for it; nothing is signed or sent. 404 when none waits.
 */
async function cancelConnecting(
  _context: LocalUiContext,
  body: JsonObject,
  invites: LocalUiInviteDesk | undefined,
): Promise<LocalUiResult> {
  if (invites === undefined) return UI_NOT_SET_UP;
  const keys = Object.keys(body);
  const ref = body['ref'];
  if (keys.length !== 1 || typeof ref !== 'string' || !REF.test(ref)) return INVALID;
  let outcome: 'cancelled' | 'not_found';
  try {
    outcome = await invites.cancelConnecting(ref);
  } catch (error) {
    if (error instanceof CoreError && error.code === 'identity_missing') return UI_NOT_SET_UP;
    return UNAVAILABLE;
  }
  if (outcome === 'not_found') return NOT_FOUND;
  return Object.freeze({ status: 200, body: Object.freeze({ status: 'cancelled' }) });
}

// --- copy the link again (REL051-B2) -----------------------------------------------------------

/** 404: an open invite stored before links were kept; the owner cancels it and makes a new one. */
const NO_LINK = fixed(404, 'no_link');
/** A short link as core makes it (04 §3.6.2). */
const SHORT_LINK = /^2\.[A-Za-z0-9_-]{43}$/;

async function inviteLink(
  _context: LocalUiContext,
  body: JsonObject,
  invites: LocalUiInviteDesk | undefined,
): Promise<LocalUiResult> {
  if (invites === undefined) return UI_NOT_SET_UP;
  const keys = Object.keys(body);
  const inviteId = body['inviteId'];
  if (keys.length !== 1 || typeof inviteId !== 'string' || !INVITE_ID.test(inviteId)) {
    return INVALID;
  }
  if (invites.link === undefined) return NO_LINK;
  let found: Awaited<ReturnType<NonNullable<LocalUiInviteDesk['link']>>>;
  try {
    found = await invites.link(inviteId);
  } catch (error) {
    if (error instanceof CoreError && error.code === 'identity_missing') return UI_NOT_SET_UP;
    return UNAVAILABLE;
  }
  if (found.status === 'not_found') return NOT_FOUND;
  if (found.status !== 'ok') return NO_LINK;
  const { inviteUrl, format, expiresAt } = found;
  const when = rfc3339(expiresAt);
  // Only the canonical link, in the form its format names, ever reaches the page (fail closed).
  if (
    typeof inviteUrl !== 'string' ||
    !inviteUrl.startsWith(INVITE_LINK_PREFIX) ||
    when === undefined ||
    (format !== 'short' && format !== 'long')
  ) {
    return UNAVAILABLE;
  }
  const code = inviteUrl.slice(INVITE_LINK_PREFIX.length);
  const shaped =
    format === 'short'
      ? SHORT_LINK.test(code)
      : code.length > 0 && code.length <= INVITE_MAX_PAYLOAD_CHARS && PAYLOAD.test(code);
  if (!shaped) return UNAVAILABLE;
  return Object.freeze({
    status: 200,
    body: Object.freeze({
      status: 'ok',
      inviteUrl,
      shareText: inviteShareText(inviteUrl, expiresAt),
      format,
      expiresAt: when,
    }),
  });
}

// --- check ------------------------------------------------------------------------------------

async function checkInvite(
  context: LocalUiContext,
  body: JsonObject,
  invites: LocalUiInviteDesk | undefined,
): Promise<LocalUiResult> {
  if (invites === undefined) return UI_NOT_SET_UP;
  const link = inviteOf(body);
  if (link === 'invalid') return INVALID;
  if (link === 'not_a_link') return INVALID_INVITE;
  let checked: LocalUiCheckedInvite;
  try {
    checked = await invites.check(link);
  } catch (error) {
    return inviteRefusal(error) ?? UNAVAILABLE;
  }
  const contact = contactOut(checked.contact);
  const when = rfc3339(checked.expiresAt);
  if (contact === undefined || when === undefined) return UNAVAILABLE;
  // W5-INVITE-FEEDBACK: "You're already connected to {name}. Connect again?" before Touch ID.
  const already = await existingContact(context, checked.contact.id);
  return Object.freeze({
    status: 200,
    body: Object.freeze({
      status: 'ok',
      contact,
      expiresAt: when,
      ...(already === undefined ? {} : { alreadyContact: already }),
    }),
  });
}

// --- accept -----------------------------------------------------------------------------------

async function acceptInvite(
  context: LocalUiContext,
  request: LocalUiRequest,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  if (context.invites === undefined) return UI_NOT_SET_UP;
  const link = inviteOf(request.input);
  if (link === 'invalid') return INVALID;
  if (link === 'not_a_link') return INVALID_INVITE;
  if ([...request.query.keys()].length > 0) return INVALID;
  return acceptInviteLink(context, link, owner);
}

/**
 * Steps 1 to 3 of 04 §3.6 Accept for a link the caller already bounded (this route's input, or the
 * app host's waiting invite for `POST /api/ui/join/accept`, U3-invite): the same approval action and
 * the same one `approval.decide` on every surface. A `deny` rule or a failed check signs nothing.
 */
export async function acceptInviteLink(
  context: LocalUiContext,
  given: string,
  owner: LocalUiOwnerOperation,
): Promise<LocalUiResult> {
  const port = context.invites;
  if (port === undefined) return UI_NOT_SET_UP;
  // W4-SHORT-INVITE: resolve a short link once, before anything else; every step below uses the
  // resolved invite, so the approval action holds it and nothing fetches it again (08 §1).
  let link: string;
  try {
    link = await port.resolve(given);
  } catch (error) {
    return inviteRefusal(error) ?? UNAVAILABLE;
  }
  const ownerContext = await context.ownerContext();
  if (ownerContext === undefined) return UI_NOT_SET_UP;

  // Step 1 (04 §3.6 Accept): the one codec, schema, expiry, signatures and relays. Nothing stored.
  let contact: PendingContact;
  try {
    contact = await port.check(link);
  } catch (error) {
    return inviteRefusal(error) ?? UNAVAILABLE;
  }
  const shown = contactOut(contact);
  if (shown === undefined) return UNAVAILABLE;
  // Step 2: `contacts.acceptInvites`. A deny signs nothing (the gate answers 409 `refused`).
  if ((await port.decision()) === 'deny') return POLICY_DENIED;

  const action = await port.action(link);
  // IR UX2-d1 M: core's one summary (name, label, ID tag), as the MCP tool and the CLI.
  const summary = acceptInviteSummary(contact);
  const opened = await port.openRequest(action, summary);
  const operation = buildApprovalOperation(
    ownerContext,
    [
      {
        approvalId: opened.approvalId,
        action: action as unknown as JsonValue,
        storedDigest: encodeHex(sha256(canonicalizeToBytes(action))),
        decision: 'approve',
        commitment: false,
        summary,
        requestExpiresAt: opened.expiresAt,
      },
    ],
    { nowSeconds: () => Math.floor(context.now() / 1000) },
  );
  // The owner's presence on this request is the approval (04 §3.6 Accept step 2): one decide.
  const [signature] = await owner.sign({ lines: operation.lines }, [
    { kind: 'owner-action', action: operation.body },
  ]);
  if (signature?.kind !== 'owner-action') return NOT_APPLIED;
  const outcome = await context.applyOwnerAction(signature.signed);
  if (outcome.status !== 'applied') return NOT_APPLIED;

  // W5-INVITE-FEEDBACK: a re-pair (the Contact check starts over once it completes, 04 §2.9).
  const again = (await existingContact(context, contact.id)) !== undefined;
  // Step 3: core uses the applied approval once, then stages and sends the handshake.
  let done: Awaited<ReturnType<typeof port.acceptApproved>>;
  try {
    done = await port.acceptApproved(link, opened.approvalId, action);
  } catch (error) {
    const refusal = inviteRefusal(error);
    if (refusal !== undefined) return refusal;
    throw error;
  }
  if (done.status !== 'started') return NOT_USED;
  const out = contactOut(done.contact) ?? shown;
  return Object.freeze({
    status: 200,
    body: Object.freeze({
      status: 'pending',
      contact: out,
      sent: done.sent,
      ...(again ? { again: true } : {}),
    }),
  });
}

// --- routes -----------------------------------------------------------------------------------

// SEC-INVITE-CAPS (owner decision 18 Nov 2026): the owner's presence makes an invite in the app.
export const inviteCreateRoute: LocalUiOwnerRoute = Object.freeze<LocalUiOwnerRoute>({
  method: 'POST',
  path: INVITE_CREATE_PATH,
  presence: true,
  handler: createInvite,
});

export const inviteCheckRoute: LocalUiInviteRoute = Object.freeze<LocalUiInviteRoute>({
  method: 'POST',
  path: INVITE_CHECK_PATH,
  presence: 'invite',
  step: 'check',
  handler: checkInvite,
});

export const inviteAcceptRoute: LocalUiOwnerRoute = Object.freeze<LocalUiOwnerRoute>({
  method: 'POST',
  path: INVITE_ACCEPT_PATH,
  presence: true,
  handler: acceptInvite,
});

export const invitesListRoute: LocalUiReadRoute = Object.freeze<LocalUiReadRoute>({
  method: 'GET',
  path: INVITES_LIST_PATH,
  presence: false,
  handler: listInvites,
});

export const inviteCancelRoute: LocalUiInviteRoute = Object.freeze<LocalUiInviteRoute>({
  method: 'POST',
  path: INVITE_CANCEL_PATH,
  presence: 'invite',
  step: 'cancel',
  handler: cancelInvite,
});

export const inviteConnectingCancelRoute: LocalUiInviteRoute = Object.freeze<LocalUiInviteRoute>({
  method: 'POST',
  path: INVITE_CONNECTING_CANCEL_PATH,
  presence: 'invite',
  step: 'cancel-connecting',
  handler: cancelConnecting,
});

export const inviteLinkRoute: LocalUiInviteRoute = Object.freeze<LocalUiInviteRoute>({
  method: 'POST',
  path: INVITE_LINK_PATH,
  presence: 'invite',
  step: 'link',
  handler: inviteLink,
});

export const invitesRoutes: readonly LocalUiRoute[] = Object.freeze([
  inviteCreateRoute,
  inviteCheckRoute,
  inviteAcceptRoute,
  invitesListRoute,
  inviteCancelRoute,
  inviteConnectingCancelRoute,
  inviteLinkRoute,
]);
