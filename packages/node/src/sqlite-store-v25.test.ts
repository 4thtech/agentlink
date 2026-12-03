// AGREE-NODE (D-160 "Ask to confirm"; F6 of the AGREE-CORE review; 07 §3.5): schema version 25
// (after version 24, M1-7j), in the single-transaction runner (STORE-CREATE-ONE-TX).
// - Three new tables, empty (the third, `ask_requests`, Wave B audit F1: who prepared or dismissed
//   a pending ask): `ask_credit_waits` (the asker's "Confirmed · Recording when credits
//   arrive", so it survives a restart) and `ask_withdrawals` (who withdrew an ask: `owner` or `ai`,
//   for Activity). IDs, an enum and times only, never statement text (I-5).
// - Versions 1 to 24 keep their statements; a version 24 file migrates with its rows untouched.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { STORE_SCHEMA_VERSION } from '@4thtech-io/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replayMigrations } from './old-store.fixture.js';
import { MIGRATIONS, STORE_APPLICATION_ID } from './sqlite-schema.js';
import { SqliteStore } from './sqlite-store.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'agentlink-v25-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});
const path = (): string => join(dir, 'store.sqlite');
const APPROVAL = `apr_${'A'.repeat(22)}`;
const OFFER = 'OfferEnvelopeId_000001';
const CONTACT = `0x${'3d'.repeat(20)}`;

describe('schema version 25 (AGREE-NODE)', () => {
  it('adds ask_credit_waits, ask_withdrawals and ask_requests only', () => {
    expect(STORE_SCHEMA_VERSION).toBeGreaterThanOrEqual(25);
    expect(MIGRATIONS[24]?.version).toBe(25);
    const v25 = (MIGRATIONS[24]?.statements ?? []).join('\n');
    expect(v25).toMatch(/CREATE TABLE "ask_credit_waits"/);
    expect(v25).toMatch(/CREATE TABLE "ask_withdrawals"/);
    expect(v25).toMatch(/CREATE TABLE "ask_requests"/);
    expect(v25).not.toMatch(/ALTER TABLE/);
    for (const earlier of MIGRATIONS.slice(0, 24)) {
      expect(earlier.statements.join('\n')).not.toContain('"ask_credit_waits"');
      expect(earlier.statements.join('\n')).not.toContain('"ask_withdrawals"');
      expect(earlier.statements.join('\n')).not.toContain('"ask_requests"');
    }
  });

  it('migrates a version 24 file: both tables empty, rows can be written and read back', async () => {
    const raw = new Database(path());
    replayMigrations(raw, 24);
    raw.pragma(`application_id = ${STORE_APPLICATION_ID}`);
    raw.pragma('user_version = 24');
    raw.close();
    const store = await SqliteStore.open(path());
    expect(store.schemaVersion).toBe(STORE_SCHEMA_VERSION);
    expect(await store.transaction((tx) => tx.count('ask_credit_waits'))).toBe(0);
    expect(await store.transaction((tx) => tx.count('ask_withdrawals'))).toBe(0);
    await store.transaction((tx) => {
      tx.insert('ask_credit_waits', { approval_id: APPROVAL, since: 1_800_000_000 });
      tx.insert('ask_withdrawals', {
        envelope_id: OFFER,
        contact_id: CONTACT,
        by: 'owner',
        at: 1_800_000_001,
      });
    });
    await store.close();
    const again = await SqliteStore.open(path());
    expect(await again.transaction((tx) => tx.select('ask_credit_waits'))).toEqual([
      { approval_id: APPROVAL, since: 1_800_000_000 },
    ]);
    expect(await again.transaction((tx) => tx.select('ask_withdrawals'))).toEqual([
      { envelope_id: OFFER, contact_id: CONTACT, by: 'owner', at: 1_800_000_001 },
    ]);
    await again.close();
  });

  it('`by` is `owner` or `ai` only, and one row per approval and per offer', async () => {
    const store = await SqliteStore.open(path());
    await expect(
      store.transaction((tx) =>
        tx.insert('ask_withdrawals', {
          envelope_id: OFFER,
          contact_id: CONTACT,
          by: 'someone' as never,
          at: 1,
        }),
      ),
    ).rejects.toThrow();
    await store.transaction((tx) =>
      tx.insert('ask_credit_waits', { approval_id: APPROVAL, since: 1 }),
    );
    await expect(
      store.transaction((tx) => tx.insert('ask_credit_waits', { approval_id: APPROVAL, since: 2 })),
    ).rejects.toThrow();
    await store.close();
  });

  it('ask_requests (Wave B audit F1): enums only, one row per approval, written and read back', async () => {
    const store = await SqliteStore.open(path());
    const row = {
      approval_id: APPROVAL,
      contact_id: CONTACT,
      prepared_by: 'owner' as const,
      dismissed: 'no' as const,
      at: 1,
    };
    await store.transaction((tx) => tx.insert('ask_requests', row));
    expect(await store.transaction((tx) => tx.select('ask_requests'))).toEqual([row]);
    await expect(
      store.transaction((tx) => tx.insert('ask_requests', { ...row, at: 2 })),
    ).rejects.toThrow();
    await expect(
      store.transaction((tx) =>
        tx.insert('ask_requests', {
          ...row,
          approval_id: `apr_${'B'.repeat(22)}`,
          dismissed: 'deleted' as never,
        }),
      ),
    ).rejects.toThrow();
    await store.close();
  });
});
