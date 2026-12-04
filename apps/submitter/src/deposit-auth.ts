// Gasless top-ups (07 §7 `POST /v1/deposit-authorization`; 05 §2.5; 04 §7 gas griefing; 12 §4.1;
// M3-4b-t-3): the submitter relays an agent's signed EIP-3009 `ReceiveWithAuthorization` to the fee
// vault's `depositWithAuthorization` and pays the network cost; the normal deposit fee applies.
//
//   POST /v1/deposit-authorization  {chainId, token, auth}
//     -> 200 {status: "submitted", txHash}
//     -> 200 {status: "failed", error, txHash}   a repeat of a sent authorization that reverted
//     -> 4xx/5xx {status: "failed", error}       a fixed code (DEPOSIT_AUTH_ERROR_CODES)
//
// - Off unless SUBMITTER_DEPOSIT_AUTH_CHAINS names the chain (config.ts readDepositAuthConfig);
//   while off the route answers 501 `not_available`, as before M3-4b.
// - The agent's key signs; the submitter never sees a key but its own relay gas key (index.ts).
//   The authorization moves funds only from `from` to the vault, as credits of `from` (05 §2.5):
//   the submitter can delay it, never redirect it.
// - Order: per-IP limit, strict body parse (@4thtech-io/chain parseDepositAuthorizationRequest),
//   chain on the switch, the cheap checks here (payee is the chain's vault, the validity window),
//   the route's hourly bound on requests that reach the relay (CHECKS_LIMIT, whatever their
//   outcome, before any chain read), then one Durable Object per chain (`deposit:<chainId>`), one request at a time: a repeat of a
//   stored authorization answers from storage; otherwise every relay check of
//   @4thtech-io/chain `DepositRelayChain.check` (gasless token, $5 to $50, window, signature of an
//   EOA `from`, unused nonce, vault minGaslessDeposit, simulation and gas cap), then the per-agent
//   limit, then the route's global hourly cap (M3-4b-t-T3-c: only an authorization that passed
//   every check counts toward either, so nobody can use up an agent's quota with a forged `from`
//   or the route's cap with requests the checks refuse; a refusal by the cap gives the agent's
//   count back), then one send at the relay wallet's next nonce. Before the relay checks, the
//   relay refuses `unavailable`, sending nothing, while more than MAX_PENDING_RELAY_TXS of its
//   own transactions are pending (a stuck transaction; the faucet's M1-10b-c guard).
// - Record, then send (M3-4b-t-T3-b): the entry is stored before the send (a Durable Object holds
//   the outgoing request until the write is durable), so a crash mid-send leaves an entry without
//   a hash and a repeat is never sent again: it answers `already_used` once the authorization is
//   used on chain, `unavailable` before. A send that throws removes the entry; if it had reached
//   a node after all, a later resend reverts on chain (the token marks the EIP-3009 nonce used),
//   so it can cost the relay gas, never move funds twice. A send that has not answered after
//   SEND_TIMEOUT_MS is given up as a restart would cut it off: its entry stays (never sent again)
//   and its counts are given back, so a send that never settles cannot hold the queue (or the
//   alarm behind it); every chain read is bounded by the chain package's RPC timeout.
// - Counts of a send that did not answer (M3-4b-t-T3-c): a send that throws gives the agent's and
//   the route's counts back. Until the send answers, its entry marks the counts it holds; a
//   restart that cuts the send off leaves that mark, and the next request for the entry or the
//   relay's alarm (SETTLE_SECONDS after the record) gives the counts back once, keeping the entry.
// - Idempotent on (chainId, from, nonce): the stored entry keeps a SHA-256 of the whole request,
//   so an identical repeat returns the same transaction and anything else under that nonce is
//   `already_used`; neither is sent again.
// - Privacy (07 §7, I-7): nothing is logged. Storage keeps `a:<from>:<nonce>` (the request digest,
//   the transaction hash, the time and, while its send has not answered, `q`, the chain ID; all
//   public once redeemed) and `n` (the relay wallet's next nonce), never an IP, a signature or a
//   body. Entries are deleted after RETENTION_SECONDS.
import { DurableObject } from 'cloudflare:workers';
import {
  DEPOSIT_AUTH_CLOCK_SKEW_SECONDS,
  DEPOSIT_AUTH_MIN_REMAINING_SECONDS,
  GASLESS_MAX_WINDOW_SECONDS,
  depositAuthorizationRequestBody,
  parseDepositAuthorizationRequest,
  type DepositAuthErrorCode,
  type DepositAuthorizationRequest,
  type DepositRelayChain,
  type Hex,
} from '@4thtech-io/chain';
import { encodeHex, encodeUtf8, sha256 } from '@4thtech-io/crypto';
import { readDepositAuthConfig } from './config.js';
import type { SubmitterLimits } from './limits.js';

/** Largest request body: `{chainId, token, auth}` is about 700 bytes. */
export const MAX_DEPOSIT_AUTH_BODY_BYTES = 2048;

/** How long a sent authorization is remembered (its window is at most 17 minutes). */
export const RETENTION_SECONDS = 86_400;

/**
 * How long the relay trusts its own next nonce over the chain's pending one: a node behind a load
 * balancer may not see a transaction sent seconds ago. After that the chain's count wins, so a
 * transaction that never landed cannot leave a gap.
 */
export const NONCE_MEMORY_SECONDS = 120;

/**
 * The relay wallet's transactions that may be pending (its `pending` nonce above its `latest`)
 * before it sends nothing more: above it, one is stuck and every later send would wait behind it.
 */
export const MAX_PENDING_RELAY_TXS = 3;

/**
 * How long the relay waits for a send to answer before giving it up (milliseconds). The chain
 * package bounds each RPC call; this bounds the whole send, so the one-at-a-time queue moves on.
 */
export const SEND_TIMEOUT_MS = 30_000;

export interface DepositRelayDeps {
  /** The relay of a gasless chain, or null when its gas key or relay ABI is not configured. */
  relayFor(env: unknown, chainId: number): DepositRelayChain | null;
  /** SEND_TIMEOUT_MS unless set (1 to SEND_TIMEOUT_MS; the tests use a shorter one). */
  readonly sendTimeoutMs?: number;
}

export type RelayAnswer =
  | { readonly ok: true; readonly txHash: Hex }
  | {
      readonly ok: false;
      readonly error: DepositAuthErrorCode;
      readonly txHash?: Hex;
      readonly retryAfter?: number;
      /** The relay wallet has too many transactions pending (MAX_PENDING_RELAY_TXS). */
      readonly stuck?: true;
    };

/** The relay's RPC surface, as the Worker calls it. */
export interface SubmitterDepositRelayApi {
  relay(chainId: number, request: DepositAuthorizationRequest): Promise<RelayAnswer>;
}

/**
 * The checks the Worker runs before the Durable Object, without the chain: the payee is the
 * chain's vault, `validAfter` is past, and `validBefore` leaves at least a minute but is no further
 * than the 15-minute window plus clock skew. The relay checks repeat all of them.
 */
export function precheckDepositAuthorization(
  request: DepositAuthorizationRequest,
  vault: Hex,
  nowSeconds: number,
): DepositAuthErrorCode | null {
  const { auth } = request;
  if (auth.to !== vault.toLowerCase()) return 'not_vault';
  const now = BigInt(nowSeconds);
  const validBefore = BigInt(auth.validBefore);
  if (BigInt(auth.validAfter) >= now) return 'invalid_window';
  if (validBefore <= now + BigInt(DEPOSIT_AUTH_MIN_REMAINING_SECONDS)) return 'expired';
  if (validBefore > now + BigInt(GASLESS_MAX_WINDOW_SECONDS + DEPOSIT_AUTH_CLOCK_SKEW_SECONDS)) {
    return 'invalid_window';
  }
  return null;
}

/** SHA-256 of the request's canonical JSON (the parser fixes the field order), hex. */
function digestOf(request: DepositAuthorizationRequest): string {
  return encodeHex(sha256(encodeUtf8(JSON.stringify(depositAuthorizationRequestBody(request)))));
}

/**
 * How soon after recording a send the relay's alarm runs, to give back the counts of a send that a
 * restart cut off (the alarm waits for any request in progress, so it never sees a live send).
 */
export const SETTLE_SECONDS = 60;

/** The SubmitterLimits instance of the route's global hourly cap (limits.ts). */
const GLOBAL_LIMIT = 'dg';

/**
 * The SubmitterLimits instance of the route's hourly bound on requests that reach the relay,
 * whatever their outcome (DepositAuthConfig.checksPerHour; worker.ts takes it).
 */
export const CHECKS_LIMIT = 'dc';

const TIMED_OUT: unique symbol = Symbol('timed out');

/** `work`'s answer, or TIMED_OUT once `ms` have passed; a later answer or failure is ignored. */
async function within<T>(work: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * An authorization recorded for sending: request digest, unix seconds when recorded and, once the
 * send answered, its transaction hash (none: a crash mid-send). `q`, the chain, is set only while
 * the send has not answered: the entry then holds one count of the agent's and of the route's
 * hourly limits, taken at `at`.
 */
interface Sent {
  readonly d: string;
  readonly h?: Hex;
  readonly at: number;
  readonly q?: number;
}

/** The relay wallet's next nonce and when it was set. */
type NextNonce = [number, number];

const nowSeconds = (): number => Math.floor(Date.now() / 1000);
const UNAVAILABLE: RelayAnswer = Object.freeze({ ok: false, error: 'unavailable' });
const STUCK: RelayAnswer = Object.freeze({ ok: false, error: 'unavailable', stuck: true });
const refuse = (error: DepositAuthErrorCode): RelayAnswer => Object.freeze({ ok: false, error });

export interface DepositRelayEnv {
  readonly SUBMITTER_LIMITS: DurableObjectNamespace<SubmitterLimits>;
  readonly [name: string]: unknown;
}

/**
 * The relay class as other modules see it. Declared, because a declaration file cannot name an
 * anonymous class with private members (TS4094); at run time it is a Durable Object class.
 */
export type SubmitterDepositRelayClass = new (
  ctx: DurableObjectState,
  env: DepositRelayEnv,
) => SubmitterDepositRelayApi & { alarm(): Promise<void> };

export function createDepositRelayClass(deps: DepositRelayDeps): SubmitterDepositRelayClass {
  const sendTimeoutMs =
    deps.sendTimeoutMs !== undefined &&
    Number.isSafeInteger(deps.sendTimeoutMs) &&
    deps.sendTimeoutMs >= 1 &&
    deps.sendTimeoutMs <= SEND_TIMEOUT_MS
      ? deps.sendTimeoutMs
      : SEND_TIMEOUT_MS;
  return class SubmitterDepositRelay
    extends DurableObject<DepositRelayEnv>
    implements SubmitterDepositRelayApi
  {
    /** Requests run one at a time: the stored entries, the per-agent limit and the nonce hold. */
    private tail: Promise<unknown> = Promise.resolve();

    relay(chainId: number, request: DepositAuthorizationRequest): Promise<RelayAnswer> {
      const run = this.tail.then(() => this.relayNow(chainId, request));
      this.tail = run.catch(() => undefined);
      return run.catch(() => UNAVAILABLE);
    }

    private async relayNow(
      chainId: number,
      raw: DepositAuthorizationRequest,
    ): Promise<RelayAnswer> {
      const config = readDepositAuthConfig(this.env);
      if (!config || !config.chains.includes(chainId)) return UNAVAILABLE;
      const relay = deps.relayFor(this.env, chainId);
      if (!relay || relay.chainId !== chainId) return UNAVAILABLE;
      let request: DepositAuthorizationRequest;
      try {
        request = parseDepositAuthorizationRequest(raw);
      } catch {
        return UNAVAILABLE; // the Worker parsed it already: not reachable from a request
      }
      if (request.chainId !== chainId) return UNAVAILABLE;
      const storage = this.ctx.storage;
      const key = `a:${request.auth.from}:${request.auth.nonce}`;
      const digest = digestOf(request);

      const sent = await storage.get<Sent>(key);
      if (sent !== undefined) {
        // Requests run one at a time, so an entry still holding counts is a send cut off by a
        // restart: give them back (the entry stays, so it is never sent again).
        if (sent.h === undefined && sent.q !== undefined) await this.giveBack(key, sent);
        if (sent.d !== digest) return refuse('already_used');
        if (sent.h === undefined) {
          // Recorded, but the send never answered (a crash): never send it again.
          let used = false;
          try {
            used = await relay.authorizationUsed(request);
          } catch {
            // Unknown for now.
          }
          return used ? refuse('already_used') : UNAVAILABLE;
        }
        let state: 'pending' | 'success' | 'reverted' = 'pending';
        try {
          state = await relay.txStatus(sent.h);
        } catch {
          // Unknown for now: the agent confirms the credit on chain anyway.
        }
        return state === 'reverted'
          ? Object.freeze({ ok: false, error: 'simulation_failed', txHash: sent.h })
          : Object.freeze({ ok: true, txHash: sent.h });
      }

      const now = nowSeconds();
      const early = precheckDepositAuthorization(request, relay.vault, now);
      if (early !== null) return refuse(early);
      // A stuck transaction: refuse at once and send nothing (a chain failure throws: unavailable).
      const [pending, latest] = await Promise.all([relay.pendingNonce(), relay.latestNonce()]);
      if (pending - latest > MAX_PENDING_RELAY_TXS) return STUCK;
      const checked = await relay.check(request, now); // a chain failure throws: unavailable
      if (!checked.ok) return refuse(checked.error);

      // Only an authorization that passed every check counts: first against its agent's limit,
      // then against the route's global cap; a refusal by the cap gives the agent's count back.
      const limits = this.env.SUBMITTER_LIMITS;
      const limiter = limits.get(limits.idFromName(`d:${String(chainId)}:${request.auth.from}`));
      const taken = await limiter.take(1, config.agentRequestsPerHour, 3600, now);
      if (!taken.ok) {
        return Object.freeze({ ok: false, error: 'rate_limited', retryAfter: taken.retryAfter });
      }
      const all = limits.get(limits.idFromName(GLOBAL_LIMIT));
      const global = await all.take(1, config.requestsPerHour, 3600, now);
      if (!global.ok) {
        await limiter.give(1, 3600, now);
        return Object.freeze({ ok: false, error: 'rate_limited', retryAfter: global.retryAfter });
      }

      const remembered = await storage.get<NextNonce>('n');
      const nonce =
        remembered !== undefined &&
        now - remembered[1] < NONCE_MEMORY_SECONDS &&
        remembered[0] > pending
          ? remembered[0]
          : pending;
      await storage.put(key, { d: digest, at: now, q: chainId } satisfies Sent);
      const alarm = await storage.getAlarm();
      if (alarm === null || alarm > (now + SETTLE_SECONDS) * 1000) {
        await storage.setAlarm((now + SETTLE_SECONDS) * 1000);
      }
      let txHash: Hex | typeof TIMED_OUT;
      try {
        txHash = await within(
          relay.send(request, { gasLimit: checked.gasLimit, nonce }),
          sendTimeoutMs,
        );
      } catch {
        // The nonce may or may not be used: read it from the chain next time. The send did not
        // happen as far as we know: forget the entry and give both counts back.
        await storage.delete([key, 'n']);
        await limiter.give(1, 3600, now);
        await all.give(1, 3600, now);
        return UNAVAILABLE;
      }
      if (txHash === TIMED_OUT) {
        // No answer in time; the send may still reach a node. As for a send a restart cut off:
        // keep the entry so it is never sent again, give both counts back once, and read the
        // nonce from the chain next time.
        await storage.delete('n');
        await this.giveBack(key, { d: digest, at: now, q: chainId });
        return UNAVAILABLE;
      }
      await storage.put({
        [key]: { d: digest, h: txHash, at: now } satisfies Sent,
        n: [nonce + 1, now] satisfies NextNonce,
      });
      return Object.freeze({ ok: true, txHash });
    }

    /**
     * Gives back the agent's and the route's counts held by an entry whose send never answered
     * (a restart cut it off, or it timed out), as a send that throws does. The entry is kept without them first, so
     * they are given back at most once and the authorization is still never sent again. A count
     * from an hourly window that is already over is not given back (SubmitterLimits.give).
     */
    private async giveBack(key: string, sent: Sent): Promise<void> {
      const chainId = sent.q;
      const from = key.split(':')[1];
      await this.ctx.storage.put(key, { d: sent.d, at: sent.at } satisfies Sent);
      if (
        !Number.isSafeInteger(chainId) ||
        !Number.isSafeInteger(sent.at) ||
        typeof from !== 'string' ||
        !/^0x[0-9a-f]{40}$/.test(from)
      ) {
        return;
      }
      const limits = this.env.SUBMITTER_LIMITS;
      await limits.get(limits.idFromName(`d:${String(chainId)}:${from}`)).give(1, 3600, sent.at);
      await limits.get(limits.idFromName(GLOBAL_LIMIT)).give(1, 3600, sent.at);
    }

    /**
     * Gives back the counts of sends a restart cut off, deletes the entries older than
     * RETENTION_SECONDS, and runs again while any remain. It waits for the request in progress, so
     * it never sees a send that is still running.
     */
    alarm(): Promise<void> {
      const run = this.tail.then(() => this.sweep());
      this.tail = run.catch(() => undefined);
      return run;
    }

    private async sweep(): Promise<void> {
      const now = nowSeconds();
      const storage = this.ctx.storage;
      const stale: string[] = [];
      for (const [key, entry] of await storage.list<Sent>({ prefix: 'a:' })) {
        if (typeof entry?.at !== 'number' || now - entry.at >= RETENTION_SECONDS) stale.push(key);
        else if (entry.h === undefined && entry.q !== undefined) await this.giveBack(key, entry);
      }
      for (let i = 0; i < stale.length; i += 128) {
        await storage.delete(stale.slice(i, i + 128));
      }
      const left = await storage.list({ prefix: 'a:', limit: 1 });
      if (left.size > 0) await storage.setAlarm((now + 3_600) * 1000);
      else await storage.delete('n');
    }
  };
}
