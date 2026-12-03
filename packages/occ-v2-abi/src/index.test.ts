// M1-3f (D-83; AUDIT-FABLE-OCC19-1 M-1, L-1): the client-safe ABI subset and the address bundle.
// The exported interfaces carry admin, upgrade and module-only functions untagged; this package tags
// every function and the client ABIs hold only the `client` ones, so tool code cannot call an admin
// function by accident. Gated on chain anyway (05 §5); this is defence in depth, not a boundary.
import { describe, expect, it } from 'vitest';
import {
  DEPLOYMENT_CHAIN_IDS,
  FEE_VAULT_FUNCTION_TAGS,
  FUNCTION_TAGS,
  NOTARY_FUNCTION_TAGS,
  OCC_V2_RELEASE,
  OPEN_ZEPPELIN_FUNCTION_TAGS,
  deploymentFileText,
  deployments,
  getDeployment,
  occErrorsAbi,
  occFeeVaultAbi,
  occFeeVaultClientAbi,
  occFeeVaultRelayAbi,
  occManagedAbi,
  occNotaryAbi,
  occNotaryClientAbi,
  openZeppelinInheritedAbi,
  packageName,
} from './index.js';

type Item = { readonly type: string; readonly name?: string };
const functionNames = (abi: readonly Item[]) =>
  abi.filter((item) => item.type === 'function').map((item) => item.name ?? '');
const namesOf = (abi: readonly Item[], type: string) =>
  abi
    .filter((item) => item.type === type)
    .map((item) => item.name ?? '')
    .sort();

/** Functions no client may call: governance, upgrades, the vault's module path, maintenance. */
const NEVER_CLIENT = [
  'pause',
  'unpause',
  'upgradeToAndCall',
  'freezeUpgrades',
  'setProtocolFee',
  'raiseProtocolFeeCap',
  'lowerProtocolFeeCap',
  'setIntegratorFeeCapMultiple',
  'setAppActive',
  'setFeeTokenAllowed',
  'setMinGaslessDeposit',
  'setTreasury',
  'registerModule',
  'removeModule',
  'charge',
  'depositFromModule',
  'sweep',
  'multicall',
];

describe('@4thtech-io/occ-v2-abi', () => {
  it('exports its package name and the release it was imported from', () => {
    expect(packageName).toBe('@4thtech-io/occ-v2-abi');
    expect(OCC_V2_RELEASE).toEqual({
      repository: '4thtech/occ-v2-contracts',
      // TODO(campaign-2): v0.1.0-testnet.5, its tag commit and manifest SHA-256 after the re-import.
      tag: 'unreleased',
      sourceCommit: '4e2033ff593f6b3da03a13229f30900ecacd12dc',
      manifestSha256: '08ff45cd298efa8b6366acd27d6888ce3c87cfaa4ca059f8789c702542be1a8d',
      compiler: '0.8.37+commit.f401782d',
    });
  });

  it('tags every function of the Notary and the vault exactly once', () => {
    expect(Object.keys(NOTARY_FUNCTION_TAGS).sort()).toEqual(
      [...new Set(functionNames(occNotaryAbi))].sort(),
    );
    expect(Object.keys(FEE_VAULT_FUNCTION_TAGS).sort()).toEqual(
      [...new Set(functionNames(occFeeVaultAbi))].sort(),
    );
    expect(Object.keys(OPEN_ZEPPELIN_FUNCTION_TAGS).sort()).toEqual(
      [...new Set(functionNames(openZeppelinInheritedAbi))].sort(),
    );
    expect(FUNCTION_TAGS).toEqual({
      Notary: NOTARY_FUNCTION_TAGS,
      FeeVault: FEE_VAULT_FUNCTION_TAGS,
      OpenZeppelinInherited: OPEN_ZEPPELIN_FUNCTION_TAGS,
    });
    // Campaign-2 names (the rewritten contracts).
    expect(NOTARY_FUNCTION_TAGS).toMatchObject({ notarizeAndPay: 'client', feeVault: 'client' });
    expect(FEE_VAULT_FUNCTION_TAGS).toMatchObject({
      minGaslessDeposit: 'client',
      accruedIntegratorFees: 'client',
      accruedProtocolFees: 'client',
      protocolFeeCap: 'client',
      pendingIntegrator: 'client',
      proposeIntegrator: 'integrator',
      acceptIntegrator: 'integrator',
      withdrawIntegratorFees: 'integrator',
    });
    expect(OPEN_ZEPPELIN_FUNCTION_TAGS).toEqual({
      eip712Domain: 'client',
      multicall: 'unused',
      paused: 'client',
      upgradeToAndCall: 'upgrade',
    });
  });

  it('keeps admin, upgrade, module and maintenance functions out of the client ABIs', () => {
    for (const abi of [occNotaryClientAbi, occFeeVaultClientAbi]) {
      const names = functionNames(abi);
      for (const name of NEVER_CLIENT) expect(names).not.toContain(name);
    }
    for (const tags of [NOTARY_FUNCTION_TAGS, FEE_VAULT_FUNCTION_TAGS]) {
      for (const [name, tag] of Object.entries(tags)) {
        if (NEVER_CLIENT.includes(name)) expect(tag).not.toBe('client');
      }
    }
  });

  it('holds exactly the client-tagged functions, in ABI order, then the inherited client views', () => {
    const clientOf = (tags: Record<string, string>) =>
      Object.entries(tags)
        .filter(([, tag]) => tag === 'client')
        .map(([name]) => name);
    const inherited = functionNames(openZeppelinInheritedAbi).filter((name) =>
      clientOf(OPEN_ZEPPELIN_FUNCTION_TAGS).includes(name),
    );
    expect(inherited).toEqual(['eip712Domain', 'paused']);
    expect(functionNames(occNotaryClientAbi)).toEqual([
      ...functionNames(occNotaryAbi).filter((name) =>
        clientOf(NOTARY_FUNCTION_TAGS).includes(name),
      ),
      ...inherited,
    ]);
    expect(functionNames(occFeeVaultClientAbi)).toEqual([
      ...functionNames(occFeeVaultAbi).filter((name) =>
        clientOf(FEE_VAULT_FUNCTION_TAGS).includes(name),
      ),
      ...inherited,
    ]);
    expect(functionNames(occNotaryClientAbi)).toEqual(
      expect.arrayContaining(['notarize', 'notarizeBatch', 'acknowledge', 'getRecord']),
    );
    expect(functionNames(occFeeVaultClientAbi)).toEqual(
      expect.arrayContaining(['deposit', 'depositFor', 'withdraw', 'creditsOf', 'quote']),
    );
  });

  it('tags depositWithAuthorization relay-only: in the relay ABI, never in the client ABI (D-89)', () => {
    expect(FEE_VAULT_FUNCTION_TAGS.depositWithAuthorization).toBe('relay');
    expect(Object.values(FEE_VAULT_FUNCTION_TAGS)).not.toContain('pending');
    expect(functionNames(occFeeVaultClientAbi)).not.toContain('depositWithAuthorization');
    // The submitter's relay ABI: exactly the relay-tagged function, plus every event and error.
    expect(functionNames(occFeeVaultRelayAbi)).toEqual(['depositWithAuthorization']);
    for (const name of NEVER_CLIENT) expect(functionNames(occFeeVaultRelayAbi)).not.toContain(name);
    for (const type of ['event', 'error']) {
      expect(namesOf(occFeeVaultRelayAbi, type)).toEqual(
        [
          ...new Set([
            ...namesOf(occFeeVaultAbi, type),
            ...namesOf(openZeppelinInheritedAbi, type),
          ]),
        ].sort(),
      );
    }
    expect(Object.isFrozen(occFeeVaultRelayAbi)).toBe(true);
  });

  it('enables the gasless top-up on Base Sepolia only (v0.1.0-testnet.4, M1-3c)', () => {
    expect(getDeployment(84532)?.capabilities.depositWithAuthorization).toBe(true);
    expect(getDeployment(84532)?.feeTokens.map((t) => [t.symbol, t.eip3009])).toEqual([
      ['USDC', true],
    ]);
    expect(getDeployment(10200)?.capabilities.depositWithAuthorization).toBe(false);
    for (const token of getDeployment(10200)?.feeTokens ?? []) expect(token.eip3009).toBe(false);
  });

  it('keeps every event and error, including the inherited OpenZeppelin ones, for decoding', () => {
    for (const [client, full] of [
      [occNotaryClientAbi, occNotaryAbi],
      [occFeeVaultClientAbi, occFeeVaultAbi],
    ] as const) {
      for (const type of ['event', 'error']) {
        expect(namesOf(client, type)).toEqual(
          [...new Set([...namesOf(full, type), ...namesOf(openZeppelinInheritedAbi, type)])].sort(),
        );
      }
    }
    expect(namesOf(occErrorsAbi, 'error')).toEqual(namesOf(occNotaryAbi, 'error'));
    expect(namesOf(occManagedAbi, 'function')).toEqual(['pause', 'unpause']);
  });

  it('carries the G-4 skip events (05 §6)', () => {
    expect(namesOf(occNotaryClientAbi, 'event')).toEqual(
      expect.arrayContaining(['RecordSkipped', 'ReceiptSkipped']),
    );
  });

  // The addresses themselves are checked by hash, not spelled out here: the chain test rebuilds the
  // release's addresses/84532.json bytes from them and compares the manifest's SHA-256, so no
  // address literal is needed in a test (the secret scan must stay clean, without allowlists).
  it('has deployments for Gnosis Chiado (10200) and Base Sepolia (84532) only, marked testnet', () => {
    expect([...DEPLOYMENT_CHAIN_IDS].sort((a, b) => a - b)).toEqual([10200, 84532]);
    expect(Object.keys(deployments).sort()).toEqual(['10200', '84532']);
    const base = getDeployment(84532);
    expect(base).toMatchObject({
      chainId: 84532,
      chainKey: 'base-sepolia',
      name: 'Base Sepolia',
      testnet: true,
      schemaVersion: 1,
      capabilities: { depositWithAuthorization: true },
    });
    const evm = /^0x[0-9a-fA-F]{40}$/;
    expect(Object.keys(base?.contracts ?? {}).sort()).toEqual([
      'AccessManager',
      'FeeVault',
      'Notary',
    ]);
    for (const value of Object.values(base?.contracts ?? {})) expect(value).toMatch(evm);
    expect(new Set(Object.values(base?.contracts ?? {})).size).toBe(3);
    expect(base?.feeTokens).toHaveLength(1);
    expect(base?.feeTokens[0]).toMatchObject({
      decimals: 6,
      eip3009: true,
      native: false,
      symbol: 'USDC',
    });
    expect(base?.feeTokens[0]?.address).toMatch(evm);
  });

  it('describes Gnosis Chiado: same contract addresses as Base Sepolia, native fee asset', () => {
    const chiado = getDeployment(10200);
    const base = getDeployment(84532);
    expect(chiado).toMatchObject({
      chainId: 10200,
      chainKey: 'gnosis-chiado',
      name: 'Gnosis Chiado',
      testnet: true,
      // TODO(campaign-2): the campaign-2 deployment day and block from the v0.1.0-testnet.5 import.
      deployedOn: '2026-10-19',
      deployBlock: 23594957,
    });
    expect(chiado?.contracts).toEqual(base?.contracts);
    expect(chiado?.feeTokens).toHaveLength(1);
    expect(chiado?.feeTokens[0]).toMatchObject({ decimals: 18, native: true, symbol: 'NATIVE' });
  });

  it('renders the deployment as the exporter writes it: sorted keys, two-space indent, final newline', () => {
    const text = deploymentFileText(84532) ?? '';
    expect(text.endsWith('}\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(getDeployment(84532));
    const sorted = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(sorted)
        : value !== null && typeof value === 'object'
          ? Object.fromEntries(
              Object.keys(value)
                .sort()
                .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
            )
          : value;
    expect(text).toBe(`${JSON.stringify(sorted(JSON.parse(text)), null, 2)}\n`);
    // TODO(campaign-2): "campaign-2" once v0.1.0-testnet.5 is imported.
    expect(text.split('\n')[1]).toBe('  "campaign": "campaign-1",');
    expect(deploymentFileText(1)).toBeUndefined();
  });

  it('returns no deployment for any other chain ID', () => {
    for (const id of [1, 8453, 100, 31337, 0, -1, 84532.5]) {
      expect(getDeployment(id)).toBeUndefined();
    }
  });

  it('freezes what it exports', () => {
    expect(Object.isFrozen(deployments)).toBe(true);
    expect(Object.isFrozen(getDeployment(84532))).toBe(true);
    expect(Object.isFrozen(occNotaryClientAbi)).toBe(true);
    expect(Object.isFrozen(NOTARY_FUNCTION_TAGS)).toBe(true);
  });
});
