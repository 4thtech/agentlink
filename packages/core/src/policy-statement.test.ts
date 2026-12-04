// AGREE-POLICY (S2; D-160 (7); 04 §3.4.2 auto-accept; 06 §3; I-4): no rule approves an Ask to
// confirm. A statement ask, its confirm (and any other answer to it; a counter is no commitment) is never `allow` under any
// policy: not `commitments.accept: allow`, not the auto-accept limits, not a contact rule, not an
// older policy signed before D-160, not a forged grant row. `deny` still refuses. A near-statement
// (any other shape) stays ordinary terms, which an explicit `allow` approves as before. A policy
// document with a rule entry that targets asks is not a valid policy (strict form, 06 §3), so it
// can grant nothing.
import { encodeBase64url, termsHash } from '@4thtech-io/crypto';
import {
  POLICY_DEFAULTS,
  defaultPolicy,
  policyPatchSchema,
  policySchema,
  type Policy,
} from '@4thtech-io/types';
import { describe, expect, it } from 'vitest';
import {
  evaluateCommitment,
  isStatementCommitment,
  recheckCommitmentGrant,
  type CommitmentFacts,
} from './commitments.js';
import { evaluate, policyDocumentHash, type EffectivePolicy } from './index.js';

const SELF = `0x${'1a'.repeat(20)}`;
const C = `0x${'3d'.repeat(20)}`;
const id16 = (byte: number) => encodeBase64url(new Uint8Array(16).fill(byte));
type Obj = Record<string, unknown>;

const TEXT = 'We meet on Friday at 10:00 in the lab.';
/** A statement (D-160 (2)): subject = the one deliverable's description, no price, no deadlines. */
const statement = (by: string, over: Obj = {}): Obj => ({
  termsId: id16(0x54),
  version: 1,
  parties: [SELF, C],
  subject: TEXT,
  deliverables: [{ id: 'd1', description: TEXT, by, plaintextSha256: null }],
  price: null,
  deadlines: [],
  validUntil: 1_760_400_000,
  previousTermsHash: null,
  ...over,
});

const scope = (terms: Obj, decision: string, over: Obj = {}): Obj => {
  const offer = decision === 'offer';
  return {
    v: 1,
    kind: 'agentlink/commitment',
    agentId: SELF,
    decision,
    counterparty: { agentId: C, ownerKey: 'c4'.repeat(32) },
    thread: id16(0x01),
    termsId: terms.termsId,
    version: terms.version,
    termsHash: termsHash(terms),
    answers: offer ? null : { envelopeId: id16(0x02), envelopeHash: `0x${'e1'.repeat(32)}` },
    notarize: offer,
    maxFeeUsd: offer ? '0.1' : null,
    createdAt: 1_760_000_000,
    expiresAt: 1_760_300_000,
    ...over,
  };
};
const facts = (terms: Obj, s: Obj, superseded = false): CommitmentFacts => ({
  kind: 'terms',
  self: SELF,
  scope: s,
  terms,
  supersededByOwnNewer: superseded,
});

/** This side asks: its own statement, the deferred Record (recordWhenAccepted). */
const askTerms = statement(SELF);
const ask = facts(askTerms, scope(askTerms, 'offer', { recordWhenAccepted: true }));
/** A statement-shaped offer without the deferred Record (an older or modified caller). */
const bareAsk = facts(askTerms, scope(askTerms, 'offer'));
/** This side confirms the contact's statement. */
const theirs = statement(C);
const confirm = facts(theirs, scope(theirs, 'accept'));
/** This side declines the contact's statement. */
const decline = facts(theirs, scope(theirs, 'reject'));
/** The asker's `confirm` decision on its own statement (ACCEPTED on the contact's accept). */
const confirmDecision = facts(askTerms, scope(askTerms, 'confirm'));

const signed = (edit: (p: Policy) => void = () => {}): EffectivePolicy => {
  const p = defaultPolicy();
  edit(p);
  return { mode: 'signed', policy: p, version: 7 };
};
/** A rule that would match "everything": allow, every contact listed, the widest limits. */
const everything = (direction: 'buy' | 'sell') =>
  signed((p) => {
    p.commitments.accept = 'allow';
    p.commitments.autoAcceptContacts = [SELF, C].sort();
    p.commitments.autoAcceptMaxUSD = '1000000';
    p.commitments.autoAcceptDirection = direction;
    p.commitments.autoAcceptMinUSD = direction === 'sell' ? '0.01' : null;
    p.proofs.notarize = 'allow';
    p.contactRules = [
      { contact: C, proofs: { notarize: 'allow' }, receipts: { autoDelivered: true } },
    ];
  });
const autoOnly = (direction: 'buy' | 'sell') =>
  signed((p) => {
    p.commitments.accept = 'approval';
    p.commitments.autoAcceptContacts = [C];
    p.commitments.autoAcceptMaxUSD = '1000000';
    p.commitments.autoAcceptDirection = direction;
    p.commitments.autoAcceptMinUSD = direction === 'sell' ? '0.01' : null;
  });

const POLICIES: readonly (readonly [string, EffectivePolicy])[] = [
  ['the defaults', { mode: 'defaults', policy: POLICY_DEFAULTS }],
  ['accept: allow', signed((p) => void (p.commitments.accept = 'allow'))],
  ['a rule matching everything (buy)', everything('buy')],
  ['a rule matching everything (sell)', everything('sell')],
  ['auto-accept limits only (buy)', autoOnly('buy')],
  ['auto-accept limits only (sell)', autoOnly('sell')],
  ['fail closed', { mode: 'fail_closed', problem: 'invalid' }],
];
const STATEMENTS: readonly (readonly [string, CommitmentFacts])[] = [
  ['an ask', ask],
  ['a statement-shaped offer without recordWhenAccepted', bareAsk],
  ['a confirm', confirm],
  ['a decline', decline],
  ['a confirm decision', confirmDecision],
];

describe('AGREE-POLICY: a statement ask or confirm is never approved by a rule (D-160 (7))', () => {
  it('recognises exactly the statement shape, on either side', () => {
    for (const [, f] of STATEMENTS) expect(isStatementCommitment(f)).toBe(true);
    expect(isStatementCommitment({ kind: 'acknowledge', receipt: 'ACCEPTED' })).toBe(false);
  });

  for (const [policyName, policy] of POLICIES) {
    for (const [what, f] of STATEMENTS) {
      it(`${what} under ${policyName}: approval (statement), never allow`, () => {
        const e = evaluateCommitment(policy, f);
        expect(e.decision).toBe('approval');
        if (e.decision === 'approval' && policy.mode !== 'fail_closed') {
          expect(e.autoAccept).toBe('statement');
        }
        expect(evaluate(policy, { kind: 'commitment', facts: f })).toBe('approval');
      });
    }
  }

  it('a late (superseded) statement answer still only asks the owner', () => {
    const e = evaluateCommitment(everything('buy'), facts(theirs, scope(theirs, 'accept'), true));
    expect(e.decision).toBe('approval');
  });

  it('`commitments.accept: deny` still refuses an ask and a confirm', () => {
    const deny = signed((p) => void (p.commitments.accept = 'deny'));
    for (const [, f] of STATEMENTS) {
      expect(evaluateCommitment(deny, f)).toEqual({ decision: 'deny' });
      expect(evaluate(deny, { kind: 'commitment', facts: f })).toBe('deny');
    }
  });

  it('no grant is ever returned for a statement, so none can be recorded', () => {
    for (const [, policy] of POLICIES) {
      for (const [, f] of STATEMENTS) {
        const e = evaluateCommitment(policy, f);
        expect('grant' in e).toBe(false);
      }
    }
  });

  it('a forged grant row authorises nothing, under the very policy it names', () => {
    for (const [, policy] of POLICIES) {
      if (policy.mode === 'fail_closed') continue;
      const policyHash = policyDocumentHash(policy.policy);
      for (const basis of ['rule', 'auto_accept'] as const) {
        for (const [, f] of STATEMENTS) {
          const r = recheckCommitmentGrant(policy, f, { basis, policyHash });
          expect(r.status).toBe('ask_owner');
        }
      }
    }
  });

  it('a binding failure stays void (integrity first), never an approval', () => {
    const wrong = facts(askTerms, { ...scope(askTerms, 'offer'), termsHash: 'ab'.repeat(32) });
    expect(evaluateCommitment(everything('buy'), wrong).decision).toBe('void');
  });

  it('a near-statement is ordinary terms: an explicit allow approves it as before', () => {
    const allow = signed((p) => void (p.commitments.accept = 'allow'));
    const near: readonly Obj[] = [
      statement(C, { subject: 'Meeting' }),
      statement(C, { deadlines: [{ deliverable: 'd1', by: 1_760_200_000 }] }),
      statement(C, {
        deliverables: [{ id: 'd1', description: TEXT, by: SELF, plaintextSha256: null }],
      }),
    ];
    for (const t of near) {
      const f = facts(t, scope(t, 'accept'));
      expect(isStatementCommitment(f)).toBe(false);
      const e = evaluateCommitment(allow, f);
      if (e.decision === 'void') continue; // a shape the strict schema refuses is not terms at all
      expect(e.decision).toBe('allow');
    }
    // At least the first near-statement binds and is allowed.
    const first = statement(C, { subject: 'Meeting' });
    expect(evaluateCommitment(allow, facts(first, scope(first, 'accept'))).decision).toBe('allow');
  });
});

describe('AGREE-POLICY: no rule entry can target Ask to confirm (06 §3 strict form)', () => {
  const withKey = (edit: (p: Record<string, unknown>) => void): unknown => {
    const p = JSON.parse(JSON.stringify(defaultPolicy())) as Record<string, unknown>;
    edit(p);
    return p;
  };
  const ENTRIES: readonly (readonly [string, unknown])[] = [
    ['commitments.statements', withKey((p) => void ((p.commitments as Obj).statements = 'allow'))],
    [
      'commitments.askToConfirm',
      withKey((p) => void ((p.commitments as Obj).askToConfirm = 'allow')),
    ],
    ['a top-level asks section', withKey((p) => void (p.asks = { accept: 'allow' }))],
    [
      'a contact rule for commitments',
      withKey((p) => void (p.contactRules = [{ contact: C, commitments: { accept: 'allow' } }])),
    ],
  ];
  for (const [name, doc] of ENTRIES) {
    it(`a policy with ${name} is refused (it can grant nothing)`, () => {
      expect(policySchema.safeParse(doc).success).toBe(false);
    });
  }
  it('a policy change (patch) that targets asks is refused too', () => {
    expect(policyPatchSchema.safeParse({ commitments: { statements: 'allow' } }).success).toBe(
      false,
    );
    expect(policyPatchSchema.safeParse({ asks: { accept: 'allow' } }).success).toBe(false);
  });
});
