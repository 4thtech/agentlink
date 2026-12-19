// M1-11s-b: what every local UI API handler gets (08 §1; D-118; I-4).
//
// One `LocalUiContext` per approval server, shared by every route. It holds read access to the
// agent's core (a read-only client view, LocalUiReadClient), the owner the agent card names, and core's
// `ownerActions.apply`, which verifies an owner signature before anything changes (I-4). There is
// no signing here: an owner operation is reached only through the per-request
// `LocalUiOwnerOperation` that the central presence gate hands to a `presence: true` route
// (route-types.ts). Policy is read and changed the same way (read through the client, changed by a
// signed `policy.set` applied by core).
import type { LocalUiBackupDesk } from '../kit-record.js';
import type { LiveAgentState, LiveAppRecord } from './live-status.js';
import type { LocalUiPeopleAllDesk } from './api/people-all.js';
import type { LocalUiStorageDesk } from './api/storage.js';
import type { LocalUiHistorySession } from './history-desk.js';
import type { LocalUiAppUpdateDesk } from './api/app-update.js';
import {
  CoreError,
  acceptInviteAction,
  decodeInviteLink,
  evaluate,
  appContactName,
  type AcceptInviteAction,
  type ConnectingContact,
  type CreatedInvite,
  type OpenInvite,
  type UsedInvite,
  type PendingContact,
  type PolicyDecision,
} from '@4thtech-io/core';
import type {
  ActivityEntry,
  AgentLinkClient,
  AskState,
  ProposeOptions,
  ProposeTermsInput,
  ProposeTermsResult,
  RespondOptions,
  RespondToTermsInput,
  RespondToTermsResult,
  ContactView,
  Conversation,
  CreditsMoveResult,
  CreditsView,
  RelayMigration,
  EffectivePolicy,
  ExchangeTimes,
  FlowEvents,
  LeavingServer,
  MessageBox,
  MessageItem,
  OwnerActionOutcome,
  OwnerSafetyCode,
  Page,
  PageQuery,
  PolicyEditOptions,
  HistoryRetentionPreview,
  LabelReading,
  RenameAllowance,
  SendState,
  PauseReading,
  PreparedOwnerAction,
  SaveReceivedFileResult,
  PreparedPolicyEdit,
  ProofListItem,
  PreviewSource,
  ReceivedFileItem,
  ResolvedFolders,
  SentFileItem,
  TopUpView,
} from '@4thtech-io/core';
import type { JsonObject, JsonValue } from '@4thtech-io/crypto';
import type { PreviewReadLimits, PreviewReadOutcome } from './read-preview.js';
import type { ApprovalContext } from '../owner-approval.js';
import type { AgentEpochKeys } from '../key-epoch.js';
import type { FirstAgentCard } from '../owner-first-card.js';
import type { LocalUiDataFolder, LocalUiHealthBody, LocalUiHealthSource } from './api/health.js';
import type { LocalUiNetworkBody } from './api/network.js';
import type { LocalUiInviteDesk } from './route-types.js';
import type { JoinDesk } from './join-desk.js';
import type { LocalUiSettingsDesk } from './api/ui-settings.js';
import type { LocalUiNotificationsDesk } from './api/notifications.js';

/**
 * The local UI's built files (apps/local-ui, D-118), in memory, from the caller (the CLI embeds
 * them in its bundle). Keys are `index.html` or `assets/<name>`, `<name>` being one file name with a
 * known extension; anything else fails the server start. Nothing is read from disk.
 */
export interface LocalUiAssets {
  readonly files: ReadonlyMap<string, Uint8Array>;
}

/** What the caller wires into the local UI (approval-server.ts `ApprovalServerOptions.localUi`). */
export interface LocalUiOptions {
  /** The app's files; absent or empty: the app pages answer 404 (the approval page still works). */
  readonly assets?: LocalUiAssets;
  /** The agent's core client; absent when the agent is not set up. */
  readonly client?: AgentLinkClient;
  /**
   * M1-11s-c: owner setup on the first-run page (D-120 (1)), for a keychain agent that has no owner
   * yet: the agent whose first card the setup signs. Held by the server only, never by a handler or
   * LocalUiContext. Absent: the setup routes answer 503 `unavailable`.
   */
  readonly ownerSetup?: LocalUiOwnerSetup;
  /**
   * M1-11s-a-d: the agent's in-process health state for `GET /api/ui/health` (api/health.ts): agent
   * running or paused, relay counts and the last sync time. Read at most once per cache window and
   * within a time limit; only the allowlisted fields are answered. Absent: an opened agent answers
   * `running`.
   */
  readonly health?: LocalUiHealthSource;
  /** M1-11s-a-d: the app version the health read answers (a plain version, else nothing). */
  readonly version?: string;
  /**
   * REL051-B3b: the data folder (`~/.agentlink`) and the home folder it is under; the health read
   * answers it home-relative only, never the absolute path (api/health.ts healthDataFolder).
   */
  readonly dataFolder?: LocalUiDataFolder;
  /**
   * U3-f (08 §1 "AI apps"; 06 §7 "The app as a second path"): the CLI's harness desk, the one writer
   * of AI app configs (apps/cli/src/harness/app-desk.ts). Absent: the AI apps routes answer
   * `not_available`.
   */
  readonly aiApps?: LocalUiAiApps;
  /**
   * W4-RENAME-REACHES-CONTACTS (D-141): the open agent's key items (epochKeysOf its KeyStore), for
   * the app host's rename gesture only (the gate's `renameAgent`). Held by the server, never by a
   * handler or LocalUiContext. Absent: a rename that would rotate answers `not_available`.
   */
  readonly epochKeys?: AgentEpochKeys;
  /**
   * WP-11 (F-1, D-117 A; 04 §2.3.3): where the open agent's recovery kit comes from, for the app
   * host's export gesture only (the gate's `exportRecoveryKit`). Held by the server, never by a
   * handler or LocalUiContext. Only for an agent whose KeyStore items live in the OS keychain the
   * server's owner gate uses. Absent: `GET /api/ui/backup` answers `not_available` and the export
   * route is refused before the gesture.
   */
  readonly recoveryKit?: LocalUiRecoveryKitSource;
  /**
   * PROOF-LIST-DETAIL: the open agent's proof platform pack half (savePack, verify), for the Proofs
   * page's Check proof and Save proof file. Absent: those routes answer `not_set_up`.
   */
  readonly proofs?: LocalUiProofPlatform;
  /**
   * AGREE-CREDITS (0.5.21 owner preview): the free test credits claim for the app's own ask, the
   * same one the AI's first proof makes (mcp-tools free-credits.ts: testnets only, once per agent
   * and vault, remembered in the agent's folder; the faucet's own limits apply). Only the chain ID
   * of core's `needs_credits` route is passed. Absent: an ask without credits says so.
   */
  readonly freeCredits?: (chainId: number) => Promise<'added' | 'paused' | 'none'>;
}

/**
 * WP-11: the open agent's part of a recovery kit (04 §2.3.3). Public facts and paths only: the seeds
 * and items are read inside the export control, never here.
 */
export interface LocalUiRecoveryKitSource {
  /** `0x` + 40 lowercase hex: must be the open client's `agentId`. */
  readonly agentId: string;
  /** The agent folder name (06 §6 `[a-z][a-z0-9-]{0,31}`), the kit manifest's `name`. */
  readonly name: string;
  /** The agent's `store.sqlite`; its inter-process lock is `<path>.lock` (06 §6). */
  readonly storePath: string;
  /**
   * The OS user's home folder: `~/.agentlink` is under it (a kit is never written there) and the kit
   * goes to its `Downloads` folder, else to the home folder itself.
   */
  readonly home: string;
  /** Argon2id parameters of the kit; default the kit defaults (tests use the floor). */
  readonly kdf?: {
    readonly memoryKiB: number;
    readonly iterations: number;
    readonly parallelism: number;
  };
}

/**
 * U3-f: what an AI app's `agentlink` entry is (entry-only, 08 §1): none, exactly AgentLink's for a
 * local agent name, one AgentLink did not write (nothing of it is ever passed on), or a file that
 * cannot be read (a link, too large, not valid, another form).
 */
export type LocalUiAiAppEntryState =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'agent';
      readonly agent: string;
      /** WP-D7: how the entry starts AgentLink (`npx`, or the desktop app's bundled CLI). */
      readonly form?: LocalUiAiAppForm;
      /**
       * CLI-LAUNCH-HARDENING: an npx entry in a form AgentLink wrote before (06 §7 "npx options in
       * every entry"); `init`, or connecting the app again, brings it up to date.
       */
      readonly outdated?: true;
      /** The npx entry passes `--prefix=<home>/.agentlink`, so that folder must exist. */
      readonly prefix?: true;
    }
  | { readonly kind: 'foreign' }
  | { readonly kind: 'unreadable' };

/** WP-D7: an entry of ours starts AgentLink with `npx`, or with the desktop app's bundled CLI. */
export type LocalUiAiAppForm = 'npx' | 'app';

/**
 * WP-D7: whether AI apps can be pointed at the desktop app: `available`, or `move_first` (the app runs
 * from a translocated, temporary or read-only place, which is never written into a config).
 */
export type LocalUiDesktopAppState = 'available' | 'move_first';

/** WP-D7: the optional launcher change of a plan (the installer's `agentlink` command). */
export interface LocalUiLauncherChange {
  /** As shown (`~/…`). */
  readonly path: string;
  /** AgentLink's own launcher text, before and after (it holds no secret). */
  readonly oldText: string;
  readonly newText: string;
}

/** WP-D7: what the page asked the plan for. */
export interface LocalUiAiAppPlanRequest {
  /** `app`: the entry starts the desktop app's bundled CLI ("Use the app for …"). */
  readonly form?: LocalUiAiAppForm;
  /** Also point the installer's `agentlink` command at the app (app form only). */
  readonly launcher?: boolean;
}

/** U3-f: one detected AI app. Fixed names and display paths only; never file content. */
export interface LocalUiAiAppView {
  /** The id of the fixed harness table (06 §7). */
  readonly app: string;
  /** Its fixed display name. */
  readonly name: string;
  /** The config file as shown (`~/…`), from the fixed table. */
  readonly path: string;
  readonly state: LocalUiAiAppEntryState;
  /** Claude Desktop runs now: it is not written ("Quit Claude Desktop first"). */
  readonly quitFirst: boolean;
  /** R2: the check whether the app runs could not be made (not the same as "quit first"). */
  readonly checkFailed?: boolean;
}

/** U3-f: how a planned write ended. */
export type LocalUiAiAppWrite =
  | 'written'
  /** WP-D7: the entry is written, the `agentlink` command (asked for) could not be changed. */
  | 'written_launcher_unchanged'
  /** The file is not the one planned (bytes or identity): nothing written. */
  | 'changed'
  /** Claude Desktop runs: nothing written. */
  | 'quit_first'
  /** The agent the entry runs is not the agent the owner signed for: nothing written. */
  | 'agent_mismatch'
  /** WP-D7: the desktop app moved or now runs from a place that is never written: nothing written. */
  | 'app_location'
  | 'failed';

/**
 * U3-f: the exact entry change for one app and one agent, or why there is none. `file` is the
 * resolved config path (bound by the `changeId`, never answered); `identity` is the file's device
 * and inode as read (`none` when it does not exist). `commit` writes exactly this change (atomic,
 * with a mode-keeping backup) after checking again that the file is unchanged, Claude Desktop is
 * not running and the entry's agent is `agentId`'s folder.
 */
export type LocalUiAiAppPlan =
  | {
      readonly status: 'change';
      /** WP-D7 `switch`: the same agent, its entry pointed at the desktop app. */
      readonly kind: 'connect' | 'move' | 'disconnect' | 'switch';
      readonly app: string;
      readonly name: string;
      readonly path: string;
      readonly file: string;
      readonly oldEntry: JsonObject | null;
      readonly newEntry: JsonObject | null;
      readonly oldAgent: string | null;
      readonly newAgent: string | null;
      readonly identity: string;
      /** WP-D7: the launcher change written with it (asked for, app form only), else absent. */
      readonly launcher?: LocalUiLauncherChange;
      /** WP-D7: the installer's launcher could also be pointed at the app (not asked for yet). */
      readonly launcherOffer?: boolean;
      commit(agentId: string): Promise<LocalUiAiAppWrite>;
    }
  | {
      readonly status:
        | 'present'
        | 'not_connected'
        | 'conflict'
        | 'quit_first'
        | 'unreadable'
        | 'not_found'
        /** WP-D7: no desktop app, or one in a place that is never written into a config. */
        | 'app_location';
      readonly app: string;
      readonly name: string;
    };

/**
 * U3-f: the harness seam the CLI passes in (06 §7: one writer; packages/node builds no config path
 * and writes no config). Every method checks the app id and the agent name itself and never throws
 * with file content.
 */
export interface LocalUiAiApps {
  /** The detected apps, entry-only, and whether Claude Desktop runs. */
  list(): Promise<{
    readonly apps: readonly LocalUiAiAppView[];
    readonly desktopRunning: boolean;
    /** WP-D7: the desktop app, when this computer has one. */
    readonly desktopApp?: LocalUiDesktopAppState;
    /**
     * CLI-LAUNCH-HARDENING: Windows, a user folder name with a character the command prompt reads
     * specially, so the npx entries can't name the AgentLink folder (06 §7). A flag only.
     */
    readonly prefixLeftOut?: true;
  }>;
  /**
   * The change that makes `app` run `agent` (connect, or move from another agent), or, when it
   * already runs `agent`, the change that disconnects it. WP-D7: with `{form: 'app'}` and `app`
   * already running `agent` with npx, the change that points it at the desktop app (`switch`).
   */
  plan(app: string, agent: string, request?: LocalUiAiAppPlanRequest): Promise<LocalUiAiAppPlan>;
  /** The agentId recorded for an agent folder (07 §9.1); undefined when it cannot be read. */
  agentIdOf(agent: string): Promise<string | undefined>;
}

/** M1-11s-c: what owner setup needs from the caller (the CLI). Keychain machines only. */
export interface LocalUiOwnerSetup {
  /** The agent whose first card the new owner signs (owner-first-card.ts). */
  readonly firstCard: FirstAgentCard;
  /**
   * IR-M1-11s-c-1 L-6: the file-KeyStore owner files whose presence refuses setup. Default:
   * `~/.agentlink/keystore/owner.alko` and `owner.alkp` (owner-setup.ts defaultOwnerFiles).
   */
  readonly ownerFiles?: readonly string[];
}

/**
 * IR-M1-11s-b-1 H-1: the read-only view of the agent's core client that handlers get. It is built
 * by the server as a new object of bound read methods, so a handler cannot reach `sendMessage`,
 * `notarize`, terms, the store or the KeyStore (not even through a cast). A page card that needs
 * another read adds it here (S2 review); a change is always a signed owner action applied by core.
 */
export interface LocalUiReadClient {
  readonly agentId: string;
  getProof(
    input: Parameters<AgentLinkClient['getProof']>[0],
  ): ReturnType<AgentLinkClient['getProof']>;
  /**
   * M1-11c-a5 (Rules): the policy in force and the unsigned `policy.set` for an edit (core
   * `loadPolicy` and `preparePolicyEdit`, M1-11r-b). Both sign, write and grant nothing (I-4): a
   * prepared body changes nothing until the owner signs it behind the presence gate and core's
   * `apply` verifies that signature. `recordReceiptsKept` writes only core's receipts-kept marker,
   * and only for the verified, applied policy at that version with receipts on (D-109): it grants
   * nothing the signed policy does not already say. Not `apply`, not the store, not the KeyStore.
   */
  readonly policy: {
    load(): Promise<EffectivePolicy>;
    prepareEdit(patch: unknown, options: PolicyEditOptions): Promise<PreparedPolicyEdit>;
    recordReceiptsKept(version: number): Promise<boolean>;
    /**
     * BUDGET-RECOVER (07 §3.5): true when the spending record cannot be summed now and the owner
     * should save the rules again (core `spendingRecordNeedsSave`). Read-only; grants nothing.
     * Optional so that page fakes without it stay valid.
     */
    spendingRecordNeedsSave?(): Promise<boolean>;
  };
  /**
   * RET-6 (D-148; 04 §4.2): what a `history.*` setting would remove now, for the Storage editor
   * before the owner signs (core `historyRetention.preview`: plans only, deletes nothing). Not the
   * pass itself. Absent in a double that does not need it.
   */
  readonly retention?: {
    preview(keep: unknown): Promise<HistoryRetentionPreview>;
  };
  /**
   * M1-11c-a3 (Files): the allowed folders as the rules write them and their realpaths (display
   * paths only), and the unsigned `policy.set` for a folder edit (D-118). Both write nothing; the
   * body is signed only behind the presence gate and applied by core (I-4). Not `apply`, not
   * `recordReceiptsKept`, nothing else of `ownerActions`.
   */
  readonly files: {
    resolvedFolders(): Promise<ResolvedFolders>;
    preparePolicyEdit(patch: unknown, options?: PolicyEditOptions): Promise<PreparedPolicyEdit>;
  };
  /**
   * M1-11c-a2 (Contacts): the contact list, the 12 digits recomputed for the owner surface (04
   * §3.6.1) and core's prepare helpers for `contact.check`, `contact.rename`, `contact.remove`,
   * and (UX1112 WP-12, F-2) `contact.block` and `contact.unblock` (#415). Each prepare builds an unsigned body and writes nothing (I-4); only a signature from the
   * gate's one-use `sign`, applied by core, changes anything. No direct block, remove or apply.
   */
  readonly contacts: {
    list(): Promise<readonly ContactView[]>;
    safetyCode(contactId: string): Promise<OwnerSafetyCode>;
    prepareCheck(contactId: string): Promise<PreparedOwnerAction>;
    prepareRename(contactId: string, alias: string): Promise<PreparedOwnerAction>;
    prepareRemove(contactId: string): Promise<PreparedOwnerAction>;
    prepareBlock(contactId: string): Promise<PreparedOwnerAction>;
    prepareUnblock(contactId: string): Promise<PreparedOwnerAction>;
    /** SEC-INVITE-CAPS (D-156): `contact.keep` for a contact the AI connected. */
    prepareKeep(contactId: string): Promise<PreparedOwnerAction>;
  };
  /**
   * M1-11c-a4 (Proofs and credits): the proof list and the credits read, both store or chain reads
   * only. Not `requestFaucet` (owner decision D2) and nothing that notarizes.
   */
  readonly proofs: {
    list(query: PageQuery): Promise<Page<ProofListItem>>;
    creditsBalance(): Promise<CreditsView>;
    /** M1-11c-a4c: where funds can be sent to add credits, and what can move (reads only). */
    topUp(): Promise<TopUpView>;
  };
  /** M1-11c-a1: one page of core's activity feed (`ActivityService.list`); store only, no write. */
  listActivity(query: PageQuery): Promise<Page<ActivityEntry>>;
  /**
   * MSG-FILES-IO-c (Messages, D-133): core's read-only MessagesView (MSG-FILES-IO-a): the contact
   * list and one contact's Inbox or Sent. Store only; it writes nothing and never sets `read_at`, so
   * the app never marks a message read for the AI (I-4). Nothing else of the view or the inbox.
   */
  readonly messages: {
    conversations(): Promise<readonly Conversation[]>;
    list(contactId: string, box: MessageBox, query: PageQuery): Promise<Page<MessageItem>>;
    /**
     * UX2-f1 (b11 §24): who exchanged messages when, in a window (core `MessagesView.pulseTimes`):
     * a contact ID and a time each, never content. Store only, bounded, writes nothing.
     */
    pulseTimes(since: number, until: number): Promise<ExchangeTimes>;
    /**
     * U3-flow (USABILITY-WAVE-3 §4.1): who exchanged a message or file when, which way and in what
     * state, in a window (core `MessagesView.flowEvents`): metadata only, never content, names,
     * links, keys, hashes or envelope IDs. Store only, bounded, writes nothing.
     */
    flowEvents(since: number, until: number): Promise<FlowEvents>;
  };
  /**
   * MSG-FILES-IO-d (Files, Received and Sent): one page of core's `FilesIoView`, store only. Never
   * fetches, opens or hashes a file and never writes (I-4); not `fetchFile`, not the store.
   * MSG-FILES-IO-h: `savedName`, one received item's saved name by item ID (core
   * `FilesIoView.savedName`), for Show in Finder only; never log it (I-7).
   */
  readonly filesIo: {
    received(query: PageQuery): Promise<Page<ReceivedFileItem>>;
    sent(query: PageQuery): Promise<Page<SentFileItem>>;
    savedName(itemId: string): Promise<string | null>;
    /**
     * W4-FILES-SAVE: core's prepare helper (optional so page fakes without it stay valid) for the unsigned `file.save` of one received item, by its
     * ID only (core `ownerActions.prepareFileSave`). Writes nothing (I-4): the body changes nothing
     * until the gate's one-use `sign` signed it and the save port's core verified and applied it.
     */
    prepareSave?(itemId: string): Promise<PreparedOwnerAction>;
    /**
     * W4-FILES-SAVE SEC-L1: whether the ID names a received file Save can act on (core
     * `FilesIoView.isReceived`, store only), checked before presence is asked. Optional for fakes.
     */
    isReceived?(itemId: string): Promise<boolean>;
    /**
     * REL051-A34 (D-149): one received item's name, stated size, plaintext hash and saved name, by
     * its ID only (core `FilesIoView.previewSource`), for the in-app preview. Store only; never log
     * it (I-7). Optional so page fakes without it stay valid; the server always sets it.
     */
    previewSource?(itemId: string): Promise<PreviewSource | null>;
  };
  /**
   * U3-d (D-138; 04 §2.5.1 `agent.label`): the agent's verified label (core `loadLabel`: the stored
   * `agent.label`, re-verified on every load) and core's prepare helper for a new one. Both write
   * nothing (I-4): a prepared body changes nothing until the gate's one-use `sign` signed it and core
   * applied it. Optional so that page fakes without it stay valid; the server always sets it.
   */
  readonly agent?: {
    label(): Promise<LabelReading>;
    prepareLabel(label: string): Promise<PreparedOwnerAction>;
    /** W4-RENAME-REACHES-CONTACTS (D-141): the name in the agent's current card (core, read). */
    cardName?(): Promise<string | undefined>;
    /** D-141: whether a rename may rotate now (3 per rolling 24 h; core, read). */
    renameAllowance?(): Promise<RenameAllowance>;
    /** D-141: whether the agent can send (an unfinished rotation is `rotation_pending`; read). */
    sendState?(): Promise<SendState>;
    /** RELAY-CARD-MIGRATION: whether the card still lists a dropped server (core, read). */
    relayMigration?(): Promise<RelayMigration>;
    /** W4-PAUSE (D-143 (5)): the agent's pause row (core `pause.read`; `unreadable` is paused). */
    pauseState?(): Promise<PauseReading>;
    /**
     * W4-PAUSE: core's unsigned `agent.resume` for this agent (`not_paused` while not paused).
     * Writes nothing: it changes nothing until the gate's one-use `sign` signed it and core applied it.
     */
    prepareResume?(): Promise<PreparedOwnerAction>;
  };
  /**
   * AGREE-NODE (D-160; 08 §1 "Ask to confirm"): the state of a statement ask by its offer envelope
   * (core `terms.askState`): fixed values and IDs only, never the statement (I-5). Read-only.
   * Optional so that page fakes without it stay valid; the server always sets it.
   */
  readonly asks?: {
    state(envelopeId: string): Promise<AskState | undefined>;
    /** The stored statement of that ask (core `terms.askStatement`): untrusted content (I-5). */
    statement?(envelopeId: string): Promise<string | undefined>;
  };
  /**
   * W4-RENAME-REACHES-CONTACTS (D-141; 07 §3 "Former name", 08 §1): the page showed a contact's
   * "{new} (was {old})" note, so core stops showing it (core `contacts.markNameChangeSeen`). Display
   * state only: nothing is decided from it, nothing is signed. Nothing else of the contact book.
   */
  readonly contactNames?: {
    markSeen(contactId: string): Promise<boolean>;
  };
  /**
   * W4-AUTO-SAVE (D-142, 08 §1): the one-time "now saved automatically" notice (core
   * `autoSave.noticeDue` and `dismissNotice`). Display state only: nothing is decided from it,
   * nothing is signed, no setting changes. Optional so that page fakes without it stay valid.
   */
  readonly autoSaveNotice?: {
    due(): Promise<boolean>;
    dismiss(): Promise<void>;
  };
  /**
   * U3-f (04 §2.5.1 `app.connect`, `app.disconnect`): core's prepare helper for an AI app change of
   * this agent. Writes nothing (I-4): the body changes nothing until the gate's one-use `sign`
   * signed it and core applied it. Optional so that page fakes without it stay valid.
   */
  readonly apps?: {
    prepare(
      op: 'app.connect' | 'app.disconnect',
      app: string,
      changeId: string,
    ): Promise<PreparedOwnerAction>;
  };
}

/** The read-only view of `client` (a fresh frozen object, nothing else of the client). */
export function readOnlyClient(client: AgentLinkClient): LocalUiReadClient {
  return Object.freeze<LocalUiReadClient>({
    agentId: client.agentId,
    getProof: (input) => client.getProof(input),
    policy: Object.freeze({
      load: () => client.ownerActions.loadPolicy(),
      prepareEdit: (patch: unknown, options: PolicyEditOptions) =>
        client.ownerActions.preparePolicyEdit(patch, options),
      recordReceiptsKept: (version: number) => client.ownerActions.recordReceiptsKept(version),
      spendingRecordNeedsSave: () => client.ownerActions.spendingRecordNeedsSave(),
    }),
    retention: Object.freeze({
      preview: (keep: unknown) => client.historyRetention.preview(keep),
    }),
    files: Object.freeze({
      resolvedFolders: () => client.files.resolvedFolders(),
      preparePolicyEdit: (patch: unknown, options?: PolicyEditOptions) =>
        client.ownerActions.preparePolicyEdit(patch, options),
    }),
    contacts: Object.freeze({
      list: () => client.contacts.list(),
      safetyCode: (contactId: string) => client.pairing.ownerSafetyCode(contactId),
      prepareCheck: (contactId: string) => client.ownerActions.prepareContactCheck(contactId),
      prepareRename: (contactId: string, alias: string) =>
        client.ownerActions.prepareContactRename(contactId, alias),
      prepareRemove: (contactId: string) => client.ownerActions.prepareContactRemove(contactId),
      prepareBlock: (contactId: string) => client.ownerActions.prepareContactBlock(contactId),
      prepareUnblock: (contactId: string) => client.ownerActions.prepareContactUnblock(contactId),
      prepareKeep: (contactId: string) => client.ownerActions.prepareContactKeep(contactId),
    }),
    proofs: Object.freeze({
      list: (query: PageQuery) => client.proofs.list(query),
      creditsBalance: () => client.proofs.creditsBalance(),
      topUp: () => client.proofs.receiveOptions(),
    }),
    listActivity: (query) => client.activity.list(query),
    // AGREE-NODE: the per-message ask state (read only; fixed values).
    asks: Object.freeze({
      state: (envelopeId: string) => client.terms.askState(envelopeId),
      statement: (envelopeId: string) => client.terms.askStatement(envelopeId),
    }),
    // MSG-FILES-IO-c: the Messages reads only.
    messages: Object.freeze({
      conversations: () => client.messages.conversations(),
      list: (contactId: string, box: MessageBox, query: PageQuery) =>
        client.messages.list(contactId, box, query),
      // UX2-f1: the activity pulse's exchange times.
      pulseTimes: (since: number, until: number) => client.messages.pulseTimes(since, until),
      // U3-flow: the live connections map's flow events.
      flowEvents: (since: number, until: number) => client.messages.flowEvents(since, until),
    }),
    filesIo: Object.freeze({
      received: (query: PageQuery) => client.filesIo.received(query),
      sent: (query: PageQuery) => client.filesIo.sent(query),
      savedName: (itemId: string) => client.filesIo.savedName(itemId),
      // W4-FILES-SAVE: the unsigned `file.save` (prepare only).
      prepareSave: (itemId: string) => client.ownerActions.prepareFileSave(itemId),
      // W4-FILES-SAVE SEC-L1: the item is a received file (store read).
      isReceived: (itemId: string) => client.filesIo.isReceived(itemId),
      // REL051-A34: the in-app preview's store read (no file is touched here).
      previewSource: (itemId: string) => client.filesIo.previewSource(itemId),
    }),
    // U3-d: the verified label and the unsigned `agent.label` (reads and prepare only).
    agent: Object.freeze({
      label: () => client.ownerActions.loadLabel(),
      prepareLabel: (label: string) => client.ownerActions.prepareLabel(label),
      // D-141: reads for the rename route (the card's name, the limit, an unfinished rotation).
      cardName: () => client.identity.cardName(),
      renameAllowance: () => client.identity.renameAllowance(),
      sendState: () => client.identity.sendState(),
      // RELAY-CARD-MIGRATION: the "Update your contact details" read.
      relayMigration: () => client.identity.relayMigration(),
      // W4-PAUSE: the pause row and the unsigned `agent.resume` (read and prepare only).
      pauseState: () => client.pause.read(),
      prepareResume: () => client.ownerActions.prepareResume(),
    }),
    // D-141: the contact's former-name note was shown (display state only).
    contactNames: Object.freeze({
      markSeen: (contactId: string) => client.contacts.markNameChangeSeen(contactId),
    }),
    // W4-AUTO-SAVE: the one-time notice (display state only).
    autoSaveNotice: Object.freeze({
      due: () => client.autoSave.noticeDue(),
      dismiss: () => client.autoSave.dismissNotice(),
    }),
    // U3-f: the unsigned `app.connect` / `app.disconnect` (prepare only).
    apps: Object.freeze({
      prepare: (op: 'app.connect' | 'app.disconnect', app: string, changeId: string) =>
        client.ownerActions.prepareAppChange(op, app, changeId),
    }),
  });
}

/**
 * M1-11c-a4c: the two credits moves, for `presence: true` routes only. Each takes an owner-signed
 * object that the route's one-use owner operation produced (the presence gate ran first); core
 * verifies the owner signature, the op and its rules again before anything is sent (I-4). Nothing
 * else of the client is reachable through it.
 */
export interface LocalUiCreditsPort {
  addReceivedFunds(signed: {
    readonly body: JsonObject;
    readonly sig: string;
  }): Promise<CreditsMoveResult>;
  withdrawCredits(signed: {
    readonly body: JsonObject;
    readonly sig: string;
  }): Promise<CreditsMoveResult>;
}

/** The credits port over `client` (a fresh frozen object of two bound methods). */
export function creditsPort(client: AgentLinkClient): LocalUiCreditsPort {
  return Object.freeze<LocalUiCreditsPort>({
    addReceivedFunds: (signed) => client.proofs.addReceivedFunds(signed),
    withdrawCredits: (signed) => client.proofs.withdrawCredits(signed),
  });
}

/** W4-FILES-SAVE: how a save ended (core `saveReceivedFile`): never a path; the name is untrusted. */
export type LocalUiFileSaveResult = SaveReceivedFileResult;

/**
 * W4-FILES-SAVE (04 §2.5.1 `file.save`, §4; 08 §1): saving one received file, for the save owner
 * route only. It takes an owner-signed object that the route's one-use owner operation produced (the
 * presence gate ran first); core takes only a `file.save`, verifies the owner signature, agent,
 * freshness and nonce again, records the nonce, and only then saves with its own fetch (local
 * decrypt, SSRF-safe download, Inbox folder only). Nothing else of the client is reachable through it.
 */
export interface LocalUiFileSavePort {
  save(signed: { readonly body: JsonObject; readonly sig: string }): Promise<LocalUiFileSaveResult>;
}

/** The save port over `client` (a fresh frozen object of one bound method). */
export function fileSavePort(client: AgentLinkClient): LocalUiFileSavePort {
  return Object.freeze<LocalUiFileSavePort>({
    save: (signed) => client.saveReceivedFile(signed),
  });
}

/** PROOF-LIST-DETAIL: how the platform saved a pack (mcp-tools PackSaveOutcome, structurally). */
export type LocalUiPackSaveOutcome =
  | { readonly ok: true; readonly savedTo: string }
  | { readonly ok: false; readonly reason: 'rules' | 'folder' };

/** PROOF-LIST-DETAIL: the verifier's verdict, the part the route reads (mcp-tools PackCheck). */
export type LocalUiPackCheck =
  | { readonly valid: false; readonly verdict: 'failed'; readonly reason: string }
  | { readonly valid: true; readonly verdict: 'verified' | 'record_only' };

/**
 * PROOF-LIST-DETAIL: the proof platform's pack half the CLI wires in
 * (apps/cli/src/runtime/proofs.ts, the same `savePack` and `verify` the MCP tools use): `savePack`
 * writes a new 0600 file into the given folder after realpath, never overwriting or following a link; `verify` is the chain
 * package's 07 §8 verifier against the shipped chains' known Notary only.
 */
export interface LocalUiProofPlatform {
  savePack(exportFolder: string, recordId: string, json: string): Promise<LocalUiPackSaveOutcome>;
  verify(pack: Readonly<Record<string, unknown>>): Promise<LocalUiPackCheck>;
}

/**
 * PROOF-LIST-DETAIL (07 §8; 06 §2.4 `agentlink_export_proof_pack` default): the Proofs page's Check
 * proof and Save proof file. `exportPack` is core's `exportProofPack` for one own record with no
 * content key, no recipient and no device receipt (the default pack, which needs no approval); it
 * is never called with anything else. `savePack` writes into the verified rules'
 * `proofs.exportFolder` only (nothing under fail-closed rules). Nothing else of the client.
 */
export interface LocalUiProofPackPort {
  exportPack(recordId: string): ReturnType<AgentLinkClient['exportProofPack']>;
  savePack(recordId: string, json: string): Promise<LocalUiPackSaveOutcome>;
  verify(pack: Readonly<Record<string, unknown>>): Promise<LocalUiPackCheck>;
}

/** The pack port over `client` and the platform (a fresh frozen object). */
export function proofPackPort(
  client: AgentLinkClient,
  platform: LocalUiProofPlatform,
): LocalUiProofPackPort {
  return Object.freeze<LocalUiProofPackPort>({
    exportPack: (recordId) => client.exportProofPack({ recordId, includeRecipient: false }),
    async savePack(recordId, json) {
      // As the MCP tool: the folder comes from the verified rules only (06 §3), none under
      // fail-closed.
      const effective = await client.ownerActions.loadPolicy();
      if (effective.mode === 'fail_closed') return { ok: false, reason: 'rules' };
      return platform.savePack(effective.policy.proofs.exportFolder, recordId, json);
    },
    verify: (pack) => platform.verify(pack),
  });
}

/**
 * W4-PAUSE (D-143 (5); 08 §1 `POST /api/ui/agents/pause`): the pause kind's one write over `client`
 * (a fresh frozen object): core `pause.pause`, which writes only the agent's pause row and signs
 * nothing. Only the server's pause gate holds it; no page handler reaches it.
 */
/**
 * NET-OWNER-SET (D-158; 08 §1 `/api/ui/network/servers`, `/reset`, `/progress`): the reads the server
 * list routes need of the open agent: the own list, the leaving servers, the announce choice, the
 * pause and send state, the contact count and the card-update progress. Reads only: nothing here
 * rotates, signs or writes (the change is the gate's one-use `changeServers`, I-4). NET-ANNOUNCE-OPTOUT
 * adds the unsigned `network.announce` (prepare only) and the clean-up after core applied a signed
 * one (`/api/ui/network/announce`).
 */
export interface LocalUiServerListState {
  readonly relays: readonly string[];
  readonly leaving: readonly LeavingServer[];
  readonly announceDefault: boolean;
  readonly paused: boolean;
  readonly sendState: SendState;
}

/** NET-OWNER-SET: the card-update progress after a change; names under the name rule (I-5). */
export interface LocalUiServerProgress {
  readonly changedAt: number | null;
  readonly total: number;
  readonly sent: number;
  readonly waiting: number;
  readonly items: readonly {
    readonly ref: string;
    readonly name: string;
    readonly state: 'sent' | 'waiting';
  }[];
  readonly leavingUntil: number | null;
}

export interface LocalUiServerListPort {
  state(): Promise<LocalUiServerListState>;
  /** Active, paired contacts (the ones a change tells). */
  contacts(): Promise<number>;
  progress(): Promise<LocalUiServerProgress>;
  /**
   * NET-ANNOUNCE-OPTOUT (D-158 (7); 04 §2.5.1): core's unsigned `network.announce` for the open agent
   * (prepare only; `mix_in_on` while the list holds a default server). Optional for older doubles.
   */
  prepareAnnounce?(announceDefault: boolean): Promise<PreparedOwnerAction>;
  /**
   * NET-ANNOUNCE-OPTOUT: after an applied `network.announce`, core's clean-up (pending retries to the
   * default servers end) and its card-update pass, best effort; signs nothing.
   */
  afterAnnounce?(): Promise<void>;
}

/** At most this many progress items (08 §1). */
export const SERVER_PROGRESS_MAX_ITEMS = 64;

/** The server-list port over `client` (reads only). */
export function serverListPort(client: AgentLinkClient): LocalUiServerListPort {
  return Object.freeze<LocalUiServerListPort>({
    state: async () => {
      const [relays, leaving, announceDefault, network, sendState] = await Promise.all([
        client.identity.relays(),
        client.identity.leavingServers(),
        client.identity.announceDefault(),
        client.network.servers(),
        client.identity.sendState(),
      ]);
      return Object.freeze({
        relays,
        leaving,
        announceDefault,
        paused: network.paused,
        sendState,
      });
    },
    contacts: async () =>
      (await client.contacts.list()).filter(
        (c) => c.status === 'active' && c.pairing === 'complete',
      ).length,
    prepareAnnounce: (announceDefault) => client.ownerActions.prepareAnnounce(announceDefault),
    afterAnnounce: async () => {
      await client.cardUpdates.withdrawFromDefaultServers().catch(() => 0);
      await client.sendCardUpdates().catch(() => undefined);
    },
    progress: async () => {
      const [progress, leaving, contacts] = await Promise.all([
        client.cardUpdates.progress(),
        client.identity.leavingServers(),
        client.contacts.list(),
      ]);
      const names = new Map(contacts.map((c) => [c.id, c.display.name]));
      let leavingUntil: number | null = null;
      for (const e of leaving)
        if (leavingUntil === null || e.until > leavingUntil) leavingUntil = e.until;
      return Object.freeze({
        changedAt: progress.changedAt,
        total: progress.total,
        sent: progress.sent,
        waiting: progress.waiting,
        items: Object.freeze(
          progress.items.slice(0, SERVER_PROGRESS_MAX_ITEMS).map((i) =>
            Object.freeze({
              ref: i.contactId,
              name: names.get(i.contactId) ?? '',
              state: i.state,
            }),
          ),
        ),
        leavingUntil,
      });
    },
  });
}

export interface LocalUiPauseDesk {
  pause(): Promise<'paused' | 'already'>;
}

export function pauseDesk(client: AgentLinkClient): LocalUiPauseDesk {
  return Object.freeze<LocalUiPauseDesk>({ pause: () => client.pause.pause() });
}

/**
 * UX2-d1: the invite desk of the `presence: 'invite'` routes over `client` (a fresh frozen object):
 * core `createInvite`, and core's accept step 1 with the link's expiry. Nothing here signs, pairs,
 * stores a pairing or logs the link (I-7); `check` stores nothing at all.
 */
export function inviteDesk(client: AgentLinkClient): LocalUiInviteDesk {
  return Object.freeze<LocalUiInviteDesk>({
    async check(link) {
      // W4-SHORT-INVITE: a short link is resolved once (core keeps it in memory for the accept).
      const resolved = await client.pairing.resolveInviteLink(link);
      const checked = await client.pairing.acceptInvite({ link: resolved });
      // The same codec again for the expiry only (the link was just decoded and checked above).
      const { expiresAt } = await decodeInviteLink(resolved);
      return Object.freeze({ contact: checked.contact, expiresAt });
    },
    cancel: (inviteId) => client.pairing.cancelInvite(inviteId),
    cancelConnecting: (ref) => client.contacts.cancelConnecting(ref),
    // REL051-B2: the kept link of one open invite (Copy link, Show link); never logged.
    link: (inviteId) => client.pairing.inviteLink(inviteId),
  });
}

/** UX2-d1: how accepting ended after the owner's decision was applied. */
export type LocalUiAcceptOutcome =
  | {
      readonly status: 'started';
      readonly contact: PendingContact;
      /** False when the handshake could not be sent yet (the outbox keeps it for later). */
      readonly sent: boolean;
    }
  /** Core would not use the approval (void, expired, denied, or the rule is now `deny`). */
  | { readonly status: 'refused' };

/**
 * UX2-d1: accepting an invite, for the `presence: true` accept route only (04 §3.6 Accept; 06 §2.1).
 * Each step is core's own: the codec and step 1 (`check`), the `contacts.acceptInvites` decision, the
 * one accept action (`action`, shared with the MCP tool and the CLI), the owner request for it
 * (`openRequest`: the open pending one for that same action, or a new one). `acceptApproved` pairs
 * only through core's `use` of an approval the owner signed and core applied (I-4): it never sets
 * `allowed` from anything else, so nothing here can pair without the owner's verified decision.
 */
export interface LocalUiInviteAcceptPort {
  /**
   * W4-SHORT-INVITE (04 §3.6.2): the format 1 link of `link` (a short link fetched once from the
   * configured drop). The accept route calls it first and uses the result for every step, so the
   * approval action keeps the resolved invite sealed and nothing re-fetches it.
   */
  resolve(link: string): Promise<string>;
  /** W4-INVITES-LIST: the open invites (ID, label, expiry; never a link). */
  list(): Promise<readonly OpenInvite[]>;
  /**
   * W5-INVITE-FEEDBACK: this agent's accepts that wait for the inviter's answer (display fields,
   * expiry, `sent`, `again`; never a card, key or pairing ID). Optional so older fakes stay valid.
   */
  connecting?(): Promise<readonly ConnectingContact[]>;
  /**
   * BETA-060-BUGS: the newest used invites (ID, who it connected, when; never a link). Optional so
   * older fakes stay valid.
   */
  used?(): Promise<readonly UsedInvite[]>;
  check(link: string): Promise<PendingContact>;
  /**
   * SEC-INVITE-CAPS (owner decision 18 Nov 2026): the unsigned `invite.create` for Create invite.
   * Writes nothing; only the owner's presence on the owner route signs it.
   */
  prepareCreate(): Promise<PreparedOwnerAction>;
  /**
   * SEC-INVITE-CAPS: core `createOwnerInvite`: the owner's invite, made only after core verified the
   * signed `invite.create`. W4-SHORT-INVITE: `long` (Advanced, D-139 (7)) asks for the format 1 link.
   */
  createOwner(
    signed: unknown,
    input: { readonly label?: string; readonly long?: true },
  ): Promise<CreatedInvite>;
  decision(): Promise<PolicyDecision>;
  action(link: string): Promise<AcceptInviteAction>;
  openRequest(
    action: AcceptInviteAction,
    summary: string,
  ): Promise<{ readonly approvalId: string; readonly expiresAt: number }>;
  acceptApproved(
    link: string,
    approvalId: string,
    action: AcceptInviteAction,
  ): Promise<LocalUiAcceptOutcome>;
}

/** Core errors that only mean "the outbox could not publish right now" (as the MCP tool). */
const OFFLINE_CODES: ReadonlySet<string> = new Set(['transport_unavailable']);

/** The accept port over `client` (a fresh frozen object of bound core calls). */
export function inviteAcceptPort(client: AgentLinkClient): LocalUiInviteAcceptPort {
  const decision = async (): Promise<PolicyDecision> =>
    evaluate(await client.ownerActions.loadPolicy(), { kind: 'invite.accept' });
  return Object.freeze<LocalUiInviteAcceptPort>({
    resolve: (link) => client.pairing.resolveInviteLink(link),
    list: () => client.pairing.openInvites(),
    connecting: () => client.contacts.connecting(),
    used: () => client.pairing.usedInvites(),
    // SEC-INVITE-CAPS (owner decision 18 Nov 2026): Create invite needs the owner's presence.
    prepareCreate: () => client.ownerActions.prepareInviteCreate(),
    createOwner: (signed, input) => client.createOwnerInvite(signed, input),
    async check(link) {
      return (await client.pairing.acceptInvite({ link })).contact;
    },
    decision,
    action: (link) => acceptInviteAction(link),
    async openRequest(action, summary) {
      const open = await client.approvalService.findOpen(action);
      if (open?.status === 'pending') {
        return { approvalId: open.approvalId, expiresAt: open.expiresAt };
      }
      const pending = await client.approvalService.request({ action, summary });
      return { approvalId: pending.approvalId, expiresAt: pending.expiresAt };
    },
    async acceptApproved(link, approvalId, action) {
      // Policy is evaluated again at use (04 §3.4.1): a rule now `deny` refuses it.
      const used = await client.approvalService.use(approvalId, action, await decision());
      if (used.status !== 'used') return { status: 'refused' };
      const started = await client.pairing.acceptInvite({ link, allowed: true });
      // `allowed` was set, so this does not happen; fail closed if it ever does.
      if (started.status !== 'pending') {
        throw new CoreError('approval_action_invalid', 'The pairing could not be started.');
      }
      let sent = false;
      try {
        const summary = await client.outbox.processDue();
        sent = summary.sent > 0 && summary.failed === 0 && summary.notDelivered === 0;
      } catch (error) {
        if (!(error instanceof CoreError) || !OFFLINE_CODES.has(error.code)) throw error;
      }
      return { status: 'started', contact: started.contact, sent };
    },
  });
}

/** AGREE-NODE: one live pending request, as the approval page source re-reads it. */
export interface LocalUiTermsPending {
  /** The stored action, parsed strictly by core; the route recomputes its digest. */
  readonly action: JsonValue;
  /** The digest stored with the request (04 §3.4.1). */
  readonly storedDigest: string;
  readonly commitment: boolean;
  readonly summary: string;
  /** Unix seconds. */
  readonly expiresAt: number;
}

/**
 * AGREE-NODE (D-160 "Ask to confirm"; 08 §1): what the terms routes (api/terms.ts) may call, for those
 * routes only. `propose` and `respond` are core's own calls (the same ones the MCP tools make, with
 * the same checks and caps): without an `approvalId` they only create the one pending request, and
 * with one they run only a request the owner signed and core applied (I-4). `respond` with
 * `{by: 'owner'}` only labels a withdraw for Activity. The reads open and re-verify stored rows and
 * authorise nothing. Never the store, the KeyStore or a signer.
 */
export interface LocalUiTermsPort {
  /** `by: 'owner'` from the app's ask and change only (Wave B audit F1; never an MCP tool, I-4). */
  propose(input: ProposeTermsInput, options?: ProposeOptions): Promise<ProposeTermsResult>;
  /**
   * Wave B audit F1: dismisses one pending statement ask (core `terms.dismissAsk`), for Cancel;
   * Wave C audit C3: also an approved ask never sent (every part unclaimed).
   * Takes authority away only; signs nothing.
   */
  dismiss(approvalId: string): Promise<'dismissed' | 'not_pending' | 'not_an_ask'>;
  respond(input: RespondToTermsInput, options?: RespondOptions): Promise<RespondToTermsResult>;
  /** A live pending request with its stored action and digest; undefined when not pending. */
  pending(approvalId: string): Promise<LocalUiTermsPending | undefined>;
  /** The stored action of any request (core `approvalService.storedAction`); read only. */
  storedAction(approvalId: string): Promise<
    | {
        readonly tool: string;
        readonly args: Readonly<Record<string, unknown>>;
        readonly context: unknown;
      }
    | undefined
  >;
  /** The re-verified status of a request (core `approvalService.read`): `approved`, `pending`, … */
  approvalStatus(approvalId: string): Promise<string>;
  askState(envelopeId: string): Promise<AskState | undefined>;
  /**
   * Fable 0.5.21 L1: the owner's approved asks that were never sent (core `terms.unsentAsks`), each
   * with its contact's shown name (null when the contact is gone). IDs and names only (I-5).
   */
  unsent(): Promise<readonly LocalUiUnsentAsk[]>;
  /** The text of one message this ID sent to `contactId`, by its ID; undefined otherwise. */
  sentText(contactId: string, messageId: string): Promise<string | undefined>;
  /**
   * AGREE-CREDITS: claims free test credits for a `needs_credits` route's chain (LocalUiOptions
   * `freeCredits`); `none` when there is no claim here. Never throws.
   */
  freeCredits(chainId: number): Promise<'added' | 'paused' | 'none'>;
}

/** Fable 0.5.21 L1: one approved ask the app could not send (`POST /api/ui/terms/unsent`). */
export interface LocalUiUnsentAsk {
  readonly approvalId: string;
  readonly contactId: string;
  /** appContactName of the contact (with its identity label, 11 §5.2); null when not a contact. */
  readonly name: string | null;
  /** Unix seconds: when the owner approved it. */
  readonly at: number;
}

/** AGREE-NODE: at most this many Sent pages are read to find a message for "Ask to confirm". */
const SENT_TEXT_PAGES = 10;

/** The terms port over `client` and the approval source (a fresh frozen object of bound calls). */
export function termsPort(
  client: AgentLinkClient,
  source: { get(approvalId: string): Promise<LocalUiTermsPending | undefined> },
  claim?: (chainId: number) => Promise<'added' | 'paused' | 'none'>,
): LocalUiTermsPort {
  return Object.freeze<LocalUiTermsPort>({
    async freeCredits(chainId) {
      if (claim === undefined || !Number.isSafeInteger(chainId)) return 'none';
      try {
        const outcome = await claim(chainId);
        return outcome === 'added' || outcome === 'paused' ? outcome : 'none';
      } catch {
        return 'none';
      }
    },
    propose: (input, options) => client.proposeTerms(input, options),
    dismiss: (approvalId) => client.terms.dismissAsk(approvalId),
    respond: (input, options) => client.respondToTerms(input, options),
    async pending(approvalId) {
      const entry = await source.get(approvalId);
      if (entry === undefined) return undefined;
      return {
        action: entry.action,
        storedDigest: entry.storedDigest,
        commitment: entry.commitment,
        summary: entry.summary,
        expiresAt: entry.expiresAt,
      };
    },
    storedAction: (approvalId) => client.approvalService.storedAction(approvalId),
    async approvalStatus(approvalId) {
      return (await client.approvalService.read(approvalId)).status;
    },
    askState: (envelopeId) => client.terms.askState(envelopeId),
    async unsent() {
      const asks = await client.terms.unsentAsks();
      if (asks.length === 0) return [];
      const contacts = await client.contacts.list();
      return asks.map((a) => {
        const contact = contacts.find((c) => c.id === a.contactId);
        return {
          approvalId: a.approvalId,
          contactId: a.contactId,
          name: contact === undefined ? null : appContactName(contact.display),
          at: a.at,
        };
      });
    },
    async sentText(contactId, messageId) {
      let cursor: string | undefined;
      for (let page = 0; page < SENT_TEXT_PAGES; page += 1) {
        const got = await client.messages.list(contactId, 'out', {
          limit: 100,
          ...(cursor === undefined ? {} : { cursor }),
        });
        const item = got.items.find((i) => i.id === messageId);
        if (item !== undefined) return item.type === 'text' ? item.text : undefined;
        if (got.nextCursor === undefined) return undefined;
        cursor = got.nextCursor;
      }
      return undefined;
    },
  });
}

type OwnerProof = ReturnType<AgentLinkClient['ownerProof']>;

/**
 * PROOF-ADD-OWN-a (08 §1 "Add proof"; 04 §2.5.3): what the Add proof routes (api/proofs-add.ts) may
 * call: core's owner proof flow (prepare always makes one pending request and signs nothing; send
 * runs only a request the owner approved in the pay sheet, once; cancel takes authority away) and
 * the contact's shown name. Never the store, the KeyStore or a signer; never an MCP tool (I-4).
 */
export interface LocalUiProofAddPort {
  prepare(input: {
    readonly envelopeId: string;
    readonly requestId: string;
    readonly requestReceipt: boolean;
  }): ReturnType<OwnerProof['prepare']>;
  send(approvalId: string): ReturnType<OwnerProof['send']>;
  cancel(approvalId: string): ReturnType<OwnerProof['cancel']>;
  /** The contact's shown name by the 11 §5.2 rule (appContactName); null when not a contact. */
  contactName(contactId: string): Promise<string | null>;
}

/** The Add proof port over `client` (a fresh frozen object of bound calls). */
export function proofAddPort(client: AgentLinkClient): LocalUiProofAddPort {
  return Object.freeze<LocalUiProofAddPort>({
    prepare: (input) => client.ownerProof().prepare(input),
    send: (approvalId) => client.ownerProof().send(approvalId),
    cancel: (approvalId) => client.ownerProof().cancel(approvalId),
    async contactName(contactId) {
      const contact = (await client.contacts.list()).find((c) => c.id === contactId);
      return contact === undefined ? null : appContactName(contact.display);
    },
  });
}

/**
 * PROOF-ADD-OWN-a (0.5.22 T4-d "Get free test credits"): the credits read and the AGREE-CREDITS
 * free test credits claim (LocalUiOptions `freeCredits`: the same claimer as the AI's first proof;
 * testnets only, once per agent and vault, the faucet's own limits). No new money path.
 */
export interface LocalUiFreeTestCreditsPort {
  /** Core `proofs.creditsBalance` (read only). */
  credits(): Promise<CreditsView>;
  /** The claim for one chain; `none` when there is no claim here. */
  claim(chainId: number): Promise<'added' | 'paused' | 'none'>;
}

/** The free test credits port, or undefined without a claim on this machine. */
export function freeTestCreditsPort(
  client: AgentLinkClient,
  claim: ((chainId: number) => Promise<'added' | 'paused' | 'none'>) | undefined,
): LocalUiFreeTestCreditsPort | undefined {
  if (claim === undefined) return undefined;
  return Object.freeze<LocalUiFreeTestCreditsPort>({
    credits: () => client.proofs.creditsBalance(),
    claim: (chainId) => claim(chainId),
  });
}

export interface LocalUiContext {
  /**
   * AGREE-NODE (D-160; 08 §1 "Ask to confirm"): core's terms calls for the terms routes only
   * (api/terms.ts); absent when not set up.
   */
  readonly terms?: LocalUiTermsPort;
  /** PROOF-ADD-OWN-a: Add proof on the owner's own sent messages (api/proofs-add.ts only). */
  readonly proofAdd?: LocalUiProofAddPort;
  /** PROOF-ADD-OWN-a: Get free test credits (api/proofs.ts free-credits route only). */
  readonly freeTestCredits?: LocalUiFreeTestCreditsPort;
  /**
   * W4-SHELL-V2 (08 §1, proposed): the app host's UI settings (Under the hood, the section menu),
   * for api/ui-settings.ts only; absent outside the app host. Allowlisted booleans only.
   */
  readonly uiSettings?: LocalUiSettingsDesk;
  /**
   * N4 (PLAN-NOTIFY §3.1): the open ID's notification store (kind, ref, count and times only), for
   * api/notifications.ts only. Absent: the bell lists nothing.
   */
  readonly notifications?: LocalUiNotificationsDesk;
  /**
   * U3-g-b: present only while the app host has no agent yet: true when first run cannot set up an
   * owner here (an owner or any agent folder exists). `GET /api/ui/first-run` answers from it.
   */
  readonly setupBlocked?: () => Promise<boolean>;
  /** Read-only access to the agent's core; undefined when not set up. */
  readonly client: LocalUiReadClient | undefined;
  /** M1-11c-a4c: the credits moves for the owner routes; undefined when not set up. */
  readonly credits?: LocalUiCreditsPort;
  /**
   * WP-11: true when the open agent can save a recovery kit here (LocalUiOptions `recoveryKit`); the
   * source itself stays with the server.
   */
  readonly recoveryKitAvailable?: boolean;
  /**
   * WP-R2b (04 §2.3.3 "Kit record"): the kit record and Show in Finder for it, built by the server
   * where an ID can save a kit here or in the app host (approval-server.ts backupDeskOf). Reads only;
   * it signs nothing and never answers a path. Absent: the record reads as `unreadable`.
   */
  readonly backup?: LocalUiBackupDesk;
  /**
   * REL051-A34: the in-app preview's checked read (local-ui/read-preview.ts with the server's home
   * folder). Absent: the route uses readSavedText with the OS user's home.
   */
  readonly previewRead?: (
    inboxFolder: string,
    savedName: string,
    limits: PreviewReadLimits,
  ) => Promise<PreviewReadOutcome>;
  /** W4-FILES-SAVE: saving a received file, for the save owner route; undefined when not set up. */
  readonly fileSave?: LocalUiFileSavePort;
  /**
   * PROOF-LIST-DETAIL: Check proof and Save proof file (api/proofs.ts) only; absent when not set up
   * or when the CLI wired no proof platform (LocalUiOptions `proofs`).
   */
  readonly proofPacks?: LocalUiProofPackPort;
  /**
   * UX2-d1: accepting an invite, for the accept owner route only; undefined when not set up. Its
   * pairing step runs only after core used an owner-signed, applied approval (I-4).
   */
  readonly invites?: LocalUiInviteAcceptPort;
  /** The agent and its owner; undefined when no identity or owner is set up. */
  ownerContext(): Promise<ApprovalContext | undefined>;
  /** core `ownerActions.apply`: verifies the owner signature, then applies (I-4). */
  applyOwnerAction(signed: {
    readonly body: JsonObject;
    readonly sig: string;
  }): Promise<OwnerActionOutcome>;
  /** The clock in milliseconds. */
  now(): number;
  /**
   * M1-11s-a-d: the bounded, cached health read (api/health.ts createHealthReader). Fixed fields
   * only; never rejects.
   */
  readonly health?: () => Promise<LocalUiHealthBody>;
  /**
   * NET-ROUTE (08 §1 Message network): the bounded network view read (network-view.ts), for
   * `GET /api/ui/network` only. Fixed fields only; contacts' hosts only when asked. Absent: needs_setup.
   */
  readonly network?: (options: { readonly contactHosts: boolean }) => Promise<LocalUiNetworkBody>;
  /**
   * NET-OWNER-SET: the reads of the server-list routes (serverListPort), for
   * `POST /api/ui/network/servers`, `/reset` and `GET /api/ui/network/progress` only. Absent: those
   * routes answer `needs_setup`.
   */
  readonly serverList?: LocalUiServerListPort;
  /**
   * U3-c (D-138, 08 §1): the Agents list of the app host, for `GET /api/ui/agents` only; absent
   * outside the app host (an approval page opened by an MCP process stays bound to its agent). Reads
   * only: it lists, it never opens, switches or writes.
   */
  readonly agents?: LocalUiAgentsDesk;
  /** WP-P2: every ID's people for `GET /api/ui/people` (api/people-all.ts); app host only. Reads only. */
  readonly peopleAll?: LocalUiPeopleAllDesk;
  /** REL051-RET1: the sizes behind `GET /api/ui/storage` (api/storage.ts); app host only. Reads only. */
  readonly storage?: LocalUiStorageDesk;
  /**
   * RET-4 (D-148; 04 §4.2): Delete history for this request's page session only (history-desk.ts).
   * Set by the server on the history routes and the finish route; never on any other route.
   */
  readonly historySession?: LocalUiHistorySession;
  /**
   * RET-4 (08 §1 "Free up space"): Show in Finder for the configured Inbox folder (no input; the
   * folder is the rules' own setting, resolved and checked; never a path from the page).
   */
  readonly revealInbox?: () => Promise<
    'shown' | 'not_found' | 'refused' | 'unavailable' | 'not_opened'
  >;
  /**
   * FILES-REVEAL (08 §1): Show in Finder for the open ID's own pinned Send folder (no input; the
   * folder comes from the verified policy, never from the page).
   */
  readonly revealSendFolder?: () => Promise<
    'shown' | 'not_found' | 'refused' | 'unavailable' | 'not_opened'
  >;
  /** DESK051-UPD: Settings > Updates (api/app-update.ts); the desktop app's host only. */
  readonly appUpdate?: LocalUiAppUpdateDesk;
  /**
   * U3-d (D-138, 08 §1): the open agent and saving a verified label, for the owner routes of
   * api/agents-manage.ts and api/apps.ts only; absent outside the app host. It signs nothing: a
   * label is written into config.json only after core applied the signed `agent.label` (07 §9.1).
   */
  readonly agentsManage?: LocalUiAgentsManage;
  /**
   * U3-invite (08 §4): the app host's waiting invite, for the join routes only (api/join.ts);
   * absent outside the app host. It holds the link in memory and answers the screen only the state,
   * the public inviteId and the display fields; it signs nothing.
   */
  readonly join?: JoinDesk;
  /**
   * U3-invite-b (06 §6, 08 §4, Decision 37; proposed): one short pass for the join screen while it
   * waits for the inviter's answer, only when no other process holds the agent's publisher lease (it
   * takes the lease, fetches and processes, delivers due rows and releases it). In the app host
   * only; never throws. The same follower also runs the server's after-read passes
   * (local-ui/pairing-follow.ts).
   */
  readonly followPairing?: () => Promise<unknown>;
  /**
   * U3-f (08 §1 "AI apps"): the CLI's harness desk for the AI apps routes (api/apps.ts) only. It
   * writes only through a plan's `commit`, which the apply and disconnect routes call after the
   * owner signed the change and core applied it.
   */
  readonly aiApps?: LocalUiAiApps;
}

/** U3-c: one agent in `GET /api/ui/agents`. Never a path, an agent ID or a key. */
export interface LocalUiAgentView {
  readonly name: string;
  /** Plain text: the owner's label from config.json (display only), else the name. */
  readonly label: string;
  /** A verified `agent.label` exists (U3-d); false: shown under its folder name. */
  readonly labelled: boolean;
  readonly current: boolean;
  /** False when the agent's config cannot be read: listed, never opened. */
  readonly available: boolean;
  /** "Removal not finished" (07 §9.1 `removing`, or in the owner's revoked list). */
  readonly removing: boolean;
  /** WIN-BROKEN-ID: the ID's key is missing from this computer (it can't be opened here). */
  readonly broken?: boolean;
  /** Active contacts; null when the store cannot be read just now. */
  readonly contacts: number | null;
  /** W4-LIVE-STATUS (D-143): an MCP session row of this agent is live (never the lease, 06 §6). */
  readonly running: boolean;
  /**
   * W4-LIVE-STATUS (D-143; 08 §1 "Live AI-app status"): the agent's live state, its newest last seen
   * while not live, and per AI app (detected, with an entry, or with a live session) its state.
   * Built through the one allowlist (live-status.ts liveAgentRecord).
   */
  readonly state: LiveAgentState;
  readonly lastSeenAt?: number;
  readonly apps: readonly LiveAppRecord[];
}

/** U3-c: the body of `GET /api/ui/agents` in the app host. */
export interface LocalUiAgentsList {
  readonly generation: number;
  /** The open agent's name and label; null when none could be opened. */
  readonly current: string | null;
  readonly label: string | null;
  readonly agents: readonly LocalUiAgentView[];
}

/** U3-c: what the agents read route may call (built by the server over the app host). */
export interface LocalUiAgentsDesk {
  list(): Promise<LocalUiAgentsList>;
}

/**
 * U3-d: what the rename and AI apps routes may call (built by the server over the app host).
 * W4-ONE-TOUCH: creating an agent is no longer here; the server's create-agent gate does it (04 §2.8).
 */
export interface LocalUiAgentsManage {
  /** The open agent's folder name; undefined when none is open. */
  current(): string | undefined;
  /** After core applied the signed `agent.label`: writes config.json `label` (07 §9.1). */
  labelSaved(name: string, label: string): Promise<void>;
}
