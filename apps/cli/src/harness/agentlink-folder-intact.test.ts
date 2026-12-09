// CLI-LAUNCH-HARDENING: the user's data in ~/.agentlink is never lost or changed by anything this
// change adds. A temp home gets a populated ~/.agentlink (an ID folder with config.json and a
// store, a key file, bin/ and runtime/); after each step the folder's file list, every file's
// content hash and every mode are exactly as before. Temp HOME only; never the real one.
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readlink,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { encodeHex, sha256 } from '@4thtech-io/crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localDoctorChecks } from '../commands/doctor-local.js';
import { ensureAgentlinkFolder } from '../runtime/agent-dir.js';
import { createAiAppsDesk } from './app-desk.js';
import { applyHarness, harnessById, planHarness, type HarnessContext } from './harnesses.js';

const POSIX = process.platform !== 'win32';
const WORK = '0x1111111111111111111111111111111111111111';
const PERSONAL = '0x2222222222222222222222222222222222222222';

let home: string;
beforeEach(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), 'agentlink-intact-')));
  await chmod(home, 0o700);
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

async function put(path: string, text: string, mode: number): Promise<void> {
  await writeFile(path, text, { mode });
  if (POSIX) await chmod(path, mode);
}

/** A populated ~/.agentlink, as a real user has it. */
async function populate(): Promise<void> {
  const root = join(home, '.agentlink');
  for (const dir of [
    root,
    join(root, 'agents'),
    join(root, 'keystore'),
    join(root, 'bin'),
    join(root, 'runtime'),
  ]) {
    await mkdir(dir, { mode: 0o700 });
    if (POSIX) await chmod(dir, 0o700);
  }
  for (const [name, agentId] of [
    ['work', WORK],
    ['personal', PERSONAL],
  ] as const) {
    const dir = join(root, 'agents', name);
    await mkdir(dir, { mode: 0o700 });
    if (POSIX) await chmod(dir, 0o700);
    await put(
      join(dir, 'config.json'),
      JSON.stringify({ v: 1, name, agentId, keyStore: 'keychain' }),
      0o600,
    );
    await put(join(dir, 'store.sqlite'), `history of ${name}\u0000\u0001binary`, 0o600);
  }
  await put(join(root, 'keystore', `${WORK}.json`), '{"sealed":"key material"}', 0o600);
  await put(join(root, 'bin', 'agentlink'), '#!/bin/sh\nexec node "$@"\n', 0o755);
  await mkdir(join(root, 'runtime', 'node-v22'), { mode: 0o755 });
  await put(join(root, 'runtime', 'node-v22', 'node'), 'ELF binary', 0o755);
  await put(join(root, 'app.json'), '{"current":"work"}', 0o600);
}

/** Every entry below ~/.agentlink: its kind, mode and content hash (or link target). */
async function snapshot(
  dir = join(home, '.agentlink'),
  base = '',
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const info = await lstat(dir);
  out[base || '.'] = `dir ${(info.mode & 0o7777).toString(8)}`;
  const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const path = join(dir, entry.name);
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) out[rel] = `link ${await readlink(path)}`;
    else if (entry.isDirectory()) Object.assign(out, await snapshot(path, rel));
    else {
      // One open file: its mode and its bytes come from the same handle (no check-then-read gap).
      const handle = await open(path, 'r');
      try {
        const st = await handle.stat();
        const hash = encodeHex(sha256(new Uint8Array(await handle.readFile())));
        out[rel] = `file ${(st.mode & 0o7777).toString(8)} ${hash}`;
      } finally {
        await handle.close();
      }
    }
  }
  return out;
}

const ctx = (extra: Partial<HarnessContext> = {}): HarnessContext => ({
  home,
  env: {},
  now: 1_800_000_000,
  ...extra,
});

const OLDER = ['-y', '@4thtech-io/agentlink', 'mcp', '--agent', 'work'];

describe('~/.agentlink stays byte-identical (CLI-LAUNCH-HARDENING)', () => {
  it('the snapshot sees every file, its mode and its content', async () => {
    await populate();
    const before = await snapshot();
    expect(Object.keys(before)).toContain('agents/work/store.sqlite');
    expect(Object.keys(before)).toContain('keystore/' + `${WORK}.json`);
    await put(join(home, '.agentlink', 'agents', 'work', 'store.sqlite'), 'changed', 0o600);
    expect(await snapshot()).not.toEqual(before);
  });

  it('(1) ensureAgentlinkFolder', async () => {
    await populate();
    const before = await snapshot();
    await ensureAgentlinkFolder(home);
    expect(await snapshot()).toEqual(before);
  });

  it('(2) init writes a new entry and upgrades an earlier one: JSON (Claude Code, OpenCode) and Codex TOML', async () => {
    await populate();
    const before = await snapshot();
    await mkdir(join(home, '.codex'), { mode: 0o700 });
    await mkdir(join(home, '.config', 'opencode'), { recursive: true, mode: 0o700 });
    // New entries.
    for (const id of ['claude-code', 'codex', 'opencode'] as const) {
      const plan = await planHarness(harnessById(id), ctx({ agent: 'work' }));
      if (plan.status !== 'change') throw new Error(`expected a change for ${id}`);
      await applyHarness(plan, ctx({ agent: 'work' }));
    }
    expect(await snapshot()).toEqual(before);
    // Earlier entries, brought up to date.
    await put(
      join(home, '.claude.json'),
      `${JSON.stringify({ mcpServers: { agentlink: { type: 'stdio', command: 'npx', args: OLDER, env: {} } } }, null, 2)}\n`,
      0o600,
    );
    await put(
      join(home, '.codex', 'config.toml'),
      `[mcp_servers.agentlink]\ncommand = "npx"\nargs = ${JSON.stringify(OLDER).replaceAll(',', ', ')}\n`,
      0o600,
    );
    for (const id of ['claude-code', 'codex'] as const) {
      const plan = await planHarness(harnessById(id), ctx({ agent: 'work' }));
      if (plan.status !== 'change' || plan.update !== true)
        throw new Error(`expected an update for ${id}`);
      await applyHarness(plan, ctx({ agent: 'work' }));
    }
    expect(await snapshot()).toEqual(before);
  });

  it('(3) the local app: connect, move and disconnect', async () => {
    await populate();
    const before = await snapshot();
    const desk = createAiAppsDesk({
      home,
      env: {},
      platform: process.platform,
      now: () => 1_800_000_000,
      desktopRunning: () => Promise.resolve(false),
      agentIdOf: (name) =>
        Promise.resolve(name === 'work' ? WORK : name === 'personal' ? PERSONAL : undefined),
      desktopApp: () => Promise.resolve(undefined),
      runningInApp: false,
      log: () => undefined,
    });
    await put(join(home, '.claude.json'), '{\n  "numStartups": 3\n}\n', 0o600);
    const steps: [string, string, string][] = [
      ['work', 'connect', WORK],
      ['personal', 'move', PERSONAL],
      ['personal', 'disconnect', PERSONAL],
    ];
    for (const [agent, kind, agentId] of steps) {
      const plan = await desk.plan('claude-code', agent);
      if (plan.status !== 'change' || plan.kind !== kind) throw new Error(`expected ${kind}`);
      expect(await plan.commit(agentId)).toBe('written');
      expect(await snapshot()).toEqual(before);
    }
  });

  it('(4) doctor', async () => {
    await populate();
    await put(
      join(home, '.claude.json'),
      `${JSON.stringify({ mcpServers: { agentlink: { type: 'stdio', command: 'npx', args: OLDER, env: {} } } }, null, 2)}\n`,
      0o600,
    );
    await mkdir(join(home, '.claude'), { mode: 0o700 });
    const before = await snapshot();
    const r = await localDoctorChecks({ home, env: {}, platform: process.platform });
    // It did look: the earlier entry for the real ID folder is named.
    expect(r.lines.join('\n')).toContain('older setup');
    expect(await snapshot()).toEqual(before);
  });
});
