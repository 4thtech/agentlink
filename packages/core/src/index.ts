// @4thtech-io/core: AgentLinkClient, the Store and ApprovalChannel interfaces, identity and contacts
// (M1-7a). The key interfaces (KeyStore, OwnerKeyStore, OwnerSession) are in @4thtech-io/crypto (G-2).
export const packageName = '@4thtech-io/core';

export { AgentLinkClient, type AgentLinkClientOptions } from './client.js';
export type {
  ApprovalChannel,
  ApprovalChannelStatus,
  ApprovalRequest,
  ApprovalTicket,
} from './approval-channel.js';
export {
  IdentityService,
  RENAMES_PER_DAY,
  RENAME_WINDOW_SECONDS,
  type RenameAllowance,
  type FingerprintForms,
  type OwnFingerprints,
  type IdentityView,
  type InitIdentityInput,
  type RotateIdentityInput,
  type SendState,
} from './identity.js';
export type { CardInput, SignedCard, StoredCard } from './card.js';
export {
  ContactBook,
  type CardUpdateInput,
  type CompletePairingInput,
  type ContactCheckOutcome,
  type ContactStatus,
  type ContactView,
  // W5-INVITE-FEEDBACK: an accept that waits for the inviter's answer.
  type ConnectingContact,
  type InboundCard,
  type InboundScreen,
  type InboundSender,
  type PairingCompletion,
  type PairingState,
  type PreparedCardUpdate,
  type PreparedCompletion,
  type PreparedStage,
  type ProofPackSigner,
  type StagePairingInput,
  type StagedPairing,
} from './contacts.js';
export {
  EnvelopeService,
  MAX_WRAP_CHECKS,
  PROCESS_BATCH,
  UNOPENED_TYPE,
  type BuildEnvelopeInput,
  type BuiltEnvelope,
  type EnvelopeDestination,
  type InboundOutcome,
  type InboundPairing,
  type InboundReason,
  type PairingHandler,
  type PairingOutcome,
  type InboundReport,
  type ReceiveInput,
  type ReceiveResult,
  type ReceiveStatus,
} from './envelopes.js';
// M1-7c: invites and pairing (04 §3.6, §3.6.1, D-69).
export {
  PairingService,
  type AcceptInviteInput,
  type AcceptInviteResult,
  // U3-invite: Accept step 1 alone, for `agentlink join` and the app host's waiting invite.
  checkInviteLink,
  // W4-SHORT-INVITE / W4-INVITES-LIST (D-139): the drop fetcher of a short link, and an open invite.
  shortInviteFetcher,
  type OpenInvite,
  type UsedInvite,
  type InviteLinkResult,
  type CheckedInviteLink,
  type CreateInviteInput,
  type CreatedInvite,
  type OwnerSafetyCode,
  type PendingContact,
} from './pairing.js';
export {
  TOP_UP_MAX_USD,
  TOP_UP_MIN_USD,
  TOP_UP_PRESETS_USD,
  buildTopUpLink,
  suggestTopUpUsd,
  type TopUpLinkInput,
} from './top-up-link.js';
export {
  INVITE_INFLATE_SLICE_BYTES,
  INVITE_LINK_PREFIX,
  INVITE_MAX_JSON_BYTES,
  INVITE_MAX_PAYLOAD_CHARS,
  SHORT_INVITE_LINK_CHARS,
  clearShortInviteCache,
  decodeInviteLink,
  encodeInviteLink,
  encodeInvitePayload,
  encodeShortInviteLink,
  resolveInviteLink,
  shortInviteSecretOf,
  type DecodeInviteOptions,
  type ShortInviteFetch,
} from './invite-link.js';
// UX2-d1: the accept-invite approval action and the share text, one for every surface.
export {
  acceptInviteAction,
  acceptInviteApprovalSummary,
  acceptInviteSummary,
  inviteShareText,
  type AcceptInviteAction,
} from './invite-accept-action.js';
export {
  openPairingMessage,
  recomputeSafetyCode,
  verifyPairingTranscript,
  type OpenedPairingMessage,
  type PairingTranscript,
} from './safety-code.js';
// M1-7c-b: `contact.check` verification (04 §2.5.1, §3.6.1); applied by contacts.applyContactCheck.
export {
  checkContactCheckObject,
  storedContactCheckHolds,
  verifyContactCheck,
  type ContactCheckContext,
  type ContactCheckRefusal,
  type ContactCheckVerdict,
  type PairingDigestLookup,
} from './contact-check.js';
export {
  appContactName,
  isOwnIdName,
  isRestrictedAlias,
  renderContactName,
  restrictName,
} from './names.js';
export {
  computeActionDigest,
  ownerActionHash,
  ownerActionSigningParts,
  parseOwnerActionText,
  verifyOwnerAction,
  verifyOwnerActionText,
  verifyStoredOwnerAction,
  type ApprovalRequestView,
  type ItemRefusal,
  type ItemRefusalReport,
  type OwnerActionCheckContext,
  type OwnerActionRefusal,
  type OwnerActionVerdict,
} from './owner-action.js';
export {
  OwnerActions,
  type ApprovalCheck,
  type ApprovalReading,
  type OwnerActionOutcome,
  type PolicyRecovery,
  type PolicyVersionMark,
  type ReceiptsKeptMark,
  // U3-d (D-138): the agent's verified label.
  LABEL_RECORD,
  type LabelReading,
} from './owner-actions.js';
// SEC-RESTORE-GUARD (D-156): the restore mark a runtime supplies and the guard's rules.
export {
  RESTORE_CLOCK_SKEW_SECONDS,
  RESTORE_GUARD_SECONDS,
  readRestoreState,
  requestedBeforeRestore,
  restoreWindowOpen,
  restoredReplay,
  type RestoreMark,
  type RestoreReason,
  type RestoreState,
} from './restore-guard.js';
// DEVICES-INTERIM: this ID in use on another computer (the local app's notice, `doctor`).
export {
  OTHER_INSTALL_NOTICE_SECONDS,
  OTHER_INSTALL_SKEW_SECONDS,
  type DevicesState,
  type DevicesView,
  type InstallIdSource,
} from './devices.js';
// M1-11r-b (D-118; 04 §2.5.1; 06 §3): unsigned owner-action bodies for the local UI server to sign
// after presence. Owner surfaces only: no MCP tool uses them (I-4).
export {
  CONTACT_RULE_FIELD_LOOSENING,
  POLICY_EDIT_WARNING_CODES,
  POLICY_FIELD_LOOSENING,
  PREPARED_OWNER_ACTION_LIFETIME_SECONDS,
  buildOwnerActionBody,
  mergePolicyPatch,
  newOwnerActionNonce,
  policyEditWarnings,
  type BuiltOwnerAction,
  type FieldLoosening,
  type OwnerActionBodyInput,
  type PolicyEditOptions,
  type PolicyEditWarning,
  type PolicyEditWarningCode,
  type PreparableOp,
  type PreparedOwnerAction,
  type PreparedPolicyEdit,
  type PrepareRefusal,
} from './owner-prepare.js';
// M1-9i-a (D-115; 04 §2.2, §2.5.1; 07 §3.4, §5.6): own storage as the owner signed it.
export {
  OwnStorage,
  STORAGE_MARK_ITEM,
  brokenOwnStorageAdapter,
  credentialDigestsEqual,
  decodeStorageMark,
  encodeStorageMark,
  isBrokenOwnStorageAdapter,
  storageCredentialItem,
  type OwnStorageKeys,
  type OwnStorageProblem,
  type OwnStorageState,
  type OwnStorageStatus,
  type OwnStorageTest,
  type OwnStorageTestCode,
  type OwnStorageTestInput,
  type StorageMark,
} from './own-storage.js';
export {
  BUDGET_WINDOW_SECONDS,
  FAIL_CLOSED_CONTACTS,
  FAIL_CLOSED_LIMITS,
  FAIL_CLOSED_OUTGOING,
  FAIL_CLOSED_PROOF_CEILINGS,
  POLICY_DEFAULTS_EFFECTIVE,
  budgetSpentMicros,
  evaluate,
  evaluateFileSend,
  evaluateOutgoing,
  evaluateProof,
  outgoingCaps,
  policyLimits,
  proofCeilings,
  type BudgetEntryView,
  type BudgetLedgerView,
  type EffectivePolicy,
  type FileSendAction,
  type FileSendEvaluation,
  type FileSendRefusal,
  type FileStorage,
  type PolicyAction,
  type PolicyContext,
  type PolicyDecision,
  type PolicyDocument,
  type PolicyLimits,
  type PolicyProblem,
  type OutgoingAction,
  type OutgoingEvaluation,
  type OutgoingLimit,
  type OutgoingUsage,
  type ProofAction,
  type ProofCeiling,
  type ProofEvaluation,
  type ProofTrigger,
} from './policy-engine.js';
// SEC-OUTBOUND-CAPS (D-156): the outgoing usage over the rolling 24 h window, read in a transaction.
export {
  OUTGOING_WINDOW_SECONDS,
  outgoingUsage,
  recordOutgoing,
  type OutgoingUsageDetail,
} from './outgoing-limits.js';
export {
  checkAndReserveProof,
  readBudgetLedger,
  releaseProofReservation,
  settleProofCharged,
  type ProofCheck,
  type ProofReservation,
  type ReleaseOutcome,
} from './budget.js';
export {
  AUTO_ACCEPT_USD_CURRENCIES,
  checkCommitmentBinding,
  commitmentParts,
  commitmentVoidedByPolicy,
  evaluateCommitment,
  isCommitmentAction,
  isStatementCommitment,
  policyDocumentHash,
  recheckCommitmentGrant,
  type AutoAcceptMiss,
  type CommitmentBinding,
  type CommitmentBindingRefusal,
  type CommitmentVoidReason,
  type CommitmentEvaluation,
  type CommitmentFacts,
  type CommitmentGrant,
  type CommitmentPart,
  type GrantRecheck,
} from './commitments.js';
export {
  ApprovalService,
  feeContextFromQuote,
  type ApprovalAuthorization,
  type ApprovalRefusal,
  type ApprovalRequestInput,
  type ApprovalResume,
  type ApprovalState,
  type ApprovalUse,
  type CollectOutcome,
  type FeeQuote,
  type OpenApproval,
  type PendingApproval,
} from './approvals.js';
export {
  IdempotencyService,
  type IdempotencyKey,
  type IdempotencyRun,
  type IdempotencyStart,
  type PreparedEffect,
} from './idempotency.js';
// M1-7k: the send pipeline, the Transport adapter and the outbox over the Store (07 §2, §3.2, §4).
export {
  FILE_TOO_LARGE,
  PAYLOAD_TOO_LARGE,
  POLICY_DENIED,
  SEND_LIMIT,
  SEND_TOOL,
  USE_TERMS_TOOLS,
  type SendLimitRefusal,
  type SendMessageInput,
  type SendDelivery,
  type SendMessageResult,
  type SendMessageType,
} from './send.js';
// FILES-AI-1 (D-152; 06 §2.3 "Send by content"): the checks, codes and daily budget of a file the AI
// wrote and passes as content (`sendMessage` `contentFile`).
export {
  CONTENT_FILE_BUDGET,
  CONTENT_FILE_EXTENSIONS,
  CONTENT_FILE_MAX_BYTES,
  CONTENT_FILE_MAX_NAME_CHARS,
  FILE_BUDGET,
  FILE_NAME,
  FILE_NAME_TAKEN,
  FILE_NOT_TEXT,
  FILE_TYPE,
  SEND_FOLDER_UNAVAILABLE,
  contentFileBytes,
  contentFileName,
  type ContentFileCode,
} from './files/content-file.js';
export {
  nostrTransport,
  type NostrTransportOptions,
  type RelayStatus,
  type Transport,
  type TransportDeps,
  type TransportFactory,
  type TransportSubscribeOptions,
  type TransportSyncOptions,
  type TransportUnsubscribe,
} from './transport.js';
export {
  OUTBOX_CLAIM_SECONDS,
  OUTBOX_STAGED_BATCH,
  OutboxService,
  type OutboxPeer,
  type OutboxRoute,
} from './outbox.js';
// W4-PAUSE (D-143 (5)): the owner's pause of one agent (07 §3.2 `agent_pause`; 06 §6).
export {
  AGENT_PAUSED_TEXT,
  AgentPause,
  agentPaused,
  type AgentPauseOptions,
  type PauseReading,
} from './agent-pause.js';
// W4-LIVE-STATUS (D-143): the MCP session heartbeat (07 §3.2 `mcp_sessions`, `mcp_last_seen`; 06 §6).
export {
  MCP_SESSION_BEAT_SECONDS,
  MCP_SESSION_FUTURE_LIMIT_SECONDS,
  MCP_SESSION_TTL_SECONDS,
  McpSession,
  OTHER_APP,
  mcpAppId,
  mcpPidValid,
  mcpSessionLive,
  mcpVersionOutdated,
  mcpVersionValid,
  type McpSessionOptions,
} from './mcp-session.js';
// M1-7k-b: the per-agent publisher lease (07 §3.2 `publisher_lease`; 06 §6).
export {
  PublisherLease,
  SUBSCRIPTIONS_LEASE,
  type PublisherLeaseOptions,
} from './publisher-lease.js';
export {
  ACK_KIND_RECEIVED,
  DeliveryAcks,
  MAX_ACKS_PER_PASS,
  DEVICE_RECEIPT_LABEL,
  ackPayload,
  classifyAck,
  type AckStrength,
  type DeliveryAckStatus,
} from './acks.js';
export {
  AgentRemovalService,
  REVOKE_DELIVERY_TIMEOUT_MS,
  buildAgentRevokeBody,
  verifyRevokedEntry,
  type BuiltAgentRevoke,
  type RemovalFacts,
  type RevokeDelivery,
  type RevokeDeliveryOptions,
  type RevokedEntryCheck,
} from './agent-removal.js';
export {
  CardUpdateSender,
  MAX_CARD_UPDATES_PER_PASS,
  CATCH_UP_SECONDS,
  type CardUpdateProgress,
  type CardUpdateProgressItem,
  type CardUpdateSendResult,
  type OwnerAnnounceResult,
} from './card-update.js';
// NET-OWNER-SET (D-158): the core list builder of "Use your own servers".
export {
  AUTOMATIC_SERVERS,
  MIX_IN_SERVERS,
  OWN_WITH_MIX_IN_MAX,
  SERVER_LIST_MAX,
  SERVER_LIST_MIN,
  automaticServerPlan,
  buildServerList,
  isAutomaticList,
  parseOwnServers,
  planLeaving,
  type LeavingPlan,
  type PlannedServer,
  type ServerListBuild,
  type ServerListPlan,
  type ServerListWarning,
  type ServerTestOutcome,
  type TestedServer,
} from './server-list.js';
// NET-ANNOUNCE-OPTOUT (D-158 (7)): the default and old default servers the opt-out keeps this ID off.
export { DEFAULT_AND_LEGACY_SERVERS, holdsDefaultServer } from './announce-optout.js';
// M1-7j (D-158 (5)): the servers that left the own list stay readable for 30 days.
export {
  LEAVING_SERVER_SECONDS,
  MAX_LEAVING_SERVERS,
  OWNER_CARD_UPDATE_OVERLAP_SECONDS,
  OWNER_CARD_UPDATE_SECONDS,
  TooManyPreviousError,
  type LeavingServer,
} from './leaving-servers.js';
export {
  migratedRelays,
  migrationDroppedRelays,
  needsRelayMigration,
  type RelayMigration,
} from './relay-migration.js';
// NET-PROBE / NET-STATS / NET-ROUTE: the Message network view (read-only).
export {
  LEGACY_READ_UNTIL,
  MAX_NETWORK_CONTACT_LISTS,
  NetworkService,
  networkMode,
  networkServerList,
  sharedServerCount,
  type NetworkContactList,
  type NetworkContactReach,
  type NetworkServerEntry,
  type NetworkServerKind,
  type NetworkServers,
} from './network.js';
export {
  MAX_RELAY_STATS_ROWS,
  RELAY_STATS_WINDOW_SECONDS,
  type RelayErrorClass,
  type RelayStatsView,
} from './relay-stats.js';
export {
  INBOX_PAGE_MAX_LIMIT,
  INBOX_TYPES,
  InboxService,
  PAGE_TYPES,
  type InboundPageItem,
  type InboxCounts,
  type InboxItem,
  type InboxPage,
  type InboxPageFile,
  type InboxPageItem,
  type InboxPageQuery,
  type InboxSender,
  type InboxTermsRef,
  type OutboundPageItem,
} from './inbox.js';
export {
  DEFAULT_SYNC_BUDGET_MS,
  MAX_SYNC_BUDGET_MS,
  StoreSyncPersistence,
  SyncService,
  type CatchUpResult,
  type FetchSummary,
  type InboxProcessed,
  type InboxSubscription,
  type SubscribeInboxOptions,
  type SyncInboxOptions,
  type SyncInboxResult,
} from './sync.js';
export { REQUESTS_FULL, RequestsQueue, queueRefusals, type RequestEntry } from './requests.js';
// M1-32: terms and one approval per agreement (D-55; 06 §2.2a, 04 §3.4, §3.4.2).
export {
  COMMITMENT_SCOPE_SECONDS,
  PROPOSE_TERMS_TOOL,
  RESPOND_TO_TERMS_TOOL,
  TermsService,
  termsChanges,
  type AskState,
  type CommitmentCard,
  type CommitmentQuote,
  type CommitmentRecorder,
  type DeferredReceipt,
  type KnownRecord,
  type NegotiationSummary,
  type OpenOffer,
  type ProposeTermsInput,
  type ProposeTermsResult,
  type ReceiptState,
  type RecordLookup,
  type RespondDecision,
  type RespondOptions,
  type ProposeOptions,
  type RespondToTermsInput,
  type RespondToTermsResult,
  type TermsChange,
  type TermsCode,
  type TermsNeedsCredits,
  type TermsPending,
  type TermsProof,
  type TermsRejected,
  type TermsSent,
} from './terms-flow.js';
// Proofs and receipts (M1-7g; 07 §2, §6.2, §8; 06 §2.4). No salt API: salts are drawn by the chain
// package's Record builder only (04 §5, D-61).
export type {
  DepositAuthAnswer,
  DepositAuthPort,
  FreeCreditsAnswer,
  FreeCreditsPort,
  ProofChain,
  ProofKit,
  ProofsPlatform,
} from './proofs/platform.js';
// The local UI reads (M1-11r-a): proof list, credits, free test credits, activity feed, folders.
export type {
  ChainCredits,
  CreditsView,
  FreeCreditsResult,
  ProofListItem,
} from './proofs/reads.js';
export { PAGE_DEFAULT_LIMIT, PAGE_MAX_LIMIT, type Page, type PageQuery } from './paging.js';
export { PROOF_PRICE_USD_MICROS } from './proofs/price.js';
export {
  ActivityService,
  // UX1113 WP-A1: what a decided approval was about, and how a connection was made.
  type ActivityActionType,
  type ActivityApprovalAction,
  type ActivityConnectedVia,
  type ActivityContact,
  type ActivityCost,
  type ActivityEntry,
  type ActivityFile,
  type ApprovalDecision,
  type ActivityMessageStatus,
} from './activity.js';
// MSG-FILES-IO-a: the local app's read-only Messages and Files In/Out views (never a read mark).
export {
  FilesIoView,
  MessagesView,
  // UX2-f1: the activity pulse's exchange times (a contact and a time each, no content).
  PULSE_SCAN_CAP,
  // U3-flow: the live connections map's flow events (metadata only, no content).
  FLOW_SCAN_CAP,
  type FlowEvent,
  type FlowEvents,
  type FlowState,
  type Conversation,
  type ExchangeTime,
  type ExchangeTimes,
  type FilesIoViewOptions,
  type PreviewSource,
  type InboxMessage,
  type MessageBox,
  type MessageFile,
  type MessageItem,
  type ReceivedFileItem,
  type ReceivedFileState,
  type SavedNameReader,
  type SentFileItem,
  type SentFileState,
  type RelayCounts,
  type SentMessage,
  type SentStatus,
} from './ui-messages.js';
export {
  TOP_UP_CHAIN_IDS,
  TOP_UP_GAS_RESERVE_WEI,
  topUpMinimum,
  type CreditsMoveRefusal,
  type CreditsMoveResult,
  type TopUpAmount,
  type TopUpChain,
  type TopUpView,
} from './proofs/credits-move.js';
export type { FilesView, ResolvedFolders } from './files/view.js';
// M1-11r-c: the Storage page's drop meter (07 §5.4 Limits). Numbers only.
export {
  DROP_NEAR_FRACTION,
  DROP_QUOTA_WINDOW_SECONDS,
  DROP_WEEKLY_QUOTA_BYTES,
  type DropUsage,
  type DropUsageLevel,
} from './files/usage.js';
export {
  PROOF_AWAITING_PER_CONTACT,
  PROOF_LOG_CODES,
  PROOF_PENDING_PER_CONTACT,
  RECEIPT_DEADLINE_SECONDS,
  RECORD_DEADLINE_SECONDS,
  type AcknowledgeInput,
  type AcknowledgeResult,
  type CommitmentRecordResult,
  type ExportProofPackInput,
  type ExportProofPackResult,
  type NotarizeInput,
  type NotarizeResult,
  type ProofCode,
  type ProofFee,
  type ProofInboundResult,
  type ProofRejected,
  type ProofService,
  type ProofServiceDeps,
  type ApprovalEnvelopeContent,
  type ProofView,
  type ResubmitSummary,
} from './proofs/service.js';
export {
  TERMS_PAYLOAD_TYPES,
  TermsInbound,
  admitInbound,
  rebuildNegotiations,
  replayOrder,
  type Negotiation,
  type TermsAdmission,
  type TermsInboundHook,
  type TermsInboundInput,
  type TermsRecord,
  type TermsSnapshot,
} from './terms-store.js';
export { type CommitmentPartRow } from './approvals.js';
export {
  CoreError,
  InviteLimitError,
  StoreConstraintError,
  StoreUsageError,
  type CoreErrorCode,
} from './errors.js';
export * from './constants.js';
export {
  SINGLETON_SLOT,
  TABLES,
  TABLE_NAMES,
  type ColumnKind,
  type ColumnName,
  type ColumnSpec,
  type ColumnValue,
  type PrimaryKey,
  type Row,
  type Sealed,
  type StoreValue,
  type TableName,
  type TableSpec,
  type Tables,
  type UniqueSpec,
} from './store/schema.js';
export {
  rowKeyOf,
  type Condition,
  type SealContext,
  type SelectOptions,
  type Store,
  type StoreCipher,
  type StoreTx,
  type Where,
} from './store/store.js';
// M2-3a: the SQLite DDL of the logical schema, shared by the Node store and the Durable Object store.
export {
  SQL_MAX_INT,
  SQL_SECOND_LAYER_TRIGGERS,
  createSqlSchemaStatements,
  sqlColumnDef,
  sqlColumnsOf,
  sqlIdent,
  sqlMaxRowsTriggerName,
  sqlTableSpec,
  sqlUniqueIndexName,
} from './store/sql-schema.js';
// NOT FOR PRODUCTION (IR-M1-7a-1 L-6): for tests and development only. It persists nothing, so a
// restart would forget owner-action nonces, the seen-set and idempotency results. Moving it to a
// test-only subpath needs a boundary-policy change (S1): backlog M1-7a-b.
export { MemoryStore, type MemoryStoreOptions } from './store/memory-store.js';
// M1-15: pure security checks for files and downloads (04 §4). The platform halves (DNS-pinned
// fetch, realpath, exclusive inbox writes) are in @4thtech-io/node.
export {
  MAX_FETCH_REDIRECTS,
  MAX_FETCH_URL_LENGTH,
  checkFetchUrl,
  pickPublicAddress,
  resolveRedirect,
  type CheckedFetchUrl,
  type FetchUrlCheck,
  type FetchUrlRefusal,
} from './fetch-url.js';
export {
  DOWNLOAD_SUFFIX,
  FALLBACK_FILE_NAME,
  MAX_FILE_NAME_BYTES,
  hasFolderPart,
  needsDownloadSuffix,
  sanitizeFileName,
  savedFileName,
  withNameSuffix,
  withRandomNameSuffix,
} from './file-name.js';
export {
  decidePath,
  expandHome,
  isInsideFolder,
  parseAbsolutePath,
  protectedRoots,
  segmentsBelow,
  type InsideFolderOptions,
  type PathCheck,
  type PathDecisionInput,
  type PathFlavor,
  type PathRefusal,
} from './path-guard.js';
// M1-7f: files (04 §3.4, §4; 06 §2.3; 07 §5.6; D-84, D-85). The platform half (realpath, the SSRF-safe
// fetch and download, the inbox file operations) is supplied by @4thtech-io/node (M1-9d).
export type {
  DropConfig,
  FilesPlatform,
  InboxFolder,
  InboxSaveError,
  OutgoingFile,
  QuarantineMark,
  SavedFileIdentity,
  SendFolderWriteInput,
  SendFolderWriteRefusal,
  SendFolderWriteResult,
} from './files/platform.js';
// RET-3 (D-148; 04 §4.2): the owner's history delete (plan, then apply) and the Trash outcome codes.
export {
  HistoryService,
  MAX_PLAN_IDS,
  MAX_PLAN_MESSAGES,
  type HistoryDeleteInclude,
  type HistoryDeleteInput,
  type HistoryDeletePlan,
  type HistoryDeleteResult,
  type HistoryKeptReason,
} from './history/delete.js';
// RET-6 (D-148; 04 §4.2): the daily retention pass under the owner-signed `history.*`, and its preview.
export {
  HISTORY_RETENTION_BACKOFF_SECONDS,
  HISTORY_RETENTION_INTERVAL_SECONDS,
  HistoryRetention,
  historyKeepOf,
  type HistoryKeep,
  type HistoryRetentionOutcome,
  type HistoryRetentionPreview,
} from './files/retention.js';
export type { SavedFileKey, TrashSavedCounts } from './files/incoming.js';
export type { SavedFileExpectation, TrashSavedOutcome } from './files/platform.js';
// RET-2 (D-148; 07 §3.8): the saved-file index, read by the history delete (RET-3).
export {
  openSavedFile,
  type BackfillSavedFilesResult,
  type SavedFileView,
} from './files/saved-files.js';
export {
  AUTO_SAVE_CONCURRENCY,
  AUTO_SAVE_PAUSE_RECHECK_SECONDS,
  AUTO_SAVE_RESERVE_BYTES,
  AUTO_SAVE_RETRY_DELAYS,
  AUTO_SAVE_WINDOW_SECONDS,
  AutoSaver,
  autoSaveOf,
  type AutoSavePause,
  type AutoSaveRun,
} from './files/auto-save.js';
export type { FetchFileInput, FetchFileResult, SavedFileRef } from './files/incoming.js';
export type { SaveReceivedFileResult } from './files/save.js';
export {
  MAX_LINK_ANSWERS_PER_PASS,
  REFRESH_LINK_KIND,
  type FileLinksResult,
  type RequestFileLinkInput,
  type RequestFileLinkResult,
} from './files/refresh-link.js';
export type { FileEntry, FilesNeedsSetup, SentFile } from './files/outgoing.js';
export {
  measurePayload,
  planPacking,
  type PackingBase,
  type PackingFile,
  type PackingPlan,
} from './files/packing.js';
export {
  PAY_CONFIRM_DOMAIN,
  PAY_CONFIRM_NONCE_BYTES,
  PAY_CONFIRM_STATEMENT_VERSION,
  PAY_CONFIRM_TTL_MS,
  PayConfirmError,
  buildPayConfirmFlow,
  hasPayCounterparty,
  isPaidPendingAction,
  payConfirmChallenge,
  payConfirmDigests,
  pendingRequestFee,
  policySetSpendingChanges,
  rememberContactRules,
  spendingChanges,
  type PayConfirmFlow,
  type PayConfirmInput,
  type PayConfirmKind,
  type PayConfirmPurpose,
  type PayConfirmRefusal,
  type PayConfirmStatement,
  type SpendingChange,
  type SpendingField,
} from './pay-confirm.js';
