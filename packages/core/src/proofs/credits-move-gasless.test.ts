// M3-4b-t-T4-c: the gasless branch of the owner-signed `credits.deposit` (12 §4.1 "gasless USDC";
// 07 §7; 04 §2.5, §2.5.1; D-123; I-1, I-3, I-4, I-7). Written from the card (plan 0.5.22 §2):
// - `receiveOptions()` lists Base Sepolia as `method: 'gasless'` only while the chain package's
//   kill switch lets the USDC token through (GASLESS_TOPUP_ENABLED; on since M3-4b-t-T4-e, so the
//   real kit gives `gasless` when the submitter port is there, and `coming_soon` without it). The view carries what arrived, what one tap
//   adds (all that arrived, at most $50, nothing below $5: owner question Q3, recommended default,
//   not decided), how far below the minimum it is, the credits and the approved top-ups left in
//   this hour.
// - `addReceivedFunds(signed)` with a Base Sepolia USDC object: the object checks (04 §2.5.1), then
//   the nonce is recorded, then the AGENT KeyStore signs one authorization and the submitter port
//   gets it. The amount comes only from the signed object. `done` only once `creditsOf` rose; the
//   submitter's answer alone is never trusted (I-3).
// - Refusals sign nothing and record no nonce; results and logs are fixed words (I-7).
import * as chainKit from '@4thtech-io/chain';
import {
  getChainConfig,
  type ChainConfig,
  type ChainState,
  type DepositAuthorizationRequest,
  type GaslessToken,
  type Hex,
  type ReadClient,
} from '@4thtech-io/chain';
import {
  decodeEcdsaSignature,
  encodeHex0x,
  randomBytes,
  receiveWithAuthorizationTypedData,
  type JsonObject,
  type KeyStore,
  type TokenDomain,
} from '@4thtech-io/crypto';
import { MemoryKeyStore, MemoryOwnerKeyStore } from '@4thtech-io/crypto/testing';
import type { Fields, Logger } from '@4thtech-io/log';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentLinkClient } from '../client.js';
import { MemoryStore } from '../store/memory-store.js';
import {
  FakeClock,
  RELAYS,
  RecordingApprovalChannel,
  TestStoreCipher,
  passphrase,
  seed,
} from '../testing/fixtures.js';
import { MemoryPolicyMark, newNonce, ownerHex, signWith } from '../testing/owner.js';
import type { DepositAuthAnswer, ProofChain, ProofKit, ProofsPlatform } from './platform.js';
import { usdcTopUpAddable } from './credits-move.js';

const BASE_SEPOLIA = getChainConfig(84532) as ChainConfig;
/** What the registry composes with the kill switch off: no token `eip3009` (registry.ts). */
const switchedOff = (config: ChainConfig): ChainConfig => ({
  ...config,
  feeTokens: config.feeTokens.map((t) => ({ ...t, eip3009: false })),
});
const CHIADO = getChainConfig(10200) as ChainConfig;
const USDC = (
  BASE_SEPOLIA.feeTokens.find((t) => t.symbol === 'USDC')?.address as string
).toLowerCase() as Hex;
const VAULT = BASE_SEPOLIA.contracts.vault.toLowerCase() as Hex;
const DOMAIN: TokenDomain = { name: 'USDC', version: '2', chainId: 84532, verifyingContract: USDC };
const DEPLOYMENT: GaslessToken = Object.freeze({
  chainId: 84532,
  symbol: 'USDC',
  token: USDC,
  decimals: 6,
  vault: VAULT,
});
/** $1 in 6-decimal USDC. */
const DOLLAR = 1_000_000n;
const cents = (n: number): bigint => (BigInt(n) * DOLLAR) / 100n;
const OTHER = `0x${'22'.repeat(20)}`;

const ADDRESS = /0x[0-9a-fA-F]{40}/;
const HEX32 = /0x[0-9a-fA-F]{64}/;
const URL_LIKE = /https?:\/\//;
/** Anything that must never appear in a result (I-7); `signature_invalid` is a fixed refusal word. */
const FORBIDDEN =
  /salt|secret|seed|private|signed|signature(?!_invalid\b)|sig\b|url|key\b|tx_?hash|txHash|wallet|gas|0x[0-9a-f]{40}/i;

function expectClean(value: unknown): void {
  const text = JSON.stringify(value, (_k, v: unknown) =>
    typeof v === 'bigint' ? v.toString() : v,
  );
  expect(text).not.toMatch(FORBIDDEN);
  expect(text).not.toMatch(HEX32);
  expect(text).not.toMatch(URL_LIKE);
}

/** A logger that records exactly what the core passes it (before any redaction). */
function spyLogger(): Logger & { readonly calls: unknown[] } {
  const calls: unknown[] = [];
  const record = (msg: string, fields?: Fields | Error) => {
    calls.push([msg, fields]);
  };
  const logger = {
    calls,
    level: 'debug' as const,
    isEnabled: () => true,
    debug: record,
    info: record,
    warn: record,
    error: record,
    child: () => logger,
    withCodes: () => logger,
  };
  return logger;
}

interface World {
  readonly clock: FakeClock;
  readonly store: MemoryStore;
  readonly keyStore: MemoryKeyStore;
  readonly owner: MemoryOwnerKeyStore;
  readonly client: AgentLinkClient;
  readonly id: string;
  readonly log: ReturnType<typeof spyLogger>;
  readonly sign712: ReturnType<typeof vi.spyOn>;
  readonly posted: DepositAuthorizationRequest[];
  /** For each signature: was the approval's nonce already recorded when the agent key signed? */
  readonly nonceAtSign: boolean[];
  balance: bigint;
  credits: bigint;
  /** The chain shows the credit after a `submitted` answer (false: it never shows). */
  creditOnSubmit: boolean;
  failReads: boolean;
  answer: DepositAuthAnswer;
}

const opened: { close(): Promise<void> }[] = [];
afterEach(async () => {
  for (const k of opened.splice(0)) await k.close();
});

let clock: FakeClock;
beforeEach(() => {
  clock = new FakeClock();
});

/**
 * One agent with a Base Sepolia (gasless) chain and Chiado. `flag: true` stands in for the chain
 * package's gasless builder; `flag: false` is the real shipped kit (switch on since T4-e);
 * `off: true` is the real kit behind the kill switch injected off (a config composed with
 * GASLESS_TOPUP_ENABLED false, so `gaslessToken` refuses as it did before T4-e).
 */
async function world(
  n: number,
  options: { readonly flag: boolean; readonly port?: boolean; readonly off?: boolean } = {
    flag: true,
  },
): Promise<World> {
  const store = new MemoryStore();
  const keyStore = new MemoryKeyStore(seed(n), { nowSeconds: () => clock.now() });
  const owner = new MemoryOwnerKeyStore(seed(n + 100), passphrase());
  opened.push(keyStore, owner);
  const log = spyLogger();
  const w = {
    clock,
    store,
    keyStore,
    owner,
    log,
    posted: [] as DepositAuthorizationRequest[],
    nonceAtSign: [] as boolean[],
    balance: 0n,
    credits: 0n,
    creditOnSubmit: true,
    failReads: false,
    answer: { status: 'submitted' } as DepositAuthAnswer,
  } as unknown as { -readonly [K in keyof World]: World[K] };
  w.sign712 = vi.spyOn(keyStore, 'sign712');

  const read = <T>(value: () => T) =>
    w.failReads ? Promise.reject(new Error('https://rpc.example/KEY')) : Promise.resolve(value());
  const baseState = {
    config: BASE_SEPOLIA,
    minGaslessDeposit: () => Promise.resolve(0n),
    tokenBalance: () => read(() => w.balance),
    creditsOf: () => read(() => w.credits),
  } as unknown as ChainState;
  const base: ProofChain = {
    config: BASE_SEPOLIA,
    client: { call: () => Promise.reject(new Error('no eth_call')) } as unknown as ReadClient,
    state: baseState,
    submitter: {} as ProofChain['submitter'],
  };
  const chiadoState = {
    config: CHIADO,
    nativeBalance: () => Promise.resolve(0n),
    creditsOf: () => Promise.resolve(0n),
    proofFee: () => Promise.resolve(10n ** 15n),
  } as unknown as ChainState;
  const chiado: ProofChain = {
    config: CHIADO,
    client: {} as ReadClient,
    state: chiadoState,
    submitter: {} as ProofChain['submitter'],
    directMode: () => Promise.reject(new Error('not used')),
  };

  /** The chain package's builder, as in gasless-topup.test.ts: signs with the KeyStore it is GIVEN. */
  const builder = async (
    state: ChainState,
    signer: Pick<KeyStore, 'getPublicBundle' | 'sign712'>,
    request: { token: string; value: bigint },
    opts: { nowSeconds?: () => number; windowSeconds?: number },
  ): Promise<DepositAuthorizationRequest> => {
    const { agentId } = await signer.getPublicBundle();
    const now = opts.nowSeconds?.() ?? clock.now();
    const message = {
      from: agentId.toLowerCase(),
      to: VAULT,
      value: request.value.toString(),
      validAfter: '0',
      validBefore: String(now + (opts.windowSeconds ?? 900)),
      nonce: encodeHex0x(randomBytes(32)),
    };
    const rows = await store.transaction((tx) => tx.select('owner_action_nonces', {}));
    w.nonceAtSign.push(rows.length > 0);
    const signature = await signer.sign712(receiveWithAuthorizationTypedData(DOMAIN, message));
    const bytes = decodeEcdsaSignature(signature);
    return {
      chainId: state.config.chainId,
      token: USDC,
      auth: {
        ...message,
        from: message.from as Hex,
        to: VAULT,
        nonce: message.nonce as Hex,
        v: bytes[64] as 27 | 28,
        r: encodeHex0x(bytes.subarray(0, 32)) as Hex,
        s: encodeHex0x(bytes.subarray(32, 64)) as Hex,
      },
    };
  };
  const kit: ProofKit = options.flag
    ? ({
        ...chainKit,
        gaslessToken: (config: ChainConfig, token: string) => {
          if (config.chainId !== 84532 || token !== 'USDC') {
            throw new chainKit.ChainInputError('gasless_unavailable', 'no gasless top-up');
          }
          return DEPLOYMENT;
        },
        buildReceiveWithAuthorization: builder as ProofKit['buildReceiveWithAuthorization'],
      } as ProofKit)
    : options.off === true
      ? ({
          ...chainKit,
          gaslessToken: (config: ChainConfig, token: string) =>
            chainKit.gaslessToken(switchedOff(config), token),
        } as ProofKit)
      : chainKit;
  const platform: ProofsPlatform = {
    kit,
    chains: [base, chiado],
    directPoll: { pollMs: 1, waitMs: 2, sleep: () => Promise.resolve() },
    ...(options.port === false
      ? {}
      : {
          depositAuth: {
            submit: (request) => {
              w.posted.push(request);
              // A request that times out: the port throws, the authorization may have gone out.
              if ((w.answer.status as string) === 'timeout') {
                return Promise.reject(new Error('timeout'));
              }
              if (w.answer.status === 'submitted' && w.creditOnSubmit) {
                w.credits += BigInt(request.auth.value);
                w.balance -= BigInt(request.auth.value);
              }
              return Promise.resolve(w.answer);
            },
          },
        }),
  };
  const client = await AgentLinkClient.create({
    keyStore,
    store,
    cipher: new TestStoreCipher(),
    approvals: new RecordingApprovalChannel(),
    clock: clock.now,
    policyMark: new MemoryPolicyMark(),
    logger: log,
    proofs: platform,
  });
  await client.identity.init({
    owner: await owner.unlock(passphrase()),
    ownerKeys: await owner.getPublicKeys(),
    name: 'Alpha',
    relays: RELAYS,
  });
  w.client = client;
  w.id = client.agentId;
  // identity.init signs the identity record with the agent key: count only top-up signatures.
  w.sign712.mockClear();
  return w;
}

const usdc = (amount: bigint): JsonObject => ({
  chainId: 84532,
  token: 'USDC',
  amount: amount.toString(),
});

async function approve(
  w: World,
  amount: bigint,
  over: Partial<JsonObject> = {},
  signer: MemoryOwnerKeyStore = w.owner,
) {
  const body: JsonObject = {
    v: 1,
    agent: w.id,
    // The signer's own key: an unknown or agent key signs an object naming itself as owner.
    owner: await ownerHex(signer),
    op: 'credits.deposit',
    params: usdc(amount),
    nonce: newNonce(),
    issuedAt: clock.t,
    expiresAt: clock.t + 600,
    ...over,
  };
  return signWith(signer, body);
}

async function nonceRows(w: World): Promise<number> {
  const rows = await w.store.transaction((tx) => tx.select('owner_action_nonces', {}));
  return rows.length;
}

async function baseView(w: World) {
  const view = await w.client.proofs.receiveOptions();
  if (view.status !== 'ok') throw new Error('no view');
  return view.chains.find((c) => c.chainId === 84532);
}

describe('the amount rule (owner question Q3: recommended default, not decided)', () => {
  it('one tap adds all that arrived, at most $50; nothing below $5', () => {
    const bounds = { min: 5n * DOLLAR, max: 50n * DOLLAR };
    expect(usdcTopUpAddable(0n, bounds)).toBe(0n);
    expect(usdcTopUpAddable(cents(499), bounds)).toBe(0n);
    expect(usdcTopUpAddable(5n * DOLLAR, bounds)).toBe(5n * DOLLAR);
    expect(usdcTopUpAddable(20n * DOLLAR, bounds)).toBe(20n * DOLLAR);
    expect(usdcTopUpAddable(50n * DOLLAR, bounds)).toBe(50n * DOLLAR);
    expect(usdcTopUpAddable(80n * DOLLAR, bounds)).toBe(50n * DOLLAR);
  });
});

describe('receiveOptions: Base Sepolia test USDC (M3-4b-t-T4-c)', () => {
  it('M3-4b-t-T4-e: the real shipped kit (switch on) with the submitter port: gasless', async () => {
    expect(BASE_SEPOLIA.feeTokens.map((t) => t.eip3009)).toEqual([true]);
    const w = await world(70, { flag: false });
    w.balance = 20n * DOLLAR;
    w.credits = 3n * DOLLAR;
    expect(await baseView(w)).toMatchObject({
      chainId: 84532,
      chain: BASE_SEPOLIA.key,
      method: 'gasless',
      available: true,
      token: 'USDC',
      received: { usd: '20' },
      addable: { usd: '20' },
      minimum: { usd: '5' },
      maximum: { usd: '50' },
      limitLeftThisHour: 5,
    });
    expect(w.sign712).not.toHaveBeenCalled();
  });

  it('M3-4b-t-T4-e: the real shipped kit without the submitter port: coming soon', async () => {
    const w = await world(76, { flag: false, port: false });
    w.balance = 20n * DOLLAR;
    expect(await baseView(w)).toEqual({
      chainId: 84532,
      chain: BASE_SEPOLIA.key,
      method: 'coming_soon',
    });
  });

  it('coming soon behind the kill switch (injected off), port or not', async () => {
    for (const [n, port] of [
      [77, true],
      [78, false],
    ] as const) {
      const w = await world(n, { flag: false, off: true, port });
      w.balance = 20n * DOLLAR;
      expect(await baseView(w)).toEqual({
        chainId: 84532,
        chain: BASE_SEPOLIA.key,
        method: 'coming_soon',
      });
      expect(w.sign712).not.toHaveBeenCalled();
    }
  });

  it('M3-4b-t-T4-e: Chiado keeps its own receive-address flow with the switch on', async () => {
    const w = await world(79, { flag: false });
    const view = await w.client.proofs.receiveOptions();
    if (view.status !== 'ok') throw new Error('no view');
    expect(view.chains.find((c) => c.chainId === 10200)).toMatchObject({ method: 'address' });
  });

  it('coming soon without the submitter port, even with the switch on', async () => {
    const w = await world(71, { flag: true, port: false });
    expect(await baseView(w)).toEqual({
      chainId: 84532,
      chain: BASE_SEPOLIA.key,
      method: 'coming_soon',
    });
  });

  it('switch on: what arrived, what one tap adds, the bounds, the credits and the hour limit', async () => {
    const w = await world(72);
    w.balance = 20n * DOLLAR;
    w.credits = 3n * DOLLAR;
    expect(await baseView(w)).toEqual({
      chainId: 84532,
      chain: BASE_SEPOLIA.key,
      method: 'gasless',
      available: true,
      token: 'USDC',
      received: { amount: (20n * DOLLAR).toString(), usd: '20' },
      addable: { amount: (20n * DOLLAR).toString(), usd: '20' },
      belowMinimum: false,
      shortfall: { amount: '0', usd: '0' },
      minimum: { amount: (5n * DOLLAR).toString(), usd: '5' },
      maximum: { amount: (50n * DOLLAR).toString(), usd: '50' },
      credits: { amount: (3n * DOLLAR).toString(), usd: '3' },
      limitLeftThisHour: 5,
    });
    // A read never signs.
    expect(w.sign712).not.toHaveBeenCalled();
  });

  it('$4.99 arrived: nothing can be added yet, below the minimum by $0.01', async () => {
    const w = await world(73);
    w.balance = cents(499);
    expect(await baseView(w)).toMatchObject({
      method: 'gasless',
      available: true,
      addable: { amount: '0', usd: '0' },
      belowMinimum: true,
      shortfall: { amount: cents(1).toString(), usd: '0.01' },
    });
  });

  it('nothing arrived: nothing to add, and not "below the minimum"', async () => {
    const w = await world(74);
    expect(await baseView(w)).toMatchObject({
      addable: { amount: '0', usd: '0' },
      belowMinimum: false,
      shortfall: { amount: '0', usd: '0' },
    });
  });

  it('$80 arrived: one tap adds $50; the rest stays', async () => {
    const w = await world(75);
    w.balance = 80n * DOLLAR;
    expect(await baseView(w)).toMatchObject({
      received: { amount: (80n * DOLLAR).toString(), usd: '80' },
      addable: { amount: (50n * DOLLAR).toString(), usd: '50' },
      belowMinimum: false,
    });
  });

  it('a failed read is listed as not available, with no error text', async () => {
    const w = await world(76);
    w.failReads = true;
    const got = await w.client.proofs.receiveOptions();
    expect(got.status === 'ok' && got.chains.find((c) => c.chainId === 84532)).toEqual({
      chainId: 84532,
      chain: BASE_SEPOLIA.key,
      method: 'gasless',
      available: false,
    });
    const text = JSON.stringify(got.status === 'ok' ? got.chains : got);
    expect(text).not.toMatch(URL_LIKE);
    expect(text).not.toContain('KEY');
  });

  it('the approved top-ups left this hour count down, and refill after the hour', async () => {
    const w = await world(77);
    w.balance = 100n * DOLLAR;
    for (let i = 0; i < 2; i += 1) {
      expect(await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR))).toEqual({
        status: 'done',
      });
    }
    expect(await baseView(w)).toMatchObject({ limitLeftThisHour: 3 });
    clock.t += 3_601;
    expect(await baseView(w)).toMatchObject({ limitLeftThisHour: 5 });
  });
});

describe('addReceivedFunds: Base Sepolia test USDC becomes credits (owner presence)', () => {
  it('done: the nonce is recorded before the agent key signs; the amount is the signed one', async () => {
    const w = await world(80);
    w.balance = 40n * DOLLAR;
    const signed = await approve(w, 20n * DOLLAR);
    const result = await w.client.proofs.addReceivedFunds(signed);
    expect(result).toEqual({ status: 'done' });
    expect(w.sign712).toHaveBeenCalledTimes(1);
    expect(w.nonceAtSign).toEqual([true]);
    expect(w.posted).toHaveLength(1);
    // Only the signed amount, never the balance or anything the view showed.
    expect(w.posted[0]?.auth.value).toBe((20n * DOLLAR).toString());
    expect(w.posted[0]?.auth.from).toBe(w.id.toLowerCase());
    expect(w.posted[0]?.auth.to).toBe(VAULT);
    expect(await nonceRows(w)).toBe(1);
    expectClean(result);
  });

  it('a replay gives no second signature', async () => {
    const w = await world(81);
    w.balance = 40n * DOLLAR;
    const signed = await approve(w, 10n * DOLLAR);
    expect(await w.client.proofs.addReceivedFunds(signed)).toEqual({ status: 'done' });
    expect(await w.client.proofs.addReceivedFunds(signed)).toEqual({
      status: 'refused',
      reason: 'nonce_used',
    });
    expect(w.sign712).toHaveBeenCalledTimes(1);
    expect(w.posted).toHaveLength(1);
  });

  it('refuses agent-key, unknown-key, other-agent, too-long and expired objects: 0 signs, no nonce', async () => {
    const w = await world(82);
    w.balance = 40n * DOLLAR;
    const agentKeyAsOwner = new MemoryOwnerKeyStore(seed(82), passphrase());
    const unknown = new MemoryOwnerKeyStore(seed(0x99), passphrase());
    opened.push(agentKeyAsOwner, unknown);
    const bad = [
      await approve(w, 10n * DOLLAR, {}, agentKeyAsOwner),
      await approve(w, 10n * DOLLAR, {}, unknown),
      await approve(w, 10n * DOLLAR, { agent: OTHER }),
      await approve(w, 10n * DOLLAR, { expiresAt: clock.t + 601 }),
      await approve(w, 10n * DOLLAR, { issuedAt: clock.t - 700, expiresAt: clock.t - 100 }),
      { ...(await approve(w, 10n * DOLLAR)), sig: 'ab'.repeat(64) },
    ];
    for (const signed of bad) {
      const result = await w.client.proofs.addReceivedFunds(signed);
      expect(result.status, JSON.stringify(signed.body)).toBe('refused');
      expectClean(result);
    }
    expect(w.sign712).not.toHaveBeenCalled();
    expect(w.posted).toHaveLength(0);
    expect(await nonceRows(w)).toBe(0);
  });

  it('behind the kill switch (injected off) it refuses before any signature or nonce', async () => {
    const w = await world(83, { flag: false, off: true });
    w.balance = 40n * DOLLAR;
    const result = await w.client.proofs.addReceivedFunds(await approve(w, 10n * DOLLAR));
    expect(result).toEqual({ status: 'refused', reason: 'not_available' });
    expect(w.sign712).not.toHaveBeenCalled();
    expect(await nonceRows(w)).toBe(0);
  });

  it('below $5, above $50 or above what arrived: refused, 0 signs, no nonce', async () => {
    const w = await world(84);
    w.balance = 30n * DOLLAR;
    for (const [amount, reason] of [
      [cents(499), 'below_minimum'],
      [cents(5001), 'above_maximum'],
      [40n * DOLLAR, 'amount_unavailable'],
    ] as const) {
      expect(await w.client.proofs.addReceivedFunds(await approve(w, amount))).toEqual({
        status: 'refused',
        reason,
      });
    }
    expect(w.sign712).not.toHaveBeenCalled();
    expect(await nonceRows(w)).toBe(0);
  });

  it('a Base object for another token never reaches the gasless step or the Chiado send', async () => {
    const w = await world(85);
    w.balance = 40n * DOLLAR;
    for (const token of ['NATIVE', 'USDT']) {
      const signed = await approve(w, 10n * DOLLAR, {
        params: { chainId: 84532, token, amount: (10n * DOLLAR).toString() },
      });
      expect(await w.client.proofs.addReceivedFunds(signed)).toEqual({
        status: 'refused',
        reason: 'not_available',
      });
    }
    expect(w.sign712).not.toHaveBeenCalled();
    expect(await nonceRows(w)).toBe(0);
  });

  it('submitter unavailable (production 501): fixed `unavailable`, the nonce is used up', async () => {
    const w = await world(86);
    w.balance = 40n * DOLLAR;
    w.answer = { status: 'unavailable' };
    const signed = await approve(w, 10n * DOLLAR);
    const result = await w.client.proofs.addReceivedFunds(signed);
    expect(result).toEqual({ status: 'failed', reason: 'unavailable' });
    expect(await nonceRows(w)).toBe(1);
    expect(await w.client.proofs.addReceivedFunds(signed)).toEqual({
      status: 'refused',
      reason: 'nonce_used',
    });
    expect(w.sign712).toHaveBeenCalledTimes(1);
    expectClean(result);
  });

  it('submitted but the credits never rise on chain: pending, never done (I-3)', async () => {
    const w = await world(87);
    w.balance = 40n * DOLLAR;
    w.creditOnSubmit = false;
    const result = await w.client.proofs.addReceivedFunds(await approve(w, 10n * DOLLAR));
    expect(result).toEqual({ status: 'pending' });
  });

  it('the submitter refusing or rate limiting maps to fixed words', async () => {
    const w = await world(88);
    w.balance = 100n * DOLLAR;
    w.answer = { status: 'refused', code: 'invalid_signature' } as DepositAuthAnswer;
    expect(await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR))).toEqual({
      status: 'failed',
      reason: 'not_credited',
    });
    w.answer = { status: 'already_used' };
    expect(await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR))).toEqual({
      status: 'failed',
      reason: 'not_credited',
    });
    w.answer = { status: 'rate_limited', retryAfter: 30 };
    expect(await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR))).toEqual({
      status: 'rate_limited',
    });
  });

  it('a signed top-up the submitter did not confirm stays held until it expires (Fable L1)', async () => {
    for (const [n, setup, outcome] of [
      [
        91,
        (w: World) =>
          (w.answer = { status: 'refused', code: 'invalid_signature' } as DepositAuthAnswer),
        'not_credited',
      ],
      [92, (w: World) => (w.answer = { status: 'already_used' }), 'not_credited'],
      [93, (w: World) => (w.answer = { status: 'unavailable' }), 'unavailable'],
    ] as const) {
      const w = await world(n);
      w.balance = 30n * DOLLAR;
      setup(w);
      expect(await w.client.proofs.addReceivedFunds(await approve(w, 20n * DOLLAR))).toEqual({
        status: 'failed',
        reason: outcome,
      });
      // The authorization may still be redeemed for 15 minutes: one tap now adds only the rest.
      expect(await baseView(w)).toMatchObject({ addable: { amount: (10n * DOLLAR).toString() } });
      expect(await w.client.proofs.addReceivedFunds(await approve(w, 20n * DOLLAR))).toEqual({
        status: 'refused',
        reason: 'amount_unavailable',
      });
      expect(w.sign712).toHaveBeenCalledTimes(1);
      // Once it has expired, nothing is held any more.
      clock.t += 901;
      expect(await baseView(w)).toMatchObject({ addable: { amount: (30n * DOLLAR).toString() } });
    }
  });

  it('a submitter that never answers: the signed top-up is held as well (Fable L1)', async () => {
    const w = await world(94);
    w.balance = 30n * DOLLAR;
    w.answer = { status: 'timeout' } as unknown as DepositAuthAnswer;
    expect(await w.client.proofs.addReceivedFunds(await approve(w, 20n * DOLLAR))).toEqual({
      status: 'failed',
      reason: 'unavailable',
    });
    expect(await baseView(w)).toMatchObject({ addable: { amount: (10n * DOLLAR).toString() } });
  });

  it('at most 5 approved top-ups an hour: the 6th signs nothing and says when', async () => {
    const w = await world(89);
    w.balance = 100n * DOLLAR;
    for (let i = 0; i < 5; i += 1) {
      expect(await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR))).toEqual({
        status: 'done',
      });
    }
    clock.t += 60;
    const sixth = await w.client.proofs.addReceivedFunds(await approve(w, 5n * DOLLAR));
    expect(sixth).toEqual({ status: 'rate_limited', retryAfter: 3_540 });
    expect(w.sign712).toHaveBeenCalledTimes(5);
    expect(await baseView(w)).toMatchObject({ limitLeftThisHour: 0 });
  });

  it('logs carry no address, amount, hash or URL', async () => {
    const w = await world(90);
    w.balance = 40n * DOLLAR;
    w.answer = { status: 'unavailable' };
    await w.client.proofs.addReceivedFunds(await approve(w, 12n * DOLLAR));
    w.failReads = true;
    await w.client.proofs.receiveOptions();
    await w.client.proofs.addReceivedFunds(await approve(w, 12n * DOLLAR));
    const text = JSON.stringify(w.log.calls, (_k, v: unknown) =>
      typeof v === 'bigint' ? v.toString() : v,
    );
    expect(text).not.toMatch(ADDRESS);
    expect(text).not.toMatch(HEX32);
    expect(text).not.toMatch(URL_LIKE);
    expect(text).not.toContain((12n * DOLLAR).toString());
    expect(text).not.toContain('KEY');
  });
});
