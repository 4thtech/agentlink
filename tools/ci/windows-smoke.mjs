#!/usr/bin/env node
// W5-WINDOWS: the `windows-smoke` job of ci.yml. Runs the CLI exactly as a user has it after
// `npm install <tarball>` and checks what broke for Windows users in 0.4.x.
//
//   node tools/ci/windows-smoke.mjs <install dir>
//
// <install dir> is a folder with the packed tarball installed (node_modules/@4thtech-io/agentlink).
// Checks, in order; the first failure stops the run with a one-line reason:
//   1. `--version` prints the installed version.
//   2. `ui` run by a program (no terminal) answers its fixed "run it in your own terminal" line.
//      A real server start is not possible here: `ui` needs an interactive terminal and never prints
//      its session link (G-1, 04 §2.5), and no CI-only switch may weaken that. The server itself is
//      started and fetched by ci.yml's next step (e2e/test/cli-first-run-smoke.test.ts).
//   3. `init --harness claude-desktop` into a temporary profile (HOME and USERPROFILE point at it):
//      the first run prints a one-time code, the second confirms it. On win32 the written entry must
//      start with `cmd /d /c npx` (not a bare `npx`) and set NoDefaultCurrentDirectoryInExePath=1;
//      on every system it passes --prefix and the registry options.
//   4. MCP over stdio: `mcp` answers an `initialize` request with its server info.
//   5. On win32 only, a launch check of the written entry: `init` into a second temporary profile
//      whose path has a space, then the entry's own command, arguments and environment are started
//      the way an AI app does (no shell), from a temporary folder holding its own `npx.cmd`. A
//      stand-in `npx.cmd` early on PATH records the arguments it gets and exits, so nothing is
//      fetched or installed. The check passes when the stand-in on PATH ran (not the one in the
//      folder) and got `--prefix` for that profile's AgentLink folder, space included, intact.
// Only temporary folders are touched. Nothing here prints a key, a link or a file's content.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';

function fail(reason) {
  console.error(`windows-smoke FAILED: ${reason}`);
  process.exit(1);
}

const installDir = process.argv[2];
if (installDir === undefined) fail('usage: windows-smoke.mjs <install dir>');
const win = process.platform === 'win32';
const pkgDir = join(installDir, 'node_modules', '@4thtech-io', 'agentlink');
const entryJs = join(pkgDir, 'dist', 'agentlink.js');
const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
const profile = mkdtempSync(join(tmpdir(), 'agentlink-smoke-'));

// No AI-app marker, and the profile as the home folder.
const env = { ...process.env, HOME: profile, USERPROFILE: profile };
for (const name of [
  'CLAUDECODE',
  'CLAUDE_CODE_ENTRYPOINT',
  'CODEX_SANDBOX',
  'CODEX_SANDBOX_NETWORK_DISABLED',
  'CODEX_THREAD_ID',
  'GEMINI_CLI',
  'OPENCODE',
  'OPENCODE_CLIENT',
  'CURSOR_AGENT',
  'ANTIGRAVITY_AGENT',
  'AI_AGENT',
]) {
  delete env[name];
}

/** Runs the CLI with no terminal; resolves { code, out } (stdout and stderr together). */
function run(args, timeoutMs = 60_000, runEnv = env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [entryJs, ...args], { env: runEnv, stdio: 'pipe' });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
    child.stdin.end('');
  });
}

try {
  // 1. version
  const v = await run(['--version']);
  if (v.code !== 0 || !v.out.includes(version)) fail(`--version did not print ${version}`);
  console.log(`ok  --version prints ${version}`);

  // 2. ui without a terminal
  const ui = await run(['ui']);
  if (!/own terminal/.test(ui.out)) fail('`ui` without a terminal did not give its fixed line');
  console.log('ok  ui answers its fixed line without a terminal');

  // 3. init into the temporary profile, in the two steps an AI-run command takes
  const first = await run(['init', '--harness', 'claude-desktop']);
  const code = /--confirm ([0-9a-f]{4}-[0-9a-f]{4})/.exec(first.out)?.[1];
  if (code === undefined) fail('init did not ask for its one-time code');
  const second = await run(['init', '--harness', 'claude-desktop', '--confirm', code]);
  if (second.code !== 0) fail(`init --confirm exited ${second.code}`);
  const configParts = win
    ? ['AppData', 'Roaming', 'Claude', 'claude_desktop_config.json']
    : process.platform === 'darwin'
      ? ['Library', 'Application Support', 'Claude', 'claude_desktop_config.json']
      : null;
  if (configParts !== null) {
    const config = JSON.parse(readFileSync(join(profile, ...configParts), 'utf8'));
    const entry = config?.mcpServers?.agentlink;
    const words = [entry?.command, ...(entry?.args ?? [])];
    // Windows: cmd.exe by its full path in the Windows folder, then `/d /c npx`, with
    // NoDefaultCurrentDirectoryInExePath=1 in the entry's env.
    const start = win ? words.slice(1, 4) : words.slice(0, 1);
    const wanted = win ? ['/d', '/c', 'npx'] : ['npx'];
    if (win && !/^[A-Za-z]:\\Windows\\System32\\cmd\.exe$/i.test(String(words[0]))) {
      fail('the claude-desktop entry does not start with cmd.exe by its full path');
    }
    if (wanted.some((w, i) => start[i] !== w)) {
      fail(`the claude-desktop entry does not start with "${wanted.join(' ')}"`);
    }
    if (win && entry?.env?.NoDefaultCurrentDirectoryInExePath !== '1') {
      fail('the claude-desktop entry does not set NoDefaultCurrentDirectoryInExePath=1');
    }
    // The temporary profile's path has no character cmd.exe reads specially: --prefix is kept.
    if (!words.includes(`--prefix=${join(profile, '.agentlink')}`)) {
      fail('the claude-desktop entry does not pass --prefix for the AgentLink folder');
    }
    for (const option of [
      '--registry=https://registry.npmjs.org/',
      '--@4thtech-io:registry=https://registry.npmjs.org/',
    ]) {
      if (!words.includes(option)) fail(`the claude-desktop entry does not pass ${option}`);
    }
    console.log(`ok  init wrote an entry that starts with "${wanted.join(' ')}"`);
  }

  // 4. MCP initialize over stdio
  const request = {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'windows-smoke', version: '0' },
    },
  };
  const answer = await new Promise((resolve) => {
    const child = spawn(process.execPath, [entryJs, 'mcp'], { env, stdio: 'pipe' });
    let buffer = '';
    const done = (value) => {
      clearTimeout(timer);
      child.kill();
      resolve(value);
    };
    const timer = setTimeout(() => done(undefined), 45_000);
    child.stdout.on('data', (d) => {
      buffer += d;
      for (const line of buffer.split('\n')) {
        try {
          const message = JSON.parse(line);
          if (message?.id === 1) return done(message);
        } catch {
          // an incomplete line: wait for more
        }
      }
    });
    child.on('close', () => done(undefined));
    child.stdin.write(`${JSON.stringify(request)}\n`);
  });
  if (answer?.result?.serverInfo === undefined) fail('mcp did not answer initialize');
  console.log('ok  mcp answers initialize over stdio');

  // 5. Windows: start the written entry through cmd.exe, home path with a space (see the header).
  if (win) await launchCheck();
} finally {
  rmSync(profile, { recursive: true, force: true });
}

async function launchCheck() {
  const scratch = mkdtempSync(join(tmpdir(), 'agentlink-launch-'));
  try {
    const spaced = join(scratch, 'smoke home');
    const shims = join(scratch, 'shims');
    const folder = join(scratch, 'open folder');
    for (const dir of [spaced, shims, folder]) mkdirSync(dir, { recursive: true });
    const spacedEnv = { ...env, HOME: spaced, USERPROFILE: spaced };
    const first = await run(['init', '--harness', 'claude-desktop'], 60_000, spacedEnv);
    const code = /--confirm ([0-9a-f]{4}-[0-9a-f]{4})/.exec(first.out)?.[1];
    if (code === undefined) fail('launch check: init did not ask for its one-time code');
    const second = await run(
      ['init', '--harness', 'claude-desktop', '--confirm', code],
      60_000,
      spacedEnv,
    );
    if (second.code !== 0) fail(`launch check: init --confirm exited ${second.code}`);
    const configPath = join(spaced, 'AppData', 'Roaming', 'Claude', 'claude_desktop_config.json');
    const entry = JSON.parse(readFileSync(configPath, 'utf8'))?.mcpServers?.agentlink;
    if (typeof entry?.command !== 'string' || !Array.isArray(entry?.args)) {
      fail('launch check: no claude-desktop entry was written');
    }
    // The stand-in on PATH prints a marker and its arguments; the one in the open folder a decoy.
    writeFileSync(
      join(shims, 'record.mjs'),
      "console.log('AGENTLINK_SMOKE_ARGS ' + JSON.stringify(process.argv.slice(2)));\n",
    );
    writeFileSync(
      join(shims, 'npx.cmd'),
      `@"${process.execPath}" "${join(shims, 'record.mjs')}" %*\r\n`,
    );
    writeFileSync(join(folder, 'npx.cmd'), '@echo AGENTLINK_SMOKE_DECOY\r\n');
    const launchEnv = { ...process.env, ...(entry.env ?? {}) };
    const pathKey = Object.keys(launchEnv).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    launchEnv[pathKey] = `${shims};${launchEnv[pathKey] ?? ''}`;
    const out = await new Promise((resolve) => {
      const child = spawn(entry.command, entry.args, {
        cwd: folder,
        env: launchEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        windowsHide: true,
      });
      let text = '';
      child.stdout.on('data', (d) => (text += d));
      child.stderr.on('data', (d) => (text += d));
      const timer = setTimeout(() => child.kill(), 30_000);
      child.on('error', () => {
        clearTimeout(timer);
        resolve('');
      });
      child.on('close', () => {
        clearTimeout(timer);
        resolve(text);
      });
    });
    if (out.includes('AGENTLINK_SMOKE_DECOY')) {
      fail('launch check: cmd.exe started the npx in the open folder, not the one on PATH');
    }
    const line = out.split(/\r?\n/).find((l) => l.startsWith('AGENTLINK_SMOKE_ARGS '));
    if (line === undefined) fail('launch check: the entry did not start npx through cmd.exe');
    const args = JSON.parse(line.slice('AGENTLINK_SMOKE_ARGS '.length));
    if (!args.includes(`--prefix=${join(spaced, '.agentlink')}`)) {
      fail('launch check: npx did not get --prefix for a home path with a space intact');
    }
    if (!args.includes('@4thtech-io/agentlink') || !args.includes('mcp')) {
      fail('launch check: npx did not get the package and `mcp`');
    }
    console.log('ok  the written entry starts npx through cmd.exe with a home path with a space');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
console.log('windows-smoke passed');
