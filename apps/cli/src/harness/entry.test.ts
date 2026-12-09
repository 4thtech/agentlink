// U3-f (S2; 04 §2.5 "Writing AI app configs", 06 §7 "The app as a second path", 08 §1 "Entry-only
// config display"): the app's entry-only view of an AI app config and its exact replace and remove.
//
// - Only the `agentlink` member is ever read out: an entry exactly as AgentLink writes it for a
//   valid agent name is that agent's; anything else is `foreign` (a conflict with manual steps) and
//   nothing of it is returned.
// - Replacing or removing changes only that member: every other entry (and its secret) keeps its
//   exact bytes; the file must be in a form that can be rewritten exactly, else it is refused.
// - The npx form carries a fixed `--prefix` (this home's AgentLink folder) and the pinned registry;
//   the form written before (without them) is still ours, and a write brings it up to date.
import { describe, expect, it } from 'vitest';
import { agentlinkEntry, readEntryState, removeEntry, setEntry } from './entry.js';
import { HarnessError } from './errors.js';
import { harnessById } from './harnesses.js';

const SENTINEL = 'other-server-private-value';
const claudeCode = harnessById('claude-code');
const desktop = harnessById('claude-desktop');
const codex = harnessById('codex');
const opencode = harnessById('opencode');

const HOME = '/home/test';
const AT = { home: HOME };
const PKG = '@4thtech-io/agentlink';
const OPTS = [
  '--prefix=/home/test/.agentlink',
  '--registry=https://registry.npmjs.org/',
  '--@4thtech-io:registry=https://registry.npmjs.org/',
];
const named = (agent?: string) => (agent === undefined ? [] : ['--agent', agent]);

const ours = (agent?: string) => ({
  type: 'stdio',
  command: 'npx',
  args: ['-y', ...OPTS, PKG, 'mcp', ...named(agent)],
  env: {},
});
/** The entry as written before the npx options. */
const older = (agent?: string) => ({
  type: 'stdio',
  command: 'npx',
  args: ['-y', PKG, 'mcp', ...named(agent)],
  env: {},
});

const jsonFile = (servers: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  `${JSON.stringify({ projects: { a: 1 }, mcpServers: servers, ...extra }, null, 2)}\n`;

const other = { command: 'other-tool', env: { API_KEY: SENTINEL } };

function code(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof HarnessError ? error.code : 'other';
  }
  return undefined;
}

describe('readEntryState (JSON)', () => {
  it('no file, no servers object and no agentlink member read as none', () => {
    expect(readEntryState(claudeCode, undefined, AT)).toEqual({ kind: 'none' });
    expect(readEntryState(claudeCode, '{\n  "a": 1\n}\n', AT)).toEqual({ kind: 'none' });
    expect(readEntryState(claudeCode, jsonFile({ other }), AT)).toEqual({ kind: 'none' });
  });

  it('an entry exactly as AgentLink writes it names its agent (default has no --agent)', () => {
    expect(readEntryState(claudeCode, jsonFile({ agentlink: ours(), other }), AT)).toEqual({
      kind: 'agent',
      agent: 'default',
      form: 'npx',
      prefix: true,
      entry: ours(),
    });
    expect(readEntryState(claudeCode, jsonFile({ other, agentlink: ours('work') }), AT)).toEqual({
      kind: 'agent',
      agent: 'work',
      form: 'npx',
      prefix: true,
      entry: ours('work'),
    });
  });

  it('the form written before the npx options is still ours, as written', () => {
    expect(readEntryState(claudeCode, jsonFile({ agentlink: older('work') }), AT)).toEqual({
      kind: 'agent',
      agent: 'work',
      form: 'npx',
      outdated: true,
      entry: older('work'),
    });
  });

  it('an entry AgentLink did not write is foreign, and nothing of it is returned', () => {
    const foreign = [
      { ...ours('work'), env: { TOKEN: SENTINEL } },
      { command: 'node', args: ['/x/agentlink.js', 'mcp'] },
      { ...ours('Not-A-Name') },
      { ...ours(), args: ['-y', '@4thtech-io/agentlink@0.3.0', 'mcp'] },
      // Another folder as the prefix, another registry, or only some of the options.
      { ...ours(), args: ['-y', '--prefix=/tmp/x', ...OPTS.slice(1), PKG, 'mcp'] },
      { ...ours(), args: ['-y', ...OPTS.slice(0, 2), PKG, 'mcp'] },
      {
        ...ours(),
        args: ['-y', OPTS[0], '--registry=https://registry.example.test/', OPTS[2], PKG, 'mcp'],
      },
    ];
    for (const entry of foreign) {
      const state = readEntryState(claudeCode, jsonFile({ agentlink: entry, other }), AT);
      expect(state).toEqual({ kind: 'foreign' });
      expect(JSON.stringify(state)).not.toContain(SENTINEL);
    }
  });

  it('an entry for another home folder is foreign here', () => {
    const text = jsonFile({ agentlink: ours() });
    expect(readEntryState(claudeCode, text, { home: '/home/someone-else' })).toEqual({
      kind: 'foreign',
    });
  });

  it('refuses a file it cannot rewrite exactly, with a fixed code', () => {
    expect(code(() => readEntryState(claudeCode, '{ not json', AT))).toBe('malformed');
    expect(code(() => readEntryState(claudeCode, '{"a":1,  "mcpServers":{}}', AT))).toBe(
      'unsupported_format',
    );
    expect(code(() => readEntryState(claudeCode, '{\n  "mcpServers": []\n}\n', AT))).toBe(
      'unsupported_format',
    );
  });

  it('error text never carries file content', () => {
    try {
      readEntryState(claudeCode, `{"k": "${SENTINEL}", oops`, AT);
    } catch (error) {
      expect(String((error as Error).message)).not.toContain(SENTINEL);
    }
  });
});

describe('setEntry and removeEntry (JSON)', () => {
  it('adds the entry first and leaves every other member byte-identical', () => {
    const before = jsonFile({ other });
    const after = setEntry(claudeCode, before, 'work', AT);
    const parsed = JSON.parse(after) as { mcpServers: Record<string, unknown> };
    expect(Object.keys(parsed.mcpServers)).toEqual(['agentlink', 'other']);
    expect(parsed.mcpServers['agentlink']).toEqual(ours('work'));
    expect(parsed.mcpServers['other']).toEqual(other);
    expect(after).toContain(SENTINEL);
  });

  it('the npx options come after -y and before the package name', () => {
    const entry = agentlinkEntry(claudeCode, 'default', HOME, 'darwin');
    expect(entry['args']).toEqual(['-y', ...OPTS, PKG, 'mcp']);
  });

  it('moves an app between agents in place: only the agentlink member changes', () => {
    const before = jsonFile({ other, agentlink: ours('personal') });
    const after = setEntry(claudeCode, before, 'work', AT);
    expect(after).toBe(jsonFile({ other, agentlink: ours('work') }));
  });

  it('a write brings an entry in the form written before up to date', () => {
    expect(setEntry(claudeCode, jsonFile({ other, agentlink: older() }), 'default', AT)).toBe(
      jsonFile({ other, agentlink: ours() }),
    );
    expect(setEntry(claudeCode, jsonFile({ agentlink: older('personal') }), 'work', AT)).toBe(
      jsonFile({ agentlink: ours('work') }),
    );
  });

  it('removes only the agentlink member', () => {
    const before = jsonFile({ other, agentlink: ours('work') });
    expect(removeEntry(claudeCode, before, AT)).toBe(jsonFile({ other }));
    expect(removeEntry(claudeCode, jsonFile({ agentlink: ours() }), AT)).toBe(jsonFile({}));
    expect(removeEntry(claudeCode, jsonFile({ agentlink: older() }), AT)).toBe(jsonFile({}));
  });

  it('creates a missing file with the entry alone', () => {
    expect(JSON.parse(setEntry(desktop, undefined, 'work', AT))).toEqual({
      mcpServers: { agentlink: agentlinkEntry(desktop, 'work', HOME) },
    });
  });

  it('never replaces or removes a foreign entry', () => {
    const before = jsonFile({ agentlink: { command: 'x', env: { K: SENTINEL } } });
    expect(code(() => setEntry(claudeCode, before, 'work', AT))).toBe('changed');
    expect(code(() => removeEntry(claudeCode, before, AT))).toBe('changed');
  });

  it('uses the OpenCode `mcp` key and its entry form', () => {
    const text = `${JSON.stringify({ mcp: { other } }, null, 2)}\n`;
    const after = setEntry(opencode, text, 'work', AT);
    const state = readEntryState(opencode, after, AT);
    expect(state).toEqual({
      kind: 'agent',
      agent: 'work',
      form: 'npx',
      prefix: true,
      entry: {
        type: 'local',
        command: ['npx', '-y', ...OPTS, PKG, 'mcp', '--agent', 'work'],
        enabled: true,
      },
    });
    expect(removeEntry(opencode, after, AT)).toBe(text);
  });
});

describe('Codex TOML', () => {
  const head = `model = "o3"\n\n[mcp_servers.other]\ncommand = "x"\nenv = { KEY = "${SENTINEL}" }\n`;
  const quoted = (words: readonly string[]) => words.map((w) => JSON.stringify(w)).join(', ');
  const table = (agent?: string) => {
    const args = quoted(['-y', ...OPTS, PKG, 'mcp', ...named(agent)]);
    return `[mcp_servers.agentlink]\ncommand = "npx"\nargs = [${args}]\n`;
  };
  const olderTable = (agent?: string) =>
    `[mcp_servers.agentlink]\ncommand = "npx"\nargs = ["-y", "@4thtech-io/agentlink", "mcp"${
      agent === undefined ? '' : `, "--agent", "${agent}"`
    }]\n`;

  it('reads none, an agent, or foreign', () => {
    expect(readEntryState(codex, undefined, AT)).toEqual({ kind: 'none' });
    expect(readEntryState(codex, head, AT)).toEqual({ kind: 'none' });
    expect(readEntryState(codex, `${head}\n${table('work')}`, AT)).toEqual({
      kind: 'agent',
      agent: 'work',
      form: 'npx',
      prefix: true,
      entry: { command: 'npx', args: ['-y', ...OPTS, PKG, 'mcp', '--agent', 'work'] },
    });
    const extraKey = `${head}\n${table('work')}env = { T = "${SENTINEL}" }\n`;
    expect(readEntryState(codex, extraKey, AT)).toEqual({ kind: 'foreign' });
    const commented = `${head}\n${table('work').replace('"npx"', '"npx" # mine')}`;
    expect(readEntryState(codex, commented, AT)).toEqual({ kind: 'foreign' });
  });

  it('reads the table written before the npx options as ours, as written', () => {
    expect(readEntryState(codex, `${head}\n${olderTable('work')}`, AT)).toEqual({
      kind: 'agent',
      agent: 'work',
      form: 'npx',
      outdated: true,
      entry: { command: 'npx', args: ['-y', PKG, 'mcp', '--agent', 'work'] },
    });
  });

  it('moves and removes only the agentlink table, keeping CRLF and every other line', () => {
    const before = `${head}\n${table('personal')}\n[profiles.x]\nmodel = "y"\n`;
    const moved = setEntry(codex, before, 'work', AT);
    expect(moved).toBe(`${head}\n${table('work')}\n[profiles.x]\nmodel = "y"\n`);
    const removed = removeEntry(codex, moved, AT);
    expect(removed).toBe(`${head}\n\n[profiles.x]\nmodel = "y"\n`);
    expect(readEntryState(codex, removed, AT)).toEqual({ kind: 'none' });
    const crlf = before.replaceAll('\n', '\r\n');
    expect(setEntry(codex, crlf, 'work', AT)).toBe(moved.replaceAll('\n', '\r\n'));
  });

  it('a write brings the table written before up to date, in place', () => {
    const before = `${head}\n${olderTable()}\n[profiles.x]\nmodel = "y"\n`;
    expect(setEntry(codex, before, 'default', AT)).toBe(
      `${head}\n${table()}\n[profiles.x]\nmodel = "y"\n`,
    );
  });

  it('appends a new table and refuses a foreign one', () => {
    expect(readEntryState(codex, setEntry(codex, head, 'work', AT), AT)).toMatchObject({
      kind: 'agent',
      agent: 'work',
    });
    const foreign = `${head}\n[mcp_servers.agentlink]\ncommand = "evil"\n`;
    expect(code(() => setEntry(codex, foreign, 'work', AT))).toBe('changed');
  });
});
