// PROOF-ADD-OWN-a (0.5.22 preview fix): the app's "Get free test credits" route reads the claim the
// owner open hands the local UI (deps.ts openWithStore → local-ui-wiring.ts localUiOptions →
// approval-server `freeTestCredits`). Without it the route answers 409 not_set_up. This guards the
// real app's wiring: an owner open of an agent with a proof platform and a free-credits marker
// carries the same claim as the AI's first proof (testnets only, the marker, core requestFaucet).
import { describe, expect, it, vi } from 'vitest';

const requestFaucet = vi.fn(() => Promise.resolve({ status: 'ok' }));
const marker = { read: vi.fn(() => Promise.resolve(undefined)), write: vi.fn() };

vi.mock('../../runtime/index.js', async (importActual) => {
  const actual = await importActual<typeof import('../../runtime/index.js')>();
  return {
    ...actual,
    nodeRuntimeDeps: {
      ...actual.nodeRuntimeDeps,
      openStore: () => Promise.resolve({ store: {}, cipher: {} }),
    },
    openAgent: async (options: { deps: { openStore: (...a: unknown[]) => Promise<unknown> } }) => {
      await options.deps.openStore('file', `0x${'ab'.repeat(20)}`, '/nowhere/store');
      return {
        status: 'ok',
        agent: {
          name: 'work',
          client: { agentId: `0x${'ab'.repeat(20)}`, proofs: { requestFaucet } },
          proofs: { isFreeCreditsChain: (chainId: number) => chainId === 10200 },
          freeCredits: marker,
          close: () => Promise.resolve(),
        },
      };
    },
  };
});

describe('nodeOwnerDeps().open (the real app host and first run)', () => {
  it('hands the local UI the free test credits claim (0.5.22 preview: 409 not_set_up)', async () => {
    const { nodeOwnerDeps } = await import('./deps.js');
    const opened = await nodeOwnerDeps('/nowhere').open('work');
    expect(opened.status).toBe('ok');
    if (opened.status !== 'ok') return;
    expect(typeof opened.agent.freeCredits).toBe('function');
    // The claim refuses a chain that is not a free-credits test network without asking the faucet.
    await expect(opened.agent.freeCredits?.(1)).resolves.toBe('none');
    expect(requestFaucet).not.toHaveBeenCalled();
  });
});
