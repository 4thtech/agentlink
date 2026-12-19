// BETA-060-FINAL (DESIGN.md rule 11): Under the hood, My IDs keeps the width and layout of the simple
// layer; it only adds lines. No rule may widen the page or the route when the hood is on.
import { describe, expect, it } from 'vitest';
import agentsCss from './agents.css?raw';
import shellCss from '../../layout/shell.css?raw';

const strip = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

/** Selectors of rules that set a max-width and depend on the hood or the pro layer. */
function hoodWidths(css: string): string[] {
  const out: string[] = [];
  for (const m of strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (m[1] ?? '').trim();
    if (/max-width/.test(m[2] ?? '') && /data-hood|data-layer/.test(selector)) out.push(selector);
  }
  return out;
}

describe('My IDs Under the hood keeps its width', () => {
  it('no hood or pro-layer rule changes a max-width', () => {
    expect(hoodWidths(agentsCss)).toEqual([]);
    expect(hoodWidths(shellCss)).toEqual([]);
  });
});
