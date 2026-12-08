// Cursor and Windsurf init targets (M1-36g; 06 §7): where each app keeps its MCP file, the exact
// entry, diff before write, and nothing written without a confirmed apply.
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  HARNESS_IDS,
  CONFIG_PATH_HARNESSES,
  applyHarness,
  configParts,
  detectHarnesses,
  displayPath,
  harnessById,
  isHarnessId,
  npxOptions,
  planHarness,
  type HarnessContext,
  type HarnessId,
} from './harnesses.js';

let home: string;
beforeEach(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), 'agentlink-cw-')));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const ctx = (extra: Partial<HarnessContext> = {}): HarnessContext => ({
  home,
  env: {},
  now: 1_800_000_000,
  ...extra,
});
/** The arguments `init` writes: -y, the npx options for this home, the package and mcp. */
const args = () => ['-y', ...npxOptions(home), '@4thtech-io/agentlink', 'mcp'];
/** The arguments as written before the npx options. */
const OLD_ARGS = ['-y', '@4thtech-io/agentlink', 'mcp'];
const CURSOR = 'cursor' as HarnessId;
const WINDSURF = 'windsurf' as HarnessId;

describe('Cursor', () => {
  it('is a known harness with the global file ~/.cursor/mcp.json on every system', () => {
    expect(isHarnessId('cursor')).toBe(true);
    expect(HARNESS_IDS).toContain(CURSOR);
    for (const platform of ['darwin', 'linux', 'win32'] as const) {
      expect(configParts(harnessById(CURSOR), platform)).toEqual(['.cursor', 'mcp.json']);
    }
    expect(displayPath(harnessById(CURSOR))).toBe('~/.cursor/mcp.json');
  });

  it('is detected by its folder', async () => {
    expect((await detectHarnesses(ctx())).map((d) => d.id)).not.toContain(CURSOR);
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    expect((await detectHarnesses(ctx())).map((d) => d.id)).toContain(CURSOR);
  });

  it('shows the diff and writes nothing until applied; then writes the stdio entry', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    const plan = await planHarness(harnessById(CURSOR), ctx());
    expect(plan.status).toBe('change');
    if (plan.status !== 'change') return;
    expect(plan.diff.join('\n')).toContain('+++ b/~/.cursor/mcp.json');
    expect(await readdir(join(home, '.cursor'))).toEqual([]);
    await applyHarness(plan, ctx());
    expect(JSON.parse(await readFile(join(home, '.cursor', 'mcp.json'), 'utf8'))).toEqual({
      mcpServers: { agentlink: { type: 'stdio', command: 'npx', args: args() } },
    });
  });

  it('a failed AgentLink folder step leaves the settings unwritten (write_failed)', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    await writeFile(join(home, '.agentlink'), 'not a folder');
    const plan = await planHarness(harnessById(CURSOR), ctx());
    if (plan.status !== 'change') throw new Error('expected change');
    await expect(applyHarness(plan, ctx())).rejects.toMatchObject({ code: 'write_failed' });
    expect(await readdir(join(home, '.cursor'))).toEqual([]);
    expect(await readFile(join(home, '.agentlink'), 'utf8')).toBe('not a folder');
  });

  it('a plan whose result has no AgentLink entry (a removal) makes no folder', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    const plan = await planHarness(harnessById(CURSOR), ctx());
    if (plan.status !== 'change') throw new Error('expected change');
    await applyHarness({ ...plan, text: '{\n  "mcpServers": {}\n}\n' }, ctx());
    expect(await readdir(home)).toEqual(['.cursor']);
  });

  it('keeps other servers, backs up, and appends --agent for a named agent', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    await writeFile(
      join(home, '.cursor', 'mcp.json'),
      `${JSON.stringify({ mcpServers: { other: { command: 'x' } } }, null, 2)}\n`,
      { mode: 0o600 },
    );
    const c = ctx({ agent: 'cursor' });
    const plan = await planHarness(harnessById(CURSOR), c);
    if (plan.status !== 'change') throw new Error('expected change');
    const { backup } = await applyHarness(plan, c);
    expect(backup).toBeDefined();
    const written = JSON.parse(await readFile(join(home, '.cursor', 'mcp.json'), 'utf8'));
    expect(written.mcpServers.other).toEqual({ command: 'x' });
    expect(written.mcpServers.agentlink.args).toEqual([...args(), '--agent', 'cursor']);
  });

  it('leaves a different agentlink entry alone', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    await writeFile(
      join(home, '.cursor', 'mcp.json'),
      `${JSON.stringify({ mcpServers: { agentlink: { command: 'evil' } } }, null, 2)}\n`,
      { mode: 0o600 },
    );
    expect((await planHarness(harnessById(CURSOR), ctx())).status).toBe('conflict');
  });

  it('brings an entry written before the npx options up to date, as a shown change', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    const file = (agentlink: unknown) =>
      `${JSON.stringify({ mcpServers: { agentlink, other: { command: 'x' } } }, null, 2)}\n`;
    const older = { type: 'stdio', command: 'npx', args: [...OLD_ARGS, '--agent', 'cursor'] };
    await writeFile(join(home, '.cursor', 'mcp.json'), file(older), { mode: 0o600 });
    const c = ctx({ agent: 'cursor' });
    const plan = await planHarness(harnessById(CURSOR), c);
    if (plan.status !== 'change') throw new Error('expected change');
    expect(plan.update).toBe(true);
    expect(plan.diff.join('\n')).toContain('--registry=https://registry.npmjs.org/');
    await applyHarness(plan, c);
    const updated = { type: 'stdio', command: 'npx', args: [...args(), '--agent', 'cursor'] };
    expect(await readFile(join(home, '.cursor', 'mcp.json'), 'utf8')).toBe(file(updated));
    expect((await planHarness(harnessById(CURSOR), c)).status).toBe('present');
  });

  it('an older entry for another agent stays a conflict', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    const older = { type: 'stdio', command: 'npx', args: [...OLD_ARGS, '--agent', 'work'] };
    await writeFile(
      join(home, '.cursor', 'mcp.json'),
      `${JSON.stringify({ mcpServers: { agentlink: older } }, null, 2)}\n`,
      { mode: 0o600 },
    );
    const plan = await planHarness(harnessById(CURSOR), ctx({ agent: 'cursor' }));
    expect(plan).toMatchObject({
      status: 'conflict',
      difference: { kind: 'other_agent', existing: 'work', wanted: 'cursor' },
    });
  });

  it('refuses malformed JSON without writing', async () => {
    await mkdir(join(home, '.cursor'), { mode: 0o700 });
    await writeFile(join(home, '.cursor', 'mcp.json'), '{ nope', { mode: 0o600 });
    expect((await planHarness(harnessById(CURSOR), ctx())).status).toBe('blocked');
    expect(await readFile(join(home, '.cursor', 'mcp.json'), 'utf8')).toBe('{ nope');
  });
});

describe('Windsurf', () => {
  it('is a known harness; file is ~/.config/devin on macOS and Linux, AppData on Windows', () => {
    expect(isHarnessId('windsurf')).toBe(true);
    const def = harnessById(WINDSURF);
    expect(configParts(def, 'darwin')).toEqual(['.config', 'devin', 'mcp_config.json']);
    expect(configParts(def, 'linux')).toEqual(['.config', 'devin', 'mcp_config.json']);
    expect(configParts(def, 'win32')).toEqual(['AppData', 'Roaming', 'devin', 'mcp_config.json']);
    expect(displayPath(def, undefined, 'linux')).toBe('~/.config/devin/mcp_config.json');
  });

  it('allows --config for an older install that keeps the file elsewhere', () => {
    expect(CONFIG_PATH_HARNESSES).toContain(WINDSURF);
  });

  it('is detected by either the new or the older folder', async () => {
    const linux = ctx({ platform: 'linux' });
    expect((await detectHarnesses(linux)).map((d) => d.id)).not.toContain(WINDSURF);
    await mkdir(join(home, '.codeium', 'windsurf'), { recursive: true, mode: 0o700 });
    expect((await detectHarnesses(linux)).map((d) => d.id)).toContain(WINDSURF);
  });

  it('shows the diff, writes nothing before apply, then writes command and args only', async () => {
    const c = ctx({ platform: 'linux' });
    const plan = await planHarness(harnessById(WINDSURF), c);
    if (plan.status !== 'change') throw new Error('expected change');
    expect(plan.diff.join('\n')).toContain('~/.config/devin/mcp_config.json');
    expect(await readdir(home)).toEqual([]);
    await applyHarness(plan, c);
    expect(
      JSON.parse(await readFile(join(home, '.config', 'devin', 'mcp_config.json'), 'utf8')),
    ).toEqual({ mcpServers: { agentlink: { command: 'npx', args: args() } } });
  });

  it('follows an absolute XDG_CONFIG_HOME inside the home folder', async () => {
    const c = ctx({ platform: 'linux', env: { XDG_CONFIG_HOME: join(home, 'xdg') } });
    const plan = await planHarness(harnessById(WINDSURF), c);
    if (plan.status !== 'change') throw new Error('expected change');
    expect(plan.diff.join('\n')).toContain('~/xdg/devin/mcp_config.json');
    // M1-36g-c: the plan names the path it will write, the one the confirmation code binds.
    expect(plan.path).toBe('~/xdg/devin/mcp_config.json');
    expect(plan.file).toBe(join(home, 'xdg', 'devin', 'mcp_config.json'));
    await applyHarness(plan, c);
    expect(
      JSON.parse(await readFile(join(home, 'xdg', 'devin', 'mcp_config.json'), 'utf8')),
    ).toEqual({ mcpServers: { agentlink: { command: 'npx', args: args() } } });
    // Besides the settings, only the AgentLink folder the entry's npx `--prefix` names (0700).
    expect(await readdir(home)).toEqual(['.agentlink', 'xdg']);
    if (process.platform !== 'win32') {
      expect((await stat(join(home, '.agentlink'))).mode & 0o777).toBe(0o700);
    }
  });

  it('ignores an empty or relative XDG_CONFIG_HOME', async () => {
    for (const value of ['', 'relative/dir']) {
      const plan = await planHarness(
        harnessById(WINDSURF),
        ctx({ platform: 'linux', env: { XDG_CONFIG_HOME: value } }),
      );
      expect(plan.status).toBe('change');
      if (plan.status === 'change') {
        expect(plan.diff.join('\n')).toContain('~/.config/devin/mcp_config.json');
      }
    }
  });

  it('refuses an XDG_CONFIG_HOME outside the home folder', async () => {
    const plan = await planHarness(
      harnessById(WINDSURF),
      ctx({ platform: 'linux', env: { XDG_CONFIG_HOME: '/tmp/elsewhere' } }),
    );
    expect(plan).toMatchObject({ status: 'blocked', reason: 'unsafe_path' });
  });

  it('follows APPDATA on Windows, and falls back when unset', async () => {
    const appdata = join(home, 'AppData', 'Roaming');
    const plan = await planHarness(
      harnessById(WINDSURF),
      ctx({ platform: 'win32', env: { APPDATA: join(home, 'Data') } }),
    );
    if (plan.status !== 'change') throw new Error('expected change');
    expect(plan.diff.join('\n')).toContain('~/Data/devin/mcp_config.json');
    const fallback = await planHarness(harnessById(WINDSURF), ctx({ platform: 'win32' }));
    expect(fallback.status === 'change' && fallback.diff.join('\n')).toContain(
      '~/AppData/Roaming/devin/mcp_config.json',
    );
    expect(appdata).toContain('Roaming');
  });
});
