// CHIADO-ON (D-160 (12), owner 3 Dec 2026; 07 §6.3, D-40, D-46): Gnosis Chiado (10200) is back in
// automatic selection now that its campaign-2 live smoke test has passed (occ-v2-contracts
// deploy-testnet run 47081092409). Automatic selection uses exactly the registry chains the faucet
// serves (`isFaucetChain`), so an unfunded payer is never routed to a chain where it cannot get
// credits. New users start on the Base test network: with nothing funded anywhere, the top-up (and
// so the free test credits claim) is routed to the starting network, even though Chiado's on-chain
// NOTARIZE fee (0.001 xDAI) is lower than Base Sepolia's ($0.10 in USDC); Chiado is the fallback
// when no Base chain answered. Once a chain holds credits, the 07 §6.3 order applies unchanged.
import type { Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import type { ChainConfig } from '../config/index.js';
import type { FeeQuote } from '../fees/index.js';
import { isFaucetChain } from '../fees/faucet.js';
import {
  STARTING_NETWORK,
  isStartingChain,
  pickChain,
  type ChainFunding,
  type FundingDetection,
} from '../select/index.js';
import { autoSelectableChains, chainRegistry, getChainConfig, selectChain } from './index.js';
import { AUTO_SELECT_HELD_BACK, autoSelectableFrom } from './registry.js';

const PAYER: Hex = `0x${'11'.repeat(20)}`;
const CENT = 10_000n;
/** The on-chain fees of the campaign-2 contracts, in micro-dollars (1 token unit = $1, D-46). */
const BASE_FEE = 10n * CENT; // $0.10 in USDC
const CHIADO_FEE = 1_000n; // 0.001 xDAI (1e15 wei)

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

const feeOf = (config: ChainConfig): bigint => (config.chainId === 10200 ? CHIADO_FEE : BASE_FEE);

/** Every automatically selectable chain at its shipped fee, with `credits[chainId]` micro-dollars. */
function shipped(
  credits: Readonly<Record<number, bigint>> = {},
  order: 'registry' | 'reversed' = 'registry',
): FundingDetection {
  const configs = [...autoSelectableChains()];
  if (order === 'reversed') configs.reverse();
  const chains: ChainFunding[] = configs.map((config) => {
    const t = config.feeTokens[0];
    const scale = 10n ** BigInt((t?.decimals ?? 6) - 6);
    return {
      config,
      options: [
        {
          quote: quoteOf(config, feeOf(config)),
          credits: (credits[config.chainId] ?? 0n) * scale,
          topUpBalance: null,
        },
      ],
    };
  });
  return { payer: PAYER, chains, unavailable: [] };
}

const ORDERS = ['registry', 'reversed'] as const;

describe('automatic selection includes Gnosis Chiado again (CHIADO-ON)', () => {
  it('holds no chain back: both faucet testnets are automatically selectable', () => {
    expect(AUTO_SELECT_HELD_BACK).toEqual([]);
    expect(Object.isFrozen(AUTO_SELECT_HELD_BACK)).toBe(true);
    expect(autoSelectableChains().map((c) => c.chainId)).toEqual([84532, 10200]);
    expect(autoSelectableFrom(chainRegistry()).map((c) => c.chainId)).toEqual([84532, 10200]);
    expect(isFaucetChain(10200)).toBe(true);
  });

  it('the starting network is the Base family, and only Base Sepolia is a starting chain', () => {
    expect(STARTING_NETWORK).toBe('base');
    expect(isStartingChain(getChainConfig(84532) as ChainConfig)).toBe(true);
    expect(isStartingChain(getChainConfig(10200) as ChainConfig)).toBe(false);
  });

  it.each(ORDERS)(
    'a new user (no credits anywhere) starts on Base Sepolia though Chiado is cheaper (%s order)',
    (order) => {
      expect(pickChain(shipped({}, order))).toMatchObject({
        status: 'needs_credits',
        topUp: { chainId: 84532, feeUsd: '0.1', agentAddress: PAYER },
      });
    },
  );

  it.each(ORDERS)('credits on Base Sepolia only: Base Sepolia pays (%s order)', (order) => {
    expect(pickChain(shipped({ 84532: 100n * CENT }, order))).toMatchObject({
      status: 'ok',
      chainId: 84532,
      payFrom: 'credits',
    });
  });

  it.each(ORDERS)('credits on Chiado only: Chiado pays (%s order)', (order) => {
    expect(pickChain(shipped({ 10200: 100n * CENT }, order))).toMatchObject({
      status: 'ok',
      chainId: 10200,
      payFrom: 'credits',
    });
  });

  it.each(ORDERS)('credits on both: the cheaper funded chain, Chiado, pays (%s order)', (order) => {
    expect(pickChain(shipped({ 84532: 100n * CENT, 10200: 100n * CENT }, order))).toMatchObject({
      status: 'ok',
      chainId: 10200,
      reason: 'cheapest',
    });
  });

  it('a policy default chain still wins when it is funded', () => {
    expect(
      pickChain(shipped({ 84532: 100n * CENT, 10200: 100n * CENT }), { defaultChain: 'base' }),
    ).toMatchObject({ status: 'ok', chainId: 84532, reason: 'default' });
  });

  it('Gnosis is the fallback: with Base Sepolia not answering, a new user is routed to Chiado', () => {
    const all = shipped();
    const detection: FundingDetection = {
      ...all,
      chains: all.chains.filter((c) => c.config.chainId !== 84532),
      unavailable: [84532],
    };
    expect(pickChain(detection)).toMatchObject({
      status: 'needs_credits',
      topUp: { chainId: 10200 },
      unavailable: [84532],
    });
  });

  it('an explicit override can name either chain', () => {
    expect(selectChain({ chainId: 10200 }).chainId).toBe(10200);
    expect(pickChain(shipped(), { chainId: 10200 })).toMatchObject({
      status: 'needs_credits',
      topUp: { chainId: 10200 },
    });
  });

  it('with no funding information the plain default stays the first registry entry (Base Sepolia)', () => {
    expect(selectChain().chainId).toBe(84532);
  });

  it('fails closed on a non-testnet entry, even with its chain ID on the faucet allowlist', () => {
    const base = getChainConfig(84532) as ChainConfig;
    const asMainnet: ChainConfig = { ...base, testnet: false };
    expect(isFaucetChain(asMainnet.chainId)).toBe(true);
    expect(autoSelectableFrom([asMainnet]).map((c) => c.chainId)).toEqual([]);
    expect(autoSelectableFrom([asMainnet, base]).map((c) => c.chainId)).toEqual([84532]);
  });
});
