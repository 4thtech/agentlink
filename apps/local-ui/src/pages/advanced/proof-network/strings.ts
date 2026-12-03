// Under the hood › Proof network copy (NET-PICK; 11 §5.1, D-160 (12)). No "wallet", "gas", "seed
// phrase" or "transaction"; the networks are named by their friendly names.
import type { NetworkChoice } from './data.js';

export const PROOF_NETWORK_STRINGS = {
  title: 'Proof network',
  intro:
    'Proofs are recorded on a public test network. AgentLink picks the right one for you. Choose one only if you have a reason to.',
  groupLabel: 'Proof network',
  options: {
    auto: 'Automatic (recommended)',
    'base-sepolia': 'Base test network',
    'gnosis-chiado': 'Gnosis test network',
  } satisfies Record<NetworkChoice, string>,
  // Wave C audit C2: a stored value this build does not offer. Shown only, never a choice to save.
  custom: 'Custom',
  customHint: 'A network this version does not offer is set. Choose Automatic to reset it.',
  autoHint: 'AgentLink uses the network your credits are on.',
  loading: 'Getting this ready…',
  unavailable: "AgentLink didn't answer. Check that your AI app is open, then reload.",
  sheetTitle: 'Change the proof network?',
  // A preference (Wave C audit C2): AgentLink still falls back to a network with credits.
  sheetBody: (to: string): string =>
    `New proofs prefer: ${to}. Proofs already recorded stay where they are.`,
  statement: 'Change the proof network.',
  withSensor: (sensor: string): string => `Save with ${sensor}`,
  withCode: 'Save with your master code',
  notUsed: 'That did not go through. Nothing was saved.',
  close: 'Close',
  saved: 'Saved. New proofs prefer this network.',
  stale: 'Your rules changed in the meantime. Close this and try again.',
  failed: "That didn't save. Nothing changed.",
} as const;
