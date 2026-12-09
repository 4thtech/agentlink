// IR-M1-8a-1 M-2: the package entry is the fence around the agent seed (04 §8.1). It exports only
// opaque entry points: a KeyStore, an agent ID, a probe result. Nothing that returns raw keychain
// bytes (the backend, account names, the store key) is reachable from `@4thtech-io/node`, so the CLI
// and MCP tool code cannot read a seed through it. Deep imports into dist/ or src/ are refused by
// package.json `exports` and by deps-check and ESLint (IR-M1-1f-1 L-2).
import { describe, expect, it } from 'vitest';
import * as entry from './index.js';

describe('@4thtech-io/node entry (the 04 §8.1 fence)', () => {
  it('exports exactly the opaque entry points', () => {
    expect(Object.keys(entry).sort()).toEqual([
      // U3-c (06 §6): the agent folder lock's file name (no path).
      'AGENT_OPEN_LOCK_FILE',
      // M1-8d: the local approval server's address constant (08 §1).
      'APPROVAL_SERVER_HOST',
      // REL051-UPD2: the two local route paths of the update check (fixed strings, no secret, no URL).
      'APP_UPDATE_CHECK_PATH',
      // UPD-5: the install and restart route paths of the same update (fixed strings, no key, no store).
      'APP_UPDATE_INSTALL_PATH',
      'APP_UPDATE_PATH',
      'APP_UPDATE_RESTART_PATH',
      // U3-c: the folder lock's fixed-text error.
      'AgentFolderLockError',
      // M1-15: the allowed-folder and inbox file guards (fixed-text errors, no seams).
      'AllowedPathError',
      // CLI-LAUNCH-HARDENING: the Windows install folder's default (a fixed string, no secret).
      'DEFAULT_WINDOWS_ROOT',
      'KEYCHAIN_SERVICE',
      'LOCAL_APPROVAL_LIFETIME_S',
      'MAX_APPROVAL_BATCH_ITEMS',
      // M1-5b-b: the relay connector, resolver and NIP-11 fetcher (no seam, no CA or route option).
      'NIP11_TIMEOUT_MS',
      'NodeKeyStoreError',
      // M1-8b: the store entry returns the Store and its cipher, never the store key.
      'NodeStoreError',
      // M1-8f: the file KeyStore's two environment variable names (07 §9.2), not their values.
      'PASSPHRASE_ENV',
      'PASSPHRASE_FILE_ENV',
      // M1-4a: the address-checked RPC fetch (no lookup, CA or route seam).
      'RPC_FETCH_MAX_BYTES',
      'RpcFetchError',
      // M1-15: the SSRF-safe download (no lookup, CA or route seam).
      'SAFE_FETCH_TIMEOUT_MS',
      // RELAY-SHARED-CONN L3 (D-159): the shared relay link switch (names, not values).
      'SHARED_RELAYS_DEFAULT',
      'SHARED_RELAYS_ENV',
      'SafeFetchError',
      // M1-9t (D-78): `owner add-agent`, a prompting entry point like initOwner.
      'addAgentToOwner',
      'assertAgentId',
      // M1-9z: `owner change-code`, a prompting entry point like initOwner (no seed or item seam).
      // M1-8f: the file KeyStore's prompting entry points (no directory, KDF, kek or probe seam).
      'changeFileKeyStorePassphrase',
      'changeOwnerCode',
      // NET-CLI (D-158; 06 §8): `owner servers set | reset` at this user's keychain and own TTY
      // prompt; no owner-store, terminal or planner seam (the seam variant stays inside).
      'changeServersAtTerminal',
      // RELAY-SHARED-CONN: the process-wide shared server link (L3/L4). No key or secret crosses it;
      // only ciphertext frames, over the owner-only local channel; a failure falls back to own sockets.
      'closeProcessRelayLink',
      'createFileKeyStoreAgent',
      'createInboxFile',
      'createOsKeychainAgent',
      // RELAY-SHARED-CONN L3: the relay connector factory (no lstat, uid or connector seam).
      'createRelayConnector',
      'decideReviewedApprovals',
      // DESK-D12c: the desktop app's presence helper behind fixed commands (no path or runner seam;
      // it releases a secret only after the owner's OS gesture, and only the approval server uses it).
      'desktopNativeHelper',
      // U3-d: removes the keychain items of an agent the app just created (agentId-derived names
      // only; never the owner's items), when it could not be completed.
      'discardNewOsKeychainAgent',
      // W4-RENAME-REACHES-CONTACTS (D-141): an opaque token of a KeyStore this package opened; only
      // this package turns it into an epoch control (key-epoch.ts), for the app host's rename.
      'epochKeysOf',
      // WIN-BROKEN-ID: an ID whose seed is gone: its leftover agent items (never an owner item;
      // refused while the seed is here). agentId in, nothing out.
      'eraseOsBrokenAgentItems',
      // W4-AUTO-SAVE (D-142, 04 §4.1): the Inbox folder rules, the held directory, the quarantine
      // mark and the free-space read (paths in, fixed codes out; no key, no store).
      'freeBytes',
      // M1-9x: a store-only boolean (owner item present); no bytes, no secret, nothing unlocked.
      'hasOwnerOnMachine',
      // M1-9z: a store-only boolean (a leftover owner-code change); nothing unlocked.
      'hasUnfinishedOwnerCodeChange',
      // U3-c (06 §6): the shared folder lock while an agent is open (no key, no store).
      'holdAgentFolderShared',
      'inboxFolderProblem',
      'initOwner',
      // RET-3 (04 §4.2): a file move into the OS Trash (no key, no store, no cipher).
      'moveToTrash',
      'nodeHostResolver',
      'nodeNip11Fetcher',
      'nodeRelayConnector',
      'nodeRpcFetch',
      'nodeSafeFetch',
      'openAgentKeyStore',
      'openAgentStore',
      'openAllowedFile',
      'openInboxDir',
      // M1-11b-6: a store-only boolean (no owner anywhere: card, owner items, owner files).
      // WIN-BROKEN-ID: a yes/no (the seed or store key is missing); the bytes read never leave.
      'osAgentIdentityMissing',
      'osAgentSeedMissing',
      // NOTIFY-ALL-IDS: the production OS notifier (fixed title and body lines, no seam, no key);
      // `agentlink mcp` uses it for another ID's alerts. The approval server's notifier seam
      // (startApprovalServerWith) stays internal.
      'osNotifier',
      // FILES-AI-2: the ID's own Send folder name from its verified allowed folders (read-only paths,
      // no key, no store), for the AI-side texts.
      'ownSendFolder',
      'ownerSetupAvailable',
      'packageName',
      // U3-c: counts from clear store columns, read-only (no key, no cipher).
      'peekAgentStore',
      // REL051-RET1: byte sizes from clear store columns, read-only (no key, no cipher, no seam).
      'peekStorageUsage',
      'performOwnerOperation',
      // W4-LIVE-STATUS (04 §2.5): signal 0 to a valid pid, a boolean back; no key, no seam.
      'pidAlive',
      // RET-3: a no-replace rename used by the Trash mover (no key, no store).
      'placeNoReplace',
      'probeOsKeychain',
      'probeSharedRelayLink',
      'processCheckServed',
      'processPoolConnector',
      'processSharedLinkView',
      'quarantineMark',
      'resolveAllowedFile',
      // UX1113-R1 (D-147; 06 §8 `agentlink restore`): the terminal restore on this user's keychain,
      // home and own TTY prompt; no backend, path or prompt seam (the engine stays inside).
      // UX1113-R1: `doctor` names why first run is held (store-only, no seam).
      'restoreHoldHere',
      'restoreInTerminal',
      'selectKeyStoreBackend',
      // M1-36b-2-c: the Send folder for an existing agent; the owner signs through the given
      // owner operation (performOwnerOperation in the CLI), nothing is unlocked here.
      'setUpSendFolder',
      // RELAY-SHARED-CONN L3: the AGENTLINK_SHARED_RELAYS reader.
      'sharedRelaysEnabled',
      // M1-8d: the local approval server entry point (no owner-store or opener seam).
      'startApprovalServer',
      // WP-D3: the same server for the desktop host; session links go to the pipe sink, never the
      // OS opener (approval-server-link-sink.test.ts).
      'startApprovalServerWithLinkSink',
      'startProcessRelayLink',
      // NET-CLI: `owner servers test`, the app's server test under the process budget (no presence,
      // no resolver or socket seam).
      'testOwnServers',
      // RET-3: one saved Inbox file to the Trash, only while unchanged (no key, no store).
      'trashSavedFile',
      'unlockFileKeyStoreAgent',
      // RELAY-CARD-MIGRATION (REL-0513-FENCE): "Update your contact details" at this user's keychain
      // and own TTY prompt; no owner-store or terminal seam (updateContactDetailsWith stays inside).
      'updateContactDetailsAtTerminal',
      // CLI-LAUNCH-HARDENING: Windows system programs by full path (fixed names under the system
      // folder; no key, store or seam), for the CLI's browser and notification launches.
      'windowsRoot',
      'windowsSystemProgram',
      // U3-c (card U3-e uses it): removal takes the folder lock exclusive.
      'withAgentFolderExclusive',
      // FILES-AI-1 (D-152): the Attach writer for the runtime's files platform (`contentFile` sends):
      // the ID's own pinned Send folder only, no folder or path seam; fixed codes.
      'writeSendFolderFile',
    ]);
  });

  it('exports no raw backend, account builder, store-key access or KeyStore class', () => {
    const names = Object.keys(entry);
    for (const name of [
      // UX1113-R1: the restore engine, its seams and the restore-only owner session stay inside.
      'createRestoreEngine',
      'createTerminalRestore',
      'runRestoreInTerminal',
      'unlockForRestore',
      'createKeyImportControl',
      'osKeychain',
      'keychainAccount',
      'probeKeychain',
      'createKeychainAgent',
      'openRecordedKeyStore',
      'KeychainKeyStore',
      // M1-8c: no owner store, session, owner item, seed or prompt seam (I-4).
      'KeychainOwnerKeyStore',
      'storeOwnerSeed',
      'readOwnerItem',
      'runOwnerOperation',
      'decideReviewedWith',
      'initOwnerWith',
      // M1-11b-6: the keychain seam of ownerSetupAvailable stays inside.
      'ownerSetupAvailableWith',
      'noOwnerAnywhere',
      'addAgentWith',
      'ttyOwnerTerminal',
      'openAgentStoreWith',
      'createAgentStoreCipher',
      'SqliteStore',
      // M1-5b-b: the test seams (extra CA, route to a local port, injected lookup) stay internal.
      'createRelayConnectorWith',
      'createNip11FetcherWith',
      'createHostResolverWith',
      // M1-8d: the approval server's test seams (owner store, opener) stay internal. The OS notifier
      // is exported since NOTIFY-ALL-IDS (see above); the server's notifier seam stays inside.
      'startApprovalServerWith',
      'osBrowserOpener',
      // M1-15: the safe-fetch test seams stay internal.
      'createSafeFetchWith',
      // M1-4a: the RPC fetch test seams and the shared safe-fetch internals stay internal.
      'createRpcFetchWith',
      'resolvePinned',
      'pinnedTls',
      'systemLookup',
      'openAllowedFileWith',
      // M1-8f: the file backend's raw entries, reader, writer and test seams stay internal.
      'fileKeychain',
      'createFileAgent',
      'unlockFileAgent',
      'changeFileAgentPassphrase',
      'writeAgentFile',
      'readKeystoreFile',
      'writeKeystoreFile',
      'createFileKeyStoreAgentWith',
      'recordedBackend',
      'secretOpensAnyAgentFile',
      // M1-36b-2-c: the Send folder internals stay inside.
      'prepareSendFolder',
      'signFirstPolicy',
      'isSendFolderBody',
      // REL-0513-FENCE: the contact-details seam variant and its signing pieces stay inside.
      'updateContactDetailsWith',
      'signRelayMigration',
      'RelayCardSession',
      // RELAY-SHARED-CONN L3: the shared link's seam variant and internals stay inside.
      'createRelayConnectorWith',
      'ensureLinkToken',
      'resolveEndpoint',
    ]) {
      expect(names).not.toContain(name);
    }
  });
});
