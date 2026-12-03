// @4thtech-io/chain: chain clients and OCC v2 bindings. M1-4a: registry, read clients, typed-data
// builders and IDs. M1-4b: quotes in USD, credits, the deposit helper and credit events. M1-4c:
// submission with failover, direct mode, inclusion tracking and deposits.
export const packageName = '@4thtech-io/chain';

export * from './config/index.js';
export { loadOccV2Contracts, type OccV2Contracts } from './occ-v2.js';
export * from './clients/index.js';
export * from './typed-data/index.js';
export * from './fees/index.js';
export * from './select/index.js';
export * from './verify/index.js';
export * from './submitter/index.js';
// The salt generator stays internal: only buildRecord draws salts (04 §5, D-61).
export {
  ChainInputError,
  computeRecordId,
  isEvmAddress,
  randomNonce,
  type Hex,
} from './ids/index.js';

/**
 * The OCC v2 contracts release this package binds to (M1-3f, D-83): exactly one imported
 * `@4thtech-io/occ-v2-abi` release, by tag and manifest SHA-256. A new import changes it here, in the
 * same reviewed PR as the ABI diff; src/occ-v2-abi.test.ts fails while the two differ. Renovate
 * never updates it (the package is in-repo and never published).
 */
export const OCC_V2_ABI_PIN = Object.freeze({
  // TODO(campaign-2): the unreleased bundle of the contracts PR (campaign-2 ABI, 0.5.20 lane). After
  // the owner cuts v0.1.0-testnet.5, re-import it and pin its tag and manifest SHA-256 here.
  tag: 'unreleased',
  manifestSha256: '08ff45cd298efa8b6366acd27d6888ce3c87cfaa4ca059f8789c702542be1a8d',
} as const);
