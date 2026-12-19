// BETA-060-DESIGN (DESIGN.md "The rules on one page"): the page parts. One h1 per page header, a
// named group, a row that is one link or one control, and a status that is always a word.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import css from './components.css?raw';
import * as ui from './index.js';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]): string => renderToStaticMarkup(el);
const rule = (sheet: string, selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (
    new RegExp(`(?:^|\\}|,)\\s*${esc}\\s*(?:,[^{]*)?\\{([^}]*)\\}`, 'm').exec(
      sheet.replace(/\/\*[\s\S]*?\*\//g, ''),
    )?.[1] ?? ''
  );
};

describe('PageHeader', () => {
  it('has the only h1, one sentence and the actions', () => {
    const out = html(h(ui.PageHeader, { title: 'Home', lead: 'Lead.', actions: 'A' }));
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('Lead.');
    expect(out).toContain('al-pagehead-acts');
    expect(html(h(ui.PageHeader, { title: 'Home' }))).not.toContain('al-pagehead-acts');
  });
});

describe('Card', () => {
  it('is a section named by its visible title, else by its label', () => {
    const out = html(h(ui.Card, { title: 'Safety', rows: true }));
    const id = /aria-labelledby="([^"]+)"/.exec(out)?.[1];
    expect(id).toBeDefined();
    expect(out).toContain(`<h2 id="${id!}"`);
    expect(out).toContain('is-rows');
    expect(html(h(ui.Card, { label: 'Status' }))).toContain('aria-label="Status"');
  });
  it('is flat: no shadow', () => {
    expect(rule(css, '.al-group-card')).not.toContain('box-shadow');
  });
});

describe('SettingRow', () => {
  it('with an address is one link with nothing operable inside it', () => {
    const out = html(h(ui.SettingRow, { title: 'Rules', description: 'One line', href: '/r' }));
    expect(out).toMatch(/^<a class="al-setrow is-link" href="\/r">/);
    expect(out).not.toContain('<button');
  });
  it('without one is a plain row with its control', () => {
    const out = html(h(ui.SettingRow, { title: 'File', control: h(ui.Button, null, 'Show') }));
    expect(out).toMatch(/^<div class="al-setrow">/);
    expect(out).toContain('<button');
  });
});

describe('Link and ButtonLink', () => {
  it('an external link opens outside and cannot reach back', () => {
    const out = html(h(ui.Link, { href: 'https://example.com', external: true }, 'Guide'));
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('target="_blank"');
  });
  it('a button that opens a page is a link with the same classes as the button', () => {
    expect(html(h(ui.ButtonLink, { href: '/a', size: 'sm' }, 'Open'))).toContain(
      'class="al-btn al-btn-secondary al-btn-sm"',
    );
  });
  it('a link nobody styled is never browser blue, and any class wins over that', () => {
    expect(css).toContain(':where(a:not([class]))');
    expect(rule(css, '.al-link')).toContain('var(--al-color-fg-link)');
  });
});

describe('StatusChip with the page’s own words', () => {
  it('is the same solid chip', () => {
    const out = html(h(ui.StatusChip, { tone: 'warning', children: 'Not backed up' }));
    expect(out).toContain('al-chip al-tone-warning');
    expect(out).toContain('Not backed up');
  });
  it('no status is drawn dashed; only other people’s words are', () => {
    // The small state dots keep their shapes (a dashed ring is "not set up", next to its word).
    const dashed = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^}]*dashed/g)]
      .map((m) => m[1]!.trim())
      .filter((sel) => !/-dot|\.al-dot/.test(sel));
    expect(dashed).toEqual(['.al-untrusted', '.al-untrusted-label']);
  });
});

describe('monospace is for IDs, codes and paths', () => {
  it('the label style is sans', () => {
    expect(rule(css, '.al-text-label')).toContain('var(--font-sans)');
  });
  it('the switch track is the switch, as decoration', () => {
    const out = html(h(ui.SwitchTrack, { on: true }));
    expect(out).toContain('al-switch is-on');
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain('On');
  });
});
