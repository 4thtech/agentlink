// M1-8b: the SQLite form of the logical store schema (07 §3, §3.1–§3.5; core's TABLES) and its forward
// migrations (07 §3.7). The DDL generator moved to @4thtech-io/core (store/sql-schema.ts, M2-3a) so
// the Durable Object store (apps/cloud-agent) runs exactly the same statements; it is re-exported
// here under its earlier names. The migrations below and their pinned digests (sqlite-store.test.ts)
// stay in this package.
import {
  SQL_MAX_INT,
  SQL_SECOND_LAYER_TRIGGERS,
  STORE_SCHEMA_VERSION,
  TABLE_NAMES,
  createSqlSchemaStatements,
  sqlColumnDef,
  sqlColumnsOf,
  sqlIdent,
  sqlMaxRowsTriggerName,
  sqlTableSpec,
  sqlUniqueIndexName,
  type ColumnSpec,
  type TableName,
  type TableSpec,
} from '@4thtech-io/core';

/** PRAGMA application_id of an AgentLink store ('ALST'), so a foreign SQLite file is refused. */
export const STORE_APPLICATION_ID = 0x414c5354;

/** The largest `int` value (07 §3.1): 2^53 - 1. */
export const MAX_INT = SQL_MAX_INT;

export interface StoreMigration {
  /** The schema version this migration produces; migrations run in order from the stored version. */
  readonly version: number;
  /**
   * Schema and row statements only (no pragma, no VACUUM). All pending migrations run in one
   * transaction together with the version bump (STORE-CREATE-ONE-TX).
   */
  readonly statements: readonly string[];
}

/** Quotes an identifier. Every name comes from TABLES, never from input. */
export const q = sqlIdent;
export const tableSpec = sqlTableSpec;
export const columnsOf = sqlColumnsOf;
const columnDef = sqlColumnDef;
export const uniqueIndexName = sqlUniqueIndexName;
export const maxRowsTriggerName = sqlMaxRowsTriggerName;
export const SECOND_LAYER_TRIGGERS = SQL_SECOND_LAYER_TRIGGERS;

/**
 * The statements that create the schema of `tables` from an empty database. `specOf` gives each
 * table's spec (default: the current TABLES); a frozen migration passes its own snapshot.
 */
export const createSchemaStatements: (
  tables?: readonly TableName[],
  specOf?: (table: TableName) => TableSpec,
) => readonly string[] = createSqlSchemaStatements;

// --- Frozen snapshots ------------------------------------------------------------------------------

/** Tables added after version 1, and envelope columns added after version 1 (D-72, version 2). */
const V2_TABLES: readonly TableName[] = ['blocked_keys'];
const V2_ENVELOPE_COLUMNS: readonly string[] = ['refused_at', 'request_accepted_at'];
/** Tables added by version 3 (M1-7k-b): the publisher lease (07 §3.2) and staged retries (F08). */
const V3_TABLES: readonly TableName[] = ['publisher_lease', 'outbox_staged'];
/** Files columns added by version 4 (M1-1g-i): the `files.deleteAfter` snapshot. */
const V4_FILES_COLUMNS: readonly string[] = ['delete_after'];
/** Tables added by version 5 (M1-9i-a, D-115): the owner-signed own storage (07 §3.4). */
const V5_TABLES: readonly TableName[] = ['own_storage'];
/** Files columns added by version 6 (MSG-FILES-IO-b): the sealed name a fetched file was saved as. */
const V6_FILES_COLUMNS: readonly string[] = ['saved_name'];
/** Tables added by version 7 (U3-d, D-138): the signed local owner actions (07 §3.4). */
const V7_TABLES: readonly TableName[] = ['local_owner_actions'];
/** Invites columns added by version 8 (W4-SHORT-INVITE, D-139): a short link's drop object. */
const V8_INVITES_COLUMNS: readonly string[] = ['drop_lookup_id', 'drop_key_epoch', 'cancelled_at'];
/** Contacts columns added by version 9 (W4-RENAME-REACHES-CONTACTS, D-141): the former name. */
const V9_CONTACTS_COLUMNS: readonly string[] = [
  'former_name',
  'name_changed_at',
  'name_change_seen',
  'declared_name',
];

/** Tables added by version 10 (W4-LIVE-STATUS, D-143): the MCP session heartbeat (07 §3.2). */
const V10_TABLES: readonly TableName[] = ['mcp_sessions', 'mcp_last_seen'];
/** Files columns and tables added by version 11 (W4-AUTO-SAVE, D-142): automatic saving (04 §4.1). */
const V11_FILES_COLUMNS: readonly string[] = [
  'auto_save',
  'auto_reason',
  'auto_tries',
  'auto_next_at',
];
const V11_TABLES: readonly TableName[] = ['auto_save_log', 'auto_save_state'];

/** Tables added by version 12 (W4-PAUSE, D-143 (5)): the owner's pause of the agent (07 §3.2). */
const V12_TABLES: readonly TableName[] = ['agent_pause'];

/** mcp_sessions columns added by version 13 (WP-13, F45): the AgentLink version a process runs. */
const V13_MCP_SESSIONS_COLUMNS: readonly string[] = ['version'];

/** Invites columns added by version 14 (REL051-B2): the kept link of an open invite (sealed). */
const V14_INVITES_COLUMNS: readonly string[] = ['invite_link'];

/** Envelopes columns and tables added by version 15 (RET-2, D-148): tombstones and saved files. */
const V15_ENVELOPE_COLUMNS: readonly string[] = ['deleted_at'];
const V15_TABLES: readonly TableName[] = ['saved_files'];

/** Tables added by version 16 (FILES-AI-1, D-152): the send-by-content daily budget ledger. */
const V16_TABLES: readonly TableName[] = ['content_file_budget'];

/** Tables added by version 17 (SEC-OUTBOUND-CAPS, D-156): the outgoing caps' count. */
const V17_TABLES: readonly TableName[] = ['outgoing_log'];

/** Columns added by version 18 (SEC-INVITE-CAPS, D-156): who made an invite; a waiting contact. */
const V18_INVITES_COLUMNS: readonly string[] = ['created_by'];
const V18_CONTACTS_COLUMNS: readonly string[] = ['waiting_owner', 'ai_accepted_at'];
const V18_PAIRINGS_COLUMNS: readonly string[] = ['created_by'];
/** Columns added by version 19 (SEC-RELAY-READBACK, D-156 (7)): the availability check's result. */
const V19_ENVELOPE_COLUMNS: readonly string[] = ['availability'];
const V19_OUTBOX_COLUMNS: readonly string[] = ['availability'];
/** Columns added by version 20 (DELIVERY-DETAILS): how many relays accepted and served a message. */
const V20_COLUMNS: readonly string[] = ['relays_accepted', 'relays_available'];

/**
 * Tables added by the restore-traces version (RESTORE-TRACES, D-156; 07 §3.5), version 21 here: the
 * restore entries of the spending history and inbound received again after a restore. Named by
 * content: if another lane adds a version first, this one takes the next number.
 */
const RESTORE_TRACES_TABLES: readonly TableName[] = ['budget_restores', 'restore_replays'];
/** Added by version 22 (DEVICES-INTERIM): the install on each budget row, and `install_state`. */
const V22_BUDGET_LEDGER_COLUMNS: readonly string[] = ['install_id'];
const V22_TABLES: readonly TableName[] = ['install_state'];
/**
 * Tables added by the ask version (AGREE-NODE, D-160; 07 §3.5), version 25 here: the asker's
 * waiting-for-credits marks (F6), who withdrew an ask, and who prepared or dismissed a pending ask
 * (Wave B audit F1). Named by content: if another lane adds a version first, this one takes the next
 * number.
 */
const ASK_TABLES: readonly TableName[] = ['ask_credit_waits', 'ask_withdrawals', 'ask_requests'];
/**
 * Tables added by the network-stats version (NET-STATS; 07 §3.2), version 23 here: per-server counters
 * for the Message network view. Named by content: if another lane adds a version first, this one takes
 * the next number.
 */
const NET_STATS_TABLES: readonly TableName[] = ['relay_stats'];
/**
 * Identity columns added by the leaving-servers version (M1-7j, D-158; 07 §3), version 24 here: the
 * servers that left the own list and are still read, and the announce choice. Named by content: if
 * another lane adds a version first, this one takes the next number.
 */
const LEAVING_SERVERS_IDENTITY_COLUMNS: readonly string[] = ['prev_relays', 'announce_default'];

/** A table's spec without the given columns: the frozen shape of an earlier version. */
function without(spec: TableSpec, columns: readonly string[]): TableSpec {
  return {
    ...spec,
    columns: Object.fromEntries(
      Object.entries(spec.columns).filter(([column]) => !columns.includes(column)),
    ),
  };
}

/**
 * The version 1 (G-9) schema: today's TABLES without what versions 2 to 6 added. Its statements
 * are pinned by digest in sqlite-store.test.ts, so this snapshot cannot drift.
 */
function v1Spec(table: TableName): TableSpec {
  const spec = tableSpec(table);
  if (table === 'envelopes') {
    return without(spec, [
      ...V2_ENVELOPE_COLUMNS,
      ...V15_ENVELOPE_COLUMNS,
      ...V19_ENVELOPE_COLUMNS,
      ...V20_COLUMNS,
    ]);
  }
  if (table === 'outbox') return without(spec, [...V19_OUTBOX_COLUMNS, ...V20_COLUMNS]);
  if (table === 'files') {
    return without(spec, [...V4_FILES_COLUMNS, ...V6_FILES_COLUMNS, ...V11_FILES_COLUMNS]);
  }
  if (table === 'invites') {
    return without(spec, [...V8_INVITES_COLUMNS, ...V14_INVITES_COLUMNS, ...V18_INVITES_COLUMNS]);
  }
  if (table === 'contacts') return without(spec, [...V9_CONTACTS_COLUMNS, ...V18_CONTACTS_COLUMNS]);
  if (table === 'pairings') return without(spec, V18_PAIRINGS_COLUMNS);
  if (table === 'budget_ledger') return without(spec, V22_BUDGET_LEDGER_COLUMNS);
  if (table === 'identity') return without(spec, LEAVING_SERVERS_IDENTITY_COLUMNS);
  return spec;
}

/**
 * The version 10 (W4-LIVE-STATUS, D-143) heartbeat tables: today's specs without what version 13
 * added (`mcp_sessions.version`). Its statements are pinned by digest in sqlite-store.test.ts.
 */
function v10Spec(table: TableName): TableSpec {
  const spec = tableSpec(table);
  return table === 'mcp_sessions' ? without(spec, V13_MCP_SESSIONS_COLUMNS) : spec;
}

/**
 * Version 13 (WP-13, F45; 07 §3.2): `mcp_sessions.version`, appended, nullable. Every existing row
 * keeps null: it was written by a process from before version 13, which the app reads as older
 * ("Restart {app} to use the new version"). Such a process keeps running after the update and keeps
 * writing its row by named columns, so the added column never breaks it; nothing is rewritten.
 */
function v13Statements(): readonly string[] {
  const sessions = tableSpec('mcp_sessions');
  return V13_MCP_SESSIONS_COLUMNS.map(
    (column) =>
      `ALTER TABLE "mcp_sessions" ADD COLUMN ${columnDef('mcp_sessions', column, sessions.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 14 (REL051-B2; 07 §3): `invites.invite_link`, appended, nullable, sealed. Every existing
 * row keeps null: an invite made before version 14 cannot be copied again (`no_link`); the owner
 * cancels it and makes a new one. Nothing is rewritten.
 */
function v14Statements(): readonly string[] {
  const invites = tableSpec('invites');
  return V14_INVITES_COLUMNS.map(
    (column) =>
      `ALTER TABLE "invites" ADD COLUMN ${columnDef('invites', column, invites.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 15 (RET-2, D-148; 07 §3.8; proposed, owner confirms at merge): `envelopes.deleted_at`,
 * appended, nullable (null on every existing row: nothing is deleted), and the `saved_files` table,
 * empty. Its backfill from the `files` rows that still record a saved name runs in the core
 * (FileFetcher.backfillSavedFiles), because the index seals values under its own row keys and reads
 * each file's device and inode; SQL here cannot. The one-time `auto_vacuum=INCREMENTAL` switch is
 * not a statement here either: it needs a VACUUM outside any transaction, under the ID lock
 * (SqliteStore.open).
 */
function v15Statements(): readonly string[] {
  const envelopes = tableSpec('envelopes');
  return [
    ...V15_ENVELOPE_COLUMNS.map(
      (column) =>
        `ALTER TABLE "envelopes" ADD COLUMN ${columnDef('envelopes', column, envelopes.columns[column] as ColumnSpec)}`,
    ),
    ...createSchemaStatements(V15_TABLES),
  ];
}

/**
 * Version 18 (SEC-INVITE-CAPS, D-156; 07 §3; proposed, owner confirms at merge): `invites.created_by`
 * (`owner` | `ai`), `contacts.waiting_owner` (flag), `contacts.ai_accepted_at` and
 * `pairings.created_by`, appended, nullable. Nothing is rewritten:
 * every invite made before reads as the owner's (null), and every contact paired before is kept
 * (null), so existing contacts are not affected.
 */
function v18Statements(): readonly string[] {
  const invites = tableSpec('invites');
  const contacts = tableSpec('contacts');
  const pairings = tableSpec('pairings');
  return [
    ...V18_INVITES_COLUMNS.map(
      (column) =>
        `ALTER TABLE "invites" ADD COLUMN ${columnDef('invites', column, invites.columns[column] as ColumnSpec)}`,
    ),
    ...V18_CONTACTS_COLUMNS.map(
      (column) =>
        `ALTER TABLE "contacts" ADD COLUMN ${columnDef('contacts', column, contacts.columns[column] as ColumnSpec)}`,
    ),
    ...V18_PAIRINGS_COLUMNS.map(
      (column) =>
        `ALTER TABLE "pairings" ADD COLUMN ${columnDef('pairings', column, pairings.columns[column] as ColumnSpec)}`,
    ),
  ];
}

/**
 * Version 19 (SEC-RELAY-READBACK, D-156 (7); 07 §3.2): `envelopes.availability` and
 * `outbox.availability` (`confirmed` | `unknown`), appended, nullable. Nothing is rewritten: every
 * row stored before keeps null, which reads as before (no availability shown).
 */
function v19Statements(): readonly string[] {
  const envelopes = tableSpec('envelopes');
  const outbox = tableSpec('outbox');
  return [
    ...V19_ENVELOPE_COLUMNS.map(
      (column) =>
        `ALTER TABLE "envelopes" ADD COLUMN ${columnDef('envelopes', column, envelopes.columns[column] as ColumnSpec)}`,
    ),
    ...V19_OUTBOX_COLUMNS.map(
      (column) =>
        `ALTER TABLE "outbox" ADD COLUMN ${columnDef('outbox', column, outbox.columns[column] as ColumnSpec)}`,
    ),
  ];
}

/**
 * Version 20 (DELIVERY-DETAILS): `envelopes.relays_accepted`/`relays_available` and
 * `outbox.relays_accepted`/`relays_available`, appended, nullable integers (counts only, never a
 * relay address). Nothing is rewritten: rows stored before keep null, which shows no counts.
 */
function v20Statements(): readonly string[] {
  const envelopes = tableSpec('envelopes');
  const outbox = tableSpec('outbox');
  return [
    ...V20_COLUMNS.map(
      (column) =>
        `ALTER TABLE "envelopes" ADD COLUMN ${columnDef('envelopes', column, envelopes.columns[column] as ColumnSpec)}`,
    ),
    ...V20_COLUMNS.map(
      (column) =>
        `ALTER TABLE "outbox" ADD COLUMN ${columnDef('outbox', column, outbox.columns[column] as ColumnSpec)}`,
    ),
  ];
}

/**
 * Version 22 (DEVICES-INTERIM; 07 §3.5): `budget_ledger.install_id`, appended, nullable (every row
 * stored before keeps null, and the budget sums it as before), and the one-row `install_state`
 * table, empty until the runtime supplies this computer's install id.
 */
function v22Statements(): readonly string[] {
  const ledger = tableSpec('budget_ledger');
  return [
    ...V22_BUDGET_LEDGER_COLUMNS.map(
      (column) =>
        `ALTER TABLE "budget_ledger" ADD COLUMN ${columnDef('budget_ledger', column, ledger.columns[column] as ColumnSpec)}`,
    ),
    ...createSchemaStatements(V22_TABLES),
  ];
}

/**
 * Version 24 (M1-7j, D-158 (5), (7); 07 §3): `identity.prev_relays` (sealed, nullable) and
 * `identity.announce_default` (a nullable flag), appended. The row stored before keeps null in both:
 * no server is being read after a change, and the announce choice is the default (true).
 */
function v24Statements(): readonly string[] {
  const identity = tableSpec('identity');
  return LEAVING_SERVERS_IDENTITY_COLUMNS.map(
    (column) =>
      `ALTER TABLE "identity" ADD COLUMN ${columnDef('identity', column, identity.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 2 (D-72, M1-7e-2): `envelopes.refused_at` and `envelopes.request_accepted_at`, appended
 * (ALTER TABLE ADD COLUMN appends, which is also their place in TABLES), and the `blocked_keys`
 * table. A `refused` row stored before version 2 has a null refused_at: the core treats it as
 * expired, so it stops counting toward the requests-queue limits and is pruned on the next pass.
 */
function v2Statements(): readonly string[] {
  const envelopes = tableSpec('envelopes');
  return [
    ...V2_ENVELOPE_COLUMNS.map(
      (column) =>
        `ALTER TABLE "envelopes" ADD COLUMN ${columnDef(
          'envelopes',
          column,
          envelopes.columns[column] as ColumnSpec,
        )}`,
    ),
    ...createSchemaStatements(V2_TABLES),
  ];
}

/**
 * Version 4 (M1-1g-i): `files.delete_after`, the `files.deleteAfter` in effect when the file was
 * sent, appended. A row stored before version 4 keeps null: no value was recorded, so retention
 * keeps it until it expires and never deletes it on receipt (04 §4, I-9).
 */
function v4Statements(): readonly string[] {
  return addFilesColumns(V4_FILES_COLUMNS);
}

/** `ALTER TABLE "files" ADD COLUMN` for each column, as TABLES defines it (appended, in order). */
function addFilesColumns(columns: readonly string[]): readonly string[] {
  const files = tableSpec('files');
  return columns.map(
    (column) =>
      `ALTER TABLE "files" ADD COLUMN ${columnDef('files', column, files.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 6 (MSG-FILES-IO-b): `files.saved_name`, the sealed single name fetchFile saved a received
 * file under, appended. Every existing row keeps null ("not saved yet"); nothing is rewritten. An
 * older build refuses a version 6 file (`store_too_new`), so the upgrade cannot be rolled back.
 */
function v6Statements(): readonly string[] {
  return addFilesColumns(V6_FILES_COLUMNS);
}

/**
 * Version 8 (W4-SHORT-INVITE, D-139; 07 §3): `invites.drop_lookup_id` and `drop_key_epoch` (sealed)
 * and `cancelled_at`, appended. Every existing row keeps null (a format 1 invite, not cancelled);
 * nothing is rewritten. An older build refuses a version 8 file, so the upgrade cannot be rolled back.
 */
function v8Statements(): readonly string[] {
  const invites = tableSpec('invites');
  return V8_INVITES_COLUMNS.map(
    (column) =>
      `ALTER TABLE "invites" ADD COLUMN ${columnDef('invites', column, invites.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 9 (W4-RENAME-REACHES-CONTACTS, D-141; 07 §3 "Former name"): `contacts.former_name`,
 * `name_changed_at`, `name_change_seen` and `declared_name`, appended, all nullable. Every existing row keeps null:
 * no note is due (null reads as seen); nothing is rewritten.
 */
function v9Statements(): readonly string[] {
  const contacts = tableSpec('contacts');
  return V9_CONTACTS_COLUMNS.map(
    (column) =>
      `ALTER TABLE "contacts" ADD COLUMN ${columnDef('contacts', column, contacts.columns[column] as ColumnSpec)}`,
  );
}

/**
 * Version 11 (W4-AUTO-SAVE, D-142; 04 §4.1; proposed, owner confirms at merge): the `files.auto_*`
 * columns, appended and null on every existing row (those files arrived before automatic saving and
 * keep the save-on-request rule), and the `auto_save_log` and `auto_save_state` tables. A store that
 * already has an identity (an agent that updates) gets the one-time notice row (`show`, 08 §1); a new
 * store is empty here, so a new agent never shows it.
 */
function v11Statements(): readonly string[] {
  return [
    ...addFilesColumns(V11_FILES_COLUMNS),
    ...createSchemaStatements(V11_TABLES),
    `INSERT INTO "auto_save_state" ("slot", "notice", "paused_reason", "paused_at") ` +
      `SELECT 'current', 'show', NULL, NULL WHERE EXISTS (SELECT 1 FROM "identity")`,
  ];
}

/**
 * The forward migrations, oldest first; the last one's version is STORE_SCHEMA_VERSION. Version 1
 * is the G-9 schema, version 2 adds D-72's columns and table, version 3 adds the `publisher_lease`
 * and `outbox_staged` tables (M1-7k-b; new tables only, so existing rows are untouched), version 4
 * adds `files.delete_after` (M1-1g-i; a nullable column, null on existing rows), version 5 adds
 * `own_storage` (M1-9i-a, D-115; a new table with its one-row trigger, existing rows untouched), version
 * 6 adds `files.saved_name` (MSG-FILES-IO-b; a nullable sealed column, null on existing rows), version
 * 7 adds `local_owner_actions` (U3-d, D-138; a new table, existing rows untouched), version 8 adds the
 * invites drop columns (W4-SHORT-INVITE, D-139; nullable, null on existing rows), version 9 adds the
 * contacts former-name columns (W4-RENAME-REACHES-CONTACTS, D-141; nullable, null on existing rows),
 * version 10 adds `mcp_sessions` and `mcp_last_seen` (W4-LIVE-STATUS, D-143; new tables only), version
 * 11 adds the auto-save columns and tables (W4-AUTO-SAVE, D-142; nullable, null on existing rows),
 * version 12 adds `agent_pause` (W4-PAUSE, D-143 (5); a new table, no row: not paused), version 13
 * adds `mcp_sessions.version` (WP-13, F45; nullable, null on existing rows), version 14 adds
 * `invites.invite_link` (REL051-B2; nullable, null on existing rows), version 15 adds
 * `envelopes.deleted_at` and `saved_files` (RET-2, D-148; nullable, null on existing rows, and a new
 * table), version 16 adds `content_file_budget` (FILES-AI-1, D-152; a new table, existing rows
 * untouched), version 17 adds `outgoing_log` (SEC-OUTBOUND-CAPS, D-156; a new table, empty: sends
 * before the update are not counted), version 18 adds `invites.created_by`,
 * `contacts.waiting_owner`, `contacts.ai_accepted_at` and `pairings.created_by` (SEC-INVITE-CAPS,
 * D-156; nullable, null on existing rows), version 19 adds `envelopes.availability` and
 * `outbox.availability` (SEC-RELAY-READBACK, D-156 (7); nullable, null on existing rows), version 20
 * adds `relays_accepted` and `relays_available` to both (DELIVERY-DETAILS; nullable counts), version 21
 * adds `budget_restores` and `restore_replays` (RESTORE-TRACES, D-156; new tables, empty), version 22
 * adds `budget_ledger.install_id` and `install_state` (DEVICES-INTERIM; nullable, and a new table), version
 * 23 adds `relay_stats` (NET-STATS; a new table, empty), version 24 adds `identity.prev_relays` and
 * `identity.announce_default` (M1-7j, D-158; nullable, null on the existing row), version 25 adds
 * `ask_credit_waits`, `ask_withdrawals` and `ask_requests` (AGREE-NODE, D-160; new tables, empty). A later
 * schema version appends a migration (ALTER TABLE, new tables) and never edits an earlier one;
 * sqlite-store.test.ts pins the digest of every version, so a TABLES change without a new migration
 * fails the build.
 */
export const MIGRATIONS: readonly StoreMigration[] = Object.freeze([
  Object.freeze({
    version: 1,
    statements: createSchemaStatements(
      TABLE_NAMES.filter(
        (t) =>
          !V2_TABLES.includes(t) &&
          !V3_TABLES.includes(t) &&
          !V5_TABLES.includes(t) &&
          !V7_TABLES.includes(t) &&
          !V10_TABLES.includes(t) &&
          !V11_TABLES.includes(t) &&
          !V12_TABLES.includes(t) &&
          !V15_TABLES.includes(t) &&
          !V16_TABLES.includes(t) &&
          !V17_TABLES.includes(t) &&
          !RESTORE_TRACES_TABLES.includes(t) &&
          !V22_TABLES.includes(t) &&
          !NET_STATS_TABLES.includes(t) &&
          !ASK_TABLES.includes(t),
      ),
      v1Spec,
    ),
  }),
  Object.freeze({ version: 2, statements: Object.freeze(v2Statements()) }),
  Object.freeze({ version: 3, statements: createSchemaStatements(V3_TABLES) }),
  Object.freeze({ version: 4, statements: Object.freeze(v4Statements()) }),
  Object.freeze({ version: 5, statements: createSchemaStatements(V5_TABLES) }),
  Object.freeze({ version: 6, statements: Object.freeze(v6Statements()) }),
  Object.freeze({ version: 7, statements: createSchemaStatements(V7_TABLES) }),
  Object.freeze({ version: 8, statements: Object.freeze(v8Statements()) }),
  Object.freeze({ version: 9, statements: Object.freeze(v9Statements()) }),
  Object.freeze({ version: 10, statements: createSchemaStatements(V10_TABLES, v10Spec) }),
  Object.freeze({ version: 11, statements: Object.freeze(v11Statements()) }),
  Object.freeze({ version: 12, statements: createSchemaStatements(V12_TABLES) }),
  Object.freeze({ version: 13, statements: Object.freeze(v13Statements()) }),
  Object.freeze({ version: 14, statements: Object.freeze(v14Statements()) }),
  Object.freeze({ version: 15, statements: Object.freeze(v15Statements()) }),
  Object.freeze({ version: 16, statements: createSchemaStatements(V16_TABLES) }),
  Object.freeze({ version: 17, statements: createSchemaStatements(V17_TABLES) }),
  Object.freeze({ version: 18, statements: Object.freeze(v18Statements()) }),
  Object.freeze({ version: 19, statements: Object.freeze(v19Statements()) }),
  Object.freeze({ version: 20, statements: Object.freeze(v20Statements()) }),
  Object.freeze({ version: 21, statements: createSchemaStatements(RESTORE_TRACES_TABLES) }),
  Object.freeze({ version: 22, statements: Object.freeze(v22Statements()) }),
  Object.freeze({ version: 23, statements: createSchemaStatements(NET_STATS_TABLES) }),
  Object.freeze({ version: 24, statements: Object.freeze(v24Statements()) }),
  Object.freeze({ version: 25, statements: createSchemaStatements(ASK_TABLES) }),
]);

if (MIGRATIONS.at(-1)?.version !== STORE_SCHEMA_VERSION) {
  throw new Error('sqlite store: the migrations do not end at STORE_SCHEMA_VERSION');
}
