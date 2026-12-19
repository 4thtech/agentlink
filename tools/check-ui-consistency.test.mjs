// BETA-060-DESIGN: tests for check-ui-consistency.mjs.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ALLOWLIST,
  bareLinks,
  definedClasses,
  findOffenders,
  rawRadius,
  rawType,
  usedClasses,
} from './check-ui-consistency.mjs';
import { ratchet, readAllowlist } from './docs/ratchet.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'ui-consistency-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return root;
}

describe('parsing', () => {
  it('reads the classes of selectors, not of comments or values', () => {
    expect([
      ...definedClasses(
        '/* .al-gone {} */ .al-a:hover, .al-b > .c { margin: 0.5em } @media x { .al-d {} }',
      ),
    ]).toEqual(['al-a', 'al-b', 'c', 'al-d']);
  });

  it('reads class names from className and cx, and leaves built names alone', () => {
    const code = [
      '<a className="al-x hm-y" />',
      "<a className={on ? 'al-on' : 'al-off'} id=\"al-main\" />",
      "<a className={`al-t al-tone-${tone} ${big ? 'al-big' : ''}`} />",
      "cx('al-btn', `al-btn-${variant}`, block && 'al-block')",
      'const id = \'al-not-a-class\'; // className="al-comment"',
    ].join('\n');
    expect([...usedClasses(code)].sort()).toEqual(
      ['al-big', 'al-block', 'al-btn', 'al-off', 'al-on', 'al-t', 'al-x'].sort(),
    );
  });

  it('finds raw type sizes and accepts tokens and inherit', () => {
    expect(
      rawType(
        '.a { font-size: 13px } .b, .c { color: red; font: 600 1rem/1.2 x } .d { font-size: var(--al-text-body-size); font: inherit } @media (max-width: 600px) { .e { font-size: 2em } }',
      ),
    ).toEqual(['.a 13px', '.b 1rem', '.e 2em']);
  });

  it('finds corners that are not tokens, and accepts tokens, none and circles', () => {
    expect(
      rawRadius(
        '.a { border-radius: 999px } .b { border-radius: var(--al-radius-xl) 0 0 var(--al-radius-xl) } .c { border-top-left-radius: 5px } .d { border-radius: 50% } .e { border-radius: 0 }',
      ),
    ).toEqual(['.a 999px', '.c 5px']);
  });

  it('finds links with no class, also over several lines', () => {
    expect(
      bareLinks(
        '<a href="/x">x</a> <a className="al-link" href="/y">y</a> <a\n  href={HREF}\n  onClick={() => go()}\n>z</a> <article href="/n"></article>',
      ),
    ).toEqual(['"/x"', '{HREF}']);
  });
});

describe('findOffenders', () => {
  it('reports each kind once per place, and never the shared parts or tests', () => {
    const root = tree({
      'packages/ui/src/tokens/tokens.css': ':root { --al-color-fg: red; }',
      'packages/ui/src/components/components.css': '.al-btn {} .al-card {}',
      'apps/local-ui/src/pages/a/a.css':
        '.a-card { color: var(--al-color-fg) } .a-link { color: var(--al-color-nope); font-size: 13px } .a-card-head {}',
      'apps/local-ui/src/pages/a/index.tsx':
        '<a className="al-btn">ok</a>; <p className="al-text-h3" />; <a href="/x">x</a>; <a href="/x">again</a>',
      'apps/local-ui/src/pages/a/a.test.tsx': '<p className="al-only-in-test" />',
    });
    expect(findOffenders(root)).toEqual([
      'bare-link apps/local-ui/src/pages/a/index.tsx "/x"',
      'bare-link apps/local-ui/src/pages/a/index.tsx "/x" (2)',
      'one-off-part apps/local-ui/src/pages/a/a.css .a-card',
      'one-off-part apps/local-ui/src/pages/a/a.css .a-link',
      'raw-type apps/local-ui/src/pages/a/a.css .a-link 13px',
      'undefined-class apps/local-ui/src/pages/a/index.tsx al-text-h3',
      'undefined-token apps/local-ui/src/pages/a/a.css --al-color-nope',
    ]);
  });
});

describe('the repository', () => {
  it('has no new offender and no stale allowlist entry', () => {
    const r = ratchet(findOffenders(repo), readAllowlist(repo, ALLOWLIST), null);
    expect(r.fresh).toEqual([]);
    expect(r.stale).toEqual([]);
  });
});
