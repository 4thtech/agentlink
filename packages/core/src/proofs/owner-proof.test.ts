// PROOF-ADD-OWN-a ("Add proof" on the owner's own sent messages; 04 §2.5.3, 06 §2.4, 08 §1; I-4,
// I-5, I-6, I-7): the core flow behind the local app's `/api/ui/proofs/add`, `/add/send` and
// `/add/cancel`, end to end between two real cores on the in-memory Notary.
//
// - `prepare` runs every notarize pre-check and ALWAYS creates one pending `agentlink_notarize`
//   request (even when the rules say Allowed: no silent charge; Q2, recommended option), idempotent
//   on the page's `requestId`. Nothing is signed or charged. The review carries IDs, the fee and the
//   contact ID only: never message text.
// - `send` runs only a request the owner approved (the §19 pay sheet, 04 §2.5.3) and uses it once,
//   whatever the rules say; an AI that reuses the same approval ID gets no second Record or charge.
// - `cancel` takes authority away only.
import { parseJson, type JsonObject, type KeyStore } from '@4thtech-io/crypto';
import { MemoryKeyStore, MemoryOwnerKeyStore } from '@4thtech-io/crypto/testing';
import { createLogger } from '@4thtech-io/log';
import { defaultPolicy, PROOF_TRIGGERS, type Policy } from '@4thtech-io/types';
import { wrapEnvelope, type PublishOutcome } from '@4thtech-io/transport-nostr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentLinkClient } from '../client.js';
import { computeActionDigest } from '../owner-action.js';
import { rememberContactRules } from '../pay-confirm.js';
import { MemoryStore } from '../store/memory-store.js';
import { FakeNotary, FEE_UNITS } from '../testing/chain.js';
import {
  FakeClock,
  RecordingApprovalChannel,
  TestStoreCipher,
  passphrase,
  seed,
} from '../testing/fixtures.js';
import { pairWith, type TestOwner } from '../testing/envelopes.js';
import { MemoryPolicyMark, newNonce, ownerHex, signWith } from '../testing/owner.js';
import type { TransportFactory } from '../transport.js';
import { OWNER_PROOF_CHOICES } from './owner-proof.js';

vi.setConfig({ testTimeout: 60_000 });

let clock: FakeClock;
let chain: FakeNotary;

const relayFactory: TransportFactory = (deps) => ({
  wrap: (envelope, recipients, keys) => wrapEnvelope(envelope, recipients, keys, { now: deps.now }),
  publish: (_event, relays) =>
    Promise.resolve({
      results: relays.map((relay) => ({ relay, ok: true, reason: 'ok' as const })),
      acked: [...relays],
      sent: true,
    } as PublishOutcome),
});

interface Agent {
  readonly client: AgentLinkClient;
  readonly store: MemoryStore;
  readonly cipher: TestStoreCipher;
  readonly keyStore: KeyStore;
  readonly owner: TestOwner;
  readonly id: string;
  readonly lines: string[];
  policyVersion: number;
}

const RELAYS = Object.freeze(['wss://one.relay-alpha.net', 'wss://two.relay-alpha.net']);
const ownerA = new MemoryOwnerKeyStore(seed(261), passphrase());
const ownerB = new MemoryOwnerKeyStore(seed(262), passphrase());
/** A canary: the message text must never reach a review, a result or a log line (I-5, I-7). */
const TEXT = 'CANARY-OWNPROOF handover at 15:00 for 900 EUR';
const REQ = 'req_0123456789abcdef';

async function openAgent(n: number, owner: TestOwner, name: string): Promise<Agent> {
  const store = new MemoryStore();
  const cipher = new TestStoreCipher();
  const keyStore = new MemoryKeyStore(seed(n), { nowSeconds: () => clock.now() });
  const lines: string[] = [];
  const client = await AgentLinkClient.create({
    keyStore,
    store,
    cipher,
    approvals: new RecordingApprovalChannel(),
    clock: clock.now,
    transport: relayFactory,
    policyMark: new MemoryPolicyMark(),
    logger: createLogger({ name: 'core', level: 'debug', sink: (_l, line) => lines.push(line) }),
    proofs: chain.platform(),
  });
  await client.identity.init({
    owner: await owner.unlock(passphrase()),
    ownerKeys: await owner.getPublicKeys(),
    name,
    relays: RELAYS,
  });
  return { client, store, cipher, keyStore, owner, id: client.agentId, lines, policyVersion: 0 };
}

async function signedOwner(agent: Agent, op: string, params: JsonObject) {
  return JSON.stringify(
    await signWith(agent.owner, {
      v: 1,
      agent: agent.id,
      owner: await ownerHex(agent.owner),
      op,
      params,
      nonce: newNonce(),
      issuedAt: clock.t,
      expiresAt: clock.t + 600,
    }),
  );
}

async function setPolicy(agent: Agent, edit: (p: Policy) => void): Promise<void> {
  const policy = defaultPolicy();
  edit(policy);
  agent.policyVersion += 1;
  const r = await agent.client.ownerActions.apply(
    await signedOwner(agent, 'policy.set', {
      version: agent.policyVersion,
      policy: policy as unknown as JsonObject,
    }),
  );
  expect(r).toMatchObject({ status: 'applied' });
}

/** The owner's approval.decide over the stored action (what the pay sheet signs, 04 §2.5.3). */
async function approve(agent: Agent, approvalId: string) {
  const row = await agent.store.transaction((tx) =>
    tx.get('approvals', { approval_id: approvalId }),
  );
  const text = await agent.cipher.open(
    { table: 'approvals', column: 'action_json', rowKey: JSON.stringify([approvalId]) },
    row!.action_json,
  );
  const r = await agent.client.ownerActions.apply(
    await signedOwner(agent, 'approval.decide', {
      approvalId,
      actionDigest: computeActionDigest(parseJson(text)),
      decision: 'approve',
    }),
  );
  expect(r).toMatchObject({ status: 'applied' });
}

async function twoAgents() {
  const a = await openAgent(71, ownerA, 'alice');
  const b = await openAgent(72, ownerB, 'bob');
  await pairWith(clock, a, b);
  await pairWith(clock, b, a);
  chain.fund(a.id, 10n * FEE_UNITS);
  return { a, b };
}

async function sendText(from: Agent, to: Agent, text = TEXT): Promise<string> {
  const sent = await from.client.sendMessage({ to: to.id, text });
  if (sent.status !== 'ok') throw new Error('test: send failed');
  return sent.envelopeId;
}

const proofRows = (agent: Agent) => agent.store.transaction((tx) => tx.select('proofs'));
const ledger = (agent: Agent) => agent.store.transaction((tx) => tx.select('budget_ledger'));
const approvalRows = (agent: Agent) => agent.store.transaction((tx) => tx.select('approvals'));

/** Prepares and approves an owner proof; returns its approval ID. */
async function preparedAndApproved(a: Agent, envelopeId: string, requestId = REQ) {
  const review = await a.client.ownerProof().prepare({ envelopeId, requestId });
  expect(review).toMatchObject({ status: 'review' });
  const approvalId = (review as { approvalId: string }).approvalId;
  await approve(a, approvalId);
  return approvalId;
}

beforeEach(() => {
  clock = new FakeClock();
  chain = new FakeNotary(clock.now);
});

describe('prepare: one pending request, every notarize pre-check, nothing signed', () => {
  it('rules say Allowed: still one pending request (no silent charge), the review has no text', async () => {
    // Q2 (recommended, not decided): inside the AI's limits too, always the pay sheet.
    expect(OWNER_PROOF_CHOICES.insideLimits).toBe('always_sheet');
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const review = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    expect(review).toMatchObject({
      status: 'review',
      approvalId: expect.stringMatching(/^apr_[A-Za-z0-9_-]{22}$/),
      actionDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
      expiresAt: expect.any(Number),
      approved: false,
      feeUsd: '0.1',
      contactId: b.id,
      requestReceipt: false,
    });
    expect(Object.keys(review).sort()).toEqual(
      [
        'status',
        'approvalId',
        'actionDigest',
        'expiresAt',
        'approved',
        'feeUsd',
        'contactId',
        'requestReceipt',
      ].sort(),
    );
    expect(JSON.stringify(review)).not.toContain('CANARY');
    const rows = await approvalRows(a);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'pending' });
    expect(await proofRows(a)).toEqual([]);
    expect(await ledger(a)).toEqual([]);
    expect(chain.calls.notarize).toBe(0);
    expect(a.lines.join('\n')).not.toContain('CANARY');
  });

  it('the same requestId again: the same request, never a second one', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const first = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    const again = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    expect(again).toEqual(first);
    expect(await approvalRows(a)).toHaveLength(1);
  });

  it('rules ask for approval: the same single pending request', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'approval';
    });
    const envelopeId = await sendText(a, b);
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toMatchObject({
      status: 'review',
    });
    expect(await approvalRows(a)).toHaveLength(1);
  });

  it('requestReceipt is bound by the action digest', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const plain = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    const asked = await a.client
      .ownerProof()
      .prepare({ envelopeId, requestId: 'req_receipt_000000001', requestReceipt: true });
    expect(asked).toMatchObject({ status: 'review', requestReceipt: true });
    expect((asked as { actionDigest: string }).actionDigest).not.toBe(
      (plain as { actionDigest: string }).actionDigest,
    );
    const stored = await a.client.approvalService.storedAction(
      (asked as { approvalId: string }).approvalId,
    );
    expect(stored?.args).toEqual({ envelopeId, requestReceipt: true });
  });

  it('a received message: refused, no request', async () => {
    const { a, b } = await twoAgents();
    await sendText(b, a, 'from bob');
    const theirs = await b.store.transaction(
      (tx) => tx.select('envelopes', { direction: 'out' })[0]!.envelope_id,
    );
    expect(await a.client.ownerProof().prepare({ envelopeId: theirs, requestId: REQ })).toEqual({
      status: 'rejected',
      code: 'ENVELOPE_NOT_FOUND',
    });
    expect(await approvalRows(a)).toEqual([]);
  });

  it('a failed (unsent) message: refused, no request', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    await a.store.transaction((tx) =>
      tx.update('envelopes', { envelope_id: envelopeId }, { state: 'refused' }),
    );
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toEqual({
      status: 'rejected',
      code: 'ENVELOPE_NOT_FOUND',
    });
    expect(await approvalRows(a)).toEqual([]);
  });

  it("another agent's envelope ID: refused, no request", async () => {
    const { a, b } = await twoAgents();
    const bobs = await sendText(b, a, 'bob to alice');
    const c = await openAgent(73, ownerB, 'carol');
    expect(await c.client.ownerProof().prepare({ envelopeId: bobs, requestId: REQ })).toEqual({
      status: 'rejected',
      code: 'ENVELOPE_NOT_FOUND',
    });
    expect(await approvalRows(c)).toEqual([]);
  });

  it('already recorded: already_recorded, no request, no second Record', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    expect(await a.client.notarize({ envelopeId })).toMatchObject({ status: 'ok' });
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toEqual({
      status: 'already_recorded',
    });
    expect(await approvalRows(a)).toEqual([]);
    expect(chain.calls.notarize).toBe(1);
  });

  it('Q1 (recommended, not decided): rules say Proofs: Never → proofs_off, no request', async () => {
    expect(OWNER_PROOF_CHOICES.whenProofsOff).toBe('unavailable');
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'deny';
    });
    const envelopeId = await sendText(a, b);
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toEqual({
      status: 'proofs_off',
    });
    expect(await approvalRows(a)).toEqual([]);
  });

  it('a hard ceiling still refuses up front: SPEND_CEILING, no request', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.perActionMaxUSD = '0.05';
      p.proofs.hardMaxPerActionUSD = '0.05';
    });
    const envelopeId = await sendText(a, b);
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toMatchObject({
      status: 'rejected',
      code: 'SPEND_CEILING',
    });
    expect(await approvalRows(a)).toEqual([]);
  });

  it('CONTACT_WAITING_OWNER is honoured: no request', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    await a.store.transaction((tx) =>
      tx.update('contacts', { contact_id: b.id }, { waiting_owner: 1 }),
    );
    expect(await a.client.ownerProof().prepare({ envelopeId, requestId: REQ })).toEqual({
      status: 'rejected',
      code: 'CONTACT_WAITING_OWNER',
    });
    expect(await approvalRows(a)).toEqual([]);
  });
});

describe('send: only an approved request, used once, whatever the rules say', () => {
  it('without the owner approval: refused, 0 signs, even when rules say Allowed', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const review = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    const approvalId = (review as { approvalId: string }).approvalId;
    expect(await a.client.ownerProof().send(approvalId)).toEqual({ status: 'not_approved' });
    expect(await proofRows(a)).toEqual([]);
    expect(chain.calls.notarize).toBe(0);
  });

  it('an unknown approval: not_a_proof, 0 signs', async () => {
    const { a } = await twoAgents();
    expect(await a.client.ownerProof().send(`apr_${'Z'.repeat(22)}`)).toEqual({
      status: 'not_a_proof',
    });
    expect(chain.calls.notarize).toBe(0);
  });

  it('rules Allowed: the approved send records once and USES the approval (not reusable)', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    expect(await a.client.ownerProof().send(approvalId)).toMatchObject({
      status: 'recorded',
      recordId: expect.stringMatching(/^0x[0-9a-f]{64}$/),
    });
    expect(chain.calls.notarize).toBe(1);
    const [entry] = await ledger(a);
    expect(entry).toMatchObject({ approval_id: approvalId });
    expect(await a.client.approvalService.read(approvalId)).toMatchObject({ status: 'used' });
    // A second send: no second Record, no second charge.
    expect(await a.client.ownerProof().send(approvalId)).toEqual({ status: 'used' });
    expect(chain.calls.notarize).toBe(1);
    expect(await ledger(a)).toHaveLength(1);
  });

  it('rules ask for approval: the approved send records once', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'approval';
    });
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    expect(await a.client.ownerProof().send(approvalId)).toMatchObject({ status: 'recorded' });
    expect(chain.calls.notarize).toBe(1);
    expect(await ledger(a)).toHaveLength(1);
  });

  it('owner sends first, then the AI reuses the approval ID: one Record, one charge', async () => {
    for (const rule of ['allow', 'approval'] as const) {
      clock = new FakeClock();
      chain = new FakeNotary(clock.now);
      const { a, b } = await twoAgents();
      await setPolicy(a, (p) => {
        p.proofs.notarize = rule;
      });
      const envelopeId = await sendText(a, b);
      const approvalId = await preparedAndApproved(a, envelopeId);
      expect(await a.client.ownerProof().send(approvalId)).toMatchObject({ status: 'recorded' });
      const ai = await a.client.notarize({ envelopeId, approvalId });
      expect(['ok', 'submitted', 'rejected']).toContain(ai.status);
      expect(chain.calls.notarize).toBe(1);
      expect(await ledger(a)).toHaveLength(1);
      expect((await proofRows(a)).filter((r) => r.status !== 'released')).toHaveLength(1);
    }
  });

  it('the AI uses the approval ID first, then the owner sends: one Record, one charge, used', async () => {
    for (const rule of ['allow', 'approval'] as const) {
      clock = new FakeClock();
      chain = new FakeNotary(clock.now);
      const { a, b } = await twoAgents();
      await setPolicy(a, (p) => {
        p.proofs.notarize = rule;
      });
      const envelopeId = await sendText(a, b);
      const approvalId = await preparedAndApproved(a, envelopeId);
      expect(await a.client.notarize({ envelopeId, approvalId })).toMatchObject({ status: 'ok' });
      const owner = await a.client.ownerProof().send(approvalId);
      expect(['recorded', 'used']).toContain(owner.status);
      expect(chain.calls.notarize).toBe(1);
      expect(await ledger(a)).toHaveLength(1);
      // Single use either way: the approval can never run anything again.
      expect(['used', 'void']).toContain((await a.client.approvalService.read(approvalId)).status);
      expect(await a.client.ownerProof().send(approvalId)).toEqual({ status: 'used' });
      expect(chain.calls.notarize).toBe(1);
    }
  });

  it('the AI races the owner send with the same approval ID: one Record, one charge', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    await Promise.all([
      a.client.ownerProof().send(approvalId),
      a.client.notarize({ envelopeId, approvalId }),
    ]);
    expect(chain.calls.notarize).toBe(1);
    expect(await ledger(a)).toHaveLength(1);
    expect(['used', 'void']).toContain((await a.client.approvalService.read(approvalId)).status);
  });

  it('a daily budget that now refuses: the approved send signs nothing', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    await setPolicy(a, (p) => {
      p.proofs.dailyBudgetUSD = '0.05';
      p.proofs.hardDailyUSD = '0.05';
    });
    expect(await a.client.ownerProof().send(approvalId)).toMatchObject({
      status: 'rejected',
      code: 'SPEND_CEILING',
    });
    expect(chain.calls.notarize).toBe(0);
  });

  it('the result carries no text, URL or salt; nothing of the message is logged', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    const sent = await a.client.ownerProof().send(approvalId);
    expect(Object.keys(sent).sort()).toEqual(['confirmed', 'recordId', 'status']);
    const text = JSON.stringify(sent) + a.lines.join('\n');
    expect(text).not.toContain('CANARY');
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/salt/i);
  });
});

describe('cancel: takes authority away only', () => {
  it('a pending request: cancelled; send afterwards signs nothing', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const review = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    const approvalId = (review as { approvalId: string }).approvalId;
    expect(await a.client.ownerProof().cancel(approvalId)).toBe('cancelled');
    expect(await a.client.ownerProof().cancel(approvalId)).toBe('not_pending');
    expect(await a.client.ownerProof().send(approvalId)).toEqual({ status: 'not_approved' });
    expect(chain.calls.notarize).toBe(0);
  });

  it('an approved request never sent: cancelled; a used one: not_pending', async () => {
    const { a, b } = await twoAgents();
    const one = await sendText(a, b, 'one');
    const approved = await preparedAndApproved(a, one);
    expect(await a.client.ownerProof().cancel(approved)).toBe('cancelled');
    expect(await a.client.ownerProof().send(approved)).toEqual({ status: 'not_approved' });
    const two = await sendText(a, b, 'two');
    const used = await preparedAndApproved(a, two, 'req_second_000000001');
    expect(await a.client.ownerProof().send(used)).toMatchObject({ status: 'recorded' });
    expect(await a.client.ownerProof().cancel(used)).toBe('not_pending');
  });

  it('a request that is not a proof: not_a_proof', async () => {
    const { a, b } = await twoAgents();
    const ask = await a.client.proposeTerms({
      to: b.id,
      statement: 'deliver on Friday',
      recordWhenAccepted: true,
    });
    expect(ask.status).toBe('pending_approval');
    const approvalId = (ask as { approvalId: string }).approvalId;
    expect(await a.client.ownerProof().cancel(approvalId)).toBe('not_a_proof');
    expect(await a.client.ownerProof().send(approvalId)).toEqual({ status: 'not_a_proof' });
  });
});

// Fable audit of PROOF-ADD-OWN-a (findings 1-4).
describe('owner-started mark: no "Remember for this contact", cancel only voids owner-started proofs', () => {
  const ownerStarted = 'proofs.ownerStarted';
  const triggersOf = (action: { context: unknown } | undefined) =>
    (action?.context as { triggers?: unknown } | undefined)?.triggers;

  /** An AI-prepared notarize request (rules ask), as the AI's tool makes it. */
  async function aiRequest(a: Agent, envelopeId: string, chainId?: number) {
    const r = await a.client.notarize({
      envelopeId,
      ...(chainId === undefined ? {} : { chainId }),
    });
    expect(r).toMatchObject({ status: 'pending_approval' });
    return (r as { approvalId: string }).approvalId;
  }

  it('finding 1: rules Allowed → the request is marked proofs.ownerStarted only; Remember is not offered', async () => {
    expect(PROOF_TRIGGERS as readonly string[]).toContain(ownerStarted);
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const review = await a.client.ownerProof().prepare({ envelopeId, requestId: REQ });
    const approvalId = (review as { approvalId: string }).approvalId;
    const action = await a.client.approvalService.storedAction(approvalId);
    expect(triggersOf(action)).toEqual([ownerStarted]);
    // Never a standing per-contact `notarize: allow` from the owner's own Add proof.
    expect(rememberContactRules(defaultPolicy(), action)).toBeNull();
  });

  it('finding 1: rules Ask → marked too (no Remember), and the AI may still use the owner-approved ID once', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'approval';
    });
    const envelopeId = await sendText(a, b);
    const approvalId = await preparedAndApproved(a, envelopeId);
    const action = await a.client.approvalService.storedAction(approvalId);
    expect(triggersOf(action)).toEqual(['proofs.notarize', ownerStarted]);
    const policy = defaultPolicy();
    policy.proofs.notarize = 'approval';
    expect(rememberContactRules(policy, action)).toBeNull();
    // 04 §2.5.3: the AI's own call with that ID for exactly this action: one Record, one charge.
    expect(await a.client.notarize({ envelopeId, approvalId })).toMatchObject({ status: 'ok' });
    expect(await a.client.notarize({ envelopeId, approvalId })).toMatchObject({ status: 'ok' });
    expect(chain.calls.notarize).toBe(1);
    expect(await ledger(a)).toHaveLength(1);
  });

  it('finding 2: ProofService.cancelOwnerProof voids no request that is not an owner-started proof', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'approval';
    });
    const envelopeId = await sendText(a, b);
    const aiNotarize = await aiRequest(a, envelopeId);
    // Another tool's request (a message with a proof), as the AI's agentlink_send stores it.
    const stored = await a.client.approvalService.storedAction(aiNotarize);
    const context = stored!.context as { counterparty: unknown; fee: unknown };
    const other = await a.client.approvalService.request({
      action: {
        tool: 'agentlink_send',
        args: { to: b.id, text: 'x', notarize: true },
        context: {
          triggers: ['proofs.notarize'],
          counterparty: context.counterparty,
          file: null,
          fee: context.fee,
        },
      },
      summary: 'Send a message to bob with a proof for 0.1 USD',
    });
    for (const id of [aiNotarize, other.approvalId]) {
      expect(await a.client.proofs.cancelOwnerProof(id)).toBe(false);
      expect(await a.client.approvalService.read(id)).toMatchObject({ status: 'pending' });
    }
  });

  it('finding 3: the app cancel (and send) refuse an AI-prepared notarize request, with or without a chain', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.proofs.notarize = 'approval';
    });
    const one = await sendText(a, b, 'one');
    const two = await sendText(a, b, 'two');
    const plain = await aiRequest(a, one);
    const withChain = await aiRequest(a, two, chain.config.chainId);
    expect((await a.client.approvalService.storedAction(withChain))?.args).toHaveProperty('chain');
    for (const id of [plain, withChain]) {
      expect(await a.client.ownerProof().cancel(id)).toBe('not_a_proof');
      expect(await a.client.approvalService.read(id)).toMatchObject({ status: 'pending' });
      expect(await a.client.ownerProof().send(id)).toEqual({ status: 'not_a_proof' });
    }
    expect(chain.calls.notarize).toBe(0);
  });

  it('finding 4: a new Add proof sheet voids the earlier pending owner-started requests of the envelope', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const other = await sendText(a, b, 'other');
    const ids: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const review = await a.client
        .ownerProof()
        .prepare({ envelopeId, requestId: `req_cap_${String(i).padStart(12, '0')}` });
      expect(review).toMatchObject({ status: 'review' });
      ids.push((review as { approvalId: string }).approvalId);
    }
    const kept = await a.client
      .ownerProof()
      .prepare({ envelopeId: other, requestId: 'req_cap_other_00001' });
    const open = (await approvalRows(a)).filter((r) => r.status === 'pending');
    expect(open.map((r) => r.approval_id).sort()).toEqual(
      [ids[3]!, (kept as { approvalId: string }).approvalId].sort(),
    );
    for (const id of ids.slice(0, 3)) {
      expect(await a.client.ownerProof().send(id)).toEqual({ status: 'not_approved' });
    }
    // The page's retry with the same requestId still answers its (open) request.
    expect(
      await a.client
        .ownerProof()
        .prepare({ envelopeId, requestId: `req_cap_${'3'.padStart(12, '0')}` }),
    ).toMatchObject({ status: 'review', approvalId: ids[3] });
  });

  it('round 2 L1: a new sheet also voids an earlier APPROVED, unused owner-started request of the envelope', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const other = await sendText(a, b, 'other');
    const older = await preparedAndApproved(a, envelopeId, 'req_l1_older_000001');
    const kept = await preparedAndApproved(a, other, 'req_l1_other_000001');
    const review = await a.client
      .ownerProof()
      .prepare({ envelopeId, requestId: 'req_l1_newer_000001' });
    expect(review).toMatchObject({ status: 'review' });
    // The stored row is void (the read view reports an unscoped void row as `used`).
    const rows = await approvalRows(a);
    expect(rows.find((r) => r.approval_id === older)).toMatchObject({ status: 'void' });
    expect(await a.client.approvalService.read(older)).not.toMatchObject({ status: 'approved' });
    // Another envelope's approved sheet is untouched.
    expect(rows.find((r) => r.approval_id === kept)).toMatchObject({ status: 'approved' });
    expect(await a.client.approvalService.read(kept)).toMatchObject({ status: 'approved' });
    // The older approved sheet can no longer be used: nothing signed, nothing charged.
    expect(await a.client.ownerProof().send(older)).toEqual({ status: 'not_approved' });
    expect(chain.calls.notarize).toBe(0);
    expect(await ledger(a)).toHaveLength(0);
  });

  it('round 2 L2: two simultaneous sheets for one envelope leave exactly one open', async () => {
    const { a, b } = await twoAgents();
    const envelopeId = await sendText(a, b);
    const reviews = await Promise.all(
      [0, 1, 2].map((i) =>
        a.client
          .ownerProof()
          .prepare({ envelopeId, requestId: `req_l2_race_${String(i).padStart(8, '0')}` }),
      ),
    );
    for (const r of reviews) expect(r).toMatchObject({ status: 'review' });
    const open = (await approvalRows(a)).filter(
      (r) => r.status === 'pending' || r.status === 'approved',
    );
    expect(open).toHaveLength(1);
  });
});

describe('fence (I-4): no MCP tool, tool schema or agent path reaches the owner flow', () => {
  it('only client.ts imports owner-proof.ts, and the core index does not export it', async () => {
    const sources = import.meta.glob(['../**/*.ts', '!../**/*.test.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    const importers = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith('/owner-proof.ts') && text.includes('owner-proof'))
      .map(([path]) => path.replace(/^\.\.\//, ''));
    expect(importers).toEqual(['client.ts']);
    const core = await import('../index.js');
    expect(Object.keys(core).some((k) => /ownerproof/i.test(k))).toBe(false);
  });

  it('no MCP tool name is about the owner proof flow', async () => {
    const { MCP_TOOL_NAMES } = await import('@4thtech-io/types');
    expect(MCP_TOOL_NAMES.some((n) => /owner|add_proof|proof_add/i.test(n))).toBe(false);
  });
});
