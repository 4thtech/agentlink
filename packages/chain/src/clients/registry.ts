// The supported-chain registry and automatic chain selection (07 §6.1, §6.3; 03 §7; D-40).
//
// A `ChainConfig` is composed from the shipped network entry (M1-14) and the contracts of the
// pinned `@4thtech-io/occ-v2-abi` release (M1-3f), and only for chains that have both. Both ship
// with the client release; nothing is fetched at runtime, so no server can redirect a payment.
// The composition fails closed when the two disagree on the chain or on the fee tokens.
import {
  ChainConfigError,
  TESTNET_NETWORKS,
  validateChainNetwork,
  type Address,
  type ChainConfig,
  type ChainNetwork,
  type FeeToken,
} from '../config/index.js';
import { isFaucetChain } from '../fees/faucet.js';
import { loadOccV2Contracts, type OccV2Contracts } from '../occ-v2.js';
import { checkRpcUrl } from './rpc-url.js';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * Kill switch for the gasless EIP-3009 top-up (M3-4b-t-0). The Base Sepolia vault accepts
 * `depositWithAuthorization` from v0.1.0-testnet.4. M3-4b-t-T4-e switches it on (owner decision,
 * 4 Dec 2026) for the chains in `GASLESS_TOPUP_CHAIN_IDS` only: the owner-approved top-up from the
 * local app (04 §2.5.1 `credits.deposit`) through the submitter relay (07 §7). While false, no fee
 * token is composed `eip3009`, so `checkGaslessTopUp`, `gaslessToken` and the authorization builder
 * all refuse. Automatic network choice never counts a balance either way (pick.ts
 * `topUpFromBalance`). Changed only in a reviewed PR; there is no runtime override.
 */
export const GASLESS_TOPUP_ENABLED = true as boolean;

/** The only chains whose fee tokens may be composed `eip3009`: Base Sepolia (M3-4b-t-T4-e). */
export const GASLESS_TOPUP_CHAIN_IDS: readonly number[] = Object.freeze([84532]);

/**
 * The effective switch: an injected value can only turn the top-up off, never on over a shipped
 * false. Exported for tests.
 */
export function gaslessTopUpSwitch(shipped: boolean, injected?: boolean): boolean {
  return shipped && (injected ?? true);
}

/** Composition options. Tests only: callers use the registry, which takes the shipped switch. */
export interface ComposeOptions {
  /** The kill switch; can only turn off what `GASLESS_TOPUP_ENABLED` ships on. */
  readonly gaslessTopUp?: boolean;
}

function fail(code: string, message: string): never {
  throw new ChainConfigError(code, message);
}

/** Lowercase form; config addresses are lowercase (04 §2.5.1). */
const lower = (a: string): Address => a.toLowerCase() as Address;

function composeTokens(
  network: ChainNetwork,
  contracts: OccV2Contracts,
  gaslessTopUp: boolean,
): FeeToken[] {
  const chain = String(network.chainId);
  const gaslessChain = gaslessTopUp && GASLESS_TOPUP_CHAIN_IDS.includes(network.chainId);
  if (network.feeTokens.length !== contracts.feeTokens.length) {
    fail(
      'fee_token_mismatch',
      `chain ${chain}: the release and the entry list different fee tokens`,
    );
  }
  return network.feeTokens.map((t) => {
    const want = t.address === null ? ZERO_ADDRESS : t.address;
    const match = contracts.feeTokens.find(
      (d) => lower(d.address) === want && d.native === (t.address === null),
    );
    if (match?.decimals !== t.decimals) {
      fail(
        'fee_token_mismatch',
        `chain ${chain}: ${t.symbol} differs between the release and the entry`,
      );
    }
    // EIP-3009 is offered only where the token supports it AND the deployed vault accepts it
    // (AUDIT-FABLE-OCC19-1 M-1; Base Sepolia from v0.1.0-testnet.4), AND the kill switch is on for
    // this chain (M3-4b-t-T4-e: Base Sepolia only).
    const eip3009 = gaslessChain && t.eip3009 === true && contracts.depositWithAuthorization;
    return Object.freeze({
      ...t,
      eip3009,
      source: Object.freeze({ ...t.source }),
    });
  });
}

/** Composes and checks one chain's config. Exported for tests; callers use the registry. */
export function composeChainConfig(
  network: ChainNetwork,
  contracts: OccV2Contracts,
  options: ComposeOptions = {},
): ChainConfig {
  validateChainNetwork(network);
  const chain = String(network.chainId);
  if (contracts.chainId !== network.chainId) {
    fail('chain_mismatch', `chain ${chain}: the release deployment is for another chain`);
  }
  if (!contracts.testnet) fail('not_testnet', `chain ${chain}: launch testnets only`);
  for (const url of network.rpcUrls) {
    if (!checkRpcUrl(url).ok)
      fail('bad_rpc_url', `chain ${chain}: a shipped RPC URL breaks the 04 §4 rule`);
  }
  const feeTokens = composeTokens(
    network,
    contracts,
    gaslessTopUpSwitch(GASLESS_TOPUP_ENABLED, options.gaslessTopUp),
  );
  return Object.freeze({
    key: network.key,
    chainId: network.chainId,
    rpcUrls: Object.freeze([...network.rpcUrls]) as string[],
    contracts: Object.freeze({ vault: lower(contracts.feeVault), notary: lower(contracts.notary) }),
    feeTokens: Object.freeze(feeTokens) as FeeToken[],
    explorer: network.explorer,
    confirmations: network.confirmations,
    finalizedTag: network.finalizedTag,
    testnet: true,
    source: Object.freeze({ ...network.source }),
  });
}

let registry: readonly ChainConfig[] | undefined;

/**
 * The supported chains: every shipped network entry that has a deployment in the pinned release,
 * in deployment order. Testnets only in this release (mainnets arrive with M3-2a).
 */
export function chainRegistry(): readonly ChainConfig[] {
  registry ??= Object.freeze(
    TESTNET_NETWORKS.flatMap((network) => {
      const contracts = loadOccV2Contracts(network.chainId);
      return contracts ? [composeChainConfig(network, contracts)] : [];
    }),
  );
  return registry;
}

/**
 * Chains kept out of automatic selection until their live smoke test has passed. Empty: Gnosis
 * Chiado (10200), held back in release 0.5.20, passed its campaign-2 smoke test on 3 Dec 2026
 * (occ-v2-contracts deploy-testnet run 47081092409) and is back (CHIADO-ON, D-160 (12)). Data, so
 * holding a chain back again is adding its ID. A held-back chain stays in the registry, the faucet
 * allowlist, the KeyStore allowlist and verification; an explicit override still works.
 */
export const AUTO_SELECT_HELD_BACK: readonly number[] = Object.freeze([]);

/**
 * The registry chains that automatic selection and the default proof platform may use: in this
 * testnet release, exactly the testnets the testnet faucet serves (`isFaucetChain`, the hard-coded
 * allowlist in fees/faucet.ts). An unfunded payer is routed to the starting network (Base) or,
 * when none of its chains answered, the cheapest chain (07 §6.3, select/pick.ts), so a chain the
 * faucet does not serve would leave them with no way to get credits. Every registry chain stays
 * available to an explicit override and to verification.
 *
 * Today: Base Sepolia and Gnosis Chiado (`AUTO_SELECT_HELD_BACK` is empty again, CHIADO-ON).
 * Mainnets (M3-2a) need their own rule here: no faucet serves them.
 */
export function autoSelectableChains(): readonly ChainConfig[] {
  return autoSelectableFrom(chainRegistry());
}

/**
 * The selection rule over any chain list: a testnet the faucet serves. Fails closed on a non-testnet
 * entry even if its ID were ever on the faucet allowlist. Internal (not re-exported); tested directly.
 */
export function autoSelectableFrom(chains: readonly ChainConfig[]): readonly ChainConfig[] {
  return chains.filter(
    (c) => c.testnet && isFaucetChain(c.chainId) && !AUTO_SELECT_HELD_BACK.includes(c.chainId),
  );
}

/** The config for `chainId`, or undefined when this release does not support it. */
export function getChainConfig(chainId: number): ChainConfig | undefined {
  return chainRegistry().find((c) => c.chainId === chainId);
}

/** Options for `selectChain`. */
export interface SelectChainOptions {
  /** An Advanced-settings or tool `chain?` override (06 §2.4); never asked of the user. */
  readonly chainId?: number;
}

/**
 * Picks the chain for an action with no user choice (D-40, 02 F-51): the override when it names a
 * supported chain (Chiado included), otherwise the first automatically selectable chain. The
 * funded and cheapest-chain steps of 07 §6.3 live in `select/` (M1-26) and run over
 * `autoSelectableChains()`.
 */
export function selectChain(options: SelectChainOptions = {}): ChainConfig {
  if (options.chainId !== undefined) {
    const chosen = getChainConfig(options.chainId);
    if (!chosen) fail('unsupported_chain', 'that chain is not supported by this release');
    return chosen;
  }
  const first = autoSelectableChains()[0];
  if (!first) fail('unsupported_chain', 'this release supports no chain');
  return first;
}
