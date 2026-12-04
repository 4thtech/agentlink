// Settings of the submitter Worker (07 §7; 05 §3.3; FA-1). The defaults are the spec's; each
// override is bounded. Any invalid value makes readConfig return null, and the Worker fails closed
// (`unavailable`), never running with a guessed setting.
//
// Vars (wrangler.toml, reviewed in PRs): SUBMITTER_CHAINS and the optional overrides below.
// Worker secrets (set by the owner with `wrangler secret put`, never in a file; M1-10c):
//   SUBMITTER_IP_KEY             32 random bytes, base64url: the per-IP rate bucket HMAC key
//   SUBMITTER_GAS_KEY_<chainId>  the chain's gas key, 0x + 64 hex (a hot key, low balance)
//   SUBMITTER_RPC_URLS_<chainId> optional: comma-separated RPC URLs (may carry a provider key)
// Optional var SUBMITTER_MAX_FEE_PER_GAS_WEI: a ceiling on every transaction's maxFeePerGas.
import { decodeBase64url } from '@4thtech-io/crypto';
import {
  FAUCET_MAX_USD_CENTS,
  GASLESS_CHAIN_IDS,
  getChainConfig,
  isFaucetChain,
  type FaucetChain,
  type Hex,
} from '@4thtech-io/chain';
import type { EngineSettings } from './engine.js';

export interface Limits {
  /** Items accepted per IP (IPv6 /64) per hour, all items counted (FA-3: replays count here). */
  readonly ipItemsPerHour: number;
  /** New items (not already on-chain) per signer per chain per hour. */
  readonly signerItemsPerHour: number;
  /** `/v1/status` and `/v1/health` requests per IP (IPv6 /64) per hour. */
  readonly ipReadsPerHour: number;
}

export interface SubmitterConfig {
  /** Served chain IDs: supported testnets only (M1-10a). */
  readonly chains: readonly number[];
  readonly settings: EngineSettings;
  readonly limits: Limits;
  /** The per-IP bucket key. */
  readonly ipKey: Uint8Array;
  /** Optional ceiling on any transaction's `maxFeePerGas`, in wei; null: none. */
  readonly maxFeePerGasWei: bigint | null;
}

export const DEFAULTS = Object.freeze({
  /** FA-1: a small fixed margin over the simulated gas, never a large default. */
  gasMargin: 25_000n,
  /**
   * H-1: the most simulated gas one item may use alone. The planned bound on the gas forwarded to
   * isValidSignature (500 000, M3-1a) plus a notarize with credits (05 §3.4: at most 170 000) and
   * a reserve for the batch call, rounded up.
   */
  maxItemGas: 700_000n,
  /** M-2: no receipt after this long: replace with raised fees. */
  stuckAfterSeconds: 180,
  /** M-2: replacements before a transaction counts as dropped and its items are queued again. */
  maxReplacements: 3,
  /** M1-10a-c: a held item stops retrying a day after intake. */
  maxHeldSeconds: 86_400,
  /** D-62: 1 h. */
  soloAfterRevertSeconds: 3_600,
  codeSignerMode: 'solo' as const,
  /** The 05 §3.4 batch gas target is for n = 20. */
  maxBatch: 20,
  /** Finished items and transactions are kept a day for `/v1/status`. */
  retentionSeconds: 86_400,
  ipItemsPerHour: 600,
  signerItemsPerHour: 120,
  ipReadsPerHour: 600,
});

const DECIMAL_WEI = /^[1-9][0-9]{0,17}$/;

const INTEGER = /^(0|[1-9][0-9]{0,8})$/;

function intVar(
  env: Record<string, unknown>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number | null {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !INTEGER.test(raw)) return null;
  const value = Number(raw);
  return value >= min && value <= max ? value : null;
}

/** Reads and checks the settings; null when anything is missing or out of bounds. */
export function readConfig(env: Record<string, unknown>): SubmitterConfig | null {
  const chainsRaw = env.SUBMITTER_CHAINS;
  if (typeof chainsRaw !== 'string' || chainsRaw === '') return null;
  const chains: number[] = [];
  for (const part of chainsRaw.split(',')) {
    if (!INTEGER.test(part)) return null;
    const chainId = Number(part);
    const config = getChainConfig(chainId);
    if (!config || !config.testnet || chains.includes(chainId)) return null;
    chains.push(chainId);
  }
  const ipKeyRaw = env.SUBMITTER_IP_KEY;
  if (typeof ipKeyRaw !== 'string') return null;
  let ipKey: Uint8Array;
  try {
    ipKey = decodeBase64url(ipKeyRaw);
  } catch {
    return null;
  }
  if (ipKey.length !== 32) return null;

  const gasMargin = intVar(env, 'SUBMITTER_GAS_MARGIN', Number(DEFAULTS.gasMargin), 0, 200_000);
  const solo = intVar(
    env,
    'SUBMITTER_SOLO_AFTER_REVERT_SECONDS',
    DEFAULTS.soloAfterRevertSeconds,
    60,
    7 * 86_400,
  );
  const maxBatch = intVar(env, 'SUBMITTER_MAX_BATCH', DEFAULTS.maxBatch, 1, 20);
  const maxItemGas = intVar(
    env,
    'SUBMITTER_MAX_ITEM_GAS',
    Number(DEFAULTS.maxItemGas),
    100_000,
    2_000_000,
  );
  const stuck = intVar(env, 'SUBMITTER_STUCK_AFTER_SECONDS', DEFAULTS.stuckAfterSeconds, 30, 3_600);
  const replacements = intVar(env, 'SUBMITTER_MAX_REPLACEMENTS', DEFAULTS.maxReplacements, 0, 10);
  const maxHeld = intVar(
    env,
    'SUBMITTER_MAX_HELD_SECONDS',
    DEFAULTS.maxHeldSeconds,
    300,
    7 * 86_400,
  );
  const reads = intVar(env, 'SUBMITTER_IP_READS_PER_HOUR', DEFAULTS.ipReadsPerHour, 1, 100_000);
  const feeRaw = env.SUBMITTER_MAX_FEE_PER_GAS_WEI;
  let maxFeePerGasWei: bigint | null = null;
  if (feeRaw !== undefined && feeRaw !== '') {
    if (typeof feeRaw !== 'string' || !DECIMAL_WEI.test(feeRaw)) return null;
    maxFeePerGasWei = BigInt(feeRaw);
  }
  const ipItems = intVar(env, 'SUBMITTER_IP_ITEMS_PER_HOUR', DEFAULTS.ipItemsPerHour, 1, 100_000);
  const signerItems = intVar(
    env,
    'SUBMITTER_SIGNER_ITEMS_PER_HOUR',
    DEFAULTS.signerItemsPerHour,
    1,
    10_000,
  );
  const mode = env.SUBMITTER_CODE_SIGNER_MODE ?? DEFAULTS.codeSignerMode;
  if (mode !== 'solo' && mode !== 'one-per-batch') return null;
  if (
    gasMargin === null ||
    solo === null ||
    maxBatch === null ||
    maxItemGas === null ||
    stuck === null ||
    replacements === null ||
    maxHeld === null ||
    reads === null ||
    ipItems === null ||
    signerItems === null
  ) {
    return null;
  }
  return Object.freeze({
    chains: Object.freeze(chains),
    settings: Object.freeze({
      gasMargin: BigInt(gasMargin),
      soloAfterRevertSeconds: solo,
      codeSignerMode: mode,
      maxBatch,
      retentionSeconds: DEFAULTS.retentionSeconds,
      maxItemGas: BigInt(maxItemGas),
      stuckAfterSeconds: stuck,
      maxReplacements: replacements,
      maxHeldSeconds: maxHeld,
    }),
    limits: Object.freeze({
      ipItemsPerHour: ipItems,
      signerItemsPerHour: signerItems,
      ipReadsPerHour: reads,
    }),
    ipKey,
    maxFeePerGasWei,
  });
}

/**
 * The testnet credits faucet (05 §9; SUB-7; M1-10b). Off unless SUBMITTER_FAUCET_CHAINS names
 * chains, each on the hard-coded allowlist of @4thtech-io/chain (`isFaucetChain`; Base Sepolia and
 * Gnosis Chiado, M1-3j-c) and a testnet in the shipped config. Anything invalid turns the faucet off
 * (null) and leaves the rest of the submitter running.
 *
 * Vars: SUBMITTER_FAUCET_CHAINS, SUBMITTER_FAUCET_ADDRESS_<chainId> (below) and the bounded
 * overrides below.
 * Worker secrets (set by the owner with `wrangler secret put`, never in a file; M1-10c):
 *   SUBMITTER_FAUCET_KEY_<chainId>  the chain's faucet key, 0x + 64 hex, separate from its gas key
 *                                   and per environment (D-88); it holds testnet funds only
 * The faucet uses the submitter's RPC URLs, fee ceiling and per-IP bucket key.
 */
export interface FaucetConfig {
  readonly chains: readonly number[];
  /** What one claim credits, in US cents of the chain's fee token. */
  readonly usdCents: number;
  /** One claim per agent per chain within this many seconds. */
  readonly agentWindowSeconds: number;
  /** Claims per IP (IPv6 /64) per chain per UTC day. */
  readonly ipClaimsPerDay: number;
  /** Claims per chain per UTC day, from everyone (new identities are free, so this is the bound). */
  readonly dailyCap: number;
  /** Faucet requests per IP (IPv6 /64) per hour, whatever their outcome. */
  readonly ipRequestsPerHour: number;
}

export const FAUCET_DEFAULTS = Object.freeze({
  /** $0.50: five proofs at the beta price (12 §2); owner decision 2026-10-22 (M1-10b-e). */
  usdCents: 50,
  agentWindowSeconds: 86_400,
  ipClaimsPerDay: 20,
  dailyCap: 200,
  ipRequestsPerHour: 60,
});

/** Reads and checks the faucet settings; null when the faucet is off or anything is invalid. */
export function readFaucetConfig(env: Record<string, unknown>): FaucetConfig | null {
  const chainsRaw = env.SUBMITTER_FAUCET_CHAINS;
  if (typeof chainsRaw !== 'string' || chainsRaw === '') return null;
  const chains: number[] = [];
  for (const part of chainsRaw.split(',')) {
    if (!INTEGER.test(part)) return null;
    const chainId = Number(part);
    if (!isFaucetChain(chainId) || getChainConfig(chainId)?.testnet !== true) return null;
    if (chains.includes(chainId)) return null;
    chains.push(chainId);
  }
  const usdCents = intVar(
    env,
    'SUBMITTER_FAUCET_USD_CENTS',
    FAUCET_DEFAULTS.usdCents,
    1,
    FAUCET_MAX_USD_CENTS,
  );
  const window = intVar(
    env,
    'SUBMITTER_FAUCET_AGENT_WINDOW_SECONDS',
    FAUCET_DEFAULTS.agentWindowSeconds,
    3_600,
    30 * 86_400,
  );
  const perIp = intVar(
    env,
    'SUBMITTER_FAUCET_IP_CLAIMS_PER_DAY',
    FAUCET_DEFAULTS.ipClaimsPerDay,
    1,
    1_000,
  );
  const cap = intVar(env, 'SUBMITTER_FAUCET_DAILY_CAP', FAUCET_DEFAULTS.dailyCap, 1, 100_000);
  const requests = intVar(
    env,
    'SUBMITTER_FAUCET_IP_REQUESTS_PER_HOUR',
    FAUCET_DEFAULTS.ipRequestsPerHour,
    1,
    10_000,
  );
  if (usdCents === null || window === null || perIp === null || cap === null || requests === null) {
    return null;
  }
  return Object.freeze({
    chains: Object.freeze(chains),
    usdCents,
    agentWindowSeconds: window,
    ipClaimsPerDay: perIp,
    dailyCap: cap,
    ipRequestsPerHour: requests,
  });
}

/**
 * Low-balance thresholds of one chain's gas and faucet wallets (M1-10b-e). `/v1/health` reports
 * `gas: low` under `gasLowWei` and `faucet: low` under `faucetLowUsdCents` of the faucet's fee
 * token (or when the faucet's own gas is under `gasLowWei`); the scheduled pool alert
 * (`.github/workflows/submitter-pool.yml`) fails on either. A faucet that cannot cover one grant is
 * `paused` and refuses claims, whatever the thresholds (pool.ts, faucet-claim.ts).
 */
export interface PoolThresholds {
  /** The faucet is low under this many US cents of the fee token it credits. */
  readonly faucetLowUsdCents: number;
  /** A gas wallet (the submitter's, or the faucet's own gas) is low under this many wei. */
  readonly gasLowWei: bigint;
  /** False until the figures are checked against the chain's own measured costs. */
  readonly measured: boolean;
}

/**
 * Per chain, in the chain's native units. Base Sepolia, measured 2026-10-22 on the production
 * wallets: the pool is bound by the faucet's test USDC, not by gas; low under $20 (40 grants of
 * $0.50); a proof costs about 1.1e-6 ETH of gas, so the gas wallet is low under 1 000 proofs
 * (0.0011 ETH). Chiado: no measurement yet; the same figures in xDAI (its native coin and fee
 * token), to verify after the first Chiado transactions.
 */
export const POOL_THRESHOLDS: Readonly<Record<number, PoolThresholds>> = Object.freeze({
  84532: Object.freeze({
    faucetLowUsdCents: 2_000,
    gasLowWei: 1_100_000_000_000_000n,
    measured: true,
  }),
  // To verify after the first Chiado transactions (M1-10b-e).
  10200: Object.freeze({
    faucetLowUsdCents: 2_000,
    gasLowWei: 1_100_000_000_000_000n,
    measured: false,
  }),
});

/** The pool thresholds of a chain, or null when it has none. */
export function poolThresholds(chainId: number): PoolThresholds | null {
  return Object.hasOwn(POOL_THRESHOLDS, chainId) ? (POOL_THRESHOLDS[chainId] ?? null) : null;
}

const FAUCET_ADDRESS = /^0x[0-9a-f]{40}$/;
const ZERO_ADDRESS = `0x${'0'.repeat(40)}`;

/**
 * The faucet wallet this environment pins for a chain (M1-10b-b): the var
 * SUBMITTER_FAUCET_ADDRESS_<chainId>, a lowercase address (public; never a key). Null when absent
 * or malformed: that chain then has no faucet.
 */
export function readFaucetAddress(env: Record<string, unknown>, chainId: number): Hex | null {
  const raw = env[`SUBMITTER_FAUCET_ADDRESS_${String(chainId)}`];
  if (typeof raw !== 'string' || !FAUCET_ADDRESS.test(raw) || raw === ZERO_ADDRESS) return null;
  return raw as Hex;
}

/**
 * Faucet key separation across environments (M1-10b-b; D-88; release §4.5): staging and production
 * each pin their own faucet address in wrangler.toml (test/smoke-config.test.ts asserts they
 * differ), and the faucet serves only a wallet whose address is its environment's pin. A faucet key
 * set in the wrong environment, or one shared by both, leaves the faucet unavailable there.
 */
export function pinnedFaucet(
  env: unknown,
  chainId: number,
  faucet: FaucetChain | null,
): FaucetChain | null {
  if (faucet === null || typeof env !== 'object' || env === null) return null;
  const pinned = readFaucetAddress(env as Record<string, unknown>, chainId);
  return pinned !== null && faucet.faucetAddress.toLowerCase() === pinned ? faucet : null;
}

/**
 * Gasless top-ups (07 §7 `POST /v1/deposit-authorization`; 05 §2.5; 12 §4.1; M3-4b-t-3). Off unless
 * SUBMITTER_DEPOSIT_AUTH_CHAINS names chains, each a gasless testnet of @4thtech-io/chain
 * (`GASLESS_CHAIN_IDS`: Base Sepolia only) and a testnet in the shipped config. While it is off the
 * route answers 501 `not_available`, as before. Anything invalid turns it off (null) and leaves
 * the rest of the submitter running.
 *
 * Vars: SUBMITTER_DEPOSIT_AUTH_CHAINS and the bounded overrides below (per agent, per IP, the
 * route's global hourly cap and its hourly bound on requests that reach the relay).
 * Worker secrets (set by the owner with `wrangler secret put`, never in a file):
 *   SUBMITTER_DEPOSIT_GAS_KEY_<chainId>  the relay's own gas key, 0x + 64 hex, never the chain's
 *                                        submitter gas key or faucet key (index.ts): its wallet
 *                                        pays the network cost of top-ups only, so griefing it
 *                                        cannot drain the wallet that relays proofs
 * The relay uses the submitter's RPC URLs, fee ceiling and per-IP bucket key.
 */
export interface DepositAuthConfig {
  readonly chains: readonly number[];
  /** Top-ups sent per agent (`auth.from`) per chain per hour; only checked authorizations count. */
  readonly agentRequestsPerHour: number;
  /** Requests per IP (IPv6 /64) per hour, whatever their outcome. */
  readonly ipRequestsPerHour: number;
  /**
   * Top-ups per hour across every IP, agent and chain; only authorizations that pass every relay
   * check count (M3-4b-t-T3-b, M3-4b-t-T3-c): a backstop on the relay's gas use.
   */
  readonly requestsPerHour: number;
  /**
   * Requests per hour across every IP, agent and chain that reach the relay (well-formed, for the
   * vault, in their window), whatever their outcome, counted before any chain read: a backstop on
   * the relay's RPC use (M3-4b-t-T3-c).
   */
  readonly checksPerHour: number;
}

export const DEPOSIT_AUTH_DEFAULTS = Object.freeze({
  /** Owner decision 2026-10-23: 5 per agent per hour. */
  agentRequestsPerHour: 5,
  ipRequestsPerHour: 20,
  requestsPerHour: 200,
  checksPerHour: 1_000,
});

/** Reads and checks the gasless top-up settings; null when the route is off or anything is invalid. */
export function readDepositAuthConfig(env: Record<string, unknown>): DepositAuthConfig | null {
  const chainsRaw = env.SUBMITTER_DEPOSIT_AUTH_CHAINS;
  if (typeof chainsRaw !== 'string' || chainsRaw === '') return null;
  const chains: number[] = [];
  for (const part of chainsRaw.split(',')) {
    if (!INTEGER.test(part)) return null;
    const chainId = Number(part);
    if (!GASLESS_CHAIN_IDS.includes(chainId) || getChainConfig(chainId)?.testnet !== true) {
      return null;
    }
    if (chains.includes(chainId)) return null;
    chains.push(chainId);
  }
  const agent = intVar(
    env,
    'SUBMITTER_DEPOSIT_AUTH_AGENT_REQUESTS_PER_HOUR',
    DEPOSIT_AUTH_DEFAULTS.agentRequestsPerHour,
    1,
    60,
  );
  const ip = intVar(
    env,
    'SUBMITTER_DEPOSIT_AUTH_IP_REQUESTS_PER_HOUR',
    DEPOSIT_AUTH_DEFAULTS.ipRequestsPerHour,
    1,
    1_000,
  );
  const all = intVar(
    env,
    'SUBMITTER_DEPOSIT_AUTH_REQUESTS_PER_HOUR',
    DEPOSIT_AUTH_DEFAULTS.requestsPerHour,
    1,
    10_000,
  );
  const checks = intVar(
    env,
    'SUBMITTER_DEPOSIT_AUTH_CHECKS_PER_HOUR',
    DEPOSIT_AUTH_DEFAULTS.checksPerHour,
    1,
    100_000,
  );
  if (agent === null || ip === null || all === null || checks === null) return null;
  return Object.freeze({
    chains: Object.freeze(chains),
    agentRequestsPerHour: agent,
    ipRequestsPerHour: ip,
    requestsPerHour: all,
    checksPerHour: checks,
  });
}
