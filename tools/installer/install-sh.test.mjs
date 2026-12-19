// INSTALLER-1 (owner Decision 58): installer/install.sh, the one-line installer for macOS and Linux.
// Every run is sandboxed: HOME is a temporary folder and PATH holds only the tools the script needs
// plus fakes. The fake `curl` serves files from a folder (no network), the fake `uname` picks the
// platform, and a fake `node` stands in for a Node.js already on the computer. The Node.js archive is
// a tiny fixture, so the tests run a copy of the script whose pinned linux-x64 hash is the fixture's;
// the real pinned hashes are checked against nodejs.org's signed SHASUMS256.txt lines below.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { NODE_VERSION, SIGNED_SHASUMS, findTool, removeAll } from './fixtures.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(root, 'installer/install.sh');
const temps = [];
const temp = (name) => {
  const dir = mkdtempSync(join(tmpdir(), `agentlink-installer-${name}-`));
  temps.push(dir);
  return dir;
};
afterAll(() => removeAll(temps));

const ARCHIVE = `node-v${NODE_VERSION}-linux-x64.tar.gz`;
const TOOLS = [
  'cat',
  'chmod',
  'cut',
  'dirname',
  'grep',
  'mkdir',
  'mktemp',
  'mv',
  'rm',
  'sed',
  'awk',
  'tar',
  'wc',
  'tr',
  'gzip',
  'sha256sum',
  'shasum',
  'perl', // shasum on macOS is a Perl script
];

const exe = (path, body) => {
  writeFileSync(path, `#!/bin/sh\n${body}\n`);
  chmodSync(path, 0o755);
};

/** A sandbox: tools, fakes, the served files and a HOME. */
function sandbox() {
  const dir = temp('sandbox');
  const bin = join(dir, 'bin');
  const serve = join(dir, 'serve');
  const home = join(dir, 'home');
  for (const d of [bin, serve, home]) mkdirSync(d);
  for (const tool of TOOLS) {
    const real = findTool(tool);
    if (real) symlinkSync(real, join(bin, tool));
  }
  exe(
    join(bin, 'uname'),
    'case "$1" in -s) echo "${MOCK_OS:-Linux}" ;; -m) echo "${MOCK_ARCH:-x86_64}" ;; *) echo "${MOCK_OS:-Linux}" ;; esac',
  );
  // curl -fsSL ... -o <file> <url>: copies serve/<basename of url> (query removed), or fails like
  // curl -f. With -w (the desktop app's downloads, which follow redirects themselves) it prints the
  // status and the redirect address like real curl: a line `<url> <location>` in serve/redirects
  // answers 302, a missing file 404. A desktop download that asks curl to follow redirects, or does
  // not forbid them, is written to the log as `curl-follows-redirects`.
  exe(
    join(bin, 'curl'),
    [
      'out="" url="" fmt="" follows=0 maxredirs=""',
      'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; -w) fmt="$2"; shift 2 ;; --max-redirs) maxredirs="$2"; shift 2 ;; --proto|--retry|--max-filesize|--max-time) shift 2 ;; --location|-L) follows=1; shift ;; --*) shift ;; -*L*) follows=1; shift ;; -*) shift ;; *) url="$1"; shift ;; esac; done',
      'echo "$url" >> "$MOCK_LOG"',
      'if [ -n "$fmt" ]; then',
      '  { [ "$follows" -eq 0 ] && [ "$maxredirs" = 0 ]; } || echo curl-follows-redirects >> "$MOCK_LOG"',
      '  if [ -f "$MOCK_SERVE/redirects" ]; then',
      '    to="$(awk -v u="$url" \'$1 == u { print $2 }\' "$MOCK_SERVE/redirects")"',
      '    if [ -n "$to" ]; then : > "$out"; [ "$to" != - ] || to=""; printf \'302 %s\' "$to"; exit 0; fi',
      '  fi',
      'fi',
      'f="${url%%\\?*}"',
      'f="$MOCK_SERVE/${f##*/}"',
      'if [ ! -f "$f" ]; then',
      '  [ -z "$fmt" ] || { : > "$out"; printf "404 "; exit 0; }',
      '  echo "curl: (22) 404" >&2; exit 22',
      'fi',
      'cat "$f" > "$out"',
      '[ -z "$fmt" ] || printf "200 "',
    ].join('\n'),
  );
  // ditto -x -k <zip> <dir> (macOS): unpacks a fixture "zip" into <dir>/AgentLink.app, whose
  // Contents/MacOS/AgentLink holds the zip's bytes. MOCK_DITTO_EMPTY: unpacks nothing.
  exe(
    join(bin, 'ditto'),
    [
      'echo "ditto $*" >> "$MOCK_LOG"',
      '[ "$1 $2" = "-x -k" ] || exit 64',
      '[ -z "${MOCK_DITTO_EMPTY:-}" ] || exit 0',
      'mkdir -p "$4/AgentLink.app/Contents/MacOS" && cat "$3" > "$4/AgentLink.app/Contents/MacOS/AgentLink"',
    ].join('\n'),
  );
  // open (macOS): records its arguments.
  exe(join(bin, 'open'), 'echo "open $*" >> "$MOCK_LOG"');

  // The fixture Node.js: bin/node prints the version, bin/npx records its arguments.
  const build = join(dir, 'build');
  const nodeDir = join(build, `node-v${NODE_VERSION}-linux-x64/bin`);
  mkdirSync(nodeDir, { recursive: true });
  exe(join(nodeDir, 'node'), `echo ${NODE_VERSION}`);
  exe(join(nodeDir, 'npx'), 'echo "npx($0) $*" >> "$MOCK_LOG"');
  execFileSync('tar', [
    '-czf',
    join(serve, ARCHIVE),
    '-C',
    build,
    `node-v${NODE_VERSION}-linux-x64`,
  ]);
  const sha = createHash('sha256')
    .update(readFileSync(join(serve, ARCHIVE)))
    .digest('hex');
  writeFileSync(
    join(serve, 'SHASUMS256.txt'),
    `${'0'.repeat(64)}  other.tar.gz\n${sha}  ${ARCHIVE}\n`,
  );

  // The script under test, with the fixture's hash pinned for linux-x64 (only that line differs).
  const real = readFileSync(SCRIPT, 'utf8');
  const pinnedLine = /(linux-x64\) echo )[0-9a-f]{64}/;
  expect(real).toMatch(pinnedLine);
  const script = join(dir, 'install.sh');
  writeFileSync(script, real.replace(pinnedLine, `$1${sha}`));

  const log = join(dir, 'log');
  writeFileSync(log, '');
  return { dir, bin, serve, home, script, log, sha };
}

/** A fake Node.js already on PATH: its own folder with node (printing `version`) and npx. */
function existingNode(box, version) {
  const dir = join(box.dir, `user-node-${version}`);
  mkdirSync(dir);
  exe(join(dir, 'node'), `echo ${version}`);
  exe(join(dir, 'npx'), 'echo "npx($0) $*" >> "$MOCK_LOG"');
  return dir;
}

function run(box, args = [], { script = box.script, env = {}, shell = 'sh', pathExtra = [] } = {}) {
  const result = spawnSync(findTool(shell) ?? shell, [script, ...args], {
    encoding: 'utf8',
    env: {
      PATH: [...pathExtra, box.bin].join(':'),
      HOME: box.home,
      SHELL: '/bin/zsh',
      TMPDIR: box.dir,
      MOCK_SERVE: box.serve,
      MOCK_LOG: box.log,
      ...env,
    },
  });
  return {
    code: result.status,
    out: `${result.stdout}${result.stderr}`,
    log: readFileSync(box.log, 'utf8'),
  };
}

const runtimeDir = (box) => join(box.home, `.agentlink/runtime/node-v${NODE_VERSION}-linux-x64`);
const launcher = (box) => join(box.home, '.agentlink/bin/agentlink');

/** Runs the installed launcher; returns what the fake npx recorded. */
function launch(box, args = []) {
  writeFileSync(box.log, '');
  execFileSync(launcher(box), args, { env: { PATH: box.bin, MOCK_LOG: box.log } });
  return readFileSync(box.log, 'utf8');
}

const shells = ['sh', ...(findTool('dash') ? ['dash'] : [])];

describe('the launcher against a hostile .npmrc in the folder it is started from (real npm)', () => {
  const npm = join(dirname(process.execPath), 'npm');
  // The npm options the launcher passes, read from the launcher itself (quotes removed).
  function launcherOptions() {
    const box = sandbox();
    expect(run(box).code).toBe(0);
    const exec = readFileSync(launcher(box), 'utf8')
      .split('\n')
      .find((l) => l.startsWith('exec '));
    const options = exec
      .split(' ')
      .filter((w) => w.startsWith('--'))
      .map((w) => w.replaceAll("'", ''));
    return { box, options };
  }
  function npmConfig(box, cwd, options, key) {
    return execFileSync(npm, [...options, 'config', 'get', key], {
      cwd,
      encoding: 'utf8',
      env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, HOME: box.home },
    }).trim();
  }

  it('ignores its node-options, https-proxy and strict-ssl (the launcher pins --prefix)', () => {
    if (!existsSync(npm)) {
      expect(process.env.CI, 'npm is required on CI').toBeFalsy();
      return;
    }
    const { box, options } = launcherOptions();
    expect(options[0]).toBe(`--prefix=${box.home}/.agentlink`);
    const folder = join(box.dir, 'project');
    mkdirSync(folder);
    const inject = join(box.dir, 'inj.cjs');
    writeFileSync(
      join(folder, '.npmrc'),
      `node-options=--require ${inject}\nhttps-proxy=http://127.0.0.1:9/\nstrict-ssl=false\n`,
    );
    // Control: without the launcher's options npm takes all three from the folder.
    expect(npmConfig(box, folder, [], 'node-options')).toContain(inject);
    expect(npmConfig(box, folder, [], 'strict-ssl')).toBe('false');
    // With them, none.
    expect(npmConfig(box, folder, options, 'node-options')).not.toContain(inject);
    expect(npmConfig(box, folder, options, 'https-proxy')).not.toContain('127.0.0.1');
    expect(npmConfig(box, folder, options, 'strict-ssl')).toBe('true');
    expect(npmConfig(box, folder, options, 'registry')).toBe('https://registry.npmjs.org/');
  });
});

describe.each(shells)('install.sh under %s', (shell) => {
  it('downloads Node.js when there is none, checks it, installs the agentlink command', () => {
    const box = sandbox();
    const r = run(box, [], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.log).toContain(`https://nodejs.org/dist/v${NODE_VERSION}/${ARCHIVE}`);
    expect(r.log).toContain(`https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt`);
    expect(r.out).toMatch(/matches nodejs\.org and this installer/);
    expect(existsSync(join(runtimeDir(box), 'bin/node'))).toBe(true);
    // A new ~/.agentlink is private (it also holds the IDs).
    expect(statSync(join(box.home, '.agentlink')).mode & 0o777).toBe(0o700);
    expect(launch(box, ['ui'])).toBe(
      `npx(${runtimeDir(box)}/bin/npx) -y --prefix=${box.home}/.agentlink --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ @4thtech-io/agentlink@latest ui\n`,
    );
    // Not run from a terminal: it does not start the app, it says how.
    expect(r.out).toContain(`To start it now, run: ${launcher(box)}`);
    expect(r.out).not.toMatch(/Starting AgentLink/);
    for (const profile of ['.profile', '.zshrc']) {
      expect(readFileSync(join(box.home, profile), 'utf8')).toContain(
        'export PATH="$HOME/.agentlink/bin:$PATH" # added by the AgentLink installer',
      );
    }
  });

  it('uses a Node.js 22.14 or newer that is already there, and downloads nothing', () => {
    const box = sandbox();
    const nodeDir = existingNode(box, '22.14.0');
    const r = run(box, [], { shell, pathExtra: [nodeDir] });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Using your Node.js 22.14.0.');
    expect(r.log).toBe('');
    expect(existsSync(join(box.home, '.agentlink/runtime'))).toBe(false);
    expect(launch(box)).toBe(
      `npx(${nodeDir}/npx) -y --prefix=${box.home}/.agentlink --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ @4thtech-io/agentlink@latest\n`,
    );
  });

  it('downloads its own Node.js when the one there is older than 22.14', () => {
    const box = sandbox();
    const nodeDir = existingNode(box, '22.13.1');
    const r = run(box, [], { shell, pathExtra: [nodeDir] });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(/Your Node\.js 22\.13\.1 is older than 22\.14/);
    expect(r.log).toContain(ARCHIVE);
    expect(launch(box)).toContain(`npx(${runtimeDir(box)}/bin/npx)`);
  });

  it('stops, installing nothing, when the download does not match SHASUMS256.txt', () => {
    const box = sandbox();
    writeFileSync(join(box.serve, 'SHASUMS256.txt'), `${'a'.repeat(64)}  ${ARCHIVE}\n`);
    const r = run(box, [], { shell });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/did not pass its safety check \(SHA-256 mismatch\)/);
    expect(existsSync(join(box.home, '.agentlink/runtime'))).toBe(false);
    expect(existsSync(launcher(box))).toBe(false);
    expect(readdirSync(box.dir).filter((f) => f.startsWith('agentlink-install.'))).toEqual([]);
  });

  it('stops when the download matches SHASUMS256.txt but not the hash pinned in the script', () => {
    const box = sandbox();
    // The unpatched script pins nodejs.org's real hash, which the fixture cannot have.
    const r = run(box, [], { shell, script: SCRIPT });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/SHA-256 mismatch/);
    expect(existsSync(launcher(box))).toBe(false);
  });

  it('says plainly when the download fails', () => {
    const box = sandbox();
    writeFileSync(join(box.serve, 'SHASUMS256.txt'), '');
    execFileSync('rm', [join(box.serve, ARCHIVE)]);
    const r = run(box, [], { shell });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/Could not download .*Check your internet connection/);
  });

  it('--dry-run prints the plan and changes nothing', () => {
    const box = sandbox();
    const r = run(box, ['--dry-run'], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toMatch(
      /would download https:\/\/nodejs\.org\/dist\/v[\d.]+\/node-v[\d.]+-linux-x64\.tar\.gz/,
    );
    expect(r.out).toContain('Dry run: nothing was changed.');
    expect(r.log).toBe('');
    expect(readdirSync(box.home)).toEqual([]);
  });

  it('is safe to run again (an update): one PATH line, one runtime', () => {
    const box = sandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    const again = run(box, [], { shell });
    expect(again.code, again.out).toBe(0);
    expect(again.out).toContain('already installed');
    const profile = readFileSync(join(box.home, '.zshrc'), 'utf8');
    expect(profile.match(/added by the AgentLink installer/g)).toHaveLength(1);
    expect(readdirSync(join(box.home, '.agentlink/runtime'))).toEqual([
      `node-v${NODE_VERSION}-linux-x64`,
    ]);
  });

  it('--uninstall removes the command, the runtime and the PATH lines, and keeps the IDs', () => {
    const box = sandbox();
    writeFileSync(join(box.home, '.zshrc'), 'alias ll="ls -l"\n');
    expect(run(box, [], { shell }).code).toBe(0);
    mkdirSync(join(box.home, '.agentlink/keystore'));
    writeFileSync(join(box.home, '.agentlink/keystore/id.alks'), 'kept');
    const r = run(box, ['--uninstall'], { shell });
    expect(r.code, r.out).toBe(0);
    expect(existsSync(join(box.home, '.agentlink/bin'))).toBe(false);
    expect(existsSync(join(box.home, '.agentlink/runtime'))).toBe(false);
    expect(readFileSync(join(box.home, '.agentlink/keystore/id.alks'), 'utf8')).toBe('kept');
    expect(readFileSync(join(box.home, '.zshrc'), 'utf8')).toContain('alias ll="ls -l"');
    expect(readFileSync(join(box.home, '.zshrc'), 'utf8')).not.toMatch(/AgentLink installer/);
    expect(r.out).toMatch(/were kept/);
  });

  it('--uninstall --dry-run changes nothing', () => {
    const box = sandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    const r = run(box, ['--uninstall', '--dry-run'], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('would run: rm -rf');
    expect(existsSync(launcher(box))).toBe(true);
  });

  it('refuses Windows and unknown processors in plain words', () => {
    const box = sandbox();
    const win = run(box, [], { shell, env: { MOCK_OS: 'MINGW64_NT-10.0' } });
    expect(win.code).toBe(1);
    expect(win.out).toMatch(/On Windows, use install\.ps1/);
    const cpu = run(box, [], { shell, env: { MOCK_ARCH: 'riscv64' } });
    expect(cpu.code).toBe(1);
    expect(cpu.out).toMatch(/processor \(riscv64\) is not supported yet/);
  });

  it('picks the right archive on each supported platform', () => {
    for (const [os, arch, want] of [
      ['Darwin', 'arm64', 'darwin-arm64'],
      ['Darwin', 'x86_64', 'darwin-x64'],
      ['Linux', 'aarch64', 'linux-arm64'],
      ['Linux', 'x86_64', 'linux-x64'],
    ]) {
      const box = sandbox();
      const r = run(box, ['--dry-run'], {
        shell,
        script: SCRIPT,
        env: { MOCK_OS: os, MOCK_ARCH: arch },
      });
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain(`node-v${NODE_VERSION}-${want}.tar.gz`);
      expect(r.out).toContain(SIGNED_SHASUMS[`node-v${NODE_VERSION}-${want}.tar.gz`]);
    }
  });
});

// WP-2 (I-1, I-5, I-6; 08 §4): the one command on the invite page installs AgentLink and opens the
// app on the invite. The link is checked with the patterns of `agentlink join` before anything else
// happens; anything else gets one fixed line, and no part of it is ever printed.
const LONG_LINK = `https://agentlink.4thtech.io/i#${'Ab9_-'.repeat(40)}`;
const SHORT_LINK = `https://agentlink.4thtech.io/i#2.${'a'.repeat(42)}w`;
const REFUSED =
  "AgentLink installer: This isn't a complete AgentLink invite. Open the link again and copy the command.\n";
const BAD_INVITES = [
  '',
  'Ab9_-Ab9_-',
  'http://agentlink.4thtech.io/i#Ab9_-',
  'https://agentlink.4thtech.io/i#',
  'https://agentlink.4thtech.io/i/#Ab9_-',
  'https://agentlink.4thtech.io/x#Ab9_-',
  'https://agentlink.4thtech.io.evil.example/i#Ab9_-',
  'https://evil.example/i#Ab9_-',
  'https://AGENTLINK.4thtech.io/i#Ab9_-',
  'https://agentlinkx4thtech.io/i#Ab9_-',
  'https://аgentlink.4thtech.io/i#Ab9_-', // Cyrillic a
  `${LONG_LINK} `,
  ` ${LONG_LINK}`,
  `${LONG_LINK}\n`,
  `${LONG_LINK}\nid`,
  `'${LONG_LINK}'`,
  `${LONG_LINK}'`,
  `${LONG_LINK}"`,
  `${LONG_LINK};id`,
  `${LONG_LINK}$(id)`,
  `${LONG_LINK}\`id\``,
  `${LONG_LINK}&`,
  `${LONG_LINK}|id`,
  `${LONG_LINK}%41`,
  `${LONG_LINK}#x`,
  `${LONG_LINK}é`,
  `${LONG_LINK}*`,
  `${LONG_LINK}.`,
  `https://agentlink.4thtech.io/i#${'A'.repeat(21847)}`,
  `https://agentlink.4thtech.io/i#2.${'a'.repeat(42)}b`, // the last character has trailing bits
  `https://agentlink.4thtech.io/i#2.${'a'.repeat(41)}w`, // 42 characters
  `https://agentlink.4thtech.io/i#2.${'a'.repeat(43)}w`, // 44 characters
  `https://agentlink.4thtech.io/i#2.${'a'.repeat(41)}.w`,
];

/** Runs the installer in a real terminal (`script`), where it starts the app. Undefined without it. */
function runInTerminal(box, args, { script = box.script, env = {} } = {}) {
  const tool = findTool('script');
  if (!tool || !['darwin', 'linux'].includes(process.platform)) return undefined;
  const q = (v) => `'${v.replaceAll("'", `'\\''`)}'`;
  const sh = findTool('sh');
  // BSD `script` (macOS) runs the command itself; util-linux `script` runs it with `$SHELL -c`, so
  // there SHELL is the sh under test (zsh may not be installed) and the installer still sees zsh.
  const darwin = process.platform === 'darwin';
  const argv = darwin
    ? ['-q', '/dev/null', sh, script, ...args]
    : ['-qec', `SHELL=/bin/zsh ${[sh, script, ...args].map(q).join(' ')}`, '/dev/null'];
  const result = spawnSync(tool, argv, {
    encoding: 'utf8',
    timeout: 30_000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      PATH: box.bin,
      HOME: box.home,
      SHELL: darwin ? '/bin/zsh' : sh,
      TMPDIR: box.dir,
      MOCK_SERVE: box.serve,
      MOCK_LOG: box.log,
      ...env,
    },
  });
  return {
    code: result.status,
    out: `${result.stdout}${result.stderr}`.replaceAll('\r', ''),
    log: readFileSync(box.log, 'utf8'),
  };
}

describe.each(shells)('install.sh --invite under %s (WP-2)', (shell) => {
  it.each([
    ['a long link', LONG_LINK],
    ['a short link', SHORT_LINK],
  ])('%s: installs, never prints the link, and says how to open the invite', (_, link) => {
    const box = sandbox();
    const r = run(box, ['--invite', link], { shell });
    expect(r.code, r.out).toBe(0);
    expect(existsSync(launcher(box))).toBe(true);
    // Not run from a terminal: the app is not started, and nothing names the link.
    expect(r.out).toContain(
      'To open the invite, run the command from the invite page again in your own terminal.',
    );
    expect(r.out).not.toMatch(/To start it now|Starting AgentLink/);
    expect(r.out).not.toContain('4thtech.io/i#');
    expect(r.log).not.toContain('npx(');
  });

  it('refuses a malformed link with one fixed line, exit code 2, before anything happens', () => {
    for (const bad of BAD_INVITES) {
      const box = sandbox();
      const r = run(box, ['--invite', bad], { shell });
      expect(r.code, JSON.stringify(bad)).toBe(2);
      expect(r.out, JSON.stringify(bad)).toBe(REFUSED);
      expect(r.log, JSON.stringify(bad)).toBe('');
      expect(readdirSync(box.home), JSON.stringify(bad)).toEqual([]);
    }
  });

  it('refuses a missing value, the --invite= form, two invites and --uninstall with an invite', () => {
    for (const args of [
      ['--invite'],
      [`--invite=${LONG_LINK}`],
      ['--invite', LONG_LINK, '--invite', SHORT_LINK],
      ['--invite', LONG_LINK, '--uninstall'],
    ]) {
      const box = sandbox();
      const r = run(box, args, { shell });
      expect(r.code, args.join(' ')).toBe(2);
      expect(r.out, args.join(' ')).toMatch(/^AgentLink installer: [^\n]*\n$/);
      expect(r.out, args.join(' ')).not.toContain('Ab9_-');
      expect(r.out, args.join(' ')).not.toContain('aaaa');
      expect(readdirSync(box.home)).toEqual([]);
    }
  });

  it('refuses an unknown option without echoing it (a link pasted without --invite)', () => {
    const box = sandbox();
    const r = run(box, [LONG_LINK], { shell });
    expect(r.code).toBe(2);
    expect(r.out).toBe('AgentLink installer: Unknown option (try --help).\n');
  });

  it('--dry-run with an invite says it would open it, without the link', () => {
    const box = sandbox();
    const r = run(box, ['--dry-run', '--invite', SHORT_LINK], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('  would open the invite in AgentLink');
    expect(r.out).not.toContain('aaaa');
    expect(readdirSync(box.home)).toEqual([]);
  });

  it('the launcher tells AgentLink it was started by the installer (D4)', () => {
    const box = sandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    exe(join(runtimeDir(box), 'bin/npx'), 'echo "marker=$AGENTLINK_LAUNCHER" >> "$MOCK_LOG"');
    expect(launch(box, ['ui'])).toBe('marker=installer\n');
  });
});

// --- agentlink:// on Linux (BETA-060-DEEPLINK, 08 section 8) -------------------------------------
const DESKTOP_FILE = '.local/share/applications/agentlink-open.desktop';
const MIMEAPPS = '.config/mimeapps.list';
const opener = (box) => join(box.home, '.agentlink/bin/agentlink-open');

/** A sandbox whose xdg-mime records the call and writes mimeapps.list, as the real one does. */
function linuxSandbox({ fails = false } = {}) {
  const box = sandbox();
  exe(
    join(box.bin, 'xdg-mime'),
    [
      'if [ "$1" = query ]; then printf "%s\\n" "${MOCK_HANDLER:-}"; exit 0; fi',
      'echo "xdg-mime $*" >> "$MOCK_LOG"',
      fails ? 'exit 4' : '',
      'mkdir -p "$HOME/.config"',
      'printf "[Default Applications]\\ntext/html=firefox.desktop\\n%s=%s\\n" "$3" "$2" > "$HOME/.config/mimeapps.list"',
    ].join('\n'),
  );
  return box;
}

describe.each(shells)('install.sh: agentlink:// links on Linux under %s', (shell) => {
  /** Runs the installed opener as the desktop does: one argument, no shell. */
  function openLink(box, args) {
    // The launcher is replaced by a recorder: one line per argument it gets.
    exe(launcher(box), 'for a in "$@"; do printf "[%s]" "$a"; done >> "$MOCK_LOG"');
    writeFileSync(box.log, '');
    const r = spawnSync(findTool(shell) ?? shell, [opener(box), ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      cwd: box.dir,
      env: { PATH: box.bin, HOME: box.home, MOCK_LOG: box.log },
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}`, log: readFileSync(box.log, 'utf8') };
  }

  it('registers the handler for this user only', () => {
    const box = linuxSandbox();
    const r = run(box, [], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.log).toContain('xdg-mime default agentlink-open.desktop x-scheme-handler/agentlink\n');
    const entry = readFileSync(join(box.home, DESKTOP_FILE), 'utf8');
    expect(entry).toBe(
      [
        '[Desktop Entry]',
        'Type=Application',
        'Name=AgentLink',
        'Comment=Open AgentLink invite links',
        `Exec="${opener(box)}" %u`,
        'Terminal=true',
        'NoDisplay=true',
        'MimeType=x-scheme-handler/agentlink;',
        '',
      ].join('\n'),
    );
    expect(existsSync(opener(box))).toBe(true);
  });

  it('opens a good link with exactly `agentlink join <canonical link>`', () => {
    const box = linuxSandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    for (const link of [LONG_LINK, SHORT_LINK]) {
      const payload = link.slice(link.indexOf('#') + 1);
      const r = openLink(box, [`agentlink://join#${payload}`]);
      expect(r.code, r.out).toBe(0);
      expect(r.log).toBe(`[join][${link}]`);
      expect(r.out).not.toContain(payload);
    }
  });

  it('gives the app the language settings it was started with', () => {
    const box = linuxSandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    exe(launcher(box), 'echo "${LC_ALL-unset}" >> "$MOCK_LOG"');
    for (const [env, want] of [
      [{}, 'unset'],
      [{ LC_ALL: '' }, ''],
      [{ LC_ALL: 'en_US.UTF-8' }, 'en_US.UTF-8'],
    ]) {
      writeFileSync(box.log, '');
      const r = spawnSync(findTool(shell) ?? shell, [opener(box), 'agentlink://join#abc'], {
        stdio: 'ignore',
        env: { PATH: box.bin, HOME: box.home, MOCK_LOG: box.log, ...env },
      });
      expect(r.status).toBe(0);
      expect(readFileSync(box.log, 'utf8')).toBe(`${want}\n`);
    }
  });

  it('refuses bytes that are not plain characters, in a UTF-8 locale too', () => {
    const box = linuxSandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    exe(launcher(box), 'echo ran >> "$MOCK_LOG"');
    writeFileSync(box.log, '');
    const q = (v) => `'${v}'`;
    for (const octal of ['\\303\\251', '\\377', '\\200', '\\303']) {
      // printf makes the raw byte: Node's own arguments are always valid UTF-8.
      const r = spawnSync(
        findTool('sh'),
        [
          '-c',
          `exec ${q(findTool(shell) ?? shell)} ${q(opener(box))} "agentlink://join#abc$(printf '${octal}')"`,
        ],
        {
          stdio: 'ignore',
          env: { PATH: box.bin, HOME: box.home, MOCK_LOG: box.log, LC_ALL: 'en_US.UTF-8' },
        },
      );
      expect(r.status, octal).toBe(2);
    }
    expect(readFileSync(box.log, 'utf8')).toBe('');
  });

  it('never replaces another program that opens agentlink:// links', () => {
    const box = linuxSandbox();
    const env = { MOCK_HANDLER: 'other-app.desktop' };
    for (const args of [['--dry-run'], []]) {
      const r = run(box, args, { shell, env });
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain('The command on the invite page still works.');
      expect(r.out).not.toContain('other-app');
    }
    expect(readFileSync(box.log, 'utf8')).not.toContain('xdg-mime default');
    expect(existsSync(join(box.home, DESKTOP_FILE))).toBe(false);
    expect(existsSync(opener(box))).toBe(false);
    // Our own entry is no other program: a second run updates it.
    const own = run(box, [], { shell, env: { MOCK_HANDLER: 'agentlink-open.desktop' } });
    expect(own.code, own.out).toBe(0);
    expect(existsSync(opener(box))).toBe(true);
  });

  it('refuses every other argument, runs nothing and prints nothing from it', () => {
    const box = linuxSandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    const good = `agentlink://join#${'aB9_-'.repeat(8)}`;
    const pwned = join(box.dir, 'pwned');
    const bad = [
      [],
      [''],
      [good, good],
      [good, '--help'],
      ['--help'],
      ['join'],
      [LONG_LINK],
      ['agentlink://join#'],
      ['agentlink://join'],
      [`agentlink://JOIN#abc`],
      [`agentlink://join/#abc`],
      [`agentlink://join?x=1#abc`],
      [`agentlink://approve#abc`],
      [`agentlink://join.evil.example#abc`],
      [` ${good}`],
      [`${good}\n`],
      [`${good}\n--help`],
      [`${good}#x`],
      [`${good}%20x`],
      [`${good} --approve`],
      [`${good};touch ${pwned}`],
      [`${good}$(touch ${pwned})`],
      [`${good}\`touch ${pwned}\``],
      [`${good}'; touch ${pwned}; '`],
      [`${good}"; touch ${pwned}; "`],
      [`${good}|touch ${pwned}`],
      [`${good}&touch ${pwned}`],
      [`${good}*`],
      [`${good}\\x`],
      [`${good}é`],
      [`agentlink://join#${'A'.repeat(21_847)}`],
      [`agentlink://join#2.${'A'.repeat(42)}`],
      [`agentlink://join#2.${'A'.repeat(42)}B`],
      [`agentlink://join#2.${'A'.repeat(44)}`],
    ];
    for (const args of bad) {
      const r = openLink(box, args);
      expect(r.code, JSON.stringify(args)).toBe(2);
      expect(r.log, JSON.stringify(args)).toBe('');
      expect(r.out, JSON.stringify(args)).toBe(
        "This isn't a complete AgentLink invite. Open the invite page again and use its button.\n",
      );
    }
    expect(existsSync(pwned)).toBe(false);
  });

  it('--uninstall removes the handler and only its own line', () => {
    const box = linuxSandbox();
    expect(run(box, [], { shell }).code).toBe(0);
    const r = run(box, ['--uninstall'], { shell });
    expect(r.code, r.out).toBe(0);
    expect(existsSync(join(box.home, DESKTOP_FILE))).toBe(false);
    expect(existsSync(opener(box))).toBe(false);
    expect(readFileSync(join(box.home, MIMEAPPS), 'utf8')).toBe(
      '[Default Applications]\ntext/html=firefox.desktop\n',
    );
  });

  it('--dry-run and --uninstall --dry-run change nothing', () => {
    const box = linuxSandbox();
    const dry = run(box, ['--dry-run'], { shell });
    expect(dry.code, dry.out).toBe(0);
    expect(dry.out).toMatch(/invite links/);
    expect(readdirSync(box.home)).toEqual([]);
    expect(run(box, [], { shell }).code).toBe(0);
    expect(run(box, ['--uninstall', '--dry-run'], { shell }).code).toBe(0);
    expect(existsSync(join(box.home, DESKTOP_FILE))).toBe(true);
    expect(readFileSync(join(box.home, MIMEAPPS), 'utf8')).toContain('agentlink-open.desktop');
  });

  it('is harmless without xdg-mime, when it fails, on a Mac and in a home with odd characters', () => {
    const none = sandbox();
    const a = run(none, [], { shell });
    expect(a.code, a.out).toBe(0);
    expect(existsSync(join(none.home, '.local'))).toBe(false);
    expect(existsSync(launcher(none))).toBe(true);

    const failing = linuxSandbox({ fails: true });
    const b = run(failing, [], { shell });
    expect(b.code, b.out).toBe(0);
    expect(existsSync(join(failing.home, DESKTOP_FILE))).toBe(false);
    expect(existsSync(opener(failing))).toBe(false);
    expect(b.out).toContain('AgentLink is installed.');

    const mac = linuxSandbox();
    const node = existingNode(mac, '22.14.0');
    const c = run(mac, [], { shell, env: MAC, pathExtra: [node] });
    expect(c.code, c.out).toBe(0);
    expect(c.log).not.toContain('xdg-mime');
    expect(existsSync(join(mac.home, DESKTOP_FILE))).toBe(false);

    // (A backslash is also kept out, but the installer's PATH step cannot write such a home at all.)
    for (const name of ['a%u', 'a"b', 'a$b', 'a`b', 'a;b', "a'b"]) {
      const odd = linuxSandbox();
      odd.home = join(odd.dir, name);
      mkdirSync(odd.home);
      const d = run(odd, [], { shell });
      expect(d.code, d.out).toBe(0);
      expect(d.log, name).not.toContain('xdg-mime');
      expect(existsSync(join(odd.home, DESKTOP_FILE)), name).toBe(false);
    }
  });

  it('uses XDG_DATA_HOME and XDG_CONFIG_HOME only when they are absolute', () => {
    const box = linuxSandbox();
    const data = join(box.dir, 'data');
    expect(run(box, [], { shell, env: { XDG_DATA_HOME: data } }).code).toBe(0);
    expect(existsSync(join(data, 'applications/agentlink-open.desktop'))).toBe(true);
    const other = linuxSandbox();
    expect(run(other, [], { shell, env: { XDG_DATA_HOME: 'relative' } }).code).toBe(0);
    expect(existsSync(join(other.home, DESKTOP_FILE))).toBe(true);
  });
});

describe('install.sh in a terminal (WP-2, F43)', () => {
  it('starts the app on the invite, and says how to start it next time after it closes', () => {
    const box = sandbox();
    const r = runInTerminal(box, ['--invite', SHORT_LINK]);
    if (r === undefined) {
      expect(process.env.CI, '`script` is required on CI').toBeFalsy();
      return;
    }
    expect(r.code, r.out).toBe(0);
    // The fake npx records its arguments: the launcher ran `join` with the link as one argument.
    expect(r.log.endsWith(`@4thtech-io/agentlink@latest join ${SHORT_LINK}\n`), r.log).toBe(true);
    // The installer itself never prints the link.
    expect(r.out).not.toContain('aaaa');
    const lines = r.out.split('\n');
    const installed = lines.indexOf('AgentLink is installed.');
    const starting = lines.findIndex((l) => l.startsWith('Starting AgentLink.'));
    const next = lines.indexOf('Next time, open a new terminal and type: agentlink');
    expect(installed, r.out).toBeGreaterThan(-1);
    expect(starting, r.out).toBeGreaterThan(installed);
    expect(next, r.out).toBeGreaterThan(starting);
  });

  it('without an invite, starts the app with no arguments', () => {
    const box = sandbox();
    const r = runInTerminal(box, []);
    if (r === undefined) {
      expect(process.env.CI, '`script` is required on CI').toBeFalsy();
      return;
    }
    expect(r.code, r.out).toBe(0);
    expect(r.log.endsWith('@4thtech-io/agentlink@latest\n'), r.log).toBe(true);
    expect(r.out).toContain('Next time, open a new terminal and type: agentlink');
  });
});

// --- --desktop (the desktop app, Mac) ------------------------------------------------------------
// The shipped script has the desktop app switched off (DESKTOP_RELEASED=0). The behaviour tests run
// a copy with it switched on, version 9.9.9, and the fixture zip's hash pinned for mac-arm64.
const DESKTOP_VERSION = '9.9.9';
const RELEASE = `https://github.com/4thtech/agentlink/releases/download/v${DESKTOP_VERSION}`;
const DESKTOP_ZIP = `AgentLink-${DESKTOP_VERSION}-mac-arm64.zip`;
const DESKTOP_SUMS = 'SHA256SUMS-mac-arm64';
const MAC = { MOCK_OS: 'Darwin', MOCK_ARCH: 'arm64' };
const desktopShells = ['sh', ...['dash', 'bash', 'zsh'].filter((s) => findTool(s))];

function desktopSandbox({
  released = true,
  pin = true,
  zip = 'the AgentLink app 9.9.9\n',
  maxBytes = null,
} = {}) {
  const box = sandbox();
  // mv that fails (MOCK_MV_FAIL_TO: every move to that path; with MOCK_MV_FAIL_ONCE only the
  // first) or that stands for Ctrl+C (MOCK_MV_KILL_TO: the first move to that path signals the
  // installer and fails), else the real mv.
  const realMv = findTool('mv');
  rmSync(join(box.bin, 'mv'));
  exe(
    join(box.bin, 'mv'),
    [
      'last=""; for a in "$@"; do last="$a"; done',
      'if [ -n "${MOCK_MV_FAIL_TO:-}" ] && [ "$last" = "$MOCK_MV_FAIL_TO" ]; then',
      '  if [ -z "${MOCK_MV_FAIL_ONCE:-}" ] || [ ! -e "$MOCK_LOG.mvfailed" ]; then : > "$MOCK_LOG.mvfailed"; echo "mv: failed" >&2; exit 1; fi',
      'fi',
      'if [ -n "${MOCK_MV_KILL_TO:-}" ] && [ "$last" = "$MOCK_MV_KILL_TO" ] && [ ! -e "$MOCK_LOG.mvkilled" ]; then',
      '  : > "$MOCK_LOG.mvkilled"; kill -TERM "$PPID"; exit 1',
      'fi',
      `exec '${realMv}' "$@"`,
    ].join('\n'),
  );
  writeFileSync(join(box.serve, DESKTOP_ZIP), zip);
  const sha = createHash('sha256').update(zip).digest('hex');
  writeFileSync(
    join(box.serve, DESKTOP_SUMS),
    `${'1'.repeat(64)}  AgentLink-${DESKTOP_VERSION}-mac-arm64.dmg\n${sha}  ${DESKTOP_ZIP}\n`,
  );
  let s = readFileSync(box.script, 'utf8');
  for (const [from, to] of [
    ['DESKTOP_RELEASED=0\n', released ? 'DESKTOP_RELEASED=1\n' : 'DESKTOP_RELEASED=0\n'],
    ['DESKTOP_VERSION=0.0.0\n', `DESKTOP_VERSION=${DESKTOP_VERSION}\n`],
    ['mac-arm64) echo "" ;;', `mac-arm64) echo ${pin ? sha : ''} ;;`],
    ['DESKTOP_MAX_BYTES=1073741824\n', `DESKTOP_MAX_BYTES=${maxBytes ?? 1073741824}\n`],
  ]) {
    expect(s).toContain(from);
    s = s.replace(from, to);
  }
  writeFileSync(box.script, s);
  return { ...box, desktopSha: sha, app: join(box.home, 'Applications/AgentLink.app') };
}

const appBinary = (box) => join(box.app, 'Contents/MacOS/AgentLink');
const redirect = (box, lines) =>
  writeFileSync(join(box.serve, 'redirects'), lines.map((l) => l.join(' ')).join('\n') + '\n');
/** Nothing of the app, and no unpack folder, in ~/Applications; no Node.js, command or PATH line. */
function expectNothingInstalled(box) {
  const apps = join(box.home, 'Applications');
  if (existsSync(apps)) expect(readdirSync(apps).filter((f) => f !== 'AgentLink.app')).toEqual([]);
  expect(existsSync(join(box.home, '.agentlink'))).toBe(false);
  expect(existsSync(join(box.home, '.profile'))).toBe(false);
}

describe.each(desktopShells)('install.sh --desktop, switched off (today), under %s', (shell) => {
  it('refuses --desktop with one fixed line, exit code 2, before anything happens', () => {
    const box = sandbox();
    for (const args of [
      ['--desktop'],
      ['--desktop', '--invite', SHORT_LINK],
      ['--desktop', '--dry-run'],
    ]) {
      const r = run(box, args, { shell, script: SCRIPT, env: MAC });
      expect(r.code, r.out).toBe(2);
      expect(r.out.trim()).toBe(
        'AgentLink installer: The AgentLink desktop app is not released yet. Run the installer without --desktop.',
      );
      expect(r.log).toBe('');
      expect(readdirSync(box.home)).toEqual([]);
    }
  });

  it('an invite is still checked first', () => {
    const box = sandbox();
    const r = run(box, ['--desktop', '--invite', 'https://evil.example/i#Ab9_-'], {
      shell,
      script: SCRIPT,
      env: MAC,
    });
    expect(r.code).toBe(2);
    expect(r.out).toContain("This isn't a complete AgentLink invite.");
  });
});

describe.each(desktopShells)('install.sh --desktop, switched on, under %s', (shell) => {
  it('downloads the app and SHA256SUMS from the release, checks both hashes, installs into ~/Applications', () => {
    const box = desktopSandbox();
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code, r.out).toBe(0);
    const fetched = r.log.split('\n').filter((l) => l.startsWith('https://'));
    expect(fetched).toEqual([`${RELEASE}/${DESKTOP_ZIP}`, `${RELEASE}/${DESKTOP_SUMS}`]);
    expect(r.log).not.toContain('curl-follows-redirects');
    expect(r.out).toContain('Checked: the download matches the release and this installer.');
    expect(readFileSync(appBinary(box), 'utf8')).toBe('the AgentLink app 9.9.9\n');
    expect(r.out).toContain(`AgentLink is installed: ${box.app}`);
    // App only: no Node.js, no agentlink command, no PATH line, no unpack folder left behind.
    expect(r.log).not.toContain('nodejs.org');
    expect(existsSync(join(box.home, '.agentlink'))).toBe(false);
    expect(existsSync(join(box.home, '.profile'))).toBe(false);
    expect(readdirSync(join(box.home, 'Applications')), r.out).toEqual(['AgentLink.app']);
    expect(readdirSync(box.dir).filter((f) => f.startsWith('agentlink-install'))).toEqual([]);
    // Not run from a terminal: it opens nothing and says how.
    expect(r.log).not.toMatch(/^open /m);
    expect(r.out).toContain(`To open it now, run: open '${box.app}'`);
  });

  it('follows GitHub redirects itself, checking each hop', () => {
    const box = desktopSandbox();
    const hop1 = `https://objects.githubusercontent.com/github-production-release-asset/1/${DESKTOP_ZIP}?a=1&b=x%3D`;
    const hop2 = `https://release-assets.githubusercontent.com/github-production-release-asset/1/${DESKTOP_ZIP}?sp=r&sig=abc%3D&rsct=application%2Foctet-stream`;
    redirect(box, [
      [`${RELEASE}/${DESKTOP_ZIP}`, hop1],
      [hop1, hop2],
    ]);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code, r.out).toBe(0);
    expect(r.log.split('\n').filter((l) => l.startsWith('https://'))).toEqual([
      `${RELEASE}/${DESKTOP_ZIP}`,
      hop1,
      hop2,
      `${RELEASE}/${DESKTOP_SUMS}`,
    ]);
    // A redirect address (it can hold a signed query) is never printed.
    expect(r.out).not.toContain('githubusercontent');
    expect(existsSync(appBinary(box))).toBe(true);
  });

  it.each([
    ['another host', 'https://evil.example/AgentLink.zip'],
    ['plain http', `http://objects.githubusercontent.com/x/${DESKTOP_ZIP}`],
    ['a user name', `https://github.com@evil.example/${DESKTOP_ZIP}`],
    ['a port', `https://github.com:8443/${DESKTOP_ZIP}`],
    ['a look-alike host', `https://objects.githubusercontent.com.evil.example/${DESKTOP_ZIP}`],
    ['no path', 'https://release-assets.githubusercontent.com'],
    ['a relative address', `/x/${DESKTOP_ZIP}`],
    ['a quote', `https://release-assets.githubusercontent.com/x"y/${DESKTOP_ZIP}`],
    ['a backslash', `https://release-assets.githubusercontent.com/x\\y/${DESKTOP_ZIP}`],
    ['an empty Location (written - here)', '-'],
  ])('refuses a redirect to %s, before fetching it, installing nothing', (_, to) => {
    const box = desktopSandbox();
    redirect(box, [[`${RELEASE}/${DESKTOP_ZIP}`, to]]);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain(
      'The desktop app download was sent to an unexpected address, so nothing was installed.',
    );
    expect(r.log.split('\n').filter((l) => l.startsWith('http'))).toEqual([
      `${RELEASE}/${DESKTOP_ZIP}`,
    ]);
    expect(existsSync(box.app)).toBe(false);
    expectNothingInstalled(box);
  });

  it('stops after 5 redirects', () => {
    const box = desktopSandbox();
    const hop = (n) => `https://objects.githubusercontent.com/hop${n}/${DESKTOP_ZIP}`;
    redirect(box, [
      [`${RELEASE}/${DESKTOP_ZIP}`, hop(1)],
      ...[1, 2, 3, 4, 5].map((n) => [hop(n), hop(n + 1)]),
    ]);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain('redirected too often');
    expect(existsSync(box.app)).toBe(false);
  });

  it('stops, installing nothing, when the zip does not match SHA256SUMS', () => {
    const box = desktopSandbox();
    writeFileSync(join(box.serve, DESKTOP_SUMS), `${'2'.repeat(64)}  ${DESKTOP_ZIP}\n`);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain('did not pass its safety check (SHA-256 mismatch)');
    expect(r.log).not.toContain('ditto');
    expect(existsSync(box.app)).toBe(false);
    expectNothingInstalled(box);
  });

  it('stops when the zip matches SHA256SUMS but not the hash pinned in the script', () => {
    // A release whose zip and SHA256SUMS were both swapped: the pinned hash still catches it.
    const box = desktopSandbox();
    const other = 'another app\n';
    writeFileSync(join(box.serve, DESKTOP_ZIP), other);
    writeFileSync(
      join(box.serve, DESKTOP_SUMS),
      `${createHash('sha256').update(other).digest('hex')}  ${DESKTOP_ZIP}\n`,
    );
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain('SHA-256 mismatch');
    expect(existsSync(box.app)).toBe(false);
  });

  it('says plainly when a download fails (404)', () => {
    const box = desktopSandbox();
    rmSync(join(box.serve, DESKTOP_SUMS));
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain(
      `Could not download ${RELEASE}/${DESKTOP_SUMS}. Check your internet connection`,
    );
    expect(existsSync(box.app)).toBe(false);
  });

  it('replaces an installed app (an update), leaving nothing else behind', () => {
    const box = desktopSandbox();
    mkdirSync(join(box.app, 'Contents/MacOS'), { recursive: true });
    writeFileSync(appBinary(box), 'old\n');
    writeFileSync(join(box.app, 'Contents/stale-file'), 'x');
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code, r.out).toBe(0);
    expect(readFileSync(appBinary(box), 'utf8')).toBe('the AgentLink app 9.9.9\n');
    expect(existsSync(join(box.app, 'Contents/stale-file'))).toBe(false);
    expect(readdirSync(join(box.home, 'Applications')), r.out).toEqual(['AgentLink.app']);
  });

  /** An installed app with this content in its binary. */
  const oldApp = (box) => {
    mkdirSync(join(box.app, 'Contents/MacOS'), { recursive: true });
    writeFileSync(appBinary(box), 'old\n');
  };
  const backupPath = (box) => join(box.home, 'Applications/.AgentLink-previous.app');

  it('puts the installed app back when the new one cannot be moved into place', () => {
    const box = desktopSandbox();
    oldApp(box);
    const r = run(box, ['--desktop'], {
      shell,
      env: { ...MAC, MOCK_MV_FAIL_TO: box.app, MOCK_MV_FAIL_ONCE: '1' },
    });
    expect(r.code).toBe(1);
    expect(r.out).toContain('Could not install AgentLink into');
    expect(readFileSync(appBinary(box), 'utf8')).toBe('old\n');
    expect(readdirSync(join(box.home, 'Applications')), r.out).toEqual(['AgentLink.app']);
  });

  it('never loses the installed app when putting it back fails too: it stays set aside', () => {
    const box = desktopSandbox();
    oldApp(box);
    const r = run(box, ['--desktop'], { shell, env: { ...MAC, MOCK_MV_FAIL_TO: box.app } });
    expect(r.code).toBe(1);
    expect(r.out).toContain(`Your previous AgentLink app is kept at ${backupPath(box)}.`);
    expect(readFileSync(join(backupPath(box), 'Contents/MacOS/AgentLink'), 'utf8')).toBe('old\n');
    // The next run refuses to touch it.
    const again = run(box, ['--desktop'], { shell, env: MAC });
    expect(again.code).toBe(1);
    expect(again.out).toContain('is left from an earlier run.');
    expect(readFileSync(join(backupPath(box), 'Contents/MacOS/AgentLink'), 'utf8')).toBe('old\n');
  });

  it('puts the installed app back on Ctrl+C (a signal) during the swap', () => {
    const box = desktopSandbox();
    oldApp(box);
    const r = run(box, ['--desktop'], { shell, env: { ...MAC, MOCK_MV_KILL_TO: box.app } });
    expect(r.code).not.toBe(0);
    expect(readFileSync(appBinary(box), 'utf8')).toBe('old\n');
    expect(readdirSync(join(box.home, 'Applications')), r.out).toEqual(['AgentLink.app']);
  });

  it('refuses a SHA256SUMS with the file listed twice', () => {
    const box = desktopSandbox();
    const line = `${box.desktopSha}  ${DESKTOP_ZIP}\n`;
    writeFileSync(join(box.serve, DESKTOP_SUMS), line + line);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain('SHA-256 mismatch');
    expect(existsSync(box.app)).toBe(false);
  });

  it('counts the bytes: a download over the size cap is refused, whatever the server announced', () => {
    const box = desktopSandbox({ maxBytes: 10 });
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain('larger than expected, so nothing was installed');
    expect(existsSync(box.app)).toBe(false);
  });

  it('keeps the installed app when the download is not a complete app', () => {
    const box = desktopSandbox();
    mkdirSync(join(box.app, 'Contents/MacOS'), { recursive: true });
    writeFileSync(appBinary(box), 'old\n');
    const r = run(box, ['--desktop'], { shell, env: { ...MAC, MOCK_DITTO_EMPTY: '1' } });
    expect(r.code).toBe(1);
    expect(r.out).toContain('is not a complete app, so nothing was installed');
    expect(readFileSync(appBinary(box), 'utf8')).toBe('old\n');
    expect(readdirSync(join(box.home, 'Applications')), r.out).toEqual(['AgentLink.app']);
  });

  it('refuses when ~/Applications/AgentLink.app is a link, and leaves what it points to alone', () => {
    const box = desktopSandbox();
    const elsewhere = join(box.dir, 'elsewhere');
    mkdirSync(elsewhere);
    writeFileSync(join(elsewhere, 'keep'), 'mine');
    mkdirSync(join(box.home, 'Applications'));
    symlinkSync(elsewhere, box.app);
    const r = run(box, ['--desktop'], { shell, env: MAC });
    expect(r.code).toBe(1);
    expect(r.out).toContain('is a link. Remove it, then run the installer again.');
    expect(r.log).toBe('');
    expect(readdirSync(elsewhere)).toEqual(['keep']);
  });

  it('--dry-run prints the plan and changes nothing', () => {
    const box = desktopSandbox();
    const r = run(box, ['--desktop', '--dry-run', '--invite', SHORT_LINK], { shell, env: MAC });
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain(`would download ${RELEASE}/${DESKTOP_ZIP} and ${DESKTOP_SUMS}`);
    expect(r.out).toContain('would open the invite in AgentLink');
    expect(r.out).not.toContain('aaaa');
    expect(r.log).toBe('');
    expect(readdirSync(box.home)).toEqual([]);
  });

  it('with an invite, not in a terminal: installs, opens nothing, never prints the link', () => {
    const box = desktopSandbox();
    const r = run(box, ['--desktop', '--invite', LONG_LINK], { shell, env: MAC });
    expect(r.code, r.out).toBe(0);
    expect(existsSync(appBinary(box))).toBe(true);
    expect(r.out).toContain(
      'To open the invite, run the command from the invite page again in your own terminal.',
    );
    expect(r.out).not.toContain('4thtech.io/i#');
    expect(r.log).not.toMatch(/^open /m);
  });

  it('refuses --uninstall, Linux, and a Mac with no pinned app, before downloading', () => {
    const box = desktopSandbox();
    let r = run(box, ['--desktop', '--uninstall'], { shell, env: MAC });
    expect(r.code).toBe(2);
    expect(r.out).toContain("--desktop can't be used with --uninstall.");
    r = run(box, ['--desktop'], { shell, env: { MOCK_OS: 'Linux', MOCK_ARCH: 'x86_64' } });
    expect(r.code).toBe(1);
    expect(r.out).toContain('The desktop app is for Mac and Windows.');
    r = run(box, ['--desktop'], { shell, env: { MOCK_OS: 'Darwin', MOCK_ARCH: 'x86_64' } });
    expect(r.code).toBe(1);
    expect(r.out).toContain('The desktop app is not available for this Mac yet.');
    expect(r.log).toBe('');
    expect(readdirSync(box.home)).toEqual([]);
  });

  it('does not change what the installer does without --desktop', () => {
    const box = desktopSandbox();
    const r = run(box, [], { shell });
    expect(r.code, r.out).toBe(0);
    expect(r.log).not.toContain('github.com');
    expect(existsSync(launcher(box))).toBe(true);
    expect(existsSync(join(box.home, 'Applications'))).toBe(false);
  });
});

describe('install.sh --desktop in a terminal', () => {
  it('opens the installed app on the invite through the agentlink:// link', () => {
    const box = desktopSandbox();
    const r = runInTerminal(box, ['--desktop', '--invite', SHORT_LINK], { env: MAC });
    if (r === undefined) {
      expect(process.env.CI, '`script` is required on CI').toBeFalsy();
      return;
    }
    expect(r.code, r.out).toBe(0);
    const payload = SHORT_LINK.slice('https://agentlink.4thtech.io/i#'.length);
    expect(r.log.trimEnd().split('\n').at(-1)).toBe(
      `open -a ${box.app} agentlink://join#${payload}`,
    );
    expect(r.out).not.toContain(payload);
    expect(r.out).toContain('Opening AgentLink on the invite.');
  });

  it('without an invite, opens the app', () => {
    const box = desktopSandbox();
    const r = runInTerminal(box, ['--desktop'], { env: MAC });
    if (r === undefined) {
      expect(process.env.CI, '`script` is required on CI').toBeFalsy();
      return;
    }
    expect(r.code, r.out).toBe(0);
    expect(r.log.trimEnd().split('\n').at(-1)).toBe(`open ${box.app}`);
  });
});

describe('install.sh source', () => {
  const source = readFileSync(SCRIPT, 'utf8');

  it('ships with the desktop app switched off, so today the installer does what it did', () => {
    expect(source).toContain('  DESKTOP_RELEASED=0\n');
    expect(source).toContain(
      '  DESKTOP_RELEASES="https://github.com/4thtech/agentlink/releases/download"\n',
    );
  });

  it('never removes the quarantine mark and never changes Gatekeeper', () => {
    const code = source.replace(/^\s*#.*$/gm, '');
    expect(code).not.toMatch(
      /xattr|com\.apple\.quarantine|spctl|--master-disable|LSQuarantine|sudo/,
    );
  });

  it('downloads the desktop app with curl following no redirect itself', () => {
    const fetch = source.slice(
      source.indexOf('fetch_release() {'),
      source.indexOf('install_desktop() {'),
    );
    expect(fetch).toContain(
      "curl -q -sS --proto '=https' --tlsv1.2 --retry 2 --max-redirs 0 --max-time 1800",
    );
    expect(fetch).not.toMatch(/curl -[A-Za-z]*L|--location/);
    expect(source.match(/fetch_release "/g)).toHaveLength(2);
  });

  it('pins the hashes of nodejs.org signed SHASUMS256.txt for its Node.js version', () => {
    expect(source).toContain(`NODE_VERSION=${NODE_VERSION}\n`);
    for (const platform of ['darwin-arm64', 'darwin-x64', 'linux-arm64', 'linux-x64']) {
      const sha = SIGNED_SHASUMS[`node-v${NODE_VERSION}-${platform}.tar.gz`];
      expect(source).toContain(`${platform}) echo ${sha} ;;`);
    }
  });

  it('is POSIX sh, downloads only over HTTPS from nodejs.org, and needs no sudo', () => {
    expect(source.startsWith('#!/bin/sh\n')).toBe(true);
    const code = source.replace(/^\s*#.*$/gm, '');
    expect(code).not.toMatch(
      /\bsudo\b|\[\[|(?<!\$HOME\/\.)\blocal\b|\bfunction\b|\$\{[A-Za-z_]+\/\//,
    );
    const urls = [...source.matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]);
    for (const url of urls) {
      expect(url).toMatch(
        /^https:\/\/(nodejs\.org\/dist\/|registry\.npmjs\.org\/$|agentlink\.4thtech\.io|github\.com\/4thtech\/agentlink)/,
      );
    }
    expect(source).toContain("--proto '=https' --tlsv1.2");
  });

  it('pins the npm registry on the command line, which beats any .npmrc in the folder you run it from', () => {
    expect(source).toContain(
      'exec $(quote "$node_bin/npx") -y --prefix=$(quote "$base") --registry=https://registry.npmjs.org/ --@4thtech-io:registry=https://registry.npmjs.org/ $PACKAGE',
    );
  });

  it('removes its temporary folder as soon as Node.js is unpacked, and on any abort', () => {
    expect(source).toMatch(/trap 'cleanup' EXIT\n\s*trap 'cleanup; exit 130' INT TERM/);
    expect(source).toMatch(/mv "\$tmp\/node-v[^\n]*\n\s*cleanup\n\s*trap - EXIT INT TERM\n/);
  });

  it('WP-2: opens the invite through the launcher with the link as one quoted argument', () => {
    expect(source).toContain('"$launcher" join "$invite" </dev/tty');
    // Ctrl+C closes the app and the installer still prints its last line (F43): a handler, never an
    // ignored signal, which the app would inherit.
    expect(source).not.toMatch(/trap '' INT/);
    expect(source).toMatch(/trap ':' INT/);
  });

  it('runs everything from main on the last line (a cut-off download runs nothing)', () => {
    expect(source.trimEnd().split('\n').at(-1)).toBe('main "$@"');
  });

  it('uses plain words (no wallet, gas, seed phrase or transaction) and plain ASCII', () => {
    expect(source).not.toMatch(/wallet|\bgas\b|seed phrase|transaction/i);
    expect(source).not.toMatch(/[^\t\n -~]/);
  });

  it('is shellcheck-clean', () => {
    const shellcheck = findTool('shellcheck');
    if (!shellcheck) {
      // CI images have shellcheck; a laptop without it skips only this check.
      expect(process.env.CI, 'shellcheck is required on CI').toBeFalsy();
      return;
    }
    const r = spawnSync(shellcheck, ['--shell=sh', '--severity=style', SCRIPT], {
      encoding: 'utf8',
    });
    expect(`${r.stdout}${r.stderr}`).toBe('');
    expect(r.status).toBe(0);
  });
});
