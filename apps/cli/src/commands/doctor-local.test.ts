// R1: the local checks `agentlink doctor` adds: why AgentLink closed last time, a leftover
// app-host.json, half-removed IDs, AI-app entries that name an ID that is gone. Temp HOME only;
// read-only; nothing but fixed words, app names and ID folder names is printed.
import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDispatcher } from '../dispatch.js';
import { agentlinkEntry } from '../harness/entry.js';
import { harnessById } from '../harness/harnesses.js';
import { writeAppHostRecord } from '../runtime/app-host-record.js';
import { commandPrefix } from '../runtime/cli-prefix.js';
import { writeLastExit } from '../runtime/last-exit.js';
import { createDoctorHandler } from './doctor.js';
import { DOCTOR_LOCAL_TEXT, localDoctorChecks } from './doctor-local.js';
import { createDeps } from './shared.js';

const TOKEN = 'T'.repeat(43);
let home = '';
beforeEach(async () => {
  home = await realpath(await mkdtemp(join(tmpdir(), 'agentlink-r1-doctor-')));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const noApps = { list: () => Promise.resolve({ apps: [], desktopRunning: false }) };
const deadPid = (): number => {
  const child = spawnSync(process.execPath, ['-e', '0']);
  return child.pid;
};

describe('doctor: why AgentLink closed last time (R1)', () => {
  it('says nothing when there is no record', async () => {
    const r = await localDoctorChecks({ home, ids: () => Promise.resolve([]), apps: noApps });
    expect(r).toEqual({ lines: [], problems: 0, ids: [] });
  });

  it.each([
    ['ctrl_c', 'you pressed Ctrl+C'],
    ['sighup', 'its terminal window was closed'],
    ['idle', 'it was not used for 30 minutes'],
  ] as const)('%s reads as a plain sentence', async (reason, words) => {
    await writeLastExit(home, { reason, version: '1.0.0', at: 1 });
    const r = await localDoctorChecks({ home, ids: () => Promise.resolve([]), apps: noApps });
    expect(r.lines).toEqual([`OK       Last time AgentLink closed because ${words}.`]);
    expect(r.problems).toBe(0);
  });

  it.each(['uncaught', 'rejections', 'start_keychain', 'start_removing'] as const)(
    '%s is a warning, not a problem count',
    async (reason) => {
      await writeLastExit(home, { reason, version: '1.0.0', at: 1 });
      const r = await localDoctorChecks({ home, ids: () => Promise.resolve([]), apps: noApps });
      expect(r.lines[0]).toMatch(/^Warning {2}Last time AgentLink closed because /);
      expect(r.problems).toBe(0);
    },
  );
});

describe('doctor: a leftover app-host.json (R1)', () => {
  it('a record whose process is gone is a problem', async () => {
    await writeAppHostRecord(home, { pid: deadPid(), port: 50123, handoffToken: TOKEN });
    const r = await localDoctorChecks({ home, ids: () => Promise.resolve([]), apps: noApps });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.staleHost]);
    expect(r.problems).toBe(1);
    expect(r.lines.join('\n')).not.toContain(TOKEN);
  });

  it('a record whose process is alive is fine', async () => {
    await writeAppHostRecord(home, { pid: process.pid, port: 50123, handoffToken: TOKEN });
    const r = await localDoctorChecks({ home, ids: () => Promise.resolve([]), apps: noApps });
    expect(r.lines).toEqual([]);
  });
});

describe('doctor: half-removed IDs (R1)', () => {
  it('counts them and points to the app, naming none', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () =>
        Promise.resolve([
          { name: 'old-one', removing: true },
          { name: 'old-two', removing: true },
          { name: 'work', removing: false },
        ]),
      apps: noApps,
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.halfRemoved(2)]);
    expect(r.problems).toBe(1);
    expect(r.lines.join('\n')).not.toMatch(/old-one|old-two|work/);
  });

  it('one and many read right', () => {
    expect(DOCTOR_LOCAL_TEXT.halfRemoved(1)).toContain('1 ID was only half removed');
    expect(DOCTOR_LOCAL_TEXT.halfRemoved(3)).toContain('3 IDs were only half removed');
  });
});

describe('doctor: AI apps that start an ID that is gone (R1)', () => {
  const app = (name: string, agent: string) => ({
    app: 'claude-code',
    name,
    path: '~/.claude.json',
    state: { kind: 'agent' as const, agent },
    quitFirst: false,
  });

  it('names the app and the ID folder only', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () => Promise.resolve([{ name: 'work', removing: false }]),
      apps: {
        list: () =>
          Promise.resolve({
            apps: [app('Claude Code', 'gone'), app('Cursor', 'work')],
            desktopRunning: false,
          }),
      },
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appMissingId('Claude Code')]);
    expect(r.problems).toBe(1);
    expect(r.lines.join('\n')).not.toContain('~/.claude.json');
  });

  it('also lists an AI app with a live session for the ID, as the app does', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () =>
        Promise.resolve([
          { name: 'work', removing: false, label: 'Work' },
          { name: 'ops', removing: false, label: 'Ops' },
        ]),
      apps: {
        list: () => Promise.resolve({ apps: [app('Claude Code', 'ops')], desktopRunning: false }),
      },
      liveApps: () => Promise.resolve(['claude-code']),
    });
    expect(r.ids?.map((i) => i.apps)).toEqual([
      ['Claude Code (connected now)'],
      ['Claude Code (connected now)'],
    ]);
  });

  it('lists every ID by display name with the AI apps that start it', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () =>
        Promise.resolve([
          { name: 'work', removing: false, label: 'My work ID' },
          { name: 'spare', removing: false },
          { name: 'old', removing: true },
        ]),
      apps: {
        list: () =>
          Promise.resolve({
            apps: [app('Cursor', 'work'), app('Codex', 'work')],
            desktopRunning: false,
          }),
      },
    });
    expect(r.ids).toEqual([
      { name: 'work', label: 'My work ID', apps: ['Cursor', 'Codex'] },
      { name: 'spare', label: 'spare', apps: [] },
    ]);
  });

  it('the missing-ID line names the app, not a folder name, and points to the app, never a command to type', () => {
    const line = DOCTOR_LOCAL_TEXT.appMissingId('Cursor');
    expect(line).toContain('Cursor');
    expect(line).not.toContain('"');
    expect(line).toContain('connect Cursor to another ID');
    expect(line).not.toContain('add-agent');
  });

  it('an app that starts a half-removed ID is also flagged', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () => Promise.resolve([{ name: 'old', removing: true }]),
      apps: {
        list: () => Promise.resolve({ apps: [app('Cursor', 'old')], desktopRunning: false }),
      },
    });
    expect(r.lines).toContain(DOCTOR_LOCAL_TEXT.appMissingId('Cursor'));
  });

  it('reads the real harness config of a temp home, read-only', async () => {
    await chmod(home, 0o700);
    const path = join(home, '.claude.json');
    const text = `${JSON.stringify(
      {
        numStartups: 3,
        mcpServers: { agentlink: agentlinkEntry(harnessById('claude-code'), 'gone', home) },
      },
      null,
      2,
    )}\n`;
    await writeFile(path, text, { mode: 0o600 });
    await chmod(path, 0o600);
    await mkdir(join(home, '.claude'), { mode: 0o700 });
    // The AgentLink folder is there (only the ID is gone).
    await mkdir(join(home, '.agentlink'), { mode: 0o700 });
    const r = await localDoctorChecks({
      home,
      env: {},
      platform: 'darwin',
      ids: () => Promise.resolve([]),
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appMissingId('Claude Code')]);
    const { readFile } = await import('node:fs/promises');
    expect(await readFile(path, 'utf8')).toBe(text);
  });

  it('a failing reader never breaks doctor', async () => {
    const r = await localDoctorChecks({
      home,
      ids: () => Promise.reject(new Error('x')),
      apps: { list: () => Promise.reject(new Error('x')) },
    });
    expect(r).toEqual({ lines: [], problems: 0 });
  });
});

describe('doctor: AI app entries in an earlier form, and a missing AgentLink folder (CLI-LAUNCH-HARDENING)', () => {
  const claudeCode = harnessById('claude-code');
  const codex = harnessById('codex');
  const OTHER = 'other-server-private-value';
  const writeClaude = async (agentlink: unknown): Promise<string> => {
    await chmod(home, 0o700);
    const path = join(home, '.claude.json');
    const text = `${JSON.stringify(
      { numStartups: 3, mcpServers: { other: { command: 'x', env: { KEY: OTHER } }, agentlink } },
      null,
      2,
    )}\n`;
    await writeFile(path, text, { mode: 0o600 });
    await chmod(path, 0o600);
    await mkdir(join(home, '.claude'), { recursive: true, mode: 0o700 });
    return text;
  };
  const check = () =>
    localDoctorChecks({
      home,
      env: {},
      platform: 'darwin',
      ids: () => Promise.resolve([{ name: 'work', removing: false }]),
      liveApps: () => Promise.resolve([]),
    });
  /** The entry as AgentLink wrote it before the npx options. */
  const older = (agent: string) => ({
    type: 'stdio',
    command: 'npx',
    args: ['-y', '@4thtech-io/agentlink', 'mcp', '--agent', agent],
    env: {},
  });

  it('an entry in an earlier form is reported as a warning, with the fix', async () => {
    await mkdir(join(home, '.agentlink'), { mode: 0o700 });
    const text = await writeClaude(older('work'));
    const r = await check();
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appOutdated('Claude Code', 'claude-code', 'work')]);
    expect(r.problems).toBe(0);
    expect(r.lines[0]).toMatch(/^Warning {2}Claude Code starts AgentLink with an older setup\./);
    expect(r.lines[0]).toContain(`\`${commandPrefix()} init --harness claude-code --agent work\``);
    expect(r.lines[0]).toContain('disconnect Claude Code and connect it again');
    // Read-only, and nothing of the settings beyond the app's name leaks.
    const { readFile } = await import('node:fs/promises');
    expect(await readFile(join(home, '.claude.json'), 'utf8')).toBe(text);
    // The fixed command the line tells the person to run is the only place the launcher shows.
    const all = r.lines.join('\n').replaceAll(commandPrefix(), 'CMD');
    for (const leak of [OTHER, 'npx', '@4thtech-io', '.claude.json', home, '"']) {
      expect(all).not.toContain(leak);
    }
  });

  it('an earlier Codex table is reported too', async () => {
    await mkdir(join(home, '.agentlink'), { mode: 0o700 });
    await chmod(home, 0o700);
    await mkdir(join(home, '.codex'), { mode: 0o700 });
    const path = join(home, '.codex', 'config.toml');
    await writeFile(
      path,
      '[mcp_servers.agentlink]\ncommand = "npx"\nargs = ["-y", "@4thtech-io/agentlink", "mcp", "--agent", "work"]\n',
      { mode: 0o600 },
    );
    await chmod(path, 0o600);
    const r = await check();
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appOutdated('Codex', 'codex', 'work')]);
    expect(codex.id).toBe('codex');
  });

  it('an entry in the current form is not reported', async () => {
    await mkdir(join(home, '.agentlink'), { mode: 0o700 });
    await writeClaude(agentlinkEntry(claudeCode, 'work', home));
    const r = await check();
    expect(r.lines).toEqual([]);
    expect(r.problems).toBe(0);
    expect(r.ids).toEqual([{ name: 'work', label: 'work', apps: ['Claude Code'] }]);
  });

  it('an entry AgentLink did not write is never called ours, nor outdated', async () => {
    await mkdir(join(home, '.agentlink'), { mode: 0o700 });
    for (const foreign of [
      { ...older('work'), env: { TOKEN: OTHER } },
      { command: 'npx', args: ['-y', '@4thtech-io/agentlink@0.3.0', 'mcp', '--agent', 'work'] },
      { command: 'node', args: ['/x/agentlink.js', 'mcp', '--agent', 'work'] },
    ]) {
      await writeClaude(foreign);
      const r = await check();
      // A fixed-text warning that the entry isn't managed, with how to re-add it; never its contents.
      expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appNotManaged('Claude Code', 'claude-code')]);
      expect(r.problems).toBe(0);
      expect(r.ids).toEqual([{ name: 'work', label: 'work', apps: [] }]);
      const all = r.lines.join('\n').replaceAll(commandPrefix(), 'CMD');
      for (const leak of [OTHER, 'npx', '@4thtech-io', '/x/', 'node', '.claude.json', home]) {
        expect(all).not.toContain(leak);
      }
    }
  });

  it('the not-managed warning is fixed text: a warning naming the app and the command to re-add', () => {
    const line = DOCTOR_LOCAL_TEXT.appNotManaged('Claude Code', 'claude-code');
    expect(line).toMatch(/^Warning {2}Claude Code /);
    expect(line).toContain(`\`${commandPrefix()} init --harness claude-code\``);
  });

  it('Windows, a home folder name cmd.exe reads specially: a fixed-text warning when an app has our npx entry', async () => {
    const view = (state: object) => ({
      app: 'claude-code',
      name: 'Claude Code',
      path: '~/.claude.json',
      state: state as never,
      quitFirst: false,
    });
    const run = (homeAt: string, platform: NodeJS.Platform, state: object) =>
      localDoctorChecks({
        home: homeAt,
        env: {},
        platform,
        ids: () => Promise.resolve([{ name: 'work', removing: false }]),
        liveApps: () => Promise.resolve([]),
        apps: { list: () => Promise.resolve({ apps: [view(state)], desktopRunning: false }) },
      });
    const special = join(home, 'a&b');
    const r = await run(special, 'win32', { kind: 'agent', agent: 'work' });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.prefixLeftOut]);
    expect(r.problems).toBe(0);
    expect(r.lines.join('\n')).not.toContain(special);
    expect(DOCTOR_LOCAL_TEXT.prefixLeftOut).toMatch(/^Warning {2}/);
    // Not on other systems, not for a plain folder name, not without our npx entry.
    expect((await run(special, 'darwin', { kind: 'agent', agent: 'work' })).lines).toEqual([]);
    expect((await run(home, 'win32', { kind: 'agent', agent: 'work' })).lines).toEqual([]);
    expect(
      (await run(special, 'win32', { kind: 'agent', agent: 'work', form: 'app' })).lines,
    ).toEqual([]);
  });

  it('an entry that needs the AgentLink folder, when it is gone, is a problem with the fix', async () => {
    await writeClaude(agentlinkEntry(claudeCode, 'work', home));
    const r = await localDoctorChecks({
      home,
      env: {},
      platform: 'darwin',
      ids: () => Promise.resolve([]),
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.folderMissing('Claude Code', 'claude-code')]);
    expect(r.problems).toBe(1);
    expect(r.lines[0]).toMatch(/^Problem {2}Claude Code can't start AgentLink/);
    expect(r.lines[0]).toContain(`\`${commandPrefix()} init --harness claude-code\``);
    expect(r.lines.join('\n')).not.toContain(home);
  });

  it('a file at ~/.agentlink is reported as not a folder, with remove-or-rename', async () => {
    await writeClaude(agentlinkEntry(claudeCode, 'work', home));
    await writeFile(join(home, '.agentlink'), 'x');
    const r = await localDoctorChecks({
      home,
      env: {},
      platform: 'darwin',
      ids: () => Promise.resolve([]),
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.folderNotFolder('Claude Code', 'claude-code')]);
    expect(r.problems).toBe(1);
    expect(r.lines[0]).toContain(
      `Remove or rename it, then run \`${commandPrefix()} init --harness claude-code\` again.`,
    );
    expect(r.lines.join('\n')).not.toContain(home);
  });

  it.skipIf(process.platform === 'win32')(
    'a link at ~/.agentlink, even one to nothing, is reported as not a folder (never followed)',
    async () => {
      await writeClaude(agentlinkEntry(claudeCode, 'work', home));
      await symlink(join(home, 'nowhere'), join(home, '.agentlink'));
      const run = () =>
        localDoctorChecks({ home, env: {}, platform: 'darwin', ids: () => Promise.resolve([]) });
      expect((await run()).lines).toEqual([
        DOCTOR_LOCAL_TEXT.folderNotFolder('Claude Code', 'claude-code'),
      ]);
      // A link to a real folder too: AgentLink never uses a linked folder.
      await mkdir(join(home, 'nowhere'), { mode: 0o700 });
      expect((await run()).lines).toEqual([
        DOCTOR_LOCAL_TEXT.folderNotFolder('Claude Code', 'claude-code'),
      ]);
    },
  );

  it('an earlier entry without --prefix is not reported as needing the folder', async () => {
    await writeClaude(older('work'));
    const r = await localDoctorChecks({
      home,
      env: {},
      platform: 'darwin',
      ids: () => Promise.resolve([]),
    });
    expect(r.lines).toEqual([DOCTOR_LOCAL_TEXT.appMissingId('Claude Code')]);
  });
});

describe('doctor runs the local checks even with no ID (R1)', () => {
  it('prints them first and counts the problems', async () => {
    const out: string[] = [];
    const deps = createDeps({
      open: () =>
        Promise.resolve({ status: 'needs_setup', reason: 'no_agent', message: 'Not set up here.' }),
      home: '/nonexistent-home',
    });
    const handler = createDoctorHandler({
      ...deps,
      local: () => Promise.resolve({ lines: ['Problem  Local line'], problems: 1 }),
    });
    const code = await createDispatcher({ doctor: handler })(['doctor'], {
      output: { print: (t) => out.push(t), printError: (t) => out.push(t) },
      terminal: { stdinIsTTY: true, stdoutIsTTY: true, env: {} },
      version: '0.0.0',
    });
    expect(code).toBe(1);
    expect(out[0]).toBe('Problem  Local line');
    expect(out.join('\n')).toContain('Not set up here.');
  });

  it('OK lines are printed too', async () => {
    const out: string[] = [];
    const deps = createDeps({
      open: () => Promise.resolve({ status: 'needs_setup', reason: 'no_agent', message: 'x' }),
      home: '/nonexistent-home',
    });
    const handler = createDoctorHandler({
      ...deps,
      local: () => Promise.resolve({ lines: ['OK       Last time'], problems: 0 }),
    });
    await createDispatcher({ doctor: handler })(['doctor'], {
      output: { print: (t) => out.push(t), printError: (t) => out.push(t) },
      terminal: { stdinIsTTY: true, stdoutIsTTY: true, env: {} },
      version: '0.0.0',
    });
    expect(out[0]).toBe('OK       Last time');
  });
});

describe('UX1113-R1: an unfinished restore (04 §2.3.3)', () => {
  it('doctor names it first, as a problem', async () => {
    const out: string[] = [];
    const deps = createDeps({
      open: () =>
        Promise.resolve({ status: 'needs_setup', reason: 'no_agent', message: 'Not set up here.' }),
      home: '/nonexistent-home',
    });
    const handler = createDoctorHandler({
      ...deps,
      restoreHold: () => Promise.resolve('finish_restore' as const),
    });
    const code = await createDispatcher({ doctor: handler })(['doctor'], {
      output: { print: (t) => out.push(t), printError: (t) => out.push(t) },
      terminal: { stdinIsTTY: true, stdoutIsTTY: true, env: {} },
      version: '0.0.0',
    });
    expect(code).toBe(1);
    expect(out[0]).toContain("A restore didn't finish");
  });
});

describe('UX1113-R1: a keychain that does not answer (fail closed)', () => {
  it('doctor says the keychain could not be checked', async () => {
    const out: string[] = [];
    const deps = createDeps({
      open: () =>
        Promise.resolve({ status: 'needs_setup', reason: 'no_agent', message: 'Not set up here.' }),
      home: '/nonexistent-home',
    });
    const handler = createDoctorHandler({
      ...deps,
      restoreHold: () => Promise.resolve('keychain_unavailable' as const),
    });
    const code = await createDispatcher({ doctor: handler })(['doctor'], {
      output: { print: (t) => out.push(t), printError: (t) => out.push(t) },
      terminal: { stdinIsTTY: true, stdoutIsTTY: true, env: {} },
      version: '0.0.0',
    });
    expect(code).toBe(1);
    expect(out[0]).toContain("AgentLink couldn't check this computer's keychain. Try again.");
  });
});
