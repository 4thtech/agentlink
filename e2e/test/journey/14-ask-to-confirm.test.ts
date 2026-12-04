// AGREE-E2E (D-160; 08 §1 "Ask to confirm"; 04 §3.4, §3.4.2; 11 §5.16): Ask to confirm end to end
// on two computers. Tali and Marko are paired through the app (pairedOwners); each app has a real
// passkey (the CDP virtual authenticator) and each computer an AI app (its MCP server, which runs the
// agent's sync). The proof network is the repo's FakeNotary, shared by both computers (no chain, no
// network); the relays are in memory. The scenarios share one pair of computers and run in order.
//
// Every statement carries a random marker. At the end, no marker may appear in what the harness
// captured: the app and MCP logs, the OS notifier, the notifications and Activity answers, every
// error answer and the pages' console errors (I-5, I-7).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { encodeHex, randomBytes } from '@4thtech-io/crypto';
import type { Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { harnessCapture, startAiAppMcp, until, type AiAppMcp } from '../app-world.js';
import { FEE_UNITS } from '../../../packages/core/src/testing/chain.js';
import {
  CONFIRM_PASSKEY,
  chapter,
  eventually,
  journeyWorld,
  navTo,
  pairedOwners,
  startUiRun,
  text,
  withDiagnostics,
  type TwoOwners,
} from './world.js';
import {
  acceptedReceiptsOf,
  agentIdOf,
  askInApp,
  askStatesOf,
  askWordsOf,
  capturePage,
  confirmCount,
  confirmInApp,
  declineInApp,
  fakeProofNetwork,
  holdReceipts,
  notificationsText,
  openConversation,
  openProofs,
  recordsOf,
  waitAskState,
  waitCard,
  waitOpenCard,
  withdrawInApp,
  type PageCapture,
} from './helpers-agree.js';

const ch = chapter();
beforeAll(() => ch.start(), 120_000);
afterAll(() => ch.stop());

const TALI = 'Tali';
const MARKO = 'Marko';
/** Every statement of this file, for the final leak check. */
const markers: string[] = [];
function statement(words: string): { text: string; marker: string } {
  const marker = `m${encodeHex(randomBytes(6))}`;
  markers.push(marker);
  return { text: `${words} ${marker}`, marker };
}

interface Agree {
  readonly two: TwoOwners;
  readonly files: Map<string, Uint8Array>;
  readonly notary: ReturnType<typeof fakeProofNetwork>['notary'];
  readonly proofs: ReturnType<typeof fakeProofNetwork>['proofs'];
  readonly tali: string;
  readonly marko: string;
  readonly capA: PageCapture;
  readonly capB: PageCapture;
  mcpA: AiAppMcp;
}
let agree: Agree | undefined;

async function setup(ctx: { skip: () => void }): Promise<Agree | undefined> {
  if (agree !== undefined) {
    // Each scenario starts in both conversations, whatever the one before left open.
    await openConversation(agree.two.a.page, MARKO);
    await openConversation(agree.two.b.page, TALI);
    return agree;
  }
  const ready = ch.need(ctx);
  if (ready === undefined) return undefined;
  const network = fakeProofNetwork();
  const world = journeyWorld({ proofs: network.proofs });
  const two = await pairedOwners(ready.browser, ready.files, world, ch.closers, [TALI, MARKO]);
  const tali = await agentIdOf(two.pcA);
  const marko = await agentIdOf(two.pcB);
  // Tali's credits: ten proof fees (the faucet's gift is five; enough for every scenario here).
  network.notary.fund(tali, 10n * FEE_UNITS);
  agree = {
    two,
    files: ready.files,
    notary: network.notary,
    proofs: network.proofs,
    tali,
    marko,
    capA: capturePage(two.a.page),
    capB: capturePage(two.b.page),
    mcpA: two.mcpA,
  };
  await openConversation(two.a.page, MARKO);
  await openConversation(two.b.page, TALI);
  return agree;
}

/** Everything the owners were shown in the bell and Activity (checked for statements at the end). */
const shownToOwners: string[] = [];
async function bell(page: Page): Promise<string> {
  const shown = await notificationsText(page);
  shownToOwners.push(shown);
  return shown;
}

/** Activity's text on one page, then back to the conversation with `back`. */
async function activityText(page: Page, back: string): Promise<string> {
  await navTo(page, 'Activity');
  await page.getByRole('heading', { name: 'Activity', level: 1 }).first().waitFor();
  await new Promise((r) => setTimeout(r, 1_500));
  const shown = await text(page);
  shownToOwners.push(shown);
  await openConversation(page, back);
  return shown;
}

/** One request's approval card on Home (compact): Review, Approve, the paid-action sheet's Touch ID. */
async function approveAskOnHome(page: Page, approvalId: string): Promise<void> {
  await withDiagnostics(page, 'approve the AI-prepared ask on Home', async () => {
    await navTo(page, 'Home');
    const card = page.locator(`[data-approval="${approvalId}"]`).first();
    await card.waitFor({ timeout: 30_000 });
    const review = card.getByRole('button', { name: 'Review' });
    if ((await review.count()) > 0) await review.first().click();
    await card
      .getByRole('button', { name: /^Approve/ })
      .first()
      .click();
    await page.getByRole('button', { name: CONFIRM_PASSKEY }).last().click();
    await card.waitFor({ state: 'detached', timeout: 30_000 });
  });
}

/** The first approval card on Home: Dismiss (no presence; only an ask the AI prepared has it). */
async function dismissFirstAskOnHome(page: Page): Promise<void> {
  await withDiagnostics(page, 'dismiss an AI-prepared ask on Home', async () => {
    const card = page.locator('[data-approval]:not([data-outcome])').first();
    await card.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await page.getByText('Ask dismissed. Nothing was sent.').first().waitFor({ timeout: 30_000 });
    await card.waitFor({ state: 'detached', timeout: 30_000 });
  });
}

/** The AI's ask (agentlink_propose_terms with a statement): its structured answer. */
async function aiAsk(
  mcp: AiAppMcp,
  words: string,
  approvalId?: string,
): Promise<Record<string, unknown>> {
  return (
    await mcp.call('agentlink_propose_terms', {
      to: MARKO,
      statement: words,
      recordWhenAccepted: true,
      ...(approvalId === undefined ? {} : { approvalId }),
    })
  ).structured;
}

/** True when Marko's conversation holds a card with `marker`. */
async function markoHasCard(w: Agree, marker: string): Promise<boolean> {
  return (await w.two.b.page.locator('li.hm-msg.hm-ask', { hasText: marker }).count()) > 0;
}

// The bell names a person only by the owner's own name for them; else "A contact" (11 §5.16, I-5).
const ASKS_YOU = new RegExp(`^(${TALI}|A contact) asks you to confirm$`, 'm');
const CONFIRMED = new RegExp(`^(${MARKO}|A contact) confirmed · Proof recorded$`, 'm');
const DECLINED = new RegExp(`^(${MARKO}|A contact) declined$`, 'm');
const WITHDREW = new RegExp(`^(${TALI}|A contact) withdrew their ask$`, 'm');

/** The newest agreement row of the proofs list (its button opens the detail). */
const agreementRow = (page: Page) =>
  page.locator('button.pf-open', { hasText: /^Agreement/ }).first();

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('chapter 14: ask to confirm', () => {
  it('ask → confirm with presence → one record → Agreed only after the ACCEPTED receipt → both proofs lists, Check proof, Save proof file', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b } = w.two;
    const s = statement('Delivery on 15 Dec, EUR 500');
    const creditsBefore = w.notary.creditOf(w.tali);
    const gesturesA = a.gestures.get;
    const gesturesB = b.gestures.get;

    await askInApp(a.page, s.text, MARKO);
    // One Touch ID on Tali's side (the paid-action sheet), and nothing charged yet.
    expect(a.gestures.get - gesturesA).toBe(1);
    // Marko: the card arrives; the bell says who asks, never what.
    const id = await waitCard(b.page, s.marker);
    await waitAskState(a.page, id, 'waiting');
    await waitOpenCard(b.page, id);
    expect(recordsOf(w.notary, w.tali)).toBe(0);
    expect(w.notary.creditOf(w.tali)).toBe(creditsBefore);
    await eventually(
      'the confirm notification',
      async () => ASKS_YOU.test(await bell(b.page)),
      // The server looks at asks at most every 30 s.
      90_000,
    );

    const hold = holdReceipts(w.notary);
    try {
      await confirmInApp(b.page, id);
      expect(b.gestures.get - gesturesB).toBe(1);
      // Tali's record is made once; the receipt is held back, so nobody shows Agreed yet.
      await until(
        "Tali's record",
        async () => (recordsOf(w.notary, w.tali) === 1 ? true : undefined),
        45_000,
      );
      await until(
        'the receipt is attempted',
        async () => (hold.held() > 0 ? true : undefined),
        45_000,
      );
      expect(acceptedReceiptsOf(w.notary, w.tali)).toBe(0);
      await pause(3_000);
      expect(await askStatesOf(a.page, id)).not.toContain('agreed');
      expect(await askStatesOf(b.page, id)).not.toContain('agreed');
    } finally {
      hold.release();
    }
    await waitAskState(b.page, id, 'agreed');
    expect(acceptedReceiptsOf(w.notary, w.tali)).toBe(1);
    expect(recordsOf(w.notary, w.tali)).toBe(1);
    // One charge, on the asker: one proof fee. Marko pays nothing.
    expect(w.notary.creditOf(w.tali)).toBe(creditsBefore - FEE_UNITS);
    expect(w.notary.creditOf(w.marko)).toBe(0n);
    await eventually(
      'the agreed notification',
      async () => CONFIRMED.test(await bell(a.page)),
      // The server looks at asks at most every 30 s.
      90_000,
    );

    // Both proofs lists show the agreement; Check proof on both, Save proof file on Tali's.
    for (const page of [a.page, b.page]) {
      await openProofs(page);
      await withDiagnostics(page, 'the agreement row', () =>
        agreementRow(page).waitFor({ timeout: 45_000 }),
      );
    }
    const folder = join(w.two.pcA.home, 'AgentLink', 'Proofs');
    const filesIn = (): number => (existsSync(folder) ? readdirSync(folder).length : 0);
    const before = filesIn();
    await withDiagnostics(a.page, 'Check proof and Save proof file', async () => {
      await agreementRow(a.page).click();
      expect(await text(a.page)).toContain(
        'Both sides agreed to these exact terms at these times.',
      );
      await a.page.getByRole('button', { name: 'Check proof' }).click();
      const checked = a.page.getByText(
        /^(This proof is valid\.|Recorded, and unchanged since\. This check doesn't cover the content or who sent it\.|This proof doesn't check out\.|Couldn't check right now\. Try again in a minute\.)$/,
      );
      await checked.first().waitFor({ timeout: 30_000 });
      // The default proof file has no content: record-only, never "valid" (D-95; 11 §5.16, Wave C C1).
      expect
        .soft(await checked.first().innerText(), 'Check proof')
        .toBe(
          "Recorded, and unchanged since. This check doesn't cover the content or who sent it.",
        );
      await a.page.getByRole('button', { name: 'Save proof file' }).click();
      const saved = a.page.getByText(
        /^(Saved to AgentLink\/Proofs\.|Couldn't save the proof file\. Try again in a minute\.)$/,
      );
      await saved.first().waitFor({ timeout: 30_000 });
      expect
        .soft(await saved.first().innerText(), 'Save proof file')
        .toBe('Saved to AgentLink/Proofs.');
    });
    expect.soft(filesIn(), 'a proof file in AgentLink/Proofs').toBe(before + 1);
    // The saved file, checked by the same verifier the app's Check proof uses (its reason, if any).
    const savedFile = readdirSync(folder).sort().at(-1);
    if (savedFile !== undefined) {
      const tools = w.proofs?.({ home: w.two.pcA.home })?.tools;
      const verdict = (await tools?.verify(
        JSON.parse(readFileSync(join(folder, savedFile), 'utf8')) as Record<string, unknown>,
      )) as { valid?: boolean; reason?: string; verdict?: string } | undefined;
      // Without the content key the file proves the record and its receipts (`record_only`).
      expect.soft(verdict?.valid, `the saved file checks (${String(verdict?.reason)})`).toBe(true);
    }
    // The same record through the AI's tool (06 §2.4), for the reason when the app refuses it.
    const pack = (await w.mcpA.call('agentlink_export_proof_pack', { envelopeId: id })).structured;
    expect
      .soft(
        `${String(pack['status'])} ${String(pack['code'] ?? '')}`.trim(),
        'the AI saves the proof file',
      )
      .toBe('ok');
    await withDiagnostics(b.page, 'Check proof on Marko', async () => {
      await agreementRow(b.page).click();
      expect(await text(b.page)).toContain(
        'Both sides agreed to these exact terms at these times.',
      );
      await b.page.getByRole('button', { name: 'Check proof' }).click();
      const checked = b.page.getByText(
        /^(This proof is valid\.|Recorded, and unchanged since\. This check doesn't cover the content or who sent it\.|This proof doesn't check out\.|Couldn't check right now\. Try again in a minute\.)$/,
      );
      await checked.first().waitFor({ timeout: 30_000 });
      expect
        .soft(await checked.first().innerText(), 'Check proof on Marko')
        .toBe(
          "Recorded, and unchanged since. This check doesn't cover the content or who sent it.",
        );
    });
    await openConversation(a.page, MARKO);
    await openConversation(b.page, TALI);
    // Tali's conversation shows Agreed once the ACCEPTED receipt is known (04 §3.4.2).
    await waitAskState(a.page, id, 'agreed');
  }, 300_000);

  it('decline: free, Declined on both sides, nothing recorded or charged', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b } = w.two;
    const s = statement('Kickoff call on Monday at 10');
    const credits = w.notary.creditOf(w.tali);
    const records = recordsOf(w.notary, w.tali);
    await askInApp(a.page, s.text, MARKO);
    const id = await waitCard(b.page, s.marker);
    const gesturesB = b.gestures.get;
    await declineInApp(b.page, id);
    await waitAskState(b.page, id, 'declined');
    await waitAskState(a.page, id, 'declined');
    expect(b.gestures.get - gesturesB).toBe(0);
    expect(await askWordsOf(a.page, id)).toBe('Declined · Not charged');
    await eventually(
      'the declined notification',
      async () => DECLINED.test(await bell(a.page)),
      // The server looks at asks at most every 30 s.
      90_000,
    );
    await pause(2_000);
    expect(recordsOf(w.notary, w.tali)).toBe(records);
    expect(w.notary.creditOf(w.tali)).toBe(credits);
  }, 180_000);

  it('withdraw before an answer: free, Withdrawn on both sides, Activity names who withdrew', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b } = w.two;
    const s = statement('Invoice due 31 Dec');
    const credits = w.notary.creditOf(w.tali);
    const records = recordsOf(w.notary, w.tali);
    await bell(b.page);
    const told = confirmCount(w.capB);
    await askInApp(a.page, s.text, MARKO);
    const id = await waitCard(b.page, s.marker);
    await waitAskState(a.page, id, 'waiting');
    // A withdraw is told only for an ask Marko was told about (AGREE-NOTIFY): wait for that first.
    await eventually(
      'Marko is told about the ask',
      async () => {
        await bell(b.page);
        return confirmCount(w.capB) > told;
      },
      90_000,
    );
    const gesturesA = a.gestures.get;
    await withdrawInApp(a.page, id);
    await waitAskState(a.page, id, 'withdrawn');
    await waitAskState(b.page, id, 'withdrawn');
    // Withdraw needs no presence (D-160).
    expect(a.gestures.get - gesturesA).toBe(0);
    const card = b.page.locator(`li.hm-msg[data-msg-id="${id}"]`);
    expect(await card.getByRole('button', { name: 'Confirm', exact: true }).count()).toBe(0);
    await eventually(
      'the withdrawn notification',
      async () => WITHDREW.test(await bell(b.page)),
      // The server looks at asks at most every 30 s.
      90_000,
    );
    await pause(2_000);
    expect(recordsOf(w.notary, w.tali)).toBe(records);
    expect(w.notary.creditOf(w.tali)).toBe(credits);
    expect(await activityText(a.page, MARKO)).toMatch(
      new RegExp(`You withdrew (your ask to ${MARKO}|this ask)`),
    );
  }, 180_000);

  it('the AI only prepares an ask: pending_approval, nothing sent until the owner approves in the app; the AI cannot confirm', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b, mcpB } = w.two;
    const s = statement('Two revisions included');
    const prepared = await aiAsk(w.mcpA, s.text);
    expect(prepared['status']).toBe('pending_approval');
    const approvalId = String(prepared['approvalId']);
    // Asking again with the approval ID before the owner approved sends nothing.
    expect((await aiAsk(w.mcpA, s.text, approvalId))['status']).toBe('pending_approval');
    await pause(4_000);
    expect(await markoHasCard(w, s.marker)).toBe(false);
    const offers = await mcpB.call('agentlink_inbox', { openOffers: true });
    expect(JSON.stringify(offers.structured)).not.toContain(s.marker);

    await approveAskOnHome(a.page, approvalId);
    await openConversation(a.page, MARKO);
    // The owner approved in the app; the approved request runs once, by its approval ID (06 §2.5).
    expect((await aiAsk(w.mcpA, s.text, approvalId))['status']).toBe('ok');
    const id = await waitCard(b.page, s.marker);
    await waitAskState(a.page, id, 'waiting');

    // Marko's AI cannot confirm: the ask stays waiting and nothing is recorded.
    const records = recordsOf(w.notary, w.tali);
    const tried = await mcpB.call('agentlink_respond_to_terms', {
      envelopeId: id,
      decision: 'accept',
    });
    expect(tried.structured['status']).not.toBe('ok');
    await pause(3_000);
    expect(await b.page.locator(`li.hm-msg[data-msg-id="${id}"] [data-ask-open]`).count()).toBe(1);
    expect(await askStatesOf(a.page, id)).toContain('waiting');
    expect(recordsOf(w.notary, w.tali)).toBe(records);
    // Clean up: Marko declines (free).
    await declineInApp(b.page, id);
    await waitAskState(a.page, id, 'declined');
  }, 240_000);

  it('a prompt-injected AI fills the cap: the owner can still ask (an AI-prepared ask is dismissed), and Dismiss clears the rest', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b } = w.two;
    const injected: string[] = [];
    const approvals: string[] = [];
    let refused: Record<string, unknown> | undefined;
    for (let i = 0; i < 6 && refused === undefined; i += 1) {
      const s = statement(`Injected ask ${String(i)}`);
      injected.push(s.marker);
      const answer = await aiAsk(w.mcpA, s.text);
      if (answer['status'] === 'pending_approval') approvals.push(String(answer['approvalId']));
      else refused = answer;
    }
    // The AI is stopped at the per-contact cap.
    expect(approvals.length).toBe(3);
    expect(JSON.stringify(refused)).toMatch(/ask_limit/i);

    // The owner's own ask is never blocked by the cap.
    const s = statement('Owner ask past the cap');
    await openConversation(a.page, MARKO);
    await askInApp(a.page, s.text, MARKO);
    const id = await waitCard(b.page, s.marker);
    const shown = await activityText(a.page, MARKO);
    expect(shown).toMatch(new RegExp(`You dismissed an ask your AI prepared( for ${MARKO})?`));
    expect(shown).toContain('Replaced by your newer ask');

    // Exactly one AI-prepared ask made room for the owner's.
    const pending = async (): Promise<string[]> => {
      const out: string[] = [];
      for (const approvalId of approvals) {
        const got = await w.mcpA.call('agentlink_get_approval', { approvalId });
        if (got.structured['approval'] === 'pending') out.push(approvalId);
      }
      return out;
    };
    const left = await pending();
    expect(left.length).toBe(approvals.length - 1);

    // Dismiss clears the AI's other prepared asks (no presence); Home shows one card at a time.
    const gesturesA = a.gestures.get;
    await navTo(a.page, 'Home');
    for (let i = 0; i < left.length; i += 1) await dismissFirstAskOnHome(a.page);
    expect(await pending()).toEqual([]);
    expect(a.gestures.get - gesturesA).toBe(0);
    // None of the AI's asks was ever sent.
    await openConversation(a.page, MARKO);
    for (const marker of injected) expect(await markoHasCard(w, marker)).toBe(false);
    // Clean up: Marko declines the owner's ask.
    await declineInApp(b.page, id);
    await waitAskState(a.page, id, 'declined');
  }, 300_000);

  it('a confirmed ask waiting for credits survives a restart, then records once credits arrive', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    const { a, b } = w.two;
    const s = statement('Handover on Friday');
    await askInApp(a.page, s.text, MARKO);
    const id = await waitCard(b.page, s.marker);
    const records = recordsOf(w.notary, w.tali);
    const accepted = acceptedReceiptsOf(w.notary, w.tali);
    // Tali's credits run out before Marko answers.
    w.notary.fund(w.tali, 0n);
    await confirmInApp(b.page, id);
    await waitAskState(a.page, id, 'confirmed_waiting_credits');
    expect(await askWordsOf(a.page, id)).toBe('Confirmed · Recording when credits arrive');
    expect(recordsOf(w.notary, w.tali)).toBe(records);

    // Restart: Tali quits the app and the AI app; both start again.
    await w.two.quitA();
    await w.mcpA.close();
    w.mcpA = await startAiAppMcp(w.two.pcA, undefined);
    const mcp = w.mcpA;
    ch.closers.push(() => mcp.close());
    const run = await startUiRun(w.two.pcA, w.files, ch.closers);
    await a.page.goto(run.link);
    await a.page.waitForURL((url) => url.pathname === '/');
    await openConversation(a.page, MARKO);
    await waitAskState(a.page, id, 'confirmed_waiting_credits');
    expect(recordsOf(w.notary, w.tali)).toBe(records);

    // Credits arrive: the record is made once, and both sides reach Agreed.
    w.notary.fund(w.tali, 5n * FEE_UNITS);
    await until(
      'the record once credits arrive',
      async () => (recordsOf(w.notary, w.tali) === records + 1 ? true : undefined),
      120_000,
    );
    // Marko's ACCEPTED receipt follows the late record.
    await until(
      "Marko's receipt on the late record",
      async () => (acceptedReceiptsOf(w.notary, w.tali) === accepted + 1 ? true : undefined),
      120_000,
    );
    await waitAskState(b.page, id, 'agreed', 120_000);
    expect(recordsOf(w.notary, w.tali)).toBe(records + 1);
    expect(w.notary.creditOf(w.tali)).toBe(4n * FEE_UNITS);
    await waitAskState(a.page, id, 'agreed', 120_000);
  }, 360_000);

  it('no statement appears in notifications, Activity, errors or logs', async (ctx) => {
    const w = await setup(ctx);
    if (w === undefined) return;
    await activityText(w.two.a.page, MARKO);
    await activityText(w.two.b.page, TALI);
    await bell(w.two.a.page);
    await bell(w.two.b.page);
    const places: Record<string, readonly string[]> = {
      'the bell and Activity': shownToOwners,
      'the OS notifier': harnessCapture.notes,
      'the app and MCP logs': harnessCapture.logs,
      "Tali's notifications, Activity and error answers": w.capA.bodies,
      "Marko's notifications, Activity and error answers": w.capB.bodies,
    };
    expect(markers.length).toBeGreaterThan(5);
    for (const [where, items] of Object.entries(places)) {
      for (const marker of markers) {
        expect(
          items.some((item) => item.includes(marker)),
          `a statement reached ${where}`,
        ).toBe(false);
      }
    }
    // The capture saw the notifications and Activity answers (the check is not vacuous).
    expect(w.capA.bodies.length).toBeGreaterThan(0);
    expect(w.capB.bodies.length).toBeGreaterThan(0);
  }, 120_000);
});
