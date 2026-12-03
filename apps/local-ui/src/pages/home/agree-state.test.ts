// AGREE-UI-CARD (D-160; I-5): the `ask` of a message is read with an allowlist; asker-only states
// never show on the confirmer's side; the statement is kept only when it fits the statement rules.
import { describe, expect, it } from 'vitest';
import { askLive, canAskAgain, parseAsk, statementFits, type AskInfo } from './agree-state.js';

const base = { version: 1, validUntil: 1_900_000_000 };

describe('parseAsk', () => {
  it('keeps the allowlisted fields only', () => {
    expect(
      parseAsk({
        side: 'confirmer',
        state: 'waiting',
        ...base,
        untrusted: { statement: 'Deal' },
        url: 'x',
      }),
    ).toEqual({ side: 'confirmer', state: 'waiting', ...base, untrusted: { statement: 'Deal' } });
  });

  it('refuses asker-only states on the confirmer side and unknown states', () => {
    for (const state of ['confirmed_waiting_credits', 'recorded_receipt_missing', 'changed']) {
      expect(parseAsk({ side: 'confirmer', state, ...base })).toBeUndefined();
      expect(parseAsk({ side: 'asker', state, ...base })).toBeDefined();
    }
    expect(parseAsk({ side: 'asker', state: 'open', ...base })).toBeUndefined();
    expect(parseAsk({ side: 'x', state: 'waiting', ...base })).toBeUndefined();
    expect(
      parseAsk({ side: 'asker', state: 'waiting', version: -1, validUntil: 1 }),
    ).toBeUndefined();
  });

  it('drops a statement that does not fit (never shortened)', () => {
    const long = parseAsk({
      side: 'confirmer',
      state: 'waiting',
      ...base,
      untrusted: { statement: 'x'.repeat(161) },
    });
    expect(long?.untrusted).toBeUndefined();
    const lines = parseAsk({
      side: 'confirmer',
      state: 'waiting',
      ...base,
      untrusted: { statement: 'a\nb' },
    });
    expect(lines?.untrusted).toBeUndefined();
  });

  it('withdrawnBy only on the asker side of a withdrawn ask', () => {
    const w = (side: string, state: string) =>
      parseAsk({ side, state, ...base, withdrawnBy: 'ai' })?.withdrawnBy;
    expect(w('asker', 'withdrawn')).toBe('ai');
    expect(w('confirmer', 'withdrawn')).toBeUndefined();
    expect(w('asker', 'waiting')).toBeUndefined();
  });
});

describe('statementFits', () => {
  it('1 to 160 code points, one line', () => {
    expect(statementFits('')).toBe(false);
    expect(statementFits('😀'.repeat(160))).toBe(true);
    expect(statementFits('😀'.repeat(161))).toBe(false);
    expect(statementFits('a b')).toBe(false);
  });
});

describe('askLive and canAskAgain', () => {
  const a = (state: string): AskInfo => parseAsk({ side: 'asker', state, ...base }) as AskInfo;
  it('a live ask holds its words; ended ones can be asked again', () => {
    expect(askLive(a('waiting'))).toBe(true);
    expect(askLive(a('agreed'))).toBe(true);
    expect(askLive(a('confirmed_recording'))).toBe(true);
    expect(askLive(a('declined'))).toBe(false);
    expect(askLive(a('confirmed_earlier_version'))).toBe(false);
    expect(canAskAgain(a('declined'))).toBe(true);
    expect(canAskAgain(a('expired'))).toBe(true);
    expect(canAskAgain(a('withdrawn'))).toBe(true);
    expect(canAskAgain(a('waiting'))).toBe(false);
  });
});
