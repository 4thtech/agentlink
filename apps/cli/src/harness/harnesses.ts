// The harnesses `init` configures: Claude Code, Codex and Gemini CLI (06 §7, D-73 (7)), and from
// M1-9t OpenCode and Antigravity (D-78). Each is a fixed table entry: where its config lives under the
// home folder, how to tell it is installed, and how the `agentlink` MCP entry is added. Paths never
// come from the environment (CODEX_HOME and similar overrides are not followed: a variable the agent
// can set must not move a write), except Windsurf's own XDG_CONFIG_HOME and APPDATA, which Windsurf
// reads itself: followed only when absolute and inside the home folder. The only path from input is `--config <path>`, for OpenCode and
// Antigravity only, resolved and checked by resolveConfigTarget under the 06 §7 write rules. The entry
// runs `npx -y @4thtech-io/agentlink mcp`, as 06 §7 shows for every harness; a non-default agent adds
// `--agent <name>` (the name is checked against 06 §6 first). Claude Desktop (M1-9w) has its own file
// per system. Cursor and Windsurf are table entries too (M1-36g); VS Code and Cline follow.
//
// An AI app may start the entry in the folder the user has open, so the entry passes npx the same
// options as the installer's launcher (npxOptions): `--prefix=<home>/.agentlink` and the npm
// registry pinned for every package and for the @4thtech-io scope. npx then reads its settings and
// local packages from the AgentLink folder, not from the open folder.
//
// On Windows `npx` is `npx.cmd`, which many apps cannot spawn directly ("spawn npx ENOENT"), so every
// entry there starts with `cmd /d /c npx …` (startWords), with cmd.exe by its full path in the
// Windows folder, and sets NoDefaultCurrentDirectoryInExePath=1 (startEnv) in the entry's
// environment (OpenCode: its `environment` key), so cmd.exe looks up `npx` on PATH only. Entries written before
// these changes stay recognised (entry.ts) and are brought to this form by the next write.
//
// Nothing here puts a secret in a config: the entry holds the command and its arguments only.
import { lstat, realpath, stat } from 'node:fs/promises';
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { windowsSystemProgram } from '@4thtech-io/node';
import { explainJsonConflict, explainTomlConflict, type ConflictDifference } from './conflict.js';
import { unifiedDiff } from './diff.js';
import { entryNeedsFolder, readEntryState, setEntry } from './entry.js';
import { HarnessError, type HarnessErrorCode } from './errors.js';
import { readConfigFile, writeConfigFile, type ConfigFile, type FileOptions } from './files.js';
import { addJsonMcpServer, type Plain } from './json-config.js';
import { addTomlMcpServer, agentlinkTable } from './toml-config.js';
import { ensureAgentlinkFolder } from '../runtime/agent-dir.js';
import { DEFAULT_AGENT_NAME } from '../runtime/agent-name.js';

export type HarnessId =
  | 'claude-code'
  | 'claude-desktop'
  | 'codex'
  | 'gemini-cli'
  | 'opencode'
  | 'antigravity'
  | 'cursor'
  | 'windsurf';

/** The `--harness` values (06 §7, D-78): one harness id, or `none` for the identity only. */
export const HARNESS_IDS: readonly HarnessId[] = Object.freeze([
  'claude-code',
  'claude-desktop',
  'codex',
  'gemini-cli',
  'opencode',
  'antigravity',
  'cursor',
  'windsurf',
]);

/** The harnesses whose config may be named with `--config <path>` (06 §7, D-78). */
export const CONFIG_PATH_HARNESSES: readonly HarnessId[] = Object.freeze([
  'opencode',
  'antigravity',
  'windsurf',
]);

export const isHarnessId = (value: string): value is HarnessId =>
  (HARNESS_IDS as readonly string[]).includes(value);

/** A config file at a place the owner named with `--config`, already resolved and checked. */
export interface ConfigTarget {
  /** The real folder that holds the file (exists). */
  readonly dir: string;
  /** The file name (no separator). */
  readonly name: string;
  /** How the path is shown: under the home folder as `~/…`. */
  readonly display: string;
}

export const PACKAGE_NAME = '@4thtech-io/agentlink';

export interface HarnessContext extends FileOptions {
  readonly home: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly platform?: NodeJS.Platform;
  /** The local agent name when it is not the default one. Already checked against 06 §6. */
  readonly agent?: string;
  /** Unix seconds, for the backup's name. */
  readonly now: number;
  /** `--config`: the file to use instead of the harness's default (OpenCode and Antigravity only). */
  readonly config?: ConfigTarget;
}

export interface HarnessDef {
  readonly id: HarnessId;
  /** Fixed display name (never taken from a file). */
  readonly appName: string;
  /** The config file below the home folder (the same on every system unless `byPlatform` is set). */
  readonly parts: readonly string[];
  /**
   * Desktop apps keep their config in a place that depends on the system (M1-9w). A system that is
   * not listed is unsupported: nothing is detected or written there.
   */
  readonly byPlatform?: Readonly<
    Partial<
      Record<
        'darwin' | 'linux' | 'win32',
        {
          readonly parts: readonly string[];
          readonly installedMarks: readonly (readonly string[])[];
        }
      >
    >
  >;
  /** Things below the home folder whose presence means the app is installed. */
  readonly installedMarks: readonly (readonly string[])[];
  /** The command name searched on PATH (none for a desktop app). */
  readonly binary?: string;
  /**
   * U3-f: how the `agentlink` entry is stored, for the app's entry-only view and its replace and
   * remove (entry.ts): a JSON member under `key` built by `entry`, or Codex's TOML table.
   */
  readonly format:
    | {
        readonly kind: 'json';
        readonly key: 'mcpServers' | 'mcp';
        readonly entry: (args: readonly string[], platform?: NodeJS.Platform) => Plain;
        /**
         * WP-D7: the same entry for any program and its arguments (the app form starts the app's
         * bundled Node with its CLI: `<node> <cli> mcp …`, never through a shell).
         */
        readonly shape: (command: string, args: readonly string[], env?: EntryEnv) => Plain;
      }
    | { readonly kind: 'toml' };
  readonly edit: (
    text: string | undefined,
    args: readonly string[],
  ) => ReturnType<typeof addJsonMcpServer> | ReturnType<typeof addTomlMcpServer>;
}

/** Codex's table lines for these `mcp` arguments, in this system's start form. */
export function tomlTableFor(
  args: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string[] {
  const { command, args: rest, env } = split(args, platform);
  return agentlinkTable(command, rest, env);
}

/** The registry the entries pin, as the installer's launcher does. */
export const NPM_REGISTRY = 'https://registry.npmjs.org/';

/** Characters cmd.exe reads specially, even inside quotes (`%`) or in an unquoted word. */
const CMD_SPECIAL = /[%^&|<>"!]/;

/**
 * The npx options in front of the package name, the same as the installer's launcher passes: a
 * fixed `--prefix` (the AgentLink folder, `<home>/.agentlink`, an absolute path) and the npm
 * registry pinned for every package and for the @4thtech-io scope. With them npx reads its project
 * settings and local packages from the AgentLink folder, never from the folder an AI app starts the
 * entry in. On Windows the entry runs through cmd.exe: a folder path that cmd.exe would read
 * specially is left out (the registry options stay), so the entry still starts. `home` must be an
 * absolute path (`unsafe_path` otherwise): a relative `--prefix` would follow the open folder.
 */
export function npxOptions(home: string, platform: NodeJS.Platform = process.platform): string[] {
  if (home === '' || !isAbsolute(home)) throw new HarnessError('unsafe_path');
  const prefix = prefixLeftOut(home, platform) ? [] : [`--prefix=${join(home, '.agentlink')}`];
  return [...prefix, `--registry=${NPM_REGISTRY}`, `--@4thtech-io:registry=${NPM_REGISTRY}`];
}

/**
 * True when the entries for `home` cannot carry `--prefix` (Windows, a home path with a character
 * cmd.exe reads specially). `init` and `agentlink doctor` then say so in fixed words, and the local
 * app's list marks it (`prefixLeftOut`).
 */
export function prefixLeftOut(home: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' && CMD_SPECIAL.test(join(home, '.agentlink'));
}

/**
 * The entry's arguments: `-y`, the npx `options` (npxOptions; `[]` is the form written before
 * them), the package and `mcp`. The default agent has no `--agent` (06 §7), any other one ends in
 * it.
 */
export const mcpArgs = (agent: string | undefined, options: readonly string[]): string[] => [
  '-y',
  ...options,
  PACKAGE_NAME,
  'mcp',
  ...(agent === undefined ? [] : ['--agent', agent]),
];

/** cmd.exe by its full path in the Windows folder (windowsSystemProgram). */
export const windowsCmd = (): string => windowsSystemProgram('cmd.exe');

/** The environment a Windows entry sets: cmd.exe then looks up `npx` on PATH only. */
export const WINDOWS_ENTRY_ENV: Readonly<Record<string, string>> = Object.freeze({
  NoDefaultCurrentDirectoryInExePath: '1',
});

/**
 * The words that start AgentLink: `npx …`, and on Windows `<cmd.exe> /d /c npx …` (npx is a `.cmd`
 * file there, which an app cannot spawn without the shell; `/d` skips cmd.exe's AutoRun commands).
 * `platform` is for tests; it defaults to this system.
 */
export const startWords = (
  args: readonly string[],
  platform: NodeJS.Platform = process.platform,
): string[] =>
  platform === 'win32' ? [windowsCmd(), '/d', '/c', 'npx', ...args] : ['npx', ...args];

/** The environment the entry sets on `platform` (Windows: WINDOWS_ENTRY_ENV), or none. */
export const startEnv = (
  platform: NodeJS.Platform = process.platform,
): Readonly<Record<string, string>> | undefined =>
  platform === 'win32' ? WINDOWS_ENTRY_ENV : undefined;

/** `command` plus `args` (and the environment) for the entries that keep them apart. */
const split = (args: readonly string[], platform: NodeJS.Platform) => {
  const [command = 'npx', ...rest] = startWords(args, platform);
  return { command, args: rest, env: startEnv(platform) };
};

/** Environment variables of an entry (`undefined`: the entry sets none). */
export type EntryEnv = Readonly<Record<string, string>> | undefined;

// The entries each harness gets (06 §7): one shape per harness (any program, its arguments and the
// environment it sets), and the npx form built from it, shared by `edit` and `format`. Claude Code,
// Claude Desktop, Cursor, Windsurf, Gemini CLI and Antigravity take an `env` object of strings;
// Codex an `env` table (toml-config.ts); OpenCode an `environment` object of strings
// (opencode.ai/docs/mcp-servers, the same key the shared server connection guide uses).
type Shape = (command: string, args: readonly string[], env?: EntryEnv) => Plain;
const withEnv = (env: EntryEnv): Plain => (env === undefined ? {} : { env: { ...env } });
const claudeCodeShape: Shape = (command, args, env) => ({
  type: 'stdio',
  command,
  args: [...args],
  env: { ...env },
});
const stdioShape: Shape = (command, args, env) => ({ command, args: [...args], ...withEnv(env) });
const openCodeShape: Shape = (command, args, env) => ({
  type: 'local',
  command: [command, ...args],
  enabled: true,
  ...(env === undefined ? {} : { environment: { ...env } }),
});
const cursorShape: Shape = (command, args, env) => ({
  type: 'stdio',
  command,
  args: [...args],
  ...withEnv(env),
});
const npxForm =
  (shape: Shape) =>
  (args: readonly string[], platform: NodeJS.Platform = process.platform): Plain => {
    const { command, args: rest, env } = split(args, platform);
    return shape(command, rest, env);
  };
const claudeCodeEntry = npxForm(claudeCodeShape);
const stdioEntry = npxForm(stdioShape);
const openCodeEntry = npxForm(openCodeShape);
const cursorEntry = npxForm(cursorShape);
const json = (key: 'mcpServers' | 'mcp', shape: Shape) =>
  Object.freeze({ kind: 'json', key, entry: npxForm(shape), shape }) as HarnessDef['format'];

export const HARNESSES: readonly HarnessDef[] = Object.freeze<HarnessDef[]>([
  {
    id: 'claude-code',
    appName: 'Claude Code',
    // User scope: the top-level `mcpServers` of ~/.claude.json.
    parts: ['.claude.json'],
    installedMarks: [['.claude'], ['.claude.json']],
    binary: 'claude',
    format: json('mcpServers', claudeCodeShape),
    edit: (text, args) => addJsonMcpServer(text, claudeCodeEntry(args)),
  },
  {
    // Claude desktop app (chat), not Claude Code: its own file, `claude_desktop_config.json` (06 §7,
    // M1-9w). macOS: ~/Library/Application Support/Claude; Windows: %APPDATA%\\Claude, which is
    // ~/AppData/Roaming/Claude (APPDATA itself is not followed, like every other env value). No Linux
    // app. The entry has the stdio shape every other harness gets: `command` and `args`.
    id: 'claude-desktop',
    appName: 'Claude Desktop',
    parts: [],
    byPlatform: {
      darwin: {
        parts: ['Library', 'Application Support', 'Claude', 'claude_desktop_config.json'],
        installedMarks: [['Library', 'Application Support', 'Claude']],
      },
      win32: {
        parts: ['AppData', 'Roaming', 'Claude', 'claude_desktop_config.json'],
        installedMarks: [['AppData', 'Roaming', 'Claude']],
      },
    },
    installedMarks: [],
    format: json('mcpServers', stdioShape),
    edit: (text, args) => addJsonMcpServer(text, stdioEntry(args)),
  },
  {
    id: 'codex',
    appName: 'Codex',
    parts: ['.codex', 'config.toml'],
    installedMarks: [['.codex']],
    binary: 'codex',
    format: Object.freeze({ kind: 'toml' }),
    edit: (text, args) => addTomlMcpServer(text, tomlTableFor(args)),
  },
  {
    id: 'gemini-cli',
    appName: 'Gemini CLI',
    parts: ['.gemini', 'settings.json'],
    // Not the whole ~/.gemini folder: Antigravity keeps its config there too (IR-M1-9t-1 L-3). The
    // `gemini` binary on PATH or its settings file means Gemini CLI.
    installedMarks: [['.gemini', 'settings.json']],
    binary: 'gemini',
    format: json('mcpServers', stdioShape),
    edit: (text, args) => addJsonMcpServer(text, stdioEntry(args)),
  },
  {
    // https://opencode.ai/docs/mcp-servers/ (checked 2026-10-16): `mcp.<name>` with `type: "local"`,
    // `command` as one array (program and arguments), `enabled` and, on Windows, `environment`.
    id: 'opencode',
    appName: 'OpenCode',
    parts: ['.config', 'opencode', 'opencode.json'],
    installedMarks: [['.config', 'opencode']],
    binary: 'opencode',
    format: json('mcp', openCodeShape),
    edit: (text, args) => addJsonMcpServer(text, openCodeEntry(args), 'mcp'),
  },
  {
    // https://antigravity.google/docs/mcp (checked 2026-10-16): global `~/.gemini/config/mcp_config.json`,
    // `mcpServers.<name>` with `command` and `args`. Older builds read another file: `--config`.
    id: 'antigravity',
    appName: 'Antigravity',
    parts: ['.gemini', 'config', 'mcp_config.json'],
    installedMarks: [
      ['.gemini', 'antigravity'],
      ['.gemini', 'config', 'mcp_config.json'],
    ],
    binary: 'antigravity',
    format: json('mcpServers', stdioShape),
    edit: (text, args) => addJsonMcpServer(text, stdioEntry(args)),
  },
  {
    // https://cursor.com/docs/context/mcp (checked 2026-10-22): global `~/.cursor/mcp.json`,
    // `mcpServers.<name>` with `type: "stdio"`, `command` and `args`.
    id: 'cursor',
    appName: 'Cursor',
    parts: ['.cursor', 'mcp.json'],
    installedMarks: [['.cursor']],
    binary: 'cursor',
    format: json('mcpServers', cursorShape),
    edit: (text, args) => addJsonMcpServer(text, cursorEntry(args)),
  },
  {
    // https://docs.devin.ai/windsurf/plugins/cascade/mcp (checked 2026-10-22; docs.windsurf.com
    // redirects there): Cascade's file is `~/.config/devin/mcp_config.json` (macOS and Linux) and
    // `%AppData%/devin/mcp_config.json` (Windows, ~/AppData/Roaming/devin). The docs honour
    // `$XDG_CONFIG_HOME` (macOS, Linux) and `%AppData%` (Windows), so envConfigParts follows them
    // when absolute and inside the home folder (else refused). Older installs keep `~/.codeium/windsurf/mcp_config.json`: detected,
    // and named with `--config`. `mcpServers.<name>` with `command` and `args`.
    id: 'windsurf',
    appName: 'Windsurf',
    parts: [],
    byPlatform: {
      darwin: {
        parts: ['.config', 'devin', 'mcp_config.json'],
        installedMarks: [
          ['.config', 'devin'],
          ['.codeium', 'windsurf'],
        ],
      },
      linux: {
        parts: ['.config', 'devin', 'mcp_config.json'],
        installedMarks: [
          ['.config', 'devin'],
          ['.codeium', 'windsurf'],
        ],
      },
      win32: {
        parts: ['AppData', 'Roaming', 'devin', 'mcp_config.json'],
        installedMarks: [
          ['AppData', 'Roaming', 'devin'],
          ['.codeium', 'windsurf'],
        ],
      },
    },
    installedMarks: [],
    binary: 'windsurf',
    format: json('mcpServers', stdioShape),
    edit: (text, args) => addJsonMcpServer(text, stdioEntry(args)),
  },
]);

/** The table entry for a harness id. */
export function harnessById(id: HarnessId): HarnessDef {
  const def = HARNESSES.find((h) => h.id === id);
  if (def === undefined) throw new Error('unknown harness');
  return def;
}

/** The config file's parts on this system, or `undefined` when the app has none here (Linux). */
export function configParts(
  def: HarnessDef,
  platform: NodeJS.Platform = process.platform,
): readonly string[] | undefined {
  if (def.byPlatform === undefined) return def.parts;
  return platform === 'darwin' || platform === 'linux' || platform === 'win32'
    ? def.byPlatform[platform]?.parts
    : undefined;
}

/** `~/.codex/config.toml`: how a config path is shown to the user. */
export function displayPath(
  def: HarnessDef,
  config?: ConfigTarget,
  platform: NodeJS.Platform = process.platform,
): string {
  if (config !== undefined) return config.display;
  return `~/${(configParts(def, platform) ?? def.parts).join('/')}`;
}

/**
 * Resolves `--config <path>` under the 06 §7 harness-config write rules (D-78): the folder is
 * resolved with `realpath` (links in folders followed) and must exist; the file must be a `.json`
 * file; nothing under `~/.agentlink`, `~/.ssh`, `~/.gnupg` or the keychain folders. The final
 * component is checked again when it is read and written (no link, a regular file with one name,
 * O_NOFOLLOW; files.ts), and the write is atomic (a temporary file and a rename in the same folder).
 * These checks stop accidents and redirection by inbound content or tool arguments; a same-user
 * process can still swap a folder in between (TOCTOU, G-1). Throws `unsafe_path`.
 */
export async function resolveConfigTarget(home: string, typed: string): Promise<ConfigTarget> {
  if (typed === '' || typed.includes('\0')) throw new HarnessError('unsafe_path');
  const absolute = resolve(typed);
  const name = basename(absolute);
  if (!name.endsWith('.json') || name === '.json') throw new HarnessError('unsafe_path');
  let dir: string;
  let homeReal: string;
  try {
    dir = await realpath(dirname(absolute));
    homeReal = await realpath(home);
  } catch {
    throw new HarnessError('unsafe_path');
  }
  if (
    !(await stat(dir).then(
      (info) => info.isDirectory(),
      () => false,
    ))
  ) {
    throw new HarnessError('unsafe_path');
  }
  const roots = [
    ['.agentlink'],
    ['.ssh'],
    ['.gnupg'],
    ['Library', 'Keychains'],
    ['.local', 'share', 'keyrings'],
  ].map((parts) => join(homeReal, ...parts));
  // Both spellings of each root: as named, and resolved (a root such as ~/.agentlink may itself be
  // a link to another folder; IR-M1-9t-1 L-1). A root that does not exist is checked as named.
  const forbidden: string[] = [];
  for (const root of roots) {
    forbidden.push(root);
    try {
      forbidden.push(await realpath(root));
    } catch {
      // Not there: only the named spelling applies.
    }
  }
  for (const root of forbidden) {
    if (dir === root || dir.startsWith(`${root}${sep}`)) throw new HarnessError('unsafe_path');
  }
  const path = join(dir, name);
  const inHome = relative(homeReal, path);
  const display =
    inHome !== '' && !inHome.startsWith('..') && !isAbsolute(inHome)
      ? `~/${inHome.split(sep).join('/')}`
      : path;
  return Object.freeze({ dir, name, display });
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

/** True when `name` is a file in a PATH folder. Relative PATH entries are ignored. */
async function onPath(
  name: string,
  env: HarnessContext['env'],
  platform: NodeJS.Platform,
): Promise<boolean> {
  const folders = (env['PATH'] ?? '').split(delimiter).filter((p) => p !== '' && isAbsolute(p));
  const names = platform === 'win32' ? [`${name}.exe`, `${name}.cmd`, name] : [name];
  for (const folder of folders) {
    for (const candidate of names) {
      try {
        if ((await stat(join(folder, candidate))).isFile()) return true;
      } catch {
        // not here
      }
    }
  }
  return false;
}

/** The harnesses that look installed on this computer, in table order. */
export async function detectHarnesses(context: HarnessContext): Promise<HarnessDef[]> {
  const found: HarnessDef[] = [];
  for (const def of HARNESSES) {
    const platform = context.platform ?? process.platform;
    let installed = false;
    if (configParts(def, platform) === undefined) continue;
    const marks =
      def.byPlatform === undefined
        ? def.installedMarks
        : ((platform === 'darwin' || platform === 'linux' || platform === 'win32'
            ? def.byPlatform[platform]?.installedMarks
            : undefined) ?? []);
    for (const mark of marks) {
      if (await exists(join(context.home, ...mark))) installed = true;
    }
    if (def.binary !== undefined) installed ||= await onPath(def.binary, context.env, platform);
    if (installed) found.push(def);
  }
  return found;
}

export type HarnessPlan =
  | {
      readonly status: 'change';
      readonly def: HarnessDef;
      readonly before: ConfigFile;
      readonly text: string;
      /** The exact diff, as display lines. */
      readonly diff: readonly string[];
      /** The file as shown to the user (`~/…` or the `--config` display): the diff names it too. */
      readonly path: string;
      /** The absolute file that `applyHarness` writes, resolved once here (environment applied). */
      readonly file: string;
      /** Where `applyHarness` writes: the folder and the parts below it, checked again at write. */
      readonly base: string;
      readonly parts: readonly string[];
      /** The entry is AgentLink's for this agent in a form written before: brought up to date. */
      readonly update?: true;
    }
  /** AgentLink is already configured there, as it would write it. */
  | { readonly status: 'present'; readonly def: HarnessDef }
  /** An `agentlink` entry exists and differs: left alone. */
  | {
      readonly status: 'conflict';
      readonly def: HarnessDef;
      /** How the entry differs (M1-UX-MULTI-AGENT): fixed kinds and valid agent names only. */
      readonly difference: ConflictDifference;
      /** The settings file as shown to the user (`~/…`), for the remove-by-hand hint. */
      readonly path: string;
    }
  /** Refused with a reason (unsafe path, malformed file, form that cannot be edited exactly). */
  | { readonly status: 'blocked'; readonly def: HarnessDef; readonly reason: HarnessErrorCode };

/**
 * Windsurf reads `$XDG_CONFIG_HOME/devin/mcp_config.json` (macOS, Linux) and `%AppData%/devin/…`
 * (Windows) when the variable is set (docs.devin.ai, 2026-10-22). A relative or empty value is
 * ignored (XDG spec). The folder is turned into parts below the home folder so the usual folder and
 * link checks apply to every level; a folder outside the home folder is refused (`unsafe_path`).
 * `undefined`: use the default.
 */
async function envConfigParts(
  def: HarnessDef,
  context: HarnessContext,
): Promise<readonly string[] | undefined> {
  if (def.id !== 'windsurf') return undefined;
  const win = (context.platform ?? process.platform) === 'win32';
  const value = context.env[win ? 'APPDATA' : 'XDG_CONFIG_HOME'];
  if (value === undefined || value === '' || value.includes('\0') || !isAbsolute(value)) {
    return undefined;
  }
  let homeReal: string;
  try {
    homeReal = await realpath(context.home);
  } catch {
    throw new HarnessError('unsafe_path');
  }
  const inside = relative(homeReal, resolve(value, 'devin', 'mcp_config.json'));
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
    throw new HarnessError('unsafe_path');
  }
  return inside.split(sep);
}

/** The folder and parts of the file to read and write: the default, or the `--config` target. */
async function where(
  def: HarnessDef,
  context: HarnessContext,
): Promise<[string, readonly string[]]> {
  const config = context.config;
  if (config === undefined) {
    const parts = configParts(def, context.platform);
    if (parts === undefined) throw new HarnessError('unsupported_platform');
    return [context.home, (await envConfigParts(def, context)) ?? parts];
  }
  if (!(CONFIG_PATH_HARNESSES as readonly string[]).includes(def.id)) {
    throw new HarnessError('unsafe_path');
  }
  return [config.dir, [config.name]];
}

/**
 * U3-f: where a harness's config is read and written, with no `--config` (the app never takes a
 * path from the page): the folder, the parts below it and the path as shown (`~/…`). Throws
 * `unsupported_platform`, or `unsafe_path` for an environment folder outside the home folder;
 * Claude Code with CLAUDE_CONFIG_DIR set is `unsupported_format` (planHarness refuses it the same
 * way).
 */
export async function configLocation(
  def: HarnessDef,
  context: Omit<HarnessContext, 'config' | 'agent' | 'now'>,
): Promise<{ readonly base: string; readonly parts: readonly string[]; readonly path: string }> {
  if (def.id === 'claude-code' && (context.env['CLAUDE_CONFIG_DIR'] ?? '') !== '') {
    throw new HarnessError('unsupported_format');
  }
  const full: HarnessContext = { ...context, now: 0 };
  const envParts = await envConfigParts(def, full);
  const [base, parts] = await where(def, full);
  const path =
    envParts !== undefined
      ? `~/${envParts.join('/')}`
      : displayPath(def, undefined, context.platform);
  return Object.freeze({ base, parts, path });
}

/** Reads the harness's config and works out the exact change, without writing anything. */
export async function planHarness(def: HarnessDef, context: HarnessContext): Promise<HarnessPlan> {
  // CLAUDE_CONFIG_DIR moves Claude Code's files; a write to ~/.claude.json would report success on a
  // file it does not read. It is not followed (an environment value must not move a write): refused.
  if (def.id === 'claude-code' && (context.env['CLAUDE_CONFIG_DIR'] ?? '') !== '') {
    return { status: 'blocked', def, reason: 'unsupported_format' };
  }
  try {
    const envParts = context.config === undefined ? await envConfigParts(def, context) : undefined;
    // M1-36g-c: resolved once, so the path shown, the path a confirmation code binds and the path
    // written are the same (the environment is applied here, not again at write).
    const [base, parts] = await where(def, context);
    const before = await readConfigFile(base, parts, context);
    const args = mcpArgs(context.agent, npxOptions(context.home));
    const edit = def.edit(before.text, args);
    if (edit.status === 'present') return { status: 'present', def };
    const path =
      context.config === undefined && envParts !== undefined
        ? `~/${envParts.join('/')}`
        : displayPath(def, context.config, context.platform);
    if (edit.status === 'conflict') {
      // AgentLink's own entry for this agent in a form written before (no npx options, or the
      // other system's start words): brought to this form, shown and confirmed like any change.
      const update = updateText(def, before.text, context);
      if (update !== undefined) {
        return {
          status: 'change',
          def,
          before,
          text: update,
          diff: unifiedDiff(before.text ?? '', update, path),
          path,
          file: join(base, ...parts),
          base,
          parts,
          update: true,
        };
      }
      const difference =
        def.parts.at(-1)?.endsWith('.toml') === true
          ? explainTomlConflict(before.text, args)
          : explainJsonConflict(before.text, def.id === 'opencode' ? 'mcp' : 'mcpServers', args);
      return { status: 'conflict', def, difference, path };
    }
    return {
      status: 'change',
      def,
      before,
      text: edit.text,
      diff: unifiedDiff(before.text ?? '', edit.text, path),
      path,
      file: join(base, ...parts),
      base,
      parts,
    };
  } catch (error) {
    if (error instanceof HarnessError) return { status: 'blocked', def, reason: error.code };
    throw error;
  }
}

/**
 * The config text with AgentLink's npx entry for this agent rewritten in the current form, when the
 * `agentlink` entry is exactly one AgentLink wrote before for the same agent (entry.ts); otherwise
 * `undefined` (another agent, the desktop app's form, or an entry AgentLink did not write).
 */
function updateText(
  def: HarnessDef,
  text: string | undefined,
  context: HarnessContext,
): string | undefined {
  if (text === undefined) return undefined;
  const agent = context.agent ?? DEFAULT_AGENT_NAME;
  try {
    const state = readEntryState(def, text, { home: context.home });
    if (state.kind !== 'agent' || state.form !== 'npx' || state.agent !== agent) return undefined;
    const next = setEntry(def, text, agent, { home: context.home, form: 'npx' });
    return next === text ? undefined : next;
  } catch {
    // Not a file the entry can be rewritten in exactly: left to the conflict path.
    return undefined;
  }
}

/** Writes a planned change (atomic, with a backup). Returns the backup's file name, if any. */
export async function applyHarness(
  plan: Extract<HarnessPlan, { status: 'change' }>,
  context: HarnessContext,
): Promise<{ backup: string | undefined }> {
  // The entry's npx `--prefix` names the AgentLink folder; npx cannot start without it, so it is
  // made first when missing (0700). Nothing is written to the app's settings if that fails. A plan
  // whose result has no such entry (a removal) makes no folder.
  if (entryNeedsFolder(plan.def, plan.text, context.home)) {
    await ensureAgentlinkFolder(context.home).catch(() => {
      throw new HarnessError('write_failed');
    });
  }
  // The location planned (and bound by the confirmation code), never re-resolved from the environment.
  return writeConfigFile(plan.base, plan.parts, plan.before, plan.text, context);
}
