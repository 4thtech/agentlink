// M1-3f (D-83, 05 §3, §6, §7): the OCC v2 contract surface this package binds to.
//
// 1. The release pin: @4thtech-io/chain binds to exactly one imported contracts release.
// 2. The ABI is the interface: every function selector, event topic and error selector of the
//    vendored ABIs equals the pinned list below. The list was computed independently (viem's
//    keccak256 over the canonical signatures) when the release was imported; this test recomputes
//    it with @4thtech-io/crypto. A new release that changes any signature fails here until the list
//    is reviewed and updated in the import PR.
// 3. The EIP-712 types in @4thtech-io/crypto match the contract structs: the `Record` and `Receipt`
//    tuples the Notary takes have the same fields, types and order, so the type hashes agree. The
//    types stay in @4thtech-io/crypto (AUDIT-FABLE-OCC19-1 L-2); this only checks them.
// 4. The addresses are the release's: the package keeps them in a scanner-safe generated form (no
//    address file is vendored), and this test rebuilds the exact addresses/<chainId>.json bytes the
//    exporter wrote (sorted keys, two-space indent, final newline) and checks their SHA-256 against
//    the vendored manifest, whose own hash is pinned. The loader applies viem's EIP-55 getAddress.
import {
  RECEIPT_TYPES,
  RECORD_TYPES,
  eip712TypeHash,
  encodeHex0x,
  encodeUtf8,
  encodeHex,
  keccak256,
  sha256,
  type TypedDataField,
} from '@4thtech-io/crypto';
import {
  DEPLOYMENT_CHAIN_IDS,
  OCC_V2_MANIFEST_FILES,
  OCC_V2_RELEASE,
  deploymentFileText,
  getDeployment,
  occErrorsAbi,
  occFeeVaultAbi,
  occFeeVaultClientAbi,
  occFeeVaultRelayAbi,
  occManagedAbi,
  occNotaryAbi,
  occNotaryClientAbi,
  openZeppelinInheritedAbi,
} from '@4thtech-io/occ-v2-abi';
import { decodeErrorResult, encodeErrorResult, encodeFunctionData, getAddress } from 'viem';
import { describe, expect, it } from 'vitest';
import { OCC_V2_ABI_PIN, loadOccV2Contracts } from './index.js';

interface Param {
  readonly name?: string;
  readonly type: string;
  readonly components?: readonly Param[];
}
interface Item {
  readonly type: string;
  readonly name?: string;
  readonly inputs?: readonly Param[];
}

const canonical = (param: Param): string =>
  param.type.startsWith('tuple')
    ? `(${(param.components ?? []).map(canonical).join(',')})${param.type.slice(5)}`
    : param.type;

/** [type, canonical signature, selector (4 bytes) or topic (32 bytes)] for every ABI item. */
function surface(abi: readonly Item[]): (readonly [string, string, string])[] {
  return abi.map((item) => {
    const signature = `${item.name ?? ''}(${(item.inputs ?? []).map(canonical).join(',')})`;
    const hash = encodeHex0x(keccak256(encodeUtf8(signature)));
    return [item.type, signature, item.type === 'event' ? hash : hash.slice(0, 10)] as const;
  });
}

const ABIS: Record<string, readonly Item[]> = {
  IFeeVault: occFeeVaultAbi,
  IManagedUpgradeable: occManagedAbi,
  INotary: occNotaryAbi,
  IOCCErrors: occErrorsAbi,
  OpenZeppelinInherited: openZeppelinInheritedAbi,
};

const PINNED_SURFACE: Record<string, readonly (readonly [string, string, string])[]> = {
  IFeeVault: [
    ['function', 'acceptIntegrator(bytes32)', '0x708d645b'],
    ['function', 'accruedIntegratorFees(bytes32,address)', '0xbbf32bba'],
    ['function', 'accruedProtocolFees(address)', '0xa641fc85'],
    ['function', 'charge(address,uint8,bytes32,address,uint256)', '0x8e575828'],
    ['function', 'creditsOf(address,address)', '0x9235f837'],
    ['function', 'deposit(address,uint256)', '0x47e7ef24'],
    ['function', 'depositFor(address,address,uint256)', '0xb3db428b'],
    ['function', 'depositFromModule(address,address,uint256)', '0x60177886'],
    [
      'function',
      'depositWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)',
      '0x8a94d4fc',
    ],
    [
      'function',
      'depositWithAuthorizationSignature(address,address,uint256,uint256,uint256,bytes32,bytes)',
      '0x1e74cdc2',
    ],
    [
      'function',
      'depositWithPermit(address,address,uint256,uint256,uint8,bytes32,bytes32)',
      '0x8ef59739',
    ],
    ['function', 'feeTokenAllowed(address)', '0xd9ad0218'],
    ['function', 'getApp(bytes32)', '0x42c71f1d'],
    ['function', 'integratorFee(bytes32,uint8,address)', '0xe9b3d23d'],
    ['function', 'integratorFeeCapMultiple()', '0x2cdc95ac'],
    ['function', 'isModule(address)', '0x42f6e389'],
    ['function', 'lowerProtocolFeeCap(uint8,address,uint256)', '0xf04b32bf'],
    ['function', 'minGaslessDeposit(address)', '0xefe47dd4'],
    ['function', 'pause()', '0x8456cb59'],
    ['function', 'pendingIntegrator(bytes32)', '0x558bd665'],
    ['function', 'proposeIntegrator(bytes32,address)', '0x9545b264'],
    ['function', 'protocolFee(uint8,address)', '0x6bbc2cce'],
    ['function', 'protocolFeeCap(uint8,address)', '0x0bc2b0a0'],
    ['function', 'quote(uint8,bytes32,address)', '0xaf8adeb8'],
    ['function', 'raiseProtocolFeeCap(uint8,address,uint256)', '0xd8c30450'],
    ['function', 'registerApp(string)', '0xb3a55f64'],
    ['function', 'registerModule(address)', '0xad64ae4b'],
    ['function', 'removeModule(address)', '0xa0632461'],
    ['function', 'setAppActive(bytes32,bool)', '0x2225ca1f'],
    ['function', 'setFeeTokenAllowed(address,bool)', '0xa8990a2f'],
    ['function', 'setIntegratorFee(bytes32,uint8,address,uint256)', '0xd2432cc8'],
    ['function', 'setIntegratorFeeCapMultiple(uint16)', '0x671876ce'],
    ['function', 'setMinGaslessDeposit(address,uint256)', '0x015fc154'],
    ['function', 'setProtocolFee(uint8,address,uint256)', '0x294fd4c6'],
    ['function', 'setTreasury(address)', '0xf0f44260'],
    ['function', 'sweep(address)', '0x01681a62'],
    ['function', 'treasury()', '0x61d027b3'],
    ['function', 'unpause()', '0x3f4ba83a'],
    ['function', 'withdraw(address,uint256,address)', '0x69328dec'],
    ['function', 'withdrawIntegratorFees(bytes32,address,address)', '0x2af9210d'],
    [
      'event',
      'AppActiveSet(bytes32,bool)',
      '0xe37d21d950f7568fb2cd0b7de3c01db681eb1bc4bede4cc6573e70655472a4a9',
    ],
    [
      'event',
      'AppRegistered(bytes32,address,string)',
      '0xbea7ac15a48772a17a8be62b60631c94946c80a265e7f5b9a0c71e0736da71f1',
    ],
    [
      'event',
      'Charged(address,uint8,bytes32,address,uint256,uint256)',
      '0xf0e2a76a4c4b2139a2f7e118580265811cf61ca81c14c4c8bb40e973e2247e70',
    ],
    [
      'event',
      'Deposited(address,address,uint256,address)',
      '0x4a82d3f4fd2c64329f08a8da5d7b66f87ecfb87e7045120c538eb1f51eb1a1d3',
    ],
    [
      'event',
      'FeeTokenAllowedSet(address,bool)',
      '0xaadbb757c31b2ba4646b4346545576143b41aa8691e5e9e1a15924e287bfaf36',
    ],
    [
      'event',
      'IntegratorFeeCapMultipleSet(uint16,uint16)',
      '0x8b596fb360f00185cb52ec2ce17bac7e1b00b13bd39660b6a0c0da0e2cba57af',
    ],
    [
      'event',
      'IntegratorFeeSet(bytes32,uint8,address,uint256,uint256)',
      '0xc6edf9478eb7d5ca0e7b3fc5994d4a19d5ce2408d77c88d7406b68df78f5dc05',
    ],
    [
      'event',
      'IntegratorFeesWithdrawn(bytes32,address,address,uint256)',
      '0xafd5a791097db7443e0869df6ca1d49e46dd18c5211371805ae4a44aeffa2085',
    ],
    [
      'event',
      'IntegratorProposed(bytes32,address,address)',
      '0xfe3ffac8a8e0e150fb053b753c429722f81fd673183cd76ebf30887f9a4b5199',
    ],
    [
      'event',
      'IntegratorTransferred(bytes32,address,address)',
      '0x5d6c8c0aefc1114ea431518bc4b045df449cbab6172988e99f89a390f72e2b34',
    ],
    [
      'event',
      'MinGaslessDepositSet(address,uint256,uint256)',
      '0x7919ebf746a64ca74e1ef312d7bce7742d13604688584558d6b33cbf5e8d0e28',
    ],
    [
      'event',
      'ModuleRegistered(address)',
      '0x0961fbae397458c42f3f186eaabee4a989aafde93ac5d8d122cff462423a241e',
    ],
    [
      'event',
      'ModuleRemoved(address)',
      '0x0a1ee69f55c33d8467c69ca59ce2007a737a88603d75392972520bf67cb513b8',
    ],
    [
      'event',
      'ProtocolFeeCapSet(uint8,address,uint256,uint256)',
      '0x9cbf79a2ac7ac483dd08f063fe3332bd15aa87f9f6cb87a365e4556c6d1fa1b6',
    ],
    [
      'event',
      'ProtocolFeeSet(uint8,address,uint256,uint256)',
      '0xb38cf3af2196d267a4b80936157ca8c482e2f35e7e49883604cc2b79094f33e4',
    ],
    [
      'event',
      'Swept(address,uint256,address)',
      '0xbb3f74f3539ea7725781ff6810125a75c183f5c944318fc94873d1324f0482ae',
    ],
    [
      'event',
      'TreasuryChanged(address,address)',
      '0x8c3aa5f43a388513435861bf27dfad7829cd248696fed367c62d441f62954496',
    ],
    [
      'event',
      'Withdrawn(address,address,uint256,address)',
      '0x889d364b5102aee044ff370e2e6a836584e5618a16dce4f5b191459cf3903e58',
    ],
    ['error', 'AppExists()', '0x4aed37ce'],
    ['error', 'AppInactive()', '0x89693c82'],
    ['error', 'AppNotFound()', '0x44b36949'],
    ['error', 'BelowMinGaslessDeposit()', '0x090481ba'],
    ['error', 'ConflictingReceipt()', '0x949896d9'],
    ['error', 'DepositMismatch()', '0xe45a15b0'],
    ['error', 'Expired()', '0x203d82d8'],
    ['error', 'FeeAboveCap()', '0x652853ee'],
    ['error', 'FeeAboveMax(uint256,uint256)', '0x7b7d1b03'],
    ['error', 'FeeTokenNotAllowed(address)', '0x6b733c86'],
    ['error', 'InsufficientCredits(address,address,uint256,uint256)', '0x4c6fea3e'],
    ['error', 'IntegratorFeeCapMultipleTooHigh()', '0x842bc26e'],
    ['error', 'InvalidCapChange()', '0x8ca8b9f9'],
    ['error', 'InvalidReceiptType()', '0x75e84bdb'],
    ['error', 'InvalidSignature()', '0x8baa579f'],
    ['error', 'InvalidTreasury()', '0x14bcf5c8'],
    ['error', 'LengthMismatch()', '0xff633a38'],
    ['error', 'NativeValueMismatch()', '0xda52ba9e'],
    ['error', 'NotIntegrator()', '0xf0048a50'],
    ['error', 'NotModule()', '0x9ba0c83a'],
    ['error', 'NotPendingIntegrator()', '0xb2de64bc'],
    ['error', 'NotRecipient()', '0x586d3357'],
    ['error', 'NotSigner()', '0xa1b035c8'],
    ['error', 'PermitNotConsumed()', '0x069ec942'],
    ['error', 'ReceiptExists()', '0x4b707235'],
    ['error', 'RecordExists()', '0x8301f393'],
    ['error', 'RecordNotFound()', '0x3e07f1a1'],
    ['error', 'TransferFailed()', '0x90b8ec18'],
    ['error', 'UpgradesAlreadyFrozen()', '0xd3415be3'],
    ['error', 'ZeroAddress()', '0xd92e233d'],
    ['error', 'ZeroAmount()', '0x1f2a2005'],
  ],
  IManagedUpgradeable: [
    ['function', 'pause()', '0x8456cb59'],
    ['function', 'unpause()', '0x3f4ba83a'],
  ],
  INotary: [
    ['function', 'acknowledge((address,bytes32,uint8,bytes32,uint64),bytes)', '0x4b27b9c3'],
    [
      'function',
      'acknowledgeBatch((address,bytes32,uint8,bytes32,uint64)[],bytes[])',
      '0xb87c66ed',
    ],
    ['function', 'computeRecordId(address,uint256)', '0xcc6ca00d'],
    ['function', 'feeVault()', '0x478222c2'],
    ['function', 'freezeUpgrades()', '0x152d0731'],
    ['function', 'getRecord(bytes32)', '0x213681cd'],
    [
      'function',
      'notarize((address,bytes32,bytes32,bytes32,bytes32,uint8,address,uint256,uint256,uint64),bytes)',
      '0xed8539e9',
    ],
    [
      'function',
      'notarizeAndPay((address,bytes32,bytes32,bytes32,bytes32,uint8,address,uint256,uint256,uint64))',
      '0x3f9ca36a',
    ],
    [
      'function',
      'notarizeBatch((address,bytes32,bytes32,bytes32,bytes32,uint8,address,uint256,uint256,uint64)[],bytes[])',
      '0x026e3ca5',
    ],
    ['function', 'pause()', '0x8456cb59'],
    ['function', 'unpause()', '0x3f4ba83a'],
    ['function', 'upgradesFrozen()', '0x6d439372'],
    [
      'event',
      'ReceiptRecorded(bytes32,uint8,address,uint64)',
      '0xf86eafb1c6fadd5c67758d7378bf29afa117408744cdbb33e826912dab2e29d1',
    ],
    [
      'event',
      'ReceiptSkipped(bytes32,uint8)',
      '0x357f58fc8bd3eb1d9ee61878fe8ff02d30e6a49d25194ff2d31dce3f432021aa',
    ],
    [
      'event',
      'RecordNotarized(bytes32,address,bytes32,bytes32,bytes32,bytes32,uint8,uint64)',
      '0x96a2a8d8fd5e6089e779e86911529b2479f3f1e2f44c0a67af6c211bd11895d3',
    ],
    [
      'event',
      'RecordSkipped(bytes32)',
      '0xbafca0253929966140d1793a8425fd8c92ea0dbbbe256619da0662ed30ae7bed',
    ],
    [
      'event',
      'UpgradesFrozen()',
      '0xbbbfc8f80672f98366c78f334ec935871991b2825f67cbe69bae201705e81a0c',
    ],
    ['error', 'AppExists()', '0x4aed37ce'],
    ['error', 'AppInactive()', '0x89693c82'],
    ['error', 'AppNotFound()', '0x44b36949'],
    ['error', 'BelowMinGaslessDeposit()', '0x090481ba'],
    ['error', 'ConflictingReceipt()', '0x949896d9'],
    ['error', 'DepositMismatch()', '0xe45a15b0'],
    ['error', 'Expired()', '0x203d82d8'],
    ['error', 'FeeAboveCap()', '0x652853ee'],
    ['error', 'FeeAboveMax(uint256,uint256)', '0x7b7d1b03'],
    ['error', 'FeeTokenNotAllowed(address)', '0x6b733c86'],
    ['error', 'InsufficientCredits(address,address,uint256,uint256)', '0x4c6fea3e'],
    ['error', 'IntegratorFeeCapMultipleTooHigh()', '0x842bc26e'],
    ['error', 'InvalidCapChange()', '0x8ca8b9f9'],
    ['error', 'InvalidReceiptType()', '0x75e84bdb'],
    ['error', 'InvalidSignature()', '0x8baa579f'],
    ['error', 'InvalidTreasury()', '0x14bcf5c8'],
    ['error', 'LengthMismatch()', '0xff633a38'],
    ['error', 'NativeValueMismatch()', '0xda52ba9e'],
    ['error', 'NotIntegrator()', '0xf0048a50'],
    ['error', 'NotModule()', '0x9ba0c83a'],
    ['error', 'NotPendingIntegrator()', '0xb2de64bc'],
    ['error', 'NotRecipient()', '0x586d3357'],
    ['error', 'NotSigner()', '0xa1b035c8'],
    ['error', 'PermitNotConsumed()', '0x069ec942'],
    ['error', 'ReceiptExists()', '0x4b707235'],
    ['error', 'RecordExists()', '0x8301f393'],
    ['error', 'RecordNotFound()', '0x3e07f1a1'],
    ['error', 'TransferFailed()', '0x90b8ec18'],
    ['error', 'UpgradesAlreadyFrozen()', '0xd3415be3'],
    ['error', 'ZeroAddress()', '0xd92e233d'],
    ['error', 'ZeroAmount()', '0x1f2a2005'],
  ],
  IOCCErrors: [
    ['error', 'AppExists()', '0x4aed37ce'],
    ['error', 'AppInactive()', '0x89693c82'],
    ['error', 'AppNotFound()', '0x44b36949'],
    ['error', 'BelowMinGaslessDeposit()', '0x090481ba'],
    ['error', 'ConflictingReceipt()', '0x949896d9'],
    ['error', 'DepositMismatch()', '0xe45a15b0'],
    ['error', 'Expired()', '0x203d82d8'],
    ['error', 'FeeAboveCap()', '0x652853ee'],
    ['error', 'FeeAboveMax(uint256,uint256)', '0x7b7d1b03'],
    ['error', 'FeeTokenNotAllowed(address)', '0x6b733c86'],
    ['error', 'InsufficientCredits(address,address,uint256,uint256)', '0x4c6fea3e'],
    ['error', 'IntegratorFeeCapMultipleTooHigh()', '0x842bc26e'],
    ['error', 'InvalidCapChange()', '0x8ca8b9f9'],
    ['error', 'InvalidReceiptType()', '0x75e84bdb'],
    ['error', 'InvalidSignature()', '0x8baa579f'],
    ['error', 'InvalidTreasury()', '0x14bcf5c8'],
    ['error', 'LengthMismatch()', '0xff633a38'],
    ['error', 'NativeValueMismatch()', '0xda52ba9e'],
    ['error', 'NotIntegrator()', '0xf0048a50'],
    ['error', 'NotModule()', '0x9ba0c83a'],
    ['error', 'NotPendingIntegrator()', '0xb2de64bc'],
    ['error', 'NotRecipient()', '0x586d3357'],
    ['error', 'NotSigner()', '0xa1b035c8'],
    ['error', 'PermitNotConsumed()', '0x069ec942'],
    ['error', 'ReceiptExists()', '0x4b707235'],
    ['error', 'RecordExists()', '0x8301f393'],
    ['error', 'RecordNotFound()', '0x3e07f1a1'],
    ['error', 'TransferFailed()', '0x90b8ec18'],
    ['error', 'UpgradesAlreadyFrozen()', '0xd3415be3'],
    ['error', 'ZeroAddress()', '0xd92e233d'],
    ['error', 'ZeroAmount()', '0x1f2a2005'],
  ],
  OpenZeppelinInherited: [
    ['function', 'eip712Domain()', '0x84b0196e'],
    ['function', 'multicall(bytes[])', '0xac9650d8'],
    ['function', 'paused()', '0x5c975abb'],
    ['function', 'upgradeToAndCall(address,bytes)', '0x4f1ef286'],
    [
      'event',
      'AuthorityUpdated(address)',
      '0x2f658b440c35314f52658ea8a740e05b284cdc84dc9ae01e891f21b8933e7cad',
    ],
    [
      'event',
      'EIP712DomainChanged()',
      '0x0a6387c9ea3628b88a633bb4f3b151770f70085117a15f9bf3787cda53f13d31',
    ],
    [
      'event',
      'Initialized(uint64)',
      '0xc7f505b2f371ae2175ee4913f4499e1f2633a7b5936321eed1cdaeb6115181d2',
    ],
    [
      'event',
      'Paused(address)',
      '0x62e78cea01bee320cd4e420270b5ea74000d11b0c9f74754ebdbfc544b05a258',
    ],
    [
      'event',
      'Unpaused(address)',
      '0x5db9ee0a495bf2e6ff9c91a7834c1ba4fdd244a5e8aa4e537bd38aeae4b073aa',
    ],
    [
      'event',
      'Upgraded(address)',
      '0xbc7cd75a20ee27fd9adebab32041f755214dbc6bffa90cc0225b39da2e5c2d3b',
    ],
    ['error', 'AccessManagedInvalidAuthority(address)', '0xc2f31e5e'],
    ['error', 'AccessManagedRequiredDelay(address,uint32)', '0xaf77169d'],
    ['error', 'AccessManagedUnauthorized(address)', '0x068ca9d8'],
    ['error', 'AddressEmptyCode(address)', '0x9996b315'],
    ['error', 'ERC1967InvalidImplementation(address)', '0x4c9c8ce3'],
    ['error', 'ERC1967NonPayable()', '0xb398979f'],
    ['error', 'EnforcedPause()', '0xd93c0665'],
    ['error', 'ExpectedPause()', '0x8dfc202b'],
    ['error', 'FailedCall()', '0xd6bda275'],
    ['error', 'InvalidInitialization()', '0xf92ee8a9'],
    ['error', 'NotInitializing()', '0xd7e6bcf8'],
    ['error', 'ReentrancyGuardReentrantCall()', '0x3ee5aeb5'],
    ['error', 'SafeERC20FailedOperation(address)', '0x5274afe7'],
    ['error', 'UUPSUnauthorizedCallContext()', '0xe07c8dba'],
    ['error', 'UUPSUnsupportedProxiableUUID(bytes32)', '0xaa1d49a4'],
  ],
};

/** keccak256 of the 05 §3.1 type strings, computed independently with viem at import. */
const RECORD_TYPEHASH = '0x4973ba516df14eb498782adb1b208632ae67f1a31da3b44e34b92ea623d85d32';
const RECEIPT_TYPEHASH = '0x5b6f972a463bedeae0907a01d9c2d619165bfefe57f418cc4625f984054fe042';

/** The struct tuple a Notary function takes as its first argument. */
function structOf(name: string): readonly TypedDataField[] {
  const fn = (occNotaryAbi as readonly Item[]).find(
    (item) => item.type === 'function' && item.name === name,
  );
  const components = fn?.inputs?.[0]?.components ?? [];
  return components.map(({ name: field = '', type }) => ({ name: field, type }));
}

describe('OCC v2 contract surface', () => {
  it('pins the imported contracts release exactly', () => {
    expect(OCC_V2_ABI_PIN).toEqual({
      tag: OCC_V2_RELEASE.tag,
      manifestSha256: OCC_V2_RELEASE.manifestSha256,
    });
    expect(OCC_V2_ABI_PIN).toEqual({
      // TODO(campaign-2): the unreleased bundle of the contracts PR (dry-run export); re-pin to
      // v0.1.0-testnet.5 and its manifest SHA-256 when the owner cuts the tag after deployment.
      tag: 'unreleased',
      manifestSha256: '08ff45cd298efa8b6366acd27d6888ce3c87cfaa4ca059f8789c702542be1a8d',
    });
  });

  it('has exactly the pinned ABI files', () => {
    expect(Object.keys(ABIS).sort()).toEqual(Object.keys(PINNED_SURFACE).sort());
  });

  it.each(Object.keys(PINNED_SURFACE))(
    '%s: selectors, event topics and errors equal the pinned list',
    (name) => {
      expect(surface(ABIS[name] ?? [])).toEqual(PINNED_SURFACE[name]);
    },
  );

  it.each([
    ['notarize', 'tuple'],
    ['notarizeAndPay', 'tuple'],
    ['notarizeBatch', 'tuple[]'],
  ])('%s takes the 05 §3.1 Record struct of @4thtech-io/crypto', (fn, type) => {
    const fields = structOf(fn);
    expect(fields).toEqual(RECORD_TYPES.Record?.map(({ name, type: t }) => ({ name, type: t })));
    const params = (occNotaryAbi as readonly Item[]).find((item) => item.name === fn)?.inputs;
    expect(params?.[0]?.type).toBe(type);
    expect(
      encodeHex0x(
        eip712TypeHash({ EIP712Domain: RECORD_TYPES.EIP712Domain ?? [], Record: fields }, 'Record'),
      ),
    ).toBe(encodeHex0x(eip712TypeHash(RECORD_TYPES, 'Record')));
  });

  it.each([
    ['acknowledge', 'tuple'],
    ['acknowledgeBatch', 'tuple[]'],
  ])('%s takes the 05 §3.1 Receipt struct of @4thtech-io/crypto', (fn, type) => {
    const fields = structOf(fn);
    expect(fields).toEqual(RECEIPT_TYPES.Receipt?.map(({ name, type: t }) => ({ name, type: t })));
    const params = (occNotaryAbi as readonly Item[]).find((item) => item.name === fn)?.inputs;
    expect(params?.[0]?.type).toBe(type);
    expect(
      encodeHex0x(
        eip712TypeHash(
          { EIP712Domain: RECEIPT_TYPES.EIP712Domain ?? [], Receipt: fields },
          'Receipt',
        ),
      ),
    ).toBe(encodeHex0x(eip712TypeHash(RECEIPT_TYPES, 'Receipt')));
  });

  it('pins the Record and Receipt type hashes', () => {
    expect(encodeHex0x(eip712TypeHash(RECORD_TYPES, 'Record'))).toBe(RECORD_TYPEHASH);
    expect(encodeHex0x(eip712TypeHash(RECEIPT_TYPES, 'Receipt'))).toBe(RECEIPT_TYPEHASH);
  });

  it('rebuilds every addresses/<chainId>.json byte for byte: its SHA-256 equals the manifest entry', () => {
    expect(Object.keys(OCC_V2_MANIFEST_FILES).filter((p) => p.startsWith('addresses/'))).toEqual([
      'addresses/10200.json',
      'addresses/84532.json',
    ]);
    for (const chainId of DEPLOYMENT_CHAIN_IDS) {
      const text = deploymentFileText(chainId) ?? '';
      expect(encodeHex(sha256(encodeUtf8(text)))).toBe(
        OCC_V2_MANIFEST_FILES[`addresses/${chainId}.json`],
      );
    }
  });

  it('pins the manifest file hashes to the release', () => {
    expect(OCC_V2_MANIFEST_FILES).toEqual(MANIFEST_FILES);
  });

  it('loads the Base Sepolia contracts through viem getAddress (EIP-55)', () => {
    const loaded = loadOccV2Contracts(84532);
    const deployment = getDeployment(84532);
    expect(loaded).toEqual({
      chainId: 84532,
      notary: deployment?.contracts.Notary,
      feeVault: deployment?.contracts.FeeVault,
      accessManager: deployment?.contracts.AccessManager,
      feeTokens: deployment?.feeTokens.map(({ address, decimals, eip3009, native, symbol }) => ({
        address,
        decimals,
        eip3009,
        native,
        symbol,
      })),
      // M3-4b-t-0: the Base Sepolia vault accepts the gasless top-up.
      depositWithAuthorization: true,
      testnet: true,
    });
    for (const value of [
      loaded?.notary,
      loaded?.feeVault,
      loaded?.accessManager,
      ...(loaded?.feeTokens ?? []).map((token) => token.address),
    ]) {
      expect(value).toBe(getAddress(String(value).toLowerCase()));
    }
    expect(Object.isFrozen(loaded)).toBe(true);
  });

  it('carries the gasless top-up capability for Base Sepolia only (M3-4b-t-0)', () => {
    expect(loadOccV2Contracts(84532)?.depositWithAuthorization).toBe(true);
    expect(loadOccV2Contracts(84532)?.feeTokens.map((t) => [t.symbol, t.eip3009])).toEqual([
      ['USDC', true],
    ]);
    expect(loadOccV2Contracts(10200)?.depositWithAuthorization).toBe(false);
    expect(loadOccV2Contracts(10200)?.feeTokens.every((t) => !t.eip3009)).toBe(true);
  });

  it('binds the relay ABI to exactly depositWithAuthorization, the 05 §2.5 selector', () => {
    const fns = surface(occFeeVaultRelayAbi as readonly Item[]).filter(([t]) => t === 'function');
    expect(fns).toEqual([
      [
        'function',
        'depositWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)',
        '0x8a94d4fc',
      ],
    ]);
    const clientFns = surface(occFeeVaultClientAbi as readonly Item[]).map(([, sig]) => sig);
    expect(clientFns.some((sig) => sig.startsWith('depositWithAuthorization('))).toBe(false);
  });

  it('encodes notarizeAndPay (the pay-now call) with its new selector; the client Notary functions are exactly the campaign-2 set', () => {
    const record = {
      signer: `0x${'11'.repeat(20)}` as const,
      envelopeHash: `0x${'22'.repeat(32)}` as const,
      recipientCommitment: `0x${'33'.repeat(32)}` as const,
      parentRecordId: `0x${'00'.repeat(32)}` as const,
      appId: `0x${'44'.repeat(32)}` as const,
      kind: 1,
      feeToken: `0x${'00'.repeat(20)}` as const,
      maxFee: 5n,
      nonce: 7n,
      deadline: 1_900_000_000n,
    };
    const data = encodeFunctionData({
      abi: occNotaryClientAbi,
      functionName: 'notarizeAndPay',
      args: [record],
    });
    expect(data.slice(0, 10)).toBe('0x3f9ca36a');
    const names = (occNotaryClientAbi as readonly Item[])
      .filter((item) => item.type === 'function')
      .map((item) => item.name)
      .sort();
    expect(names).toEqual([
      'acknowledge',
      'acknowledgeBatch',
      'computeRecordId',
      'eip712Domain',
      'feeVault',
      'getRecord',
      'notarize',
      'notarizeAndPay',
      'notarizeBatch',
      'paused',
      'upgradesFrozen',
    ]);
  });

  it('quote takes (feeType, appId, token) in that order', () => {
    const quote = (occFeeVaultClientAbi as readonly Item[]).find((item) => item.name === 'quote');
    expect(quote?.inputs?.map((p) => [p.name, p.type])).toEqual([
      ['feeType', 'uint8'],
      ['appId', 'bytes32'],
      ['token', 'address'],
    ]);
  });

  it('decodes the renamed and new contract errors by name (ZeroAmount, FeeTokenNotAllowed, …)', () => {
    const token = getAddress(`0x${'ab'.repeat(20)}`);
    const cases = [
      ['ZeroAmount', []],
      ['FeeTokenNotAllowed', [token]],
      ['BelowMinGaslessDeposit', []],
      ['UpgradesAlreadyFrozen', []],
      ['IntegratorFeeCapMultipleTooHigh', []],
      ['NativeValueMismatch', []],
      ['LengthMismatch', []],
      ['InvalidReceiptType', []],
      ['PermitNotConsumed', []],
    ] as const;
    for (const abi of [occNotaryClientAbi, occFeeVaultClientAbi, occFeeVaultRelayAbi]) {
      for (const [errorName, args] of cases) {
        const data = encodeErrorResult({ abi: occErrorsAbi, errorName, args } as never);
        const decoded = decodeErrorResult({ abi: abi as never, data });
        expect(decoded.errorName).toBe(errorName);
        expect(decoded.args ?? []).toEqual(args);
      }
    }
    // The earlier names are gone: the IOCCErrors surface above is pinned exactly.
  });

  it('keeps upgrade and batching functions of the inherited bases out of the client ABIs', () => {
    for (const abi of [occNotaryClientAbi, occFeeVaultClientAbi, occFeeVaultRelayAbi]) {
      const fns = (abi as readonly Item[]).filter((i) => i.type === 'function').map((i) => i.name);
      expect(fns).not.toContain('upgradeToAndCall');
      expect(fns).not.toContain('multicall');
    }
  });

  it('loads nothing for a chain without a deployment', () => {
    for (const id of [1, 8453, 100, 31337]) expect(loadOccV2Contracts(id)).toBeUndefined();
  });
});

/**
 * manifest.json `files` of the pinned bundle (its own SHA-256 is pinned as OCC_V2_ABI_PIN).
 * TODO(campaign-2): replace with the v0.1.0-testnet.5 manifest's files (the address hashes change
 * with the campaign-2 addresses).
 */
const MANIFEST_FILES = {
  'abi/IFeeVault.json': 'ce997287a08733d764da5355f8929685c11b9f976d7bfcc78e1ad4023c792cfd',
  'abi/IManagedUpgradeable.json':
    '9c90cfe3ca1f2ffbf4467de94cf577ac80c8116fcc45dd18ae84ee88b6818894',
  'abi/INotary.json': 'c31f45cb59a7d541c460321f2c713ad76918831100381ab48d349cf396d8f594',
  'abi/IOCCErrors.json': 'eb1c4d924ec8f772e33b136a3b0b14bee9d4c0383182605e299e1cbe0b63a208',
  'abi/OpenZeppelinInherited.json':
    'f1ffa44ff0d0230ee062f03dc83be6b001cd2a0e82f4691caa690333775bf654',
  'addresses/10200.json': '67e54c5fed432a085364bff67cd8ec47467739454076996125c3bc5a5bad78fa',
  'addresses/84532.json': 'aebaa7eb4d2ad86101fbaefd27ad980fa0a48812755c7554501bbe7eccbbdba0',
};
