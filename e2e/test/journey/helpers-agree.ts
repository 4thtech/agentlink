// AGREE-E2E (D-160; 08 §1 "Ask to confirm"; 11 §5.16): the helpers of the Ask to confirm journey.
// Two paired owners (pairedOwners) on one in-memory relay, plus the repo's fake proof network: one
// FakeNotary (packages/core/src/testing/chain.ts, the Notary's credit, record and receipt rules)
// shared by both computers through the runtime's `proofs` seam, exactly as the deterministic
// files-and-proof world does (world.ts createFakeWorld). No Docker, no network, no real chain.
// Nothing here prints a key, a link, a path or a statement.
import type { Page, Response } from 'playwright';
import { readAgentConfig } from '../../../apps/cli/dist/runtime/agent-dir.js';
import type { FakeNotary } from '../../../packages/core/src/testing/chain.js';
import { createFakeWorld } from '../world.js';
import type { RuntimeDeps } from '../../../apps/cli/dist/runtime/index.js';
import {
  CONFIRM_PASSKEY,
  eventually,
  goTo,
  navTo,
  withDiagnostics,
  type JourneyComputer,
} from './world.js';

/** The fake proof network of the journey: one notary, its proofs seam and its pack verifier. */
export function fakeProofNetwork(): {
  readonly notary: FakeNotary;
  readonly proofs: RuntimeDeps['proofs'];
} {
  const fake = createFakeWorld();
  // The relays argument only picks local relay ports for the CLI world; the journey's computers
  // keep their own in-memory transport and take only `proofs` from this runtime.
  const { proofs } = fake.deps({});
  return { notary: fake.notary as FakeNotary, proofs };
}

/** The agent ID (its proof account) of the first ID a computer created. */
export async function agentIdOf(pc: JourneyComputer): Promise<string> {
  const read = await readAgentConfig(pc.home, 'default');
  const id = read?.config.agentId;
  if (id === undefined) throw new Error('the first ID has no agent ID');
  return id;
}

/** Records the notary holds for this signer (the asker's proofs of agreement). */
export function recordsOf(notary: FakeNotary, agentId: string): number {
  const signer = agentId.toLowerCase();
  return [...notary.records.values()].filter((s) => s.record.signer.toLowerCase() === signer)
    .length;
}

/** ACCEPTED receipts (type 3, 04 §3.4.2) on the signer's records. */
export function acceptedReceiptsOf(notary: FakeNotary, agentId: string): number {
  const signer = agentId.toLowerCase();
  return [...notary.records.values()].filter(
    (s) => s.record.signer.toLowerCase() === signer && (s.receiptTimestamps[2] ?? 0n) !== 0n,
  ).length;
}

/**
 * Holds every receipt the notary is asked to record until `release()`: the window in which the
 * Record exists but the confirmer's ACCEPTED receipt does not yet (no "Agreed" may show then).
 */
export function holdReceipts(notary: FakeNotary): {
  readonly held: () => number;
  readonly release: () => void;
} {
  const submitter = notary.submitter as { acknowledge: FakeNotary['submitter']['acknowledge'] };
  const original = submitter.acknowledge;
  let open: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  let held = 0;
  submitter.acknowledge = async (...args) => {
    held += 1;
    await gate;
    return original(...args);
  };
  return {
    held: () => held,
    release: () => {
      submitter.acknowledge = original;
      open();
    },
  };
}

/**
 * What the page received from the app that must never carry a statement: the notifications and
 * Activity answers, every error answer, and console errors (bounded, kept in memory only).
 */
export interface PageCapture {
  readonly bodies: string[];
}

export function capturePage(page: Page): PageCapture {
  const bodies: string[] = [];
  const keep = (value: string): void => {
    if (bodies.length < 5_000) bodies.push(value);
  };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') keep(m.text());
  });
  page.on('pageerror', (e) => keep(e.message));
  page.on('response', (r: Response) => {
    const path = r.url().split(/[?#]/)[0] ?? '';
    const watched =
      /\/api\/ui\/(notifications|activity)(\/|$)/.test(path) ||
      (r.status() >= 400 && /\/api\//.test(path));
    if (!watched) return;
    void r
      .text()
      .then(keep)
      .catch(() => undefined);
  });
  return { bodies };
}

/** Home → the conversation with `name` (an in-app move). */
export async function openConversation(page: Page, name: string): Promise<void> {
  await withDiagnostics(page, `open the conversation with ${name}`, async () => {
    await navTo(page, 'Home');
    // BETA-060-DESIGN: "Ask to confirm…" is never twice on one screen: the composer button, or, while
    // a message above offers "Ask to confirm", the person's ⋯ menu. Either shows the conversation.
    const open = page
      .getByRole('button', { name: 'Ask to confirm…' })
      .or(page.getByRole('button', { name: `More for ${name}` }))
      .first();
    // Home keeps a person open across moves; a click on an open person would close it.
    await page.waitForTimeout(500);
    if (!(await open.isVisible())) {
      await page
        .getByRole('button', { name: new RegExp(`^${name}\\b`) })
        .first()
        .click();
    }
    await open.waitFor({ timeout: 30_000 });
  });
}

/** Opens the ask sheet: the composer's "Ask to confirm…", or the same item in the person's ⋯ menu. */
async function openAsk(page: Page, name: string): Promise<void> {
  const composer = page.getByRole('button', { name: 'Ask to confirm…' }).first();
  if (await composer.isVisible()) {
    await composer.click();
    return;
  }
  await page
    .getByRole('button', { name: `More for ${name}` })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Ask to confirm…' }).click();
}

/** How many approvals the app lists (`GET /api/approvals`, as the page reads it). */
async function listedApprovals(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const token =
      document.querySelector('meta[name="agentlink-csrf"]')?.getAttribute('content') ?? '';
    const res = await fetch('/api/approvals', {
      method: 'GET',
      headers: { 'X-AgentLink-CSRF': token },
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const body = (await res.json()) as { approvals?: unknown };
    if (!res.ok || !Array.isArray(body.approvals)) throw new Error('approvals not readable');
    return body.approvals.length;
  });
}

/**
 * The composer's "Ask to confirm…": the words, Continue (prepare, no presence), Continue (the
 * paid-action sheet), one Touch ID; the ask is sent. Answers the Touch ID prompts the page asked for.
 */
export async function askInApp(page: Page, statement: string, name: string): Promise<void> {
  await withDiagnostics(page, 'ask to confirm from the composer', async () => {
    // 0.5.21 owner preview: the owner's own ask never raises an "Approval needed" card (the
    // approvals the app lists come from `GET /api/approvals`).
    const before = await listedApprovals(page);
    await openAsk(page, name);
    const sheet = page.getByRole('dialog', { name: 'Ask to confirm' });
    await sheet.getByLabel('What they confirm').fill(statement);
    await sheet.getByRole('button', { name: 'Continue', exact: true }).click();
    // The review shows the stored words once under "Your ask", then the price lines.
    await sheet
      .getByText("Not charged if they decline or don't answer.")
      .waitFor({ timeout: 30_000 });
    // The prepared (pending) ask is the owner's: no new approval is listed for it.
    const during = await listedApprovals(page);
    // At a cap the owner's ask replaces an AI-prepared one, so the count may drop; never grow.
    if (during > before) {
      throw new Error(
        `the owner's own ask was listed as an approval (${String(before)} → ${String(during)})`,
      );
    }
    await sheet.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: CONFIRM_PASSKEY }).last().click();
    await page.getByText(`Asked ${name} to confirm.`).first().waitFor({ timeout: 30_000 });
  });
}

/** The message or card of one ask, by its offer envelope ID (the same on both sides). */
const askRow = (page: Page, envelopeId: string) =>
  page.locator(`li.hm-msg[data-msg-id="${envelopeId}"]`);

/** The ask state chips (`data-ask-state`) of one ask. */
export async function askStatesOf(page: Page, envelopeId: string): Promise<string[]> {
  return askRow(page, envelopeId)
    .locator('[data-ask-state]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-ask-state') ?? ''));
}

/** Waits until one ask shows `state`. */
export async function waitAskState(
  page: Page,
  envelopeId: string,
  state: string,
  ms = 45_000,
): Promise<void> {
  let seen: string[] = [];
  await withDiagnostics(page, `the ask shows ${state}`, () =>
    eventually(
      `ask state ${state}`,
      async () => {
        seen = await askStatesOf(page, envelopeId);
        return seen.includes(state);
      },
      ms,
    ).catch((error: unknown) => {
      throw new Error(`${String(error)} (it shows: ${seen.join(', ') || 'no state'})`);
    }),
  );
}

/** The words of one ask's state chip, as written (the chip is shown in capitals by CSS). */
export async function askWordsOf(page: Page, envelopeId: string): Promise<string> {
  return (await askRow(page, envelopeId).locator('[data-ask-state]').first().textContent()) ?? '';
}

/** Waits until the contact's card is open (Confirm and Decline offered; no state chip yet). */
export async function waitOpenCard(page: Page, envelopeId: string, ms = 45_000): Promise<void> {
  await withDiagnostics(page, 'the ask card is open', () =>
    askRow(page, envelopeId).locator('[data-ask-open]').first().waitFor({ timeout: ms }),
  );
}

/** The contact's card: Confirm, then the confirm sheet's one Touch ID. */
export async function confirmInApp(page: Page, envelopeId: string): Promise<void> {
  await withDiagnostics(page, 'confirm the ask', async () => {
    const card = askRow(page, envelopeId);
    await card.getByRole('button', { name: 'Confirm', exact: true }).click();
    const sheet = card.getByRole('dialog');
    await sheet.getByText("Your AI can't confirm this for you.").waitFor();
    await sheet.getByRole('button', { name: CONFIRM_PASSKEY }).click();
    // The sheet closes once the server applied the owner's approval and sent the accept.
    await sheet.waitFor({ state: 'detached', timeout: 30_000 });
  });
}

/**
 * The count of the latest `confirm` notification item the page read (the bell's own answer), or 0.
 * Only kinds, IDs and counts are read here; the bodies never hold a statement (asserted elsewhere).
 */
export function confirmCount(capture: PageCapture): number {
  for (let i = capture.bodies.length - 1; i >= 0; i -= 1) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(capture.bodies[i] ?? '');
    } catch {
      continue;
    }
    const items = (parsed as { items?: unknown }).items;
    if (!Array.isArray(items) || !('unread' in (parsed as object))) continue;
    const confirm = items.find((x: { kind?: unknown }) => x.kind === 'confirm') as
      { count?: unknown } | undefined;
    return typeof confirm?.count === 'number' ? confirm.count : 0;
  }
  return 0;
}

/** The contact's card: Decline (free, no presence). */
export async function declineInApp(page: Page, envelopeId: string): Promise<void> {
  await withDiagnostics(page, 'decline the ask', async () => {
    await askRow(page, envelopeId).getByRole('button', { name: 'Decline', exact: true }).click();
  });
}

/** The asker's line: Withdraw (free, no presence). */
export async function withdrawInApp(page: Page, envelopeId: string): Promise<void> {
  await withDiagnostics(page, 'withdraw the ask', async () => {
    await askRow(page, envelopeId).getByRole('button', { name: 'Withdraw', exact: true }).click();
  });
}

/**
 * Waits until the contact's card with `marker` (inside its untrusted container) is in the
 * conversation; answers its offer envelope ID.
 */
export async function waitCard(page: Page, marker: string, ms = 45_000): Promise<string> {
  return withDiagnostics(page, 'the ask card arrives', async () => {
    const card = page.locator('li.hm-msg.hm-ask', { hasText: marker }).first();
    await card.waitFor({ timeout: ms });
    const id = await card.getAttribute('data-msg-id');
    if (id === null) throw new Error('the card has no message ID');
    return id;
  });
}

/** The bell's list, as text (opened and closed again). */
export async function notificationsText(page: Page): Promise<string> {
  return withDiagnostics(page, 'read the notifications', async () => {
    await page
      .getByRole('button', { name: /^Notifications/ })
      .first()
      .click();
    const centre = page.locator('.al-nc').first();
    await centre.getByText('Mark all read').first().waitFor({ timeout: 10_000 });
    const shown = await centre.innerText();
    await page.keyboard.press('Escape');
    return shown;
  });
}

/** Go to → Proofs & credits. */
export async function openProofs(page: Page): Promise<void> {
  await withDiagnostics(page, 'open Proofs', () => goTo(page, 'Proofs'));
}
