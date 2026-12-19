// BETA-060-DESIGN: the theme that shows now, and the switch to the other one (the sun and moon in the
// top bar, "Switch theme" in Go to). The choice is the same setting as Settings › Appearance. With
// "Match my computer", what shows follows the computer (dark when it says nothing, as tokens.css).
import { useSyncExternalStore } from 'react';
import { getPrefs, setPref, subscribePrefs } from '../prefs/index.js';

const LIGHT = '(prefers-color-scheme: light)';
const query = (): MediaQueryList | undefined =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(LIGHT)
    : undefined;

export function themeShown(): 'light' | 'dark' {
  const { theme } = getPrefs();
  if (theme !== 'system') return theme;
  return query()?.matches === true ? 'light' : 'dark';
}

function subscribe(listener: () => void): () => void {
  const media = query();
  const off = subscribePrefs(listener);
  media?.addEventListener('change', listener);
  return () => {
    off();
    media?.removeEventListener('change', listener);
  };
}

export function useThemeShown(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, themeShown, themeShown);
}

export function toggleTheme(): void {
  setPref('theme', themeShown() === 'dark' ? 'light' : 'dark');
}
