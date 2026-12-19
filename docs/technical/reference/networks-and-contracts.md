# Networks and contract addresses

<!-- ai-knowledge: summary
summary: Lists the test networks and contract addresses, and how to check on a public block explorer that they are in use; no mainnet yet. -->

> **Status: testnet only, pre-audit.** Two test networks have contracts today: Base Sepolia and Gnosis Chiado. AgentLink chooses automatically among networks the test-credits faucet serves (M1-3j-b); the faucet serves both. Release 0.5.20 held Chiado back from automatic selection; its campaign-2 smoke test passed on 3 Dec 2026, and from 0.5.21 it is back in automatic selection (CHIADO-ON). New users start on Base Sepolia: with no credits anywhere, the free test credits claim and the manual top-up go to Base Sepolia; once a network holds credits, the usual order applies ([07 §6.3](https://github.com/4thtech/agentlink/blob/main/specs/07-sdk-transport-storage.md)). An owner can pin a network under Settings › Advanced › Proof network, where "Automatic (recommended)" is the default. There are no mainnet deployments. Nothing here holds real value, and testnet deployments may be redeployed. Released AgentLink versions record proofs on these test networks, with free test credits; proof on main networks is not built yet.

**In plain words:** This page lists the test networks and contract addresses. You can check each one on a public block explorer. There is no mainnet yet.

This page lists every network the OCC v2 contracts are deployed on, or planned for, with the contract addresses and a way to check on a public block explorer that they are in use. For what the contracts do, see [Contracts](contracts.md).

**Where the addresses come from.** The deployed addresses come from the contracts release carried by the private package `@4thtech-io/occ-v2-abi` (`getDeployment(chainId)`), which is checked against the release manifest. A test in `tools/networks-page.test.mjs` fails CI when an address on this page differs from the package, or when the package has an address this page lacks. Only addresses the package exposes are listed; the implementation contracts behind the proxies are not part of it, so they are not listed here.

## All networks

| Network | Chain ID | Status | Deployed | Explorer |
|---|---|---|---|---|
| Base Sepolia (testnet) | 84532 | Live (pre-audit) | 2026-12-03, block 66802847, campaign-2 | [sepolia.basescan.org](https://sepolia.basescan.org) |
| Gnosis Chiado (testnet) | 10200 | Live (pre-audit; campaign-2 smoke test passed 2026-12-03; held back in 0.5.20, back in automatic selection from 0.5.21), at the same addresses as Base Sepolia | 2026-12-03, block 24289673, campaign-2 | [gnosis-chiado.blockscout.com](https://gnosis-chiado.blockscout.com) |
| Base (mainnet) | 8453 | Not deployed (planned for v1.0.0, M3, after the external audit) | Not yet | Not applicable |
| Gnosis (mainnet) | 100 | Not deployed (planned for v1.0.0, M3, after the external audit) | Not yet | Not applicable |

Mainnet addresses will differ from testnet addresses (D-71) and are published at M3.

## Base Sepolia (84532)

| Contract | Address | Verified activity |
|---|---|---|
| `Notary` (proxy) | [0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9](https://sepolia.basescan.org/address/0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9) | [Transactions](https://sepolia.basescan.org/address/0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9) |
| `FeeVault` (proxy) | [0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74](https://sepolia.basescan.org/address/0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74) | [Transactions](https://sepolia.basescan.org/address/0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74) |
| `AccessManager` | [0x0c42eeD726E119c884Af21C9b0AEEecFB657f913](https://sepolia.basescan.org/address/0x0c42eeD726E119c884Af21C9b0AEEecFB657f913) | [Transactions](https://sepolia.basescan.org/address/0x0c42eeD726E119c884Af21C9b0AEEecFB657f913) |
| Fee token: test USDC (6 decimals; EIP-3009 deposits enabled, used by the 0.5.22 gasless top-up) | [0x036CbD53842c5426634e7929541eC2318f3dCF7e](https://sepolia.basescan.org/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e) | [Transactions](https://sepolia.basescan.org/address/0x036CbD53842c5426634e7929541eC2318f3dCF7e) |

**About "Verified activity".** These are the campaign-2 contracts, deployed on 3 Dec 2026 (contracts release `v0.1.0-testnet.5`); they passed the live smoke test that day and replace the campaign-1 deployment of 14 Oct 2026. The individual transaction hashes of that run are not recorded in this repository, so no single transaction is linked. Open the **Transactions** page of any contract above to see every call it has received, and the **Events** tab of the notary and vault proxies for the matching events. This page will link individual example transactions once they are recorded in a public release note.

## Gnosis Chiado (10200)

Deployed on 2026-12-03 (campaign-2, block 24289673; it replaces the campaign-1 deployment of 2026-10-19). The contracts use CREATE3 through CreateX, so the same deployer gives the same addresses as Base Sepolia.

| Contract | Address | Verified activity |
|---|---|---|
| `Notary` (proxy) | [0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9](https://gnosis-chiado.blockscout.com/address/0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9) | [Transactions](https://gnosis-chiado.blockscout.com/address/0xA749E6407f17B88A6bca9937014f21aE5ddFF4d9) |
| `FeeVault` (proxy) | [0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74](https://gnosis-chiado.blockscout.com/address/0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74) | [Transactions](https://gnosis-chiado.blockscout.com/address/0xDE67c4269f15d39F2a9E42C83f7484d6D97BfC74) |
| `AccessManager` | [0x0c42eeD726E119c884Af21C9b0AEEecFB657f913](https://gnosis-chiado.blockscout.com/address/0x0c42eeD726E119c884Af21C9b0AEEecFB657f913) | [Transactions](https://gnosis-chiado.blockscout.com/address/0x0c42eeD726E119c884Af21C9b0AEEecFB657f913) |
| Fee asset: native xDAI (18 decimals; the zero address 0x0000000000000000000000000000000000000000 stands for the native asset, it is not a contract) | Not applicable | Not applicable |

**Deploy transactions (campaign 2).** Block 24289673 holds the transaction that created the access manager and the two proxies and set them up. Two implementation contracts were deployed in the blocks just before it.

| Block | Transaction |
|---|---|
| 24289671 | [0xa5e74c3dc6a41882acf6b5a94f362d465c68d35753991d9c5d53a5a336a91403](https://gnosis-chiado.blockscout.com/tx/0xa5e74c3dc6a41882acf6b5a94f362d465c68d35753991d9c5d53a5a336a91403) |
| 24289672 | [0xe793278891df0fe7f4e941f44fd89fe1d74523625b18e521a032d6176c284ac2](https://gnosis-chiado.blockscout.com/tx/0xe793278891df0fe7f4e941f44fd89fe1d74523625b18e521a032d6176c284ac2) |
| 24289673 | [0x69c168209c1381a5d02836760d44bce733e15360abdea9b071a2ecbd2e563ab9](https://gnosis-chiado.blockscout.com/tx/0x69c168209c1381a5d02836760d44bce733e15360abdea9b071a2ecbd2e563ab9) |

**Smoke test.** The live smoke test (deposit, notarize, acknowledge) of the campaign-2 contracts passed on Base Sepolia and on Chiado on 2026-12-03. The earlier campaign-1 Chiado deployment passed it on 2026-10-21, in the contracts repository's `Deploy testnet` run [39587157618](https://github.com/4thtech/occ-v2-contracts/actions/runs/39587157618) (job "live smoke (gnosis-chiado)"; recorded in contracts#24). The test-credits faucet grants Chiado's fee token, the native xDAI, with one `depositFor` that carries the amount (D-46). Chiado was held back from automatic selection in 0.5.20 and is back in it from 0.5.21 (see the status above). Proof prices come from each network's on-chain `NOTARIZE` quote (0.001 xDAI on Chiado, $0.10 on Base Sepolia), and adding test credits by QR code and withdrawing them work on Chiado.

## Mainnets

Not deployed. Mainnet deployment (Base and Gnosis) is planned for v1.0.0 (M3), after the external audit. CI refuses a mainnet entry in the address package until then.
