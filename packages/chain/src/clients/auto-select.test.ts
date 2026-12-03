// M1-3j-b: Gnosis Chiado (10200) joins automatic selection (07 §6.3, D-40, D-46), gated on the
// testnet faucet. Automatic selection uses exactly the registry chains the faucet serves
// (`isFaucetChain`), so an unfunded payer is never routed to a chain where it cannot get credits.
// This file plays the release where the faucet allowlist names Chiado (a mocked `fees/faucet.js`;
// everything else is real): Chiado is then picked, with the documented tie-break, and its top-up
// path is the faucet's native xDAI `depositFor`. The shipped allowlist is pinned in clients.test.ts.
import type { Hex } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import type { ChainConfig } from '../config/index.js';
import type { FeeQuote } from '../fees/index.js';
import { isFaucetChain } from '../fees/faucet.js';
import { pickChain, type ChainFunding, type FundingDetection } from '../select/index.js';
import { autoSelectableChains, chainRegistry, getChainConfig, selectChain } from './index.js';
import { autoSelectableFrom } from './registry.js';

vi.mock('../fees/faucet.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../fees/faucet.js')>();
  const ids: readonly number[] = Object.freeze([84532, 10200]);
  return {
    ...real,
    FAUCET_CHAIN_IDS: ids,
    isFaucetChain: (chainId: unknown) =>
      typeof chainId === 'number' && Number.isSafeInteger(chainId) && ids.includes(chainId),
  };
});

const PAYER: Hex = `0x${'11'.repeat(20)}`;
const CENT = 10_000n;

function quoteOf(config: ChainConfig, micros: bigint): FeeQuote {
  const t = config.feeTokens[0];
  if (!t) throw new Error('no fee token');
  const total = micros * 10n ** BigInt(t.decimals - 6);
  const usd = (Number(micros) / 1e6).toString();
  return Object.freeze({
    chainId: config.chainId,
    feeType: 'NOTARIZE',
    token: t.symbol,
    tokenAddress: t.address,
    appId: `0x${'0'.repeat(64)}` as Hex,
    protocolPart: total,
    integratorPart: 0n,
    total,
    protocolUsd: usd,
    integratorUsd: '0',
    usd,
  });
}

/** Every automatically selectable chain at the same fee, with `credits` micro-dollars on each. */
function sameFee(fee: bigint, credits: bigint): FundingDetection {
  const chains: ChainFunding[] = autoSelectableChains().map((config) => {
    const t = config.feeTokens[0];
    const scale = 10n ** BigInt((t?.decimals ?? 6) - 6);
    return {
      config,
      options: [{ quote: quoteOf(config, fee), credits: credits * scale, topUpBalance: null }],
    };
  });
  return { payer: PAYER, chains, unavailable: [] };
}

describe('automatic selection holds Gnosis Chiado back (OCC-ABI-V2-CAMPAIGN2)', () => {
  it('never selects Chiado automatically, though the registry and the faucet still know it', () => {
    const ids = autoSelectableChains().map((c) => c.chainId);
    expect(ids).toEqual([84532]);
    expect(ids).not.toContain(10200);
    expect(getChainConfig(10200)).toBeDefined();
    expect(isFaucetChain(10200)).toBe(true);
    expect(
      autoSelectableFrom(chainRegistry())
        .map((c) => c.chainId)
        .includes(10200),
    ).toBe(false);
  });

  it('an unfunded payer is routed to Base Sepolia, never Chiado', () => {
    expect(pickChain(sameFee(5n * CENT, 0n))).toMatchObject({
      status: 'needs_credits',
      topUp: { chainId: 84532, agentAddress: PAYER },
    });
  });

  it('funded on every automatic chain: Base Sepolia pays', () => {
    expect(pickChain(sameFee(5n * CENT, 100n * CENT))).toMatchObject({
      status: 'ok',
      chainId: 84532,
    });
  });

  it('credits that exist only on Chiado are not used by automatic selection', () => {
    const chains: ChainFunding[] = autoSelectableChains().map((config) => ({
      config,
      options: [{ quote: quoteOf(config, 5n * CENT), credits: 0n, topUpBalance: null }],
    }));
    const picked = pickChain({ payer: PAYER, chains, unavailable: [] });
    expect(picked.status).toBe('needs_credits');
    if (picked.status === 'needs_credits') expect(picked.topUp.chainId).toBe(84532);
  });

  it('an explicit override can still name Chiado', () => {
    expect(selectChain({ chainId: 10200 }).chainId).toBe(10200);
  });

  it('fails closed on a non-testnet entry, even with its chain ID on the faucet allowlist', () => {
    const base = getChainConfig(84532) as ChainConfig;
    const asMainnet: ChainConfig = { ...base, testnet: false };
    expect(isFaucetChain(asMainnet.chainId)).toBe(true);
    expect(autoSelectableFrom([asMainnet]).map((c) => c.chainId)).toEqual([]);
    expect(autoSelectableFrom([asMainnet, base]).map((c) => c.chainId)).toEqual([84532]);
  });
});
