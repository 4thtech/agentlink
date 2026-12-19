#!/usr/bin/env node
// BETA-060-DESIGN: the local app keeps one look (DESIGN.md "The rules on one page"). Run by
// `pnpm lint` (tools `check`). It reads the styles and components of apps/local-ui and packages/ui
// and reports what a machine can tell:
//
//   undefined-class  an `al-*` class used in a component that no stylesheet defines (the browser's
//                    own look shows instead)
//   undefined-token  a `var(--al-*)` that nothing defines (the declaration is dropped)
//   raw-type         a font size that is a number, not a type token
//   raw-radius       a corner that is not a radius token (DESIGN.md "Shapes"); a circle (50%) is fine
//   bare-link        an `<a>` in a component with no class: use `Link`
//   one-off-part     a button, switch, link, chip or card class of a page's own: use the shared part
//                    (also a page that restyles a shared one, such as `.al-btn`)
//
// Today's offenders sit in tools/ui-consistency-allow.json, a ratchet: new ones fail, fixed ones must
// be removed, and the list may not grow (compared with origin/main when available).
//
//   node tools/check-ui-consistency.mjs           # check
//   node tools/check-ui-consistency.mjs --seed    # (once / to shrink) write today's list

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baseAllowlist, ratchet, readAllowlist, writeAllowlist } from './docs/ratchet.mjs';

export const ALLOWLIST = 'tools/ui-consistency-allow.json';
const NOTE =
  'BETA-060-DESIGN ratchet: places that do not follow DESIGN.md yet. Fix one and remove its line (or run --seed, which only removes); never add lines.';

/** The shared parts live here; their own button, card and link classes are the point. */
const SHARED = 'packages/ui/src/';
const DIRS = ['apps/local-ui/src', 'packages/ui/src'];
const isTest = (f) => /(\.test\.|\.fixture\.|(^|\/)(testing|__tests__|fixtures)\/)/.test(f);

function sources(root) {
  const out = [];
  for (const dir of DIRS) {
    let names;
    try {
      names = readdirSync(join(root, dir), { recursive: true });
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    for (const name of names.map(String).sort()) {
      const path = `${dir}/${name.split('\\').join('/')}`;
      if (!/\.(css|tsx|ts)$/.test(path) || path.endsWith('.d.ts') || isTest(path)) continue;
      out.push({ path, text: readFileSync(join(root, path), 'utf8') });
    }
  }
  return out;
}

const noCssComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const noCodeComments = (code) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** Every class a stylesheet names in a selector. */
export function definedClasses(css) {
  const out = new Set();
  for (const m of noCssComments(css).matchAll(/([^{};]+)\{/g))
    for (const c of m[1].matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) out.add(c[1]);
  return out;
}

/** The `al-*` words in the class names of a component: `className=…` and `cx(…)`. */
export function usedClasses(code) {
  const out = new Set();
  const text = noCodeComments(code);
  for (const m of text.matchAll(/\bclassName(?:=|:)\s*|\bcx\(/g)) {
    const from = m.index + m[0].length;
    for (const [literal, dynamic] of literalsOf(valueAt(text, from, m[0].startsWith('cx'))))
      for (const word of literal.split(/\s+/))
        if (/^al-[a-z0-9-]*[a-z0-9]$/.test(word) && !(dynamic && literal.endsWith(word)))
          out.add(word);
  }
  return out;
}

/** The value that starts at `from`: a quoted string, or the text up to the matching bracket. */
function valueAt(text, from, inCall) {
  const first = text[from];
  if (!inCall && (first === '"' || first === "'" || first === '`')) {
    const end = text.indexOf(first, from + 1);
    return text.slice(from, end + 1);
  }
  let depth = inCall ? 1 : 0;
  for (let i = from; i < text.length; i += 1) {
    const ch = text[i];
    if ('({['.includes(ch)) depth += 1;
    else if (')}]'.includes(ch)) depth -= 1;
    if (depth <= 0 && (')}]'.includes(ch) || ch === ',' || ch === '\n')) return text.slice(from, i);
  }
  return text.slice(from);
}

/** String literals as [text, true when a `${…}` follows it directly]. */
function literalsOf(text) {
  const out = [];
  for (const m of text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
    if (m[3] === undefined) {
      out.push([m[1] ?? m[2], false]);
      continue;
    }
    const parts = m[3].split(/\$\{[^}]*\}/);
    parts.forEach((part, i) => out.push([part, i < parts.length - 1 && !/\s$/.test(part)]));
    // Class names chosen inside the `${…}`.
    for (const hole of m[3].matchAll(/\$\{([^}]*)\}/g)) out.push(...literalsOf(hole[1]));
  }
  return out;
}

/** Selectors whose rule sets a font size that is not a token, as "selector size". */
export function rawType(css) {
  const out = [];
  for (const m of noCssComments(css).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ').split(',')[0];
    for (const d of m[2].matchAll(/(?:^|;)\s*font(?:-size)?\s*:\s*([^;]+)/g)) {
      const size = /(?<![\w-])\d*\.?\d+(?:px|rem|em|pt)\b/.exec(d[1]);
      if (size !== null) out.push(`${selector} ${size[0]}`);
    }
  }
  return out;
}

/** Selectors whose rule sets a corner that is not a token, as "selector value". */
export function rawRadius(css) {
  const out = [];
  for (const m of noCssComments(css).matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ').split(',')[0];
    for (const d of m[2].matchAll(/(?:^|;)\s*border(?:-[a-z]+)*-radius\s*:\s*([^;]+)/g)) {
      const raw = d[1]
        .trim()
        .split(/[\s/]+/)
        .filter((v) => !/^(var\(--al-radius-[\w-]+\)|0|50%|inherit)$/.test(v));
      if (raw.length > 0) out.push(`${selector} ${raw[0]}`);
    }
  }
  return out;
}

/** `<a …>` elements of a component with no class, as the address expression. */
export function bareLinks(code) {
  const text = noCodeComments(code);
  const out = [];
  for (const m of text.matchAll(/<a(?=[\s>])/g)) {
    let depth = 0;
    let end = m.index;
    for (; end < text.length; end += 1) {
      if (text[end] === '{') depth += 1;
      else if (text[end] === '}') depth -= 1;
      else if (text[end] === '>' && depth === 0 && text[end - 1] !== '=') break;
    }
    const tag = text.slice(m.index, end);
    if (/\bclassName=|\{\.\.\./.test(tag)) continue;
    out.push(/href=("[^"]*"|\{[^}]*\})/.exec(tag)?.[1] ?? '(no href)');
  }
  return out;
}

const ONE_OFF = /-(btn|button|switch|toggle|link|chip|pill|badge|card)$/;

/** Every finding, one line each: `<kind> <file> <what>` (a number when the same one repeats). */
export function findOffenders(root) {
  const files = sources(root);
  const css = files.filter((f) => f.path.endsWith('.css'));
  const code = files.filter((f) => !f.path.endsWith('.css'));
  const classes = new Set(css.flatMap((f) => [...definedClasses(f.text)]));
  const tokens = new Set(
    css.flatMap((f) => [...noCssComments(f.text).matchAll(/(--al-[\w-]+)\s*:/g)].map((m) => m[1])),
  );
  const seen = new Map();
  const out = [];
  const add = (line) => {
    const n = (seen.get(line) ?? 0) + 1;
    seen.set(line, n);
    out.push(n === 1 ? line : `${line} (${n})`);
  };
  for (const { path, text } of css) {
    for (const t of new Set(
      [...noCssComments(text).matchAll(/var\((--al-[\w-]+)/g)].map((m) => m[1]),
    ))
      if (!tokens.has(t)) add(`undefined-token ${path} ${t}`);
    for (const r of rawType(text)) add(`raw-type ${path} ${r}`);
    for (const r of rawRadius(text)) add(`raw-radius ${path} ${r}`);
    if (path.startsWith(SHARED)) continue;
    for (const c of definedClasses(text)) if (ONE_OFF.test(c)) add(`one-off-part ${path} .${c}`);
  }
  for (const { path, text } of code) {
    for (const c of usedClasses(text)) if (!classes.has(c)) add(`undefined-class ${path} ${c}`);
    for (const l of bareLinks(text)) add(`bare-link ${path} ${l}`);
  }
  return out.sort();
}

const HELP = {
  'undefined-class': 'no stylesheet defines it: use a shared part or an existing .al-text-* class',
  'undefined-token': 'no token has that name: see packages/ui/src/tokens/tokens.css',
  'raw-type': 'use an .al-text-* class or var(--al-text-*-size)',
  'raw-radius': 'use var(--al-radius-*) as DESIGN.md "Shapes" says',
  'bare-link': 'use Link (or ButtonLink) from @4thtech-io/ui',
  'one-off-part': 'use Button, ButtonLink, Link, Switch, StatusChip or Card from @4thtech-io/ui',
};

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const found = findOffenders(root);
  if (process.argv.includes('--seed')) {
    const allowed = readAllowlist(root, ALLOWLIST);
    const next = allowed.length ? found.filter((m) => allowed.includes(m)) : found;
    writeAllowlist(root, ALLOWLIST, NOTE, next);
    console.log(`check-ui-consistency: wrote ${next.length} entries to ${ALLOWLIST}.`);
    return;
  }
  const base = baseAllowlist(root, ALLOWLIST);
  const { fresh, stale, grown } = ratchet(found, readAllowlist(root, ALLOWLIST), base);
  const fail = [
    ...fresh.map((m) => `${m}: ${HELP[m.split(' ')[0]]}`),
    ...stale.map((m) => `${ALLOWLIST}: "${m}" is fixed; remove it (or run --seed)`),
    ...grown.map((m) => `${ALLOWLIST}: "${m}" is new; the allowlist may only shrink`),
  ];
  if (fail.length) {
    console.error(
      `check-ui-consistency: ${fail.length} problem(s); the rules are in DESIGN.md\n- ${fail.join('\n- ')}`,
    );
    process.exit(1);
  }
  console.log(
    `check-ui-consistency: no new one-off styles (${found.length} allowlisted${base === null ? '; growth check skipped: no base allowlist' : ''}).`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
