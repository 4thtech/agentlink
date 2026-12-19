// M1-11a acceptance in a real browser: the local approval UI on `http://localhost:<port>` (08 §1;
// 11 §6.2.1; 02 J4; 04 §2.5, §2.5.2; D-68), in Chromium with a CDP virtual authenticator (WebAuthn
// PRF, user verification, resident keys; no hardware). M1-11b-2c: the server-rendered page is gone,
// so this runs the built local app (apps/local-ui, the CLI's bundle) against the real server, the
// real owner store and real owner signatures. The passkey is set up where the app offers it: the
// first-run page, with the master code once (M1-UX-FIRSTRUN-V2-c).
//
// Covered: J4 end to end with the passkey; review together (W4-HOME: Home's bulk approve under
// Under the hood) signs exactly the picked items with one passkey gesture; a commitment cannot be selected and "Remember for this contact" is absent
// from the batch view; injected HTML and script in request text render inert; a PRF-less
// authenticator, or a browser with no passkeys at all, falls back to the master code; the session
// link is single-use; wrong codes back off; the page loads nothing from the removed page.
//
// CI installs Chromium for Playwright and builds the app (ci.yml), so there the test always runs
// and a browser that cannot start, or a missing build, fails it. Locally, without the Playwright
// browsers or the build, it is skipped; set AGENTLINK_TEST_CHROMIUM to a Chromium or
// chrome-headless-shell executable to run it.
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  FREE_PRESENCE_ATTEMPTS,
  startApprovalServerWith,
  type ApprovalServer,
  type ApprovalServerSource,
} from './approval-server.js';
import {
  approvalId as id,
  fakeSource,
  ownerSigValid,
  ownerWorld,
  type FakeSource,
  type OwnerWorld,
} from './approval-ui.fixture.js';
import { KeychainOwnerKeyStore } from './owner-keystore.js';
import { OWNER_PASSKEY_ACCOUNT } from './owner-passkey.js';
import {
  SWITCH_TO_PASSKEY,
  USE_PASSKEY,
  builtApp,
  switchToPasskey,
} from './local-ui-app.fixture.js';

let world: OwnerWorld;
let browser: Browser | undefined;
let launchError: unknown;
let app: Map<string, Uint8Array> | undefined;

beforeAll(async () => {
  world = await ownerWorld('agentlink-m1-11a-browser-');
  app = builtApp();
  const executablePath = process.env['AGENTLINK_TEST_CHROMIUM'];
  try {
    browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  } catch (error) {
    launchError = error;
  }
}, 120_000);

afterAll(async () => {
  await browser?.close();
  world.cleanup();
});

const servers: ApprovalServer[] = [];
const contexts: BrowserContext[] = [];
afterEach(async () => {
  await Promise.all(contexts.splice(0).map((c) => c.close()));
  await Promise.all(servers.splice(0).map((s) => s.close()));
  await world.keychain.delete(OWNER_PASSKEY_ACCOUNT);
});

/** Skips locally when no browser could start or the app is not built; in CI that is a failure. */
function needBrowser(skip: () => void): void {
  if (browser !== undefined && app !== undefined) return;
  if (process.env['CI'] !== undefined) {
    throw browser === undefined ? launchError : new Error('the app is not built (pnpm build)');
  }
  skip();
}

async function start(source: ApprovalServerSource = fakeSource(world)): Promise<{
  server: ApprovalServer;
  source: FakeSource;
  link: () => Promise<string>;
}> {
  const opened: string[] = [];
  if (app === undefined) throw new Error('unreachable');
  const server = await startApprovalServerWith(
    { source, localUi: { assets: { files: app } } },
    {
      keychain: world.keychain,
      openOwnerStore: (expected) => KeychainOwnerKeyStore.open(world.keychain, expected),
      opener: (url) => {
        opened.push(url);
        return Promise.resolve(true);
      },
      notifier: () => Promise.resolve(true),
    },
  );
  servers.push(server);
  return {
    server,
    source: source as FakeSource,
    link: async () => {
      await server.open();
      return opened[opened.length - 1] ?? '';
    },
  };
}

interface AuthPage {
  readonly page: Page;
  /** The virtual authenticator's credentials with their sign counts (one per gesture). */
  readonly signCounts: () => Promise<number[]>;
}

/** A page with a CDP virtual authenticator (internal, resident keys, UV, PRF as asked). */
async function pageWithAuthenticator(hasPrf: boolean): Promise<AuthPage> {
  if (browser === undefined) throw new Error('unreachable');
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf,
      automaticPresenceSimulation: true,
    },
  });
  return {
    page,
    signCounts: async () => {
      const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
      return credentials.map((c) => c.signCount);
    },
  };
}

/** A page in a browser without WebAuthn (no PublicKeyCredential). */
async function pageWithoutPasskeys(): Promise<Page> {
  if (browser === undefined) throw new Error('unreachable');
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  await page.addInitScript(() => {
    Reflect.deleteProperty(globalThis, 'PublicKeyCredential');
  });
  return page;
}

/** The owner sets up the localhost passkey in the app with the master code once. */
async function setUpPasskey(page: Page, origin: string): Promise<void> {
  await switchToPasskey(page, origin, world.code);
}

const card = (page: Page, n: number) => page.locator(`[data-approval="${id(n)}"]`);
/**
 * W4-HOME: `/` is Home. The soonest request is the card on top; the others open under "+N more
 * waiting"; Under the hood adds the bulk review, where only free plain requests can be picked.
 */
async function homeBulk(page: Page, waiting: number): Promise<void> {
  await card(page, 1).waitFor();
  await page
    .getByRole('switch', { name: /Under the hood/ })
    .first()
    .click();
  await page.getByRole('button', { name: `+${String(waiting - 1)} more waiting` }).click();
}
const pick = (page: Page, n: number) =>
  page.getByRole('checkbox', {
    name: `Select Send a message to Contact ${String(n)}`,
    exact: true,
  });
const CODE_LABEL = 'Master code';
/** The wrong-code backoff's free attempts (approval-server.ts), pinned. */
const FREE_ATTEMPTS = 3;
const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

describe('the local approval UI (M1-11a; Chromium, virtual PRF authenticator)', () => {
  it('J4: the passkey set up in the app, then the owner reviews the card and approves with it', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const { page } = await pageWithAuthenticator(true);
    await page.goto(await link());
    // An owner without a passkey: one next step, a plain link to the first-run page. The old
    // page's inline set-up is gone (M1-11b-2c).
    const next = page.getByRole('link', { name: SWITCH_TO_PASSKEY });
    await next.waitFor();
    expect(await next.getAttribute('href')).toBe('/first-run');
    expect(await page.getByRole('button', { name: 'Set up a passkey' }).count()).toBe(0);
    // First run (11 §6.2.1): never give the code to the AI.
    await page.goto(`${server.origin}/first-run`);
    await page.getByText('Never give it to your AI.', { exact: false }).waitFor();
    await setUpPasskey(page, server.origin);

    // The agent asks for something outside its rules (J4 step 1-2).
    source.add(1, {
      summary: 'Record a proof · Denis · $0.10',
      details: {
        who: 'Denis',
        what: 'Record a proof',
        cost: '$0.10',
        expires: '12 Oct 2026 14:02 UTC',
        rule: 'Your rules ask you to approve every proof.',
        fromAi: [{ name: 'path', value: 'report.pdf' }],
      },
    });
    await page.goto(server.approvalUrl(id(1)));
    // J4 step 3: who, what, cost and the rule in plain words.
    const box = card(page, 1);
    // SEC-CARD-FULLTEXT: "From your AI" is folded (not needed to decide); opened to read it here.
    await box.locator('details.al-from-ai > summary').click();
    for (const text of [
      'Denis',
      'Record a proof',
      '$0.10',
      'Your rules ask you to approve every proof.',
      'report.pdf',
    ]) {
      await box.getByText(text, { exact: false }).first().waitFor();
    }
    await page.getByText("Your AI can't approve this for you.").first().waitFor();
    // UX1113-N2: nothing is decided before the owner presses the passkey button (one step).
    expect(source.applied).toEqual([]);
    await box
      .getByRole('button', { name: /^Approve with (Touch ID|Windows Hello|your passkey)$/ })
      .click();
    await page.getByText('Approved.').waitFor();
    expect(source.applied).toHaveLength(1);
    const signed = source.applied[0];
    if (signed === undefined) throw new Error('unreachable');
    expect(ownerSigValid(world.owner, signed.body, signed.sig)).toBe(true);
    expect(signed.body['op']).toBe('approval.decide');
    expect((signed.body['params'] as Record<string, unknown>)['approvalId']).toBe(id(1));
    // J4 step 4: the request is no longer pending.
    expect(source.pending(1)).toBe(false);
  }, 120_000);

  it('review together: one passkey gesture signs exactly the selected items; terms stay apart', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const { page, signCounts } = await pageWithAuthenticator(true);
    await page.goto(await link());
    await setUpPasskey(page, server.origin);
    for (const n of [1, 2, 3, 4]) source.add(n);
    source.add(5, { commitment: true, summary: 'Answer their terms · Ana · Free' });
    await page.goto(`${server.origin}/`);
    await homeBulk(page, 5);

    // The commitment is listed but cannot be picked (D-31, 04 §2.5.2).
    const terms = card(page, 5);
    await terms.waitFor();
    await page.getByText('Kind Terms').first().waitFor();
    expect(await page.getByRole('checkbox', { name: /Answer their terms/ }).count()).toBe(0);
    // "Remember for this contact" is never part of the batch view (06 §3, 11 §6.2.1).
    expect(await page.getByText('Remember for this contact').count()).toBe(0);

    // W4-HOME: Home's bulk review approves the picked requests (Deny is each card's own button).
    await pick(page, 2).check();
    await pick(page, 4).check();
    // 3 is left unpicked.
    expect(await pick(page, 3).isChecked()).toBe(false);
    const before = await signCounts();
    // UX1113-N2: one step. "Approve 2 with <sensor>" is the gesture; what it covers is the
    // button's description (screen-reader text), not a second screen.
    expect(source.applied).toEqual([]);
    const bulkButton = page.getByRole('button', {
      name: /^Approve 2 with (Touch ID|Windows Hello|your passkey)$/,
    });
    await expect.poll(() => bulkButton.getAttribute('aria-describedby')).not.toBeNull();
    expect(
      await page
        .getByText('This covers exactly these 2. Anything new waits for your next review.')
        .count(),
    ).toBe(1);
    await bulkButton.click();
    await page.getByText('Approved 2.').waitFor();

    // One gesture (sign count + 1), one signed object, exactly the picked items.
    const after = await signCounts();
    expect((after[0] ?? 0) - (before[0] ?? 0)).toBe(1);
    expect(source.applied).toHaveLength(1);
    const signed = source.applied[0];
    if (signed === undefined) throw new Error('unreachable');
    expect(ownerSigValid(world.owner, signed.body, signed.sig)).toBe(true);
    expect(signed.body['op']).toBe('approval.decideBatch');
    const items = (signed.body['params'] as { items: { approvalId: string; decision: string }[] })
      .items;
    expect(items.map((i) => [i.approvalId, i.decision])).toEqual([
      [id(2), 'approve'],
      [id(4), 'approve'],
    ]);
    expect(source.pending(1)).toBe(true);
    expect(source.pending(3)).toBe(true);
    expect(source.pending(5)).toBe(true);
  }, 120_000);

  it('leaves out an item decided elsewhere during the review, and says so', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { source, link } = await start();
    const page = await pageWithoutPasskeys();
    for (const n of [1, 2, 3, 4]) source.add(n);
    await page.goto(await link());
    await homeBulk(page, 4);
    for (const n of [2, 3, 4]) await pick(page, n).check();
    source.remove(3);
    // The master code is what works here: the button opens the code, and the list is read again
    // only when it is sent, so the dropped item is said after the code, with nothing sent for 3.
    await page.getByRole('button', { name: 'Approve 3 selected' }).click();
    await page.getByLabel(CODE_LABEL).fill(world.code);
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.getByText('1 request is no longer waiting and was left out.').waitFor();
    expect(source.applied).toEqual([]);
    await page.getByRole('button', { name: 'Approve 2 selected' }).click();
    await page.getByLabel(CODE_LABEL).fill(world.code);
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.getByText('Approved 2.').waitFor();
    const items = (source.applied[0]?.body['params'] as { items: { approvalId: string }[] }).items;
    expect(items.map((i) => i.approvalId)).toEqual([id(2), id(4)]);
  }, 120_000);

  it('renders injected HTML and script in contact names, file names and summaries inert', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const { page } = await pageWithAuthenticator(true);
    source.add(1, {
      summary: `Send a message · ${XSS} · Free`,
      details: {
        headline: `Send a message ${XSS}`,
        who: `Denis ${XSS}`,
        what: 'Send a message',
        cost: 'Free',
        expires: '12 Oct 2026 14:02 UTC',
        rule: 'This is outside your rules.',
        fromAi: [
          { name: `path${XSS}`, value: `/tmp/${XSS}.pdf` },
          { name: 'text', value: '</section><button>Approve 9</button>' },
        ],
      },
    });
    await page.goto(await link());
    await card(page, 1).waitFor();
    await page.goto(server.approvalUrl(id(1)));
    await card(page, 1).getByText(`Denis ${XSS}`).waitFor();
    await card(page, 1)
      .getByRole('heading', { name: `Send a message ${XSS}` })
      .waitFor();
    for (const view of ['/', `/approve/${id(1)}`]) {
      await page.goto(`${server.origin}${view}`);
      // N3: Home's compact card folds the AI's words behind Review.
      if (view === '/')
        await card(page, 1).getByRole('button', { name: 'Review', exact: true }).click();
      // SEC-CARD-FULLTEXT: "From your AI" is folded (not needed to decide); opened to read it here.
      await card(page, 1).locator('details.al-from-ai > summary').click();
      await card(page, 1).getByText(`/tmp/${XSS}.pdf`).waitFor();
      expect(await page.evaluate(() => (globalThis as { __xss?: unknown }).__xss)).toBeUndefined();
      expect(await page.locator('main img').count()).toBe(0);
      expect(await page.locator('main script').count()).toBe(0);
      expect(await page.getByRole('button', { name: 'Approve 9' }).count()).toBe(0);
    }
  }, 120_000);

  it('a PRF-less authenticator registers nothing; the master code or owner passphrase approves', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const { page } = await pageWithAuthenticator(false);
    await page.goto(await link());
    await page.goto(`${server.origin}/first-run`);
    await page.getByLabel('Master code').fill(world.code);
    await page.getByRole('button', { name: USE_PASSKEY }).click();
    // F49: in the browser the copy would suggest (Chrome on Linux) it says so plainly instead.
    await page
      .getByText(
        /This passkey can't protect approvals here\.|can't protect approvals yet, so AgentLink uses your master code/,
      )
      .waitFor();
    expect(await world.keychain.get(OWNER_PASSKEY_ACCOUNT)).toBeNull();

    source.add(1);
    source.add(2);
    source.add(3);
    await page.goto(`${server.origin}/`);
    await homeBulk(page, 3);
    await pick(page, 2).check();
    await pick(page, 3).check();
    await page.getByRole('button', { name: 'Approve 2 selected' }).click();
    await page.getByLabel(CODE_LABEL).waitFor();
    expect(
      await page
        .getByRole('button', { name: /^Confirm with (Touch ID|Windows Hello|your passkey)$/ })
        .count(),
    ).toBe(0);
    await page.getByLabel(CODE_LABEL).fill(world.code);
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.getByText('Approved 2.').waitFor();
    expect(source.applied).toHaveLength(1);
  }, 120_000);

  it('a browser without passkeys says so and uses the master code', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const page = await pageWithoutPasskeys();
    await page.goto(await link());
    await page
      .getByText(/(Touch ID|Windows Hello|Your passkey) isn't available here\./)
      .first()
      .waitFor();
    expect(await page.getByRole('button', { name: 'Set up a passkey' }).count()).toBe(0);
    source.add(1);
    await page.goto(server.approvalUrl(id(1)));
    await card(page, 1).getByRole('button', { name: 'Deny', exact: true }).click();
    await page.getByLabel(CODE_LABEL).fill(world.code);
    await page.getByRole('button', { name: 'Confirm denial' }).click();
    await page.getByText('Denied.').waitFor();
    expect((source.applied[0]?.body['params'] as Record<string, unknown>)['decision']).toBe('deny');
  }, 120_000);

  it('the session link opens the page once; a second browser gets the expired page', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { link } = await start();
    const url = await link();
    const first = await pageWithoutPasskeys();
    await first.goto(url);
    // W4-HOME: Home, with nothing waiting (no approval card).
    await first.getByRole('heading', { name: 'Home', level: 1 }).waitFor({ state: 'attached' });
    await first.getByRole('heading', { name: 'People' }).waitFor();
    expect(await first.getByRole('region', { name: 'Waiting for your approval' }).count()).toBe(0);
    expect(new URL(first.url()).search).toBe('');
    const second = await pageWithoutPasskeys();
    const res = await second.goto(url);
    expect(res?.status()).toBe(401);
    await second.getByText('This link has expired', { exact: false }).waitFor();
  }, 60_000);

  it('after repeated wrong codes the page asks the owner to wait', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const page = await pageWithoutPasskeys();
    source.add(1);
    await page.goto(await link());
    await page.goto(server.approvalUrl(id(1)));
    const box = card(page, 1);
    // Pinned (IR-M1-11a-1 L-1): without the exported constant this fails instead of looping zero times.
    expect(FREE_PRESENCE_ATTEMPTS).toBe(FREE_ATTEMPTS);
    let tries = 0;
    for (let i = 0; i <= FREE_ATTEMPTS; i += 1) {
      tries += 1;
      await box.getByRole('button', { name: 'Approve', exact: true }).click();
      await page.getByLabel(CODE_LABEL).fill('AAAA BBBB CCCC DDDD EEEE FFFF');
      await page.getByRole('button', { name: 'Confirm approval' }).click();
      await page
        .getByText(i < FREE_ATTEMPTS ? "That didn't match" : 'Too many wrong tries.', {
          exact: false,
        })
        .last()
        .waitFor();
    }
    expect(tries).toBe(FREE_ATTEMPTS + 1);
    expect(source.applied).toEqual([]);
  }, 120_000);

  it('before the owner is set up, owner operations are blocked with the reason', async (ctx) => {
    needBrowser(() => ctx.skip());
    const source = fakeSource(world);
    source.context = () => Promise.resolve(undefined);
    source.add(1);
    const { link } = await start(source);
    const { page } = await pageWithAuthenticator(true);
    await page.goto(await link());
    // REL051-UF1: with no ID yet, Home leads with "Create your first ID"; the waiting approval keeps
    // its reason visible next to it (REL051-INTFIX).
    await page.getByText('Finish setting up AgentLink first', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: 'Create your first ID' }).waitFor();
    // 11 §5.1: never "owner key" in the default UI.
    expect(await page.getByText('owner key', { exact: false }).count()).toBe(0);
    expect(await page.getByRole('button', { name: 'Set up a passkey' }).count()).toBe(0);
    expect(await page.getByRole('button', { name: /^Approve/ }).count()).toBe(0);
  }, 60_000);
});

// M1-11a-ux (owner test 2026-10-25): the page was unstyled, printed the raw invite link and
// had a tiny master code box. The card leads with a plain headline, never shows the invite link,
// and the code field is full width, paste-friendly and can be shown. M1-11b-2c: in the app.
describe('the approvals as the owner sees them (M1-11a-ux; Chromium)', () => {
  const INVITE =
    'https://agentlink.4thtech.io/i#c2VjcmV0LWludml0ZS1ib2R5LXRoYXQtaXMtcXVpdGUtbG9uZw';
  const WHO = '“Ana” (self-declared) · owner 7F3A·19C2 · not in your contacts yet';
  const HEADLINE = 'Connect with “Ana” (self-declared)';
  const HINT = 'Your master code is the code you saved when you first set up AgentLink.';
  const addInvite = (source: FakeSource): void => {
    source.add(1, {
      summary: `Connect with a new contact · ${WHO} · Free`,
      details: {
        headline: HEADLINE,
        who: WHO,
        what: 'Connect with a new contact',
        cost: 'Free',
        expires: '12 Oct 2026 14:02 UTC',
        rule: 'Your rules ask you to approve every new contact.',
        fromAi: [{ name: 'inviteUrl', value: INVITE }],
      },
    });
  };

  it('accept invite: a plain headline, the name labelled self-declared, never the invite link', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const page = await pageWithoutPasskeys();
    addInvite(source);
    await page.goto(await link());
    for (const view of ['/', `/approve/${id(1)}`]) {
      await page.goto(`${server.origin}${view}`);
      const box = card(page, 1);
      // N3: the compact card on Home is one line, never a heading; the full view has the heading.
      if (view === '/') await box.getByText(HEADLINE, { exact: false }).first().waitFor();
      else await box.getByRole('heading', { name: HEADLINE }).waitFor();
      // N3: Home's compact card names who in its headline; the owner ID and "not in your contacts
      // yet" are in its facts under Review; `/approve/<id>` shows them at once.
      if (view === '/') await box.getByRole('button', { name: 'Review', exact: true }).click();
      await box.getByText(WHO, { exact: false }).first().waitFor();
      const html = await page.content();
      expect(html, view).not.toContain(INVITE);
      expect(html, view).not.toContain('inviteUrl');
      expect(html, view).not.toContain('agentlink.4thtech.io/i#');
    }
  }, 120_000);

  it('the code field: full width, no length limit, autocomplete off, show and hide, hint', async (ctx) => {
    needBrowser(() => ctx.skip());
    const { server, source, link } = await start();
    const page = await pageWithoutPasskeys();
    addInvite(source);
    await page.goto(await link());
    await page.goto(server.approvalUrl(id(1)));
    const box = card(page, 1);
    await box.getByRole('button', { name: 'Approve', exact: true }).click();
    const field = page.getByLabel(CODE_LABEL);
    await field.waitFor();
    expect(await field.getAttribute('type')).toBe('password');
    expect(await field.getAttribute('autocomplete')).toBe('off');
    expect(await field.getAttribute('spellcheck')).toBe('false');
    expect(await field.getAttribute('autocapitalize')).toBe('off');
    expect(await field.getAttribute('maxlength')).toBeNull();
    // The hint is shown and tied to the field.
    await page.getByText(HINT).waitFor();
    const describedBy = ((await field.getAttribute('aria-describedby')) ?? '').split(' ');
    expect(describedBy[0] ?? '').not.toBe('');
    expect(await page.locator(`[id="${describedBy[0] ?? ''}"]`).textContent()).toBe(HINT);
    // Long passphrases fit: nothing is clipped.
    const long = 'correct horse battery staple '.repeat(12);
    await field.fill(long);
    expect(await field.inputValue()).toBe(long);
    // Show and hide.
    const toggle = page.getByRole('button', { name: 'Show' });
    expect(await toggle.getAttribute('aria-pressed')).toBe('false');
    await toggle.click();
    expect(await field.getAttribute('type')).toBe('text');
    const hide = page.getByRole('button', { name: 'Hide' });
    expect(await hide.getAttribute('aria-pressed')).toBe('true');
    await hide.click();
    expect(await field.getAttribute('type')).toBe('password');
    // Full width: the field spans (nearly) the whole card.
    const fieldBox = await field.boundingBox();
    const cardBox = await box.boundingBox();
    if (fieldBox === null || cardBox === null) throw new Error('not laid out');
    expect(fieldBox.width).toBeGreaterThan(cardBox.width * 0.6);
    expect(fieldBox.height).toBeGreaterThanOrEqual(40);
    // Submitting clears the field; a wrong code still decides nothing.
    await page.getByRole('button', { name: 'Confirm approval' }).click();
    await page.getByText("That didn't match", { exact: false }).waitFor();
    expect(source.applied).toEqual([]);
  }, 120_000);

  it('is styled by the app, follows light and dark, fits a phone, and loads nothing from the old page', async (ctx) => {
    needBrowser(() => ctx.skip());
    if (browser === undefined) throw new Error('unreachable');
    const { server, source, link } = await start();
    addInvite(source);
    const url = await link();
    const requests: string[] = [];
    const context = await browser.newContext({
      viewport: { width: 360, height: 780 },
      colorScheme: 'light',
    });
    contexts.push(context);
    const page = await context.newPage();
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(url);
    // Home's compact card (N3) says it in one line.
    await card(page, 1).getByText(HEADLINE, { exact: false }).first().waitFor();
    const bg = (): Promise<string> =>
      page.evaluate<string>('getComputedStyle(document.body).backgroundColor');
    const light = await bg();
    await page.emulateMedia({ colorScheme: 'dark' });
    const dark = await bg();
    expect(light).not.toBe('rgba(0, 0, 0, 0)');
    expect(dark).not.toBe(light);
    // Phone width: no sideways scrolling.
    expect(
      await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
    ).toBe(true);
    // Every request stays on this server, and nothing asks for the removed page's files.
    expect(requests.length).toBeGreaterThan(0);
    for (const r of requests) expect(new URL(r).origin).toBe(server.origin);
    for (const r of requests) expect(['/app.js', '/app.css']).not.toContain(new URL(r).pathname);
  }, 120_000);
});
