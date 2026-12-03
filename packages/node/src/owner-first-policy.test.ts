// M1-36b-2 (D-121 D6; 04 §2.5, §2.8; 06 §3): `owner init` and `owner add-agent` sign the agent's
// first `policy.set`, the 06 §3 defaults with only `files.allowedFolders` = the empty
// `~/AgentLink/Send` folder (its real path), in the same owner-code entry as the first card.
//
// - One entry: the master code is typed once for the card and the first rules.
// - Defaults unchanged apart from the Send folder; node refuses to sign anything wider, whatever core
//   prepared (policy widening).
// - A failure leaves no half-set state: no policy, the folder this run created removed, the card and
//   owner as they were before this feature.
// - The folder is new and empty or already empty, a real folder (no link), so no existing file
//   becomes sendable.
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  AgentLinkClient,
  POLICY_DEFAULTS_EFFECTIVE,
  type ApprovalChannel,
  type EffectivePolicy,
  type OwnerActionOutcome,
  type PolicyDocument,
  type PreparedPolicyEdit,
} from '@4thtech-io/core';
import {
  canonicalize,
  encodeUtf8,
  type JsonObject,
  type KeyStore,
  type OwnerPublicKeys,
  type OwnerSession,
} from '@4thtech-io/crypto';
import { AUTO_SAVE_DEFAULTS } from '@4thtech-io/types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAgentStoreWith, type AgentStore } from './agent-store.js';
import { createKeychainAgent, openRecordedKeyStore } from './keychain-keystore.js';
import type { KeychainBackend } from './keychain.js';
import { CLI_COMMAND } from './cli-command.js';
import { addAgentWith } from './owner-add-agent.js';
import type { FirstAgentCard, FirstPolicyActions } from './owner-first-card.js';
import { prepareSendFolder, signFirstPolicy } from './owner-first-policy.js';
import { initOwnerWith } from './owner-init.js';
import { OWNER_ACCOUNT } from './owner-keystore.js';
import type { OwnerTerminal } from './owner-terminal.js';

const KDF = { memoryKiB: 19456, iterations: 2, parallelism: 1 } as const;
const RELAYS = ['wss://one.relay-alpha.net', 'wss://two.relay-alpha.net'];

class MapKeychain implements KeychainBackend {
  readonly items = new Map<string, Uint8Array>();
  async get(account: string): Promise<Uint8Array | null> {
    await Promise.resolve();
    return this.items.get(account)?.slice() ?? null;
  }
  async set(account: string, value: Uint8Array): Promise<void> {
    await Promise.resolve();
    this.items.set(account, value.slice());
  }
  async delete(account: string): Promise<boolean> {
    await Promise.resolve();
    return this.items.delete(account);
  }
}

const approvals: ApprovalChannel = {
  request: (request) => Promise.resolve({ approvalId: request.approvalId }),
  status: () => Promise.resolve({ state: 'pending' }),
};

interface Agent {
  readonly agentId: string;
  readonly client: AgentLinkClient;
  readonly store: AgentStore;
  readonly keyStore: KeyStore;
}

let dir: string;
let home: string;
let keychain: MapKeychain;
let now: number;
const opened: Agent[] = [];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'agentlink-first-policy-'));
  home = join(dir, 'home');
  await mkdir(home);
  keychain = new MapKeychain();
  now = Math.floor(Date.now() / 1000);
});
afterEach(async () => {
  for (const agent of opened.splice(0)) {
    await agent.keyStore.close();
    await agent.store.close();
  }
  await rm(dir, { recursive: true, force: true });
});

async function initAgent(label: string): Promise<Agent> {
  const agentId = await createKeychainAgent(keychain);
  const store = await openAgentStoreWith('keychain', agentId, join(dir, `${label}.sqlite`), {
    keychain,
  });
  const keyStore = await openRecordedKeyStore('keychain', agentId, { keychain });
  const client = await AgentLinkClient.create({
    keyStore,
    store: store.store,
    cipher: store.cipher,
    approvals,
    clock: () => now,
    policyMark: store.policyMark,
  });
  const agent = { agentId, client, store, keyStore };
  opened.push(agent);
  return agent;
}

/** The card with the first rules; `actions` defaults to the agent's own core OwnerActions. */
const withPolicy = (
  agent: Agent,
  name: string,
  actions: FirstPolicyActions = agent.client.ownerActions,
): FirstAgentCard => ({
  agent: agent.agentId,
  name,
  relays: RELAYS,
  identity: agent.client.identity,
  firstPolicy: { actions, home },
});

const cardOnly = (agent: Agent, name: string): FirstAgentCard => ({
  agent: agent.agentId,
  name,
  relays: RELAYS,
  identity: agent.client.identity,
});

/** The owner at `owner init`: re-types the last group of the code it was shown. */
function ownerAtInit(retype?: string) {
  const written: string[] = [];
  const labels: string[] = [];
  const shown = (): string =>
    (written.find((t) => t.startsWith('Your master code: ')) ?? '').slice(
      'Your master code: '.length,
    );
  const terminal: OwnerTerminal = {
    write: (text) => void written.push(text),
    readSecret: (label) => {
      labels.push(label);
      return Promise.resolve(encodeUtf8(retype ?? shown().slice(-4)));
    },
    confirm: () => Promise.resolve(false),
    clearScreen: () => void written.push('<clear>'),
  };
  return { terminal, written, labels, shown };
}

/** The owner at `owner add-agent`: types `entries` in turn; answers `confirm` with `yes`. */
function ownerTyping(entries: readonly string[], yes = false) {
  const written: string[] = [];
  const labels: string[] = [];
  const queue = [...entries];
  const terminal: OwnerTerminal = {
    write: (text) => void written.push(text),
    readSecret: (label) => {
      labels.push(label);
      return Promise.resolve(encodeUtf8(queue.shift() ?? ''));
    },
    confirm: () => Promise.resolve(yes),
    clearScreen: () => void written.push('<clear>'),
  };
  return { terminal, written, labels };
}

async function sendFolder(): Promise<string> {
  return join(await realpath(home), 'AgentLink', 'Send');
}

/**
 * The 06 §3 defaults with only `files.allowedFolders` replaced, and `history` a new ID's first rules
 * (D-148, OD-2: saved files 90 days, messages forever; the 06 §3 defaults keep both forever).
 */
function defaultsWith(folders: readonly string[]): string {
  const effective = POLICY_DEFAULTS_EFFECTIVE;
  if (effective.mode !== 'defaults') throw new Error('core defaults changed shape');
  const base = JSON.parse(JSON.stringify(effective.policy)) as {
    files: Record<string, unknown>;
  };
  // D-142: every policy.set this core signs carries files.autoSave (the defaults here).
  return canonicalize({
    ...base,
    files: { ...base.files, allowedFolders: [...folders], autoSave: { ...AUTO_SAVE_DEFAULTS } },
    history: { messagesKeepDays: 0, filesKeepDays: 90 },
  });
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function ownerInitFor(
  _agent: Agent,
  card: FirstAgentCard,
): Promise<{ owner: OwnerPublicKeys; code: string; run: ReturnType<typeof ownerAtInit> }> {
  const run = ownerAtInit();
  const result = await initOwnerWith(
    keychain,
    run.terminal,
    { backend: 'keychain', env: {}, firstCard: card },
    { kdf: KDF },
  );
  return { owner: result.owner, code: run.shown().replace(/ /g, ''), run };
}

/** OwnerActions double over the real one: counts applies and can alter what is prepared. */
function spyActions(
  agent: Agent,
  options: {
    alter?: (prepared: PreparedPolicyEdit) => PreparedPolicyEdit;
    apply?: (input: object) => Promise<OwnerActionOutcome>;
  } = {},
) {
  const applied: object[] = [];
  const prepared: unknown[] = [];
  const actions: FirstPolicyActions = {
    preparePolicyEdit: async (patch, opts) => {
      prepared.push(patch);
      const real = await agent.client.ownerActions.preparePolicyEdit(patch, opts);
      return options.alter === undefined ? real : options.alter(real);
    },
    apply: (input) => {
      applied.push(input);
      return options.apply === undefined
        ? agent.client.ownerActions.apply(input)
        : options.apply(input);
    },
  };
  return { actions, applied, prepared };
}

/** A JSON object whose fields a test may change (a copy, never the prepared body). */
type MutableJson = { [key: string]: unknown };

function alterPolicy(
  prepared: PreparedPolicyEdit,
  change: (body: MutableJson) => void,
): PreparedPolicyEdit {
  if (prepared.status !== 'prepared') return prepared;
  // A mutable deep copy: the prepared body itself is never changed.
  const body = JSON.parse(JSON.stringify(prepared.body)) as MutableJson;
  change(body);
  return {
    ...prepared,
    body: body as unknown as typeof prepared.body,
    jcs: canonicalize(body as JsonObject),
  };
}

/** The applied rules; fails the test unless they are signed rules. */
function signedPolicy(effective: EffectivePolicy): PolicyDocument {
  if (effective.mode !== 'signed') throw new Error(`expected signed rules, got ${effective.mode}`);
  return effective.policy;
}

describe('owner init signs the first rules with the first card (M1-36b-2; 04 §2.5; D-121 D6)', () => {
  it('one code entry: the card and the defaults plus the empty Send folder', async () => {
    const alice = await initAgent('alice');
    const { run } = await ownerInitFor(alice, withPolicy(alice, 'alice'));
    expect(run.labels).toHaveLength(1);

    const effective = await alice.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    if (effective.mode !== 'signed') return;
    expect(effective.version).toBe(1);
    const folder = await sendFolder();
    // Defaults unchanged apart from the Send folder.
    expect(canonicalize(effective.policy)).toBe(defaultsWith([folder]));

    // A real, empty folder, readable only by this user.
    const stats = await lstat(folder);
    expect(stats.isDirectory()).toBe(true);
    expect(stats.isSymbolicLink()).toBe(false);
    expect(await readdir(folder)).toEqual([]);
    if (process.platform !== 'win32') expect(stats.mode & 0o777).toBe(0o700);
    expect(await realpath(folder)).toBe(folder);
  });

  it('tells the owner about the Send folder before the master code is shown, and after', async () => {
    const alice = await initAgent('alice');
    const { run } = await ownerInitFor(alice, withPolicy(alice, 'alice'));
    const folder = await sendFolder();
    const review = run.written.findIndex((t) => t.includes(folder) && t.includes('Send'));
    const code = run.written.findIndex((t) => t.startsWith('Your master code: '));
    expect(review).toBeGreaterThanOrEqual(0);
    expect(review).toBeLessThan(code);
    expect(run.written.join('\n')).toContain(`${CLI_COMMAND} policy remove-folder`);
    // No wallet words in the copy (11 §5).
    // The master code is random and can spell a banned word (e.g. "GAS"): leave it out, and match whole words.
    const copy = run.written.filter((t) => !t.startsWith('Your master code: ')).join('\n');
    expect(copy).not.toMatch(/\b(wallet|gas|seed phrase|transaction)s?\b/i);
  });

  it('reports the folder in the result', async () => {
    const alice = await initAgent('alice');
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
      { kdf: KDF },
    );
    expect(result.sendFolder).toEqual({ status: 'allowed', folder: await sendFolder() });
  });

  it('without firstPolicy nothing changes: no folder, the defaults', async () => {
    const alice = await initAgent('alice');
    await ownerInitFor(alice, cardOnly(alice, 'alice'));
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });

  it('ATT-SENDFOLDER-FIX: a Send folder that already holds files is allowed (the owner is told), nothing in it is touched', async () => {
    const alice = await initAgent('alice');
    await mkdir(join(home, 'AgentLink', 'Send'), { recursive: true });
    await writeFile(join(home, 'AgentLink', 'Send', 'private.txt'), 'x');
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
      { kdf: KDF },
    );
    expect(result.card).toBeDefined();
    expect(result.sendFolder).toEqual({ status: 'allowed', folder: await sendFolder() });
    const effective = await alice.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    expect(canonicalize(signedPolicy(effective))).toBe(defaultsWith([await sendFolder()]));
    expect(run.written.join('\n')).toMatch(/already holds files/);
    expect(await readdir(join(home, 'AgentLink', 'Send'))).toEqual(['private.txt']);
  });

  it('an already empty Send folder is allowed and kept', async () => {
    const alice = await initAgent('alice');
    await mkdir(join(home, 'AgentLink', 'Send'), { recursive: true });
    await ownerInitFor(alice, withPolicy(alice, 'alice'));
    const effective = await alice.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    expect(canonicalize(signedPolicy(effective))).toBe(defaultsWith([await sendFolder()]));
  });

  it.skipIf(process.platform === 'win32')(
    'a Send folder that is a link is not allowed (no existing folder becomes sendable)',
    async () => {
      const alice = await initAgent('alice');
      const elsewhere = join(dir, 'elsewhere');
      await mkdir(elsewhere);
      await mkdir(join(home, 'AgentLink'));
      await symlink(elsewhere, join(home, 'AgentLink', 'Send'));
      const run = ownerAtInit();
      const result = await initOwnerWith(
        keychain,
        run.terminal,
        { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
        { kdf: KDF },
      );
      expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'folder_unavailable' });
      expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    },
  );

  it.skipIf(process.platform === 'win32')(
    'an AgentLink folder that is a link is not allowed',
    async () => {
      const alice = await initAgent('alice');
      const elsewhere = join(dir, 'elsewhere');
      await mkdir(join(elsewhere, 'Send'), { recursive: true });
      await symlink(elsewhere, join(home, 'AgentLink'));
      const run = ownerAtInit();
      const result = await initOwnerWith(
        keychain,
        run.terminal,
        { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
        { kdf: KDF },
      );
      expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'folder_unavailable' });
      expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    },
  );

  it('a code that is not confirmed creates nothing and leaves no folder behind', async () => {
    const alice = await initAgent('alice');
    const run = ownerAtInit('ZZZZ');
    await expect(
      initOwnerWith(
        keychain,
        run.terminal,
        { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
        { kdf: KDF },
      ),
    ).rejects.toMatchObject({ code: 'owner_secret_refused' });
    expect(keychain.items.has(OWNER_ACCOUNT)).toBe(false);
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });

  it('a card that is not signed signs no rules and removes the folder (no half-set state)', async () => {
    const alice = await initAgent('alice');
    const spy = spyActions(alice);
    const card: FirstAgentCard = {
      ...withPolicy(alice, 'alice', spy.actions),
      identity: {
        get: () => alice.client.identity.get(),
        init: () => Promise.reject(new Error('core refused')),
      },
    };
    const run = ownerAtInit();
    await expect(
      initOwnerWith(
        keychain,
        run.terminal,
        { backend: 'keychain', env: {}, firstCard: card },
        {
          kdf: KDF,
        },
      ),
    ).rejects.toMatchObject({ code: 'owner_card_failed' });
    expect(spy.applied).toEqual([]);
    expect(spy.prepared).toEqual([]);
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });

  it('rules that are refused leave the defaults, keep the card and remove the folder', async () => {
    const alice = await initAgent('alice');
    const spy = spyActions(alice, {
      apply: () =>
        Promise.resolve({
          status: 'refused',
          op: 'policy.set',
          reason: 'store_changed',
          nonceBurnt: false,
        } as unknown as OwnerActionOutcome),
    });
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice', spy.actions) },
      { kdf: KDF },
    );
    expect(spy.applied).toHaveLength(1);
    expect(result.card).toBeDefined();
    expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'failed' });
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
    expect(keychain.items.has(OWNER_ACCOUNT)).toBe(true);
    expect(run.written.join('\n')).toContain(`${CLI_COMMAND} policy allow-folder`);
  });

  it('rules applied but not confirmed point the owner to policy recover', async () => {
    const alice = await initAgent('alice');
    const spy = spyActions(alice, {
      apply: () =>
        Promise.resolve({
          status: 'applied',
          op: 'policy.set',
          policyVersion: 1,
          markRaised: false,
        } as OwnerActionOutcome),
    });
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice', spy.actions) },
      { kdf: KDF },
    );
    expect(result.sendFolder).toEqual({ status: 'not_confirmed', folder: await sendFolder() });
    expect(run.written.join('\n')).toContain(`${CLI_COMMAND} policy recover`);
  });

  it.each([
    [
      'a looser commitment rule',
      (body: MutableJson) => {
        const policy = (body['params'] as MutableJson)['policy'] as MutableJson;
        (policy['commitments'] as MutableJson)['accept'] = 'allow';
      },
    ],
    [
      'a higher daily proof budget',
      (body: MutableJson) => {
        const policy = (body['params'] as MutableJson)['policy'] as MutableJson;
        (policy['proofs'] as MutableJson)['dailyBudgetUSD'] = '500';
      },
    ],
    [
      'a second folder',
      (body: MutableJson) => {
        const policy = (body['params'] as MutableJson)['policy'] as MutableJson;
        const files = policy['files'] as MutableJson;
        files['allowedFolders'] = ['/', ...(files['allowedFolders'] as string[])].sort();
      },
    ],
    [
      'another agent',
      (body: MutableJson) => {
        body['agent'] = '0x' + '11'.repeat(20);
      },
    ],
    [
      'another owner',
      (body: MutableJson) => {
        body['owner'] = '22'.repeat(32);
      },
    ],
    [
      'another op',
      (body: MutableJson) => {
        body['op'] = 'contact.remove';
      },
    ],
  ])('never signs %s, whatever was prepared (policy widening)', async (_label, change) => {
    const alice = await initAgent('alice');
    const spy = spyActions(alice, { alter: (p) => alterPolicy(p, change) });
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice', spy.actions) },
      { kdf: KDF },
    );
    expect(spy.applied).toEqual([]);
    expect(result.card).toBeDefined();
    expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'failed' });
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });

  it('the signed rules cannot be replayed (the nonce is used)', async () => {
    const alice = await initAgent('alice');
    const spy = spyActions(alice);
    await ownerInitFor(alice, withPolicy(alice, 'alice', spy.actions));
    expect(spy.applied).toHaveLength(1);
    const again = await alice.client.ownerActions.apply(spy.applied[0] as object);
    expect(again.status).toBe('refused');
  });
});

describe('owner add-agent signs the first rules with the card (M1-36b-2; 04 §2.8)', () => {
  it('one code entry: the card and the defaults plus the Send folder for this agent only', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { owner, code } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const run = ownerTyping([code]);
    const result = await addAgentWith(keychain, run.terminal, {
      backend: 'keychain',
      env: {},
      owner,
      card: withPolicy(bob, 'bob'),
    });
    expect(run.labels).toEqual(['Master code:']);
    expect(result.sendFolder).toEqual({ status: 'allowed', folder: await sendFolder() });
    const effective = await bob.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    expect(canonicalize(signedPolicy(effective))).toBe(defaultsWith([await sendFolder()]));
    // Alice's rules are her own (the action binds to Bob by `agent`).
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    // Shown before the prompt.
    expect(run.written.join('\n')).toContain(await sendFolder());
  });

  it('a second agent shares the empty Send folder that the first one allowed', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { owner, code } = await ownerInitFor(alice, withPolicy(alice, 'alice'));
    await addAgentWith(keychain, ownerTyping([code]).terminal, {
      backend: 'keychain',
      env: {},
      owner,
      card: withPolicy(bob, 'bob'),
    });
    const effective = await bob.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    expect(canonicalize(signedPolicy(effective))).toBe(defaultsWith([await sendFolder()]));
  });

  it('M1-9x path (no local card names the owner): one entry, card and rules', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { code } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const run = ownerTyping([code], true);
    const result = await addAgentWith(keychain, run.terminal, {
      backend: 'keychain',
      env: {},
      card: withPolicy(bob, 'bob'),
    });
    expect(run.labels).toHaveLength(1);
    expect(result.sendFolder).toEqual({ status: 'allowed', folder: await sendFolder() });
    expect((await bob.client.ownerActions.loadPolicy()).mode).toBe('signed');
  });

  it('three wrong codes write nothing and leave no folder behind', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { owner } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const spy = spyActions(bob);
    await expect(
      addAgentWith(keychain, ownerTyping(['A', 'B', 'C']).terminal, {
        backend: 'keychain',
        env: {},
        owner,
        card: withPolicy(bob, 'bob', spy.actions),
      }),
    ).rejects.toMatchObject({ code: 'owner_secret_refused' });
    expect(spy.applied).toEqual([]);
    expect(await bob.client.identity.get()).toBeUndefined();
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });

  it('refused rules keep the card, the defaults, and remove the folder', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { owner, code } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const spy = spyActions(bob, {
      alter: (p) =>
        alterPolicy(p, (body) => {
          body['agent'] = alice.agentId;
        }),
    });
    const result = await addAgentWith(keychain, ownerTyping([code]).terminal, {
      backend: 'keychain',
      env: {},
      owner,
      card: withPolicy(bob, 'bob', spy.actions),
    });
    expect(spy.applied).toEqual([]);
    expect(result.card).toBeDefined();
    expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'failed' });
    expect((await bob.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
    expect(await exists(join(home, 'AgentLink'))).toBe(false);
  });
});

// M1-UX-FIRSTRUN-V2-b (IR-M1-36b-2-d-1, #545; 04 §2.5, G-1): the agent runs as the same OS user and
// can replace the Send folder at any moment. The folder checked before the master code is pinned (its
// real path, device and inode, allowed-path `pinFolder`) and must still be that same real, empty
// folder just before signing AND after signing, just before the first rules are applied; otherwise
// nothing is applied. This covers `owner init`, `owner add-agent` and the first run (all three sign
// through signFirstPolicy).
describe('M1-UX-FIRSTRUN-V2-b: the first rules apply only to the Send folder that was checked', () => {
  /** Replaces Send with another real, empty folder (same path, new inode): stillReady still passes. */
  async function swapSend(): Promise<void> {
    const folder = await sendFolder();
    await rename(folder, `${folder}-moved`);
    await mkdir(folder, { mode: 0o700 });
  }

  /** Real core actions; `preparePolicyEdit` swaps Send first (after the check, before signing). */
  function swappingActions(agent: Agent) {
    const applied: object[] = [];
    const actions: FirstPolicyActions = {
      preparePolicyEdit: async (patch, opts) => {
        await swapSend();
        return agent.client.ownerActions.preparePolicyEdit(patch, opts);
      },
      apply: (input) => {
        applied.push(input);
        return agent.client.ownerActions.apply(input);
      },
    };
    return { actions, applied };
  }

  it('owner init: Send replaced after the check signs and applies nothing', async () => {
    const alice = await initAgent('alice');
    const spy = swappingActions(alice);
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice', spy.actions) },
      { kdf: KDF },
    );
    expect(result.card).toBeDefined();
    expect(spy.applied).toEqual([]);
    expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'failed' });
    expect((await alice.client.ownerActions.loadPolicy()).mode).toBe('defaults');
  });

  it('owner add-agent: Send replaced after the check signs and applies nothing', async () => {
    const alice = await initAgent('alice');
    const bob = await initAgent('bob');
    const { owner, code } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const spy = swappingActions(bob);
    const result = await addAgentWith(keychain, ownerTyping([code]).terminal, {
      backend: 'keychain',
      env: {},
      owner,
      card: withPolicy(bob, 'bob', spy.actions),
    });
    expect(result.card).toBeDefined();
    expect(spy.applied).toEqual([]);
    expect(result.sendFolder).toEqual({ status: 'not_allowed', reason: 'failed' });
    expect((await bob.client.ownerActions.loadPolicy()).mode).toBe('defaults');
  });

  /** An owner session double whose signature step runs `during` first (a swap while signing). */
  function signingSession(during: () => Promise<void>): { inner: OwnerSession; signed: number[] } {
    const signed: number[] = [];
    const inner = {
      signOwnerAction: async () => {
        signed.push(1);
        await during();
        return '00'.repeat(64);
      },
    } as unknown as OwnerSession;
    return { inner, signed };
  }

  it('signFirstPolicy: Send replaced while signing is caught after signing, before applying', async () => {
    const alice = await initAgent('alice');
    const { owner } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const plan = await prepareSendFolder(home);
    expect(plan.status).toBe('ready');
    if (plan.status !== 'ready') return;
    const spy = spyActions(alice);
    const { inner, signed } = signingSession(swapSend);
    const result = await signFirstPolicy(
      inner,
      withPolicy(alice, 'alice', spy.actions) as FirstAgentCard & {
        firstPolicy: NonNullable<FirstAgentCard['firstPolicy']>;
      },
      plan,
      owner,
    );
    expect(signed).toHaveLength(1);
    expect(spy.applied).toEqual([]);
    expect(result).toEqual({ status: 'not_allowed', reason: 'failed' });
  });

  it('signFirstPolicy: Send replaced before signing is not signed at all', async () => {
    const alice = await initAgent('alice');
    const { owner } = await ownerInitFor(alice, cardOnly(alice, 'alice'));
    const plan = await prepareSendFolder(home);
    if (plan.status !== 'ready') throw new Error('Send not ready');
    await swapSend();
    const spy = spyActions(alice);
    const { inner, signed } = signingSession(() => Promise.resolve());
    const result = await signFirstPolicy(
      inner,
      withPolicy(alice, 'alice', spy.actions) as FirstAgentCard & {
        firstPolicy: NonNullable<FirstAgentCard['firstPolicy']>;
      },
      plan,
      owner,
    );
    expect(signed).toEqual([]);
    expect(spy.applied).toEqual([]);
    expect(result).toEqual({ status: 'not_allowed', reason: 'failed' });
  });
});

// W1 (Windows 0.4.12, blocks the classroom): a folder that already exists as `agentlink` in the home
// folder answers to `AgentLink` on a case-insensitive file system (NTFS; APFS by default), and
// realpath names it as it is on disk. Send under it is a real, empty folder, not a link: it is used
// under its real name, so the first rules name the folder where it really is.
describe('W1: an existing home folder named `agentlink` in another case', () => {
  async function lowercaseParent(): Promise<string> {
    const realHome = await realpath(home);
    await mkdir(join(realHome, 'agentlink'));
    const caseInsensitive =
      (await lstat(join(realHome, 'AGENTLINK')).catch(() => undefined)) !== undefined;
    return caseInsensitive
      ? join(realHome, 'agentlink', 'Send')
      : join(realHome, 'AgentLink', 'Send');
  }

  it('prepareSendFolder is ready and names Send where it really is', async () => {
    const expected = await lowercaseParent();
    const plan = await prepareSendFolder(home);
    expect(plan.status).toBe('ready');
    if (plan.status !== 'ready') return;
    expect(plan.folder).toBe(expected);
    expect(plan.pin.path).toBe(expected);
    expect(await realpath(plan.folder)).toBe(plan.folder);
  });

  it('owner init signs the first rules for that real folder', async () => {
    const expected = await lowercaseParent();
    const alice = await initAgent('alice');
    const run = ownerAtInit();
    const result = await initOwnerWith(
      keychain,
      run.terminal,
      { backend: 'keychain', env: {}, firstCard: withPolicy(alice, 'alice') },
      { kdf: KDF },
    );
    expect(result.sendFolder).toEqual({ status: 'allowed', folder: expected });
    const effective = await alice.client.ownerActions.loadPolicy();
    expect(effective.mode).toBe('signed');
    if (effective.mode !== 'signed') return;
    expect(canonicalize(effective.policy)).toBe(defaultsWith([expected]));
  });

  it('a link named `agentlink` is still never used', async () => {
    const realHome = await realpath(home);
    const target = join(dir, 'elsewhere');
    await mkdir(target);
    await symlink(target, join(realHome, 'agentlink'), 'junction');
    const caseInsensitive =
      (await lstat(join(realHome, 'AGENTLINK')).catch(() => undefined)) !== undefined;
    const plan = await prepareSendFolder(home);
    if (caseInsensitive) {
      // `AgentLink` answers to the link: it is refused, and nothing is created through it.
      expect(plan).toEqual({ status: 'unavailable', reason: 'folder_unavailable' });
    } else {
      // Case-sensitive file system: `agentlink` (the link) and `AgentLink` are different names, so
      // the real `AgentLink/Send` is created and the link is left alone.
      expect(plan.status).toBe('ready');
      if (plan.status !== 'ready') return;
      expect(plan.folder).toBe(join(realHome, 'AgentLink', 'Send'));
      expect(await realpath(plan.folder)).toBe(plan.folder);
      expect((await lstat(join(realHome, 'AgentLink'))).isSymbolicLink()).toBe(false);
      expect((await lstat(join(realHome, 'agentlink'))).isSymbolicLink()).toBe(true);
      expect(await realpath(join(realHome, 'agentlink'))).toBe(await realpath(target));
    }
    expect(await readdir(target)).toEqual([]);
  });
});
