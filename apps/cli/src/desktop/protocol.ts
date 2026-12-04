// WP-D3 (desktop plan rev. 1, Decision 2, §2): the private pipe between the desktop app's shell
// (Electron main, apps/desktop) and its core desktop host (this package, dist/desktop/host.js).
//
// SHARED SCHEMA. This module is self-contained on purpose (no imports, no Node API) so that the
// shell's copy (apps/desktop/src/shared/protocol.ts, WP-D2) can be reconciled with it line by line
// at integration; a test there and here should keep the two equal. Until then THIS file is what
// the core accepts and sends.
//
// Transport: the core's inherited fd 3 (a pipe or socket the shell created; never a file or a
// terminal). JSON lines: one UTF-8 JSON object per line, ended by "\n", at most MAX_PIPE_LINE_BYTES
// bytes before the "\n". Every message carries `v: 1` and `type`, and EXACTLY the keys listed for its
// type (no extra key, no missing key, no prototype trick). Anything else is rejected and dropped
// without echoing any of it anywhere.
//
// Core -> shell:
//   {"v":1,"type":"ready","sessionUrl":"http://localhost:<port>/<path>?t=<43 base64url>"}
//       A fresh one-shot session link for the window (BrowserWindow.loadURL only). Sent once the
//       host listens, and again whenever the core opens a page (a `show`, an accepted `invite`, a
//       terminal `agentlink join` handing an invite over). <path> is one of SESSION_PATHS. The link
//       exists only on this pipe: never stdout, stderr, a log, a file, a title or a notification.
//   {"v":1,"type":"status","state":"starting|running|closing","counts":{"openPages":n,"waitingApprovals":n}}
//       Numbers and fixed states only (tray). Sent when any of them changes.
//   {"v":1,"type":"approval-waiting","count":n}
//       Requests waiting for the owner (a notification with no text). Sent when the count changes.
//   {"v":1,"type":"invite-result","outcome":<INVITE_OUTCOMES>}            (proposed at WP-D3)
//       What happened to the shell's last `invite` (a fixed word; never the link or the name).
//   {"v":1,"type":"stopped","reason":<STOP_REASONS>}                      (proposed at WP-D3)
//       The last message before the core exits.
//   {"v":1,"type":"app-update-check"}                                       (DESK051-UPD)
//       The person chose "Check for updates" in Settings. No other key.
//   {"v":1,"type":"notify","kind":<NOTIFY_KINDS>,"count":n,"name":""|<owner alias>}   (N7)
//       Raise one native notification: a fixed code; the shell builds every word and opens only
//       the kind's fixed route on a click. `count` >= 1. `name` is "" except on messages, files and
//       the ask kinds (AGREE-NOTIFY: confirm, agreed, declined, withdrawn; never the statement),
//       and only while the owner turned on Show names: then an alias the OWNER gave the contact
//       (nameSource 'owner', never a self-declared name), in the plain NOTIFY_NAME shape. Sent only
//       for the kinds the owner switched on (Settings > Notifications). Never message text, a file
//       name, a link or anything inbound (I-5).
//   {"v":1,"type":"app-update-install"} / {"v":1,"type":"app-update-restart"}  (UPD-5)
//       "Update now" / "Restart now" in Settings (owner session + CSRF). No other key: the shell
//       installs only the update it verified itself, and restarts only once it is ready.
//   {"v":1,"type":"tray-state","link":<TRAY_LINKS>,"unread":n,"approvals":n}   (TRAY-PIPE, D-155)
//       What the icon shows: the open ID's link word (from its health state) and two counts (unread
//       messages and files, approvals waiting). Sent when any of them changes.
//   {"v":1,"type":"tray-pulse","kind":<TRAY_PULSE_KINDS>}                    (TRAY-PIPE, D-155)
//       News for the icon's animation, from the same look as the N7 alerts but independent of the
//       notification switches. A first look never pulses; at most one per kind per 2 s.
//   {"v":1,"type":"shell-prefs","menuBarIcon":<bool>,"motion":<SHELL_MOTIONS>} (TRAY-PIPE, D-155)
//       The two UI settings the shell needs (the icon switch, the app's motion). After every `ready`
//       and on change. These three carry fixed words, counts and booleans only: never text, a name,
//       a ref or an ID.
//
// Shell -> core:
//   {"v":1,"type":"invite","link":"https://agentlink.4thtech.io/i#…"}
//       The canonical invite link the shell rebuilt from `agentlink://join#…` (08 §4 pattern; the
//       short form too). The core checks it again (Accept step 1) and holds it in memory only.
//   {"v":1,"type":"show","route":<SHOW_ROUTES>}
//       Open a page in the window (a fresh `ready` follows). A fixed enum, never a path. N7: `inbox`
//       (Home, a click on a message or file notification) and `updates` (Settings > Updates).
//   {"v":1,"type":"shutdown"}
//       Close the server (which removes app-host.json) and exit 0.
//   {"v":1,"type":"app-update","state":<APP_UPDATE_STATES>,"current":"<v>","latest":"<v>"|"","download":"<link>"|""}
//       DESK051-UPD: what Settings > Updates shows (the shell's app-update.ts builds it). `latest` and
//       `download` only for "available": a plain x.y.z newer than `current`, and exactly this
//       repository's release file for it (AgentLink-<v>-mac-<arm64|x64>.dmg) or its release page.
//       UPD-5: also `"installable":<bool>,"percent":<0..100>` and the states downloading, verifying,
//       ready, restarting (installable) and install_failed (not), which carry the version and link
//       as "available" does; `percent` is a whole number, only while downloading.

/** The protocol version every message carries. */
export const DESKTOP_PIPE_VERSION = 1;

/** The longest line accepted (an invite link is at most ~21.9 k characters). */
export const MAX_PIPE_LINE_BYTES = 32 * 1024;

/**
 * `show` routes: Home (first run while no owner exists), the approvals list, the join screen; N7:
 * inbox (Home, where the people are) and updates (Settings > Updates).
 */
export const SHOW_ROUTES = Object.freeze([
  'home',
  'approvals',
  'join',
  'inbox',
  'files',
  'updates',
  // AGREE-UI-CARD (D-160): an ask notification opens that person's conversation at the ask card.
  'ask',
] as const);
export type ShowRoute = (typeof SHOW_ROUTES)[number];

/** N7: the kinds a native notification can be about (the notification store's kinds that alert). */
export const NOTIFY_KINDS = Object.freeze([
  'approvals',
  'messages',
  'files',
  'update',
  // AGREE-NOTIFY (D-160; 11 §5.16): the asks; a person kind each (a name and a person target).
  'confirm',
  'agreed',
  'declined',
  'withdrawn',
] as const);
export type NotifyKind = (typeof NOTIFY_KINDS)[number];
/** N7: the kinds that may carry an owner-given name. */
export const NOTIFY_NAME_KINDS: readonly NotifyKind[] = Object.freeze([
  'messages',
  'files',
  'confirm',
  'agreed',
  'declined',
  'withdrawn',
]);
/** N7: the longest name, in code points (06 §2.1's restricted length). */
export const NOTIFY_NAME_MAX_CODE_POINTS = 32;
/** N7: letters, marks, numbers, single spaces, apostrophes and hyphens; starts with a letter or number. */
const NOTIFY_NAME = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}'\u2019-]| (?! ))*$/u;

/** N7: true for a name the pipe may carry in `notify.name` (non-empty; the shell's rule). */
export function isNotifyName(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 128) return false;
  if ([...value].length > NOTIFY_NAME_MAX_CODE_POINTS) return false;
  if (value.endsWith(' ')) return false;
  return NOTIFY_NAME.test(value);
}

/** TRAY-PIPE (D-155): the open ID's link word on the icon (from its health state). */
export const TRAY_LINKS = Object.freeze(['connecting', 'connected', 'paused', 'offline'] as const);
export type TrayLink = (typeof TRAY_LINKS)[number];
/** TRAY-PIPE: the icon's one-shot animations. `ai_sent` only for a message this ID's AI sent. */
export const TRAY_PULSE_KINDS = Object.freeze(['message_in', 'ai_sent', 'approval'] as const);
export type TrayPulseKind = (typeof TRAY_PULSE_KINDS)[number];
/** TRAY-PIPE: the app's own motion setting (Appearance); `off` shows end frames only. */
export const SHELL_MOTIONS = Object.freeze(['system', 'on', 'off'] as const);
export type ShellMotion = (typeof SHELL_MOTIONS)[number];

/** The core's states, as the tray shows them. */
export const HOST_STATES = Object.freeze(['starting', 'running', 'closing'] as const);
export type HostState = (typeof HOST_STATES)[number];

/** What happened to an `invite` (fixed words, 11 §5 copy lives in the shell). */
export const INVITE_OUTCOMES = Object.freeze([
  /** Held as the waiting invite; a `ready` for the join screen (or first run) follows. */
  'waiting',
  /** Another invite is already waiting in the app. */
  'invite_waiting',
  /** Not a complete AgentLink invite. */
  'refused',
  'expired',
  /** A short link that is gone (used, cancelled or expired). */
  'unavailable',
  /** A short link that could not be fetched. */
  'unreachable',
  'failed',
] as const);
export type InviteOutcome = (typeof INVITE_OUTCOMES)[number];

/** Why the core stopped. The first seven are `ui`'s start failures (R1). */
export const STOP_REASONS = Object.freeze([
  'no_owner',
  'no_ids',
  'only_removing',
  'port',
  'keychain',
  'open',
  'failed',
  /** The shell sent `shutdown`. */
  'shutdown',
  /** The pipe closed (the shell is gone). */
  'pipe_closed',
  /** SIGTERM, SIGINT or SIGHUP. */
  'signal',
  /** An error the server could not serve through (ui-lifecycle.ts). */
  'fatal',
] as const);
export type StopReason = (typeof STOP_REASONS)[number];

/** DESK051-UPD: what Settings > Updates can show (the shell's app-update.ts APP_UPDATE_STATES). */
export const APP_UPDATE_STATES = Object.freeze([
  'off',
  'idle',
  'checking',
  'current',
  'available',
  'failed',
  'offline',
  'downloading',
  'verifying',
  'ready',
  'restarting',
  'install_failed',
] as const);
export type AppUpdateState = (typeof APP_UPDATE_STATES)[number];

/** UPD-5: the states of a running in-app update (always installable). */
const IN_APP_STATES: readonly string[] = ['downloading', 'verifying', 'ready', 'restarting'];
/** The states that carry a newer version and its link. */
const WITH_RELEASE: readonly string[] = ['available', 'install_failed', ...IN_APP_STATES];

/** DESK051-UPD: the update state the shell sends (checked field by field, see isAppUpdate). */
export interface AppUpdateView {
  readonly state: AppUpdateState;
  readonly current: string;
  readonly latest: string;
  readonly download: string;
  /** UPD-5: "Update now" can run here. */
  readonly installable: boolean;
  /** UPD-5: the download's whole percentage (0 outside downloading). */
  readonly percent: number;
}

const UPD_NUM = '(0|[1-9][0-9]{0,5})';
const RELEASE_VERSION = new RegExp(`^${UPD_NUM}\\.${UPD_NUM}\\.${UPD_NUM}$`);
const APP_VERSION = new RegExp(
  `^${UPD_NUM}\\.${UPD_NUM}\\.${UPD_NUM}(?:-[0-9A-Za-z][0-9A-Za-z.]{0,31})?$`,
);
const RELEASES = 'https://github.com/4thtech/agentlink/releases';

/** True only when both are plain x.y.z and `latest` is strictly greater. */
export function isNewerVersion(latest: string, current: string): boolean {
  const a = RELEASE_VERSION.exec(latest);
  const b = RELEASE_VERSION.exec(current);
  if (a === null || b === null) return false;
  for (let i = 1; i <= 3; i += 1) {
    const x = Number(a[i]);
    const y = Number(b[i]);
    if (x !== y) return x > y;
  }
  return false;
}

/**
 * True when `url` is exactly one of the links the shell builds for `version` (the shell's
 * app-update.ts isDownloadUrlFor; apps/cli/test/desktop-update-links.test.ts keeps them equal).
 */
export function isUpdateLinkFor(url: unknown, version: string): boolean {
  if (typeof url !== 'string' || !RELEASE_VERSION.test(version)) return false;
  return (
    url === `${RELEASES}/download/v${version}/AgentLink-${version}-mac-arm64.dmg` ||
    url === `${RELEASES}/download/v${version}/AgentLink-${version}-mac-x64.dmg` ||
    // WIN-UPDATE: the Windows setup (the shell's winDownloadUrl, x64 only).
    url === `${RELEASES}/download/v${version}/AgentLink-${version}-win-x64-setup.exe` ||
    url === `${RELEASES}/tag/v${version}`
  );
}

/** The six fields fit together (the shell's app-update.ts isAppUpdatePipeView). */
export function isAppUpdate(value: Readonly<Record<string, unknown>>): boolean {
  const { state, current, latest, download, installable, percent } = value;
  if (!isOneOf(APP_UPDATE_STATES, state)) return false;
  if (typeof current !== 'string' || !APP_VERSION.test(current)) return false;
  if (typeof installable !== 'boolean') return false;
  if (typeof percent !== 'number' || !Number.isSafeInteger(percent)) return false;
  if (percent < 0 || percent > 100 || (state !== 'downloading' && percent !== 0)) return false;
  if (IN_APP_STATES.includes(state) ? !installable : state !== 'available' && installable) {
    return false;
  }
  if (WITH_RELEASE.includes(state)) {
    return (
      typeof latest === 'string' &&
      isNewerVersion(latest, current) &&
      isUpdateLinkFor(download, latest)
    );
  }
  return latest === '' && download === '';
}

/** The session link paths the core may send (approval-server.ts open*, invite-paths.ts). */
export const SESSION_PATHS = Object.freeze([
  '/',
  '/first-run',
  '/settings/home',
  '/settings/join',
  // N7: a click on an "Update ready" notification.
  '/settings/updates',
] as const);

/** NOTIFY-DEEPLINK: the one request a notification click opens (06 §2.5's ID shape). */
export const APPROVAL_TARGET = /^apr_[A-Za-z0-9_-]{22}$/;
/** NOTIFY-DEEPLINK: the one person a notification click opens (an opaque local contact ID). */
export const PERSON_TARGET = /^0x[0-9a-f]{40}$/;

/**
 * True for the opaque target a notification may carry: a request's ID for `approvals`, a person's ID
 * for `messages` and `files`; nothing else (never content, a name or a path).
 */
export function isNotifyTarget(kind: NotifyKind | ShowRoute, value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (kind === 'approvals') return APPROVAL_TARGET.test(value);
  if (kind === 'messages' || kind === 'files' || kind === 'inbox') return PERSON_TARGET.test(value);
  // AGREE-NOTIFY: an ask opens that person's conversation (the card); never confirms.
  if (
    kind === 'confirm' ||
    kind === 'agreed' ||
    kind === 'declined' ||
    kind === 'withdrawn' ||
    kind === 'ask'
  ) {
    return PERSON_TARGET.test(value);
  }
  return false;
}

// `/approve/<id>` and a `#person=<id>` fragment (NOTIFY-DEEPLINK): the fragment never leaves the
// window (a browser does not send it to the server); Home reads it and opens that person.
const SESSION_URL =
  /^http:\/\/localhost:([1-9][0-9]{0,4})(?:\/|\/first-run|\/settings\/home|\/settings\/join|\/settings\/updates|\/approve\/apr_[A-Za-z0-9_-]{22})\?t=[A-Za-z0-9_-]{43}(?:#person=0x[0-9a-f]{40}(?:&files|&ask)?)?$/;

/** 08 §4: the canonical invite (join.ts CANONICAL; a test keeps them equal). */
const INVITE_CANONICAL = /^https:\/\/agentlink\.4thtech\.io\/i#[A-Za-z0-9_-]{1,21846}$/;
/** W4-SHORT-INVITE: the short form (join.ts SHORT). */
const INVITE_SHORT = /^https:\/\/agentlink\.4thtech\.io\/i#2\.[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;

export interface HostCounts {
  readonly openPages: number;
  readonly waitingApprovals: number;
}

export type HostMessage =
  | { readonly v: 1; readonly type: 'ready'; readonly sessionUrl: string }
  | {
      readonly v: 1;
      readonly type: 'status';
      readonly state: HostState;
      readonly counts: HostCounts;
    }
  | { readonly v: 1; readonly type: 'approval-waiting'; readonly count: number }
  | { readonly v: 1; readonly type: 'invite-result'; readonly outcome: InviteOutcome }
  | { readonly v: 1; readonly type: 'stopped'; readonly reason: StopReason }
  | { readonly v: 1; readonly type: 'app-update-check' }
  | { readonly v: 1; readonly type: 'app-update-install' }
  | { readonly v: 1; readonly type: 'app-update-restart' }
  | NotifyMessage
  | TrayStateMessage
  | TrayPulseMessage
  | ShellPrefsMessage;

/** TRAY-PIPE: what the icon shows (a link word and two counts). */
export interface TrayStateMessage {
  readonly v: 1;
  readonly type: 'tray-state';
  readonly link: TrayLink;
  readonly unread: number;
  readonly approvals: number;
}
/** TRAY-PIPE: one animation for news (a fixed word only). */
export interface TrayPulseMessage {
  readonly v: 1;
  readonly type: 'tray-pulse';
  readonly kind: TrayPulseKind;
}
/** TRAY-PIPE: the shell's two switches. */
export interface ShellPrefsMessage {
  readonly v: 1;
  readonly type: 'shell-prefs';
  readonly menuBarIcon: boolean;
  readonly motion: ShellMotion;
}

/** N7: one native notification as a fixed code. */
export interface NotifyMessage {
  readonly v: 1;
  readonly type: 'notify';
  readonly kind: NotifyKind;
  readonly count: number;
  /** "" or an owner-given alias (messages, files only). */
  readonly name: string;
  /** NOTIFY-DEEPLINK: the one request or person a click opens (isNotifyTarget); absent for none. */
  readonly target?: string;
}

export type ShellMessage =
  | { readonly v: 1; readonly type: 'invite'; readonly link: string }
  | {
      readonly v: 1;
      readonly type: 'show';
      readonly route: ShowRoute;
      readonly target?: string;
      readonly inPlace?: true;
    }
  | { readonly v: 1; readonly type: 'shutdown' }
  | ({ readonly v: 1; readonly type: 'app-update' } & AppUpdateView);

/** True for a session link the core may send (and the shell may load). */
export function isSessionUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = SESSION_URL.exec(value);
  return match !== null && Number(match[1]) <= 65_535;
}

/** True for a canonical or short invite link, exactly (no quotes, no spaces, nothing trimmed). */
export function isInviteLink(value: unknown): value is string {
  return typeof value === 'string' && (INVITE_CANONICAL.test(value) || INVITE_SHORT.test(value));
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000;

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

/** A plain JSON object with exactly `keys` (own, enumerable), else undefined. */
function exactObject(value: unknown, keys: readonly string[]): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  if (Object.getPrototypeOf(value) !== Object.prototype) return undefined;
  const own = Object.keys(value).sort();
  const want = [...keys].sort();
  if (own.length !== want.length || own.some((k, i) => k !== want[i])) return undefined;
  return value as Record<string, unknown>;
}

/** One line (without its "\n") as a JSON value, or undefined (too long, not JSON). */
function parseLine(line: string): unknown {
  // Bytes, not characters: a cheap upper bound first, then the exact UTF-8 length.
  if (line.length > MAX_PIPE_LINE_BYTES) return undefined;
  if (new TextEncoder().encode(line).length > MAX_PIPE_LINE_BYTES) return undefined;
  try {
    return JSON.parse(line) as unknown;
  } catch {
    return undefined;
  }
}

/** The shell's message on one line, or undefined for anything that is not exactly one. */
export function parseShellMessage(line: string): ShellMessage | undefined {
  const value = parseLine(line);
  const head = typeof value === 'object' && value !== null ? (value as { type?: unknown }) : {};
  switch (head.type) {
    case 'invite': {
      const m = exactObject(value, ['v', 'type', 'link']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isInviteLink(m['link'])) return undefined;
      return Object.freeze({ v: 1, type: 'invite', link: m['link'] });
    }
    case 'show': {
      const withTarget = typeof value === 'object' && value !== null && 'target' in value;
      // OWNER-FB-0512: `inPlace: true` (only with a target): the window moves in place, so no session
      // link is minted for this open.
      const withInPlace = typeof value === 'object' && value !== null && 'inPlace' in value;
      const m = exactObject(value, [
        'v',
        'type',
        'route',
        ...(withTarget ? ['target'] : []),
        ...(withInPlace ? ['inPlace'] : []),
      ]);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(SHOW_ROUTES, m['route'])) return undefined;
      if (withInPlace && (!withTarget || m['inPlace'] !== true)) return undefined;
      if (withTarget) {
        if (!isNotifyTarget(m['route'], m['target'])) return undefined;
        return Object.freeze({
          v: 1,
          type: 'show',
          route: m['route'],
          target: m['target'],
          ...(withInPlace ? { inPlace: true as const } : {}),
        });
      }
      return Object.freeze({ v: 1, type: 'show', route: m['route'] });
    }
    case 'shutdown': {
      const m = exactObject(value, ['v', 'type']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION) return undefined;
      return Object.freeze({ v: 1, type: 'shutdown' });
    }
    case 'app-update': {
      const m = exactObject(value, [
        'v',
        'type',
        'state',
        'current',
        'latest',
        'download',
        'installable',
        'percent',
      ]);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isAppUpdate(m)) return undefined;
      return Object.freeze({
        v: 1,
        type: 'app-update',
        state: m['state'] as AppUpdateState,
        current: m['current'] as string,
        latest: m['latest'] as string,
        download: m['download'] as string,
        installable: m['installable'] as boolean,
        percent: m['percent'] as number,
      });
    }
    default:
      return undefined;
  }
}

/** The core's message on one line, or undefined (the shell's parser; tests use it here). */
export function parseHostMessage(line: string): HostMessage | undefined {
  const value = parseLine(line);
  const head = typeof value === 'object' && value !== null ? (value as { type?: unknown }) : {};
  switch (head.type) {
    case 'ready': {
      const m = exactObject(value, ['v', 'type', 'sessionUrl']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isSessionUrl(m['sessionUrl'])) return undefined;
      return Object.freeze({ v: 1, type: 'ready', sessionUrl: m['sessionUrl'] });
    }
    case 'status': {
      const m = exactObject(value, ['v', 'type', 'state', 'counts']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(HOST_STATES, m['state'])) return undefined;
      const c = exactObject(m['counts'], ['openPages', 'waitingApprovals']);
      if (c === undefined || !isCount(c['openPages']) || !isCount(c['waitingApprovals'])) {
        return undefined;
      }
      return Object.freeze({
        v: 1,
        type: 'status',
        state: m['state'],
        counts: Object.freeze({
          openPages: c['openPages'],
          waitingApprovals: c['waitingApprovals'],
        }),
      });
    }
    case 'approval-waiting': {
      const m = exactObject(value, ['v', 'type', 'count']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isCount(m['count'])) return undefined;
      return Object.freeze({ v: 1, type: 'approval-waiting', count: m['count'] });
    }
    case 'invite-result': {
      const m = exactObject(value, ['v', 'type', 'outcome']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(INVITE_OUTCOMES, m['outcome'])) {
        return undefined;
      }
      return Object.freeze({ v: 1, type: 'invite-result', outcome: m['outcome'] });
    }
    case 'stopped': {
      const m = exactObject(value, ['v', 'type', 'reason']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(STOP_REASONS, m['reason'])) {
        return undefined;
      }
      return Object.freeze({ v: 1, type: 'stopped', reason: m['reason'] });
    }
    case 'app-update-check':
    case 'app-update-install':
    case 'app-update-restart': {
      const m = exactObject(value, ['v', 'type']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION) return undefined;
      return Object.freeze({ v: 1, type: head.type });
    }
    case 'notify': {
      const withTarget = typeof value === 'object' && value !== null && 'target' in value;
      const m = exactObject(value, [
        'v',
        'type',
        'kind',
        'count',
        'name',
        ...(withTarget ? ['target'] : []),
      ]);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(NOTIFY_KINDS, m['kind'])) return undefined;
      const kind = m['kind'];
      const count = m['count'];
      const name = m['name'];
      if (!isCount(count) || count < 1 || typeof name !== 'string') return undefined;
      if (name !== '' && (!NOTIFY_NAME_KINDS.includes(kind) || !isNotifyName(name))) {
        return undefined;
      }
      if (withTarget) {
        if (!isNotifyTarget(kind, m['target'])) return undefined;
        return Object.freeze({ v: 1, type: 'notify', kind, count, name, target: m['target'] });
      }
      return Object.freeze({ v: 1, type: 'notify', kind, count, name });
    }
    case 'tray-state': {
      const m = exactObject(value, ['v', 'type', 'link', 'unread', 'approvals']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(TRAY_LINKS, m['link'])) return undefined;
      const { unread, approvals } = m;
      if (!isCount(unread) || !isCount(approvals)) return undefined;
      return Object.freeze({ v: 1, type: 'tray-state', link: m['link'], unread, approvals });
    }
    case 'tray-pulse': {
      const m = exactObject(value, ['v', 'type', 'kind']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(TRAY_PULSE_KINDS, m['kind'])) {
        return undefined;
      }
      return Object.freeze({ v: 1, type: 'tray-pulse', kind: m['kind'] });
    }
    case 'shell-prefs': {
      const m = exactObject(value, ['v', 'type', 'menuBarIcon', 'motion']);
      if (m?.['v'] !== DESKTOP_PIPE_VERSION || !isOneOf(SHELL_MOTIONS, m['motion'])) {
        return undefined;
      }
      const menuBarIcon = m['menuBarIcon'];
      if (typeof menuBarIcon !== 'boolean') return undefined;
      return Object.freeze({ v: 1, type: 'shell-prefs', menuBarIcon, motion: m['motion'] });
    }
    default:
      return undefined;
  }
}

/**
 * One core message as its line (with "\n"), or undefined when it is not a valid message (so a bad
 * value, such as a session link that is not one, never reaches the pipe).
 */
export function encodeHostMessage(message: HostMessage): string | undefined {
  const line = JSON.stringify(message);
  return parseHostMessage(line) === undefined ? undefined : `${line}\n`;
}

/** One shell message as its line (tests; the shell's own writer). */
export function encodeShellMessage(message: ShellMessage): string | undefined {
  const line = JSON.stringify(message);
  return parseShellMessage(line) === undefined ? undefined : `${line}\n`;
}
