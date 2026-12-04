// The fee vault's relay ABI for the gasless top-up (M3-4b-t-0, M3-4b-t-T4-e; 05 §2.5; D-89):
// `depositWithAuthorization` only, tagged `relay` in the pinned contracts release. Only this Worker
// sends it; the client ABI of @4thtech-io/chain never carries it. `createDepositRelayChain` checks
// it again (`checkRelayAbi`) before any relay is built.
import { occFeeVaultRelayAbi } from '@4thtech-io/occ-v2-abi';

export const DEPOSIT_RELAY_ABI: unknown = occFeeVaultRelayAbi;
