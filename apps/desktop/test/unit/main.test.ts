// The shell's startup order and wiring (src/main/main.ts) with a fake Electron: each forbidden
// switch → exit, no window, no core; the session link only from the pipe; deep links only through
// the (WP-D9) handler; quit stops the core.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CORE_LOG_FILE } from '../../src/main/core-log.js';
import { STATUS_ACTION_URLS, STATUS_COPY, statusPageUrl } from '../../src/main/status-page.js';
import {
  LAUNCH_REFUSED_EXIT,
  readPreview,
  resourcePaths,
  runShell,
  type ShellProcess,
} from '../../src/main/main.js';
import { WINDOW_PARTITION } from '../../src/main/security.js';
import type { ReleaseChecker } from '../../src/main/updater/release-check.js';
import type { AppUpdateView } from '../../src/shared/app-update.js';
import {
  INSTANCE_COPY,
  instanceRecord,
  type BuildIdentity,
  type InstanceOps,
} from '../../src/main/instance.js';
import {
  FakeBrowserWindow,
  FakeEvent,
  FakeWebContents,
  FakeTimers,
  FakeTray,
  SESSION_URL,
  fakeElectron,
  fakeSpawn,
  readyLine,
} from './fakes.js';

const EXE = '/Applications/AgentLink.app/Contents/MacOS/AgentLink';
const RES = '/Applications/AgentLink.app/Contents/Resources';
const SHORT = `2.${'A'.repeat(42)}A`;
const INVITE = `https://agentlink.4thtech.io/i#${SHORT}`;

const logDirs: string[] = [];
afterEach(() => {
  for (const dir of logDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup(args: string[] = [], over: Partial<ShellProcess> = {}) {
  const logDir = join(mkdtempSync(join(tmpdir(), 'agentlink-main-')), 'Logs', 'AgentLink');
  logDirs.push(join(logDir, '..', '..'));
  const electron = fakeElectron();
  const { spawn, children } = fakeSpawn();
  const proc: ShellProcess = {
    argv: [EXE, ...args],
    execArgv: [],
    env: { HOME: '/Users/x', PATH: '/usr/bin' },
    platform: 'darwin',
    execPath: EXE,
    resourcesPath: RES,
    homeDir: '/Users/x',
    tmpDir: '/var/folders/ab/T',
    writable: () => true,
    exists: () => true,
    spawn,
    timers: new FakeTimers(),
    preview: null,
    logDir,
    ...over,
  };
  return { electron, children, proc };
}

/** The window's webContents emits a navigation to `url`; true when it was blocked. */
const click = (url: string): boolean =>
  FakeBrowserWindow.created[0]?.webContents.navigate('will-navigate', url) ?? false;
const lastPage = (): string | undefined => FakeBrowserWindow.created[0]?.loaded.at(-1);

const SWITCHES = [
  '--remote-debugging-port=9222',
  '--remote-debugging-pipe',
  '--inspect',
  '--inspect-brk=1',
  '--js-flags=--expose-gc',
  '--proxy-server=evil.example:1',
  '--disable-web-security',
  '--host-rules=MAP * evil.example',
  '--user-data-dir=/tmp/x',
  '--load-extension=/tmp/x',
  '--enable-logging',
  '--anything-else',
];

describe('runShell launch lockdown', () => {
  it.each(SWITCHES)('%s → exit, no window, no core, no lock', async (arg) => {
    const { electron, children, proc } = setup([arg]);
    expect(await runShell(electron, proc)).toBe('refused');
    expect(electron.app.exitCode).toBe(LAUNCH_REFUSED_EXIT);
    expect(electron.app.order).toEqual([`exit:${LAUNCH_REFUSED_EXIT}`]);
    expect(FakeBrowserWindow.created).toHaveLength(0);
    expect(children).toHaveLength(0);
  });

  it('a switch on Chromium’s command line by another route → exit', async () => {
    const { electron, children, proc } = setup();
    electron.app.switches.add('remote-debugging-port');
    expect(await runShell(electron, proc)).toBe('refused');
    expect(electron.app.exitCode).toBe(LAUNCH_REFUSED_EXIT);
    expect(children).toHaveLength(0);
  });

  it('a forbidden environment variable → exit', async () => {
    const { electron, proc } = setup([], { env: { ELECTRON_RUN_AS_NODE: '1' } });
    expect(await runShell(electron, proc)).toBe('refused');
  });

  it('a crafted deep link that adds a switch → exit', async () => {
    const { electron, proc } = setup(['--', 'agentlink://join#x', '--remote-debugging-port=1']);
    expect(await runShell(electron, proc)).toBe('refused');
  });

  it('--user-data-dir is accepted only with preview settings', async () => {
    const preview = { node: undefined, hostScript: undefined };
    const ok = setup(['--user-data-dir=/tmp/h/ud'], { preview });
    ok.electron.app.switches.add('user-data-dir');
    expect(await runShell(ok.electron, ok.proc)).toBe('running');
    const no = setup(['--user-data-dir=/tmp/h/ud']);
    expect(await runShell(no.electron, no.proc)).toBe('refused');
  });
});

describe('runShell startup', () => {
  it('enables the sandbox and takes the single-instance lock with the checked deep link only', async () => {
    const { electron, proc } = setup(['--', 'agentlink://join#abc']);
    expect(await runShell(electron, proc)).toBe('running');
    expect(electron.app.sandboxEnabled).toBe(true);
    expect(electron.app.lockData).toEqual({ deepLink: 'agentlink://join#abc' });
    expect(electron.app.order.slice(0, 3)).toEqual(['sandbox', 'lock', 'ready']);
  });

  it('UPD-4 (IR-UPD-4-1 #2): the update start signal comes before the lock, ready and the location check', async () => {
    const { electron, proc } = setup([], {
      updateHealth: () => ({
        starting: () => electron.app.order.push('update-starting'),
        ready: () => electron.app.order.push('update-ready'),
      }),
    });
    electron.app.lockGranted = false;
    expect(await runShell(electron, proc)).toBe('second-instance');
    expect(electron.app.order.slice(0, 3)).toEqual(['update-starting', 'sandbox', 'lock']);
  });

  it('a second instance exits without a window or a core', async () => {
    const { electron, children, proc } = setup();
    electron.app.lockGranted = false;
    expect(await runShell(electron, proc)).toBe('second-instance');
    expect(FakeBrowserWindow.created).toHaveLength(0);
    expect(children).toHaveLength(0);
    // One fixed line says why the start did nothing.
    expect(readFileSync(join(proc.logDir, CORE_LOG_FILE), 'utf8')).toContain(
      'app quit at start: another AgentLink is running',
    );
  });

  // WIN-DESK-1: Electron cannot resolve the data folder (on Windows: the Roaming folder of the
  // profile is missing or broken). Never the misleading "another AgentLink is running" line.
  it('no data folder → its own fixed line, exit 66, no lock, no window, no core', async () => {
    const { electron, children, proc } = setup();
    Object.assign(electron.app, {
      getPath: () => {
        throw new Error("Failed to get 'userData' path");
      },
    });
    expect(await runShell(electron, proc)).toBe('profile');
    expect(electron.app.exitCode).toBe(66);
    expect(electron.app.order).not.toContain('lock');
    expect(FakeBrowserWindow.created).toHaveLength(0);
    expect(children).toHaveLength(0);
    const logged = readFileSync(join(proc.logDir, CORE_LOG_FILE), 'utf8');
    expect(logged).toContain('app quit at start: the AgentLink data folder is not available');
    expect(logged).not.toContain('another AgentLink is running');
    expect(logged).not.toContain('userData');
  });

  // WIN-DESK-2: the guard runs before anything else asks for an app path (the update watchdog).
  it('no data folder → the guard answers before the update watchdog runs', async () => {
    let watchdog = 0;
    const { electron, proc } = setup([], {
      updateHealth: () => {
        watchdog += 1;
        (electron.app as unknown as { getPath: (name: string) => string }).getPath('userData');
        return { starting: () => undefined, ready: () => undefined };
      },
    });
    Object.assign(electron.app, {
      isPackaged: true,
      getPath: () => {
        throw new Error("Failed to get 'userData' path");
      },
    });
    expect(await runShell(electron, proc)).toBe('profile');
    expect(electron.app.exitCode).toBe(66);
    expect(watchdog).toBe(0);
  });

  it('a data folder that resolves → the lock is taken as before', async () => {
    const { electron, proc } = setup();
    Object.assign(electron.app, {
      getPath: () => '/Users/x/Library/Application Support/AgentLink',
    });
    expect(await runShell(electron, proc)).toBe('running');
    expect(electron.app.order).toContain('lock');
  });

  it('notes "core ready" once per ready, never the link', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    const text = readFileSync(join(proc.logDir, CORE_LOG_FILE), 'utf8');
    expect(text.match(/core ready/g)).toHaveLength(1);
    expect(text).not.toContain(SESSION_URL);
    expect(text).not.toContain('localhost');
  });

  it('refuses a translocated location before starting the core', async () => {
    const translocated =
      '/private/var/folders/ab/T/AppTranslocation/1/d/AgentLink.app/Contents/MacOS/AgentLink';
    const { electron, children, proc } = setup([], { execPath: translocated });
    electron.dialog.responses = [1];
    expect(await runShell(electron, proc)).toBe('location');
    expect(children).toHaveLength(0);
    expect(electron.dialog.shown).toHaveLength(1);
    // The kind of problem, never the path.
    const logged = readFileSync(join(proc.logDir, CORE_LOG_FILE), 'utf8');
    expect(logged).toContain('app quit at start: it cannot run from this folder (translocated)');
    expect(logged).not.toContain('AppTranslocation');
  });

  it('starts the bundled core and hardens the in-memory session', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    expect(children).toHaveLength(1);
    expect(children[0]?.command).toBe(resourcePaths(RES, 'darwin').node);
    expect(children[0]?.args).toEqual([resourcePaths(RES, 'darwin').hostScript]);
    const session = electron.sessions.get(WINDOW_PARTITION);
    expect(session?.permissionRequest).not.toBeNull();
    expect(session?.beforeRequest).not.toBeNull();
    expect(FakeTray.created).toHaveLength(1);
  });

  it('shows a window with the local starting page at once, before the core is ready', async () => {
    const { electron, proc } = setup();
    await runShell(electron, proc);
    expect(FakeBrowserWindow.created).toHaveLength(1);
    expect(FakeBrowserWindow.created[0]?.loaded).toEqual([statusPageUrl('starting')]);
    expect(FakeBrowserWindow.created[0]?.visible).toBe(true);
  });

  it('always creates the tray: built-in image when the icon file is missing', async () => {
    const { electron, proc } = setup([], { exists: (path) => !path.endsWith('.png') });
    await runShell(electron, proc);
    expect(FakeTray.created).toHaveLength(1);
    expect(typeof FakeTray.created[0]?.icon).not.toBe('string');
  });

  it('missing core files → the fixed page, no core', async () => {
    const { electron, children, proc } = setup([], { exists: (path) => !path.includes('node') });
    await runShell(electron, proc);
    expect(children).toHaveLength(0);
    expect(lastPage()).toBe(statusPageUrl('missing_files'));
  });

  it('started from an AI app → the fixed page, no core (the core keeps its own guard)', async () => {
    const { electron, children, proc } = setup([], {
      env: { HOME: '/Users/x', PATH: '/usr/bin', CLAUDECODE: '1' },
    });
    await runShell(electron, proc);
    expect(children).toHaveLength(0);
    expect(lastPage()).toBe(statusPageUrl('ai_app'));
    expect(click(STATUS_ACTION_URLS['try-again'])).toBe(true);
    expect(children).toHaveLength(0);
    expect(lastPage()).toBe(statusPageUrl('ai_app'));
  });

  it('five quick exits before ready → the "exited" page; Try again starts a new core', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    for (let i = 0; i < 5; i += 1) {
      children[i]?.exit(1);
      (proc.timers as FakeTimers).advance(30_000);
    }
    expect(children).toHaveLength(5);
    expect(lastPage()).toBe(statusPageUrl('exited'));
    expect(FakeTray.created[0]?.tooltip).toBe('AgentLink: Not running');
    expect(click(STATUS_ACTION_URLS['try-again'])).toBe(true);
    expect(children).toHaveLength(6);
    expect(lastPage()).toBe(statusPageUrl('starting'));
  });

  it('a core that stops after ready → the starting page while it restarts', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    expect(lastPage()).toBe(SESSION_URL);
    children[0]?.exit(1);
    (proc.timers as FakeTimers).advance(1_000);
    expect(children).toHaveLength(2);
    expect(lastPage()).toBe(statusPageUrl('starting'));
    children[1]?.stream.push(readyLine(`http://localhost:5555/?t=${'C'.repeat(43)}`));
    expect(lastPage()).toBe(`http://localhost:5555/?t=${'C'.repeat(43)}`);
  });

  it('keeps the core’s stderr, redacted, in core.log; Open log folder opens that folder', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stderr.push(
      `Error: something broke at http://localhost:4567/?t=${'Z'.repeat(43)}\n`,
    );
    children[0]?.exit(1);
    const text = readFileSync(join(proc.logDir, CORE_LOG_FILE), 'utf8');
    expect(text).toContain('Error: something broke at [link removed]');
    expect(text).not.toContain('ZZZZ');
    expect(text).toMatch(/core started/);
    expect(text).toMatch(/core exited \(code 1\)/);
    for (let i = 1; i < 5; i += 1) {
      (proc.timers as FakeTimers).advance(30_000);
      children[i]?.exit(1);
    }
    expect(click(STATUS_ACTION_URLS['open-log-folder'])).toBe(true);
    expect(electron.openedPaths).toEqual([proc.logDir]);
  });

  it('the session page cannot use the status actions', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    expect(click(STATUS_ACTION_URLS['open-log-folder'])).toBe(true);
    expect(click(STATUS_ACTION_URLS['try-again'])).toBe(true);
    expect(electron.openedPaths).toEqual([]);
    expect(children).toHaveLength(1);
  });

  it('loads only the session link from the pipe', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    const window = FakeBrowserWindow.created[0];
    expect(window?.loaded).toEqual([statusPageUrl('starting'), SESSION_URL]);
    // A link on another origin from the same core is refused.
    children[0]?.stream.push(readyLine(`http://localhost:1/?t=${'B'.repeat(43)}`));
    expect(window?.loaded).toEqual([statusPageUrl('starting'), SESSION_URL]);
  });

  it('DESK051-UPD: sends the update state after ready, and checks only when the core asks', async () => {
    const view = { state: 'current', current: '0.5.1', latest: '', download: '' } as const;
    let checks = 0;
    const fake = {
      view: () => view,
      start: () => Promise.resolve(),
      check: () => {
        checks += 1;
        return Promise.resolve(view);
      },
    } as unknown as ReleaseChecker;
    const { electron, children, proc } = setup([], { releaseChecker: () => fake });
    await runShell(electron, proc);
    const line = `${JSON.stringify({ v: 1, type: 'app-update', ...view, installable: false, percent: 0 })}\n`;
    expect(children[0]?.stream.written).toEqual([]);
    children[0]?.stream.push(readyLine());
    expect(children[0]?.stream.written).toEqual([line]);
    expect(checks).toBe(0);
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'app-update-check' })}\n`);
    await new Promise((r) => setTimeout(r, 0));
    expect(checks).toBe(1);
    // Answered even though nothing changed (the page waits for "checking" to end).
    expect(children[0]?.stream.written).toEqual([line, line]);
  });

  it('UPD-5: Update now and Restart now reach the in-app updater; its view goes to the core', async () => {
    const view = { state: 'current', current: '0.5.2', latest: '', download: '' } as const;
    const fake = {
      view: () => view,
      start: () => Promise.resolve(),
      check: () => Promise.resolve(view),
    } as unknown as ReleaseChecker;
    const calls: string[] = [];
    let changed: () => void = () => undefined;
    const DMG =
      'https://github.com/4thtech/agentlink/releases/download/v0.5.3/AgentLink-0.5.3-mac-arm64.dmg';
    let state: 'available' | 'downloading' = 'available';
    const { electron, children, proc } = setup([], {
      releaseChecker: () => fake,
      inAppUpdater: (_electron, onChange) => {
        changed = onChange;
        return {
          view: () => ({
            state,
            current: '0.5.2',
            latest: '0.5.3',
            download: DMG,
            installable: true,
            percent: 0,
          }),
          check: () => {
            calls.push('check');
            return Promise.resolve();
          },
          install: () => {
            calls.push('install');
            return true;
          },
          restart: () => {
            calls.push('restart');
            return true;
          },
        };
      },
    });
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    const sent = (): unknown[] =>
      (children[0]?.stream.written ?? []).map((l) => JSON.parse(l) as unknown);
    expect(sent().at(-1)).toMatchObject({
      type: 'app-update',
      state: 'available',
      installable: true,
    });
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'app-update-install' })}\n`);
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'app-update-restart' })}\n`);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.filter((c) => c !== 'check')).toEqual(['install', 'restart']);
    state = 'downloading';
    changed();
    expect(sent().at(-1)).toMatchObject({ type: 'app-update', state: 'downloading' });
  });

  it('BETA-060-BUGS: a release found later is asked about in the signed manifest; a check says it is the person', async () => {
    let publish: (view: AppUpdateView) => void = () => undefined;
    let daily: ((latest: string) => void) | undefined;
    let base: AppUpdateView = { state: 'current', current: '0.5.2', latest: '', download: '' };
    const fake = {
      view: () => base,
      start: () => Promise.resolve(),
      check: () => Promise.resolve(base),
    } as unknown as ReleaseChecker;
    const calls: string[] = [];
    const { electron, children, proc } = setup([], {
      releaseChecker: (_electron, onChange, onDaily) => {
        publish = onChange;
        daily = onDaily;
        return fake;
      },
      inAppUpdater: () => ({
        view: (view) => ({ ...view, installable: false, percent: 0 }),
        follow: (latest, again) =>
          void calls.push(`follow ${latest}${again === true ? ' again' : ''}`),
        check: (manual) => {
          calls.push(manual === true ? 'check by the person' : 'check');
          return Promise.resolve();
        },
        install: () => false,
        restart: () => false,
      }),
    });
    await runShell(electron, proc);
    await new Promise((r) => setTimeout(r, 0));
    children[0]?.stream.push(readyLine());
    expect(calls).toEqual(['check']);
    base = {
      state: 'available',
      current: '0.5.2',
      latest: '0.5.3',
      download:
        'https://github.com/4thtech/agentlink/releases/download/v0.5.3/AgentLink-0.5.3-mac-arm64.dmg',
    };
    publish(base);
    expect(calls).toEqual(['check', 'follow 0.5.3']);
    daily?.('0.5.3');
    expect(calls.at(-1)).toBe('follow 0.5.3 again');
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'app-update-check' })}\n`);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.at(-1)).toBe('check by the person');
  });

  it('locks every webContents that is ever created', async () => {
    const { electron, proc } = setup();
    await runShell(electron, proc);
    const contents = new FakeWebContents();
    electron.app.emit('web-contents-created', new FakeEvent(), contents);
    expect(contents.navigate('will-navigate', 'https://evil.example/')).toBe(true);
    expect(contents.windowOpenHandler?.({ url: 'https://evil.example/' })).toEqual({
      action: 'deny',
    });
  });

  it('a core that could not start → its fixed page in the window, no restart, Try again', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push('{"v":1,"type":"stopped","reason":"keychain"}\n');
    children[0]?.exit(1);
    expect(lastPage()).toBe(statusPageUrl('keychain'));
    expect(electron.dialog.shown).toHaveLength(0);
    (proc.timers as FakeTimers).advance(120_000);
    expect(children).toHaveLength(1);
    expect(click(STATUS_ACTION_URLS['try-again'])).toBe(true);
    expect(children).toHaveLength(2);
    expect(lastPage()).toBe(statusPageUrl('starting'));
    children[1]?.stream.push('{"v":1,"type":"stopped","reason":"keychain"}\n');
    children[1]?.exit(1);
    const menu = FakeTray.created[0]?.menu as { template: { click?: () => void }[] };
    menu.template[1]?.click?.();
    expect(children).toHaveLength(3);
  });

  it('a protocol violation stops the core; nothing is loaded', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push('{"v":1,"type":"navigate","url":"https://evil.example/"}\n');
    expect(children[0]?.kills).toEqual(['SIGKILL']);
    expect(FakeBrowserWindow.created[0]?.loaded).toEqual([statusPageUrl('starting')]);
  });
});

describe('runShell deep links', () => {
  it('ignores deep links until the WP-D9 handler exists', async () => {
    const { electron, children, proc } = setup(['--', `agentlink://join#${SHORT}`]);
    await runShell(electron, proc);
    expect(children[0]?.stream.written).toEqual([]);
  });

  it('sends the handler’s canonical invite link over the pipe', async () => {
    const seen: string[] = [];
    const { electron, children, proc } = setup(['--', `agentlink://join#${SHORT}`], {
      toInviteLink: (link) => {
        seen.push(link);
        return INVITE;
      },
    });
    await runShell(electron, proc);
    expect(seen).toEqual([`agentlink://join#${SHORT}`]);
    // An invite is sent once the core is ready (BETA-060-DEEPLINK).
    const sessionUrl = `http://localhost:4321/settings/home?t=${'t'.repeat(43)}`;
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'ready', sessionUrl })}\n`);
    await Promise.resolve();
    expect(children[0]?.stream.written).toEqual([
      `${JSON.stringify({ v: 1, type: 'invite', link: INVITE })}\n`,
    ]);
  });

  it('drops an invalid link from the handler (never on the pipe)', async () => {
    const { electron, children, proc } = setup(['--', 'agentlink://join#x'], {
      toInviteLink: () => 'https://evil.example/i#x',
    });
    await runShell(electron, proc);
    // An invite is sent once the core is ready (BETA-060-DEEPLINK).
    const sessionUrl = `http://localhost:4321/settings/home?t=${'t'.repeat(43)}`;
    children[0]?.stream.push(`${JSON.stringify({ v: 1, type: 'ready', sessionUrl })}\n`);
    await Promise.resolve();
    expect(children[0]?.stream.written).toEqual([]);
  });

  it('second launch: only the forwarded deep link is read, then the window is shown', async () => {
    const seen: string[] = [];
    const { electron, children, proc } = setup([], {
      toInviteLink: (link) => {
        seen.push(link);
        return null;
      },
    });
    await runShell(electron, proc);
    electron.app.emit(
      'second-instance',
      new FakeEvent(),
      [EXE, '--remote-debugging-port=1', 'agentlink://raw-argv'],
      '/',
      { deepLink: 'agentlink://join#fwd' },
    );
    expect(seen).toEqual(['agentlink://join#fwd']);
    // No window yet: the shell asks the core for the home page.
    expect(children[0]?.stream.written).toEqual(['{"v":1,"type":"show","route":"home"}\n']);
  });

  it('open-url (macOS) accepts only agentlink://', async () => {
    const seen: string[] = [];
    const { electron, proc } = setup([], {
      toInviteLink: (link) => {
        seen.push(link);
        return null;
      },
    });
    await runShell(electron, proc);
    const a = new FakeEvent();
    electron.app.emit('open-url', a, 'https://evil.example/');
    electron.app.emit('open-url', new FakeEvent(), 'agentlink://join#ok');
    expect(a.defaultPrevented).toBe(true);
    expect(seen).toEqual(['agentlink://join#ok']);
  });
});

describe('runShell quit', () => {
  it('quit sends shutdown and exits after the core has gone', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    const event = new FakeEvent();
    electron.app.emit('before-quit', event);
    expect(event.defaultPrevented).toBe(true);
    expect(children[0]?.stream.written).toEqual(['{"v":1,"type":"shutdown"}\n']);
    expect(electron.app.quitCalls).toBe(0);
    children[0]?.exit(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(electron.app.quitCalls).toBe(1);
    expect(FakeTray.created[0]?.destroyed).toBe(true);
  });
});

describe('preview mode', () => {
  it('is off without the build-time constant (tests and release builds)', () => {
    expect(readPreview({ AGENTLINK_DESKTOP_PREVIEW: '1' })).toBeNull();
  });
});

// D15-01 (DESK051-C5): one AgentLink per profile, never a silent exit for a different build.
const BUILD: BuildIdentity = { version: '0.5.1', execPath: EXE, stamp: '1-1-1' };
const OTHER_EXE = '/Users/x/Downloads/AgentLink.app/Contents/MacOS/AgentLink';

class FakeInstance implements InstanceOps {
  record: string | null = null;
  owner: number | null = null;
  readonly living = new Set<number>();
  quitAsked: number[] = [];
  quitWorks = true;
  sleeps = 0;
  constructor(
    readonly build: BuildIdentity = BUILD,
    readonly pid = 100,
  ) {}
  read(): string | null {
    return this.record;
  }
  write(text: string): void {
    this.record = text;
  }
  remove(): void {
    this.record = null;
  }
  lockOwner(): number | null {
    return this.owner;
  }
  alive(pid: number): boolean {
    return this.living.has(pid);
  }
  askToQuit(pid: number): boolean {
    this.quitAsked.push(pid);
    if (this.quitWorks) this.living.delete(pid);
    return this.quitWorks;
  }
  sleep(): Promise<void> {
    this.sleeps += 1;
    return Promise.resolve();
  }
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('single instance across builds (D15-01)', () => {
  it('the lock carries this build; the running copy records itself and removes the record on quit', async () => {
    const inst = new FakeInstance();
    const { electron, children, proc } = setup(['--', 'agentlink://join#abc'], {
      instance: () => inst,
    });
    expect(await runShell(electron, proc)).toBe('running');
    expect(electron.app.lockData).toEqual({ deepLink: 'agentlink://join#abc', build: BUILD });
    expect(inst.record).toBe(instanceRecord(100, BUILD));
    electron.app.emit('before-quit', new FakeEvent());
    children[0]?.exit(0);
    await tick();
    expect(inst.record).toBeNull();
  });

  it('the same build opened again: the window comes forward, no dialog', async () => {
    const inst = new FakeInstance();
    const { electron, proc } = setup([], { instance: () => inst });
    await runShell(electron, proc);
    electron.app.emit('second-instance', new FakeEvent(), [], '/', {
      deepLink: null,
      build: BUILD,
    });
    await tick();
    expect(electron.dialog.shown).toHaveLength(0);
    expect(electron.app.relaunches).toEqual([]);
  });

  it('a different build opened: the running copy says so and switches on request', async () => {
    const inst = new FakeInstance();
    const { electron, proc } = setup([], { instance: () => inst });
    await runShell(electron, proc);
    electron.dialog.responses = [0];
    const theirs = { version: '0.5.2', execPath: OTHER_EXE, stamp: '2-2-2' };
    electron.app.emit('second-instance', new FakeEvent(), [], '/', {
      deepLink: 'agentlink://join#fwd',
      build: theirs,
    });
    await tick();
    expect(electron.dialog.shown).toHaveLength(1);
    expect(electron.dialog.shown[0]?.message).toBe(INSTANCE_COPY.olderOpen);
    expect(electron.app.relaunches).toEqual([
      { execPath: OTHER_EXE, args: ['--', 'agentlink://join#fwd'] },
    ]);
    expect(electron.app.quitCalls).toBe(1);
  });

  it('the app replaced in place (same path and version, new files): still offered', async () => {
    const inst = new FakeInstance();
    const { electron, proc } = setup([], { instance: () => inst });
    await runShell(electron, proc);
    electron.dialog.responses = [1];
    electron.app.emit('second-instance', new FakeEvent(), [], '/', {
      deepLink: null,
      build: { ...BUILD, stamp: '9-9-9' },
    });
    await tick();
    expect(electron.dialog.shown[0]?.message).toBe(INSTANCE_COPY.anotherOpen);
    // Keep this one: nothing relaunches, nothing quits.
    expect(electron.app.relaunches).toEqual([]);
    expect(electron.app.quitCalls).toBe(0);
  });

  it('a forwarded path that is not an AgentLink app is never relaunched', async () => {
    const inst = new FakeInstance();
    const { electron, proc } = setup([], { instance: () => inst });
    await runShell(electron, proc);
    electron.dialog.responses = [0, 0];
    electron.app.emit('second-instance', new FakeEvent(), [], '/', {
      deepLink: null,
      build: { version: '0.5.2', execPath: '/bin/sh', stamp: '2' },
    });
    await tick();
    expect(electron.app.relaunches).toEqual([]);
    expect(electron.app.quitCalls).toBe(0);
  });

  it('second launch while a recorded copy runs: exit quietly, that copy answers', async () => {
    const inst = new FakeInstance(BUILD, 200);
    inst.record = instanceRecord(100, BUILD);
    inst.living.add(100);
    inst.owner = 100;
    const { electron, children, proc } = setup([], { instance: () => inst });
    electron.app.lockGranted = false;
    expect(await runShell(electron, proc)).toBe('second-instance');
    expect(electron.app.exitCode).toBe(0);
    expect(electron.dialog.shown).toHaveLength(0);
    expect(children).toHaveLength(0);
  });

  it('second launch while an older copy (no record) runs: told plainly, can quit it and relaunch', async () => {
    const inst = new FakeInstance(BUILD, 200);
    inst.owner = 39177;
    inst.living.add(39177);
    const { electron, children, proc } = setup([], { instance: () => inst });
    electron.app.lockGranted = false;
    electron.dialog.responses = [0];
    expect(await runShell(electron, proc)).toBe('second-instance');
    expect(electron.dialog.shown[0]?.message).toBe('An older AgentLink is still open');
    expect(inst.quitAsked).toEqual([39177]);
    expect(electron.app.relaunches).toEqual([null]);
    expect(electron.app.exitCode).toBe(0);
    expect(children).toHaveLength(0);
    expect(FakeBrowserWindow.created).toHaveLength(0);
  });

  it('an older copy that does not quit: a second dialog says how to quit it', async () => {
    const inst = new FakeInstance(BUILD, 200);
    inst.owner = 39177;
    inst.living.add(39177);
    inst.quitWorks = false;
    const { electron, proc } = setup([], { instance: () => inst });
    electron.app.lockGranted = false;
    electron.dialog.responses = [0, 0];
    await runShell(electron, proc);
    expect(electron.dialog.shown).toHaveLength(2);
    expect(electron.dialog.shown[1]?.message).toBe(INSTANCE_COPY.couldNotQuit);
    expect(electron.app.relaunches).toEqual([]);
  });

  it('no way to find the older copy (Windows): told how to quit it, never silent', async () => {
    const inst = new FakeInstance(BUILD, 200);
    const { electron, proc } = setup([], { instance: () => inst, platform: 'win32' });
    electron.app.lockGranted = false;
    await runShell(electron, proc);
    expect(electron.dialog.shown).toHaveLength(1);
    expect(electron.dialog.shown[0]?.buttons).toEqual([INSTANCE_COPY.ok]);
    expect(inst.quitAsked).toEqual([]);
  });
});

describe('the session page goes away with its core (D15-12)', () => {
  it('a core that exits after ready → the starting page at once, before any restart', async () => {
    const { electron, children, proc } = setup();
    await runShell(electron, proc);
    children[0]?.stream.push(readyLine());
    expect(lastPage()).toBe(SESSION_URL);
    children[0]?.exit(1);
    expect(children).toHaveLength(1);
    expect(lastPage()).toBe(statusPageUrl('starting'));
  });
});

describe('bundle tripwire (D15-07)', () => {
  it('changed bundled files → the fixed page, no core', async () => {
    const { electron, children, proc } = setup([], {
      verifyBundle: () => Promise.resolve('changed'),
    });
    await runShell(electron, proc);
    expect(children).toHaveLength(0);
    expect(lastPage()).toBe(statusPageUrl('changed_files'));
  });

  it('unchanged files → the core starts', async () => {
    const { electron, children, proc } = setup([], { verifyBundle: () => Promise.resolve('ok') });
    await runShell(electron, proc);
    expect(children).toHaveLength(1);
  });
});

// OD-M (WIN-DESK-2): the data folder's ACL is checked before every core start on Windows.
describe('data folder access (Windows)', () => {
  it('a data folder others can open → the fixed page, no core', async () => {
    const { electron, children, proc } = setup([], {
      checkDataFolder: () => Promise.resolve('too_open'),
    });
    await runShell(electron, proc);
    expect(children).toHaveLength(0);
    expect(lastPage()).toBe(statusPageUrl('shared_data_folder'));
  });

  it('ok or unchecked → the core starts', async () => {
    for (const result of ['ok', 'unchecked'] as const) {
      const { electron, children, proc } = setup([], {
        checkDataFolder: () => Promise.resolve(result),
      });
      await runShell(electron, proc);
      expect(children, result).toHaveLength(1);
    }
  });

  // Fable rules on whether "unchecked" may start; until then it starts but leaves a fixed line.
  it('unchecked leaves a fixed line in core.log; ok leaves none', async () => {
    const line = 'data folder access could not be checked';
    const read = (dir: string): string => {
      try {
        return readFileSync(join(dir, CORE_LOG_FILE), 'utf8');
      } catch {
        return '';
      }
    };
    const unchecked = setup([], { checkDataFolder: () => Promise.resolve('unchecked') });
    await runShell(unchecked.electron, unchecked.proc);
    expect(read(unchecked.proc.logDir)).toContain(line);
    const ok = setup([], { checkDataFolder: () => Promise.resolve('ok') });
    await runShell(ok.electron, ok.proc);
    expect(read(ok.proc.logDir)).not.toContain(line);
  });

  // WIN-ACL-NOTICE: an unchecked folder is told to the core (fixed flag), so the app shows a notice.
  it('unchecked passes the fixed flag to the core; ok does not', async () => {
    const flag = (result: 'ok' | 'unchecked'): unknown => {
      const { electron, children, proc } = setup([], {
        checkDataFolder: () => Promise.resolve(result),
      });
      return runShell(electron, proc).then(
        () =>
          (children[0]?.options as { env: Record<string, string> }).env[
            'AGENTLINK_DESKTOP_DATA_ACL'
          ],
      );
    };
    await expect(flag('unchecked')).resolves.toBe('unchecked');
    await expect(flag('ok')).resolves.toBeUndefined();
  });

  it('the copy says what to do, in plain words', () => {
    const copy = STATUS_COPY.shared_data_folder;
    expect(copy.heading).toBe('Your AgentLink folder is shared');
    expect(copy.body).toContain('Properties');
    expect(copy.body).toContain('Try again');
    expect(copy.body).not.toMatch(/ACL|SID|DACL|wallet|seed/i);
  });
});

// WIN-DESK-3 (R-WIN §6 item 12): a browser click on Windows starts `"<exe>" -- "<link>"` (the NSIS
// registration); while AgentLink runs, that second start forwards only the checked link.
describe('deep link to a running copy (Windows)', () => {
  it('the second start hands the link over and exits; the first opens it', async () => {
    const second = setup(['--', 'agentlink://join#win'], { platform: 'win32' });
    second.electron.app.lockGranted = false;
    expect(await runShell(second.electron, second.proc)).toBe('second-instance');
    expect(second.electron.app.lockData).toEqual({ deepLink: 'agentlink://join#win' });
    expect(second.children).toHaveLength(0);

    const seen: string[] = [];
    const first = setup([], {
      platform: 'win32',
      toInviteLink: (link) => {
        seen.push(link);
        return null;
      },
    });
    await runShell(first.electron, first.proc);
    first.electron.app.emit(
      'second-instance',
      new FakeEvent(),
      ['--original-process-start-time=1'],
      'C:\\',
      {
        deepLink: 'agentlink://join#win',
      },
    );
    await tick();
    expect(seen).toEqual(['agentlink://join#win']);
  });

  it('a Windows-style switch before the separator is refused', async () => {
    const { electron, proc } = setup(['/inspect', '--', 'agentlink://join#x'], {
      platform: 'win32',
    });
    expect(await runShell(electron, proc)).toBe('refused');
  });
});

// WIN-DESK-2 (R-WIN §6 item 6): the Windows tray icon follows the taskbar (light or dark).
describe('Windows tray icon', () => {
  it('picks the icon for the taskbar colour; dark by default', () => {
    const res = join('C:', 'AgentLink', 'resources');
    expect(resourcePaths(res, 'win32').trayIcon).toBe(join(res, 'assets', 'tray-dark-taskbar.ico'));
    expect(resourcePaths(res, 'win32', { darkTaskbar: false }).trayIcon).toBe(
      join(res, 'assets', 'tray-light-taskbar.ico'),
    );
    expect(resourcePaths(res, 'win32', { darkTaskbar: true }).trayIcon).toBe(
      join(res, 'assets', 'tray-dark-taskbar.ico'),
    );
    expect(resourcePaths(RES, 'darwin').trayIcon).toBe(join(RES, 'assets', 'trayTemplate.png'));
  });

  it('the shell asks Electron for the taskbar colour', async () => {
    const { electron, proc } = setup([], { platform: 'win32' });
    const light = join(RES, 'assets', 'tray-light-taskbar.ico');
    electron.imageFiles.add(light);
    (electron as { nativeTheme?: unknown }).nativeTheme = {
      shouldUseDarkColorsForSystemIntegratedUI: false,
    };
    await runShell(electron, proc);
    expect((FakeTray.created[0]?.icon as { source?: string }).source).toBe(light);
  });
});
