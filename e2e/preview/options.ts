// AGREE-PREVIEW: the options and guards of the owner preview launcher (RB-21). Pure: no network, no
// disk writes, no app. The runner (agree-preview.run.ts) calls `checkPreview` before it starts anything.
//
// What is refused, before any app starts:
//   - a `--proofs` value other than `testnet`, `pretend` or `off` (mainnet and every other word are
//     refused); `pretend` is the tests' stand-in inside this process: no network, no chain, no money;
//   - a HOME or TMPDIR that is not a fresh preview folder in a temp area (never the owner's real
//     home, never inside or above it, never `~/.agentlink` or the Keychain folders);
//   - AI-app config variables that point outside the preview HOME (the preview never reads or writes
//     an AI app's configuration);
//   - a chain that is not a known test network.
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';

/** The test networks the preview may touch: Base Sepolia and Gnosis Chiado. Nothing else, ever. */
export const TESTNET_CHAIN_IDS: readonly number[] = Object.freeze([84532, 10200]);

/**
 * The message the first owner's AI sends the second once they are paired, so "Ask to confirm" on a
 * sent message works in the preview (one line, well under the 160-character ask limit).
 */
export const SEED_MESSAGE = 'Delivery on 15 Dec for €500.';

/** The folder name the launcher gives every preview computer. */
export const PREVIEW_PREFIX = 'agentlink-preview-';

/** Environment variables that would point an AI app or the agent data folder somewhere real. */
export const GUARDED_ENV: readonly string[] = Object.freeze([
  'XDG_CONFIG_HOME',
  'CLAUDE_CONFIG_DIR',
  'CODEX_HOME',
  'AGENTLINK_HOME',
]);

/** `--proofs pretend`: what the second owner already asks the first to confirm. */
export const SEED_ASK = 'We meet on 12 Jan at 10:00.';

export type ProofsMode = 'off' | 'testnet' | 'pretend';

export interface PreviewOptions {
  readonly proofs: ProofsMode;
  /** Also serve Gnosis Chiado (held back from automatic selection until CHIADO-ON). */
  readonly chiado: boolean;
  /** The two owners' names. */
  readonly names: readonly [string, string];
}

export class PreviewRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PreviewRefusal';
  }
}

const NAME = /^[\p{L}][\p{L}\p{N} .'-]{0,30}$/u;

/** Parses `--proofs <mode>`, `--chiado`, `--names A,B` (also `--flag=value`). Unknown flags are refused. */
export function parsePreviewArgs(argv: readonly string[]): PreviewOptions {
  let proofs = 'off';
  let chiado = false;
  let names = 'Tali,Marko';
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i] ?? '';
    const eq = raw.indexOf('=');
    const flag = eq === -1 ? raw : raw.slice(0, eq);
    const inline = eq === -1 ? undefined : raw.slice(eq + 1);
    const value = (): string => {
      if (inline !== undefined) return inline;
      i += 1;
      const next = argv[i];
      if (next === undefined || next.startsWith('--')) {
        throw new PreviewRefusal(`${flag} needs a value.`);
      }
      return next;
    };
    if (flag === '--proofs') proofs = value();
    else if (flag === '--chiado') chiado = true;
    else if (flag === '--names') names = value();
    else throw new PreviewRefusal(`Unknown option ${flag}.`);
  }
  if (proofs !== 'testnet' && proofs !== 'pretend' && proofs !== 'off') {
    throw new PreviewRefusal(
      `--proofs "${proofs.slice(0, 20)}" is refused: the preview uses test networks only (testnet), a pretend network (pretend) or none (off).`,
    );
  }
  if (chiado && proofs !== 'testnet') throw new PreviewRefusal('--chiado needs --proofs testnet.');
  const parts = names.split(',').map((n) => n.trim());
  const [a, b] = parts;
  if (parts.length !== 2 || a === undefined || b === undefined || !NAME.test(a) || !NAME.test(b)) {
    throw new PreviewRefusal('--names takes two names, for example Tali,Marko.');
  }
  if (a.toLowerCase() === b.toLowerCase()) throw new PreviewRefusal('The two names must differ.');
  return Object.freeze({ proofs, chiado, names: [a, b] as const });
}

/** The chains the preview may use must all be known test networks. */
export function assertTestnetChains(chainIds: readonly number[]): void {
  for (const id of chainIds) {
    if (!TESTNET_CHAIN_IDS.includes(id)) {
      throw new PreviewRefusal(`Chain ${String(id)} is not a test network: refused.`);
    }
  }
}

export interface PreviewEnvironment {
  readonly env: Readonly<Record<string, string | undefined>>;
  /** The OS user's real home folder (`os.userInfo().homedir`, not `$HOME`). */
  readonly realHome: string;
  /** Folders a preview folder may live under. */
  readonly allowedRoots: readonly string[];
  /** Resolves links; default `fs.realpathSync`. */
  readonly realpath?: (path: string) => string;
}

export const DEFAULT_ROOTS: readonly string[] = Object.freeze([
  '/tmp',
  '/private/tmp',
  '/var/folders',
  '/private/var/folders',
  '/Users/Shared/AgentLink-test',
]);

const inside = (child: string, parent: string): boolean =>
  child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);

function resolved(path: string, real: (p: string) => string): string {
  const abs = resolve(path);
  try {
    return real(abs);
  } catch {
    // A folder that is not there yet: resolve its parent, keep the last name.
    try {
      return join(real(dirname(abs)), basename(abs));
    } catch {
      return abs;
    }
  }
}

function checkFolder(label: string, value: string | undefined, e: PreviewEnvironment): string {
  if (value === undefined || value === '' || !isAbsolute(value)) {
    throw new PreviewRefusal(`${label} must be set to an absolute preview folder.`);
  }
  const real = e.realpath ?? realpathSync;
  const path = resolved(value, real);
  const home = resolved(e.realHome, real);
  if (inside(path, home) || inside(home, path)) {
    throw new PreviewRefusal(`${label} is your real home folder or inside it: refused.`);
  }
  const roots = e.allowedRoots.map((r) => resolved(r, real));
  if (!roots.some((r) => inside(path, r) && path !== r)) {
    throw new PreviewRefusal(`${label} is not in a temp folder: refused.`);
  }
  // The preview folder itself, or a folder above it, carries the preview prefix.
  if (!path.split(sep).some((s) => s.startsWith(PREVIEW_PREFIX))) {
    throw new PreviewRefusal(`${label} is not a preview folder (${PREVIEW_PREFIX}...): refused.`);
  }
  return path;
}

/** Throws a PreviewRefusal unless HOME and TMPDIR are a fresh temp preview folder and nothing real is in reach. */
export function checkPreviewEnvironment(e: PreviewEnvironment): { home: string; tmp: string } {
  const home = checkFolder('HOME', e.env['HOME'], e);
  const tmp = checkFolder('TMPDIR', e.env['TMPDIR'], e);
  const real = e.realpath ?? realpathSync;
  for (const name of GUARDED_ENV) {
    const value = e.env[name];
    if (value === undefined || value === '') continue;
    if (!isAbsolute(value) || !inside(resolved(value, real), home)) {
      throw new PreviewRefusal(`${name} is set outside the preview folder: unset it.`);
    }
  }
  return { home, tmp };
}

/** All guards in one call: the options and the environment. */
export function checkPreview(
  argv: readonly string[],
  e: PreviewEnvironment,
): { options: PreviewOptions; home: string; tmp: string } {
  const options = parsePreviewArgs(argv);
  return { options, ...checkPreviewEnvironment(e) };
}
