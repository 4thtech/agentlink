// BETA-060-DESIGN (owner): one menu at a time. While you are in Settings, the settings list takes the
// place of the app menu, with Back on top. Back goes to the page you came from (Home at first).
//
// Message network (/advanced/network) is two things: the "Advanced" page of Settings and, Under the
// hood, an entry of the app menu. It shows the menu you opened it from.
import { ADVANCED_HOME, HOME_PATH, SETTINGS_PATH } from '../nav.js';

export interface SettingsMode {
  readonly on: boolean;
  /** Where Back goes: the last page outside Settings. */
  readonly back: string;
}

interface Last extends SettingsMode {
  readonly path: string;
}
const START: Last = { path: '', on: false, back: HOME_PATH };
let last: Last = START;

/**
 * The menu for a path. Reading the same path again changes nothing (safe in a render). `routed`: the
 * path is a page of this app. Back is a link, so an address such as `//evil.example` (which a browser
 * reads as another site) is never kept for it; Back stays on the last real page.
 */
export function settingsMode(path: string, hood: boolean, routed: boolean): SettingsMode {
  if (path === last.path) return last;
  const on =
    path === SETTINGS_PATH ||
    path.startsWith('/settings/') ||
    (path === ADVANCED_HOME && (!hood || (last.on && last.back !== ADVANCED_HOME)));
  last = { path, on, back: on || !routed ? last.back : path };
  return last;
}

export function resetSettingsModeForTests(): void {
  last = START;
}
