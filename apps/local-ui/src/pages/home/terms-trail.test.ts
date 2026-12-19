// AGREE-E2E (d): an ask to confirm has its own card with its live state, so the terms trail never
// shows a "You proposed terms · Proposed" line for it (it would go stale after a decline, a
// withdraw or Agreed). Firm offers and answers keep their trail line.
import { describe, expect, it } from 'vitest';
import { parseFeed, termsOf } from './terms-trail.js';

const CONTACT = `0x${'ab'.repeat(20)}`;

const decided = (at: number, action: Record<string, unknown>) => ({
  kind: 'approval_decided',
  at,
  decision: 'approved',
  contactId: CONTACT,
  ...action,
});

describe('termsOf', () => {
  it('leaves out an ask to confirm; keeps a firm offer and an answer', () => {
    const items = parseFeed({
      items: [
        decided(10, { action: 'offer_terms', ask: true }),
        decided(20, { action: 'offer_terms' }),
        decided(30, { action: 'accept_terms' }),
      ],
    });
    expect(items).toBeDefined();
    expect(termsOf(items ?? [], CONTACT).map((e) => [e.at, e.state])).toEqual([
      [20, 'proposed'],
      [30, 'accepted'],
    ]);
  });

  it('leaves out your answer to their ask too; the flag never counts on a counter-offer', () => {
    const items = parseFeed({
      items: [
        decided(30, { action: 'accept_terms', ask: true }),
        decided(31, { action: 'reject_terms', ask: true }),
        decided(32, { action: 'counter_terms', ask: true }),
      ],
    });
    expect(termsOf(items ?? [], CONTACT).map((e) => e.state)).toEqual(['answered']);
  });
});
