// U3-f (S2; 04 §2.5 "Writing AI app configs"; 06 §7 "The app as a second path"; 08 §1 "Entry-only
// config display"; proposed, owner confirms at merge): the local app's entry-only view of an AI app
// config, and the exact replace and remove of its `agentlink` entry.
//
// - These files hold other servers' entries and their secrets. Only the `agentlink` member is ever
//   read out, and only when it is exactly what AgentLink writes for a valid local agent name (06 §6:
//   `npx -y @4thtech-io/agentlink mcp`, plus `--agent <name>` for any agent but `default`). Then it is
//   that agent's entry and holds no secret. Any other `agentlink` entry is `foreign`: a conflict with
//   manual steps, and nothing of it is returned (not its command, arguments or environment).
// - A change rewrites only that member. JSON: the file must be exactly `JSON.stringify` of its own
//   contents (json-config.ts canonicalForm), so re-printing keeps every other member's bytes. Codex
//   TOML: the lines AgentLink writes (three, or four with `env`) are replaced or removed; no
//   other line changes.
// - Errors are HarnessError codes with fixed text: never a path, a value or file content (I-7).
// - WP-D7 (plan 2026-11-12 Decision 2): the app form is ours too: `<node> <cli> mcp [--agent <name>]`
//   with the AgentLink desktop app's bundled Node and CLI (desktop-app.ts), on Windows `node.exe`
//   itself (no `cmd /c`). It is recognised only for the app this computer has (`options.app`): an
//   entry pointing at any other program stays foreign. The npx forms stay recognised as before.
// - The npx form carries the npx options of harnesses.ts npxOptions (a fixed `--prefix` under this
//   home folder and the pinned registry); on Windows it is `<cmd.exe> /d /c npx …` and sets
//   NoDefaultCurrentDirectoryInExePath=1 in the entry's environment (OpenCode: `environment`). The
//   forms written before (without the options, Windows' bare `cmd`, without `/d` or the
//   environment, OpenCode without `environment`) stay ours; a write brings the entry to the
//   current form. The cmd word (cmd.exe by its full path, or the earlier bare `cmd`) is matched
//   ignoring letter case, as Windows does for paths; any other program or folder stays foreign. A `--prefix` naming any other folder
//   is foreign, and so is an entry whose environment holds anything else: that environment may be
//   the user's (or hold a secret), and AgentLink neither shows it nor drops it, so the entry is a
//   conflict with manual steps, like any entry AgentLink did not write.
// - An npx entry of ours in a form written before is marked `outdated` (CLI-LAUNCH-HARDENING), and
//   one that passes `--prefix` is marked `prefix` (that folder must exist for npx to start), so
//   `agentlink doctor` and the app can say so. Both are flags only: nothing of the entry is added.
import { join } from 'node:path';
import { appMcpWords, type AppStart } from './desktop-app.js';
import { HarnessError } from './errors.js';
import {
  mcpArgs,
  npxOptions,
  startEnv,
  startWords,
  windowsCmd,
  type EntryEnv,
  type HarnessDef,
} from './harnesses.js';
import {
  addJsonMcpServer,
  canonicalForm,
  isPlain,
  same,
  type Json,
  type Plain,
} from './json-config.js';
import { addTomlMcpServer, agentlinkTable, scanToml } from './toml-config.js';
import { DEFAULT_AGENT_NAME, isAgentName } from '../runtime/agent-name.js';

/** How an entry of ours starts AgentLink: `npx …`, or the desktop app's bundled Node and CLI. */
export type EntryForm = 'npx' | 'app';

/** WP-D7: which forms count as ours, and which one a written entry gets. */
export interface EntryOptions {
  /** The home folder: the npx form's `--prefix` is its `.agentlink` folder (npxOptions). */
  readonly home: string;
  /** The desktop app on this computer: its form is recognised (and written when `form` is 'app'). */
  readonly app?: AppStart;
  /** The form a written entry gets. Default: the form the entry has now, else `npx`. */
  readonly form?: EntryForm;
}

/** What the `agentlink` member of a config is, as far as the app may know. */
export type EntryState =
  | { readonly kind: 'none' }
  /** Exactly the entry AgentLink writes for `agent` (a valid local agent name), in `form`. */
  | {
      readonly kind: 'agent';
      readonly agent: string;
      readonly entry: Plain;
      readonly form: EntryForm;
      /** An npx entry in a form written before this system's current one (`init` updates it). */
      readonly outdated?: true;
      /** The npx entry passes `--prefix=<home>/.agentlink`: npx needs that folder to exist. */
      readonly prefix?: true;
    }
  /** An entry AgentLink did not write: left alone, nothing of it is shown. */
  | { readonly kind: 'foreign' };

const NONE: EntryState = Object.freeze({ kind: 'none' });
const FOREIGN: EntryState = Object.freeze({ kind: 'foreign' });

/**
 * The entry's arguments for `agent` (06 §7): `default` has no `--agent`, as `init` writes it. The
 * npx options name `home`'s AgentLink folder (npxOptions).
 */
export function agentlinkArgs(
  agent: string,
  home: string,
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (!isAgentName(agent)) throw new HarnessError('unsafe_path');
  return mcpArgs(agent === DEFAULT_AGENT_NAME ? undefined : agent, npxOptions(home, platform));
}

/** An entry of this harness from its start words and environment (TOML: command, args, env). */
function shapeWords(def: HarnessDef, words: readonly string[], env?: EntryEnv): Plain {
  const [command = 'npx', ...rest] = words;
  if (def.format.kind === 'json') return def.format.shape(command, rest, env);
  return { command, args: rest, ...(env === undefined ? {} : { env: { ...env } }) };
}

/** The exact entry AgentLink writes for `agent` in this harness (TOML: command, args, env). */
export function agentlinkEntry(
  def: HarnessDef,
  agent: string,
  home: string,
  platform: NodeJS.Platform = process.platform,
): Plain {
  const words = startWords(agentlinkArgs(agent, home, platform), platform);
  return shapeWords(def, words, startEnv(platform));
}

/** WP-D7: the app-form entry for `agent`: the app's own Node runs its CLI; no shell, no npx. */
export function appEntry(def: HarnessDef, agent: string, start: AppStart): Plain {
  if (!isAgentName(agent)) throw new HarnessError('unsafe_path');
  const { command, args } = appMcpWords(start, agent === DEFAULT_AGENT_NAME ? undefined : agent);
  if (def.format.kind === 'json') return def.format.shape(command, args);
  return { command, args };
}

/** The entry of `form` for `agent` (the npx form names `home`; the app form needs the app). */
export function entryOf(
  def: HarnessDef,
  agent: string,
  form: EntryForm,
  home: string,
  app?: AppStart,
): Plain {
  if (form === 'npx') return agentlinkEntry(def, agent, home);
  if (app === undefined) throw new HarnessError('unsafe_path');
  return appEntry(def, agent, app);
}

/** Codex's table lines for `agent` in `form` (three, or four with the Windows `env` line). */
function tomlLinesOf(agent: string, form: EntryForm, home: string, app?: AppStart): string[] {
  if (form === 'npx') {
    const [command = 'npx', ...rest] = startWords(agentlinkArgs(agent, home));
    return agentlinkTable(command, rest, startEnv());
  }
  if (app === undefined || !isAgentName(agent)) throw new HarnessError('unsafe_path');
  const { command, args } = appMcpWords(app, agent === DEFAULT_AGENT_NAME ? undefined : agent);
  return agentlinkTable(command, args);
}

/** The agent an entry's words name: the value after `--agent`, else `default`. */
function candidateAgent(words: readonly unknown[]): string | undefined {
  const at = words.indexOf('--agent');
  if (at < 0) return DEFAULT_AGENT_NAME;
  const value = words[at + 1];
  return typeof value === 'string' && isAgentName(value) ? value : undefined;
}

function wordsOf(entry: Json): readonly unknown[] {
  if (!isPlain(entry)) return [];
  const args = entry['args'];
  if (Array.isArray(args)) return args;
  const command = entry['command'];
  return Array.isArray(command) ? command : [];
}

const PLATFORMS: readonly NodeJS.Platform[] = ['win32', 'linux'];

/** One way an npx entry starts AgentLink: its words and the environment it sets. */
interface NpxStart {
  readonly words: string[];
  readonly env: EntryEnv;
}

/**
 * Every npx form AgentLink writes or wrote for `agent`. Arguments: with the npx options for `home`
 * (either system's) or without them (written before); for `default` in a JSON config also with
 * `--agent default`. Starts: `npx …`; on Windows the current `<cmd.exe> /d /c npx …` with
 * WINDOWS_ENTRY_ENV, and the earlier `<cmd.exe> /c npx …` and bare `cmd /c npx …` without an
 * environment (OpenCode also `<cmd.exe> /d /c npx …` without one: its form before `environment`).
 * So an entry written before a change of form (or copied between systems) is still ours; the next
 * write brings it to this system's current form.
 */
function npxStartsFor(def: HarnessDef, agent: string, home: string): NpxStart[] {
  const json = def.format.kind === 'json';
  if (!isAgentName(agent)) throw new HarnessError('unsafe_path');
  const named = agent === DEFAULT_AGENT_NAME ? undefined : agent;
  const options = [...PLATFORMS.map((platform) => npxOptions(home, platform)), []];
  const lists: string[][] = [];
  for (const option of options) {
    lists.push(mcpArgs(named, option));
    if (named === undefined && json) {
      lists.push(mcpArgs(DEFAULT_AGENT_NAME, option));
    }
  }
  const starts = new Map<string, NpxStart>();
  for (const args of lists) {
    for (const start of [
      { words: startWords(args, 'linux'), env: startEnv('linux') },
      { words: startWords(args, 'win32'), env: startEnv('win32') },
      { words: [windowsCmd(), '/c', 'npx', ...args], env: undefined },
      { words: ['cmd', '/c', 'npx', ...args], env: undefined },
      ...(def.id === 'opencode' ? [{ words: startWords(args, 'win32'), env: undefined }] : []),
    ]) {
      starts.set(JSON.stringify(start), start);
    }
  }
  return [...starts.values()];
}

/** The npx forms of `agent` as entries of this harness (npxStartsFor). */
function oursFor(def: HarnessDef, agent: string, home: string): Plain[] {
  return npxStartsFor(def, agent, home).map(({ words, env }) => shapeWords(def, words, env));
}

/**
 * The cmd word as AgentLink writes it when `word` names the same program ignoring letter case
 * (Windows paths are case-insensitive): cmd.exe by its full path (windowsCmd) or the earlier bare
 * `cmd`. Any other word is returned unchanged, so it can only match exactly (fail safe).
 */
function cmdWord(word: unknown): unknown {
  if (typeof word !== 'string') return word;
  const lower = word.toLowerCase();
  if (lower === windowsCmd().toLowerCase()) return windowsCmd();
  if (lower === 'cmd') return 'cmd';
  return word;
}

/** `entry` with its program word in AgentLink's letter case (cmdWord); nothing else changes. */
function withCmdWord(entry: Json): Json {
  if (!isPlain(entry)) return entry;
  const command = entry['command'];
  if (Array.isArray(command)) {
    if (command.length === 0) return entry;
    return { ...entry, command: [cmdWord(command[0]) as Json, ...command.slice(1)] };
  }
  return { ...entry, command: cmdWord(command) as Json };
}

/** The form of an entry that is exactly one of ours, or `undefined`. */
function formOf(
  def: HarnessDef,
  agent: string,
  entry: Json,
  options: EntryOptions,
): EntryForm | undefined {
  if (oursFor(def, agent, options.home).some((form) => same(entry, form))) return 'npx';
  if (options.app !== undefined && same(entry, appEntry(def, agent, options.app))) return 'app';
  return undefined;
}

interface ParsedJson {
  readonly parsed: Plain;
  readonly form: { readonly indent: number | string; readonly newline: boolean };
  readonly servers: Plain | undefined;
}

function parseJsonConfig(def: HarnessDef, text: string): ParsedJson {
  if (def.format.kind !== 'json') throw new HarnessError('unsupported_format');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HarnessError('malformed');
  }
  if (!isPlain(parsed)) throw new HarnessError('malformed');
  const form = canonicalForm(text, parsed);
  if (form === undefined) throw new HarnessError('unsupported_format');
  const servers = parsed[def.format.key];
  if (servers !== undefined && !isPlain(servers)) throw new HarnessError('unsupported_format');
  return { parsed, form, servers };
}

function jsonState(def: HarnessDef, text: string, options: EntryOptions): EntryState {
  const { servers } = parseJsonConfig(def, text);
  if (servers === undefined || !Object.hasOwn(servers, 'agentlink')) return NONE;
  const written = servers['agentlink'] as Json;
  const agent = candidateAgent(wordsOf(written));
  if (agent === undefined) return FOREIGN;
  // The cmd word in our letter case (cmdWord); compared and kept like that.
  const entry = withCmdWord(written);
  const form = formOf(def, agent, entry, options);
  if (form === undefined) return FOREIGN;
  // A copy of an entry known to be exactly ours: it holds no other value of the file.
  return Object.freeze({
    kind: 'agent',
    agent,
    entry: JSON.parse(JSON.stringify(entry)) as Plain,
    form,
    ...npxFlags(
      form,
      wordsOf(entry),
      !same(entry, agentlinkEntry(def, agent, options.home)),
      options,
    ),
  });
}

/** The prefix word of `home`'s npx entries (npxOptions). */
const prefixWord = (home: string): string => `--prefix=${join(home, '.agentlink')}`;

/** `outdated` and `prefix` of an npx entry of ours (none for the app form). */
function npxFlags(
  form: EntryForm,
  words: readonly unknown[],
  outdated: boolean,
  options: EntryOptions,
): { outdated?: true; prefix?: true } {
  if (form !== 'npx') return {};
  return {
    ...(outdated ? { outdated: true as const } : {}),
    ...(words.includes(prefixWord(options.home)) ? { prefix: true as const } : {}),
  };
}

const TOML_HEADER = '[mcp_servers.agentlink]';
const TOML_ARGS = /^args = (\[.*\])$/;
const TOML_COMMAND = /^command = (".*")$/;

interface TomlTable {
  /** The index of the header line in `lines` (split on `\n`; a CRLF line keeps its `\r`). */
  readonly at: number;
  /** How many lines the table has: three, or four with the `env` line. */
  readonly count: number;
  readonly agent: string;
  readonly form: EntryForm;
  /** The table's `command`, `args` (and `env`), as written (one of ours). */
  readonly entry: Plain;
  /** The npx table is not this system's current form. */
  readonly outdated: boolean;
}

/**
 * Codex: the one `[mcp_servers.agentlink]` table, when it is exactly the lines we write (header,
 * `command`, `args`, and on Windows `env`). An `env` with anything else is foreign.
 */
function tomlTable(
  def: HarnessDef,
  text: string,
  options: EntryOptions,
): TomlTable | 'none' | 'foreign' {
  const paths = scanToml(text).paths;
  const ours = paths.filter((p) => p.path[0] === 'mcp_servers');
  // `mcp_servers = { … }` as one value: an agentlink entry inside it cannot be told apart.
  if (ours.some((p) => p.path.length === 1 && p.kind === 'key')) {
    throw new HarnessError('unsupported_format');
  }
  const agentlink = ours.filter((p) => p.path[1] === 'agentlink');
  if (agentlink.length === 0) return 'none';
  const shape = agentlink.map((p) => `${p.kind}:${p.path.join('.')}`).sort();
  const expected = [
    'key:mcp_servers.agentlink.args',
    'key:mcp_servers.agentlink.command',
    'table:mcp_servers.agentlink',
  ];
  const withEnv = [...expected, 'key:mcp_servers.agentlink.env'].sort();
  const hasEnv = shape.join('|') === withEnv.join('|');
  if (!hasEnv && shape.join('|') !== expected.join('|')) return 'foreign';
  const count = hasEnv ? 4 : 3;
  const lines = text.split('\n').map((line) => line.replace(/\r$/, ''));
  const headers = lines.flatMap((line, index) => (line === TOML_HEADER ? [index] : []));
  if (headers.length !== 1) return 'foreign';
  const at = headers[0] as number;
  const argsLine = TOML_ARGS.exec(lines[at + 2] ?? '');
  if (argsLine?.[1] === undefined) return 'foreign';
  let words: unknown;
  try {
    words = JSON.parse(argsLine[1]);
  } catch {
    return 'foreign';
  }
  if (!Array.isArray(words)) return 'foreign';
  const agent = candidateAgent(words);
  if (agent === undefined) return 'foreign';
  // The `command` line with the cmd word in our letter case (cmdWord); other lines as written.
  const table = lines.slice(at, at + count);
  const commandLine = TOML_COMMAND.exec(table[1] ?? '');
  if (commandLine?.[1] !== undefined) {
    let command: unknown;
    try {
      command = JSON.parse(commandLine[1]);
    } catch {
      return 'foreign';
    }
    if (typeof command !== 'string') return 'foreign';
    table[1] = `command = ${JSON.stringify(cmdWord(command))}`;
  }
  const found = table.join('\n');
  for (const { words: start, env } of npxStartsFor(def, agent, options.home)) {
    const [command = 'npx', ...rest] = start;
    if (agentlinkTable(command, rest, env).join('\n') === found) {
      const entry = { command, args: rest, ...(env === undefined ? {} : { env: { ...env } }) };
      const outdated = tomlLinesOf(agent, 'npx', options.home).join('\n') !== found;
      return { at, count, agent, form: 'npx', entry, outdated };
    }
  }
  const app = options.app;
  if (app !== undefined && tomlLinesOf(agent, 'app', options.home, app).join('\n') === found) {
    const { command, args } = appMcpWords(app, agent === DEFAULT_AGENT_NAME ? undefined : agent);
    return { at, count, agent, form: 'app', entry: { command, args }, outdated: false };
  }
  return 'foreign';
}

/**
 * The `agentlink` entry of this harness's config text (`undefined`: no file), entry-only. Throws
 * `malformed` or `unsupported_format` for a file the app cannot read or rewrite exactly.
 */
export function readEntryState(
  def: HarnessDef,
  text: string | undefined,
  options: EntryOptions,
): EntryState {
  if (text === undefined) return NONE;
  if (def.format.kind === 'json') return jsonState(def, text, options);
  if (text === '') return NONE;
  const table = tomlTable(def, text, options);
  if (table === 'none') return NONE;
  if (table === 'foreign') return FOREIGN;
  return Object.freeze({
    kind: 'agent',
    agent: table.agent,
    entry: table.entry,
    form: table.form,
    ...npxFlags(table.form, table.entry['args'] as readonly unknown[], table.outdated, options),
  });
}

/**
 * True when the `agentlink` entry of `text` is our npx entry passing `--prefix` (so npx needs the
 * AgentLink folder): the write that leaves it there must make the folder first. False for no
 * entry (a removal), the app form, an entry without `--prefix` or text that cannot be read.
 */
export function entryNeedsFolder(def: HarnessDef, text: string | undefined, home: string): boolean {
  try {
    const state = readEntryState(def, text, { home });
    return state.kind === 'agent' && state.prefix === true;
  } catch {
    return false;
  }
}

function printJson(parsed: Plain, form: ParsedJson['form']): string {
  return `${JSON.stringify(parsed, null, form.indent)}${form.newline ? '\n' : ''}`;
}

/** The JSON text with the `agentlink` member replaced in place (`entry`) or removed (`undefined`). */
function rewriteJson(def: HarnessDef, text: string, entry: Plain | undefined): string {
  const { parsed, form, servers } = parseJsonConfig(def, text);
  if (def.format.kind !== 'json' || servers === undefined) throw new HarnessError('changed');
  const key = def.format.key;
  const nextServers: Plain = Object.fromEntries(
    Object.entries(servers).flatMap(([name, value]): [string, Json][] =>
      name !== 'agentlink' ? [[name, value]] : entry === undefined ? [] : [[name, entry]],
    ),
  );
  const next: Plain = Object.fromEntries(
    Object.entries(parsed).map(([name, value]): [string, Json] => [
      name,
      name === key ? nextServers : value,
    ]),
  );
  return printJson(next, form);
}

/** Codex: the table lines replaced (`agent`) or removed (`undefined`); other lines unchanged. */
function rewriteToml(
  def: HarnessDef,
  text: string,
  agent: string | undefined,
  form: EntryForm,
  options: EntryOptions,
): string {
  const table = tomlTable(def, text, options);
  if (table === 'none' || table === 'foreign') throw new HarnessError('changed');
  const crlf = text.includes('\r\n');
  const lines = text.split('\n');
  const replacement =
    agent === undefined
      ? []
      : tomlLinesOf(agent, form, options.home, options.app).map((line) =>
          crlf ? `${line}\r` : line,
        );
  lines.splice(table.at, table.count, ...replacement);
  return lines.join('\n');
}

/**
 * The config text with this harness running `agent`: added when there is no entry, replaced when
 * the entry is AgentLink's for another agent (a move) or in another form (WP-D7 "Use the app").
 * A foreign entry is never touched: `changed`.
 */
export function setEntry(
  def: HarnessDef,
  text: string | undefined,
  agent: string,
  options: EntryOptions,
): string {
  const state = readEntryState(def, text, options);
  if (state.kind === 'foreign') throw new HarnessError('changed');
  const form = options.form ?? (state.kind === 'agent' ? state.form : 'npx');
  if (state.kind === 'none') {
    const entry = entryOf(def, agent, form, options.home, options.app);
    const edit =
      def.format.kind === 'json'
        ? addJsonMcpServer(text, entry, def.format.key)
        : addTomlMcpServer(text, tomlLinesOf(agent, form, options.home, options.app));
    if (edit.status !== 'change') throw new HarnessError('changed');
    return edit.text;
  }
  if (text === undefined) throw new HarnessError('changed');
  return def.format.kind === 'json'
    ? rewriteJson(def, text, entryOf(def, agent, form, options.home, options.app))
    : rewriteToml(def, text, agent, form, options);
}

/** The config text without AgentLink's entry. Only an entry AgentLink wrote is removed. */
export function removeEntry(
  def: HarnessDef,
  text: string | undefined,
  options: EntryOptions,
): string {
  const state = readEntryState(def, text, options);
  if (state.kind !== 'agent' || text === undefined) throw new HarnessError('changed');
  return def.format.kind === 'json'
    ? rewriteJson(def, text, undefined)
    : rewriteToml(def, text, undefined, 'npx', options);
}
