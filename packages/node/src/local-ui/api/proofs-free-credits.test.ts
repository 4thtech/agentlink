// PROOF-ADD-OWN-a extra scope (0.5.22 T4-d "Get free test credits"): `POST /api/ui/proofs/free-credits`
// (08 §1 Proofs; I-4, I-7). The mark kind (session, CSRF, Origin, fetch metadata, empty octet-stream
// body, no query, input or presence header), owner app only, never an MCP tool. It makes the SAME
// free test credits claim as the AI's first proof and the app's ask (AGREE-CREDITS: testnets only,
// once per agent and vault, the faucet's own per-IP and per-ID limits): no new money path.
//
// FROZEN SHAPE: 200 {freeCredits:'added'|'paused'}; 409 {error:'not_available'} (no free-credits
// test network here, or no claim on this machine); 503 {error:'unavailable'} (credits unreadable);
// 409 {error:'not_set_up'}; 500 {error:'failed'}. Never an error's text, a chain or an address.
import type { CreditsView } from '@4thtech-io/core';
import { describe, expect, it } from 'vitest';
import type { LocalUiContext, LocalUiFreeTestCreditsPort } from '../context.js';
import { MARK_PATHS } from '../route-types.js';
import { FREE_CREDITS_PATH, proofsFreeCreditsRoute } from './proofs.js';

const chainOf = (chainId: number, over: Record<string, unknown> = {}) => ({
  chainId,
  chain: `chain-${chainId}`,
  testnet: true,
  freeCredits: true,
  starting: false,
  available: true,
  credits: [],
  ...over,
});

function world(
  view: unknown,
  outcome: 'added' | 'paused' | 'none' | Error = 'added',
): { context: LocalUiContext; claimed: number[] } {
  const claimed: number[] = [];
  const port: LocalUiFreeTestCreditsPort = {
    credits: () =>
      view instanceof Error ? Promise.reject(view) : Promise.resolve(view as CreditsView),
    claim: (chainId) => {
      claimed.push(chainId);
      return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
    },
  };
  return { context: { freeTestCredits: port } as unknown as LocalUiContext, claimed };
}

const run = (context: LocalUiContext) => proofsFreeCreditsRoute.handler(context, {});

describe('POST /api/ui/proofs/free-credits', () => {
  it('is the mark kind at its fixed path (no presence, no body)', () => {
    expect(FREE_CREDITS_PATH).toBe('/api/ui/proofs/free-credits');
    expect(proofsFreeCreditsRoute).toMatchObject({
      method: 'POST',
      path: FREE_CREDITS_PATH,
      presence: 'mark',
    });
    expect(MARK_PATHS).toContain(FREE_CREDITS_PATH);
  });

  it.each(['added', 'paused'] as const)('the claim answers %s', async (outcome) => {
    const { context, claimed } = world(
      { status: 'ok', chains: [chainOf(10200, { starting: true })] },
      outcome,
    );
    expect(await run(context)).toEqual({ status: 200, body: { freeCredits: outcome } });
    expect(claimed).toEqual([10200]);
  });

  it('claims once: the preferred test network, else the starting one, else the first', async () => {
    const a = world({
      status: 'ok',
      chains: [
        chainOf(84532),
        chainOf(10200, { starting: true }),
        chainOf(1, { preferred: true, testnet: false }),
      ],
    });
    await run(a.context);
    expect(a.claimed).toEqual([10200]);
    const b = world({
      status: 'ok',
      chains: [chainOf(10200, { starting: true }), chainOf(84532, { preferred: true })],
    });
    await run(b.context);
    expect(b.claimed).toEqual([84532]);
    const c = world({ status: 'ok', chains: [chainOf(84532), chainOf(10200)] });
    await run(c.context);
    expect(c.claimed).toEqual([84532]);
  });

  it('never a mainnet or a network without free credits: not_available, nothing claimed', async () => {
    const { context, claimed } = world({
      status: 'ok',
      chains: [
        chainOf(8453, { testnet: false, starting: true }),
        chainOf(84532, { freeCredits: false }),
      ],
    });
    expect(await run(context)).toEqual({ status: 409, body: { error: 'not_available' } });
    expect(claimed).toEqual([]);
  });

  it('the claim says there is none here: not_available', async () => {
    const { context } = world({ status: 'ok', chains: [chainOf(10200)] }, 'none');
    expect(await run(context)).toEqual({ status: 409, body: { error: 'not_available' } });
  });

  it('credits unreadable: unavailable; a throw: failed, never its text', async () => {
    expect(await run(world({ status: 'unavailable' }).context)).toEqual({
      status: 503,
      body: { error: 'unavailable' },
    });
    const thrown = await run(world(new Error('CANARY https://rpc.example/key')).context);
    expect(thrown).toEqual({ status: 500, body: { error: 'failed' } });
    const claimThrew = await run(
      world({ status: 'ok', chains: [chainOf(10200)] }, new Error('CANARY')).context,
    );
    expect(JSON.stringify(claimThrew)).not.toContain('CANARY');
    expect(claimThrew.status).toBe(500);
  });

  it('not set up: not_set_up', async () => {
    expect(await run({} as LocalUiContext)).toMatchObject({
      status: 409,
      body: { error: 'not_set_up' },
    });
  });
});
