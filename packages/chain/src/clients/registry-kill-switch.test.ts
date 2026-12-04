// M3-4b-t-S0-c and M3-4b-t-T4-e: the gasless kill switch against the REAL registry (no mock of
// ./registry.js). T4-e ships the switch on (owner decision, 4 Dec 2026), for Base Sepolia (84532)
// USDC only. The kill switch itself stays proven by injecting it off: composeChainConfig then
// clears `eip3009` on every token even where the shipped token flag and the vault capability are
// both true, so gaslessToken refuses. Removing the switch check from the composition fails here.
import { describe, expect, it } from 'vitest';
import { BASE_SEPOLIA, GNOSIS_CHIADO, type ChainNetwork } from '../config/index.js';
import { gaslessToken } from '../fees/gasless.js';
import { loadOccV2Contracts, type OccV2Contracts } from '../occ-v2.js';
import {
  GASLESS_TOPUP_CHAIN_IDS,
  GASLESS_TOPUP_ENABLED,
  chainRegistry,
  composeChainConfig,
  gaslessTopUpSwitch,
  getChainConfig,
} from './registry.js';

function baseContracts(): OccV2Contracts {
  const contracts = loadOccV2Contracts(84532);
  if (contracts === undefined) throw new Error('test setup: no Base Sepolia deployment');
  return contracts;
}

describe('gasless top-up switch at the registry (real registry, M3-4b-t-T4-e)', () => {
  it('ships on, for Base Sepolia (84532) only', () => {
    expect(GASLESS_TOPUP_ENABLED).toBe(true);
    expect([...GASLESS_TOPUP_CHAIN_IDS]).toEqual([84532]);
    expect(Object.isFrozen(GASLESS_TOPUP_CHAIN_IDS)).toBe(true);
  });

  it('the real registry composes eip3009 for Base Sepolia USDC only; Chiado is unchanged', () => {
    const base = getChainConfig(84532);
    const chiado = getChainConfig(10200);
    if (base === undefined || chiado === undefined) throw new Error('test setup: chain missing');
    expect(base.feeTokens.map((t) => [t.symbol, t.eip3009])).toEqual([['USDC', true]]);
    expect(chiado.feeTokens.map((t) => [t.symbol, t.eip3009])).toEqual([['NATIVE', false]]);
    for (const c of chainRegistry()) {
      const flagged = c.feeTokens.filter((t) => t.eip3009 === true).map((t) => t.symbol);
      expect(flagged, c.key).toEqual(c.chainId === 84532 ? ['USDC'] : []);
    }
  });

  it('gaslessToken lets Base Sepolia USDC through and refuses Chiado, with the real registry', () => {
    const base = getChainConfig(84532);
    const chiado = getChainConfig(10200);
    if (base === undefined || chiado === undefined) throw new Error('test setup: chain missing');
    expect(gaslessToken(base, 'USDC')).toMatchObject({ chainId: 84532, symbol: 'USDC' });
    expect(() => gaslessToken(chiado, 'USDC')).toThrow();
    expect(() => gaslessToken(chiado, 'NATIVE')).toThrow();
  });

  it('kill switch (injected off): eip3009 false on Base Sepolia though the token and vault accept it', () => {
    const contracts = baseContracts();
    expect(contracts.depositWithAuthorization).toBe(true);
    expect(BASE_SEPOLIA.feeTokens.some((t) => t.eip3009 === true)).toBe(true);
    const off = composeChainConfig(BASE_SEPOLIA, contracts, { gaslessTopUp: false });
    expect(off.feeTokens.every((t) => t.eip3009 !== true)).toBe(true);
    // And a config composed with the switch off is refused as gasless_unavailable, not for another
    // reason, before anything is read or signed.
    let code: unknown;
    try {
      gaslessToken(off, 'USDC');
    } catch (error) {
      code = (error as { code?: unknown }).code;
    }
    expect(code).toBe('gasless_unavailable');
    // The default is the shipped switch (on).
    const on = composeChainConfig(BASE_SEPOLIA, contracts);
    expect(on.feeTokens.map((t) => t.eip3009)).toEqual([true]);
  });

  it('another testnet never composes eip3009, even with the token flag and the vault capability', () => {
    // Base Sepolia's USDC and a vault that accepts the top-up, under Chiado's chain ID (the only
    // other chain this release validates): the switch names Base Sepolia only.
    const network: ChainNetwork = { ...GNOSIS_CHIADO, feeTokens: BASE_SEPOLIA.feeTokens };
    const contracts: OccV2Contracts = { ...baseContracts(), chainId: 10200 };
    expect(contracts.depositWithAuthorization).toBe(true);
    expect(network.feeTokens.map((t) => t.eip3009)).toEqual([true]);
    const composed = composeChainConfig(network, contracts);
    expect(composed.feeTokens.map((t) => t.eip3009)).toEqual([false]);
  });

  it('a vault without the capability never composes eip3009 (Chiado shape)', () => {
    const contracts = loadOccV2Contracts(10200);
    if (contracts === undefined) throw new Error('test setup: no Chiado deployment');
    expect(contracts.depositWithAuthorization).toBe(false);
    const composed = composeChainConfig(GNOSIS_CHIADO, contracts);
    expect(composed.feeTokens.every((t) => t.eip3009 !== true)).toBe(true);
  });
  it('an injected switch can only turn the top-up off, never on over a shipped false', () => {
    // Shipped off: an injected true (or nothing) stays off.
    expect(gaslessTopUpSwitch(false, true)).toBe(false);
    expect(gaslessTopUpSwitch(false, undefined)).toBe(false);
    expect(gaslessTopUpSwitch(false, false)).toBe(false);
    // Shipped on: the default is on, an injected false turns it off.
    expect(gaslessTopUpSwitch(true, undefined)).toBe(true);
    expect(gaslessTopUpSwitch(true, true)).toBe(true);
    expect(gaslessTopUpSwitch(true, false)).toBe(false);
    // composeChainConfig follows the shipped switch for an injected true.
    const injected = composeChainConfig(BASE_SEPOLIA, baseContracts(), { gaslessTopUp: true });
    expect(injected.feeTokens.map((t) => t.eip3009)).toEqual([GASLESS_TOPUP_ENABLED]);
  });
});
