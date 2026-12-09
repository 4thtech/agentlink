// @4thtech-io/node: Node implementations (07 §1). M1-8a: the OS keychain KeyStore (04 §2.2, 07 §9).
// The SQLite Store (M1-8b), the owner passphrase store (M1-8c), the local approval server (M1-8d)
// and the file KeyStore (M1-8f) land with their backlog tasks.
//
// This entry is the fence around the agent seed (04 §8.1, IR-M1-8a-1 M-2): it exports only opaque
// entry points. The raw keychain backend, account names and the store key stay inside the package
// (fence.test.ts checks the exact export list).
export const packageName = '@4thtech-io/node';

export { NodeKeyStoreError, type NodeKeyStoreErrorCode } from './errors.js';
export {
  KEYCHAIN_SERVICE,
  assertAgentId,
  selectKeyStoreBackend,
  type KeyStoreBackendKind,
  type KeyStoreSelection,
  type KeychainProbe,
  type ProbeOptions,
} from './keychain.js';
export {
  createFileKeyStoreAgent,
  createOsKeychainAgent,
  openAgentKeyStore,
  probeOsKeychain,
  type KeychainKeyStoreOptions,
  type OpenAgentKeyStoreOptions,
} from './keychain-keystore.js';
// W4-RENAME-REACHES-CONTACTS (D-141): the opaque key-items token of a KeyStore this package opened,
// for the app host's rename gesture (LocalUiOptions `epochKeys`). The control itself is not exported.
export { epochKeysOf, type AgentEpochKeys } from './key-epoch.js';
// M1-8f (04 §2.8, D-54): the passphrase-locked file KeyStore for headless machines. Only the unlock
// and passphrase-change entry points and an opaque handle: no kek, file reader, directory or KDF seam.
export {
  PASSPHRASE_ENV,
  PASSPHRASE_FILE_ENV,
  changeFileKeyStorePassphrase,
  unlockFileKeyStoreAgent,
  type FileKeyStoreSetupOptions,
  type FileKeyStoreWarning,
  type UnlockedFileAgent,
} from './file-keystore.js';
// M1-8c: owner steps at a TTY prompt (04 §2.2, §2.5, D-67). Only the prompting entry points are
// exported: no OwnerKeyStore, session, owner item or presence argument is reachable from here.
export {
  initOwner,
  type OwnerInitOptions,
  type OwnerInitResult,
  type OwnerSetupOptions,
} from './owner-init.js';
// M1-9t (D-78): `owner add-agent` signs a further agent's first card with the existing owner key, at
// the same TTY prompt; the owner store and session stay inside the package.
// M1-9x: with no local agent naming the owner, add-agent takes the owner keys from the owner item;
// hasOwnerOnMachine is a store-only check (no secret read, nothing unlocked) for doctor and messages.
export {
  addAgentToOwner,
  hasOwnerOnMachine,
  type AddAgentOptions,
  type AddAgentResult,
  // U3-d: removes the keychain items of an agent the app just created and could not complete.
  discardNewOsKeychainAgent,
} from './owner-add-agent.js';
// WIN-BROKEN-ID: an ID folder whose key is missing (a yes/no probe; the leftover items after the
// folder was set aside, refused while the seed is here). Nothing secret leaves the package.
export {
  eraseOsBrokenAgentItems,
  osAgentIdentityMissing,
  osAgentSeedMissing,
} from './broken-id.js';
// M1-9z: `owner change-code` re-wraps the owner seed under a new generated master code, at the same
// TTY prompt; the owner identity does not change and nothing secret leaves the package.
export {
  changeOwnerCode,
  hasUnfinishedOwnerCodeChange,
  type ChangeOwnerCodeOptions,
  type ChangeOwnerCodeResult,
} from './owner-change-code.js';
// M1-8h: `owner init` signs the agent's first card; the caller passes core's IdentityService. Only
// types: the restricted session stays inside the package (owner-first-card.ts).
export type {
  FirstAgentCard,
  FirstCardIdentity,
  FirstPolicy,
  FirstPolicyActions,
} from './owner-first-card.js';
// M1-36b-2: the first rules (the Send folder) signed in the same entry; only the result type.
export type { SendFolderResult } from './owner-first-policy.js';
// M1-11b-6: whether the first-run page may offer owner setup (no owner anywhere: card, owner items,
// file-KeyStore owner files). A store-only boolean like hasOwnerOnMachine; the keychain seam stays.
export { ownerSetupAvailable } from './owner-setup.js';
// UX1113-R1 (D-147; 06 §8): `agentlink restore` on this user's keychain, home and own TTY prompt.
// The engine, its seams and the restore-only owner session stay inside the package.
export {
  restoreInTerminal,
  restoreHoldHere,
  type FirstRunHold,
  type RestoreError,
  type RestoreTerminalText,
  type TerminalRestoreOutcome,
} from './recovery-kit-restore.js';
export {
  performOwnerOperation,
  type OwnerOperationItem,
  type OwnerSignature,
} from './owner-operation.js';
export {
  updateContactDetailsAtTerminal,
  type ContactDetailsAtTerminalInput,
  type RelayMigrationOutcome,
} from './owner-relay-migration.js';
// NET-CLI (D-158; 06 §8): `agentlink owner servers set | reset` † on this user's keychain and own
// TTY prompt, and the server test for `owner servers test` (no presence). The planner, the signing
// piece and the seam variant stay inside the package.
export {
  changeServersAtTerminal,
  type ServerChangeRequest,
  type ServerChangeReview,
  type ServersAtTerminalInput,
  type ServersAtTerminalOutcome,
} from './owner-server-change-terminal.js';
export { testOwnServers } from './local-ui/api/network-test.js';
export {
  LOCAL_APPROVAL_LIFETIME_S,
  MAX_APPROVAL_BATCH_ITEMS,
  decideReviewedApprovals,
  type ApprovalContext,
  type ReviewedApproval,
} from './owner-approval.js';
// M1-8d: the local approval server (08 §1). Only the entry point and its types: the owner store,
// browser opener and notifier seams stay inside the package (startApprovalServerWith). WP-D3: the
// desktop app's core passes a link sink (its private pipe) in place of the OS browser opener.
export {
  APPROVAL_SERVER_HOST,
  startApprovalServer,
  startApprovalServerWithLinkSink,
  type ApprovalDetails,
  type ApprovalForDecision,
  type ApprovalServer,
  type ApprovalServerEvent,
  type ApprovalServerOptions,
  type ApprovalServerSource,
  type DesktopAlertState,
  type PendingApprovalView,
} from './approval-server.js';
// NOTIFY-ALL-IDS: the OS notification, for `agentlink mcp`'s alerts about another ID.
export { osNotifier, type OsNotifier } from './approval-os.js';
// Windows system programs (cmd.exe, rundll32.exe, tasklist.exe) by full path, for the CLI.
export { DEFAULT_WINDOWS_ROOT, windowsRoot, windowsSystemProgram } from './windows-system.js';
// M1-11s-b: what the caller wires into the local UI (D-118): the app's in-memory files and the
// agent's core client. The route registry and the presence gate stay inside the package.
export type {
  LocalUiAssets,
  LocalUiContext,
  LocalUiOptions,
  LocalUiOwnerSetup,
  // WP-11 (D-117 A): the open agent's recovery-kit source for the app host's Back up page.
  LocalUiRecoveryKitSource,
  // PROOF-LIST-DETAIL: the proof platform's pack half (savePack, verify) for Check and Save proof.
  LocalUiProofPlatform,
} from './local-ui/context.js';
// U3-f (06 §7 "The app as a second path"): the AI apps seam the CLI implements over its harness
// code (the one config writer); the routes, the changeId and the signing stay inside the package.
export type {
  LocalUiAiAppEntryState,
  LocalUiAiAppPlan,
  LocalUiAiApps,
  LocalUiAiAppView,
  LocalUiAiAppWrite,
  LocalUiAiAppForm,
  LocalUiAiAppPlanRequest,
  LocalUiDesktopAppState,
  LocalUiLauncherChange,
} from './local-ui/context.js';
// U3-c (D-138, 08 §1): the app host's seams the CLI implements (the agent folders, opening an agent);
// the generation, the switch gate and the route stubs stay inside the package.
export type {
  AgentDirectory,
  AgentDirectoryEntry,
  AgentDirectoryStats,
  AppHostAgent,
  AppHostFirstRun,
  AppHostOptions,
  // U3-invite (08 §4): the handoff record the CLI keeps at ~/.agentlink/app-host.json.
  AppHostHandoffRecord,
  AppHostHandoffRecordValue,
} from './local-ui/app-host.js';
// U3-e (04 §2.5 "Removing an agent"): the removal seam the CLI implements (the folder lock, the
// agent opened for its removal, the revoked list). The KeyStore erase API stays inside the package.
export type {
  AgentRemovalPort,
  RemovalAgent,
  RevokedListEntry,
} from './local-ui/api/agents-remove.js';
// U3-c (06 §6): the shared agent folder lock every process holds while an agent is open, and the
// read-only look at an agent's store for the Agents list (clear columns only, no key).
export {
  AGENT_OPEN_LOCK_FILE,
  AgentFolderLockError,
  holdAgentFolderShared,
  withAgentFolderExclusive,
  type AgentFolderLock,
  type AgentFolderLockErrorCode,
} from './agent-folder-lock.js';
export {
  peekAgentStore,
  type AgentLastSeen,
  type AgentLiveSession,
  type AgentStorePeek,
} from './agent-peek.js';
// REL051-RET1: the read-only sizes of an ID's store and of the Inbox folder (Settings, Storage).
export { peekStorageUsage, type StoragePerContact, type StorageUsage } from './storage-usage.js';
// RET-3 (D-148; 04 §4.2): a saved Inbox file to the OS Trash, only while unchanged; never deleted.
export {
  moveToTrash,
  placeNoReplace,
  trashSavedFile,
  type SavedFileExpectation as TrashSavedFileExpectation,
  type TrashOptions,
  type TrashOutcome,
  type TrashSavedFileInput,
} from './trash.js';
// DESK051-UPD: Settings > Updates in the desktop app (the desktop host builds the desk);
// REL051-UPD2: and in the browser app (apps/cli/src/runtime/npm-update-check.ts).
export {
  APP_UPDATE_CHECK_PATH,
  APP_UPDATE_INSTALL_PATH,
  APP_UPDATE_PATH,
  APP_UPDATE_RESTART_PATH,
  type AppUpdateInstall,
  type AppUpdateState,
  type AppUpdateView,
  type LocalUiAppUpdateDesk,
} from './local-ui/api/app-update.js';
// W4-LIVE-STATUS (04 §2.5): the signal-0 check of an MCP session row's pid.
export { pidAlive } from './pid-alive.js';
// M1-11s-a-d: the caller's health source for the status bar's health read.
export type {
  LocalUiDataFolder,
  LocalUiHealthSnapshot,
  LocalUiHealthSource,
} from './local-ui/api/health.js';
// M1-8b: the agent's local SQLite store and the cipher of its `enc` columns (07 §3). The store key
// stays inside the package: the entry returns only the Store and the cipher (fence.test.ts).
export { NodeStoreError, type NodeStoreErrorCode } from './store-errors.js';
export { openAgentStore, type AgentStore, type AgentStoreOptions } from './agent-store.js';
export type { AgentStoreCipher } from './store-cipher.js';
// M1-5b-b: the relay I/O of @4thtech-io/transport-nostr's RelayPool (07 §4.2). The CLI wiring (M1-9a)
// injects them; their test seams (a CA, a route to a local port, an injected lookup) stay inside.
export {
  NIP11_TIMEOUT_MS,
  nodeHostResolver,
  nodeNip11Fetcher,
  nodeRelayConnector,
} from './relay-io.js';
// RELAY-SHARED-CONN L3 (D-159): one relay link per computer. The factory picks the shared link with a
// direct fallback (AGENTLINK_SHARED_RELAYS on) or the direct connector (off, the 0.5.18 default); the
// returned link gives the hand-over and the doctor status. Its test seams (lstat, uid, tmpdir, an
// injected direct connector) stay inside.
export {
  SHARED_RELAYS_DEFAULT,
  SHARED_RELAYS_ENV,
  createRelayConnector,
  sharedRelaysEnabled,
  type CreateRelayConnectorOptions,
  type RelayConnectorChoice,
  type SharedLinkRole,
  type SharedRelayLink,
  type SharedRelayStatus,
} from './shared-relay-link.js';
// RELAY-SHARED-CONN L4: one shared relay link per long-running process (MCP, desktop host).
export {
  closeProcessRelayLink,
  probeSharedRelayLink,
  processCheckServed,
  processPoolConnector,
  processSharedLinkView,
  startProcessRelayLink,
  type ProcessRelayLinkOptions,
  type SharedLinkView,
} from './shared-relay-process.js';
// M1-15: the SSRF-safe download (DNS-pinned, 04 §4) and the allowed-folder and inbox file guards.
// The test seams (an injected lookup, a CA, a route to a local port) stay inside.
export {
  SAFE_FETCH_TIMEOUT_MS,
  SafeFetchError,
  nodeSafeFetch,
  type SafeFetch,
  type SafeFetchErrorCode,
  type SafeFetchOptions,
  type SafeFetchResult,
} from './safe-fetch.js';
// M1-4a (IR-M1-4a-1 M-1): the address-checked fetch for chain RPC requests (no lookup, CA or route
// seam).
export {
  RPC_FETCH_MAX_BYTES,
  RpcFetchError,
  nodeRpcFetch,
  type RpcFetch,
  type RpcFetchErrorCode,
} from './rpc-fetch.js';
export {
  AllowedPathError,
  createInboxFile,
  openAllowedFile,
  resolveAllowedFile,
  type AllowedFile,
  type AllowedPathErrorCode,
  type AllowedPathOptions,
} from './allowed-path.js';
// W4-AUTO-SAVE (D-142, 04 §4.1): the Inbox folder rules, the held directory, the quarantine mark and
// the free-space read, for the files platform's every save.
export {
  freeBytes,
  inboxFolderProblem,
  openInboxDir,
  quarantineMark,
  type InboxDir,
  type InboxFolderProblem,
  type InboxFolderRulesInput,
} from './inbox-folder.js';
// FILES-AI-1 (D-152; 06 §2.3 "Send by content"): the Attach writer, for the runtime's files platform
// (core's `sendMessage` with `contentFile`). It writes only into the ID's own pinned Send folder
// among the verified policy's folders; fixed refusal codes, nothing logged. Exported only in the form
// whose budget `reserve` is required; the optional form stays inside for the attach route.
export {
  ownSendFolder,
  writeSendFolderContentFile as writeSendFolderFile,
  type SendFolderWrite,
  type SendFolderWriteRefusal,
} from './send-folder-file.js';
// M1-36b-2-c: the Send folder for an agent that already has its card (`policy allow-send-folder`
// †). The owner signs through the given owner operation (performOwnerOperation); the folder checks
// and the byte-exact policy check stay inside.
export {
  setUpSendFolder,
  type SendFolderSetupActions,
  type SendFolderSetupOptions,
  type SendFolderSetupResult,
} from './owner-send-folder.js';
// DESK-D12c (04 §2.3.4, D-145 phase 2): the desktop app's native presence helper, for the desktop
// host (apps/cli/src/desktop/host-main.ts passes it to the approval server as `nativePresence`).
export {
  desktopNativeHelper,
  type NativeAvailability,
  type NativeHelper,
  type NativeReason,
  type NativeUnavailableReason,
  type NativeUiState,
} from './owner-native-helper.js';
