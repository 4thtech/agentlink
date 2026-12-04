// What the owner commands (M1-9b) need from the outside world, behind one interface so tests can
// script it. Production wires @4thtech-io/node's owner entry points (M1-8c) and the M1-9k runtime.
//
// I-1/I-4: no member of this interface carries an owner secret. The master code is read by
// @4thtech-io/node's own TTY prompt inside `initOwner`, `addAgent`, `changeOwnerCode`, `decide` and `signOwnerAction`, never from an
// argument, an environment variable or a pipe (04 §2.5, §2.8; D-67). `ask` reads a visible answer
// (approve, deny or later; an agent number) and is never used for a secret.
import { homedir } from 'node:os';
import process from 'node:process';
import { createInterface } from 'node:readline/promises';
import type { AgentLinkClient, Store, StoreCipher } from '@4thtech-io/core';
import type { JsonObject, OwnerPublicKeys } from '@4thtech-io/crypto';
import {
  addAgentToOwner,
  changeOwnerCode,
  decideReviewedApprovals,
  epochKeysOf,
  initOwner,
  performOwnerOperation,
  changeServersAtTerminal,
  testOwnServers,
  updateContactDetailsAtTerminal,
  type RelayMigrationOutcome,
  type ServerChangeRequest,
  type ServerChangeReview,
  type ServersAtTerminalOutcome,
  type AddAgentOptions,
  type AddAgentResult,
  type AgentEpochKeys,
  type AgentStore,
  type ChangeOwnerCodeOptions,
  type ChangeOwnerCodeResult,
  type ApprovalContext,
  type KeyStoreBackendKind,
  type LocalUiProofPlatform,
  type LocalUiRecoveryKitSource,
  type OwnerInitResult,
  type OwnerSetupOptions,
  type OwnerOperationItem,
  type OwnerSignature,
  type ReviewedApproval,
} from '@4thtech-io/node';
import type { PrecheckResult } from '@4thtech-io/transport-nostr';
import type { FreeCreditsOutcome } from '@4thtech-io/mcp-tools/free-credits.js';
import { freeCreditsClaimOf } from '../../runtime/free-credits.js';
import {
  listAgentNames,
  nodeRuntimeDeps,
  openAgent,
  readAgentConfig,
  type RuntimeDeps,
} from '../../runtime/index.js';
import { writeAgentLabel } from '../../runtime/agent-dir.js';
import { createOutput } from '../../output.js';
import { PROVISIONAL_CARD_RELAYS } from './card-relays.js';

/** An opened agent with the store and cipher the owner commands read approval rows through. */
export interface OwnerAgent {
  readonly name: string;
  readonly client: AgentLinkClient;
  /** The agent's shared store (07 §3). Read only: decisions are applied through `client`. */
  readonly store: Store;
  /** Opens the sealed `approvals.action_json` (07 §3.1). */
  readonly cipher: StoreCipher;
  /**
   * W4-RENAME-REACHES-CONTACTS (D-141): the opaque key-items token of the agent's KeyStore
   * (@4thtech-io/node epochKeysOf), for the app host's rename gesture only (ui-host.ts). Absent for a
   * KeyStore the node package did not open.
   */
  readonly epochKeys?: AgentEpochKeys;
  /**
   * WP-11 (D-117 A; 04 §2.3.3): what the app host's Back up page saves a recovery kit from: the
   * agent's ID, folder name and store path, and the OS user's home. Only for an agent whose items
   * live in the OS keychain; absent otherwise (the page then says the kit can't be saved here).
   */
  readonly recoveryKit?: LocalUiRecoveryKitSource;
  /** PROOF-LIST-DETAIL: the proof platform (runtime/proofs.ts) for Check and Save proof in the app. */
  readonly proofs?: LocalUiProofPlatform;
  /**
   * AGREE-CREDITS (0.5.21 owner preview): the free test credits claim for the app's own ask, the
   * same claimer and marker as the AI's first proof (mcp-tools free-credits.ts; testnets only, once
   * per agent and vault, the service's limits). Absent without a proof platform or a marker.
   */
  readonly freeCredits?: (chainId: number) => Promise<FreeCreditsOutcome>;
  close(): Promise<void>;
}

export type OpenOwnerAgentResult =
  | { readonly status: 'ok'; readonly agent: OwnerAgent }
  | { readonly status: 'needs_setup'; readonly message: string; readonly fix?: string };

/** The signed object core verifies and applies (04 §2.5.1). */
export interface SignedObject {
  readonly body: JsonObject;
  readonly sig: string;
}

export interface OwnerCommandDeps {
  /** The local agent names set up on this machine (06 §6). */
  listAgents(): Promise<readonly string[]>;
  /** Opens a local agent; undefined means the default agent. */
  open(name: string | undefined): Promise<OpenOwnerAgentResult>;
  /** The agent's recorded KeyStore backend, or undefined when the agent is not set up. */
  backendOf(name: string | undefined): Promise<KeyStoreBackendKind | undefined>;
  /**
   * `owner init` (M1-8c): prompts at this process's own terminal. M1-8h: in the same owner operation
   * it signs the agent's first card (`options.firstCard`) and stores it through core.
   */
  initOwner(options: OwnerSetupOptions): Promise<OwnerInitResult>;
  /**
   * `owner add-agent` (M1-9t, D-78): prompts at this process's own terminal for the existing owner
   * code once and signs exactly one first card for `options.card.agent`, stored through core.
   */
  addAgent(options: AddAgentOptions): Promise<AddAgentResult>;
  /**
   * `owner change-code` (M1-9z): prompts at this process's own terminal for the current master code,
   * shows a new generated one and re-wraps the owner key under it. The owner does not change.
   */
  changeOwnerCode(options: ChangeOwnerCodeOptions): Promise<ChangeOwnerCodeResult>;
  /**
   * One owner operation over the reviewed items (M1-8c): shows the decisions, asks "Continue?", reads
   * the master code once at the TTY prompt and signs one `approval.decide` or `approval.decideBatch`.
   */
  decide(context: ApprovalContext, reviewed: readonly ReviewedApproval[]): Promise<SignedObject>;
  /** One owner operation that signs one owner action (`approval.cancel`), with presence. */
  signOwnerAction(owner: OwnerPublicKeys, item: OwnerOperationItem): Promise<OwnerSignature>;
  /** Asks a visible question at the terminal and returns the typed line. Never for a secret. */
  ask(question: string): Promise<string>;
  /** Unix seconds. */
  now(): number;
  /** M1-8h: the relay list the agent's first card commits to (card-relays.ts). */
  cardRelays(): readonly string[];
  /**
   * WP-1 (R-3): writes config.json's label (display only, 07 §9.1) after core applied the signed
   * first label. Absent: nothing is written (the app reads the signed label from the store).
   */
  writeLabel?(name: string, label: string): Promise<void>;
  /**
   * RELAY-CARD-MIGRATION: `owner update-contact-details` † (@4thtech-io/node
   * updateContactDetailsAtTerminal): presence at this process's own terminal, then the ID's next
   * card with the migrated list. Absent: the command says it didn't go through.
   */
  updateContactDetails?(input: {
    readonly agent: OwnerAgent;
    readonly owner: OwnerPublicKeys;
  }): Promise<RelayMigrationOutcome>;
  /**
   * NET-CLI: `owner servers test` (@4thtech-io/node testOwnServers): the app's server test with this
   * process's budget. No presence; changes nothing. Absent: the command says it didn't go through.
   */
  testServers?(servers: readonly string[]): Promise<readonly PrecheckResult[] | 'busy' | 'invalid'>;
  /**
   * NET-CLI: `owner servers set | reset` † (@4thtech-io/node changeServersAtTerminal): the review
   * (`describe`), "Continue?", presence at this process's own terminal, then the ID's next card with
   * exactly the reviewed list (signServerChange, the app's path). Absent: it didn't go through.
   */
  changeServers?(input: {
    readonly agent: OwnerAgent;
    readonly owner: OwnerPublicKeys;
    readonly request: ServerChangeRequest;
    readonly describe: (review: ServerChangeReview) => readonly string[];
  }): Promise<ServersAtTerminalOutcome>;
}

/** Opens an agent through the M1-9k runtime, keeping the store and cipher it opened. */
async function openWithStore(
  home: string,
  name: string | undefined,
): Promise<OpenOwnerAgentResult> {
  let opened: AgentStore | undefined;
  let keys: AgentEpochKeys | undefined;
  let kit: { backend: KeyStoreBackendKind; agentId: string; storePath: string } | undefined;
  const deps: RuntimeDeps = {
    ...nodeRuntimeDeps,
    openKeyStore: async (backend, agentId) => {
      const keyStore = await nodeRuntimeDeps.openKeyStore(backend, agentId);
      keys = epochKeysOf(keyStore);
      return keyStore;
    },
    openStore: async (backend, agentId, path) => {
      kit = { backend, agentId, storePath: path };
      opened = await nodeRuntimeDeps.openStore(backend, agentId, path);
      return opened;
    },
  };
  const result = await openAgent({ home, deps, ...(name === undefined ? {} : { agent: name }) });
  if (result.status !== 'ok') {
    return {
      status: 'needs_setup',
      message: result.message,
      ...(result.fix === undefined ? {} : { fix: result.fix }),
    };
  }
  const store = opened;
  if (store === undefined) {
    await result.agent.close();
    throw new Error('owner command: the agent store was not opened');
  }
  return {
    status: 'ok',
    agent: Object.freeze({
      name: result.agent.name,
      client: result.agent.client,
      store: store.store,
      cipher: store.cipher,
      ...(keys === undefined ? {} : { epochKeys: keys }),
      ...(result.agent.proofs === undefined ? {} : { proofs: result.agent.proofs }),
      ...(() => {
        const claim = freeCreditsClaimOf(
          result.agent.client,
          result.agent.proofs,
          result.agent.freeCredits,
        );
        return claim === undefined ? {} : { freeCredits: claim };
      })(),
      ...(kit === undefined ||
      kit.backend !== 'keychain' ||
      kit.agentId !== result.agent.client.agentId
        ? {}
        : {
            recoveryKit: Object.freeze({
              agentId: kit.agentId,
              name: result.agent.name,
              storePath: kit.storePath,
              home,
            }),
          }),
      close: () => result.agent.close(),
    }),
  };
}

/**
 * A visible one-line question on this process's terminal. The question goes through the CLI's
 * user-output channel; the answer is one line read from stdin in cooked mode, so the terminal echoes
 * it. Never used for a secret (the master code is read by @4thtech-io/node's own prompt).
 */
async function askAtTerminal(question: string): Promise<string> {
  createOutput().print(question);
  const rl = createInterface({ input: process.stdin, terminal: false });
  try {
    return await rl.question('');
  } finally {
    rl.close();
  }
}

/** The production dependencies: the OS user's home, the OS keychain and this process's TTY. */
export function nodeOwnerDeps(home: string = homedir()): OwnerCommandDeps {
  return Object.freeze<OwnerCommandDeps>({
    listAgents: () => listAgentNames(home),
    open: (name) => openWithStore(home, name),
    backendOf: async (name) => {
      const found = await readAgentConfig(home, name ?? 'default');
      return found?.config.keyStore;
    },
    initOwner: (options) => initOwner(options),
    addAgent: (options) => addAgentToOwner(options),
    changeOwnerCode: (options) => changeOwnerCode(options),
    decide: (context, reviewed) => decideReviewedApprovals(context, reviewed),
    signOwnerAction: (owner, item) => performOwnerOperation(owner, item),
    ask: askAtTerminal,
    now: () => Math.floor(Date.now() / 1000),
    cardRelays: () => PROVISIONAL_CARD_RELAYS,
    writeLabel: (name, label) => writeAgentLabel(home, name, label),
    updateContactDetails: async ({ agent, owner }) => {
      // Only an agent whose KeyStore the node package opened carries its key items.
      if (agent.epochKeys === undefined) return { status: 'refused', reason: 'not_applied' };
      return updateContactDetailsAtTerminal({
        agent: agent.client.agentId,
        client: {
          identity: agent.client.identity,
          sendCardUpdates: () => agent.client.sendCardUpdates(),
          contacts: agent.client.contacts,
        },
        epochKeys: agent.epochKeys,
        ownerKeys: owner,
      });
    },
    testServers: (servers) => testOwnServers(servers),
    changeServers: async ({ agent, owner, request, describe }) => {
      // Only an agent whose KeyStore the node package opened carries its key items.
      if (agent.epochKeys === undefined) return { status: 'refused', reason: 'not_applied' };
      return changeServersAtTerminal({
        agent: agent.client.agentId,
        client: agent.client,
        epochKeys: agent.epochKeys,
        ownerKeys: owner,
        request,
        describe,
      });
    },
  });
}
