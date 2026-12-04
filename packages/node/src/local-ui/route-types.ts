// M1-11s-b: the types of a local UI API route (08 §1; 04 §2.5; D-118; I-4).
//
// A route is a method, a path under /api/ui/ and `presence`. A read route (GET) has no presence and
// its handler gets the context and the request. A mutating route (POST, PUT, PATCH, DELETE) must
// declare `presence: true` (routes.ts refuses it otherwise): the approval server's central gate
// checks owner presence before its handler runs, and the handler gets a one-use owner operation that
// signs with the presence this request carried. No handler ever sees the master code, the passkey
// assertion or the session values. M1-11s-c adds a third kind, `presence: 'setup'`, for owner setup
// on the first-run page: no handler, run by the server's own setup gate. MSG-FILES-IO-h (D-134) adds
// a fourth, `presence: 'reveal'`, for Show in Finder only: one fixed POST, no presence, no signing,
// no store write; its handler gets only the checked item ID. UX2-d1 (owner decision 1.1) adds a
// fifth, `presence: 'invite'`, for creating an invite and checking a pasted one: two fixed POSTs, no
// presence, no signing; its handler gets only the parsed body and the invite desk. Accepting an
// invite is an ordinary `presence: true` route. U3-c (D-138, 08 §1) adds the sixth, `presence:
// 'switch'`, for switching the open agent in the app host: one fixed POST, no presence, no signing,
// no handler (the server's switch gate runs it); it writes only `app.json`. U3-c also adds route
// stubs (`stub: true`) for the U3 routes later cards fill: a stub answers 501 `not_available` before
// any presence check and never runs its handler. ATT-APP-ATTACH adds `presence: 'attach'`: one fixed
// POST, no presence, no signing; its handler gets only the parsed body and the attach desk.
import type { InviteLinkResult, PendingContact } from '@4thtech-io/core';
import type { EnvelopeKeys, JsonObject, JsonValue } from '@4thtech-io/crypto';
import { UI_SETTINGS_PATH, type UiSettings } from '@4thtech-io/types/ui-contract/ui-settings';
import type { LocalUiContext } from './context.js';
import type { LocalUiOwnerCodeStep } from './owner-code-paths.js';
import type { LocalUiHistoryStep } from './history-paths.js';
import type { LocalUiHistorySession } from './history-desk.js';
import type { RenameSignOutcome } from '../owner-rename.js';
import type { RelayMigrationOutcome, ServerChangeOutcome } from '../owner-relay-migration.js';
import type { OwnerReview, OwnerSignRequest, OwnerSignature } from '../owner-operation.js';

/**
 * The longest `X-AgentLink-Input` (base64url JSON) an owner route accepts (approval-server.ts). The
 * invite routes derive their one link bound from it (api/invites.ts, IR UX2-d1 L).
 */
export const LOCAL_UI_MAX_INPUT_CHARS = 8192;

/** The methods a read route uses. */
export type LocalUiReadMethod = 'GET';
/** The methods of an owner operation: always behind the presence gate. */
export type LocalUiOwnerMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** What a handler gets from the request: never a header, cookie, body byte or token. */
export interface LocalUiRequest {
  /** The `:name` path parameters, each `[A-Za-z0-9_-]{1,128}`. */
  readonly params: Readonly<Record<string, string>>;
  readonly query: URLSearchParams;
  /**
   * Owner routes only: the operation's input, the JSON sent base64url-encoded in
   * `X-AgentLink-Input` (the body carries the presence proof). Undefined when none was sent.
   * Untrusted: the handler validates it.
   */
  readonly input?: JsonValue;
}

/** A handler's answer, sent as JSON. */
export interface LocalUiResult {
  /** An HTTP status, 200 to 599. */
  readonly status: number;
  readonly body: JsonValue;
}

/**
 * One owner operation with the presence this request carried (04 §2.5, D-68): `sign` runs once,
 * shows nothing (the page was the confirmation), and signs exactly the given objects (one, or the
 * pairs runOwnerGesture allows). A second call throws. A wrong master code throws KeyStoreError
 * `presence_rejected`, which the gate answers as 403 and counts towards the wrong-code backoff.
 */
export interface LocalUiOwnerOperation {
  sign(
    review: OwnerReview,
    requests: readonly OwnerSignRequest[],
  ): Promise<readonly OwnerSignature[]>;
  /**
   * U3-e, the remove gate only: after `sign` signed this gesture's `agent.revoke`, the keys that seal
   * its `revoke` carriers with the owner as sender (04 §3.4.1): the envelope signature, the seal
   * (Nostr kind 13 only) and NIP-44 encryption of this gesture's owner session. Nothing that
   * decrypts. Undefined on every other route, before `sign`, and once the gesture has ended.
   */
  carrierKeys?(): EnvelopeKeys | undefined;
  /**
   * W4-RENAME-REACHES-CONTACTS (D-141; 04 §2.5.1 `agent.label`, §2.6): the one owner operation of a
   * rename that rotates, instead of `sign` (one or the other, once). With the presence this request
   * carried it signs exactly the open agent's next card (keyEpoch + 1, the new label as its name) and
   * then exactly `request.labelBody` (owner-rename.ts signRename); the handler never sees the owner
   * session or the epoch control. Absent outside the app host or without the agent's key items.
   */
  renameAgent?(review: OwnerReview, request: LocalUiRenameRequest): Promise<LocalUiRenameOutcome>;
  /**
   * RELAY-CARD-MIGRATION (04 §2.6; 07 §4.3): the one owner operation of "Update your contact
   * details", instead of `sign` (one or the other, once). With the presence this request carried it
   * signs exactly the open agent's next card with the migrated list (owner-relay-migration.ts
   * signRelayMigration), then core's card-update tells the contacts. The handler never sees the
   * owner session or the epoch control. Absent outside the app host or without the key items.
   */
  updateContactDetails?(review: OwnerReview): Promise<RelayMigrationOutcome>;
  /**
   * NET-OWNER-SET (D-158 (6); 04 §2.6; 07 §4.3 "Use your own servers"): the one owner operation of a
   * server-list change or a reset, instead of `sign` (one or the other, once). With the presence this
   * request carried it signs exactly the open agent's next card with exactly `plan.relays` (the list
   * the route built after testing every server again) and stores `plan.announceDefault` with it
   * (owner-relay-migration.ts signServerChange); then core's card-update tells the contacts. The
   * handler never sees the owner session or the epoch control. Absent outside the app host or
   * without the key items.
   */
  changeServers?(plan: {
    readonly relays: readonly string[];
    readonly announceDefault: boolean;
  }): Promise<ServerChangeOutcome>;
  /**
   * WP-11 (F-1, D-117 A; 04 §2.3.3 "Export: who sees the seeds", §2.5.1 `backup.export`): the one
   * owner operation of saving a recovery kit, instead of `sign` (one or the other, once). Offered
   * only on a route that declares `recoveryKit: true`, whose gate unlocked the owner store for an
   * export, and only for the open agent's LocalUiOptions `recoveryKit`. With the presence this
   * request carried it signs exactly one `backup.export` for the open agent (core prepared it, the
   * server drew its kitId), has core apply it (the audit record) and only then seals the kit into a
   * new file. The handler never sees the owner session, the seeds or the path; it gets the file name,
   * the folder's display name and the new recovery code, which it answers to the page once.
   */
  exportRecoveryKit?(review: OwnerReview): Promise<LocalUiRecoveryKitOutcome>;
  /**
   * UX1113 WP-S2 (04 §2.5 "Touch ID & master code page"), the `check` and `test` steps only: the
   * presence this request carried was verified (and its session already closed); this records the
   * one owner operation and signs nothing.
   */
  presenceChecked?(): void;
  /**
   * WP-S2, the `replace` step only, instead of `sign` (once): stages a new generated master code in
   * `owner-next` for this page session (owner-change-code.ts stageOwnerCodeChange). The `owner` item
   * is untouched. The handler gets the code, which it answers to the page once.
   */
  replaceOwnerCode?(): Promise<LocalUiOwnerCodeOutcome>;
  /** WP-S2, the `finish` step only (once): the staged item, opened by the code typed back, replaces the `owner` item. */
  finishOwnerCode?(): Promise<'done' | 'unconfirmed'>;
}

/** WP-S2: how staging a new master code ended. */
export type LocalUiOwnerCodeOutcome =
  | { readonly status: 'staged'; readonly code: string }
  /** A leftover `owner-next` item: nothing was written (the terminal step finishes it). */
  | { readonly status: 'unfinished' };

/** WP-11: how saving a recovery kit ended (route-types.ts `exportRecoveryKit`). */
export type LocalUiRecoveryKitOutcome =
  | {
      readonly status: 'saved';
      /** The kit's file name, `agentlink-recovery-kit-YYYY-MM-DD[-n].alkk`. */
      readonly file: string;
      /** Where it is, as shown: `Downloads` or `Home`. Never a full path. */
      readonly folder: 'Downloads' | 'Home';
      /** The new recovery code, 24 characters in six groups of four (`XXXX-…`), for display once. */
      readonly code: string;
    }
  /** Core did not apply the signed `backup.export`: nothing was sealed. */
  | { readonly status: 'not_applied' }
  /** The kit could not be written (no file is left behind). */
  | { readonly status: 'failed' };

/** D-141: what the rename route hands the gate: the new label and the `agent.label` core prepared. */
export interface LocalUiRenameRequest {
  readonly label: string;
  readonly labelBody: JsonObject;
}

/** D-141: how the rename gesture ended (owner-rename.ts). */
export type LocalUiRenameOutcome = RenameSignOutcome;

export interface LocalUiReadRoute {
  readonly method: LocalUiReadMethod;
  readonly path: string;
  readonly presence: false;
  /**
   * W4-LIVE-STATUS (D-143): a `text/event-stream` read. The server runs it after the read gate
   * (session, CSRF, Host, Origin, fetch metadata) through its own events gate; `handler` is not used.
   */
  readonly stream?: true;
  readonly handler: (context: LocalUiContext, request: LocalUiRequest) => Promise<LocalUiResult>;
}

export interface LocalUiOwnerRoute {
  readonly method: LocalUiOwnerMethod;
  readonly path: string;
  readonly presence: true;
  /**
   * U3-c: a reserved route whose card has not landed. The server answers 501 `not_available` after
   * the session, CSRF, Origin, fetch-metadata, content-type and generation checks, before the
   * presence gate; the handler never runs.
   */
  readonly stub?: true;
  /**
   * WP-11: the recovery-kit export route. Its gate unlocks the owner store for an export
   * (unlockForExport) and offers `exportRecoveryKit` instead of `sign`; no other route does.
   */
  readonly recoveryKit?: true;
  /** UX1113 WP-S2: one owner-code step, only at its fixed path (owner-code-paths.ts). */
  readonly ownerCode?: LocalUiOwnerCodeStep;
  /**
   * RET-4 (D-148; 04 §4.2): the Delete history finish route only, at HISTORY_FINISH_PATH. The gate
   * verifies presence as for every owner route, `sign` refuses everything, and the handler marks the
   * one owner operation with `presenceChecked` before it schedules the bound plan; the context
   * carries this page session's history desk.
   */
  readonly historyFinish?: true;
  /**
   * U3-invite: a read-only check run after the generation check and before the presence gate. A
   * result refuses the request with it (the owner store is never opened, nothing is signed); the
   * handler still checks again after presence. Undefined lets the request on.
   */
  readonly precheck?: (
    context: LocalUiContext,
    request: LocalUiRequest,
  ) => Promise<LocalUiResult | undefined>;
  /**
   * NET-ANNOUNCE-OPTOUT (IR NET-OWNER-SET L6; 04 §2.6, 11 §5.14 C5): the one line the OS presence
   * sheet names this operation with (Touch ID's prompt detail), read after the precheck let the
   * request on. A fixed string of the route's own words and counts, never request or server text;
   * undefined keeps the sheet's generic reason. Display only: it binds nothing (04 §2.3.4).
   */
  readonly sheetDetail?: (context: LocalUiContext, request: LocalUiRequest) => string | undefined;
  readonly handler: (
    context: LocalUiContext,
    request: LocalUiRequest,
    owner: LocalUiOwnerOperation,
  ) => Promise<LocalUiResult>;
}

/** M1-11s-c: the two steps of owner setup on the first-run page. */
export type LocalUiSetupStep = 'begin' | 'finish';

/**
 * M1-11s-c: an owner setup route (D-120 (1)). It has no page handler: the approval server's own
 * setupGate runs the step (approval-server.ts, owner-setup.ts), so no page file ever touches the
 * owner seed, the PRF output or the master code. Only POST, only under /api/ui/first-run/, one route
 * per step (routes.ts). Reached only while no owner exists anywhere.
 */
export interface LocalUiSetupRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'setup';
  readonly step: LocalUiSetupStep;
}

/** M1-PAY-CONFIRM-a: the two steps of a paid-action confirmation (04 §2.5.3). */
export type LocalUiPayConfirmStep = 'begin' | 'finish';

/**
 * M1-PAY-CONFIRM-a: a paid-action confirmation route (04 §2.5.3, D-132). Like a setup route it has
 * no page handler: the approval server's own payConfirmGate runs the step (approval-server.ts,
 * pay-confirm.ts), so no page file ever touches the challenge, the assertion, the master code or
 * the owner key. Only POST, only under /api/ui/pay-confirm/, one route per step (routes.ts).
 */
export interface LocalUiPayConfirmRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'pay-confirm';
  readonly step: LocalUiPayConfirmStep;
}

/** W4-ONE-TOUCH: the two steps of "New agent" with one gesture (04 §2.8, D-140). */
export type LocalUiCreateAgentStep = 'begin' | 'finish';

/** W4-ONE-TOUCH (08 §1): the two fixed paths of New agent with one gesture. */
export const CREATE_AGENT_PATHS: Readonly<Record<LocalUiCreateAgentStep, string>> = Object.freeze({
  begin: '/api/ui/agents/begin',
  finish: '/api/ui/agents',
});

/**
 * W4-ONE-TOUCH (D-140; 08 §1 `POST /api/ui/agents/begin` and `POST /api/ui/agents`): creating an
 * agent (and connecting its AI app) with one gesture. Like a pay-confirm route it has no page
 * handler: the approval server's own createAgentGate runs the step, so no page file ever touches the
 * held seed, the challenge, the assertion, the master code or the owner key. Only POST, only these
 * two paths, one route per step (routes.ts).
 */
export interface LocalUiCreateAgentRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'create-agent';
  readonly step: LocalUiCreateAgentStep;
}

/**
 * MSG-FILES-IO-h: the checked reveal a reveal handler may call (local-ui/reveal-file.ts, built by the
 * server): the Inbox folder from the rules in force and the saved name from the store. It resolves,
 * opens once without following a link, checks the handle, and only then runs the OS revealer.
 */
export type LocalUiRevealFile = (
  inboxFolder: string,
  savedName: string,
) => Promise<'shown' | 'not_found' | 'refused' | 'unavailable' | 'not_opened'>;

/**
 * MSG-FILES-IO-h (D-134): Show in Finder, the one route kind that changes nothing and needs no owner
 * presence but is not a read. Only `POST /api/ui/files/received/reveal`, registered once
 * (routes.ts). The server's reveal gate runs after the same session, CSRF, Origin, fetch-metadata
 * and octet-stream checks as every write, parses the body itself (exactly `{"id":"<item ID>"}`) and
 * hands the handler only that checked ID: never the request, a header, a query or a body byte. The
 * handler signs nothing and writes nothing; the reveal runs one fixed OS action on a file the store
 * recorded inside the Inbox folder (04 §4).
 */
export interface LocalUiRevealRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'reveal';
  readonly handler: (
    context: LocalUiContext,
    itemId: string,
    reveal: LocalUiRevealFile,
  ) => Promise<LocalUiResult>;
}

/**
 * WP-R2b (04 §2.3.3 "Kit record"): Show in Finder for the recorded recovery kit. Like the reveal kind
 * it changes nothing and needs no owner presence, but it takes no input at all: only
 * `POST /api/ui/backup/reveal`, registered once (routes.ts). The server's kit-reveal gate runs after
 * the same session, CSRF, Origin, fetch-metadata, octet-stream and generation checks as every write,
 * refuses a query, an `X-AgentLink-Input` or presence header and any body byte, and hands the
 * handler only the context: the file is the kit record's own, checked by kit-record.ts
 * revealKitFile, and its path is never answered.
 */
export interface LocalUiKitRevealRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'kit-reveal';
  readonly handler: (context: LocalUiContext) => Promise<LocalUiResult>;
}

/**
 * RET-4 (D-148; 08 §1 "The delete sheet"): the history kind. Begin (plan on the server, a ticket for
 * this page session), Undo and Status: no presence, nothing signed, nothing deleted (the delete is
 * the finish route's, behind presence). Only POST at the step's fixed path (history-paths.ts), once
 * each. The server's history gate runs it after the same session, CSRF, Origin, fetch-metadata and
 * octet-stream checks as every write, refuses a query, an operation input or a presence header, and
 * parses the body itself (one strict JSON object, at most 32 KiB). The handler gets that object and
 * this page session's desk only.
 */
export interface LocalUiHistoryRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'history';
  readonly step: LocalUiHistoryStep;
  readonly handler: (
    context: LocalUiContext,
    body: JsonObject,
    history: LocalUiHistorySession,
  ) => Promise<LocalUiResult>;
}

/**
 * RET-4 (08 §1 "Free up space"): Show in Finder for the Inbox folder. Like the kit-reveal kind it
 * changes nothing and takes no input at all: only `POST /api/ui/storage/inbox/reveal`, registered
 * once; FILES-REVEAL adds `POST /api/ui/files/send-folder/reveal` (the ID's own pinned Send folder),
 * the same kind with a second fixed path; the server runs it through the kit-reveal gate's checks (no query, input, presence header or
 * body byte). The handler gets the context only; the folder is the rules' own setting.
 */
export interface LocalUiInboxRevealRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'inbox-reveal';
  readonly handler: (context: LocalUiContext) => Promise<LocalUiResult>;
}

/** UX2-d1: the steps of the invite kind (U3-invite adds `dismiss`, "Not now" on the join screen). */
export type LocalUiInviteStep = 'check' | 'dismiss' | 'cancel' | 'cancel-connecting' | 'link';

/** UX2-d1: a pasted invite after core's accept step 1 (04 §3.6): who it is and its expiry. */
export interface LocalUiCheckedInvite {
  readonly contact: PendingContact;
  /** Unix seconds, from the link (advisory on this side, 04 §3.6). */
  readonly expiresAt: number;
}

/**
 * UX2-d1: what an invite-kind handler may call (context.ts inviteDesk, built by the server over the
 * core client). `create` is core `createInvite`; `check` is core's accept step 1 only (the one D-69
 * codec, strict schema, expiry, both card signatures, name and relay URL rule) and stores nothing.
 * Neither signs, pairs or reaches the owner store. The link holds the invite secret: never log it.
 */
export interface LocalUiInviteDesk {
  check(link: string): Promise<LocalUiCheckedInvite>;
  /** W4-INVITES-LIST: core `cancelInvite` (04 §3.6.2: an owner action on the local page). */
  cancel(inviteId: string): Promise<'cancelled' | 'not_found'>;
  /**
   * REL051-B1 (N2): core `contacts.cancelConnecting`: drops this agent's accepts that wait for that
   * contact's answer (its staged invitee pairings). Signs and sends nothing.
   */
  cancelConnecting(ref: string): Promise<'cancelled' | 'not_found'>;
  /**
   * REL051-B2: core `inviteLink`, the kept link of one open invite (Copy link, Show link). The link
   * carries the invite secret: answered only to the page, never logged. Optional so older fakes stay
   * valid; without it the route answers `no_link`.
   */
  link?(inviteId: string): Promise<InviteLinkResult>;
}

/**
 * UX2-d1 (owner decision 1.1; 08 §1): creating an invite, and checking a pasted one before
 * connecting, need no owner presence, as the MCP tool does not (04 §3.6 sets no invite policy).
 * Only `POST /api/ui/invites` (step `create`) and `POST /api/ui/invites/check` (step `check`), each
 * registered once (routes.ts). The server's invite gate runs after the same session, CSRF, Origin,
 * fetch-metadata and octet-stream checks as every write, refuses a query, an operation input or a
 * presence header, rate-limits `create`, parses the body itself (one strict JSON object) and hands
 * the handler only that object and the desk: never the request, a header or the client.
 */
export interface LocalUiInviteRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'invite';
  readonly step: LocalUiInviteStep;
  readonly handler: (
    context: LocalUiContext,
    body: JsonObject,
    invites: LocalUiInviteDesk | undefined,
  ) => Promise<LocalUiResult>;
}

/**
 * AGREE-NODE (D-160 "Ask to confirm"; 08 §1): the fixed paths of the `terms-answer` kind. `ask` and
 * `change` prepare an ask (core builds the statement offer with `recordWhenAccepted` and its one
 * pending request) and `review` re-reads one (or prepares a confirm) for the presence sheet: they
 * commit nothing. `send` runs an ask (or confirm) the owner already approved with presence. `decline`
 * and `withdraw` send one free `reject`. None of them signs anything or opens the owner store.
 */
export const TERMS_PATHS = Object.freeze({
  ask: '/api/ui/terms/ask',
  change: '/api/ui/terms/change',
  review: '/api/ui/terms/review',
  send: '/api/ui/terms/send',
  decline: '/api/ui/terms/decline',
  withdraw: '/api/ui/terms/withdraw',
  // Wave B audit F1: dismiss a pending ask or change request (the sheet's close, or Dismiss on an
  // AI-prepared one). No presence: it only takes authority away.
  cancel: '/api/ui/terms/cancel',
  // Fable 0.5.21 L1: the approved asks the app could not send, listed with Try again and Discard.
  unsent: '/api/ui/terms/unsent',
  // PROOF-ADD-OWN-a (08 §1 "Add proof"; 04 §2.5.3): Add proof on the owner's own sent message
  // reuses this gate. `proofAdd` prepares one pending request (commits nothing), `proofAddSend`
  // runs only a request the owner approved in the pay sheet, `proofAddCancel` takes it away.
  proofAdd: '/api/ui/proofs/add',
  proofAddSend: '/api/ui/proofs/add/send',
  proofAddCancel: '/api/ui/proofs/add/cancel',
} as const);

export type LocalUiTermsStep = keyof typeof TERMS_PATHS;

/**
 * AGREE-NODE: Confirm, an ordinary owner route (`presence: true`): the owner's presence signs one
 * `approval.decide` for the reviewed accept, bound to its `actionDigest` (08 §1).
 */
export const TERMS_CONFIRM_PATH = '/api/ui/terms/confirm';

/**
 * AGREE-NODE (08 §1 "Ask to confirm"): the `terms-answer` kind. Only POST, only at TERMS_PATHS, one
 * route per step (routes.ts). The server's terms gate runs after the same session, CSRF, Origin,
 * fetch-metadata, octet-stream and generation checks as every write, refuses a query, an operation
 * input and a presence header, parses one strict JSON object and hands the handler only that object
 * and the context (its `terms` port): never the request, a header or the client. No owner presence,
 * nothing signed, never the owner store (I-4): what commits the owner is the presence sheet.
 */
export interface LocalUiTermsRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'terms-answer';
  readonly step: LocalUiTermsStep;
  readonly handler: (context: LocalUiContext, body: JsonObject) => Promise<LocalUiResult>;
}

/** ATT-APP-ATTACH (08 §1 "Attach a file"): the fixed path of the attach kind. */
export const ATTACH_PATH = '/api/ui/attach';

/** ATT-APP-ATTACH: one attached file as the route checked it (allowed type, light UTF-8 text). */
export interface LocalUiAttachFile {
  /** The name as the owner's file had it (the desk sanitises it again before writing). */
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** ATT-APP-ATTACH: what the attach route hands the desk. */
export interface LocalUiAttachRequest {
  /** The contact's agent ID (`0x` + 40 lowercase hex). */
  readonly to: string;
  /** The owner's note; may be empty. */
  readonly text: string;
  readonly files: readonly LocalUiAttachFile[];
  /**
   * IR-ATTACH-1 F-4: the page's ID for this message, the same on a retry, passed to core as
   * `clientRequestId` so a retry after a lost answer does not send twice.
   */
  readonly requestId?: string;
}

/** ATT-APP-ATTACH: why an attached message was not sent (fixed codes, never a path or a name). */
export type LocalUiAttachRefusal =
  | 'type'
  | 'no_folder'
  | 'folder_unavailable'
  | 'not_found'
  | 'not_ready'
  | 'policy'
  | 'too_large'
  | 'storage'
  | 'busy'
  | 'paused'
  | 'failed';

export type LocalUiAttachOutcome =
  | { readonly status: 'sent' | 'queued' | 'not_delivered' }
  | { readonly status: 'refused'; readonly reason: LocalUiAttachRefusal };

/**
 * ATT-APP-ATTACH: the attach kind's one write (local-ui/attach-desk.ts, built by the server over the
 * core client): the files into the open ID's allowed Send folder, then core's ordinary send under
 * the policy in force. It signs nothing, changes no rule and is never reachable from MCP (I-4).
 */
export interface LocalUiAttachDesk {
  send(request: LocalUiAttachRequest): Promise<LocalUiAttachOutcome>;
}

/**
 * ATT-APP-ATTACH (08 §1; proposed, owner confirms at merge): the owner attaches light text files in
 * a conversation and sends them. Only `POST /api/ui/attach`, registered once (routes.ts). The
 * server's attach gate runs after the same session, CSRF, Origin, fetch-metadata and octet-stream
 * checks as every write, refuses a query, an operation input or a presence header, reads at most
 * ATTACH_MAX_BODY_BYTES, parses one strict JSON object and hands the handler only that object and
 * the desk. No owner presence, as for a message the owner's AI sends (the policy in force applies,
 * D-70); nothing is signed.
 */
export interface LocalUiAttachRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'attach';
  readonly handler: (
    context: LocalUiContext,
    body: JsonObject,
    desk: LocalUiAttachDesk | undefined,
  ) => Promise<LocalUiResult>;
}

/**
 * NET-PRECHECK (08 §1 `POST /api/ui/network/test`; 04 §4; 07 §4.3): the server Test under Advanced ›
 * Message network › Your servers. Only that path, registered once (routes.ts). The server's
 * net-test gate runs after the same session, CSRF, Origin, fetch-metadata and octet-stream checks
 * as every write, refuses a query, an operation input or a presence header, reads at most
 * NETWORK_TEST_MAX_BODY_BYTES, parses one strict JSON object and hands the handler only that
 * object. No owner presence: it changes nothing, signs nothing with an ID key and writes nothing;
 * it only opens outbound connections under the relay URL rule (api/network-test.ts). Never MCP.
 */
export const NETWORK_TEST_PATH = '/api/ui/network/test';
/** The largest body the net-test gate reads: 8 addresses of at most 256 characters, with room. */
export const NETWORK_TEST_MAX_BODY_BYTES = 8192;

export interface LocalUiNetworkTestRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'net-test';
  readonly handler: (context: LocalUiContext, body: JsonObject) => Promise<LocalUiResult>;
}

/** U3-c: the fixed path of the switch kind (08 §1). */
export const AGENTS_SWITCH_PATH = '/api/ui/agents/switch';

/**
 * U3-c (D-138; 08 §1; 04 §2.5 "Several agents in one app"): switching the open agent, the sixth named
 * route kind. Only `POST /api/ui/agents/switch`, registered once (routes.ts), with no handler: the
 * server's switch gate runs after the same session, CSRF, Origin, fetch-metadata and octet-stream
 * checks as every write, refuses a query, an operation input or a presence header, parses the body
 * itself (exactly `{"name","generation"}`) and asks the app host to switch. It takes no presence,
 * signs nothing and writes only `~/.agentlink/app.json`. Outside the app host it answers
 * `not_available`.
 */
export interface LocalUiSwitchRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'switch';
}

/** U3-e: the fixed path of the remove kind (08 §1). */
export const AGENTS_REMOVE_PATH = '/api/ui/agents/remove';

/**
 * U3-e (D-138; 08 §1; 04 §2.5 "Removing an agent"): removing an agent, the seventh named route kind.
 * Only `POST /api/ui/agents/remove`, registered once (routes.ts), with no handler: the server's
 * remove gate runs it after the same session, CSRF, Origin, fetch-metadata, octet-stream and
 * generation checks as every write. It needs owner presence, checked against the owner the removed
 * agent's own card names, and signs `agent.revoke` (and, with contacts, its `revoke` carriers) in
 * one gesture, inside the agent's exclusive folder lock (api/agents-remove.ts). Outside the app host
 * it answers `not_available`.
 */
export interface LocalUiRemoveRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'remove';
}

/**
 * U3-invite (08 §4 "One step from an invite link"): `agentlink join` handing an invite to an app
 * host that is already running, the eighth named route kind. Only `POST /api/ui/join/handoff`,
 * registered once (routes.ts), with no handler: the server's handoff gate runs it BEFORE the session
 * gate, because the caller is a local process, not the page. It accepts only the host's handoff
 * token (32 random bytes, in `X-AgentLink-Handoff`, compared in constant time; not the page's
 * session token), refuses any request with an `Origin`, any `Sec-Fetch-*` header, a cookie, a CSRF
 * value or a query, takes at most one handoff per 5 s, runs Accept step 1 again, stores the waiting
 * invite, signs nothing, and opens the join screen through the OS opener. The token grants nothing
 * else. Outside the app host it answers `not_available`.
 */
export interface LocalUiHandoffRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'handoff';
}

/** WP-11 (08 §1 Backup): the Backup page's read and the recovery-kit export (a presence route). */
export const BACKUP_PATH = '/api/ui/backup';
export const BACKUP_EXPORT_PATH = '/api/ui/backup/export';

/** W4-PAUSE: the fixed paths of Pause (its own kind) and Resume (a presence route) (08 §1). */
export const AGENTS_PAUSE_PATH = '/api/ui/agents/pause';
export const AGENTS_RESUME_PATH = '/api/ui/agents/resume';

/**
 * W4-PAUSE (D-143 (5); 08 §1 `POST /api/ui/agents/pause`; 04 §2.5 "Live status and Pause"; gestures
 * decided by Tali in chat, 2026-10-30, Decision 50 (Q-143-1); proposed, owner confirms at merge):
 * pausing the open agent, the tenth named route kind. Only `POST /api/ui/agents/pause`, registered
 * once (routes.ts), with no handler: the server's pause gate runs it after the same session, CSRF,
 * Origin, fetch-metadata and octet-stream checks as every write, refuses a query, an operation input
 * or a presence header, parses the body itself (exactly `{"generation"}`, a number) and writes only
 * the open agent's pause row. It takes no presence and signs nothing: stopping never adds authority
 * (like `switch`). Resume is a presence route that signs `agent.resume` (api/agents-pause.ts).
 * Outside the app host it answers `not_available`.
 */
export interface LocalUiPauseRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'pause';
}

/** W4-SHELL-V2: the fixed path of the ui-settings kind (08 §1, proposed). */
export const UI_SETTINGS_WRITE_PATH = UI_SETTINGS_PATH;

/**
 * W4-SHELL-V2 (Decisions 49–51; 08 §1, proposed): saving the app's own UI settings (Under the hood,
 * the section menu), the ninth named route kind. Only `PUT /api/ui/ui-settings`, registered once
 * (routes.ts). The server's ui-settings gate runs after the same session, CSRF, Origin,
 * fetch-metadata and octet-stream checks as every write, refuses a query, an operation input or a
 * presence header, and parses the body itself (one strict JSON object of allowlisted booleans,
 * @4thtech-io/types ui-contract/ui-settings). No owner presence and nothing signed: it changes how
 * the app looks, never a policy, key or approval (I-4). The handler gets only the checked change.
 */
export interface LocalUiUiSettingsRoute {
  readonly method: 'PUT';
  readonly path: string;
  readonly presence: 'ui-settings';
  readonly handler: (context: LocalUiContext, change: UiSettings) => Promise<LocalUiResult>;
}

/** UX1113-R1 (D-147): the steps of the restore kind, each at one fixed path (04 §2.3.3). */
export const RESTORE_PATHS = Object.freeze({
  found: '/api/ui/restore/found',
  upload: '/api/ui/restore/upload',
  header: '/api/ui/restore/header',
  presence: '/api/ui/restore/presence',
  open: '/api/ui/restore/open',
  check: '/api/ui/restore/check',
  cancel: '/api/ui/restore/cancel',
  applyBegin: '/api/ui/restore/apply/begin',
  applyFinish: '/api/ui/restore/apply/finish',
  /**
   * REL051-CF3: the master code first run or a restore just showed, again for the same page session
   * after a reload (or what to say instead); and "I saved it". Restore-kind gate, no input, no body.
   */
  codeShow: '/api/ui/master-code/show',
  codeSaved: '/api/ui/master-code/saved',
} as const);

export type LocalUiRestoreStep = keyof typeof RESTORE_PATHS;

/**
 * UX1113-R1 (D-147; 04 §2.3.3 "Restore in the app"; 08 §1): restoring from a recovery kit, the
 * eleventh named route kind. Eleven fixed paths (RESTORE_PATHS; REL051-CF3 added the two master-code steps), each registered once, `found` a GET
 * and the rest POSTs, with no handler: the server's restore gate runs them after the session, CSRF,
 * Host, fetch-metadata (and, for a POST, Origin and octet-stream) checks, refuses a query, and hands
 * the restore engine (recovery-kit-restore.ts) only the page session, the parsed
 * `X-AgentLink-Input` and the body bytes (the recovery code, the presence proof, the WebAuthn
 * response or the uploaded kit). No page file and no MCP handler reaches the engine (I-4; the
 * import fence). It works with no agent open and needs no generation: it changes no open agent.
 */
export interface LocalUiRestoreRoute {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly presence: 'restore';
  readonly step: LocalUiRestoreStep;
}

/** OWNER-START-OVER (D-153): the steps of the start-over kind, each at one fixed path (04 §2.5.4). */
export const START_OVER_PATHS = Object.freeze({
  state: '/api/ui/start-over/state',
  begin: '/api/ui/start-over/begin',
  finish: '/api/ui/start-over/finish',
} as const);

export type LocalUiStartOverStep = keyof typeof START_OVER_PATHS;

/**
 * OWNER-START-OVER (D-153; 04 §2.5.4 "Start over on this computer"; 08 §1): "Forgot your master
 * code? Start over on this computer". Three fixed paths (START_OVER_PATHS), each registered once,
 * `state` a GET and the others POSTs, with no handler: the server's start-over gate runs them after
 * the session, CSRF, Host and fetch-metadata (and, for a POST, Origin and octet-stream) checks,
 * refuses a query, and hands the start-over engine (start-over.ts) only the page session, the parsed
 * `X-AgentLink-Input`, the presence mode and the body (a passkey creation). No page file and no MCP
 * handler reaches the engine (I-4). Only the app host offers it (the open ID must be closed first).
 */
export interface LocalUiStartOverRoute {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly presence: 'start-over';
  readonly step: LocalUiStartOverStep;
}

/**
 * R1-SEC-16 (routes.ts rule: a GET is a read; a change is a POST with Origin and an octet-stream
 * body): the display marks, the `mark` kind. Only at MARK_PATHS: the auto-save notice's dismiss
 * (D-142) and a contact's former-name seen mark (D-141), each registered once. The server's mark
 * gate runs after the same session, CSRF, Origin, fetch-metadata, octet-stream and generation checks
 * as every write, refuses a query, an `X-AgentLink-Input` or presence header and any body byte, and
 * hands the handler only the context and the route parameters. No owner presence, nothing signed:
 * display state only (07 §3: nothing is decided from it). ATT-SENDFOLDER-FIX: the one exception is
 * `/api/ui/files/send-folder`, which may also create an empty 0700 folder under ~/AgentLink (the Send
 * folder or a fresh Send-N, never through a link) and answers its path; it changes no rules and
 * signs nothing, so allowing that folder is still the presence-gated Files confirm (I-4).
 */
export interface LocalUiMarkRoute {
  readonly method: 'POST';
  readonly path: string;
  readonly presence: 'mark';
  readonly handler: (
    context: LocalUiContext,
    params: Readonly<Record<string, string>>,
  ) => Promise<LocalUiResult>;
}

/** R1-SEC-16: the only paths of the mark kind. */
export const MARK_PATHS: readonly string[] = Object.freeze([
  '/api/ui/files/auto-save-notice/dismiss',
  '/api/ui/contacts/:ref/name-seen',
  // ATT-SENDFOLDER-FIX: Home's Send folder banner sets up the folder (api/files.ts). It makes at
  // most one empty 0700 folder under ~/AgentLink and changes no rules: allowing it is the ordinary
  // review and the presence-gated confirm.
  '/api/ui/files/send-folder',
  // N4: the notification centre's read marks (display state only).
  '/api/ui/notifications/:id/read',
  '/api/ui/notifications/read-all',
  '/api/ui/notifications/refresh',
  // PROOF-ADD-OWN-a (0.5.22 T4-d): Get free test credits, the same free test credits claim the AI's
  // first proof makes (testnets only, once per agent and vault, the faucet's own limits). It moves
  // none of the owner's money and changes no rules.
  '/api/ui/proofs/free-credits',
  // UPD-5: "Update now" and "Restart now" in Settings › Updates (api/app-update.ts). They pass no
  // value; the desktop shell installs only the update it verified itself.
  '/api/ui/app-update/install',
  '/api/ui/app-update/restart',
  // PROOF-LIST-DETAIL: Check proof (reads only) and Save proof file (core's default pack with no
  // content key, recipient or device receipt, which the MCP tool saves without an approval too;
  // written as a new 0600 file into the rules' proofs folder, never overwriting). Neither signs,
  // changes rules or sends anything.
  '/api/ui/proofs/:id/verify',
  '/api/ui/proofs/:id/export',
]);

export type LocalUiRoute =
  | LocalUiMarkRoute
  | LocalUiRestoreRoute
  | LocalUiStartOverRoute
  | LocalUiPauseRoute
  | LocalUiUiSettingsRoute
  | LocalUiHandoffRoute
  | LocalUiRemoveRoute
  | LocalUiSwitchRoute
  | LocalUiReadRoute
  | LocalUiOwnerRoute
  | LocalUiSetupRoute
  | LocalUiPayConfirmRoute
  | LocalUiCreateAgentRoute
  | LocalUiRevealRoute
  | LocalUiKitRevealRoute
  | LocalUiHistoryRoute
  | LocalUiInboxRevealRoute
  | LocalUiInviteRoute
  | LocalUiAttachRoute
  | LocalUiNetworkTestRoute
  | LocalUiTermsRoute;

/**
 * The shared fixed answers of the page read routes (M1-11c; the same codes as Activity, #417). A
 * page's success answer is 200 with its own body. Never an error's text in any of these.
 */
const answer = (status: number, error: string): LocalUiResult =>
  Object.freeze({ status, body: Object.freeze({ error }) });

/** 409: no agent on this computer yet (the page shows its not-set-up state). */
export const UI_NOT_SET_UP: LocalUiResult = answer(409, 'not_set_up');
/** 400: a query parameter is unknown, repeated or malformed; the input is never echoed. */
export const UI_INVALID_QUERY: LocalUiResult = answer(400, 'invalid_query');
/**
 * 503: the data could not be read just now (the store or a proof network did not answer); the page
 * says "try again in a minute". An unexpected failure stays 500 `failed`.
 */
export const UI_UNAVAILABLE: LocalUiResult = answer(503, 'unavailable');

/** A page stub's answer until its card fills it. */
export const NOT_IMPLEMENTED: LocalUiResult = Object.freeze({
  status: 501,
  body: Object.freeze({ error: 'not_implemented' }),
});

/** U3-c: the answer of a reserved U3 route until its card fills it (501). */
export const NOT_AVAILABLE: LocalUiResult = Object.freeze({
  status: 501,
  body: Object.freeze({ error: 'not_available' }),
});

/** U3-c: a reserved read route (`GET`), answering 501 `not_available`. */
export const readStub = (path: string): LocalUiReadRoute =>
  Object.freeze<LocalUiReadRoute>({
    method: 'GET',
    path,
    presence: false,
    handler: () => Promise.resolve(NOT_AVAILABLE),
  });

/**
 * U3-c: a reserved owner route (`POST`, presence), answering 501 `not_available` before the presence
 * gate; its handler is never run (approval-server.ts).
 */
export const ownerStub = (path: string): LocalUiOwnerRoute =>
  Object.freeze<LocalUiOwnerRoute>({
    method: 'POST',
    path,
    presence: true,
    stub: true,
    handler: () => Promise.resolve(NOT_AVAILABLE),
  });

/** A read stub for one page: `GET /api/ui/<page>` answering 501. */
export const pageStub = (page: string): LocalUiReadRoute =>
  Object.freeze<LocalUiReadRoute>({
    method: 'GET',
    path: `/api/ui/${page}`,
    presence: false,
    handler: () => Promise.resolve(NOT_IMPLEMENTED),
  });
