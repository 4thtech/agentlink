// NET-PICK (D-160 (12); 11 §5.1; design adjustment AD-2): the proof network picker's data. Shown only
// under "Under the hood" (Advanced), the one place a network can be chosen. "Automatic" is the shipped
// default (`base`, where new users start; the app then picks the funded network on its own); the other
// two are the supported test networks by exact key. A test release: no mainnet is offered. The server
// refuses any other value (packages/node api/rules.ts PROOF_NETWORKS).
import { parseReview, reviewPath, RULES_PATH, type Review } from '../../rules/data.js';

export { RULES_PATH, reviewPath, parseReview };
export type { Review };

export type NetworkChoice = 'auto' | 'base-sepolia' | 'gnosis-chiado';

/** The value saved as `proofs.defaultChain` for each choice. */
export const CHAIN_OF: Readonly<Record<NetworkChoice, string>> = Object.freeze({
  auto: 'base',
  'base-sepolia': 'base-sepolia',
  'gnosis-chiado': 'gnosis-chiado',
});

export const CHOICES: readonly NetworkChoice[] = Object.freeze([
  'auto',
  'base-sepolia',
  'gnosis-chiado',
]);

export type ProofNetworkRead =
  | { readonly kind: 'ok'; readonly version: number; readonly choice: NetworkChoice }
  | { readonly kind: 'unavailable' };

/** The choice a stored value means; anything not offered reads as Automatic. */
export function choiceOf(chain: unknown): NetworkChoice {
  return chain === 'base-sepolia' || chain === 'gnosis-chiado' ? chain : 'auto';
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** `GET /api/ui/rules`, checked: the signed version and the stored network. */
export function parseProofNetwork(data: unknown): ProofNetworkRead {
  if (!isObject(data) || data['status'] !== 'ok') return { kind: 'unavailable' };
  const version = data['version'];
  const rules = data['rules'];
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
    return { kind: 'unavailable' };
  }
  const proofs = isObject(rules) ? rules['proofs'] : undefined;
  return {
    kind: 'ok',
    version,
    choice: choiceOf(isObject(proofs) ? proofs['defaultChain'] : undefined),
  };
}

/** The edit the review asks the server to prepare. */
export const patchOf = (choice: NetworkChoice): Record<string, Record<string, unknown>> => ({
  proofs: { defaultChain: CHAIN_OF[choice] },
});
