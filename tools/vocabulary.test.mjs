// M1-36e (11 §5.1, finding F14): the user guide (docs/guide, the default pages a user reads)
// and the approval server's fixed pages (packages/node/src/approval-pages.ts: the expired link and
// the page without the app; M1-11b-2c removed the server-rendered approval page) stay inside the
// default vocabulary. They are linted here because packages/node cannot import the list; the
// approvals' own words live in the app (apps/local-ui strings.test.ts lints them). The technical docs (docs/technical) are the "Advanced"
// side and are not linted. The banned terms are the CLI's list (apps/cli/src/vocabulary.ts), so the
// terminal and the guide use one source.
//
// Only prose is linted: fenced and inline code, link targets, HTML comments and command lines are
// removed first. Exceptions are listed in ALLOWED, each with its reason; an entry that no longer
// matches fails, so the list cannot outlive the text it excuses.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lintVocabulary } from '../apps/cli/src/vocabulary.ts';
import { EXPIRED_HTML, NO_APP_HTML, PAGE_STRINGS } from '../packages/node/src/approval-pages.ts';
import { APPROVAL_STRINGS } from '../apps/local-ui/src/pages/approvals/strings.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GUIDE = join(root, 'docs/guide');

/**
 * Reviewed exceptions: a guide page (relative to docs/guide) → the terms it may use, and why.
 * Keep each entry to the page and the term that need it.
 */
const ALLOWED = [
  {
    page: 'connect-your-ai-app.md',
    terms: ['MCP'],
    reason:
      'the short "other AI apps" note is the developer context 11 §5.1 allows: it names the standard (MCP) so a person can check if their AI app supports it',
  },
  {
    page: 'help.md',
    terms: ['MCP', 'nostr/relay', 'harness/envelope', 'contract'],
    reason:
      'the "Words used" table and the "Which AI apps work?" answer name a few developer terms in one short line each, with a link to the technical page, as developer context 11 §5.1 allows',
  },
  {
    page: 'privacy-and-security.md',
    terms: ['address'],
    reason: 'an IP (connection) address, not an agent address',
  },
  {
    page: 'agree-and-prove.md',
    terms: ['token'],
    reason:
      'names the test USDC a test-network top-up uses; the app card says "test USDC" (11 §5.1 D-111)',
  },
];

/** Every Markdown page of the guide, relative to docs/guide. */
function pages(dir = GUIDE) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return pages(path);
    return path.endsWith('.md') ? [relative(GUIDE, path).split('\\').join('/')] : [];
  });
}

/** The prose of a guide page: code, link targets, comments and command lines removed. */
function guideProse(markdown) {
  return markdown
    .replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\]\([^)]*\)/g, ']')
    .split('\n')
    .filter((line) => !/^\s*(npx|agentlink) /.test(line))
    .join('\n');
}

const allowFor = (page) => ALLOWED.filter((a) => a.page === page).flatMap((a) => a.terms);

describe('user guide vocabulary (M1-36e, 11 §5.1)', () => {
  const all = pages();

  it('finds the guide pages', () => {
    expect(all.length).toBeGreaterThan(10);
    expect(all).toContain('connect-your-ai-app.md');
  });

  it('no guide page uses a banned term outside its reviewed exceptions', () => {
    const bad = all.flatMap((page) => {
      const prose = guideProse(readFileSync(join(GUIDE, page), 'utf8'));
      return lintVocabulary(prose, allowFor(page)).map((term) => `${page}: "${term}"`);
    });
    expect(bad).toEqual([]);
  });

  it('every exception has a reason and still matches its page', () => {
    for (const entry of ALLOWED) {
      expect(entry.reason.length, entry.page).toBeGreaterThan(20);
      expect(all, entry.page).toContain(entry.page);
      const found = lintVocabulary(guideProse(readFileSync(join(GUIDE, entry.page), 'utf8')));
      for (const term of entry.terms) {
        expect(found, `${entry.page}: "${term}" is no longer used, remove the exception`).toContain(
          term,
        );
      }
    }
  });
});

describe('approval page vocabulary (M1-36e, 11 §5.1)', () => {
  /** The visible text of a page: tags removed (a `<code>` command stays out of the prose). */
  const visible = (html) => html.replace(/<code>[\s\S]*?<\/code>/g, ' ').replace(/<[^>]*>/g, ' ');

  it('no approval page text uses a banned term', () => {
    const texts = [
      ...Object.entries(PAGE_STRINGS).map(([key, text]) => [`PAGE_STRINGS.${key}`, text]),
      ...Object.entries(APPROVAL_STRINGS).map(([key, text]) => [`APPROVAL_STRINGS.${key}`, text]),
      ['EXPIRED_HTML', visible(EXPIRED_HTML)],
      ['NO_APP_HTML', visible(NO_APP_HTML)],
    ];
    expect(texts.length).toBeGreaterThan(40);
    const bad = texts.flatMap(([where, text]) =>
      lintVocabulary(text).map((term) => `${where}: "${term}"`),
    );
    expect(bad).toEqual([]);
  });

  it('a planted violation in the page text is caught (self-test)', () => {
    const planted = { ...PAGE_STRINGS, planted: 'Sign the transaction in your wallet.' };
    const bad = Object.values(planted).flatMap((text) => lintVocabulary(text));
    expect(bad).toEqual(['wallet', 'transaction']);
  });
});

describe('the guide lint itself (self-test)', () => {
  it('fails on a planted violation', () => {
    const planted = guideProse('Pay the gas from your wallet.\n');
    expect(lintVocabulary(planted)).toEqual(['wallet', 'gas']);
  });

  it('code, link targets and command lines are not prose', () => {
    const page = [
      'See [the list](https://example.test/wallet-addresses).',
      '`agentlink policy show`',
      '```json',
      '{ "mcpServers": {} }',
      '```',
      '   npx -y @4thtech-io/agentlink init --harness codex',
      '<!-- relay notes -->',
    ].join('\n');
    expect(lintVocabulary(guideProse(page))).toEqual([]);
  });

  it('an exception covers only its own page', () => {
    expect(allowFor('agree-and-prove.md')).toContain('token');
    expect(allowFor('everyday-use/messages.md')).toEqual([]);
  });
});
