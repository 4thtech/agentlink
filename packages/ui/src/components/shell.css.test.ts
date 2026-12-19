// UI-REFRESH-f (S1): the shell's shared material (B-11 §3, §13.2; plan §5). The status bar keeps its
// hairline, a route change never animates the document (so the chrome does not flash), and the chrome
// text meets WCAG 2.1 AA over the worst content that can scroll under it (the material opacity is
// chosen from this). BETA-060-DESIGN: the old AppShell frame and its sheet are deleted, with the
// tests of its sidebar, slider, top bar and phone bar; the app's own shell is apps/local-ui/src/layout.
import { describe, expect, it } from 'vitest';
import chrome from './chrome.css?raw';
import components from './components.css?raw';
import { colorTokens, contrastRatio, depthTokens } from '../tokens/index.js';

const squash = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

describe('the shell material', () => {
  it('chrome keeps its hairline on the content side (the material resets border shorthands)', () => {
    expect(squash(chrome)).toMatch(/\.al-statusbar\.al-chrome \{[^}]*border-top-width/);
  });
  it('does not name or cross-fade the document on a route change', () => {
    const t = squash(chrome);
    expect(t).toMatch(/:root \{[^}]*view-transition-name: none/);
    expect(t).toMatch(/::view-transition-(old|new)\(root\)[^{]*\{[^}]*animation: none/);
    expect(t).not.toMatch(/\.al-shell-content \{[^}]*view-transition-name: [^n]/);
  });
  it('has no rule of the deleted AppShell frame left', () => {
    expect(squash(`${chrome} ${components}`)).not.toMatch(
      /\.al-(shell-main|shell-body|side|topbar|nav|nav-slider|nav-wrap|win-bar|tray|subnav)[\s{.:,]/,
    );
  });
});

describe('chrome text contrast (WCAG 2.1 AA, B-11 §13.2)', () => {
  // Worst case under the material: the page's brightest block in dark (pure white) and its darkest in
  // light (pure black). Real pages are calmer; this is the bound the owner's rule asks for.
  const hexOf = (v: string): string => v;
  const rgba = (v: string): [number, number, number, number] => {
    const m = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(v);
    expect(m, v).not.toBeNull();
    return [Number(m?.[1]), Number(m?.[2]), Number(m?.[3]), Number(m?.[4])];
  };
  const toHex = (c: number[]): string =>
    '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const over = (theme: 'dark' | 'light', under: [number, number, number]): string => {
    const [r, g, b, a] = rgba(depthTokens['al-material-chrome-bg'][theme]);
    return toHex([
      r * a + under[0] * (1 - a),
      g * a + under[1] * (1 - a),
      b * a + under[2] * (1 - a),
    ]);
  };
  const CASES = [
    ['dark', [255, 255, 255]],
    ['light', [0, 0, 0]],
  ] as const;
  for (const [theme, under] of CASES) {
    for (const name of ['al-color-fg-default', 'al-color-fg-muted'] as const) {
      it(`${name} on the ${theme} chrome over the worst content is at least 4.5:1`, () => {
        const bg = over(theme, [...under]);
        const fg = hexOf(colorTokens[name][theme]);
        expect(contrastRatio(fg, bg), `${theme} ${name} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
  it('keeps the chrome translucent (below 0.95 alpha) so the material is still felt', () => {
    for (const theme of ['dark', 'light'] as const) {
      const a = rgba(depthTokens['al-material-chrome-bg'][theme])[3];
      expect(a).toBeLessThan(0.95);
      expect(a).toBeGreaterThanOrEqual(0.72);
    }
  });
});
