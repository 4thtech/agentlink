// AGREE-CORE (D-160 "Ask to confirm"; 04 §3.4 "Statement asks", "Withdraw"; 04 §3.4.2 scope
// `recordWhenAccepted`, void rules 7 and 8; 06 §2.2a): a statement ask is a firm offer whose Record
// is deferred until the contact's valid `accept` of exactly that version arrives. Two real cores
// per test, as terms-notarize.test.ts: signed envelopes, pairing, owner-signed approvals, records
// and receipts on the in-memory Notary.
//
// Covered: the Record runs once, only after the accept; no Record and no charge on decline,
// expiry, withdraw, change and a crossing accept; a superseded accept stored, never recorded; the
// lock after a valid accept; the record window (accept createdAt + 48 h) and the receipt window
// (+72 h); spending checks again at claim time with no new approval; withdraw only on unrecorded
// offers; the receiver's TERMS_WITHDRAWN and its voided receipt; a final decline (TERMS_DECLINED);
// statement-shaped terms, counters and notarize refused; validUntil at most 7 days; ASK_LIMIT;
// never approved by policy on either side; no statement text in results or log lines (I-5).
import { parseJson, termsHash, type JsonObject, type KeyStore } from '@4thtech-io/crypto';
import { MemoryKeyStore, MemoryOwnerKeyStore } from '@4thtech-io/crypto/testing';
import { RECORD_KIND } from '@4thtech-io/chain';
import { RECORD_DEADLINE_SECONDS } from './service.js';
import { createLogger } from '@4thtech-io/log';
import {
  approvalActionSchema,
  defaultPolicy,
  isStatementTerms,
  statementTermsInput,
  type Policy,
  type Terms,
} from '@4thtech-io/types';
import { wrapEnvelope, type PublishOutcome } from '@4thtech-io/transport-nostr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentLinkClient } from '../client.js';
import { checkCommitmentBinding } from '../commitments.js';
import { computeActionDigest } from '../owner-action.js';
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
import {
  ASK_LIMIT_PER_CONTACT,
  ASK_LIMIT_TOTAL,
  RECEIPT_WINDOW_SECONDS,
  RECORD_WINDOW_SECONDS,
} from '../terms-statement.js';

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
const ownerA = new MemoryOwnerKeyStore(seed(241), passphrase());
const ownerB = new MemoryOwnerKeyStore(seed(242), passphrase());

/** The asker's own text: never in a summary, a result, an error or a log line (I-5, I-7). */
const STATEMENT = 'CANARY-STATEMENT delivery on 15 Dec for 500 EUR';
const DAY = 86_400;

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

const delivered = new WeakMap<Agent, Set<string>>();

/** Hands every envelope `from` stored for `to` and not yet handed over to `to`'s receive path. */
async function deliver(from: Agent, to: Agent) {
  const seen = delivered.get(to) ?? new Set<string>();
  delivered.set(to, seen);
  const rows = await from.store.transaction((tx) =>
    tx.select('envelopes', { direction: 'out', contact_id: to.id }),
  );
  for (const row of rows) {
    if (seen.has(row.envelope_id) || row.envelope_json === null) continue;
    seen.add(row.envelope_id);
    await to.client.envelopes.receive({ envelope: parseJson(row.envelope_json) });
  }
  const reports = await to.client.envelopes.processReceived();
  await to.client.proofs.processInbound(reports);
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

async function storedAction(agent: Agent, approvalId: string): Promise<Record<string, unknown>> {
  const row = await agent.store.transaction((tx) =>
    tx.get('approvals', { approval_id: approvalId }),
  );
  const text = await agent.cipher.open(
    { table: 'approvals', column: 'action_json', rowKey: JSON.stringify([approvalId]) },
    row!.action_json,
  );
  return parseJson(text) as Record<string, unknown>;
}

async function approve(agent: Agent, approvalId: string) {
  const r = await agent.client.ownerActions.apply(
    await signedOwner(agent, 'approval.decide', {
      approvalId,
      actionDigest: computeActionDigest((await storedAction(agent, approvalId)) as JsonObject),
      decision: 'approve',
    }),
  );
  expect(r).toMatchObject({ status: 'applied' });
}

let nextSeed = 60;
async function twoAgents() {
  const a = await openAgent(nextSeed++, ownerA, 'alice');
  const b = await openAgent(nextSeed++, ownerB, 'bob');
  await pairWith(clock, a, b);
  await pairWith(clock, b, a);
  chain.fund(a.id, 10n * FEE_UNITS);
  chain.fund(b.id, 10n * FEE_UNITS);
  return { a, b };
}

type Loose = Record<string, unknown>;
const field = <T>(value: unknown, key: string): T => (value as Loose)[key] as T;

const approvals = (agent: Agent) => agent.store.transaction((tx) => tx.select('approvals'));
const outOfType = (agent: Agent, type: string) =>
  agent.store.transaction((tx) => tx.select('envelopes', { direction: 'out', type }));
const inOfType = (agent: Agent, type: string) =>
  agent.store.transaction((tx) => tx.select('envelopes', { direction: 'in', type, state: 'ok' }));
const ledger = (agent: Agent) => agent.store.transaction((tx) => tx.select('budget_ledger'));
const part = (agent: Agent, approvalId: string, p: 'envelope' | 'record' | 'receipt') =>
  agent.store.transaction((tx) => tx.get('commitment_parts', { approval_id: approvalId, part: p }));
const offerRecords = () =>
  [...chain.records.values()].filter((r) => r.record.kind === RECORD_KIND.OFFER);
const utc = (seconds: number) => new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** No statement text anywhere in a result, nor in either side's log lines (I-5, I-7). */
function noStatementText(...values: unknown[]): void {
  for (const v of values) expect(JSON.stringify(v)).not.toContain('CANARY');
}

/** A result without `card.terms`, the one place the sheet shows the exact stored statement. */
function withoutCardTerms(value: unknown): unknown {
  const copy = structuredClone(value) as Loose;
  const card = copy.card as Loose | undefined;
  if (card !== undefined) delete card.terms;
  return copy;
}

/** Alice asks Bob to confirm STATEMENT; her owner approves; the offer goes out unrecorded. */
async function asked(a: Agent, b: Agent, extra: Loose = {}) {
  const args = { to: b.id, statement: STATEMENT, recordWhenAccepted: true, ...extra };
  const pending = await a.client.proposeTerms(args as never);
  expect(pending.status).toBe('pending_approval');
  const approvalId = field<string>(pending, 'approvalId');
  await approve(a, approvalId);
  const sent = await a.client.proposeTerms({ ...args, approvalId } as never);
  expect(sent).toMatchObject({ status: 'ok', recordWhenAccepted: true });
  return { args, pending, approvalId, sent, offerId: field<string>(sent, 'envelopeId') };
}

/** Bob confirms (accepts) Alice's offer with his owner's one approval. */
async function confirmed(b: Agent, offerId: string) {
  const pending = await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' });
  expect(pending.status).toBe('pending_approval');
  const approvalId = field<string>(pending, 'approvalId');
  await approve(b, approvalId);
  const accepted = await b.client.respondToTerms({
    envelopeId: offerId,
    decision: 'accept',
    approvalId,
  });
  expect(accepted).toMatchObject({ status: 'ok', decision: 'accept' });
  return { pending, approvalId, accepted };
}

beforeEach(() => {
  clock = new FakeClock();
  chain = new FakeNotary(clock.now);
});

describe('statement shape (04 §3.4 "Statement asks")', () => {
  it('maps a statement exactly and recognises only that shape', () => {
    const input = statementTermsInput(STATEMENT);
    expect(input).toEqual({
      subject: STATEMENT,
      deliverables: [{ description: STATEMENT, by: 'me' }],
    });
    const me = '0x1111111111111111111111111111111111111111';
    const them = '0x2222222222222222222222222222222222222222';
    const base: Terms = {
      termsId: 'AAAAAAAAAAAAAAAAAAAAAA',
      version: 1,
      parties: [me, them],
      subject: STATEMENT,
      deliverables: [{ id: 'd1', description: STATEMENT, by: me, plaintextSha256: null }],
      price: null,
      deadlines: [],
      validUntil: 1_800_000_000,
      previousTermsHash: null,
    };
    expect(isStatementTerms(base, me)).toBe(true);
    // The offerer delivers it: the same terms sent by the other party are not its statement.
    expect(isStatementTerms(base, them)).toBe(false);
    // Near-statements are ordinary terms (04 §3.4 "Where the line is").
    expect(isStatementTerms({ ...base, subject: `${STATEMENT}.` }, me)).toBe(false);
    expect(
      isStatementTerms({ ...base, price: { amount: '1.00', currency: 'USD', payer: them } }, me),
    ).toBe(false);
    expect(
      isStatementTerms(
        { ...base, deadlines: [{ ref: 'd1', due: '2027-01-01T00:00:00Z' }] } as never,
        me,
      ),
    ).toBe(false);
    expect(
      isStatementTerms(
        {
          ...base,
          deliverables: [
            ...base.deliverables,
            { id: 'd2', description: 'x', by: me, plaintextSha256: null },
          ],
        },
        me,
      ),
    ).toBe(false);
    expect(
      isStatementTerms({ ...base, deliverables: [{ ...base.deliverables[0]!, id: 'x1' }] }, me),
    ).toBe(false);
  });
});

describe('Ask to confirm: recorded only after the confirm (04 §3.4.2 recordWhenAccepted)', () => {
  it('one approval each; the Record runs once, after the accept; the receipt follows; nothing charged before', async () => {
    const { a, b } = await twoAgents();
    const { pending, approvalId, sent, offerId } = await asked(a, b);
    // The sheet shows the exact stored statement (context.terms, card.terms); nothing else does.
    noStatementText(withoutCardTerms(pending), sent);
    expect(field<Loose>(pending, 'card')).toMatchObject({
      decision: 'offer',
      autoAccept: 'statement',
      parts: ['offer_envelope', 'offer_record'],
    });
    const action = await storedAction(a, approvalId);
    const scope = field<Loose>(field<Loose>(action, 'context'), 'scope');
    expect(scope).toMatchObject({ decision: 'offer', notarize: true, recordWhenAccepted: true });
    const terms = field<Terms>(field<Loose>(action, 'context'), 'terms');
    expect(terms.validUntil).toBe(clock.t + 7 * DAY);
    expect(field<number>(scope, 'expiresAt')).toBe(terms.validUntil + RECORD_WINDOW_SECONDS);
    expect(field<Loose>(action, 'args')).toEqual({
      to: b.id,
      statement: STATEMENT,
      recordWhenAccepted: true,
    });
    // Sent at once, unrecorded: nothing signed, held or charged.
    expect(await outOfType(a, 'offer')).toHaveLength(1);
    expect(sent).not.toHaveProperty('proof');
    expect(chain.calls.notarize).toBe(0);
    expect(await ledger(a)).toEqual([]);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'unclaimed' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({
      side: 'asker',
      state: 'waiting',
    });
    // A repeat with the same approval sends nothing more and records nothing: it reports that one
    // ask in its current state (AGREE-E2E f; Fable 0.5.21 L3).
    expect(
      await a.client.proposeTerms({ ...(await asArgs(b)), approvalId } as never),
    ).toMatchObject({ status: 'ok', envelopeId: offerId, askState: 'waiting' });
    expect(await outOfType(a, 'offer')).toHaveLength(1);
    // Nothing runs before the accept arrives.
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(0);

    await deliver(a, b);
    expect(await b.client.terms.askState(offerId)).toMatchObject({
      side: 'confirmer',
      state: 'open',
    });
    const { pending: bPending, approvalId: bApproval } = await confirmed(b, offerId);
    noStatementText(withoutCardTerms(bPending));
    expect(field<Loose>(bPending, 'card')).toMatchObject({
      decision: 'accept',
      autoAccept: 'statement',
      parts: ['accept_envelope', 'accepted_receipt'],
      fee: null,
    });
    const bScope = field<Loose>(field<Loose>(await storedAction(b, bApproval), 'context'), 'scope');
    expect(bScope).toMatchObject({ decision: 'accept', notarize: false, maxFeeUsd: null });
    expect(bScope).not.toHaveProperty('recordWhenAccepted');
    expect(field<number>(bScope, 'expiresAt')).toBe(terms.validUntil + RECEIPT_WINDOW_SECONDS);
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_recording' });
    expect(await ledger(b)).toEqual([]);

    // The accept arrives: the deferred Record is claimed once, under the asker's one approval.
    await deliver(b, a);
    expect(chain.calls.notarize).toBe(1);
    const records = offerRecords();
    expect(records).toHaveLength(1);
    expect(records[0]!.record).toMatchObject({ kind: RECORD_KIND.OFFER, signer: a.id });
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    expect(await ledger(a)).toEqual([expect.objectContaining({ approval_id: approvalId })]);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(1);
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'recorded' });

    // The record's proof reaches Bob: his receipt part (3) is signed under his one approval.
    await deliver(a, b);
    expect(records[0]!.receiptTimestamps[2]).not.toBe(0n);
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'agreed' });
    expect(await approvals(a)).toHaveLength(1);
    expect(await approvals(b)).toHaveLength(1);
    expect(await ledger(b)).toEqual([]);
    noStatementText(a.lines, b.lines);
  });

  it('Activity marks both sides of an ask: the offer, and the answer to it', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    const decided = async (agent: Agent) =>
      (await agent.client.activity.list({ limit: 50 })).items.flatMap((e) =>
        e.kind === 'approval_decided' ? [[e.action?.type, e.action?.ask]] : [],
      );
    expect(await decided(a)).toEqual([['offer_terms', true]]);
    expect(await decided(b)).toEqual([['accept_terms', true]]);
    noStatementText(await b.client.activity.list({ limit: 50 }));
  });

  it('decline: nothing recorded or charged; the decline is final (TERMS_DECLINED)', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    // Bob's AI prepared a confirm, then he declined: the pending accept scope is void.
    const prepared = await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' });
    expect(prepared.status).toBe('pending_approval');
    const declined = await b.client.respondToTerms({ envelopeId: offerId, decision: 'reject' });
    expect(declined).toMatchObject({ status: 'ok', decision: 'reject' });
    const preparedRow = (await approvals(b)).find(
      (r) => r.approval_id === field<string>(prepared, 'approvalId'),
    );
    expect(preparedRow?.status).toBe('void');
    expect(
      await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_DECLINED' });
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'declined' });

    await deliver(b, a);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(0);
    expect(await ledger(a)).toEqual([]);
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'declined' });
  });

  it('no answer: at the scope expiry nothing is recorded; a late accept is TERMS_EXPIRED', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId, sent } = await asked(a, b);
    await deliver(a, b);
    clock.t = field<number>(sent, 'validUntil') + 1;
    expect(
      await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_EXPIRED' });
    clock.t += RECORD_WINDOW_SECONDS;
    await a.client.terms.expireDue();
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(0);
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'expired' });
  });

  it('withdraw: free, no approval; the receiver can no longer confirm (TERMS_WITHDRAWN)', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    const prepared = await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' });
    expect(prepared.status).toBe('pending_approval');

    const withdrawn = await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' });
    expect(withdrawn).toMatchObject({ status: 'ok', decision: 'reject', withdrawn: true });
    noStatementText(withdrawn);
    expect(await approvals(a)).toHaveLength(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'withdrawn' });
    // A second withdraw of the same offer is refused; nothing more is sent.
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'rejected' });
    expect(await outOfType(a, 'reject')).toHaveLength(1);

    await deliver(a, b);
    expect(await inOfType(b, 'reject')).toHaveLength(1);
    const preparedRow = (await approvals(b)).find(
      (r) => r.approval_id === field<string>(prepared, 'approvalId'),
    );
    expect(preparedRow?.status).toBe('void');
    expect(
      await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_WITHDRAWN' });
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'withdrawn' });
    expect((await b.client.terms.openOffers()).map((o) => o.envelopeId)).not.toContain(offerId);
    expect(chain.calls.notarize).toBe(0);
  });

  it('a withdraw crossing an accept: the accept is stored, nothing recorded; the receipt part is void', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    const { approvalId: bApproval } = await confirmed(b, offerId);
    // Alice withdraws before Bob's accept reaches her.
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'ok', withdrawn: true });
    await deliver(b, a);
    await deliver(a, b);
    expect(await inOfType(a, 'accept')).toHaveLength(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(0);
    expect(await part(b, bApproval, 'receipt')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'withdrawn' });
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'withdrawn' });
  });

  it('change: a newer version voids the earlier Record; an accept of the earlier one is stored, never recorded', async () => {
    const { a, b } = await twoAgents();
    const v1 = await asked(a, b);
    await deliver(a, b);
    // Bob confirms version 1 while Alice changes it to version 2.
    const { approvalId: bApproval } = await confirmed(b, v1.offerId);
    const v2 = await asked(a, b, { statement: `${STATEMENT} v2`, revises: v1.offerId });
    expect(v2.sent).toMatchObject({ version: 2 });
    expect(await part(a, v1.approvalId, 'record')).toMatchObject({
      state: 'void',
      void_reason: 'superseded',
    });
    await deliver(b, a);
    await deliver(a, b);
    expect(await inOfType(a, 'accept')).toHaveLength(1);
    expect(chain.calls.notarize).toBe(0);
    expect(await a.client.terms.askState(v1.offerId)).toMatchObject({
      state: 'confirmed_earlier_version',
    });
    // The newer version from the offerer voids Bob's unused receipt part on version 1.
    expect(await part(b, bApproval, 'receipt')).toMatchObject({ state: 'void' });
  });

  it('lock after a valid accept: waiting for credits, a withdraw is refused and the Record still runs', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    await deliver(b, a);
    expect(chain.calls.notarize).toBe(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'unclaimed' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({
      state: 'confirmed_waiting_credits',
    });
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_SUPERSEDED' });
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(1);
    expect(chain.calls.notarize).toBe(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    // A recorded ask can never be withdrawn.
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'rejected' });
    expect(await outOfType(a, 'reject')).toHaveLength(0);
  });

  it('record window: a claim after accept createdAt + 48 h is refused; the receipt window outlasts it', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    const { approvalId: bApproval } = await confirmed(b, offerId);
    const acceptedAt = clock.t;
    chain.fund(a.id, 0n);
    await deliver(b, a);
    clock.t = acceptedAt + RECORD_WINDOW_SECONDS + 1;
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(chain.calls.notarize).toBe(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
    // Bob's receipt window ends after Alice's record window could have.
    const bScope = field<Loose>(field<Loose>(await storedAction(b, bApproval), 'context'), 'scope');
    expect(field<number>(bScope, 'expiresAt')).toBeGreaterThan(acceptedAt + RECORD_WINDOW_SECONDS);
  });

  it('the confirmer moves to "No proof recorded" at its scope expiry when no record appears', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    const { approvalId: bApproval } = await confirmed(b, offerId);
    const bScope = field<Loose>(field<Loose>(await storedAction(b, bApproval), 'context'), 'scope');
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_recording' });
    clock.t = field<number>(bScope, 'expiresAt') + 1;
    await b.client.terms.expireDue();
    expect(await part(b, bApproval, 'receipt')).toMatchObject({ state: 'void' });
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
  });

  it('over a hard ceiling at claim time: the part is void, nothing charged, no new request', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    await setPolicy(a, (p) => {
      p.proofs.perActionMaxUSD = '0.01';
      p.proofs.hardMaxPerActionUSD = '0.01';
    });
    const before = (await approvals(a)).length;
    await deliver(b, a);
    expect(chain.calls.notarize).toBe(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await ledger(a)).toEqual([]);
    expect((await approvals(a)).length).toBe(before);
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
  });

  it('a claimed Record is not voided by a later reject or newer version (rules 7 and 8 only on unclaimed)', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    await deliver(b, a);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    // A new negotiation is fine; the recorded one stays recorded.
    await asked(a, b, { statement: `${STATEMENT} again` });
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    expect(chain.calls.notarize).toBe(1);
  });
});

/**
 * IR 0.5.21 L1 (D-160 (3), the lock of 04 §3.4.2): Bob's accept reaches Alice after her withdraw or
 * change read the negotiation and before it is stored. Injected while Alice's envelope is being
 * prepared (between the snapshot and the storing transaction).
 */
async function acceptArrivesDuringPrepare(a: Agent, b: Agent): Promise<() => number> {
  let injected = 0;
  const original = a.client.envelopes.prepare.bind(a.client.envelopes);
  vi.spyOn(a.client.envelopes, 'prepare').mockImplementation(async (input) => {
    if (injected === 0) {
      injected += 1;
      await deliver(b, a);
    }
    return original(input);
  });
  return () => injected;
}

describe('the lock is decided in the storing transaction (IR 0.5.21 L1)', () => {
  it('withdraw/change cannot void a Record after a racing accept: withdraw', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    const injected = await acceptArrivesDuringPrepare(a, b);
    const withdrawn = await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' });
    expect(injected()).toBe(1);
    expect(withdrawn).toMatchObject({ status: 'rejected', code: 'TERMS_SUPERSEDED' });
    expect(await inOfType(a, 'accept')).toHaveLength(1);
    expect(await outOfType(a, 'reject')).toHaveLength(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'unclaimed' });
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
  });

  it('withdraw/change cannot void a Record after a racing accept: change', async () => {
    const { a, b } = await twoAgents();
    const v1 = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, v1.offerId);
    chain.fund(a.id, 0n);
    const args = {
      to: b.id,
      statement: `${STATEMENT} v2`,
      recordWhenAccepted: true,
      revises: v1.offerId,
    };
    const pending = await a.client.proposeTerms(args as never);
    expect(pending.status).toBe('pending_approval');
    const approvalId = field<string>(pending, 'approvalId');
    await approve(a, approvalId);
    const injected = await acceptArrivesDuringPrepare(a, b);
    await a.client.proposeTerms({ ...args, approvalId } as never);
    expect(injected()).toBe(1);
    expect(await inOfType(a, 'accept')).toHaveLength(1);
    // The accept of version 1 was stored first: its Record is locked and still runs.
    expect(await part(a, v1.approvalId, 'record')).toMatchObject({ state: 'unclaimed' });
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(1);
    expect(await part(a, v1.approvalId, 'record')).toMatchObject({ state: 'done' });
  });
});

describe('refusals (06 §2.2a)', () => {
  it('statement-shaped terms, statement with notarize, recordWhenAccepted without a statement: INVALID_ARGUMENT', async () => {
    const { a, b } = await twoAgents();
    const shaped = statementTermsInput(STATEMENT);
    const cases: Loose[] = [
      { to: b.id, terms: shaped },
      { to: b.id, terms: shaped, notarize: true },
      { to: b.id, statement: STATEMENT },
      { to: b.id, statement: STATEMENT, notarize: true },
      { to: b.id, statement: STATEMENT, recordWhenAccepted: true, notarize: true },
      { to: b.id, statement: STATEMENT, recordWhenAccepted: true, note: 'hello' },
      {
        to: b.id,
        terms: { subject: 'x', deliverables: [{ description: 'y', by: 'me' }] },
        recordWhenAccepted: true,
      },
      { to: b.id, statement: STATEMENT, terms: shaped, recordWhenAccepted: true },
      { to: b.id, statement: '', recordWhenAccepted: true },
      // Never truncated: one code point over the limit is refused.
      { to: b.id, statement: 'x'.repeat(161), recordWhenAccepted: true },
      { to: b.id, statement: 'two\nlines', recordWhenAccepted: true },
      // validUntil at most 7 days after creation.
      {
        to: b.id,
        statement: STATEMENT,
        recordWhenAccepted: true,
        validUntil: utc(clock.t + 7 * DAY + 60),
      },
      {
        to: b.id,
        terms: { subject: 'x', deliverables: [{ description: 'y', by: 'me' }] },
        validUntil: utc(clock.t + DAY),
      },
    ];
    for (const c of cases) {
      expect(await a.client.proposeTerms(c as never)).toMatchObject({
        status: 'rejected',
        code: 'INVALID_ARGUMENT',
      });
    }
    expect(await approvals(a)).toHaveLength(0);
    expect(await outOfType(a, 'offer')).toHaveLength(0);
    // A shorter validity is fine, and 160 code points exactly.
    const ok = await a.client.proposeTerms({
      to: b.id,
      statement: 'é'.repeat(160),
      recordWhenAccepted: true,
      validUntil: utc(clock.t + 2 * DAY),
    } as never);
    expect(ok.status).toBe('pending_approval');
    // A near-statement is ordinary terms.
    const near = await a.client.proposeTerms({
      to: b.id,
      terms: { subject: `${STATEMENT}!`, deliverables: [{ description: STATEMENT, by: 'me' }] },
    });
    expect(near.status).toBe('ok');
  });

  it('a statement-shaped counter (plain or recorded) and notarize on a statement accept: INVALID_ARGUMENT', async () => {
    const { a, b } = await twoAgents();
    const offered = await a.client.proposeTerms({
      to: b.id,
      terms: { subject: 'Plan', deliverables: [{ description: 'Do it', by: 'me' }] },
    });
    await deliver(a, b);
    const theirId = field<string>(offered, 'envelopeId');
    for (const notarize of [false, true]) {
      expect(
        await b.client.respondToTerms({
          envelopeId: theirId,
          decision: 'counter',
          terms: statementTermsInput('Bob says so'),
          notarize,
        }),
      ).toMatchObject({ status: 'rejected', code: 'INVALID_ARGUMENT' });
    }
    expect(await outOfType(b, 'offer')).toHaveLength(0);

    const { offerId } = await asked(a, b);
    await deliver(a, b);
    expect(
      await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept', notarize: true }),
    ).toMatchObject({ status: 'rejected', code: 'INVALID_ARGUMENT' });
    expect((await approvals(b)).length).toBe(0);
  });

  it('withdraw of a firm offer recorded when sent is refused (INVALID_ARGUMENT)', async () => {
    const { a, b } = await twoAgents();
    const args = {
      to: b.id,
      terms: {
        subject: 'Plan',
        deliverables: [{ description: 'Do it', by: 'me' as const }],
        price: { amount: '10.00', currency: 'USD', payer: 'them' as const },
      },
      notarize: true,
    };
    const pending = await a.client.proposeTerms(args);
    await approve(a, field<string>(pending, 'approvalId'));
    const sent = await a.client.proposeTerms({
      ...args,
      approvalId: field<string>(pending, 'approvalId'),
    });
    expect(sent).toMatchObject({ status: 'ok', proof: { status: 'ok' } });
    expect(
      await a.client.respondToTerms({
        envelopeId: field<string>(sent, 'envelopeId'),
        decision: 'reject',
      }),
    ).toMatchObject({ status: 'rejected', code: 'INVALID_ARGUMENT' });
    expect(await outOfType(a, 'reject')).toHaveLength(0);
  });

  it('an ordinary unrecorded offer can be withdrawn; the receiver can no longer accept it', async () => {
    const { a, b } = await twoAgents();
    const offered = await a.client.proposeTerms({
      to: b.id,
      terms: { subject: 'Plan', deliverables: [{ description: 'Do it', by: 'me' }] },
    });
    const offerId = field<string>(offered, 'envelopeId');
    await deliver(a, b);
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'ok', withdrawn: true });
    await deliver(a, b);
    expect(
      await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_WITHDRAWN' });
  });
});

describe('policy never approves a statement ask (D-160 (7))', () => {
  it('commitments.accept allow with auto-accept: both sides still wait for the owner; no grant', async () => {
    const { a, b } = await twoAgents();
    for (const agent of [a, b]) {
      await setPolicy(agent, (p) => {
        p.commitments.accept = 'allow';
        p.commitments.autoAcceptContacts = [agent === a ? b.id : a.id];
        p.commitments.autoAcceptMaxUSD = '1000';
      });
    }
    const ask = await a.client.proposeTerms({
      to: b.id,
      statement: STATEMENT,
      recordWhenAccepted: true,
    } as never);
    expect(ask.status).toBe('pending_approval');
    expect((await approvals(a)).every((r) => r.source === 'owner')).toBe(true);
    await approve(a, field<string>(ask, 'approvalId'));
    const sent = await a.client.proposeTerms({
      to: b.id,
      statement: STATEMENT,
      recordWhenAccepted: true,
      approvalId: field<string>(ask, 'approvalId'),
    } as never);
    await deliver(a, b);
    const confirm = await b.client.respondToTerms({
      envelopeId: field<string>(sent, 'envelopeId'),
      decision: 'accept',
    });
    expect(confirm.status).toBe('pending_approval');
    expect((await approvals(b)).every((r) => r.source === 'owner')).toBe(true);
    expect(await outOfType(b, 'accept')).toHaveLength(0);
  });

  it('commitments.accept deny refuses both sides (POLICY_DENIED)', async () => {
    const { a, b } = await twoAgents();
    await setPolicy(a, (p) => {
      p.commitments.accept = 'deny';
    });
    expect(
      await a.client.proposeTerms({
        to: b.id,
        statement: STATEMENT,
        recordWhenAccepted: true,
      } as never),
    ).toMatchObject({ status: 'rejected', code: 'POLICY_DENIED' });
    expect(await approvals(a)).toHaveLength(0);
  });
});

describe('caps (ASK_LIMIT)', () => {
  it(`at most ${String(ASK_LIMIT_PER_CONTACT)} asks per contact and ${String(ASK_LIMIT_TOTAL)} in all wait for the owner`, async () => {
    const a = await openAgent(nextSeed++, ownerA, 'alice');
    chain.fund(a.id, 10n * FEE_UNITS);
    const peers: Agent[] = [];
    for (let i = 0; i < 4; i += 1) {
      const p = await openAgent(
        nextSeed++,
        new MemoryOwnerKeyStore(seed(250 + i), passphrase()),
        `peer${String(i)}`,
      );
      await pairWith(clock, a, p);
      await pairWith(clock, p, a);
      peers.push(p);
    }
    const ask = (to: Agent, n: number) =>
      a.client.proposeTerms({
        to: to.id,
        statement: `${STATEMENT} ${String(n)}`,
        recordWhenAccepted: true,
      } as never);
    for (let n = 0; n < ASK_LIMIT_PER_CONTACT; n += 1) {
      expect((await ask(peers[0]!, n)).status).toBe('pending_approval');
    }
    const over = await ask(peers[0]!, 99);
    expect(over).toMatchObject({ status: 'rejected', code: 'ASK_LIMIT', waiting: 3 });
    noStatementText(over);
    expect(await approvals(a)).toHaveLength(ASK_LIMIT_PER_CONTACT);
    // Up to the total across contacts.
    let made = ASK_LIMIT_PER_CONTACT;
    for (const p of peers.slice(1)) {
      for (let n = 0; n < ASK_LIMIT_PER_CONTACT && made < ASK_LIMIT_TOTAL; n += 1) {
        expect((await ask(p, n)).status).toBe('pending_approval');
        made += 1;
      }
    }
    expect(made).toBe(ASK_LIMIT_TOTAL);
    expect(await ask(peers[3]!, 50)).toMatchObject({ status: 'rejected', code: 'ASK_LIMIT' });
    expect(await approvals(a)).toHaveLength(ASK_LIMIT_TOTAL);
  });
});

describe('fix round (Fable audit of AGREE-CORE)', () => {
  it("F1: the asker's AI cannot reject the accept after a confirm (path (b)); the receiver never shows Withdrawn", async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    const { approvalId: bApproval } = await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    await deliver(b, a);
    expect(await a.client.terms.askState(offerId)).toMatchObject({
      state: 'confirmed_waiting_credits',
    });
    const acceptId = (await inOfType(a, 'accept'))[0]!.envelope_id;
    // No approval is needed for a reject, so an AI could try it: refused, nothing sent.
    const refused = await a.client.respondToTerms({ envelopeId: acceptId, decision: 'reject' });
    expect(refused).toMatchObject({ status: 'rejected', code: 'TERMS_SUPERSEDED' });
    noStatementText(refused);
    expect(await outOfType(a, 'reject')).toHaveLength(0);
    expect(await a.client.terms.askState(offerId)).toMatchObject({
      state: 'confirmed_waiting_credits',
    });
    await deliver(a, b);
    expect(await inOfType(b, 'reject')).toHaveLength(0);
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_recording' });
    expect(await part(b, bApproval, 'receipt')).toMatchObject({ state: 'unclaimed' });
    // The Record still runs once, charged once; Bob's receipt follows; both show the agreement.
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await a.client.terms.recordConfirmedAsks()).toBe(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    expect(await ledger(a)).toEqual([expect.objectContaining({ approval_id: approvalId })]);
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'recorded' });
    // Once recorded, still refused.
    expect(
      await a.client.respondToTerms({ envelopeId: acceptId, decision: 'reject' }),
    ).toMatchObject({ status: 'rejected', code: 'TERMS_SUPERSEDED' });
    await deliver(a, b);
    expect(await b.client.terms.askState(offerId)).toMatchObject({ state: 'agreed' });
    expect(chain.calls.notarize).toBe(1);
  });

  it('F2: a Record claimed late in the window and landing after the scope expiry settles and shows recorded', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    const scope = field<Loose>(field<Loose>(await storedAction(a, approvalId), 'context'), 'scope');
    const expiresAt = field<number>(scope, 'expiresAt');
    await deliver(a, b);
    // Bob confirms just before the ask's validity ends; the accept arrives near the end of the
    // record window, and the chain does not take the Record yet.
    clock.t = expiresAt - RECORD_WINDOW_SECONDS - 60;
    await confirmed(b, offerId);
    clock.t = expiresAt - 120;
    chain.censor = true;
    await deliver(b, a);
    expect(chain.calls.notarize).toBe(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    clock.t = expiresAt + 1;
    await a.client.terms.expireDue();
    // A claimed Record is never voided: it was signed, and it may still land and be charged.
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    chain.censor = false;
    await a.client.proofs.resubmitPending();
    expect(offerRecords()).toHaveLength(1);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'recorded' });
  });

  it('F2: a claimed Record that can never land after the scope expiry is void at the next resubmit pass', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    const scope = field<Loose>(field<Loose>(await storedAction(a, approvalId), 'context'), 'scope');
    const expiresAt = field<number>(scope, 'expiresAt');
    await deliver(a, b);
    clock.t = expiresAt - RECORD_WINDOW_SECONDS - 60;
    await confirmed(b, offerId);
    clock.t = expiresAt - 120;
    chain.censor = true;
    await deliver(b, a);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    // Past the Record's own deadline and the scope: no replacement may be signed.
    clock.t = expiresAt + 2 * DAY;
    await a.client.terms.expireDue();
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    await a.client.proofs.resubmitPending();
    expect(offerRecords()).toHaveLength(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({
      state: 'void',
      void_reason: 'expired',
    });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
  });

  it('N1: a claimed Record the chain refused is void once its reservation is released', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.refuseRecords = 'InvalidSignature';
    await deliver(b, a);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    const [row] = await a.store.transaction((tx) => tx.select('proofs', { status: 'failed' }));
    expect(row).toBeDefined();
    // Past the Record's deadline, the scope still live: the fee is released, nothing is signed.
    clock.t += RECORD_DEADLINE_SECONDS + 60;
    await a.client.proofs.resubmitPending();
    expect(
      await a.store.transaction((tx) => tx.get('proofs', { record_id: row!.record_id })),
    ).toMatchObject({ status: 'released' });
    expect(offerRecords()).toHaveLength(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
    expect((await ledger(a)).filter((e) => e.state === 'charged')).toHaveLength(0);
  });

  it('N1: a claimed Record whose ID holds another record (conflict) is void', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.censor = true;
    await deliver(b, a);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    const [row] = await a.store.transaction((tx) => tx.select('proofs', { status: 'pending' }));
    const item = parseJson(row!.record_json) as unknown as { record: Record<string, unknown> };
    chain.put({ ...item.record, maxFee: '1' } as never);
    chain.censor = false;
    await a.client.proofs.resubmitPending();
    expect(
      await a.store.transaction((tx) => tx.get('proofs', { record_id: row!.record_id })),
    ).toMatchObject({ status: 'conflict' });
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
  });

  it('Wave C audit C4: a conflict before the deadline releases its reservation at a later pass', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.censor = true;
    await deliver(b, a);
    const [row] = await a.store.transaction((tx) => tx.select('proofs', { status: 'pending' }));
    const item = parseJson(row!.record_json) as unknown as { record: Record<string, unknown> };
    chain.put({ ...item.record, maxFee: '1' } as never);
    chain.censor = false;
    // Conflict found before the Record's deadline: the release is a no-op for now.
    await a.client.proofs.resubmitPending();
    expect(
      await a.store.transaction((tx) => tx.get('proofs', { record_id: row!.record_id })),
    ).toMatchObject({ status: 'conflict' });
    const held = (await ledger(a)).filter((e) => e.record_id === row!.record_id);
    expect(held).toMatchObject([{ state: 'reserved' }]);
    // Past the deadline, a later pass releases it; nothing is sent or charged.
    clock.t += RECORD_DEADLINE_SECONDS + 60;
    const sent = chain.calls.notarize;
    await a.client.proofs.resubmitPending();
    expect(chain.calls.notarize).toBe(sent);
    const after = (await ledger(a)).filter((e) => e.record_id === row!.record_id);
    expect(after).toMatchObject([{ state: 'released' }]);
    expect(
      await a.store.transaction((tx) => tx.get('proofs', { record_id: row!.record_id })),
    ).toMatchObject({ status: 'conflict' });
  });

  it('R1: a refused Record whose ID now holds another record settles as conflict, once', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.refuseRecords = 'InvalidSignature';
    await deliver(b, a);
    const [row] = await a.store.transaction((tx) => tx.select('proofs', { status: 'failed' }));
    expect(row).toBeDefined();
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'claimed' });
    // The Record's ID now holds a different record: this item can never land.
    const item = parseJson(row!.record_json) as unknown as { record: Record<string, unknown> };
    chain.put({ ...item.record, maxFee: '1' } as never);
    chain.refuseRecords = undefined;
    clock.t += RECORD_DEADLINE_SECONDS + 60;
    await a.client.proofs.resubmitPending();
    expect(
      await a.store.transaction((tx) => tx.get('proofs', { record_id: row!.record_id })),
    ).toMatchObject({ status: 'conflict' });
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'confirmed_no_proof' });
    const entries = (await ledger(a)).filter((e) => e.record_id === row!.record_id);
    expect(entries).toMatchObject([{ state: 'released' }]);
    // Settled: the next pass sends nothing for it.
    const sent = chain.calls.notarize;
    await a.client.proofs.resubmitPending();
    expect(chain.calls.notarize).toBe(sent);
  });

  it('N2: a Record part voided as never landing is done again when the item lands late, charged once', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    const scope = field<Loose>(field<Loose>(await storedAction(a, approvalId), 'context'), 'scope');
    const expiresAt = field<number>(scope, 'expiresAt');
    await deliver(a, b);
    clock.t = expiresAt - RECORD_WINDOW_SECONDS - 60;
    await confirmed(b, offerId);
    clock.t = expiresAt - 120;
    chain.censor = true;
    await deliver(b, a);
    const [row] = await a.store.transaction((tx) => tx.select('proofs', { status: 'pending' }));
    clock.t = expiresAt + 2 * DAY;
    await a.client.proofs.resubmitPending();
    expect(await part(a, approvalId, 'record')).toMatchObject({
      state: 'void',
      void_reason: 'expired',
    });
    // A wrong finalized read (or a deep reorg): the very same item is on-chain after all.
    const item = parseJson(row!.record_json) as unknown as { record: Record<string, unknown> };
    chain.put(item.record as never);
    chain.censor = false;
    await a.client.proofs.resubmitPending();
    await a.client.proofs.resubmitPending();
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'done' });
    expect(await a.client.terms.askState(offerId)).toMatchObject({ state: 'recorded' });
    const charged = (await ledger(a)).filter((e) => e.state === 'charged');
    expect(charged).toHaveLength(1);
    expect(charged[0]).toMatchObject({ record_id: row!.record_id });
  });

  it(`F3: parallel asks never exceed ${String(ASK_LIMIT_PER_CONTACT)} waiting per contact`, async () => {
    const { a, b } = await twoAgents();
    const results = await Promise.all(
      Array.from({ length: ASK_LIMIT_PER_CONTACT + 3 }, (_, n) =>
        a.client.proposeTerms({
          to: b.id,
          statement: `${STATEMENT} ${String(n)}`,
          recordWhenAccepted: true,
        } as never),
      ),
    );
    expect(results.filter((r) => r.status === 'pending_approval')).toHaveLength(
      ASK_LIMIT_PER_CONTACT,
    );
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(3);
    for (const r of results.filter((x) => x.status === 'rejected')) {
      expect(r).toMatchObject({ code: 'ASK_LIMIT' });
    }
    expect(await approvals(a)).toHaveLength(ASK_LIMIT_PER_CONTACT);
  });

  it('F5: the ask action needs notarize with recordWhenAccepted, and args.statement is the terms text', async () => {
    const { a, b } = await twoAgents();
    const { approvalId } = await asked(a, b);
    const action = await storedAction(a, approvalId);
    expect(approvalActionSchema.safeParse(action).success).toBe(true);
    const context = field<Loose>(action, 'context');
    const scope = field<Loose>(context, 'scope');
    // recordWhenAccepted without notarize (and no fee): refused by the schema.
    const unnotarized = {
      ...action,
      context: { ...context, fee: null, scope: { ...scope, notarize: false, maxFeeUsd: null } },
    };
    expect(approvalActionSchema.safeParse(unnotarized).success).toBe(false);
    // args.statement must be the approved terms text (context.terms.subject).
    const other = { ...action, args: { ...field<Loose>(action, 'args'), statement: 'other text' } };
    expect(approvalActionSchema.safeParse(other).success).toBe(false);
  });

  it('F5: the longer statement windows bind only the statement shape (checkCommitmentBinding)', async () => {
    const { a, b } = await twoAgents();
    // Bob's confirm scope runs the receipt window past the statement's validity: it binds.
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    const { approvalId: bApproval } = await confirmed(b, offerId);
    const bAction = await storedAction(b, bApproval);
    const bContext = field<Loose>(bAction, 'context');
    const bScope = field<Loose>(bContext, 'scope');
    const bTerms = field<Terms>(bContext, 'terms');
    expect(checkCommitmentBinding(b.id, bScope, bTerms)).toEqual({ ok: true });
    expect(field<number>(bScope, 'expiresAt') - field<number>(bScope, 'createdAt')).toBeGreaterThan(
      7 * DAY,
    );
    // The same accept scope over near-statement terms (one character more): not bound.
    const near = { ...bTerms, subject: `${bTerms.subject}.` };
    const nearScope = { ...bScope, termsHash: termsHash(near) };
    expect(checkCommitmentBinding(b.id, nearScope, near)).toEqual({
      ok: false,
      reason: 'scope_invalid',
    });
  });
});

/** The original ask's arguments (for the repeat in the first test). */
async function asArgs(b: Agent): Promise<Loose> {
  return { to: b.id, statement: STATEMENT, recordWhenAccepted: true };
}

// AGREE-NODE (F6 of the AGREE-CORE review; 07 §3.5 `ask_credit_waits`, `ask_withdrawals`): the
// asker's "Confirmed · Recording when credits arrive" survives a restart, and Activity names who
// withdrew an ask (Owner decision, 2026-12-03).
describe('AGREE-NODE: persisted ask state', () => {
  /** The same agent's store and keys opened by a new client, as after a restart of the app. */
  async function reopened(agent: Agent): Promise<AgentLinkClient> {
    return AgentLinkClient.create({
      keyStore: agent.keyStore,
      store: agent.store,
      cipher: agent.cipher,
      approvals: new RecordingApprovalChannel(),
      clock: clock.now,
      transport: relayFactory,
      policyMark: new MemoryPolicyMark(),
      logger: createLogger({ name: 'core', level: 'debug', sink: () => undefined }),
      proofs: chain.platform(),
    });
  }

  it('F6: waiting for credits is stored, read after a restart, and dropped once recorded', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    await deliver(b, a);
    expect(await a.client.terms.askState(offerId)).toMatchObject({
      state: 'confirmed_waiting_credits',
    });
    const waits = await a.store.transaction((tx) => tx.select('ask_credit_waits'));
    expect(waits).toEqual([{ approval_id: approvalId, since: expect.any(Number) }]);
    // A new client over the same store, before any record pass: still waiting for credits.
    const again = await reopened(a);
    expect(await again.terms.askState(offerId)).toMatchObject({
      side: 'asker',
      state: 'confirmed_waiting_credits',
    });
    // Credits arrive: the Record runs and the mark goes.
    chain.fund(a.id, 10n * FEE_UNITS);
    expect(await again.terms.recordConfirmedAsks()).toBe(1);
    expect(await a.store.transaction((tx) => tx.select('ask_credit_waits'))).toEqual([]);
    expect(await again.terms.askState(offerId)).toMatchObject({ state: 'recorded' });
  });

  it('F6: a void record part drops the mark (never "waiting" for an ask that cannot record)', async () => {
    const { a, b } = await twoAgents();
    const { approvalId, offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    await deliver(b, a);
    expect(await a.store.transaction((tx) => tx.count('ask_credit_waits'))).toBe(1);
    // Past the record window: the part is void on the next pass, and the mark is dropped with it.
    clock.t += RECORD_WINDOW_SECONDS + 60;
    expect(await a.client.terms.recordConfirmedAsks()).toBe(0);
    expect(await part(a, approvalId, 'record')).toMatchObject({ state: 'void' });
    expect(await a.store.transaction((tx) => tx.count('ask_credit_waits'))).toBe(0);
    expect(await a.client.terms.askState(offerId)).not.toMatchObject({
      state: 'confirmed_waiting_credits',
    });
  });

  it("withdraw by the AI (the tool's call) is stored as `ai`; Activity lists it without text", async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    const withdrawn = await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' });
    expect(withdrawn).toMatchObject({ status: 'ok', withdrawn: true });
    expect(await a.store.transaction((tx) => tx.select('ask_withdrawals'))).toEqual([
      { envelope_id: offerId, contact_id: b.id, by: 'ai', at: expect.any(Number) },
    ]);
    const page = await a.client.activity.list({ limit: 50 });
    const entry = page.items.find((e) => e.kind === 'ask_withdrawn');
    expect(entry).toMatchObject({ kind: 'ask_withdrawn', by: 'ai', contactId: b.id });
    noStatementText(page.items);
  });

  it('withdraw from the app (by: owner) is stored as `owner`; Activity names the owner', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    const withdrawn = await a.client.respondToTerms(
      { envelopeId: offerId, decision: 'reject' },
      { by: 'owner' },
    );
    expect(withdrawn).toMatchObject({ status: 'ok', withdrawn: true });
    const rows = await a.store.transaction((tx) => tx.select('ask_withdrawals'));
    expect(rows).toMatchObject([{ envelope_id: offerId, by: 'owner' }]);
    const page = await a.client.activity.list({ limit: 50 });
    expect(page.items.find((e) => e.kind === 'ask_withdrawn')).toMatchObject({ by: 'owner' });
    // A refused withdraw (a second one) writes nothing more.
    await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }, { by: 'owner' });
    expect(await a.store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(1);
  });

  it('a decline (reject of their offer) is not a withdraw: nothing is stored', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    const declined = await b.client.respondToTerms(
      { envelopeId: offerId, decision: 'reject' },
      { by: 'owner' },
    );
    expect(declined).toMatchObject({ status: 'ok', decision: 'reject' });
    expect(await b.store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(0);
  });
});

// Wave B audit F1 (DoS/UX): a prompt-injected AI (or abandoned sheets) filling the ask caps never
// blocks the owner's own ask: the app's ask (`by: 'owner'`) evicts AI-prepared pending asks first
// (that contact's, then the oldest), then the owner's own abandoned ones; Cancel dismisses one.
// Each dismissal is in Activity: who prepared it and why, never the text (I-5). F6: no residue.
describe('Wave B audit F1: the owner can always ask', () => {
  const statementOf = (n: number) => `${STATEMENT} ${String(n)}`;
  const aiAsk = (a: Agent, to: Agent, n: number) =>
    a.client.proposeTerms({ to: to.id, statement: statementOf(n), recordWhenAccepted: true });
  const ownerAsk = (a: Agent, to: Agent, n: number) =>
    a.client.proposeTerms(
      { to: to.id, statement: statementOf(n), recordWhenAccepted: true },
      { by: 'owner' },
    );
  const pendingIds = async (a: Agent) =>
    (await approvals(a)).filter((r) => r.status === 'pending').map((r) => r.approval_id);

  it('a prompt-injected AI fills the per-contact cap: the owner still asks, the oldest AI ask goes', async () => {
    const { a, b } = await twoAgents();
    const ai: string[] = [];
    for (let n = 0; n < ASK_LIMIT_PER_CONTACT; n += 1) {
      clock.t += 1;
      ai.push(field<string>(await aiAsk(a, b, n), 'approvalId'));
    }
    // The AI cannot go over the cap, nor evict anything.
    expect(await aiAsk(a, b, 9)).toMatchObject({ status: 'rejected', code: 'ASK_LIMIT' });
    expect(await pendingIds(a)).toHaveLength(ASK_LIMIT_PER_CONTACT);
    clock.t += 1;
    const mine = await ownerAsk(a, b, 10);
    expect(mine.status).toBe('pending_approval');
    const pending = await pendingIds(a);
    expect(pending).toHaveLength(ASK_LIMIT_PER_CONTACT);
    expect(pending).toContain(field<string>(mine, 'approvalId'));
    expect(pending).not.toContain(ai[0]);
    expect(await a.client.approvalService.read(ai[0]!)).toMatchObject({ status: 'void' });
    // Now the AI is at the cap again and still cannot evict the owner's ask.
    expect(await aiAsk(a, b, 11)).toMatchObject({ status: 'rejected', code: 'ASK_LIMIT' });
    expect(await pendingIds(a)).toContain(field<string>(mine, 'approvalId'));
    const page = await a.client.activity.list({ limit: 50 });
    const dismissed = page.items.filter((e) => e.kind === 'ask_dismissed');
    expect(dismissed).toEqual([
      expect.objectContaining({
        kind: 'ask_dismissed',
        contactId: b.id,
        preparedBy: 'ai',
        reason: 'replaced',
      }),
    ]);
    noStatementText(page.items, withoutCardTerms(mine));
  });

  it('0.5.21 owner preview: ownerPreparedAsks names only the pending asks the owner prepared', async () => {
    const { a, b } = await twoAgents();
    clock.t += 1;
    const ai = field<string>(await aiAsk(a, b, 1), 'approvalId');
    clock.t += 1;
    const mine = field<string>(await ownerAsk(a, b, 2), 'approvalId');
    expect([...(await a.client.terms.ownerPreparedAsks())]).toEqual([mine]);
    expect(await a.client.terms.ownerPreparedAsks()).not.toContain(ai);
    // Once it is no longer pending (Cancel), it is not listed.
    expect(await a.client.terms.dismissAsk(mine)).toBe('dismissed');
    expect([...(await a.client.terms.ownerPreparedAsks())]).toEqual([]);
  });

  it('post-final L1: askState says who prepared the ask, and the owner mark outlives the approval', async () => {
    const { a, b } = await twoAgents();
    const send = async (by: 'owner' | undefined, n: number, preparedBy?: 'ai') => {
      clock.t += 1;
      const args = { to: b.id, statement: statementOf(n), recordWhenAccepted: true };
      const opts = by === undefined ? undefined : { by, ...(preparedBy ? { preparedBy } : {}) };
      const pending = await a.client.proposeTerms(args as never, opts);
      const approvalId = field<string>(pending, 'approvalId');
      await approve(a, approvalId);
      const sent = await a.client.proposeTerms({ ...args, approvalId } as never, opts);
      return field<string>(sent, 'envelopeId');
    };
    const mine = await send('owner', 1);
    const theirs = await send(undefined, 2);
    // Message mode: the owner's ask (caps, approval) with the AI's own sent words.
    const aiWords = await send('owner', 3, 'ai');
    // The owner's approval pruned nothing it needs: sweep, then ask again.
    await a.client.terms.expireDue();
    expect(await a.client.terms.askState(mine)).toMatchObject({
      side: 'asker',
      preparedBy: 'owner',
    });
    expect(await a.client.terms.askState(theirs)).toMatchObject({
      side: 'asker',
      preparedBy: 'ai',
    });
    expect(await a.client.terms.askState(aiWords)).toMatchObject({
      side: 'asker',
      preparedBy: 'ai',
    });
  });

  it("the owner's own abandoned asks never block a new one (oldest replaced)", async () => {
    const { a, b } = await twoAgents();
    const own: string[] = [];
    for (let n = 0; n < ASK_LIMIT_PER_CONTACT; n += 1) {
      clock.t += 1;
      own.push(field<string>(await ownerAsk(a, b, n), 'approvalId'));
    }
    clock.t += 1;
    const again = await ownerAsk(a, b, 7);
    expect(again.status).toBe('pending_approval');
    expect(await pendingIds(a)).not.toContain(own[0]);
    const page = await a.client.activity.list({ limit: 50 });
    expect(page.items.filter((e) => e.kind === 'ask_dismissed')).toEqual([
      expect.objectContaining({ preparedBy: 'owner', reason: 'replaced' }),
    ]);
  });

  it('AI asks filling the total cap across contacts: the owner still asks', async () => {
    const a = await openAgent(nextSeed++, ownerA, 'alice');
    chain.fund(a.id, 10n * FEE_UNITS);
    const peers: Agent[] = [];
    for (let i = 0; i < 4; i += 1) {
      const p = await openAgent(
        nextSeed++,
        new MemoryOwnerKeyStore(seed(270 + i), passphrase()),
        `peer${String(i)}`,
      );
      await pairWith(clock, a, p);
      await pairWith(clock, p, a);
      peers.push(p);
    }
    let made = 0;
    for (const p of peers.slice(0, 3)) {
      for (let n = 0; n < ASK_LIMIT_PER_CONTACT && made < ASK_LIMIT_TOTAL; n += 1) {
        clock.t += 1;
        expect((await aiAsk(a, p, n)).status).toBe('pending_approval');
        made += 1;
      }
    }
    clock.t += 1;
    expect((await aiAsk(a, peers[3]!, 0)).status).toBe('pending_approval');
    made += 1;
    expect(made).toBe(ASK_LIMIT_TOTAL);
    expect(await aiAsk(a, peers[3]!, 1)).toMatchObject({ code: 'ASK_LIMIT' });
    clock.t += 1;
    expect((await ownerAsk(a, peers[3]!, 2)).status).toBe('pending_approval');
    expect(await pendingIds(a)).toHaveLength(ASK_LIMIT_TOTAL);
  });

  it('Cancel (dismissAsk) dismisses a pending ask, AI-prepared or mine; Activity says who prepared it', async () => {
    const { a, b } = await twoAgents();
    const ai = field<string>(await aiAsk(a, b, 1), 'approvalId');
    clock.t += 1;
    const mine = field<string>(await ownerAsk(a, b, 2), 'approvalId');
    expect(await a.client.terms.dismissAsk(ai)).toBe('dismissed');
    expect(await a.client.terms.dismissAsk(ai)).toBe('not_pending');
    clock.t += 1;
    expect(await a.client.terms.dismissAsk(mine)).toBe('dismissed');
    expect(await pendingIds(a)).toEqual([]);
    expect(await a.client.approvalService.read(ai)).toMatchObject({ status: 'void' });
    // Its parts are void: approving it later runs nothing.
    expect(await part(a, ai, 'envelope')).toMatchObject({ state: 'void' });
    const page = await a.client.activity.list({ limit: 50 });
    expect(
      page.items
        .filter((e) => e.kind === 'ask_dismissed')
        .map((e) => [field<string>(e, 'preparedBy'), field<string>(e, 'reason')]),
    ).toEqual([
      ['owner', 'cancelled'],
      ['ai', 'cancelled'],
    ]);
    noStatementText(page.items);
    // Not an ask: a confirm request is refused, untouched.
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    const confirm = await b.client.respondToTerms({ envelopeId: offerId, decision: 'accept' });
    const confirmId = field<string>(confirm, 'approvalId');
    expect(await b.client.terms.dismissAsk(confirmId)).toBe('not_an_ask');
    expect(await b.client.approvalService.read(confirmId)).toMatchObject({ status: 'pending' });
  });

  it('Wave C audit C3: an approved ask never sent is dismissed; an identical AI call cannot reuse it', async () => {
    const { a, b } = await twoAgents();
    const mine = field<string>(await ownerAsk(a, b, 3), 'approvalId');
    await approve(a, mine);
    expect(await a.client.terms.dismissAsk(mine)).toBe('dismissed');
    expect(await a.client.approvalService.read(mine)).toMatchObject({ status: 'void' });
    expect(await part(a, mine, 'envelope')).toMatchObject({ state: 'void' });
    expect(await part(a, mine, 'record')).toMatchObject({ state: 'void' });
    // The same call with that approval runs nothing.
    const reuse = await a.client.proposeTerms({
      to: b.id,
      statement: statementOf(3),
      recordWhenAccepted: true,
      approvalId: mine,
    } as never);
    expect(reuse.status).not.toBe('ok');
    expect(await outOfType(a, 'offer')).toHaveLength(0);
    // The identical call without one starts a new request (owner approval again), not the old one.
    const again = await a.client.proposeTerms({
      to: b.id,
      statement: statementOf(3),
      recordWhenAccepted: true,
    } as never);
    expect(again.status).toBe('pending_approval');
    expect(field<string>(again, 'approvalId')).not.toBe(mine);
    const page = await a.client.activity.list({ limit: 50 });
    expect(page.items.filter((e) => e.kind === 'ask_dismissed')).toEqual([
      expect.objectContaining({ preparedBy: 'owner', reason: 'cancelled' }),
    ]);
  });

  it('Fable 0.5.21 L1: an approved ask never sent is listed (unsentAsks) until sent or discarded', async () => {
    const { a, b } = await twoAgents();
    const args = { to: b.id, statement: STATEMENT, recordWhenAccepted: true };
    const first = field<string>(await a.client.proposeTerms(args as never), 'approvalId');
    expect(await a.client.terms.unsentAsks()).toEqual([]);
    await approve(a, first);
    expect(await a.client.terms.unsentAsks()).toEqual([
      expect.objectContaining({ approvalId: first, contactId: b.id }),
    ]);
    noStatementText(await a.client.terms.unsentAsks());
    // Try again: the app's send uses the approval once; then nothing is listed.
    expect(await a.client.proposeTerms({ ...args, approvalId: first } as never)).toMatchObject({
      status: 'ok',
    });
    expect(await a.client.terms.unsentAsks()).toEqual([]);
    // Discard: a second approved, unsent ask is voided and leaves the list.
    const second = field<string>(
      await a.client.proposeTerms({ ...args, statement: `${STATEMENT} 2` } as never),
      'approvalId',
    );
    await approve(a, second);
    expect((await a.client.terms.unsentAsks()).map((u) => u.approvalId)).toEqual([second]);
    expect(await a.client.terms.dismissAsk(second)).toBe('dismissed');
    expect(await a.client.terms.unsentAsks()).toEqual([]);
  });

  it('Fable 0.5.21 L3: reported again by its approvalId, a sent ask says its current state', async () => {
    const { a, b } = await twoAgents();
    const { args, approvalId, offerId } = await asked(a, b);
    const again = await a.client.proposeTerms({ ...args, approvalId } as never);
    expect(again).toMatchObject({ status: 'ok', envelopeId: offerId, askState: 'waiting' });
    expect(
      await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }),
    ).toMatchObject({ status: 'ok', withdrawn: true });
    const late = await a.client.proposeTerms({ ...args, approvalId } as never);
    expect(late).toMatchObject({ status: 'ok', envelopeId: offerId, askState: 'withdrawn' });
    expect(await outOfType(a, 'offer')).toHaveLength(1);
  });

  it('Wave C audit C3: a sent ask is never dismissed', async () => {
    const { a, b } = await twoAgents();
    const { approvalId } = await asked(a, b);
    expect(await a.client.terms.dismissAsk(approvalId)).toBe('not_pending');
    expect(await a.client.approvalService.read(approvalId)).toMatchObject({ status: 'approved' });
    expect(await part(a, approvalId, 'envelope')).not.toMatchObject({ state: 'void' });
  });
});

describe('Wave B audit F6: no residue', () => {
  it('a waiting-for-credits mark goes when the scope expires (expireDue), not only on a pass', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await deliver(a, b);
    await confirmed(b, offerId);
    chain.fund(a.id, 0n);
    await deliver(b, a);
    expect(await a.store.transaction((tx) => tx.count('ask_credit_waits'))).toBe(1);
    clock.t += 30 * DAY;
    await a.client.terms.expireDue();
    expect(await a.store.transaction((tx) => tx.count('ask_credit_waits'))).toBe(0);
  });

  it('Delete history: a withdrawal row goes with its message; a kept ask keeps it', async () => {
    const { a, b } = await twoAgents();
    const { offerId } = await asked(a, b);
    await a.client.respondToTerms({ envelopeId: offerId, decision: 'reject' }, { by: 'owner' });
    expect(await a.store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(1);
    // The terms messages are kept by Delete history (04 §4.2 'terms'): the row stays with them.
    await a.client.history.delete({ contactId: b.id, include: 'messages' });
    expect(await a.store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(1);
    // A row whose message is deleted goes in the same transaction.
    const sent = await a.client.sendMessage({ to: b.id, text: 'hello' } as never);
    const id = field<string>(sent, 'envelopeId');
    await a.store.transaction((tx) =>
      tx.insert('ask_withdrawals', { envelope_id: id, contact_id: b.id, by: 'ai', at: clock.t }),
    );
    clock.t += 1;
    await a.client.history.delete({ envelopeIds: [id], include: 'messages' });
    expect(
      await a.store.transaction((tx) => tx.get('ask_withdrawals', { envelope_id: id })),
    ).toBeUndefined();
    expect(await a.store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(1);
  });
});
