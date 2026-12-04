// Zero-config chain selection (07 §6.3, D-40, 02 F-51; M1-26): detect credits and top-up balances
// on every supported chain, then pick the default chain if funded, otherwise the cheapest funded
// chain, otherwise `needs_credits` routed to the starting network (Base) or, failing that, the
// cheapest chain. The user never chooses a chain;
// the `chainId` override exists for Advanced settings and the tools' `chain?` input only.
import type { ChainReader } from '../fees/index.js';
import { canonicalAddress, ChainInputError, type Hex } from '../ids/index.js';
import { checkDetectOptions, detectFunding, type DetectOptions } from './detect.js';
import { pickChain, type ChainSelection, type FundingDetection, type PickOptions } from './pick.js';

export {
  DEFAULT_DETECT_BUDGET_MS,
  MAX_DETECT_BUDGET_MS,
  detectFunding,
  type DetectOptions,
} from './detect.js';
export {
  KNOWN_MAINNET_CHAIN_IDS,
  STARTING_NETWORK,
  chainFamily,
  isSelectableChain,
  isStartingChain,
  pickChain,
  type ChainFunding,
  type ChainSelection,
  type FundingDetection,
  type FundingOption,
  type PayFrom,
  type PickOptions,
  type TopUpRoute,
} from './pick.js';

/** How long a detection is reused by default (07 §6.3: "a short cache (e.g. 60 s)"). */
export const DEFAULT_DETECT_CACHE_MS = 60_000;
const MAX_DETECT_CACHE_MS = 300_000;
const MAX_CACHE_ENTRIES = 32;

export type SelectOptions = DetectOptions & PickOptions;

/** Detects, then picks the chain for one paid action (07 §6.3). */
export async function selectPayingChain(
  chains: readonly ChainReader[],
  payer: Hex,
  options: SelectOptions,
): Promise<ChainSelection> {
  return pickChain(await detectFunding(chains, payer, options), options);
}

export interface ChainSelectorOptions {
  /** Cache time in ms, 0 to 300 000; default 60 000. 0 turns the cache off. */
  readonly ttlMs?: number;
  /** Clock, for tests. */
  readonly now?: () => number;
}

export interface ChainSelector {
  select(
    chains: readonly ChainReader[],
    payer: Hex,
    options: SelectOptions,
  ): Promise<ChainSelection>;
  /** Drops every cached detection (for example after credits changed). */
  clear(): void;
}

/**
 * A selector that reuses a detection for a short time per payer, action and chain set, and only
 * when it gave a funded selection: `needs_credits` and `unavailable` always read again, as does a
 * detection with an unavailable chain. The paid path calls `clear()` after spending (M1-4c).
 */
export function createChainSelector(options: ChainSelectorOptions = {}): ChainSelector {
  const ttl = options.ttlMs ?? DEFAULT_DETECT_CACHE_MS;
  if (!Number.isInteger(ttl) || ttl < 0 || ttl > MAX_DETECT_CACHE_MS) {
    throw new ChainInputError('invalid_ttl', 'ttlMs: an integer from 0 to 300000');
  }
  const now = options.now ?? Date.now;
  const cache = new Map<string, { at: number; detection: FundingDetection }>();
  return Object.freeze({
    async select(chains: readonly ChainReader[], payer: Hex, opts: SelectOptions) {
      const who = canonicalAddress(payer, 'payer');
      checkDetectOptions(opts);
      const ids = chains.map((c) => c.config.chainId).sort((a, b) => a - b);
      const key = [
        who,
        opts.feeType,
        (opts.appId ?? '').toLowerCase(),
        ids.join(','),
        // A detection without balances never answers a call that counts them (T4-e).
        opts.topUpFromBalance === true ? 'balance' : '',
      ].join('|');
      const hit = cache.get(key);
      if (hit && now() - hit.at <= ttl) {
        const cached = pickChain(hit.detection, opts);
        // Only a funded selection is reused: credits added outside this client (a top-up link,
        // the faucet) must show on the next attempt, so anything else reads again.
        if (cached.status === 'ok') return cached;
      }
      cache.delete(key);
      const detection = await detectFunding(chains, who, opts);
      const selection = pickChain(detection, opts);
      if (ttl > 0 && selection.status === 'ok' && detection.unavailable.length === 0) {
        if (cache.size >= MAX_CACHE_ENTRIES) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(key, { at: now(), detection });
      }
      return selection;
    },
    clear() {
      cache.clear();
    },
  });
}

/**
 * After a paid action, a deposit or a refusal for missing credits (IR-M1-26-1; 07 §6.3): drops the
 * cached detections, then selects exactly once from fresh reads. Never pay from a cached funded
 * detection after credits changed.
 */
export function selectAgain(
  selector: Pick<ChainSelector, 'select' | 'clear'>,
  chains: readonly ChainReader[],
  payer: Hex,
  options: SelectOptions,
): Promise<ChainSelection> {
  selector.clear();
  return selector.select(chains, payer, options);
}
