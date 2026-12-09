// W5-WINDOWS: on Windows every harness entry starts with `cmd /d /c npx …` (npx is a .cmd file
// there), with cmd.exe by its full path in the Windows folder, and sets
// NoDefaultCurrentDirectoryInExePath=1 where the app's format takes an environment. Every start
// form written before is recognised, and an entry written in an older form moves to the current one.
import { afterEach, describe, expect, it } from 'vitest';
import { explainJsonConflict, explainTomlConflict } from './conflict.js';
import { agentlinkEntry, readEntryState, removeEntry, setEntry } from './entry.js';
import { HarnessError } from './errors.js';
import {
  HARNESS_IDS,
  WINDOWS_ENTRY_ENV,
  harnessById,
  npxOptions,
  prefixLeftOut,
  startEnv,
  startWords,
  windowsCmd,
} from './harnesses.js';

const real = process.platform;
const setPlatform = (value: NodeJS.Platform): void => {
  Object.defineProperty(process, 'platform', { value, configurable: true });
};
afterEach(() => setPlatform(real));

const HOME = '/home/test';
const AT = { home: HOME };
const PKG = '@4thtech-io/agentlink';
const OLD_ARGS = ['-y', PKG, 'mcp'];
const ARGS = ['-y', ...npxOptions(HOME, 'win32'), PKG, 'mcp'];
/** cmd.exe as the entry names it (C:\Windows\System32\cmd.exe unless SystemRoot says otherwise). */
const CMD = windowsCmd();
const ENV = { NoDefaultCurrentDirectoryInExePath: '1' };

describe('startWords and startEnv', () => {
  it('wraps npx in cmd.exe /d /c on win32 only, cmd.exe by full path', () => {
    expect(startWords(ARGS, 'win32')).toEqual([CMD, '/d', '/c', 'npx', ...ARGS]);
    expect(startWords(ARGS, 'darwin')).toEqual(['npx', ...ARGS]);
    expect(startWords(ARGS, 'linux')).toEqual(['npx', ...ARGS]);
  });

  it('cmd.exe sits in System32 of the Windows folder', () => {
    expect(CMD).toMatch(/^[A-Za-z]:\\Windows\\System32\\cmd\.exe$/i);
  });

  it('on win32 only, the entry sets NoDefaultCurrentDirectoryInExePath=1', () => {
    expect(WINDOWS_ENTRY_ENV).toEqual(ENV);
    expect(startEnv('win32')).toEqual(ENV);
    expect(startEnv('darwin')).toBeUndefined();
    expect(startEnv('linux')).toBeUndefined();
  });
});

describe('npxOptions', () => {
  it('a fixed --prefix in the AgentLink folder and the registry pinned twice', () => {
    expect(npxOptions(HOME, 'darwin')).toEqual([
      '--prefix=/home/test/.agentlink',
      '--registry=https://registry.npmjs.org/',
      '--@4thtech-io:registry=https://registry.npmjs.org/',
    ]);
    expect(prefixLeftOut(HOME, 'win32')).toBe(false);
    expect(prefixLeftOut(HOME, 'darwin')).toBe(false);
  });

  it('on win32 a folder path cmd.exe reads specially keeps the registry options only', () => {
    for (const home of ['/home/a&b', '/home/100%', '/home/x^y', '/home/a|b', '/home/a!b']) {
      expect(npxOptions(home, 'win32')).toEqual([
        '--registry=https://registry.npmjs.org/',
        '--@4thtech-io:registry=https://registry.npmjs.org/',
      ]);
      expect(prefixLeftOut(home, 'win32')).toBe(true);
      expect(npxOptions(home, 'darwin')[0]).toMatch(/^--prefix=/);
      expect(prefixLeftOut(home, 'darwin')).toBe(false);
    }
    expect(npxOptions('/home/John Smith', 'win32')[0]).toMatch(/^--prefix=.*John Smith/);
    expect(prefixLeftOut('/home/John Smith', 'win32')).toBe(false);
  });
});

describe('npxOptions needs an absolute home folder', () => {
  it('refuses a relative or empty home with a HarnessError', () => {
    for (const home of ['', 'home/test', './x', '.']) {
      for (const platform of ['darwin', 'linux', 'win32'] as const) {
        expect(() => npxOptions(home, platform)).toThrow(HarnessError);
      }
    }
    expect(() => npxOptions(HOME, 'win32')).not.toThrow();
  });
});

describe('entries on win32', () => {
  it.each(HARNESS_IDS.filter((id) => id !== 'codex'))('%s uses cmd.exe /d /c npx', (id) => {
    const def = harnessById(id);
    if (def.format.kind !== 'json') throw new Error('json harness expected');
    const entry = def.format.entry(ARGS, 'win32');
    const words = Array.isArray(entry['command'])
      ? entry['command']
      : [entry['command'], ...(entry['args'] as string[])];
    expect(words).toEqual([CMD, '/d', '/c', 'npx', ...ARGS]);
  });

  const ENV_APPS = HARNESS_IDS.filter((id) => id !== 'codex' && id !== 'opencode');
  it.each(ENV_APPS)('%s sets NoDefaultCurrentDirectoryInExePath=1 in env', (id) => {
    const def = harnessById(id);
    if (def.format.kind !== 'json') throw new Error('json harness expected');
    expect(def.format.entry(ARGS, 'win32')['env']).toEqual(ENV);
    // Elsewhere no environment (Claude Code keeps its empty `env`).
    const posix = def.format.entry(ARGS, 'darwin');
    expect(posix['env'] ?? {}).toEqual({});
  });

  it('OpenCode sets NoDefaultCurrentDirectoryInExePath=1 in its own `environment` key', () => {
    const def = harnessById('opencode');
    if (def.format.kind !== 'json') throw new Error('json harness expected');
    const entry = def.format.entry(ARGS, 'win32');
    expect(entry).toEqual({
      type: 'local',
      command: [CMD, '/d', '/c', 'npx', ...ARGS],
      enabled: true,
      environment: ENV,
    });
    expect(entry).not.toHaveProperty('env');
    // Elsewhere no environment.
    expect(def.format.entry(ARGS, 'darwin')).not.toHaveProperty('environment');
  });

  it('OpenCode: the entry without `environment` is ours but outdated; a write adds it', () => {
    setPlatform('win32');
    const opencode = harnessById('opencode');
    const file = (entry: unknown) => `${JSON.stringify({ mcp: { agentlink: entry } }, null, 2)}\n`;
    const current = { type: 'local', command: [CMD, '/d', '/c', 'npx', ...ARGS], enabled: true };
    const older = file(current);
    expect(readEntryState(opencode, older, AT)).toMatchObject({
      kind: 'agent',
      agent: 'default',
      outdated: true,
    });
    const written = file({ ...current, environment: ENV });
    expect(setEntry(opencode, older, 'default', AT)).toBe(written);
    const state = readEntryState(opencode, written, AT);
    expect(state).toMatchObject({ kind: 'agent', agent: 'default' });
    expect(state).not.toHaveProperty('outdated');
    // Any other environment is not ours.
    const other = file({ ...current, environment: { ...ENV, TOKEN: 'x' } });
    expect(readEntryState(opencode, other, AT)).toEqual({ kind: 'foreign' });
  });

  it('Codex TOML uses cmd.exe /d /c npx with the npx options and an env table', () => {
    setPlatform('win32');
    const codex = harnessById('codex');
    const text = setEntry(codex, undefined, 'default', AT);
    const args = ['/d', '/c', 'npx', ...ARGS].map((w) => JSON.stringify(w)).join(', ');
    expect(text).toBe(
      `[mcp_servers.agentlink]\ncommand = ${JSON.stringify(CMD)}\nargs = [${args}]\n` +
        'env = { NoDefaultCurrentDirectoryInExePath = "1" }\n',
    );
    expect(readEntryState(codex, text, AT)).toEqual({
      kind: 'agent',
      agent: 'default',
      form: 'npx',
      prefix: true,
      entry: { command: CMD, args: ['/d', '/c', 'npx', ...ARGS], env: ENV },
    });
    expect(removeEntry(codex, text, AT)).toBe('');
  });

  it('keeps POSIX entries as npx elsewhere', () => {
    expect(agentlinkEntry(harnessById('claude-desktop'), 'default', HOME, 'darwin')).toEqual({
      command: 'npx',
      args: ['-y', ...npxOptions(HOME, 'darwin'), PKG, 'mcp'],
    });
  });
});

describe('migration of existing entries', () => {
  const file = (entry: unknown) =>
    `${JSON.stringify({ mcpServers: { agentlink: entry } }, null, 2)}\n`;
  const legacy = file({ command: 'npx', args: OLD_ARGS });
  const bareCmd = file({ command: 'cmd', args: ['/c', 'npx', ...OLD_ARGS] });
  const bareCmdNew = file({ command: 'cmd', args: ['/c', 'npx', ...ARGS] });
  // The form before `/d` and the environment: cmd.exe by full path, `/c` only.
  const noShellFlags = file({ command: CMD, args: ['/c', 'npx', ...ARGS] });
  const modern = file({ command: CMD, args: ['/d', '/c', 'npx', ...ARGS], env: ENV });

  it('reads every form as ours, on either system', () => {
    const desktop = harnessById('claude-desktop');
    for (const platform of ['win32', 'darwin'] as const) {
      setPlatform(platform);
      for (const text of [legacy, bareCmd, bareCmdNew, noShellFlags, modern]) {
        expect(readEntryState(desktop, text, AT)).toMatchObject({
          kind: 'agent',
          agent: 'default',
        });
      }
    }
  });

  it('a write on win32 turns each older form into cmd.exe /d /c npx with the options and env', () => {
    setPlatform('win32');
    const desktop = harnessById('claude-desktop');
    for (const text of [legacy, bareCmd, bareCmdNew, noShellFlags]) {
      expect(setEntry(desktop, text, 'default', AT)).toBe(modern);
    }
    expect(setEntry(desktop, modern, 'default', AT)).toBe(modern);
    expect(removeEntry(desktop, modern, AT)).toBe(
      `${JSON.stringify({ mcpServers: {} }, null, 2)}\n`,
    );
  });

  it('Claude Code: the empty env of an older entry becomes the Windows env', () => {
    setPlatform('win32');
    const claudeCode = harnessById('claude-code');
    const older = file({ type: 'stdio', command: 'npx', args: OLD_ARGS, env: {} });
    expect(setEntry(claudeCode, older, 'default', AT)).toBe(
      file({ type: 'stdio', command: CMD, args: ['/d', '/c', 'npx', ...ARGS], env: ENV }),
    );
  });

  it('an env with any other key is not ours: a conflict, never rewritten or shown', () => {
    const desktop = harnessById('claude-desktop');
    const secret = 'user-value-kept-out';
    for (const env of [
      { ...ENV, EXTRA: secret },
      { NoDefaultCurrentDirectoryInExePath: '0' },
      { OTHER: secret },
    ]) {
      const text = file({ command: CMD, args: ['/d', '/c', 'npx', ...ARGS], env });
      const state = readEntryState(desktop, text, AT);
      expect(state).toEqual({ kind: 'foreign' });
      expect(JSON.stringify(state)).not.toContain(secret);
      expect(() => setEntry(desktop, text, 'default', AT)).toThrow();
      expect(() => removeEntry(desktop, text, AT)).toThrow();
    }
  });

  it('migrates a Codex table in an older form to the four-line form', () => {
    setPlatform('win32');
    const codex = harnessById('codex');
    for (const old of [
      `[mcp_servers.agentlink]\ncommand = "npx"\nargs = ["-y", "@4thtech-io/agentlink", "mcp"]\n`,
      `[mcp_servers.agentlink]\ncommand = "cmd"\nargs = ["/c", "npx", "-y", "@4thtech-io/agentlink", "mcp"]\n`,
    ]) {
      expect(readEntryState(codex, old, AT)).toMatchObject({ kind: 'agent', agent: 'default' });
      const moved = setEntry(codex, `${old}\n[profiles.x]\nmodel = "y"\n`, 'work', AT);
      expect(moved).toContain(`command = ${JSON.stringify(CMD)}`);
      expect(moved).toContain('"/d", "/c", "npx"');
      expect(moved).toContain('"--registry=https://registry.npmjs.org/"');
      expect(moved).toContain('"--agent", "work"');
      expect(moved).toContain(
        '"]\nenv = { NoDefaultCurrentDirectoryInExePath = "1" }\n\n[profiles.x]\nmodel = "y"\n',
      );
      expect(readEntryState(codex, moved, AT)).toMatchObject({ kind: 'agent', agent: 'work' });
    }
  });

  it('a Codex table with another env is not ours', () => {
    setPlatform('win32');
    const codex = harnessById('codex');
    const args = ['/d', '/c', 'npx', ...ARGS].map((w) => JSON.stringify(w)).join(', ');
    const text = `[mcp_servers.agentlink]\ncommand = ${JSON.stringify(CMD)}\nargs = [${args}]\nenv = { TOKEN = "x" }\n`;
    expect(readEntryState(codex, text, AT)).toEqual({ kind: 'foreign' });
  });

  it('recognises cmd.exe whatever its letter case (drive letter too), not outdated for that', () => {
    setPlatform('win32');
    const desktop = harnessById('claude-desktop');
    const codex = harnessById('codex');
    const lowerDrive = `${CMD.charAt(0).toLowerCase()}${CMD.slice(1)}`;
    for (const command of [CMD.toLowerCase(), CMD.toUpperCase(), lowerDrive]) {
      const text = file({ command, args: ['/d', '/c', 'npx', ...ARGS], env: ENV });
      const state = readEntryState(desktop, text, AT);
      expect(state).toMatchObject({ kind: 'agent', agent: 'default' });
      expect(state).not.toHaveProperty('outdated');
      expect(setEntry(desktop, text, 'default', AT)).toBe(
        file({ command: CMD, args: ['/d', '/c', 'npx', ...ARGS], env: ENV }),
      );
      // Codex too.
      const args = ['/d', '/c', 'npx', ...ARGS].map((w) => JSON.stringify(w)).join(', ');
      const table = `[mcp_servers.agentlink]\ncommand = ${JSON.stringify(command)}\nargs = [${args}]\nenv = { NoDefaultCurrentDirectoryInExePath = "1" }\n`;
      expect(readEntryState(codex, table, AT)).toMatchObject({ kind: 'agent', agent: 'default' });
    }
    // The bare `cmd` of the oldest form, in any case.
    const bare = file({ command: 'CMD', args: ['/c', 'npx', ...OLD_ARGS] });
    expect(readEntryState(desktop, bare, AT)).toMatchObject({ kind: 'agent', outdated: true });
    // Still fail safe: any other program, folder or name is foreign.
    for (const command of [
      `${CMD}x`,
      CMD.replace('cmd.exe', 'cmd.com'),
      CMD.replace('System32', 'SysWOW64'),
      'D:\\Temp\\CMD.EXE',
      'cmd.exe',
    ]) {
      const text = file({ command, args: ['/d', '/c', 'npx', ...ARGS], env: ENV });
      expect(readEntryState(desktop, text, AT)).toEqual({ kind: 'foreign' });
    }
  });

  it('foreign commands stay foreign', () => {
    const desktop = harnessById('claude-desktop');
    for (const command of ['cmd', CMD, 'D:\\Temp\\cmd.exe']) {
      expect(readEntryState(desktop, file({ command, args: ['/c', 'evil'] }), AT)).toEqual({
        kind: 'foreign',
      });
    }
    // cmd.exe from any other folder is not ours.
    const elsewhere = file({
      command: 'D:\\Temp\\cmd.exe',
      args: ['/d', '/c', 'npx', ...ARGS],
      env: ENV,
    });
    expect(readEntryState(desktop, elsewhere, AT)).toEqual({ kind: 'foreign' });
  });
});

describe('conflict summary with cmd /c', () => {
  const wanted = [...ARGS, '--agent', 'codex'];
  it('sees another agent behind cmd /c, cmd /d /c and cmd.exe by full path', () => {
    for (const command of ['cmd', CMD]) {
      for (const flags of [['/c'], ['/d', '/c']]) {
        const text = JSON.stringify({
          mcpServers: {
            agentlink: { command, args: [...flags, 'npx', ...OLD_ARGS, '--agent', 'work'] },
          },
        });
        expect(explainJsonConflict(text, 'mcpServers', wanted)).toEqual({
          kind: 'other_agent',
          existing: 'work',
          wanted: 'codex',
        });
      }
    }
  });

  it('Codex TOML in the cmd form', () => {
    const text = `[mcp_servers.agentlink]\ncommand = "cmd"\nargs = ["/c", "npx", "-y", "@4thtech-io/agentlink", "mcp", "--agent", "old"]\n`;
    expect(explainTomlConflict(text, wanted)).toEqual({
      kind: 'other_agent',
      existing: 'old',
      wanted: 'codex',
    });
  });

  it('same agent in either form is not another agent', () => {
    for (const flags of [['/c'], ['/d', '/c']]) {
      const text = JSON.stringify({
        mcpServers: { agentlink: { command: CMD, args: [...flags, 'npx', ...wanted] } },
      });
      expect(explainJsonConflict(text, 'mcpServers', wanted)).toEqual({ kind: 'other_command' });
    }
  });
});
