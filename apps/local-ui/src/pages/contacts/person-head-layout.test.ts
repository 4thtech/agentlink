// R1-UI-05 (S0): the person's sheet head keeps the ⋯ button pinned top right, however long the name,
// so its menu (right-aligned to the button) opens inside the sheet and is never a blank strip.
import { describe, expect, it } from 'vitest';
import css from './contacts.css?raw';
import inviteCss from '../invite/invite.css?raw';

function rule(source: string, selector: string): string {
  const at = source.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return source.slice(at, source.indexOf('}', at));
}

describe('person sheet head', () => {
  it('does not wrap, so the ⋯ button stays on the line of the identity label', () => {
    expect(rule(css, '.ct-detail-head')).toContain('flex-wrap: nowrap');
    expect(rule(css, '.ct-detail-head')).toContain('align-items: center');
  });

  it('keeps the button at its own size', () => {
    expect(rule(css, '.ct-detail-head .inv-menu-wrap')).toContain('flex: none');
  });

  // BETA-060-W2-PEOPLE: the name is the sheet's own title now; the whole name shows and wraps.
  it('shows the whole name in the sheet title (no ellipsis)', () => {
    const name = rule(css, '.ct-sheet .al-sheet-title');
    expect(name).toContain('overflow-wrap: anywhere');
    expect(name).not.toContain('ellipsis');
  });

  it('keeps the menu no wider than the screen', () => {
    expect(rule(inviteCss, '.inv-menu')).toContain('min(220px, calc(100vw');
  });
});
