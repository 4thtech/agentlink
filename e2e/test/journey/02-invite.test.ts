// W4-JOURNEY-E2E chapter 2, Contacts and invites (WAVE-4 build plan §1 steps 2–3; D-139 short invite
// links; 08 §4). Two computers on one relay and one drop, each with its owner's real passkey (the
// virtual authenticator). See world.ts for the gesture counter and the no-reload probe.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { until } from '../app-world.js';
import {
  ACCEPT_WITH,
  acceptInviteInApp,
  chapter,
  checkInviteInApp,
  createInviteInApp,
  createInviteWithPresence,
  eventually,
  journeyWorld,
  navTo,
  pairedWith,
  SHORT_INVITE,
  text,
  twoOwners,
  WAVE4,
  type JourneyPage,
} from './world.js';
import {
  CLS_BUDGET,
  emulateReducedMotion,
  expectFadesOnly,
  expectStableLayout,
  layoutShiftScore,
  observeLayoutShift,
} from '../helpers/motion.js';
import {
  inviteFromScreen,
  inviteLinkOnScreen,
  openInviteScreen,
  seesConnectedThenNames,
  seesConnectedUnnamed,
  namesContact,
} from './helpers-u4.js';

const ch = chapter();
beforeAll(() => ch.start(), 120_000);
afterAll(() => ch.stop());

const contactList = (page: JourneyPage['page']) => page.getByRole('list', { name: 'Your people' });

/** The contact row appears in the list by itself; its detail shows the 12 digits. */
async function seesSafetyCode(jp: JourneyPage, name: string): Promise<void> {
  const { page } = jp;
  await eventually(
    `the contact list shows ${name}`,
    async () => (await contactList(page).getByText(name).count()) > 0,
    30_000,
  );
  await contactList(page).getByText(name).first().click();
  await page.getByText('Contact check', { exact: true }).first().waitFor({ timeout: 30_000 });
}

describe('chapter 2: contacts and invites', () => {
  // Passes today. Accepts a long or a short link, so it stays green when W4-SHORT-INVITE lands.
  it('an invite accepted on computer 2 pairs both agents, with one Touch ID and no reload', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld();
    const { a, b, mcpA, mcpB } = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const aProbe = await a.arm();
    const bProbe = await b.arm();
    const aBefore = a.gestures.total();
    const bBefore = b.gestures.total();

    const link = await createInviteInApp(a);
    expect(link).not.toBe('');
    await acceptInviteInApp(b, link, 'Ana');
    // Both agents complete the pairing over the shared relay (the pages: see the next test).
    await until('Bo is paired with Ana', () => pairedWith(mcpB, 'Ana'), 30_000);
    await until('Ana is paired with Bo', () => pairedWith(mcpA, 'Bo'), 30_000);

    // Gestures: SEC-INVITE-CAPS (owner decision 18 Nov 2026; 08 §1 `invite.create`, 11 §5.12):
    // creating an invite needs one (Create invite with Touch ID); accepting needs one.
    expect(a.gestures.total() - aBefore).toBe(1);
    expect(b.gestures.total() - bBefore).toBe(1);
    await aProbe.check();
    await bProbe.check();
    // Zero access: the relay never holds the link's secret.
    expect(JSON.stringify(world.relays.events())).not.toContain(link.split('#')[1] ?? '?');
  }, 180_000);

  // Gate (still): W4-INVITES-LIST made both Contacts pages follow (the inviter while its invite is
  // open, the accepter for two minutes after Connect), but in this run neither agent completes the
  // pairing within 30 s when nothing calls the AI app's MCP server: computer 1 keeps "Waiting for them
  // to accept" and computer 2 "Connecting to …" (checked 29 Oct on w4-short-invite). The host pass
  // and the idle MCP server's publisher lease need a look (06 §6); the orchestrator routes it.
  it.runIf(WAVE4)(
    'both Contacts pages reach the 12 digits by themselves, with no navigation (30 s)',
    async (ctx) => {
      const ready = ch.need(ctx);
      if (ready === undefined) return;
      const world = journeyWorld();
      const { a, b } = await twoOwners(ready.browser, ready.files, world, ch.closers);
      const aProbe = await a.arm();
      const bProbe = await b.arm();
      const link = await createInviteInApp(a);
      await a.page.getByText('Waiting for them to accept').first().waitFor();
      await acceptInviteInApp(b, link, 'Ana');
      await seesSafetyCode(b, 'Ana');
      await seesSafetyCode(a, 'Bo');
      await aProbe.check();
      await bProbe.check();
    },
    180_000,
  );

  // W4-SHORT-INVITE (link, drop object) and W4-INVITES-LIST (pending row read from the server,
  // Cancel).
  it('a short invite link; a pending row that survives leaving the page; Cancel (D-139)', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld();
    const { a, b } = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const aProbe = await a.arm();

    // The link is short: `https://<host>/i#2.<43>`, at most 80 characters.
    const link = await createInviteInApp(a);
    expect(link).toMatch(SHORT_INVITE);
    expect(link.length).toBeLessThanOrEqual(80);
    // The drop holds only the ALI1 ciphertext: never the link secret.
    const secret = link.split('#')[1] ?? '?';
    const dropDump = JSON.stringify(
      world.drop.seen.map((s) => ({ ...s, body: Buffer.from(s.body).toString('latin1') })),
    );
    expect(dropDump).not.toContain(secret);
    expect(dropDump).not.toContain(secret.slice(2));

    // The open invite is a pending row, read from the server (it survives leaving the page).
    // (Inbox goes through Go to in the wave-4 shell: world.ts INTERIM.)
    await navTo(a.page, 'Inbox');
    await navTo(a.page, 'Contacts');
    await a.page.getByText('Waiting for them to accept').first().waitFor();
    await a.page.getByRole('button', { name: 'Cancel' }).first().click();
    await eventually(
      'the pending row goes',
      async () => !(await text(a.page)).includes('Waiting for them to accept'),
    );

    // A cancelled invite cannot be used on computer 2.
    await checkInviteInApp(b, link);
    await eventually('the invite is refused', async () =>
      /expired|already used|can't be used|isn't a complete/.test(await text(b.page)),
    );
    await aProbe.check();
  }, 180_000);

  // W4-PEOPLE-INVITE (prototype v23 A5): the Invite screen. A short link at once, Copy with the ✓
  // moment, the pending row with Cancel invite, Under the hood's long link and QR code; reduced
  // motion fades only and the screen does not shift (CLS ≤ 0.01).
  it('the Invite screen: a short link, Copy ✓, a pending row, then their accept pairs both', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld();
    const { a, b, mcpA, mcpB } = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const aProbe = await a.arm();

    await emulateReducedMotion(a.page);
    // The page's earlier shifts (the shell loading) are the baseline: this screen adds none.
    await navTo(a.page, 'Contacts');
    await observeLayoutShift(a.page);
    const before = await layoutShiftScore(a.page);
    await openInviteScreen(a.page);
    await createInviteWithPresence(a.page);
    const shown = await inviteLinkOnScreen(a.page);
    expect(shown).toMatch(SHORT_INVITE);
    await a.page.getByRole('button', { name: 'Copy', exact: true }).click();
    await a.page.getByRole('button', { name: 'Copied', exact: true }).waitFor();
    await expectFadesOnly(a.page);
    await expectStableLayout(a.page, before + CLS_BUDGET);
    await a.page.getByRole('button', { name: 'Done', exact: true }).click();

    const link = await inviteFromScreen(a, 'Bo');
    expect(link).toMatch(SHORT_INVITE);
    await a.page.getByText('Waiting for Bo to accept').first().waitFor();
    await a.page.getByRole('button', { name: 'Cancel invite' }).first().waitFor();

    await acceptInviteInApp(b, link, 'Ana');
    await until('Bo is paired with Ana', () => pairedWith(mcpB, 'Ana'), 30_000);
    await until('Ana is paired with Bo', () => pairedWith(mcpA, 'Bo'), 30_000);
    // Both pages show the Connected moment (A7): each owner names the contact (WP-3), then the digits.
    await seesConnectedThenNames(b.page, 'Ana', 'Ana K');
    await seesConnectedThenNames(a.page, 'Bo', 'Bo K');
    // BETA-060-W2-PEOPLE: "You are connected" is its own screen; Done goes back to the list.
    await a.page.getByRole('button', { name: 'Done', exact: true }).click();
    // W4-WIRE-3 (owner walkthrough 30 Oct): the accepted invite leaves the pending list at once, no
    // reload. The first link was copied (it may have gone to someone), so it stays as the one
    // unnamed row with Cancel invite: the "Someone" row of the walkthrough was that second link.
    await eventually(
      'the accepted invite leaves the pending list',
      async () => !(await text(a.page)).includes('Waiting for Bo to accept'),
      20_000,
    );
    await a.page.getByText('Waiting for them to accept').first().waitFor();
    expect(await a.page.getByRole('button', { name: 'Cancel invite' }).count()).toBe(1);
    await aProbe.check();
  }, 180_000);

  // W6-ACCEPT-CONNECTED (golden-path QA 0.4.8, P1-B): over the real relays the accept's request
  // waits for the relays' answers (~10 s) while the inviter already answered, so the pairing
  // completes (in the AI app's own MCP server, another agent handle on the same store) before the
  // accept returns. The accepter still gets "You and Ana are connected", and "Connecting to Ana…"
  // goes.
  it('the accepter reaches the Connected moment when the relays answer slowly', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld({ okDelayMs: 5_000 });
    const { a, b, mcpB } = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const link = await inviteFromScreen(a, 'Bo');
    await acceptInviteInApp(b, link, 'Ana');
    // The AI app's MCP server completes the pairing while the accept still waits for the relays.
    await until('Bo is paired with Ana', () => pairedWith(mcpB, 'Ana'), 30_000);
    await seesConnectedUnnamed(b.page, 'Ana');
    // Once the accept has returned (the relays answered), nothing says it is still connecting; the
    // owner's naming waits for that (one owner operation at a time).
    await new Promise((r) => setTimeout(r, 6_000));
    await seesConnectedUnnamed(b.page, 'Ana');
    await namesContact(b.page, 'Ana K');
    expect(await text(b.page)).not.toContain('Connecting to Ana…');
  }, 180_000);

  // REL051-CF1 (R1-CLASS-01, -06): one invite, two accepters. The second one had the card open
  // before the first accepted; its accept is refused by the inviter with no message (04 §3.6), so its
  // row moves from "Connecting" to the waiting hint by itself, and Cancel removes it for good.
  it('one invite, two accepters: the other one sees the waiting hint and can cancel', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld();
    const { a, b, mcpA, mcpB } = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const second = await twoOwners(ready.browser, ready.files, world, ch.closers);
    const late = second.b;
    const link = await createInviteInApp(a);
    await checkInviteInApp(late, link);
    await late.page
      .getByText(/invites you to connect your AIs$/)
      .first()
      .waitFor();
    // Both click Accept, one a moment after the other (the classroom race: once the invite is used
    // its short link stops working, so a later accept is refused at once instead). Which answer
    // reaches Ana first is up to the network (on a slow runner the second click sometimes wins), so
    // the winner is whichever pairs; the other one is the accepter this test follows.
    await acceptInviteInApp(b, link, 'Ana');
    await late.page.getByRole('button', { name: ACCEPT_WITH }).click();
    const firstWon = await until(
      'one Bo is paired with Ana',
      async () => {
        if ((await pairedWith(mcpB, 'Ana')) === true) return true;
        if ((await pairedWith(second.mcpB, 'Ana')) === true) return false;
        return undefined;
      },
      30_000,
    );
    const other = firstWon ? late : b;
    const otherMcp = firstWon ? second.mcpB : mcpB;
    await navTo(other.page, 'Home');
    await other.page
      .getByText(
        "Waiting for Ana's AgentLink. If someone else already used this invite, it won't connect: ask Ana for a new one.",
      )
      .first()
      .waitFor({ timeout: 40_000 });
    // The inviter has exactly one Bo: the second answer connected no one.
    const listed = await mcpA.call('agentlink_list_contacts');
    expect((listed.structured['contacts'] as unknown[]).length).toBe(1);
    expect(await pairedWith(otherMcp, 'Ana')).toBeUndefined();
    await other.page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await eventually(
      'the waiting row is gone',
      async () => !(await text(other.page)).includes("Waiting for Ana's AgentLink"),
      15_000,
    );
    await other.page.reload();
    await other.page.waitForLoadState();
    await new Promise((r) => setTimeout(r, 3_000));
    expect(await text(other.page)).not.toContain('Connecting to Ana');
    expect(await text(other.page)).not.toContain("Waiting for Ana's AgentLink");
  }, 240_000);

  // Gate: the same pairing follow as the test above it ("both Contacts pages reach the 12 digits
  // by themselves"): neither page completes the pairing in 30 s while nothing calls the MCP server.
  it.runIf(WAVE4)(
    'both sides see "You and … are connected" with the 12 digits (A7)',
    async (ctx) => {
      const ready = ch.need(ctx);
      if (ready === undefined) return;
      const world = journeyWorld();
      const { a, b } = await twoOwners(ready.browser, ready.files, world, ch.closers);
      const link = await inviteFromScreen(a, 'Bo');
      await acceptInviteInApp(b, link, 'Ana');
      await seesConnectedThenNames(b.page, 'Ana', 'Ana K');
      await seesConnectedThenNames(a.page, 'Bo', 'Bo K');
    },
    180_000,
  );
});
