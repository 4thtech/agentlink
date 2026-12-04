// Add credits by QR on Chiado, and withdraw credits (M1-11c-a4c; D-122, D-123; 12 §4.1, §4.4;
// 05 §2.5; 04 §2.5, §2.5.1; 07 §6.2).
//
// - `readTopUp`: where the agent can be paid. On a top-up chain (Gnosis Chiado only for now, D-123:
//   its fee asset is native xDAI, which is also what pays the network cost) the agent's own address
//   receives xDAI by a plain transfer; this reads what the account holds, how much of it can become
//   credits once the gas reserve is kept, and the credits it can withdraw, with the price of one
//   proof and the least that becomes credits at once, both from the chain's own quote (CHIADO-ON;
//   never a fixed amount: the campaign-2 Chiado fee is 0.001 xDAI). Any other testnet is
//   "coming soon" (Base Sepolia waits for the gasless top-up, M1-3c). A mainnet is never listed.
//   Reads only: no key is used and direct mode is never asked for.
// - M3-4b-t-T4-c: Base Sepolia test USDC is `gasless` while the chain package's kill switch lets the
//   token through (`kit.gaslessToken`; GASLESS_TOPUP_ENABLED, compile-time) and the runtime has the
//   submitter port; otherwise it stays "coming soon". The view reads the agent's USDC and credits
//   and counts the approved top-ups of the rolling hour (the same rows the step counts).
// - `addReceivedFunds`: after a fresh owner-signed `credits.deposit` (owner presence, 04 §2.5), the
//   agent's own `deposit{value}(address(0), amount)` on that chain, signed by its KeyStore (M1-4c-b)
//   and paid for from the same account. The amount is exactly the signed one, at least the minimum
//   read fresh from the chain quote, and the gas reserve always stays: `amount + reserve <= balance`,
//   or nothing is sent.
// - `withdrawCredits`: after a fresh owner-signed `credits.withdraw`, `withdraw(token, amount, to)`
//   with `to` the agent's own account, the only recipient allowed until the owner-signed recipient
//   grant exists (IR-M1-4c-b-1 M-1; the KeyStore refuses any other recipient too).
// - Order: the object checks (signature, agent, owner, freshness, nonce), then the chain, token,
//   amount and recipient rules against a fresh read, then the nonce is recorded (each object applies
//   once), then direct mode is built and the call sent. A refusal before the nonce record writes
//   nothing; a failure after it needs a new owner confirmation.
// - M3-4b-t-T4-c: an owner-signed `credits.deposit` for Base Sepolia USDC passes the same object
//   checks (`verifyCredits`, writes nothing), then goes to `runGaslessTopUp`, which re-checks the
//   object through the same verifier, records the nonce together with the hourly count, and only
//   then has the agent KeyStore sign. The amount is only the signed one. `done` only once
//   `creditsOf` rose (I-3). No other caller reaches the step (I-4).
// - Results are fixed words. Never a transaction hash, address, key, URL or error text (I-7);
//   failures are logged as fixed codes only.
import type { ChainState, Hex, PollOptions } from '@4thtech-io/chain';
import { nowOf, type CoreContext } from '../context.js';
import type { OwnerActionRefusal } from '../owner-action.js';
import type { OwnerActions } from '../owner-actions.js';
import {
  GASLESS_TOPUP_LIMIT_PER_HOUR,
  heldByUnconfirmed,
  runGaslessTopUp,
  type GaslessApprovalPort,
  type GaslessTopUpResult,
} from './gasless-topup.js';
import type { ProofChain, ProofsPlatform } from './platform.js';

/** The chains where funds sent to the agent's address can become credits (D-123: Chiado now). */
export const TOP_UP_CHAIN_IDS: readonly number[] = Object.freeze([10200]);

/**
 * What stays in the agent's account after turning received funds into credits: 0.01 xDAI. A Chiado
 * `deposit` or `withdraw` costs well under 0.0001 xDAI at 1 gwei, so the reserve pays for many later
 * withdrawals, and a withdrawal never strands credits for lack of a network fee.
 */
export const TOP_UP_GAS_RESERVE_WEI = 10n ** 16n;

/**
 * The least that is turned into credits at once: the price of one proof, the vault's NOTARIZE quote
 * read from the chain (CHIADO-ON). The native deposit has no on-chain floor (`minGaslessDeposit`
 * applies to the gasless path only, 12 §4.1), so this keeps a deposit from adding less than one
 * proof. It follows the chain: 0.001 xDAI on the campaign-2 Chiado contracts.
 */
export function topUpMinimum(proofFee: bigint): bigint {
  return proofFee;
}

/**
 * What one confirmation adds of the test USDC that arrived (owner question Q3, open: this is the
 * recommended default, not a decision). One tap adds all that arrived, at most `max`; below `min`,
 * nothing. Switching to a $5..$50 picker changes only this rule (and the node's exact-amount check).
 */
export function usdcTopUpAddable(
  balance: bigint,
  bounds: { readonly min: bigint; readonly max: bigint },
): bigint {
  if (balance < bounds.min) return 0n;
  return balance > bounds.max ? bounds.max : balance;
}

/** The gasless top-up's chain and token (12 §4.1; the step checks the same again). */
const USDC_TOP_UP_CHAIN_ID = 84532;
const USDC_TOP_UP_TOKEN = 'USDC';
/** The rolling window of the approved top-ups limit (gasless-topup.ts counts the same rows). */
const LIMIT_WINDOW_SECONDS = 3_600;

/** How long a send waits for inclusion before it answers `pending` (within one HTTP request). */
const DEFAULT_POLL: PollOptions = Object.freeze({ pollMs: 2_000, waitMs: 20_000 });

/** An amount in base units and in dollars (rounded down; null above the USD range). */
export interface TopUpAmount {
  readonly amount: string;
  readonly usd: string | null;
}

export type TopUpChain =
  | { readonly chainId: number; readonly chain: string; readonly method: 'coming_soon' }
  | {
      readonly chainId: number;
      readonly chain: string;
      readonly method: 'address';
      /** False when the chain could not be read just now. */
      readonly available: false;
    }
  | {
      readonly chainId: number;
      readonly chain: string;
      readonly method: 'address';
      readonly available: true;
      /** The fee token the account receives (`NATIVE`: xDAI). */
      readonly token: 'NATIVE';
      /** What the agent's account holds. */
      readonly received: TopUpAmount;
      /** What can become credits now: the holdings less the reserve, or 0 below the minimum. */
      readonly addable: TopUpAmount;
      /** The agent's credits in that token, which it can withdraw. */
      readonly credits: TopUpAmount;
      /** The price of one proof on this chain, from the vault's quote. */
      readonly pricePerProof: TopUpAmount;
      /** The least that becomes credits at once (`topUpMinimum`). */
      readonly minimum: TopUpAmount;
      /** What always stays in the account for later network fees (`TOP_UP_GAS_RESERVE_WEI`). */
      readonly reserve: TopUpAmount;
    }
  | TopUpGaslessChain;

/**
 * M3-4b-t-T4-c: Base Sepolia test USDC that arrived at the agent's address, turned into credits by
 * the gasless top-up (12 §4.1; 07 §7): the agent's key signs an authorization, a shipped submitter
 * pays the network cost. Listed only while the chain package's kill switch lets the token through
 * (GASLESS_TOPUP_ENABLED) and the runtime has the submitter port; otherwise `coming_soon`.
 */
export type TopUpGaslessChain =
  | {
      readonly chainId: number;
      readonly chain: string;
      readonly method: 'gasless';
      /** False when the chain could not be read just now. */
      readonly available: false;
    }
  | {
      readonly chainId: number;
      readonly chain: string;
      readonly method: 'gasless';
      readonly available: true;
      readonly token: 'USDC';
      /** The test USDC the agent's account holds. */
      readonly received: TopUpAmount;
      /** What one confirmation adds (`usdcTopUpAddable`): 0 below the minimum, at most the maximum. */
      readonly addable: TopUpAmount;
      /** Something arrived, but less than the minimum. */
      readonly belowMinimum: boolean;
      /** How much more must arrive to reach the minimum (0 unless `belowMinimum`). */
      readonly shortfall: TopUpAmount;
      /** The least one top-up adds ($5) and the most ($50), from the chain package's bounds. */
      readonly minimum: TopUpAmount;
      readonly maximum: TopUpAmount;
      /** The agent's credits in that token. */
      readonly credits: TopUpAmount;
      /** Approved top-ups left in the rolling hour (at most 5 an hour, every approved attempt). */
      readonly limitLeftThisHour: number;
    };

export type TopUpView =
  | {
      readonly status: 'ok';
      /** The agent ID: the address funds are sent to on a top-up chain. */
      readonly agentId: string;
      readonly chains: readonly TopUpChain[];
    }
  | { readonly status: 'unavailable' };

/** Why a credits move was refused before anything was sent. */
export type CreditsMoveRefusal =
  | OwnerActionRefusal
  /** Not a top-up chain or token on this runtime (a mainnet included). */
  | 'not_available'
  /** Less than the minimum. */
  | 'below_minimum'
  /** The account or the credits do not hold the amount (with the reserve kept), just now. */
  | 'amount_unavailable'
  /** A withdrawal to anyone but the agent's own account (the recipient grant is a later card). */
  | 'recipient_not_allowed'
  /** T4-c: above the most one gasless top-up adds ($50). */
  | 'above_maximum'
  /** T4-c: another gasless top-up of this agent is in progress. */
  | 'busy'
  /** T4-c: the approval passed the object checks but not the gasless step's own (e.g. a restore). */
  | 'approval_invalid';

export type CreditsMoveResult =
  /** Included on-chain. */
  | { readonly status: 'done' }
  /** Sent; not included yet. The credits read shows it once it is. */
  | { readonly status: 'pending' }
  | { readonly status: 'refused'; readonly reason: CreditsMoveRefusal }
  | {
      readonly status: 'failed';
      /** `no_funds_for_fee`: the account cannot pay the network cost; `reverted`: the contract refused. */
      readonly reason: 'no_funds_for_fee' | 'reverted' | 'unavailable' | 'not_credited';
    }
  /**
   * T4-c: the gasless top-up limit (5 approved an hour, nothing signed) or the submitter's
   * (signed, not sent; the approval is used up). `retryAfter`: seconds, when known.
   */
  | { readonly status: 'rate_limited'; readonly retryAfter?: number };

const UNAVAILABLE = Object.freeze({ status: 'unavailable' as const });
const refusedWith = (reason: CreditsMoveRefusal): CreditsMoveResult =>
  Object.freeze({ status: 'refused', reason });
const failedWith = (
  reason: 'no_funds_for_fee' | 'reverted' | 'unavailable' | 'not_credited',
): CreditsMoveResult => Object.freeze({ status: 'failed', reason });

/** A top-up chain of this runtime: listed, a testnet, with direct mode and the native fee token. */
function topUpChain(platform: ProofsPlatform, chainId: number): ProofChain | undefined {
  if (!TOP_UP_CHAIN_IDS.includes(chainId)) return undefined;
  const chain = platform.chains.find((c) => c.config.chainId === chainId);
  if (chain === undefined || chain.config.testnet !== true || chain.directMode === undefined) {
    return undefined;
  }
  return nativeToken(platform, chain) === undefined ? undefined : chain;
}

function nativeToken(platform: ProofsPlatform, chain: ProofChain) {
  return platform.kit
    .offeredTokens(chain.config)
    .find((o) => o.token.symbol === 'NATIVE' && o.token.address === null);
}

function amountOf(
  platform: ProofsPlatform,
  amount: bigint,
  decimals: number,
  round: 'down' | 'up' = 'down',
): TopUpAmount {
  let usd: string | null;
  try {
    usd = platform.kit.tokenUnitsToUsd(amount, decimals, round);
  } catch {
    usd = null;
  }
  return Object.freeze({ amount: amount.toString(), usd });
}

/** The addable part of `balance`: less the reserve, or 0 below `minimum`. */
const addableOf = (balance: bigint, minimum: bigint): bigint => {
  const left = balance - TOP_UP_GAS_RESERVE_WEI;
  return left >= minimum ? left : 0n;
};

/** Where and how the agent can be paid, per testnet of the platform (reads only). */
export async function readTopUp(
  platform: ProofsPlatform | undefined,
  agentId: string | undefined,
  ctx?: CoreContext,
): Promise<TopUpView> {
  if (platform === undefined || agentId === undefined) return UNAVAILABLE;
  const chains = await Promise.all(
    platform.chains
      .filter((c) => c.config.testnet === true)
      .map(async (chain): Promise<TopUpChain> => {
        const head = { chainId: chain.config.chainId, chain: chain.config.key };
        const usdc = ctx === undefined ? undefined : usdcTopUpOf(platform, chain);
        if (usdc !== undefined && ctx !== undefined) {
          return readUsdcTopUp(ctx, platform, chain, usdc, agentId, head);
        }
        const top = topUpChain(platform, chain.config.chainId);
        const native = top === undefined ? undefined : nativeToken(platform, top);
        if (top === undefined || native === undefined) {
          return Object.freeze({ ...head, method: 'coming_soon' as const });
        }
        try {
          const [balance, credits, fee] = await Promise.all([
            top.state.nativeBalance(agentId as Hex),
            top.state.creditsOf(agentId as Hex, native.vaultAddress as Hex),
            top.state.proofFee(native.vaultAddress as Hex),
          ]);
          const decimals = native.token.decimals;
          const minimum = topUpMinimum(fee);
          return Object.freeze({
            ...head,
            method: 'address' as const,
            available: true as const,
            token: 'NATIVE' as const,
            received: amountOf(platform, balance, decimals),
            addable: amountOf(platform, addableOf(balance, minimum), decimals),
            credits: amountOf(platform, credits, decimals),
            pricePerProof: amountOf(platform, fee, decimals, 'up'),
            minimum: amountOf(platform, minimum, decimals, 'up'),
            reserve: amountOf(platform, TOP_UP_GAS_RESERVE_WEI, decimals),
          });
        } catch {
          // Never the error's text: it could name an RPC URL (07 §6.1).
          return Object.freeze({ ...head, method: 'address' as const, available: false as const });
        }
      }),
  );
  return Object.freeze({ status: 'ok' as const, agentId, chains: Object.freeze(chains) });
}

/** The gasless deployment of `chain`, when the kill switch, the chain and the port allow it. */
function usdcTopUpOf(platform: ProofsPlatform, chain: ProofChain) {
  if (
    chain.config.chainId !== USDC_TOP_UP_CHAIN_ID ||
    chain.config.testnet !== true ||
    platform.depositAuth === undefined
  ) {
    return undefined;
  }
  try {
    const deployment = platform.kit.gaslessToken(chain.config, USDC_TOP_UP_TOKEN);
    return { deployment, bounds: platform.kit.gaslessValueBounds(deployment.decimals) };
  } catch {
    // The kill switch (GASLESS_TOPUP_ENABLED false) or no deployment: "coming soon".
    return undefined;
  }
}

/** Approved top-ups left in the rolling hour: the rows `runGaslessTopUp` counts. */
async function limitLeftThisHour(ctx: CoreContext): Promise<number> {
  const now = nowOf(ctx);
  const recent = await ctx.store.transaction((tx) =>
    tx.select('owner_action_nonces', {
      op: 'credits.deposit',
      applied_at: { gt: now - LIMIT_WINDOW_SECONDS },
    }),
  );
  return Math.max(0, GASLESS_TOPUP_LIMIT_PER_HOUR - recent.length);
}

async function readUsdcTopUp(
  ctx: CoreContext,
  platform: ProofsPlatform,
  chain: ProofChain,
  usdc: NonNullable<ReturnType<typeof usdcTopUpOf>>,
  agentId: string,
  head: { readonly chainId: number; readonly chain: string },
): Promise<TopUpChain> {
  const { deployment, bounds } = usdc;
  const agent = agentId.toLowerCase() as Hex;
  try {
    const [balance, credits, left] = await Promise.all([
      chain.state.tokenBalance(deployment.token, agent),
      chain.state.creditsOf(agent, deployment.token),
      limitLeftThisHour(ctx),
    ]);
    if (typeof balance !== 'bigint' || typeof credits !== 'bigint') throw new Error('bad read');
    const decimals = deployment.decimals;
    const below = balance > 0n && balance < bounds.min;
    // A signed authorization not yet seen credited may still move its amount: never offer it twice.
    const held = heldByUnconfirmed(platform, agentId, nowOf(ctx));
    const spendable = balance > held ? balance - held : 0n;
    return Object.freeze({
      ...head,
      method: 'gasless' as const,
      available: true as const,
      token: 'USDC' as const,
      received: amountOf(platform, balance, decimals),
      addable: amountOf(platform, usdcTopUpAddable(spendable, bounds), decimals),
      belowMinimum: below,
      shortfall: amountOf(platform, below ? bounds.min - balance : 0n, decimals, 'up'),
      minimum: amountOf(platform, bounds.min, decimals, 'up'),
      maximum: amountOf(platform, bounds.max, decimals),
      credits: amountOf(platform, credits, decimals),
      limitLeftThisHour: left,
    });
  } catch {
    // Never the error's text: it could name an RPC URL (07 §6.1).
    return Object.freeze({ ...head, method: 'gasless' as const, available: false as const });
  }
}

export interface CreditsMoveDeps {
  readonly ctx: CoreContext;
  readonly platform: ProofsPlatform | undefined;
  readonly ownerActions: OwnerActions;
  /** The agent's ID (its EVM address), or undefined before init. */
  readonly agentId: () => Promise<string | undefined>;
  /** The chain selector's cache, cleared once credits changed (07 §6.3). */
  readonly selector?: { clear(): void };
}

/** A ChainError's fixed code, by name (the core imports only types from the chain package). */
function chainCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { name, code } = error as { name?: unknown; code?: unknown };
  return (name === 'ChainError' || name === 'ChainConfigError') && typeof code === 'string'
    ? code
    : undefined;
}

function outcomeOf(error: unknown): CreditsMoveResult {
  switch (chainCode(error)) {
    case 'tx_not_included':
      return Object.freeze({ status: 'pending' });
    case 'no_gas':
      return failedWith('no_funds_for_fee');
    case 'call_reverted':
    case 'tx_reverted':
      return failedWith('reverted');
    case 'direct_mode_unavailable':
      return refusedWith('not_available');
    default:
      return failedWith('unavailable');
  }
}

function failure(deps: CreditsMoveDeps, what: string, error: unknown): CreditsMoveResult {
  const result = outcomeOf(error);
  // Fixed words only: never the error's text, an address or an amount (I-7).
  deps.ctx.log.warn('credits move not completed', {
    what,
    outcome: 'reason' in result ? result.reason : result.status,
  });
  return result;
}

/** The shared part: the object, the chain and the token, before any chain read. */
async function prepare(
  deps: CreditsMoveDeps,
  input: unknown,
  op: 'credits.deposit' | 'credits.withdraw',
) {
  const verified = await deps.ownerActions.verifyCredits(input, op);
  if (!verified.ok) return { result: refusedWith(verified.reason) } as const;
  const { signed, actionHash } = verified;
  const body = signed.body;
  if (body.op !== 'credits.deposit' && body.op !== 'credits.withdraw') {
    return { result: refusedWith('malformed') } as const;
  }
  const platform = deps.platform;
  const agentId = await deps.agentId();
  if (platform === undefined || agentId === undefined || body.agent !== agentId) {
    return { result: refusedWith('not_available') } as const;
  }
  if (
    op === 'credits.deposit' &&
    body.params.chainId === USDC_TOP_UP_CHAIN_ID &&
    body.params.token === USDC_TOP_UP_TOKEN
  ) {
    // M3-4b-t-T4-c: the gasless top-up records the nonce itself, with the hourly count.
    return { gasless: true } as const;
  }
  const chain = topUpChain(platform, body.params.chainId);
  const native = chain === undefined ? undefined : nativeToken(platform, chain);
  if (chain === undefined || native === undefined || body.params.token !== 'NATIVE') {
    return { result: refusedWith('not_available') } as const;
  }
  return {
    signed,
    actionHash,
    platform,
    chain,
    native,
    agentId: agentId as Hex,
    amount: BigInt(body.params.amount),
  } as const;
}

type Prepared = Exclude<
  Awaited<ReturnType<typeof prepare>>,
  { result: unknown } | { gasless: true }
>;

async function sendOnce(
  deps: CreditsMoveDeps,
  prepared: Prepared,
  what: 'deposit' | 'withdraw',
  send: (
    state: ChainState,
    direct: Awaited<ReturnType<NonNullable<ProofChain['directMode']>>>,
  ) => Promise<unknown>,
): Promise<CreditsMoveResult> {
  const { chain, signed, actionHash } = prepared;
  if (!(await deps.ownerActions.consumeCredits(signed, actionHash))) {
    return refusedWith('nonce_used');
  }
  const factory = chain.directMode;
  if (factory === undefined) return refusedWith('not_available');
  try {
    const direct = await factory(deps.ctx.keyStore);
    await send(chain.state, direct);
  } catch (error) {
    return failure(deps, what, error);
  } finally {
    // Credits may have changed: never pay from the cached detection (07 §6.3).
    deps.selector?.clear();
  }
  return Object.freeze({ status: 'done' });
}

const pollOf = (platform: ProofsPlatform): PollOptions => platform.directPoll ?? DEFAULT_POLL;

/** Turns funds the agent's account received into its own credits (owner-signed `credits.deposit`). */
export async function addReceivedFunds(
  deps: CreditsMoveDeps,
  input: unknown,
): Promise<CreditsMoveResult> {
  const prepared = await prepare(deps, input, 'credits.deposit');
  if ('result' in prepared) return prepared.result;
  if ('gasless' in prepared) return addReceivedUsdc(deps, input);
  const { platform, chain, native, agentId, amount } = prepared;
  let balance: bigint;
  let fee: bigint;
  try {
    // The minimum is read fresh from the chain quote, never a fixed amount (CHIADO-ON).
    [balance, fee] = await Promise.all([
      chain.state.nativeBalance(agentId),
      chain.state.proofFee(native.vaultAddress as Hex),
    ]);
  } catch {
    return failedWith('unavailable');
  }
  if (amount < topUpMinimum(fee)) return refusedWith('below_minimum');
  // The gas reserve always stays in the account.
  if (amount + TOP_UP_GAS_RESERVE_WEI > balance) return refusedWith('amount_unavailable');
  const request = { token: 'NATIVE' as const, amount };
  return sendOnce(deps, prepared, 'deposit', async (state, direct) => {
    const steps = platform.kit.buildDeposit(state.config, request);
    await platform.kit.sendDeposit(state, direct, request, steps, pollOf(platform));
  });
}

/** Withdraws the agent's credits to its own account (owner-signed `credits.withdraw`). */
export async function withdrawCredits(
  deps: CreditsMoveDeps,
  input: unknown,
): Promise<CreditsMoveResult> {
  const prepared = await prepare(deps, input, 'credits.withdraw');
  if ('result' in prepared) return prepared.result;
  if ('gasless' in prepared) return refusedWith('not_available');
  const { platform, chain, native, agentId, amount, signed } = prepared;
  if (signed.body.op !== 'credits.withdraw') return refusedWith('malformed');
  // The agent's own account only, until the owner-signed recipient grant (IR-M1-4c-b-1 M-1).
  if (signed.body.params.to !== agentId) return refusedWith('recipient_not_allowed');
  let credits: bigint;
  try {
    credits = await chain.state.creditsOf(agentId, native.vaultAddress as Hex);
  } catch {
    return failedWith('unavailable');
  }
  if (amount > credits) return refusedWith('amount_unavailable');
  return sendOnce(deps, prepared, 'withdraw', async (state, direct) => {
    await platform.kit.sendWithdraw(state, direct, { token: 'NATIVE', amount }, pollOf(platform));
  });
}

/**
 * M3-4b-t-T4-c: the gasless step's verifier is OwnerActions' own `credits.deposit` object checks
 * (04 §2.5.1: encoding, strict schema, agent, owner, signature, freshness, lifetime, nonce unused).
 * It writes nothing; the step records the nonce.
 */
function approvalsOf(deps: CreditsMoveDeps): GaslessApprovalPort {
  return {
    verify: async (input) => {
      const verified = await deps.ownerActions.verifyCredits(input, 'credits.deposit');
      return verified.ok ? { ok: true, actionHash: verified.actionHash } : { ok: false };
    },
  };
}

/** The gasless step's fixed word as a credits move's. */
function usdcOutcome(result: GaslessTopUpResult): CreditsMoveResult {
  switch (result.status) {
    case 'done':
    case 'pending':
      return Object.freeze({ status: result.status });
    case 'refused':
      switch (result.reason) {
        case 'rate_limited':
          return Object.freeze({
            status: 'rate_limited',
            ...('retryAfter' in result ? { retryAfter: result.retryAfter } : {}),
          });
        case 'approval_used':
          return refusedWith('nonce_used');
        case 'approval_required':
        case 'approval_invalid':
          return refusedWith('approval_invalid');
        case 'below_minimum':
        case 'above_maximum':
        case 'amount_unavailable':
        case 'busy':
          return refusedWith(result.reason);
        default:
          return refusedWith('not_available');
      }
    case 'failed':
      switch (result.reason) {
        case 'rate_limited':
          return Object.freeze({ status: 'rate_limited' });
        case 'unavailable':
          return failedWith('unavailable');
        default:
          // Signed, and the submitter did not confirm taking it. It may still be redeemed until it
          // expires (at most 15 minutes), so the gasless step keeps its amount held until then.
          return failedWith('not_credited');
      }
    default:
      return failedWith('unavailable');
  }
}

/**
 * Turns test USDC at the agent's address into its credits through the gasless top-up (owner-signed
 * `credits.deposit`, already through the object checks). Waits for the credit as long as a Chiado
 * deposit waits for inclusion, then answers `pending`.
 */
async function addReceivedUsdc(deps: CreditsMoveDeps, input: unknown): Promise<CreditsMoveResult> {
  const platform = deps.platform;
  const poll = platform === undefined ? DEFAULT_POLL : pollOf(platform);
  const pollMs = Math.max(1, poll.pollMs ?? 2_000);
  const result = await runGaslessTopUp(
    {
      ctx: deps.ctx,
      platform,
      approvals: approvalsOf(deps),
      agentId: deps.agentId,
      ...(deps.selector === undefined ? {} : { selector: deps.selector }),
      poll: {
        attempts: Math.floor((poll.waitMs ?? 20_000) / pollMs) + 1,
        intervalMs: pollMs,
        ...(poll.sleep === undefined ? {} : { sleep: poll.sleep }),
      },
    },
    { approval: input },
  );
  return usdcOutcome(result);
}
