// W4-SHELL-V2 (W4 UX v2 Layer 2 "Top bar"; prototype v23 A4/A10): one bar across the window. Left:
// the mark and the agent chip with its live dropdown. Right: Go to (Cmd+K), the "?" Help menu (Get
// started, Keyboard shortcuts, User guide, Report a problem) and the "Under the hood" switch, top
// right, with the sun or moon beside it (BETA-060-DESIGN). The gear menu of #715 is gone: Settings is a section, Under the hood is this switch. Words
// follow 11 §5.
import { Kbd, Lockup, SwitchTrack } from '@4thtech-io/ui';
import { useCallback, useRef, useState, type ReactElement } from 'react';
import { START_PATH } from '../nav.js';
import { navigate } from '../router.js';
import { setUnderTheHood, usePrefs } from '../prefs/index.js';
import { SHELL_STRINGS as S } from '../strings.js';
import { AgentSwitcher, type SwitcherChip } from './agent-switcher.js';
import { goToKeys, openGoTo } from './go-to.js';
import type { ConnectionState } from './connection.js';
import { healthWord } from './health-word.js';
import { VT_CLASS } from '@4thtech-io/ui';
import { openShellDialog } from './shell-dialogs.js';
import { ShellIcon } from './shell-icons.js';
import { ShellMenu } from './shell-menu.js';
import { toggleTheme, useThemeShown } from './theme.js';
import { NotificationBell } from './notification-centre.js';

/** The user guide (the same address as About › Read the guides). */
export const GUIDE_URL = 'https://wiki.4thtech.io/products/agentlink';

/** The chip's one status for the app's connection state. */
export function connectionChip(connection: ConnectionState): SwitcherChip {
  return healthWord(connection).chip;
}

/** The "?" Help menu. */
export function HelpMenu(): ReactElement {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback((restore: boolean): void => {
    setOpen(false);
    if (restore) trigger.current?.focus();
  }, []);
  return (
    <div className="al-help">
      <button
        ref={trigger}
        type="button"
        className="al-iconbtn al-press"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={S.help}
        title={S.help}
        onClick={() => setOpen((v) => !v)}
      >
        <ShellIcon name="help" size={20} />
      </button>
      {open ? (
        <ShellMenu
          label={S.help}
          onClose={close}
          triggerRef={trigger}
          className="al-shell-menu al-help-menu al-menu"
        >
          <button
            type="button"
            role="menuitem"
            className="al-mitem"
            onClick={() => {
              close(false);
              navigate(START_PATH);
            }}
          >
            <ShellIcon name="rocket" size={16} />
            {S.helpGetStarted}
          </button>
          <button
            type="button"
            role="menuitem"
            className="al-mitem"
            onClick={() => {
              close(false);
              openShellDialog('shortcuts', trigger.current);
            }}
          >
            <ShellIcon name="keyboard" size={16} />
            <span className="al-mitem-grow">{S.helpShortcuts}</span>
            <Kbd>{shortcutKeys('/')}</Kbd>
          </button>
          <a
            role="menuitem"
            className="al-mitem"
            href={GUIDE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => close(false)}
          >
            <ShellIcon name="book" size={16} />
            {S.helpGuide}
          </a>
          <button
            type="button"
            role="menuitem"
            className="al-mitem"
            onClick={() => {
              close(false);
              openShellDialog('report', trigger.current);
            }}
          >
            <ShellIcon name="flag" size={16} />
            {S.helpReport}
          </button>
        </ShellMenu>
      ) : null}
    </div>
  );
}

/** "⌘/" on a Mac, "Ctrl+/" elsewhere (and "⌘⇧U" / "Ctrl+Shift+U"). */
export function shortcutKeys(key: string, shift = false): string {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  if (mac) return `⌘${shift ? '⇧' : ''}${key}`;
  return `Ctrl+${shift ? 'Shift+' : ''}${key}`;
}

/** The "Under the hood" switch, top right (role="switch"). */
export function HoodSwitch({
  onToggle,
}: {
  readonly onToggle?: (on: boolean) => void;
}): ReactElement {
  const { hood } = usePrefs();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={hood}
      className="al-hood-switch"
      title={S.hoodTooltip}
      onClick={() => (onToggle ?? setUnderTheHood)(!hood)}
    >
      <span className="al-hood-label">{S.hood}</span>
      {/* The one square switch of the app (DESIGN.md); this button is its role, state and name. */}
      <SwitchTrack on={hood} />
    </button>
  );
}

/** The sun (when it is dark) or the moon (when it is light): the other theme, at once. */
export function ThemeButton(): ReactElement {
  const label = useThemeShown() === 'dark' ? S.toLightTheme : S.toDarkTheme;
  return (
    <button
      type="button"
      className="al-iconbtn al-press al-hide-sm"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
    >
      <ShellIcon name={label === S.toLightTheme ? 'sun' : 'moon'} size={20} />
    </button>
  );
}

export interface TopBarProps {
  readonly connection: ConnectionState;
  /** Turns Under the hood on or off (the shell wraps it in the morph). */
  readonly onHood: (on: boolean) => void;
  /** N5: the page's path (the bell reads the centre again on every page change). */
  readonly path?: string;
}

export function TopBar({ connection, onHood, path = '/' }: TopBarProps): ReactElement {
  const goTo = useRef<HTMLButtonElement>(null);
  return (
    <header className={`al-top al-chrome ${VT_CLASS.top}`}>
      <span className="al-top-brand">
        <Lockup size={18} />
      </span>
      <AgentSwitcher chip={connectionChip(connection)} />
      <div className="al-top-end">
        {/* N5 (PLAN-NOTIFY §4.1): the bell, left of Go to. */}
        <NotificationBell path={path} />
        <button
          ref={goTo}
          type="button"
          className="al-goto-btn al-press"
          onClick={() => openGoTo(goTo.current)}
        >
          <ShellIcon name="search" size={16} />
          {/* Visible text is the name (WCAG 2.5.3); on a phone it is read but not shown. */}
          <span className="al-goto-word">{S.goToButton}</span>
          <span className="al-hide-sm" aria-hidden="true">
            <Kbd>{goToKeys()}</Kbd>
          </span>
        </button>
        <HelpMenu />
        <ThemeButton />
        <HoodSwitch onToggle={onHood} />
      </div>
    </header>
  );
}
