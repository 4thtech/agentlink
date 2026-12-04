// AGREE-NODE (D-160 "Ask to confirm"; 08 §1 "Ask to confirm"; 04 §2.5.3, §3.4, §3.4.2; I-4, I-5,
// I-7): the local app's routes for asking and answering.
//
// - Ask, change and review (the `terms-answer` kind; no presence, nothing committed): core builds the
//   statement offer with `recordWhenAccepted` (or the accept of the contact's ask) and its one
//   pending request; the answer is the review the sheet renders: the STORED statement
//   (`context.terms.subject` of that request), bound to its `actionDigest`. A text that does not fit
//   is refused (`statement_invalid`), never truncated.
// - The owner commits only through the presence sheet: a paid ask through the paid-action
//   confirmation (04 §2.5.3, the server refuses a paid `approval.decide` anywhere else), a confirm
//   through `POST /api/ui/terms/confirm` (presence: true), which signs one `approval.decide` bound to
//   the reviewed `actionDigest`. `send` only runs an approval the owner already signed and core
//   applied.
// - Decline and withdraw (the `terms-answer` kind): one free `reject`, no gesture; decline refused on
//   a recorded offer (`recorded`) and after a confirm (`confirmed`); withdraw names the owner.
// - Inbound text only in the `untrusted` field; never in an error, a state or a log (I-5, I-7).
import { CoreError, type AskState } from '@4thtech-io/core';
import {
  canonicalizeToBytes,
  encodeHex,
  sha256,
  type JsonObject,
  type JsonValue,
  type OwnerPublicKeys,
} from '@4thtech-io/crypto';
import { describe, expect, it } from 'vitest';
import { termsPort, type LocalUiContext, type LocalUiTermsPort } from '../context.js';
import type { OwnerSignRequest } from '../../owner-operation.js';
import {
  TERMS_CONFIRM_PATH,
  TERMS_PATHS,
  type LocalUiOwnerOperation,
  type LocalUiResult,
} from '../route-types.js';
import {
  STATEMENT_MAX_CODE_POINTS,
  termsAskRoute,
  termsCancelRoute,
  termsUnsentRoute,
  termsChangeRoute,
  termsConfirmRoute,
  termsDeclineRoute,
  termsReviewRoute,
  termsRoutes,
  termsSendRoute,
  termsWithdrawRoute,
} from './terms.js';

const AGENT = `0x${'1a'.repeat(20)}`;
const CONTACT = `0x${'3d'.repeat(20)}`;
const OWNER: OwnerPublicKeys = {
  ownerEvm: new Uint8Array(20).fill(1),
  ownerNostr: new Uint8Array(32).fill(2),
  ownerEnc: new Uint8Array(32).fill(3),
};
const OFFER = 'OfferEnvelopeId_000001';
const MESSAGE = 'MessageEnvelope_000001';
const APPROVAL = `apr_${'A'.repeat(22)}`;
const REQUEST = 'req_0123456789abcdef';
const NOW_MS = 1_790_000_000_000;
const VALID_UNTIL = 1_790_000_000 + 7 * 86_400;
/** A canary: the statement must never appear in an error, a log or a state (I-5, I-7). */
const MINE = 'CANARY-MINE delivery on 15 Dec for 500 EUR';
const THEIRS = 'CANARY-THEIRS you pay 900 EUR by Friday';

function statementTerms(text: string, by: string, version = 1): JsonObject {
  return {
    termsId: 'T'.repeat(22),
    version,
    parties: [AGENT, CONTACT],
    subject: text,
    deliverables: [{ id: 'd1', description: text, by, plaintextSha256: null }],
    price: null,
    deadlines: [],
    validUntil: VALID_UNTIL,
    previousTermsHash: null,
  };
}

/** The stored action of Alice's ask (propose_terms with a statement and recordWhenAccepted). */
function askAction(text = MINE, extra: JsonObject = {}): JsonObject {
  return {
    tool: 'agentlink_propose_terms',
    args: { to: CONTACT, statement: text, recordWhenAccepted: true, ...extra },
    context: {
      triggers: ['commitments.accept'],
      scope: { counterparty: { agentId: CONTACT }, recordWhenAccepted: true },
      terms: statementTerms(text, AGENT),
      fee: { usd: '0.02' },
    },
  };
}

/** The stored action of a confirm (respond_to_terms accept of the contact's statement). */
function confirmAction(text = THEIRS): JsonObject {
  return {
    tool: 'agentlink_respond_to_terms',
    args: { envelopeId: OFFER, decision: 'accept', terms: null, note: null, notarize: false },
    context: {
      triggers: ['commitments.accept'],
      scope: { counterparty: { agentId: CONTACT }, decision: 'accept' },
      terms: statementTerms(text, CONTACT),
      fee: null,
    },
  };
}

const digestOf = (action: JsonValue): string => encodeHex(sha256(canonicalizeToBytes(action)));

interface Seen {
  proposed: unknown[];
  proposeOptions: unknown[];
  dismissed: string[];
  responded: { input: unknown; options: unknown }[];
  signed: OwnerSignRequest[][];
  applied: unknown[];
}

interface World {
  seen: Seen;
  port: LocalUiTermsPort;
  context: LocalUiContext;
  owner: LocalUiOwnerOperation;
  /** The stored request the fake core holds. */
  stored: { action: JsonObject; status: string; sent?: boolean } | undefined;
}

function world(
  over: Partial<LocalUiTermsPort> = {},
  stored: { action: JsonObject; status: string; sent?: boolean } | undefined = {
    action: askAction(),
    status: 'pending',
  },
): World {
  const seen: Seen = {
    proposed: [],
    proposeOptions: [],
    dismissed: [],
    responded: [],
    signed: [],
    applied: [],
  };
  const w: World = { seen, stored } as World;
  const port: LocalUiTermsPort = {
    propose: (input, options) => {
      seen.proposed.push(input);
      seen.proposeOptions.push(options);
      return Promise.resolve(
        (input as { approvalId?: string }).approvalId === undefined
          ? ({
              status: 'pending_approval',
              approvalId: APPROVAL,
              actionDigest: digestOf(w.stored?.action ?? {}),
              summary: 'Ask to confirm',
              expiresAt: 1_790_000_900,
            } as never)
          : ({ status: 'ok', envelopeId: OFFER, validUntil: VALID_UNTIL } as never),
      );
    },
    respond: (input, options) => {
      seen.responded.push({ input, options });
      const i = input as { decision: string; approvalId?: string };
      if (i.decision === 'accept' && i.approvalId === undefined) {
        return Promise.resolve({
          status: 'pending_approval',
          approvalId: APPROVAL,
          actionDigest: digestOf(w.stored?.action ?? {}),
          summary: 'Confirm',
          expiresAt: 1_790_000_900,
        } as never);
      }
      return Promise.resolve({
        status: 'ok',
        decision: i.decision,
        envelopeId: 'AnswerEnvelope_0000001',
        ...(i.decision === 'reject' ? { withdrawn: true } : {}),
      } as never);
    },
    pending: (approvalId) =>
      Promise.resolve(
        approvalId === APPROVAL && w.stored !== undefined && w.stored.status === 'pending'
          ? {
              action: w.stored.action,
              storedDigest: digestOf(w.stored.action),
              commitment: true,
              summary: 'Ask to confirm',
              expiresAt: 1_790_000_900,
            }
          : undefined,
      ),
    storedAction: (approvalId) =>
      Promise.resolve(
        approvalId === APPROVAL && w.stored !== undefined ? (w.stored.action as never) : undefined,
      ),
    approvalStatus: (approvalId) =>
      Promise.resolve(
        approvalId === APPROVAL && w.stored !== undefined ? w.stored.status : 'unknown',
      ),
    dismiss: (approvalId) => {
      seen.dismissed.push(approvalId);
      if (approvalId !== APPROVAL || w.stored === undefined) return Promise.resolve('not_pending');
      // Core (dismissAsk): a pending ask, or an approved one never sent (Wave C audit C3).
      const open =
        w.stored.status === 'pending' || (w.stored.status === 'approved' && w.stored.sent !== true);
      if (!open) return Promise.resolve('not_pending');
      w.stored.status = 'void';
      return Promise.resolve('dismissed');
    },
    askState: () => Promise.resolve(undefined),
    unsent: () => Promise.resolve([]),
    sentText: (contactId, messageId) =>
      Promise.resolve(contactId === CONTACT && messageId === MESSAGE ? MINE : undefined),
    freeCredits: () => Promise.resolve('none'),
    ...over,
  };
  w.port = port;
  w.context = {
    client: {} as never,
    terms: port,
    ownerContext: () => Promise.resolve({ agent: AGENT, owner: OWNER }),
    applyOwnerAction: (signed) => {
      seen.applied.push(signed);
      if (w.stored !== undefined) w.stored.status = 'approved';
      return Promise.resolve({ status: 'applied', op: 'approval.decide' } as never);
    },
    now: () => NOW_MS,
  };
  w.owner = {
    sign: (_review, requests) => {
      seen.signed.push([...requests]);
      return Promise.resolve(
        requests.map((r) =>
          r.kind === 'owner-action'
            ? { kind: 'owner-action' as const, signed: { body: r.action, sig: 'ab'.repeat(64) } }
            : (() => {
                throw new Error('unexpected');
              })(),
        ),
      );
    },
  };
  return w;
}

const askState = (state: AskState['state'], side: AskState['side']): AskState => ({
  side,
  state,
  contactId: CONTACT,
  termsId: 'T'.repeat(22),
  version: 1,
  validUntil: VALID_UNTIL,
});

/** No statement text in any answer that is not the review's own field (I-5, I-7). */
function noCanary(result: LocalUiResult): void {
  expect(JSON.stringify(result)).not.toContain('CANARY');
}

describe('routes (08 §1 "Ask to confirm")', () => {
  it('ask, change, review, send, decline and withdraw are the terms-answer kind at fixed paths', () => {
    expect(TERMS_PATHS).toEqual({
      ask: '/api/ui/terms/ask',
      change: '/api/ui/terms/change',
      review: '/api/ui/terms/review',
      send: '/api/ui/terms/send',
      decline: '/api/ui/terms/decline',
      withdraw: '/api/ui/terms/withdraw',
      cancel: '/api/ui/terms/cancel',
      unsent: '/api/ui/terms/unsent',
      // PROOF-ADD-OWN-a: Add proof reuses this gate (proofs-add.test.ts).
      proofAdd: '/api/ui/proofs/add',
      proofAddSend: '/api/ui/proofs/add/send',
      proofAddCancel: '/api/ui/proofs/add/cancel',
    });
    for (const [route, step] of [
      [termsAskRoute, 'ask'],
      [termsChangeRoute, 'change'],
      [termsReviewRoute, 'review'],
      [termsSendRoute, 'send'],
      [termsDeclineRoute, 'decline'],
      [termsWithdrawRoute, 'withdraw'],
      [termsCancelRoute, 'cancel'],
      [termsUnsentRoute, 'unsent'],
    ] as const) {
      expect(route).toMatchObject({
        method: 'POST',
        presence: 'terms-answer',
        step,
        path: TERMS_PATHS[step],
      });
    }
  });

  it('confirm is an ordinary owner route behind the presence gate', () => {
    expect(TERMS_CONFIRM_PATH).toBe('/api/ui/terms/confirm');
    expect(termsConfirmRoute).toMatchObject({
      method: 'POST',
      path: TERMS_CONFIRM_PATH,
      presence: true,
    });
    expect(termsRoutes).toHaveLength(9);
  });
});

describe('ask: the review renders the stored statement bound to actionDigest', () => {
  it('builds the ask through core with recordWhenAccepted and answers the stored statement', async () => {
    const w = world();
    const result = await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      statement: MINE,
      requestId: REQUEST,
    });
    expect(w.seen.proposed).toEqual([
      {
        to: CONTACT,
        statement: MINE,
        recordWhenAccepted: true,
        clientRequestId: `ui-ask:${REQUEST}`,
      },
    ]);
    expect(result).toEqual({
      status: 200,
      body: {
        status: 'review',
        kind: 'ask',
        approvalId: APPROVAL,
        actionDigest: digestOf(askAction()),
        expiresAt: 1_790_000_900,
        contactId: CONTACT,
        // Wave B audit F2: the statement only in the untrusted field, for both kinds (I-5).
        untrusted: { statement: MINE },
        version: 1,
        validUntil: VALID_UNTIL,
        feeUsd: '0.02',
        paid: true,
      },
    });
    // Nothing is signed or applied by an ask: the owner commits in the presence sheet.
    expect(w.seen.signed).toHaveLength(0);
    expect(w.seen.applied).toHaveLength(0);
  });

  it('shows the stored statement, never the typed one', async () => {
    // Core stored a different (normalised) text: the review shows what actionDigest binds.
    const stored = 'Delivery on 15 Dec (stored)';
    const w = world({}, { action: askAction(stored), status: 'pending' });
    const result = await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      statement: MINE,
      requestId: REQUEST,
    });
    expect((result.body as JsonObject)['untrusted']).toEqual({ statement: stored });
    expect(result.body).not.toHaveProperty('statement');
    expect((result.body as JsonObject)['actionDigest']).toBe(digestOf(askAction(stored)));
  });

  it('from one of my messages: the text of that sent message', async () => {
    const w = world();
    const result = await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      messageId: MESSAGE,
      requestId: REQUEST,
    });
    expect(result.status).toBe(200);
    expect(w.seen.proposed).toMatchObject([{ to: CONTACT, statement: MINE }]);
  });

  it('a message that is not one I sent to that contact is not_found, nothing asked', async () => {
    const w = world();
    const result = await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      messageId: 'SomeoneElsesMessage_01',
      requestId: REQUEST,
    });
    expect(result).toEqual({ status: 404, body: { error: 'not_found' } });
    expect(w.seen.proposed).toHaveLength(0);
  });

  it('a text that does not fit is refused (statement_invalid), never truncated', async () => {
    for (const statement of [
      '',
      'x'.repeat(STATEMENT_MAX_CODE_POINTS + 1),
      // 160 code points of a 2-unit emoji is fine; 161 is not.
      '\u{1F600}'.repeat(STATEMENT_MAX_CODE_POINTS + 1),
      'two\nlines',
      'tab\tinside',
      'bell\u0007',
    ]) {
      const w = world();
      const result = await termsAskRoute.handler(w.context, {
        contactId: CONTACT,
        statement,
        requestId: REQUEST,
      });
      expect(result).toEqual({ status: 400, body: { error: 'statement_invalid' } });
      expect(w.seen.proposed).toHaveLength(0);
    }
    const ok = world();
    expect(
      (
        await termsAskRoute.handler(ok.context, {
          contactId: CONTACT,
          statement: '\u{1F600}'.repeat(STATEMENT_MAX_CODE_POINTS),
          requestId: REQUEST,
        })
      ).status,
    ).toBe(200);
  });

  it('a stored statement that does not fit is refused, never truncated (F2)', async () => {
    const long = 'y'.repeat(STATEMENT_MAX_CODE_POINTS + 40);
    const w = world({}, { action: askAction(long), status: 'pending' });
    const result = await termsReviewRoute.handler(w.context, { approvalId: APPROVAL });
    expect(result).toEqual({ status: 422, body: { error: 'statement_invalid' } });
    expect(JSON.stringify(result)).not.toContain('yyyy');
  });

  it('core refusing the text is statement_invalid; the caps are ask_limit with the count', async () => {
    const invalid = world({
      propose: () => Promise.resolve({ status: 'rejected', code: 'INVALID_ARGUMENT' } as never),
    });
    expect(
      await termsAskRoute.handler(invalid.context, {
        contactId: CONTACT,
        statement: MINE,
        requestId: REQUEST,
      }),
    ).toEqual({ status: 400, body: { error: 'statement_invalid' } });
    const limited = world({
      propose: () =>
        Promise.resolve({ status: 'rejected', code: 'ASK_LIMIT', waiting: 3 } as never),
    });
    expect(
      await termsAskRoute.handler(limited.context, {
        contactId: CONTACT,
        statement: MINE,
        requestId: REQUEST,
      }),
    ).toEqual({ status: 409, body: { error: 'ask_limit', waiting: 3 } });
    const credits = world({
      propose: () => Promise.resolve({ status: 'needs_credits' } as never),
    });
    expect(
      await termsAskRoute.handler(credits.context, {
        contactId: CONTACT,
        statement: MINE,
        requestId: REQUEST,
      }),
    ).toEqual({ status: 409, body: { error: 'needs_credits' } });
  });

  it('refuses any other input shape before core is called', async () => {
    for (const body of [
      {},
      { contactId: CONTACT, statement: MINE },
      { contactId: CONTACT, statement: MINE, requestId: 'short' },
      { contactId: 'Marko', statement: MINE, requestId: REQUEST },
      { contactId: CONTACT, statement: MINE, messageId: MESSAGE, requestId: REQUEST },
      { contactId: CONTACT, statement: MINE, requestId: REQUEST, notarize: true },
      { contactId: CONTACT, statement: 5, requestId: REQUEST },
    ]) {
      const w = world();
      const result = await termsAskRoute.handler(w.context, body as JsonObject);
      expect(result.status).toBe(400);
      expect(w.seen.proposed).toHaveLength(0);
      noCanary(result);
    }
  });

  it('a core error answers a fixed code, never its text', async () => {
    const w = world({
      propose: () => Promise.reject(new CoreError('contact_not_found' as never, `x ${MINE}`)),
    });
    const result = await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      statement: MINE,
      requestId: REQUEST,
    });
    expect(result).toEqual({ status: 404, body: { error: 'not_found' } });
    const boom = world({ propose: () => Promise.reject(new Error(`boom ${MINE}`)) });
    const failed = await termsAskRoute.handler(boom.context, {
      contactId: CONTACT,
      statement: MINE,
      requestId: REQUEST,
    });
    expect(failed).toEqual({ status: 500, body: { error: 'failed' } });
  });
});

describe('change: a new version of my own unanswered ask', () => {
  it('revises the waiting ask with the same contact', async () => {
    const w = world({ askState: () => Promise.resolve(askState('waiting', 'asker')) });
    const result = await termsChangeRoute.handler(w.context, {
      envelopeId: OFFER,
      statement: MINE,
      requestId: REQUEST,
    });
    expect(result.status).toBe(200);
    expect(w.seen.proposed).toEqual([
      {
        to: CONTACT,
        statement: MINE,
        recordWhenAccepted: true,
        revises: OFFER,
        clientRequestId: `ui-change:${REQUEST}`,
      },
    ]);
  });

  it('only a waiting ask of mine: answered, confirmed or theirs are refused', async () => {
    for (const [state, side, error] of [
      ['declined', 'asker', 'declined'],
      ['withdrawn', 'asker', 'withdrawn'],
      ['confirmed_recording', 'asker', 'confirmed'],
      ['expired', 'asker', 'expired'],
      ['open', 'confirmer', 'not_yours'],
    ] as const) {
      const w = world({ askState: () => Promise.resolve(askState(state, side)) });
      const result = await termsChangeRoute.handler(w.context, {
        envelopeId: OFFER,
        statement: MINE,
        requestId: REQUEST,
      });
      expect(result).toEqual({ status: 409, body: { error } });
      expect(w.seen.proposed).toHaveLength(0);
    }
  });
});

describe('confirm: presence signs approval.decide bound to the reviewed actionDigest', () => {
  const confirmWorld = () =>
    world(
      { askState: () => Promise.resolve(askState('open', 'confirmer')) },
      { action: confirmAction(), status: 'pending' },
    );

  it('review of a confirm: the statement only in the untrusted field', async () => {
    const w = confirmWorld();
    const result = await termsReviewRoute.handler(w.context, {
      envelopeId: OFFER,
      requestId: REQUEST,
    });
    expect(w.seen.responded).toEqual([
      {
        input: {
          envelopeId: OFFER,
          decision: 'accept',
          clientRequestId: `ui-confirm:${REQUEST}`,
        },
        options: undefined,
      },
    ]);
    expect(result).toEqual({
      status: 200,
      body: {
        status: 'review',
        kind: 'confirm',
        approvalId: APPROVAL,
        actionDigest: digestOf(confirmAction()),
        expiresAt: 1_790_000_900,
        contactId: CONTACT,
        envelopeId: OFFER,
        untrusted: { statement: THEIRS },
        version: 1,
        validUntil: VALID_UNTIL,
        feeUsd: null,
        paid: false,
      },
    });
  });

  it('a confirm review is refused for an ask that is not open (declined, withdrawn, mine)', async () => {
    for (const [state, side, error] of [
      ['declined', 'confirmer', 'declined'],
      ['withdrawn', 'confirmer', 'withdrawn'],
      ['expired', 'confirmer', 'expired'],
      ['agreed', 'confirmer', 'confirmed'],
      ['waiting', 'asker', 'not_yours'],
    ] as const) {
      const w = world(
        { askState: () => Promise.resolve(askState(state, side)) },
        { action: confirmAction(), status: 'pending' },
      );
      const result = await termsReviewRoute.handler(w.context, {
        envelopeId: OFFER,
        requestId: REQUEST,
      });
      expect(result).toEqual({ status: 409, body: { error } });
      expect(w.seen.responded).toHaveLength(0);
    }
  });

  it('with presence: one approval.decide over the reviewed digest, applied, then the accept', async () => {
    const w = confirmWorld();
    const actionDigest = digestOf(confirmAction());
    const result = await termsConfirmRoute.handler(
      w.context,
      { params: {}, query: new URLSearchParams(), input: { approvalId: APPROVAL, actionDigest } },
      w.owner,
    );
    expect(result).toEqual({ status: 200, body: { status: 'confirmed', envelopeId: OFFER } });
    expect(w.seen.signed).toHaveLength(1);
    const [request] = w.seen.signed[0] ?? [];
    if (request?.kind !== 'owner-action') throw new Error('unreachable');
    expect(request.action['op']).toBe('approval.decide');
    expect(request.action['params']).toEqual({
      approvalId: APPROVAL,
      actionDigest,
      decision: 'approve',
    });
    expect(w.seen.applied).toHaveLength(1);
    expect(w.seen.responded).toEqual([
      {
        input: { envelopeId: OFFER, decision: 'accept', approvalId: APPROVAL },
        options: undefined,
      },
    ]);
    noCanary(result);
  });

  it('a digest that is not the stored one (the request changed) signs nothing', async () => {
    const w = confirmWorld();
    const input = { approvalId: APPROVAL, actionDigest: 'f'.repeat(64) };
    const pre = await termsConfirmRoute.precheck?.(w.context, {
      params: {},
      query: new URLSearchParams(),
      input,
    });
    expect(pre).toEqual({ status: 409, body: { error: 'changed' } });
    const result = await termsConfirmRoute.handler(
      w.context,
      { params: {}, query: new URLSearchParams(), input },
      w.owner,
    );
    expect(result).toEqual({ status: 409, body: { error: 'changed' } });
    expect(w.seen.signed).toHaveLength(0);
    expect(w.seen.applied).toHaveLength(0);
    expect(w.seen.responded).toHaveLength(0);
  });

  it('the confirm route never signs an ask (my own offer) or a request that is not a statement', async () => {
    const mine = world({}, { action: askAction(), status: 'pending' });
    const input = { approvalId: APPROVAL, actionDigest: digestOf(askAction()) };
    const result = await termsConfirmRoute.handler(
      mine.context,
      { params: {}, query: new URLSearchParams(), input },
      mine.owner,
    );
    expect(result).toEqual({ status: 409, body: { error: 'not_an_ask' } });
    expect(mine.seen.signed).toHaveLength(0);
    // Ordinary terms (a price): not a statement, never through this sheet.
    const base = confirmAction();
    const context = base['context'] as JsonObject;
    const priced: JsonObject = {
      ...base,
      context: {
        ...context,
        terms: { ...(context['terms'] as JsonObject), price: { amount: '900', currency: 'EUR' } },
      },
    };
    const other = world({}, { action: priced, status: 'pending' });
    const refused = await termsConfirmRoute.handler(
      other.context,
      {
        params: {},
        query: new URLSearchParams(),
        input: { approvalId: APPROVAL, actionDigest: digestOf(priced) },
      },
      other.owner,
    );
    expect(refused).toEqual({ status: 409, body: { error: 'not_an_ask' } });
    expect(other.seen.signed).toHaveLength(0);
  });

  it('refuses any other input before presence', async () => {
    for (const input of [
      undefined,
      {},
      { approvalId: APPROVAL },
      { approvalId: 'nope', actionDigest: 'f'.repeat(64) },
      { approvalId: APPROVAL, actionDigest: 'F'.repeat(64) },
      { approvalId: APPROVAL, actionDigest: 'f'.repeat(64), decision: 'approve' },
    ]) {
      const w = confirmWorld();
      const pre = await termsConfirmRoute.precheck?.(w.context, {
        params: {},
        query: new URLSearchParams(),
        ...(input === undefined ? {} : { input: input as JsonObject }),
      });
      expect(pre).toEqual({ status: 400, body: { error: 'invalid' } });
    }
  });

  it('a request no longer pending (used, denied, expired) is not_pending', async () => {
    const w = world({}, { action: confirmAction(), status: 'approved' });
    const result = await termsConfirmRoute.handler(
      w.context,
      {
        params: {},
        query: new URLSearchParams(),
        input: { approvalId: APPROVAL, actionDigest: digestOf(confirmAction()) },
      },
      w.owner,
    );
    expect(result).toEqual({ status: 409, body: { error: 'not_pending' } });
    expect(w.seen.signed).toHaveLength(0);
  });
});

describe('send: only an approval the owner signed and core applied', () => {
  it('sends an approved ask with the stored arguments and the approval', async () => {
    const w = world(
      {},
      { action: askAction(MINE, { validUntil: '2026-12-10T00:00:00Z' }), status: 'approved' },
    );
    const result = await termsSendRoute.handler(w.context, { approvalId: APPROVAL });
    expect(result).toEqual({
      status: 200,
      body: { status: 'sent', envelopeId: OFFER, validUntil: VALID_UNTIL },
    });
    expect(w.seen.proposed).toEqual([
      {
        to: CONTACT,
        statement: MINE,
        validUntil: '2026-12-10T00:00:00Z',
        recordWhenAccepted: true,
        approvalId: APPROVAL,
      },
    ]);
  });

  it('runs an approved confirm (when its sheet was the paid confirmation)', async () => {
    const w = world({}, { action: confirmAction(), status: 'approved' });
    const result = await termsSendRoute.handler(w.context, { approvalId: APPROVAL });
    expect(result).toEqual({ status: 200, body: { status: 'confirmed', envelopeId: OFFER } });
    expect(w.seen.responded).toMatchObject([
      { input: { envelopeId: OFFER, decision: 'accept', approvalId: APPROVAL } },
    ]);
  });

  it('a pending (not yet approved) request is not sent', async () => {
    const w = world();
    expect(await termsSendRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'not_approved' },
    });
    expect(w.seen.proposed).toHaveLength(0);
  });

  it('an approval that is not an ask or a confirm is never run here', async () => {
    const w = world(
      {},
      {
        action: { tool: 'agentlink_send', args: { to: CONTACT }, context: {} },
        status: 'approved',
      },
    );
    expect(await termsSendRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'not_an_ask' },
    });
    expect(w.seen.proposed).toHaveLength(0);
    expect(w.seen.responded).toHaveLength(0);
  });
});

describe("free test credits on the app's own ask (AGREE-CREDITS, 0.5.21 owner preview)", () => {
  const route = { status: 'needs_credits', topUp: { chainId: 84532, url: 'https://x.test/t' } };

  it('a send that needs credits on a test network claims once and says so (added)', async () => {
    const claimed: number[] = [];
    const w = world(
      {
        propose: () => Promise.resolve(route as never),
        freeCredits: (chainId) => {
          claimed.push(chainId);
          return Promise.resolve('added');
        },
      },
      { action: askAction(), status: 'approved' },
    );
    expect(await termsSendRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'needs_credits', freeCredits: 'added' },
    });
    expect(claimed).toEqual([84532]);
  });

  it('the same on the ask itself; a paused faucet says paused; nothing to claim stays plain', async () => {
    for (const [outcome, body] of [
      ['added', { error: 'needs_credits', freeCredits: 'added' }],
      ['paused', { error: 'needs_credits', freeCredits: 'paused' }],
      ['none', { error: 'needs_credits' }],
    ] as const) {
      const w = world({
        propose: () => Promise.resolve(route as never),
        freeCredits: () => Promise.resolve(outcome),
      });
      expect(
        await termsAskRoute.handler(w.context, {
          contactId: CONTACT,
          statement: MINE,
          requestId: REQUEST,
        }),
      ).toEqual({ status: 409, body });
    }
  });

  it('no route (no chain to claim on) never claims', async () => {
    let calls = 0;
    const w = world(
      {
        propose: () => Promise.resolve({ status: 'needs_credits' } as never),
        freeCredits: () => {
          calls += 1;
          return Promise.resolve('added');
        },
      },
      { action: askAction(), status: 'approved' },
    );
    expect(await termsSendRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'needs_credits' },
    });
    expect(calls).toBe(0);
  });
});

describe('termsPort freeCredits: the claim seam', () => {
  it('none without a claim; a throwing claim is none; only added and paused pass', async () => {
    const client = {} as never;
    const source = { get: () => Promise.resolve(undefined) };
    expect(await termsPort(client, source).freeCredits(84532)).toBe('none');
    expect(
      await termsPort(client, source, () => Promise.reject(new Error('x'))).freeCredits(84532),
    ).toBe('none');
    expect(await termsPort(client, source, () => Promise.resolve('added')).freeCredits(84532)).toBe(
      'added',
    );
    expect(await termsPort(client, source, () => Promise.resolve('added')).freeCredits(1.5)).toBe(
      'none',
    );
  });
});

describe('decline: free, no gesture; final', () => {
  it('sends one reject of the open ask, no presence, nothing signed', async () => {
    const w = world({ askState: () => Promise.resolve(askState('open', 'confirmer')) });
    const result = await termsDeclineRoute.handler(w.context, { envelopeId: OFFER });
    expect(result).toEqual({ status: 200, body: { status: 'declined' } });
    expect(w.seen.responded).toEqual([
      { input: { envelopeId: OFFER, decision: 'reject' }, options: { by: 'owner' } },
    ]);
    expect(w.seen.signed).toHaveLength(0);
  });

  it('refused after a confirm, on a declined, withdrawn or expired ask, and on my own ask', async () => {
    for (const [state, side, error] of [
      ['confirmed_recording', 'confirmer', 'confirmed'],
      ['recorded', 'confirmer', 'confirmed'],
      ['agreed', 'confirmer', 'confirmed'],
      ['confirmed_no_proof', 'confirmer', 'confirmed'],
      ['declined', 'confirmer', 'declined'],
      ['withdrawn', 'confirmer', 'withdrawn'],
      ['expired', 'confirmer', 'expired'],
      ['waiting', 'asker', 'not_yours'],
    ] as const) {
      const w = world({ askState: () => Promise.resolve(askState(state, side)) });
      expect(await termsDeclineRoute.handler(w.context, { envelopeId: OFFER })).toEqual({
        status: 409,
        body: { error },
      });
      expect(w.seen.responded).toHaveLength(0);
    }
  });

  it('refused on a recorded offer: a REJECTED receipt is a commitment (`recorded`)', async () => {
    const w = world({
      askState: () => Promise.resolve(askState('open', 'confirmer')),
      respond: () =>
        Promise.resolve({
          status: 'pending_approval',
          approvalId: APPROVAL,
          actionDigest: 'a'.repeat(64),
          summary: 'x',
          expiresAt: 1,
        } as never),
    });
    expect(await termsDeclineRoute.handler(w.context, { envelopeId: OFFER })).toEqual({
      status: 409,
      body: { error: 'recorded' },
    });
  });

  it('an unknown envelope is not_found; a bad body is invalid', async () => {
    const w = world();
    expect(await termsDeclineRoute.handler(w.context, { envelopeId: OFFER })).toEqual({
      status: 404,
      body: { error: 'not_found' },
    });
    for (const body of [{}, { envelopeId: 'x y' }, { envelopeId: OFFER, note: 'hi' }]) {
      expect((await termsDeclineRoute.handler(w.context, body as JsonObject)).status).toBe(400);
    }
    expect(w.seen.responded).toHaveLength(0);
  });
});

describe('withdraw: free, no gesture; Activity names the owner', () => {
  it('withdraws my waiting ask as the owner', async () => {
    const w = world({ askState: () => Promise.resolve(askState('waiting', 'asker')) });
    const result = await termsWithdrawRoute.handler(w.context, { envelopeId: OFFER });
    expect(result).toEqual({ status: 200, body: { status: 'withdrawn' } });
    expect(w.seen.responded).toEqual([
      { input: { envelopeId: OFFER, decision: 'reject' }, options: { by: 'owner' } },
    ]);
    expect(w.seen.signed).toHaveLength(0);
  });

  it('refused on their ask, after a confirm, and on an answered or recorded ask', async () => {
    for (const [state, side, error] of [
      ['open', 'confirmer', 'not_yours'],
      ['confirmed_recording', 'asker', 'confirmed'],
      ['confirmed_waiting_credits', 'asker', 'confirmed'],
      ['recorded', 'asker', 'confirmed'],
      ['declined', 'asker', 'declined'],
      ['withdrawn', 'asker', 'withdrawn'],
      ['changed', 'asker', 'changed'],
    ] as const) {
      const w = world({ askState: () => Promise.resolve(askState(state, side)) });
      expect(await termsWithdrawRoute.handler(w.context, { envelopeId: OFFER })).toEqual({
        status: 409,
        body: { error },
      });
      expect(w.seen.responded).toHaveLength(0);
    }
  });

  it('core refusing the withdraw answers a fixed code', async () => {
    const w = world({
      askState: () => Promise.resolve(askState('waiting', 'asker')),
      respond: () => Promise.resolve({ status: 'rejected', code: 'TERMS_SUPERSEDED' } as never),
    });
    expect(await termsWithdrawRoute.handler(w.context, { envelopeId: OFFER })).toEqual({
      status: 409,
      body: { error: 'superseded' },
    });
  });
});

describe('no port: the routes answer not_set_up', () => {
  it('every terms route', async () => {
    const w = world();
    const bare: LocalUiContext = { ...w.context };
    Reflect.deleteProperty(bare, 'terms');
    for (const route of [
      termsAskRoute,
      termsChangeRoute,
      termsReviewRoute,
      termsSendRoute,
      termsDeclineRoute,
      termsWithdrawRoute,
      termsCancelRoute,
    ]) {
      expect(await route.handler(bare, { envelopeId: OFFER })).toEqual({
        status: 409,
        body: { error: 'not_set_up' },
      });
    }
  });
});

// Wave B audit F1 (DoS/UX): an abandoned sheet or an AI-prepared ask never blocks the owner. The
// app's ask and change are labelled `by: 'owner'` (core evicts AI-prepared asks first at the cap),
// and Cancel dismisses a pending ask or change request (no presence: it only takes authority away).
describe('cancel and the owner label (Wave B audit F1)', () => {
  it("ask and change from the app are labelled by: 'owner' for core", async () => {
    const w = world({ askState: () => Promise.resolve(askState('waiting', 'asker')) });
    await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      statement: MINE,
      requestId: REQUEST,
    });
    await termsChangeRoute.handler(w.context, {
      envelopeId: OFFER,
      statement: MINE,
      requestId: REQUEST,
    });
    expect(w.seen.proposeOptions).toEqual([{ by: 'owner' }, { by: 'owner' }]);
  });

  it("message mode: owner ask for caps, recorded as the AI's words (preparedBy ai)", async () => {
    const w = world();
    await termsAskRoute.handler(w.context, {
      contactId: CONTACT,
      messageId: MESSAGE,
      requestId: REQUEST,
    });
    expect(w.seen.proposeOptions).toEqual([{ by: 'owner', preparedBy: 'ai' }]);
  });

  it('cancel dismisses a pending ask request (mine or AI-prepared): nothing signed', async () => {
    const w = world();
    const result = await termsCancelRoute.handler(w.context, { approvalId: APPROVAL });
    expect(result).toEqual({ status: 200, body: { status: 'cancelled' } });
    expect(w.seen.dismissed).toEqual([APPROVAL]);
    expect(w.seen.signed).toHaveLength(0);
    expect(w.seen.applied).toHaveLength(0);
    // Again: no longer pending.
    expect(await termsCancelRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'not_pending' },
    });
  });

  it('cancel refuses a request that is not an ask or a change (a confirm, a send)', async () => {
    for (const action of [confirmAction(), { tool: 'agentlink_send', args: {}, context: {} }]) {
      const w = world({}, { action: action as JsonObject, status: 'pending' });
      expect(await termsCancelRoute.handler(w.context, { approvalId: APPROVAL })).toEqual({
        status: 409,
        body: { error: 'not_an_ask' },
      });
      expect(w.seen.dismissed).toHaveLength(0);
    }
  });

  it('Wave C audit C3: cancel voids an approved ask whose send failed; never a sent one', async () => {
    const unsent = world({}, { action: askAction(), status: 'approved' });
    expect(await termsCancelRoute.handler(unsent.context, { approvalId: APPROVAL })).toEqual({
      status: 200,
      body: { status: 'cancelled' },
    });
    expect(unsent.seen.dismissed).toEqual([APPROVAL]);
    expect(unsent.seen.signed).toHaveLength(0);
    const sent = world({}, { action: askAction(), status: 'approved', sent: true });
    expect(await termsCancelRoute.handler(sent.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'not_pending' },
    });
    // Any other status (void, denied, expired) never reaches core.
    const gone = world({}, { action: askAction(), status: 'void' });
    expect(await termsCancelRoute.handler(gone.context, { approvalId: APPROVAL })).toEqual({
      status: 409,
      body: { error: 'not_pending' },
    });
    expect(gone.seen.dismissed).toHaveLength(0);
  });

  it('Fable 0.5.21 L1: unsent lists approved asks the app could not send (IDs and names only)', async () => {
    const ask = { approvalId: APPROVAL, contactId: '0x' + 'a'.repeat(40), name: '“Ana”', at: 1 };
    const w = world({ unsent: () => Promise.resolve([ask]) });
    expect(await termsUnsentRoute.handler(w.context, {})).toEqual({
      status: 200,
      body: { status: 'ok', asks: [ask] },
    });
    expect(w.seen.signed).toHaveLength(0);
    expect(await termsUnsentRoute.handler(world().context, {})).toEqual({
      status: 200,
      body: { status: 'ok', asks: [] },
    });
    expect(await termsUnsentRoute.handler(w.context, { x: 1 } as JsonObject)).toEqual({
      status: 400,
      body: { error: 'invalid' },
    });
  });

  it('cancel refuses any other input shape', async () => {
    for (const body of [{}, { approvalId: 'apr_short' }, { approvalId: APPROVAL, x: 1 }]) {
      const w = world();
      expect(await termsCancelRoute.handler(w.context, body as JsonObject)).toEqual({
        status: 400,
        body: { error: 'invalid' },
      });
      expect(w.seen.dismissed).toHaveLength(0);
    }
  });
});
