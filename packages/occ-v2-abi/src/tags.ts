// Every function of the exported Notary and fee vault interfaces, and of the inherited OpenZeppelin
// bases, tagged by who may call it (05 §2, §3, §5; AUDIT-FABLE-OCC19-1 L-1). The interfaces are the
// spec surface, so they include governance, upgrade and module-only functions; all are gated on
// chain (05 §5), and these tags keep them out of the client ABIs so tool code cannot pick one up by
// accident. `satisfies` makes a function that a new release adds, renames or drops a type error
// until it is tagged here, in the import PR.
import type { occFeeVaultAbi, occNotaryAbi, openZeppelinInheritedAbi } from './generated/abi.js';

/**
 * - `client`: what the AgentLink client calls (user functions and views, 05 §5 "user functions").
 * - `integrator`: an app integrator's own functions (05 §2.3); not used by the client today.
 * - `maintenance`: permissionless upkeep (`sweep`, 05 §2.5); the client never needs it.
 * - `admin`: AccessManager-gated governance (05 §5).
 * - `upgrade`: UUPS upgrade and its freeze (05 §5.3).
 * - `module`: callable only by a registered vault module (the Notary), never by a user.
 * - `relay`: sent only by the AgentLink submitter on an agent's behalf (`depositWithAuthorization`,
 *   the gasless EIP-3009 top-up, 05 §2.5; 07 §7). Exported in the relay ABI, never in the client
 *   ABI: an agent signs the authorization and never sends this call itself (D-89). A chain offers it
 *   only where its deployment's `capabilities.depositWithAuthorization` is true (Base Sepolia only).
 * - `unused`: a user-callable function AgentLink does not call (the vault's `depositWithPermit` and
 *   `depositWithAuthorizationSignature`, the inherited `multicall`). Kept out of every ABI AgentLink
 *   binds, so adopting one is a reviewed change here.
 */
export type FunctionTag =
  'client' | 'integrator' | 'maintenance' | 'admin' | 'upgrade' | 'module' | 'relay' | 'unused';

type FunctionName<Abi extends readonly { readonly type: string; readonly name?: string }[]> =
  Extract<Abi[number], { readonly type: 'function' }>['name'];

/** Notary (INotary). */
export const NOTARY_FUNCTION_TAGS = Object.freeze({
  acknowledge: 'client',
  acknowledgeBatch: 'client',
  computeRecordId: 'client',
  feeVault: 'client',
  getRecord: 'client',
  notarize: 'client',
  notarizeAndPay: 'client',
  notarizeBatch: 'client',
  upgradesFrozen: 'client',
  pause: 'admin',
  unpause: 'admin',
  freezeUpgrades: 'upgrade',
} as const satisfies Record<FunctionName<typeof occNotaryAbi>, FunctionTag>);

/** FeeVault (IFeeVault). */
export const FEE_VAULT_FUNCTION_TAGS = Object.freeze({
  accruedIntegratorFees: 'client',
  accruedProtocolFees: 'client',
  creditsOf: 'client',
  deposit: 'client',
  depositFor: 'client',
  feeTokenAllowed: 'client',
  getApp: 'client',
  integratorFee: 'client',
  integratorFeeCapMultiple: 'client',
  isModule: 'client',
  minGaslessDeposit: 'client',
  pendingIntegrator: 'client',
  protocolFee: 'client',
  protocolFeeCap: 'client',
  quote: 'client',
  treasury: 'client',
  withdraw: 'client',
  depositWithAuthorization: 'relay',
  depositWithAuthorizationSignature: 'unused',
  depositWithPermit: 'unused',
  registerApp: 'integrator',
  proposeIntegrator: 'integrator',
  acceptIntegrator: 'integrator',
  setIntegratorFee: 'integrator',
  withdrawIntegratorFees: 'integrator',
  sweep: 'maintenance',
  charge: 'module',
  depositFromModule: 'module',
  lowerProtocolFeeCap: 'admin',
  pause: 'admin',
  raiseProtocolFeeCap: 'admin',
  registerModule: 'admin',
  removeModule: 'admin',
  setAppActive: 'admin',
  setFeeTokenAllowed: 'admin',
  setIntegratorFeeCapMultiple: 'admin',
  setMinGaslessDeposit: 'admin',
  setProtocolFee: 'admin',
  setTreasury: 'admin',
  unpause: 'admin',
} as const satisfies Record<FunctionName<typeof occFeeVaultAbi>, FunctionTag>);

/**
 * The functions both contracts inherit from OpenZeppelin bases (OpenZeppelinInherited.json). Only
 * the `client` views join the client ABIs; `upgradeToAndCall` and `multicall` never do.
 */
export const OPEN_ZEPPELIN_FUNCTION_TAGS = Object.freeze({
  eip712Domain: 'client',
  multicall: 'unused',
  paused: 'client',
  upgradeToAndCall: 'upgrade',
} as const satisfies Record<FunctionName<typeof openZeppelinInheritedAbi>, FunctionTag>);

/** The tags per contract (and for the inherited bases). */
export const FUNCTION_TAGS = Object.freeze({
  Notary: NOTARY_FUNCTION_TAGS,
  FeeVault: FEE_VAULT_FUNCTION_TAGS,
  OpenZeppelinInherited: OPEN_ZEPPELIN_FUNCTION_TAGS,
});

/** The names a tag table marks `client`. */
export type ClientFunctionName<Tags> = {
  [Name in keyof Tags]: Tags[Name] extends 'client' ? Name : never;
}[keyof Tags];

/** The names a tag table marks `relay`. */
export type RelayFunctionName<Tags> = {
  [Name in keyof Tags]: Tags[Name] extends 'relay' ? Name : never;
}[keyof Tags];
