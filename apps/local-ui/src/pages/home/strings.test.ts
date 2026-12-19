// UI-REFRESH-g: the Home copy follows 11 §5.1 (never say / say instead) in the default view.
import { describe, expect, it } from 'vitest';
import {
  HOME_STRINGS,
  START_STRINGS,
  creditsLine,
  startHello,
  startProgress,
  startStepDone,
  waitingCount,
} from './strings.js';

const NEVER = [
  'wallet',
  'address',
  'private key',
  'seed phrase',
  'transaction',
  'tx',
  'gas',
  'mint',
  'notarize',
  'smart contract',
  'on-chain',
  'blockchain',
  'chain',
  'base',
  'gnosis',
  'usdc',
  'usdt',
  'token',
  'deposit',
  'faucet',
  'hash',
  'nostr',
  'relay',
  'encryption key',
  'decrypt',
  'policy',
  'harness',
  'envelope',
  'agent card',
  'mcp',
  'owner key',
  'signature',
  'keystore',
  'contract',
  'legally binding',
  'commitment',
  'unverified',
  'password',
];

describe('Home copy (11 §5.1)', () => {
  it('uses none of the never-say words', () => {
    const all: [string, string][] = [
      ...Object.entries(HOME_STRINGS),
      ['creditsLine', creditsLine('$4.80', 48)],
      ['waitingCount', waitingCount(2)],
      ...Object.entries(START_STRINGS),
      ['startProgress', startProgress(2, 4)],
      ['startHello', startHello('Marko')],
      ['startStepDone', startStepDone('Invite your first contact', 2, 4)],
    ];
    for (const [key, value] of all) {
      for (const word of NEVER) {
        const re = new RegExp(`\\b${word.replace(/[\\-]/g, '\\$&')}\\b`, 'i');
        expect(re.test(value), `${key}: "${value}" says "${word}"`).toBe(false);
      }
    }
  });

  it('has the briefed sentences', () => {
    expect(HOME_STRINGS.waitingNone).toBe('Nothing is waiting.');
    expect(HOME_STRINGS.errorLine).toBe("Couldn't read the latest. Trying again.");
    expect(creditsLine('$4.80', 48)).toBe('$4.80, about 48 proofs');
  });

  it('has the Start here sentences of B-11 §27', () => {
    expect(START_STRINGS.allSet).toBe("You're all set.");
    expect(startProgress(2, 4)).toBe('2 of 4');
    expect(startHello('Marko')).toBe('Say hello to Marko on AgentLink.');
    expect(startHello(null)).toBe('Say hello to my new contact on AgentLink.');
    expect(startStepDone('Invite your first contact', 2, 4)).toBe(
      'Step done: Invite your first contact. 2 of 4.',
    );
  });
});
