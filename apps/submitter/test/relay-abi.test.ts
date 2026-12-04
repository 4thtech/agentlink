// M3-4b-t-T4-e: the gasless top-up relay is wired to the vault's relay ABI. Without it the relay is
// never built and an enabled `/v1/deposit-authorization` answers 503 `unavailable` for everyone
// (index.ts relayFor), so turning the route on in staging would change nothing.
import { checkRelayAbi } from '@4thtech-io/chain';
import { occFeeVaultClientAbi, occFeeVaultRelayAbi } from '@4thtech-io/occ-v2-abi';
import { describe, expect, it } from 'vitest';
import indexSource from '../src/index.ts?raw';
import { DEPOSIT_RELAY_ABI } from '../src/relay-abi.js';

describe('the deposit relay ABI (M3-4b-t-T4-e)', () => {
  it('is the vault relay ABI of the pinned contracts release, accepted by checkRelayAbi', () => {
    expect(DEPOSIT_RELAY_ABI).toBe(occFeeVaultRelayAbi);
    expect(() => checkRelayAbi(DEPOSIT_RELAY_ABI)).not.toThrow();
  });

  it('carries depositWithAuthorization only, which the client ABI never does (D-89)', () => {
    const fns = (DEPOSIT_RELAY_ABI as readonly { type: string; name?: string }[])
      .filter((e) => e.type === 'function')
      .map((e) => e.name);
    expect(fns).toEqual(['depositWithAuthorization']);
    const client = (occFeeVaultClientAbi as readonly { type: string; name?: string }[]).map(
      (e) => e.name,
    );
    expect(client).not.toContain('depositWithAuthorization');
  });

  it('the Worker entry builds its relays with it', () => {
    expect(indexSource).toMatch(/from '\.\/relay-abi\.js'/);
    expect(indexSource).not.toMatch(/DEPOSIT_RELAY_ABI: unknown = null/);
  });
});
