// R1: the local checks `agentlink doctor` adds (06 §8; plan "telemetry-free diagnostics"): why
// AgentLink closed last time, a leftover app-host.json, half-removed IDs and AI-app entries that
// start an ID that is gone, AI-app entries in an earlier form, an entry whose AgentLink folder is
// gone, an `agentlink` entry AgentLink did not write (not managed) and, on Windows, a user folder
// name the entries can't name for npx (CLI-LAUNCH-HARDENING). Everything is read-only and local; nothing is sent anywhere. What is
// printed is fixed words, counts, an AI app's fixed display name (and its fixed table id), an ID's
// display name (sanitized to one line) and a checked ID folder name in a command - never a path, a
// token, a message or anything else of an AI app's settings.
import type { LocalUiAiApps } from '@4thtech-io/node';
import { lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { createAiAppsDesk } from '../harness/app-desk.js';
import { HARNESSES, prefixLeftOut } from '../harness/harnesses.js';
import { commandPrefix } from '../runtime/cli-prefix.js';
import { agentDirectory } from '../runtime/agent-dir.js';
import { isAgentName } from '../runtime/agent-name.js';
import { pidAlive, readAppHostRecord } from '../runtime/app-host-record.js';
import { readLastExit, type LastExitReason } from '../runtime/last-exit.js';

/** 11 §5 plain words. The app's name and the ID folder name are the only inserted values. */
export const DOCTOR_LOCAL_TEXT = Object.freeze({
  /** After "Last time AgentLink closed because …". */
  closedBecause: Object.freeze<Record<LastExitReason, string>>({
    ctrl_c: 'you pressed Ctrl+C',
    sigterm: 'your computer asked it to stop',
    sighup: 'its terminal window was closed',
    idle: 'it was not used for 30 minutes',
    moved_to_app: 'the AgentLink app took over',
    uncaught: 'of an unexpected problem',
    rejections: 'of a run of unexpected problems',
    start_no_owner: "it wasn't set up yet",
    start_no_ids: "it couldn't open the app to make your first ID",
    start_removing: 'some IDs were only half removed',
    start_port: "it couldn't start its page on this computer",
    start_keychain: "your computer's keychain wasn't available",
    start_open: "it couldn't open your ID",
    start_broken_id: "an ID's key is missing from this computer",
    start_failed: "it couldn't start",
    updated: 'it restarted with a new version',
  }),
  get staleHost(): string {
    return `Problem  AgentLink left a note that it is running, but it isn't. Run \`agentlink\` to start it fresh.`;
  },
  halfRemoved: (count: number): string =>
    `Problem  ${String(count)} ${count === 1 ? 'ID was' : 'IDs were'} only half removed. Run \`agentlink\` to open AgentLink and finish removing ${count === 1 ? 'it' : 'them'}.`,
  appMissingId: (app: string): string =>
    `Problem  ${app} is connected to an ID that isn't on this computer any more. Open AgentLink (run \`agentlink\`), go to AI apps and connect ${app} to another ID.`,
  /**
   * CLI-LAUNCH-HARDENING: the app starts AgentLink with an entry in an earlier form. It still
   * works, so this is a warning; `harness` is a fixed table id and `agent` a checked agent name.
   */
  appOutdated: (app: string, harness: string, agent: string): string =>
    `Warning  ${app} starts AgentLink with an older setup. To update it, run \`${commandPrefix()} init --harness ${harness} --agent ${agent}\` again, or open AgentLink (run \`agentlink\`), go to AI apps, disconnect ${app} and connect it again.`,
  /** CLI-LAUNCH-HARDENING: the entry passes `--prefix`, and the AgentLink folder is gone. */
  folderMissing: (app: string, harness: string): string =>
    `Problem  ${app} can't start AgentLink: the AgentLink folder (.agentlink in your home folder) is missing. Run \`${commandPrefix()} init --harness ${harness}\` to set AgentLink up again; it makes the folder.`,
  /**
   * CLI-LAUNCH-HARDENING: the app's `agentlink` entry is not one AgentLink wrote (or it was changed
   * by hand), so AgentLink leaves it as it is. Nothing of the entry is printed.
   */
  appNotManaged: (app: string, harness: string): string =>
    `Warning  ${app} has an AgentLink entry that AgentLink didn't write or that was changed by hand, so AgentLink doesn't manage or update it. If you didn't change it on purpose, remove the agentlink entry from ${app}'s settings, then run \`${commandPrefix()} init --harness ${harness}\` to add it again.`,
  /**
   * CLI-LAUNCH-HARDENING: Windows, a user folder name with a character the command prompt reads
   * specially, so the entries can't name the AgentLink folder (harnesses.ts prefixLeftOut).
   */
  prefixLeftOut:
    "Warning  Your Windows user folder's name has a character the command prompt treats specially, so the AgentLink entry in your AI apps can't name the AgentLink folder. Open your AI apps only in folders you trust.",
  /** CLI-LAUNCH-HARDENING: `.agentlink` is a link (even one to nothing) or a file, not a folder. */
  folderNotFolder: (app: string, harness: string): string =>
    `Problem  ${app} can't start AgentLink: .agentlink in your home folder is not a plain folder. Remove or rename it, then run \`${commandPrefix()} init --harness ${harness}\` again.`,
});

/** The reasons that mean something went wrong, not that the person closed AgentLink. */
const NORMAL: ReadonlySet<LastExitReason> = new Set([
  'ctrl_c',
  'sigterm',
  'sighup',
  'idle',
  'moved_to_app',
  'updated',
]);

export interface LocalChecksOptions {
  readonly home?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly platform?: NodeJS.Platform;
  /** The ID folders (name and whether half removed); default: the agent directory under `home`. */
  readonly ids?: () => Promise<
    readonly {
      readonly name: string;
      readonly removing: boolean;
      /** The display name; absent: the folder name. */
      readonly label?: string;
    }[]
  >;
  /** The AI apps' entries, read-only (default: the harness desk, never asking the OS about apps). */
  readonly apps?: Pick<LocalUiAiApps, 'list'>;
  /** The AI app ids with a live session for an ID (default: the ID's store, as the app reads it). */
  readonly liveApps?: (name: string) => Promise<readonly string[]>;
  /** Whether a process is alive (default: signal 0). */
  readonly alive?: (pid: number) => boolean;
}

/** One ID that can be checked: its folder name, its display name and the AI apps that start it. */
export interface LocalDoctorId {
  readonly name: string;
  readonly label: string;
  readonly apps: readonly string[];
}

export interface LocalChecks {
  readonly lines: readonly string[];
  readonly problems: number;
  /** Every ID on this computer that is not half removed, by display name (empty: none/unreadable). */
  readonly ids?: readonly LocalDoctorId[];
}

/**
 * `~/.agentlink` as npx's `--prefix` needs it, never following a link: `missing`, `not_folder` (a
 * link, even one to nothing, or a file; AgentLink never uses a linked folder) or `ok`. Any other
 * error reads as `ok`: nothing is reported that was not seen.
 */
async function folderState(home: string): Promise<'ok' | 'missing' | 'not_folder'> {
  try {
    const info = await lstat(join(home, '.agentlink'));
    return info.isSymbolicLink() || !info.isDirectory() ? 'not_folder' : 'ok';
  } catch (error) {
    return (error as { code?: unknown }).code === 'ENOENT' ? 'missing' : 'ok';
  }
}

/** The checks; never throws. A check that cannot be read says nothing. */
export async function localDoctorChecks(options: LocalChecksOptions = {}): Promise<LocalChecks> {
  const home = options.home ?? homedir();
  const lines: string[] = [];
  let problems = 0;
  let checkable: LocalDoctorId[] | undefined;

  const last = await readLastExit(home);
  if (last !== undefined) {
    lines.push(
      `${NORMAL.has(last.reason) ? 'OK       ' : 'Warning  '}Last time AgentLink closed because ${DOCTOR_LOCAL_TEXT.closedBecause[last.reason]}.`,
    );
  }

  const record = await readAppHostRecord(home);
  if (record !== undefined && !(options.alive ?? pidAlive)(record.pid)) {
    lines.push(DOCTOR_LOCAL_TEXT.staleHost);
    problems += 1;
  }

  const ids = await (
    options.ids ??
    (async () =>
      (await agentDirectory(home).list()).map((e) => ({
        name: e.name,
        removing: e.removing,
        label: e.label,
      })))
  )().catch(() => undefined);
  if (ids !== undefined) {
    const half = ids.filter((id) => id.removing).length;
    if (half > 0) {
      lines.push(DOCTOR_LOCAL_TEXT.halfRemoved(half));
      problems += 1;
    }
    const apps =
      options.apps ??
      createAiAppsDesk({
        home,
        env: options.env ?? process.env,
        ...(options.platform === undefined ? {} : { platform: options.platform }),
        // Read-only: never ask the OS whether Claude Desktop runs.
        desktopRunning: () => Promise.resolve(false),
      });
    const usable = new Set(ids.filter((id) => !id.removing).map((id) => id.name));
    const listed = await apps.list().catch(() => undefined);
    const appsOf = new Map<string, string[]>();
    const folder = await folderState(home);
    const platform = options.platform ?? process.platform;
    let npxEntry = false;
    for (const app of listed?.apps ?? []) {
      if (app.state.kind === 'foreign') {
        // Only a fixed table id is printed; nothing of the entry is.
        if (HARNESSES.some((h) => h.id === app.app)) {
          lines.push(DOCTOR_LOCAL_TEXT.appNotManaged(app.name, app.app));
        }
        continue;
      }
      if (app.state.kind !== 'agent') continue;
      if (app.state.form !== 'app') npxEntry = true;
      const id = app.state.agent;
      if (!isAgentName(id)) continue;
      // Only fixed table ids are ever printed as `--harness`.
      const harness = HARNESSES.some((h) => h.id === app.app) ? app.app : undefined;
      if (app.state.prefix === true && folder !== 'ok' && harness !== undefined) {
        lines.push(
          folder === 'missing'
            ? DOCTOR_LOCAL_TEXT.folderMissing(app.name, harness)
            : DOCTOR_LOCAL_TEXT.folderNotFolder(app.name, harness),
        );
        problems += 1;
        continue;
      }
      if (usable.has(id)) {
        appsOf.set(id, [...(appsOf.get(id) ?? []), app.name]);
        if (app.state.outdated === true && harness !== undefined) {
          lines.push(DOCTOR_LOCAL_TEXT.appOutdated(app.name, harness, id));
        }
        continue;
      }
      lines.push(DOCTOR_LOCAL_TEXT.appMissingId(app.name));
      problems += 1;
    }
    if (npxEntry && prefixLeftOut(home, platform)) lines.push(DOCTOR_LOCAL_TEXT.prefixLeftOut);
    // The app's "Used by" shows the AI apps with a live session too (agent-peek); doctor agrees.
    const nameOfApp = (id: string): string =>
      HARNESSES.find((h) => h.id === id)?.appName ?? 'Another AI app';
    const liveOf =
      options.liveApps ??
      (async (name: string): Promise<readonly string[]> =>
        ((await agentDirectory(home).stats(name))?.sessions ?? []).map((s) => s.app));
    checkable = [];
    for (const id of ids.filter((i) => !i.removing && isAgentName(i.name))) {
      const live = new Set(
        (await liveOf(id.name).catch(() => [] as readonly string[])).map(nameOfApp),
      );
      const names = [
        ...(appsOf.get(id.name) ?? []),
        ...[...live].filter((n) => !(appsOf.get(id.name) ?? []).includes(n)),
      ];
      checkable.push({
        name: id.name,
        label: id.label !== undefined && id.label.length > 0 ? id.label : id.name,
        apps: Object.freeze(names.map((n) => (live.has(n) ? `${n} (connected now)` : n))),
      });
    }
  }
  return Object.freeze({
    lines: Object.freeze(lines),
    problems,
    ...(checkable === undefined ? {} : { ids: Object.freeze(checkable) }),
  });
}
