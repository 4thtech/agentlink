// W4-SHELL-V2 (Decision 48; W4 UX v2 "Section menu"; prototype v23): the one menu on the left. On a
// wide window, a rail of icons with a button that expands it (labels appear; the state is kept by the
// app, ui-settings.ts). On a phone (600 px and under), a bar under the top bar names the page; its
// arrow opens the same list as a sheet.
//
// BETA-060-DESIGN (owner): one menu at a time. The app menu holds Home, People, My IDs, Activity and
// Settings, and the Advanced group while Under the hood is on. In Settings the settings list takes
// its place, with Back on top (settings-mode.ts); there is no second column. Both are the same rail:
// the same rows, widths, icons, tooltips and keys. Links are real links (the router takes plain
// clicks; a modified click opens a tab), the current one marked with aria-current="page".
import { CountBadge, VT_CLASS } from '@4thtech-io/ui';
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  ADVANCED_HOME,
  ADVANCED_SECTIONS,
  SECTIONS,
  SETTINGS_PATH,
  sectionOf,
  settingsPages,
  titleOf,
  type Section,
} from '../nav.js';
import { settingsGroups } from '../pages/settings/groups.js';
import { PageIcon, titleFor } from '../pages/settings/page-meta.js';
import { SETTINGS_STRINGS } from '../pages/settings/strings.js';
import { SHELL_STRINGS as S } from '../strings.js';
import type { SettingsMode } from './settings-mode.js';
import { ShellIcon } from './shell-icons.js';

interface MenuProps {
  readonly path: string;
  readonly hood: boolean;
  /** In Settings the menu is the settings list. Absent or off: the app menu. */
  readonly settings?: SettingsMode | undefined;
}

interface Item {
  readonly key: string;
  readonly href: string;
  readonly label: string;
  readonly icon: ReactElement;
  readonly current: boolean;
  readonly count?: number;
}
interface Group {
  readonly key: string;
  /** The group's name; the first group of the app menu has none. */
  readonly label?: string;
  readonly items: readonly Item[];
}

function appGroups(path: string, hood: boolean, waiting: number): readonly Group[] {
  const current = sectionOf(path);
  const item = (s: Section): Item => ({
    key: s.id,
    href: s.path,
    label: s.label,
    icon: <ShellIcon name={s.icon} size={20} />,
    current: current === s.id,
    ...(s.id === 'home' ? { count: waiting } : {}),
  });
  return [
    { key: 'app', items: SECTIONS.map(item) },
    ...(hood ? [{ key: 'advanced', label: S.advanced, items: ADVANCED_SECTIONS.map(item) }] : []),
  ];
}

function settingsList(path: string): readonly Group[] {
  const here = path === ADVANCED_HOME ? '/settings/advanced' : path;
  return [
    {
      key: 'all',
      items: [
        {
          key: SETTINGS_PATH,
          href: SETTINGS_PATH,
          label: S.allSettings,
          icon: <ShellIcon name="settings" size={20} />,
          current: here === SETTINGS_PATH,
        },
      ],
    },
    ...settingsGroups(settingsPages()).map((g) => ({
      key: g.id,
      label: SETTINGS_STRINGS.groups[g.id],
      items: g.pages.map((p) => ({
        key: p.path,
        href: p.path,
        label: titleFor(p.path, p.label),
        icon: <PageIcon path={p.path} />,
        current: here === p.path,
      })),
    })),
  ];
}

function RailLink({
  item,
  expanded,
  className = '',
}: {
  readonly item: Item;
  readonly expanded: boolean;
  readonly className?: string;
}): ReactElement {
  const { label, current, count = 0 } = item;
  return (
    <a
      href={item.href}
      className={`al-rail-item ${className}${current ? ' is-current' : ''}`.trim()}
      aria-current={current ? 'page' : undefined}
      // Expanded, the name is the visible label plus the badge's hidden words (WCAG 2.5.3: it starts
      // with what is shown). Collapsed, the icon has no text, so the name is set here.
      aria-label={
        expanded
          ? undefined
          : count > 0
            ? `${label}, ${String(count)} ${S.approvalsWaiting}`
            : label
      }
      title={expanded ? undefined : label}
    >
      {item.icon}
      {expanded ? <span className="al-rail-label al-slide-in">{label}</span> : null}
      {/* The shared tick badge (UI-REFRESH-o-b): approvals waiting, on Home. */}
      {count > 0 ? (
        <CountBadge
          count={count}
          label={S.approvalsWaiting}
          className="al-nav-count al-rail-count"
        />
      ) : null}
    </a>
  );
}

function RailToggle({
  expanded,
  onToggle,
  words,
}: {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Whether "Collapse" shows beside the icon (not next to Back). */
  readonly words: boolean;
}): ReactElement {
  const label = expanded ? S.collapseMenu : S.expandMenu;
  return (
    <button
      type="button"
      className="al-rail-item al-rail-fold"
      aria-expanded={expanded}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <ShellIcon name="panel" size={20} />
      {expanded && words ? <span className="al-rail-label al-slide-in">{S.collapse}</span> : null}
    </button>
  );
}

export interface SectionRailProps extends MenuProps {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Approvals waiting: the shared tick badge on Home (named "Home, 2 waiting for you"). */
  readonly waiting?: number;
}

/** The rail (wide windows). */
export function SectionRail({
  path,
  hood,
  settings,
  expanded,
  onToggle,
  waiting = 0,
}: SectionRailProps): ReactElement {
  const inSettings = settings?.on === true;
  const groups = inSettings ? settingsList(path) : appGroups(path, hood, waiting);
  const rows = (g: Group): ReactNode =>
    g.items.map((item) => <RailLink key={item.key} item={item} expanded={expanded} />);
  return (
    <nav
      // A new list is a new landmark, so it is announced as one.
      key={inSettings ? 'settings' : 'app'}
      aria-label={inSettings ? SETTINGS_STRINGS.navLabel : S.sections}
      className={`al-rail al-chrome ${VT_CLASS.rail}`}
      data-expanded={expanded ? 'true' : 'false'}
      data-menu={inSettings ? 'settings' : 'app'}
    >
      {inSettings ? (
        <div className="al-rail-top">
          {/* Approvals still show here: the count that sits on Home is on the way back to it. */}
          <RailLink
            item={{
              key: 'back',
              href: settings.back,
              label: S.back,
              icon: <ShellIcon name="chev-l" size={20} />,
              current: false,
              count: waiting,
            }}
            expanded={expanded}
            className="al-rail-back"
          />
          <RailToggle expanded={expanded} onToggle={onToggle} words={false} />
        </div>
      ) : (
        <RailToggle expanded={expanded} onToggle={onToggle} words />
      )}
      {groups.map((g) =>
        g.label === undefined ? (
          rows(g)
        ) : (
          <div key={g.key} className="al-rail-group al-reveal" role="group" aria-label={g.label}>
            {expanded ? (
              <span className="al-rail-head al-text-label">{g.label}</span>
            ) : (
              <span className="al-rail-sep" aria-hidden="true" />
            )}
            {rows(g)}
          </div>
        ),
      )}
    </nav>
  );
}

/**
 * The phone bar and its sheet (600 px and under). Opening moves focus to the current page (else the
 * first link); Escape or a click outside closes it and gives focus back to the bar; choosing closes
 * it.
 */
export function SectionSheet({ path, hood, settings }: MenuProps): ReactElement {
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const inSettings = settings?.on === true;
  const groups = inSettings ? settingsList(path) : appGroups(path, hood, 0);
  const close = useCallback((restore: boolean): void => {
    setOpen(false);
    if (restore) bar.current?.focus();
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const nav = sheet.current;
    (nav?.querySelector<HTMLElement>('[aria-current="page"]') ?? nav?.querySelector('a'))?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close(true);
    };
    const outside = (event: MouseEvent): void => {
      const target = event.target as Node | null;
      if (target === null) return;
      if (sheet.current?.contains(target) === true || bar.current?.contains(target) === true)
        return;
      close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', outside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', outside);
    };
  }, [open, close]);
  return (
    <div className="al-topnav al-chrome">
      <button
        ref={bar}
        type="button"
        className="al-topnav-btn"
        aria-expanded={open}
        aria-controls="al-section-sheet"
        onClick={() => setOpen((v) => !v)}
      >
        <span>{titleFor(path, titleOf(path))}</span>
        <ShellIcon name="chev-d" size={18} className={open ? 'al-rot is-on' : 'al-rot'} />
      </button>
      {open ? (
        <nav
          ref={sheet}
          id="al-section-sheet"
          aria-label={inSettings ? SETTINGS_STRINGS.navLabel : S.sections}
          className="al-secsheet al-expand"
        >
          {inSettings ? (
            <a href={settings.back} className="al-secsheet-item" onClick={() => close(false)}>
              <ShellIcon name="chev-l" size={18} />
              {S.back}
            </a>
          ) : null}
          {groups.flatMap((g) => [
            ...(g.label === undefined
              ? []
              : [
                  <span key={g.key} className="al-secsheet-head al-text-label">
                    {g.label}
                  </span>,
                ]),
            ...g.items.map((item) => (
              <a
                key={item.key}
                href={item.href}
                className={item.current ? 'al-secsheet-item is-current' : 'al-secsheet-item'}
                aria-current={item.current ? 'page' : undefined}
                onClick={() => close(false)}
              >
                {item.label}
              </a>
            )),
          ])}
        </nav>
      ) : null}
    </div>
  );
}
