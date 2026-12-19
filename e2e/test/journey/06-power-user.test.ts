// W4-AGENTS chapter 6, the power user (W4 UX v2 "Layer 3", A11): one owner with three agents. Under
// the hood keeps the same cards at the same width and adds a facts line to each (BETA-060-FINAL);
// a card's link opens the agent's own page (`/agents/<name>`) with its AI apps, people, rules,
// activity and backup; My IDs returns to the cards. Reduced motion keeps fades only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CLS_BUDGET,
  emulateReducedMotion,
  expectFadesOnly,
  layoutShiftScore,
  observeLayoutShift,
} from '../helpers/motion.js';
import { addAgent, hoodOn, openAgents } from './helpers-agents.js';
import { chapter, firstRunWithTouchId, journeyPage, journeyWorld, startUi } from './world.js';

const ch = chapter();
beforeAll(() => ch.start(), 120_000);
afterAll(() => ch.stop());

describe('chapter 6: power user', () => {
  it('three agents: Under the hood adds facts to the same cards, and a card opens the agent page', async (ctx) => {
    const ready = ch.need(ctx);
    if (ready === undefined) return;
    const world = journeyWorld();
    const pc = await world.computer();
    const jp = await journeyPage(ready.browser);
    await firstRunWithTouchId(jp, await startUi(pc, ready.files, ch.closers), 'Ana');
    await addAgent(jp.page, 'Work agent');
    await addAgent(jp.page, 'Research');
    const { page } = jp;
    const probe = await jp.arm();

    await openAgents(page);
    const cards = page.getByRole('main').locator('section[data-agent]');
    await expect.poll(() => cards.count(), { timeout: 15_000 }).toBe(3);
    const width = async (): Promise<number> =>
      page.locator('.ag-page').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const simpleWidth = await width();
    await hoodOn(page);
    // The same cards and width; each card adds its facts line.
    const facts = page.getByRole('main').locator('[data-hood-facts]');
    await expect.poll(() => facts.count(), { timeout: 15_000 }).toBe(3);
    expect(await page.getByRole('main').getByRole('table').count()).toBe(0);
    expect(await cards.count()).toBe(3);
    expect(await width()).toBe(simpleWidth);

    // A card opens the agent's own page, in the same document.
    await observeLayoutShift(page);
    const shifted = await layoutShiftScore(page);
    await page
      .getByRole('main')
      .locator('section[data-agent]', { hasText: 'Research' })
      .locator('[data-hood-facts] a')
      .click();
    await page.getByRole('heading', { name: 'Research', level: 1 }).waitFor();
    expect(new URL(page.url()).pathname).toMatch(/^\/agents\/[a-z0-9-]+$/);
    for (const section of ['AI apps', 'People', 'Rules', 'Activity', 'Backup']) {
      await page.getByRole('heading', { name: section, level: 2 }).waitFor();
    }
    await emulateReducedMotion(page);
    await page.getByRole('link', { name: 'My IDs', exact: true }).first().click();
    await facts.first().waitFor();
    await expectFadesOnly(page);
    expect((await layoutShiftScore(page)) - shifted).toBeLessThanOrEqual(CLS_BUDGET);
    await probe.check();
  }, 240_000);
});
