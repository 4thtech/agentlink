// PROOF-ADD-OWN-a ("Add proof" on the owner's own sent messages; 08 §1 "Add proof"; 04 §2.5.3;
// I-4, I-5, I-7): the local app's three routes. They reuse the `terms-answer` gate (no presence,
// nothing signed, never the owner store); the owner commits only in the §19 pay sheet
// (`/api/ui/pay-confirm/begin {flow: "proof", approvalId}` + `/finish`), then `send`.
//
// FROZEN SHAPES (the UI card PROOF-ADD-OWN-b builds against these):
//
// POST /api/ui/proofs/add  {envelopeId, requestId}  or  {envelopeId, requestId, requestReceipt}
//   200 {status:'review', approvalId, actionDigest, expiresAt, approved, feeUsd, contactId, name,
//        requestReceipt}       (name: the contact's shown name by the 11 §5.2 rule, or null)
//   409 {error:'already_recorded'} | {error:'proofs_off', fix:'rules'} (Q1) | {error:'needs_credits'}
//       | {error:'spend_ceiling'} | {error:'budget_broken'} | {error:'card_expired'}
//       | {error:'waiting_owner'} | {error:'not_available'} | {error:'busy'} | {error:'not_pending'}
//       | {error:'paused'} | {error:'refused'}
//   503 {error:'unavailable'}   400 {error:'invalid'}   409 {error:'not_set_up'}
// POST /api/ui/proofs/add/send  {approvalId}
//   200 {status:'recorded', recordId, confirmed} | {status:'recording', recordId}
//   409 {error:'not_approved'} | {error:'used'} | {error:'not_a_proof'} | {error:'needs_credits'}
//       | {error:'changed'} | {error:'spend_ceiling'} | {error:'budget_broken'}
//       | {error:'card_expired'} | {error:'waiting_owner'} | {error:'not_available'}
//       | {error:'record_failed'} | {error:'paused'} | {error:'refused'}
//   503 {error:'unavailable'}   400 {error:'invalid'}
// POST /api/ui/proofs/add/cancel  {approvalId}
//   200 {status:'cancelled'}   409 {error:'not_pending'} | {error:'not_a_proof'}   400 invalid
import { CoreError } from '@4thtech-io/core';
import type { JsonObject } from '@4thtech-io/crypto';
import { describe, expect, it } from 'vitest';
import type { LocalUiContext, LocalUiProofAddPort } from '../context.js';
import { TERMS_PATHS } from '../route-types.js';
import {
  PROOF_ADD_PATHS,
  proofsAddCancelRoute,
  proofsAddRoute,
  proofsAddRoutes,
  proofsAddSendRoute,
} from './proofs-add.js';

const CONTACT = `0x${'3d'.repeat(20)}`;
const ENVELOPE = 'MessageEnvelope_000001';
const APPROVAL = `apr_${'A'.repeat(22)}`;
const REQUEST = 'req_0123456789abcdef';
const DIGEST = 'a'.repeat(64);
const RECORD = `0x${'b'.repeat(64)}`;

type Prepared = Awaited<ReturnType<LocalUiProofAddPort['prepare']>>;
type Sent = Awaited<ReturnType<LocalUiProofAddPort['send']>>;

const REVIEW: Prepared = {
  status: 'review',
  approvalId: APPROVAL,
  actionDigest: DIGEST,
  expiresAt: 1_790_000_900,
  approved: false,
  feeUsd: '0.1',
  contactId: CONTACT,
  requestReceipt: false,
};

interface Seen {
  prepared: unknown[];
  sent: string[];
  cancelled: string[];
}

function world(
  over: {
    prepare?: Prepared | Error;
    send?: Sent | Error;
    cancel?: 'cancelled' | 'not_pending' | 'not_a_proof';
    name?: string | null;
  } = {},
): { context: LocalUiContext; seen: Seen } {
  const seen: Seen = { prepared: [], sent: [], cancelled: [] };
  const port: LocalUiProofAddPort = {
    prepare: (input) => {
      seen.prepared.push(input);
      const r = over.prepare ?? REVIEW;
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
    send: (approvalId) => {
      seen.sent.push(approvalId);
      const r = over.send ?? { status: 'recorded', recordId: RECORD, confirmed: false };
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
    cancel: (approvalId) => {
      seen.cancelled.push(approvalId);
      return Promise.resolve(over.cancel ?? 'cancelled');
    },
    contactName: () => Promise.resolve(over.name === undefined ? '"Bob"' : over.name),
  };
  const context = { proofAdd: port } as unknown as LocalUiContext;
  return { context, seen };
}

const run = (
  route: typeof proofsAddRoute,
  context: LocalUiContext,
  body: unknown,
): ReturnType<typeof proofsAddRoute.handler> => route.handler(context, body as JsonObject);

describe('the routes reuse the terms-answer gate at fixed paths', () => {
  it('paths, kind and registration', () => {
    expect(PROOF_ADD_PATHS).toEqual({
      add: '/api/ui/proofs/add',
      send: '/api/ui/proofs/add/send',
      cancel: '/api/ui/proofs/add/cancel',
    });
    for (const r of proofsAddRoutes) {
      expect(r.method).toBe('POST');
      // No presence on these: the owner commits only in the pay sheet (04 §2.5.3).
      expect(r.presence).toBe('terms-answer');
      expect(TERMS_PATHS[r.step]).toBe(r.path);
    }
    expect(proofsAddRoutes.map((r) => r.path).sort()).toEqual(
      Object.values(PROOF_ADD_PATHS).sort(),
    );
  });

  it('not set up: not_set_up, nothing called', async () => {
    const context = {} as LocalUiContext;
    const res = await run(proofsAddRoute, context, { envelopeId: ENVELOPE, requestId: REQUEST });
    expect(res).toMatchObject({ status: 409, body: { error: 'not_set_up' } });
  });
});

describe('POST /api/ui/proofs/add', () => {
  it('answers the review with the shown name and no message text', async () => {
    const { context, seen } = world();
    const res = await run(proofsAddRoute, context, { envelopeId: ENVELOPE, requestId: REQUEST });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...REVIEW, name: '"Bob"' });
    expect(seen.prepared).toEqual([
      { envelopeId: ENVELOPE, requestId: REQUEST, requestReceipt: false },
    ]);
  });

  it('a note to self: contactId and name null', async () => {
    const { context } = world({ prepare: { ...REVIEW, contactId: null }, name: 'unused' });
    const res = await run(proofsAddRoute, context, { envelopeId: ENVELOPE, requestId: REQUEST });
    expect(res.body).toMatchObject({ contactId: null, name: null });
  });

  it('passes requestReceipt through (bound by the digest in core)', async () => {
    const { context, seen } = world({ prepare: { ...REVIEW, requestReceipt: true } });
    const res = await run(proofsAddRoute, context, {
      envelopeId: ENVELOPE,
      requestId: REQUEST,
      requestReceipt: true,
    });
    expect(res.body).toMatchObject({ requestReceipt: true });
    expect(seen.prepared).toEqual([
      { envelopeId: ENVELOPE, requestId: REQUEST, requestReceipt: true },
    ]);
  });

  it.each([
    [{}],
    [{ envelopeId: ENVELOPE }],
    [{ envelopeId: 'short', requestId: REQUEST }],
    [{ envelopeId: ENVELOPE, requestId: 'x' }],
    [{ envelopeId: ENVELOPE, requestId: REQUEST, requestReceipt: 'yes' }],
    [{ envelopeId: ENVELOPE, requestId: REQUEST, approvalId: APPROVAL }],
    [{ envelopeId: ENVELOPE, requestId: REQUEST, chain: 'base' }],
  ])('refuses a malformed body %j, nothing called', async (body) => {
    const { context, seen } = world();
    const res = await run(proofsAddRoute, context, body);
    expect(res).toMatchObject({ status: 400, body: { error: 'invalid' } });
    expect(seen.prepared).toEqual([]);
  });

  it.each([
    [{ status: 'already_recorded' }, 409, { error: 'already_recorded' }],
    [{ status: 'proofs_off' }, 409, { error: 'proofs_off', fix: 'rules' }],
    [{ status: 'needs_credits' }, 409, { error: 'needs_credits' }],
    [{ status: 'in_progress' }, 409, { error: 'busy' }],
    [{ status: 'not_pending' }, 409, { error: 'not_pending' }],
    [{ status: 'rejected', code: 'ENVELOPE_NOT_FOUND' }, 409, { error: 'not_available' }],
    [{ status: 'rejected', code: 'USE_TERMS_TOOLS' }, 409, { error: 'not_available' }],
    [{ status: 'rejected', code: 'NOT_NOTARIZABLE' }, 409, { error: 'not_available' }],
    [{ status: 'rejected', code: 'CONTACT_WAITING_OWNER' }, 409, { error: 'waiting_owner' }],
    [
      { status: 'rejected', code: 'SPEND_CEILING', ceiling: 'daily', limitUsd: '1' },
      409,
      { error: 'spend_ceiling' },
    ],
    [{ status: 'rejected', code: 'BUDGET_BROKEN' }, 409, { error: 'budget_broken' }],
    [{ status: 'rejected', code: 'CARD_EXPIRED' }, 409, { error: 'card_expired' }],
    [{ status: 'rejected', code: 'PROOFS_UNAVAILABLE' }, 503, { error: 'unavailable' }],
    [{ status: 'rejected', code: 'CHAIN_UNAVAILABLE' }, 503, { error: 'unavailable' }],
    [{ status: 'rejected', code: 'SOMETHING_NEW' }, 409, { error: 'refused' }],
  ])('core %j → %i %j (fixed codes only)', async (core, status, body) => {
    const { context } = world({ prepare: core as unknown as Prepared });
    const res = await run(proofsAddRoute, context, { envelopeId: ENVELOPE, requestId: REQUEST });
    expect(res).toEqual({ status, body });
  });

  it('a thrown error: a fixed code, never its text', async () => {
    const { context } = world({ prepare: new Error('CANARY /Users/secret path') });
    const res = await run(proofsAddRoute, context, { envelopeId: ENVELOPE, requestId: REQUEST });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('CANARY');
    const paused = world({ prepare: new CoreError('agent_paused', 'CANARY paused') });
    expect(
      await run(proofsAddRoute, paused.context, { envelopeId: ENVELOPE, requestId: REQUEST }),
    ).toEqual({ status: 409, body: { error: 'paused' } });
  });
});

describe('POST /api/ui/proofs/add/send', () => {
  it('runs the approved request: recorded', async () => {
    const { context, seen } = world();
    const res = await run(proofsAddSendRoute, context, { approvalId: APPROVAL });
    expect(res).toEqual({
      status: 200,
      body: { status: 'recorded', recordId: RECORD, confirmed: false },
    });
    expect(seen.sent).toEqual([APPROVAL]);
  });

  it('submitted, not on-chain yet: recording', async () => {
    const { context } = world({ send: { status: 'recording', recordId: RECORD } });
    expect(await run(proofsAddSendRoute, context, { approvalId: APPROVAL })).toEqual({
      status: 200,
      body: { status: 'recording', recordId: RECORD },
    });
  });

  it.each([
    [{ status: 'not_approved' }, 409, { error: 'not_approved' }],
    [{ status: 'used' }, 409, { error: 'used' }],
    [{ status: 'not_a_proof' }, 409, { error: 'not_a_proof' }],
    [{ status: 'needs_credits' }, 409, { error: 'needs_credits' }],
    [{ status: 'rejected', code: 'FILE_CHANGED' }, 409, { error: 'changed' }],
    [{ status: 'rejected', code: 'APPROVAL_INVALID' }, 409, { error: 'not_approved' }],
    [{ status: 'rejected', code: 'SPEND_CEILING' }, 409, { error: 'spend_ceiling' }],
    [{ status: 'error', code: 'RECORD_FAILED', recordId: RECORD }, 409, { error: 'record_failed' }],
  ])('core %j → %i %j', async (core, status, body) => {
    const { context } = world({ send: core as unknown as Sent });
    expect(await run(proofsAddSendRoute, context, { approvalId: APPROVAL })).toEqual({
      status,
      body,
    });
  });

  it.each([[{}], [{ approvalId: 'apr_short' }], [{ approvalId: APPROVAL, x: 1 }]])(
    'refuses %j, nothing called',
    async (body) => {
      const { context, seen } = world();
      expect(await run(proofsAddSendRoute, context, body)).toMatchObject({ status: 400 });
      expect(seen.sent).toEqual([]);
    },
  );
});

describe('POST /api/ui/proofs/add/cancel', () => {
  it.each([
    ['cancelled', 200, { status: 'cancelled' }],
    ['not_pending', 409, { error: 'not_pending' }],
    ['not_a_proof', 409, { error: 'not_a_proof' }],
  ] as const)('core %s → %i %j', async (core, status, body) => {
    const { context, seen } = world({ cancel: core });
    expect(await run(proofsAddCancelRoute, context, { approvalId: APPROVAL })).toEqual({
      status,
      body,
    });
    expect(seen.cancelled).toEqual([APPROVAL]);
  });

  it('refuses a malformed body', async () => {
    const { context, seen } = world();
    expect(await run(proofsAddCancelRoute, context, { approvalId: 1 })).toMatchObject({
      status: 400,
    });
    expect(seen.cancelled).toEqual([]);
  });
});
