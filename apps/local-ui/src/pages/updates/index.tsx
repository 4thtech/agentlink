// DESK051-UPD, REL051-UPD2: Settings > Updates, the one update surface in the desktop app and in the
// browser app (listed by nav.ts settingsPages). The app's version, "Check for updates", and when a
// newer version is ready, the one right action for how this copy was installed:
// - desktop app: "Update now" (below), its one action. BETA-060-BUGS: no browser download beside it; a
//   Mac copy that can't update where it is open says to move it to Applications. That and a real failure
//   keep a quiet link to the exact release file (the window's link rules open it; the page never
//   builds a link and uses only the exact forms data.ts accepts).
// - browser app from the installer's `agentlink` or npx: "Restart AgentLink to update" (both start
//   the newest version every time) and the start command with Copy.
// - browser app from a global npm install: the one update command with Copy, then the start command.
// The commands are fixed strings (strings.ts), never taken from an answer. Nothing is installed from
// the page. Styled from the Settings pages (design-1112 §3.1): same surfaces, tokens and type as Storage.
// UPD-5 (the Mac app with the in-app update on): "Update now" → Downloading (progress bar, %) →
// "Checking the new version" → "Restart now" (a note first when a request waits for the owner) →
// "Restarting"; a failure says where it stopped and keeps a quiet download link. Both buttons are POSTs with no body
// (owner session + CSRF); the shell installs only the update it verified itself.
// UPD-BUTTON-FIX: a refused or failed answer (or one that did not start anything) shows one plain
// line on the card; the page never just draws the same card again in silence.
// BROWSER-UPDATE: the browser app gets the same Update now → Restart now card when its server can
// update here (`installable`): downloading has no percentage (npm gives none), Restart now says the
// new version opens in a new tab, and both say to quit and reopen AI apps. A failed update, or a
// global install this user cannot write, shows the steps and fixed commands instead.
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  CopyButton,
  InlineError,
  Link,
  PageHeader,
  ProgressBar,
  SettingRow,
  Skeleton,
} from '@4thtech-io/ui';
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from '../../api/client.js';
import { inDesktopApp } from '../../desktop.js';
import { detectOs, type OsName } from '../../layout/os.js';
import { SettingsIcon } from '../settings/icons.js';
import { SETUP_EXIT as X } from '../start/strings.js';
import {
  APP_UPDATE_CHECK_PATH,
  APP_UPDATE_INSTALL_PATH,
  APP_UPDATE_PATH,
  APP_UPDATE_RESTART_PATH,
  WINDOWS_SETUP_URL,
  parseUpdate,
  type UpdateState,
  type UpdateView,
} from './data.js';
import { UPDATES_STRINGS as S } from './strings.js';
import './updates.css';

export interface UpdatesPageProps {
  /** The client (default: the production one); a test passes its own. */
  readonly api?: ApiClient;
  /** How long to wait between reads while a check runs (tests pass 0). */
  readonly pollMs?: number;
  /** FIRSTRUN-EXIT test seams: the platform and whether this is the desktop app's window. */
  readonly os?: OsName;
  readonly desktop?: boolean;
}

type Load =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'not_here' }
  | { readonly kind: 'ready'; readonly view: UpdateView };

/** A read: the view, `not_here` (this server has no update check, 501), or undefined (failed). */
type Read = UpdateView | 'not_here' | undefined;

/** A check is given this many reads (the shell asks GitHub, then the signed manifest: under a minute). */
const MAX_POLLS = 60;
/** UPD-5: a download and its checks are followed for up to an hour of reads. */
const MAX_INSTALL_POLLS = 3600;
/** The states the page follows by reading again (a restart ends the page's server). */
const FOLLOWED: readonly UpdateState[] = ['checking', 'downloading', 'verifying'];
/**
 * BETA-060-BUGS: the desktop app's restart can still be refused (the signed update is checked once
 * more), so the page reads this many times more before it leaves "Restarting" alone.
 */
const MAX_RESTART_POLLS = 60;
/** UPD-5: an in-app update is under way (no check meanwhile). */
const RUNNING: readonly UpdateState[] = ['downloading', 'verifying', 'ready', 'restarting'];

function statusLine(view: UpdateView): string | undefined {
  switch (view.state) {
    case 'idle':
      return S.idle;
    case 'checking':
      return S.checking;
    case 'current':
      return S.current;
    case 'failed':
      return S.failed;
    case 'offline':
      return S.offline;
    case 'off':
      return S.off;
    default:
      return undefined;
  }
}

/** One card for what the page offers now: its title, then plain lines (one surface, no card inside). */
function Panel({
  id,
  title,
  state,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly state?: UpdateState;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div {...(state === undefined ? {} : { 'data-update-state': state })}>
      <Card label={title}>
        <div className="upd-body">
          <h2 id={id} className="al-text-title-3">
            {title}
          </h2>
          {children}
        </div>
      </Card>
    </div>
  );
}

/** One fixed command with Copy (REL051-UPD2). */
function Command({ command }: { readonly command: string }): ReactElement {
  return (
    <span className="upd-cmd">
      <span className="upd-cmd-row">
        <code className="upd-cmd-text al-text-code">{command}</code>
        <CopyButton
          text={command}
          variant="secondary"
          label={S.copy}
          copiedLabel={S.copied}
          failedLabel={S.copyFailed}
        />
      </span>
    </span>
  );
}

/** The browser app: restart (installer, npx) or the update command first (global). */
function BrowserReady({ view }: { readonly view: UpdateView }): ReactElement {
  const start = view.install === 'npx' ? S.npxCommand : S.installerCommand;
  const global = view.install === 'global';
  return (
    <Panel id="upd-ready-t" title={S.ready(view.latest)}>
      {view.state === 'install_failed' ? <InlineError>{S.cantUpdateBrowser}</InlineError> : null}
      <p className="al-text-body-sm al-muted">{global ? S.commandLead : S.restartLead}</p>
      <ol className="upd-steps" aria-label={S.stepsLabel}>
        <li className="al-text-body-sm">{S.stopStep}</li>
        {global ? (
          <li className="al-text-body-sm">
            {S.updateStep}
            <Command command={S.globalCommand} />
          </li>
        ) : null}
        <li className="al-text-body-sm">
          {S.startStep}
          <Command command={start} />
        </li>
        <li className="al-text-body-sm">{S.reopen}</li>
      </ol>
      <p className="al-text-body-sm al-muted">{S.keeps}</p>
    </Panel>
  );
}

/** UPD-BUTTON-FIX: which button's last press was refused or failed. */
type Refused = 'update' | 'restart' | undefined;

/** UPD-5: the in-app update, one card per state. */
function InApp({
  view,
  onUpdate,
  onRestart,
  sending,
  refused,
}: {
  readonly view: UpdateView;
  readonly onUpdate: () => void;
  readonly onRestart: () => void;
  readonly sending: boolean;
  readonly refused: Refused;
}): ReactElement {
  const title = view.state === 'available' ? S.availableTitle(view.latest) : S.ready(view.latest);
  const browser = view.install !== 'desktop';
  return (
    <Panel id="upd-ready-t" title={title} state={view.state}>
      {view.state === 'available' ? (
        <>
          <p className="al-text-body-sm al-muted">{S.availableLead}</p>
          {refused === 'update' ? <InlineError>{S.updateFailed}</InlineError> : null}
          <div>
            <Button variant="primary" onClick={onUpdate} disabled={sending}>
              {S.updateNow}
            </Button>
          </div>
        </>
      ) : view.state === 'downloading' ? (
        browser ? (
          <ProgressBar label={S.downloading} indeterminate />
        ) : (
          <ProgressBar
            label={S.downloading}
            value={view.percent}
            max={100}
            amount={S.percent(view.percent)}
          />
        )
      ) : view.state === 'verifying' ? (
        <ProgressBar label={S.verifying} indeterminate />
      ) : view.state === 'ready' ? (
        <>
          <p className="al-text-body-sm al-muted">
            {browser ? S.browserReadyLead : S.readyRestartLead}
          </p>
          {view.busy ? (
            <p className="al-text-body-sm upd-warn" role="note">
              {S.busy}
            </p>
          ) : null}
          {refused === 'restart' ? <InlineError>{S.restartFailed}</InlineError> : null}
          <div>
            <Button variant="primary" onClick={onRestart} disabled={sending}>
              {S.restartNow}
            </Button>
          </div>
        </>
      ) : (
        <p className="al-text-body-sm" role="status" aria-live="polite">
          {browser ? S.browserRestarting : S.restarting}
        </p>
      )}
      {browser && (view.state === 'ready' || view.state === 'restarting') ? (
        <p className="al-text-body-sm">{S.aiAppsReopen}</p>
      ) : null}
      <p className="al-text-body-sm al-muted">{S.keeps}</p>
    </Panel>
  );
}

/**
 * FIRSTRUN-EXIT: the Windows app has no in-app update, so it always offers the newest setup file,
 * also when the check can't run (a broken first run, offline, no answer).
 */
function WindowsDownload(): ReactElement {
  return (
    <Panel id="upd-win-t" title={X.windowsTitle}>
      <p className="al-text-body-sm al-muted">{X.windowsLead}</p>
      <div>
        <ButtonLink
          variant="secondary"
          href={WINDOWS_SETUP_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          {X.windowsDownload}
        </ButtonLink>
      </div>
      <ol className="upd-steps" aria-label={S.stepsLabel}>
        {S.winSteps.map((step) => (
          <li key={step} className="al-text-body-sm">
            {step}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/** FIRSTRUN-EXIT: the browser app, always: how to update (the fixed commands of REL051-UPD2). */
function BrowserHow({
  install,
}: {
  readonly install: UpdateView['install'] | undefined;
}): ReactElement {
  const global = install === 'global';
  const command = global
    ? S.globalCommand
    : install === 'installer'
      ? S.installerCommand
      : S.npxCommand;
  return (
    <Panel id="upd-how-t" title={X.browserHowTitle}>
      <p className="al-text-body-sm al-muted">{global ? S.commandLead : X.browserHowLead}</p>
      <Command command={command} />
    </Panel>
  );
}

/** BETA-060-BUGS: the step an in-app update was last seen in, for the reason of a failure. */
type Step = 'downloading' | 'verifying' | 'restarting' | undefined;

function failedReason(step: Step): string | undefined {
  if (step === 'downloading') return S.failedDownload;
  if (step === 'verifying') return S.failedChecks;
  return step === 'restarting' ? S.failedSwitch : undefined;
}

/**
 * BETA-060-BUGS: the desktop app without Update now. A Mac copy that can't update where it is open:
 * what to do. A real failure: the reason and how to try again. Both keep the exact release file as a
 * quiet link in a closed part, so no state is a dead end.
 */
function DesktopOther({
  view,
  step,
}: {
  readonly view: UpdateView;
  readonly step: Step;
}): ReactElement {
  const move = view.state === 'available' && view.macFile;
  const reason = failedReason(step);
  const steps = view.macFile ? S.macSteps : view.winFile ? S.winSteps : S.otherSteps;
  return (
    <Panel id="upd-ready-t" title={S.availableTitle(view.latest)}>
      {move ? (
        <>
          <p className="al-text-body-sm">
            {S.cantHere} {S.moveHere}
          </p>
          <p className="al-text-body-sm al-muted">{S.keepName}</p>
        </>
      ) : (
        <>
          <InlineError>
            {S.failedTitle}
            {reason === undefined ? '' : ` ${reason}`}
          </InlineError>
          <p className="al-text-body-sm al-muted">
            {S.stillHave(view.current)} {S.tryAgain}
          </p>
        </>
      )}
      <details className="upd-hand">
        <summary className="al-text-body-sm al-muted">{S.byHand}</summary>
        <p className="al-text-body-sm">
          <Link href={view.download} external>
            {S.byHandLink(view.latest)}
          </Link>
        </p>
        <ol className="upd-steps" aria-label={S.stepsLabel}>
          {steps.map((line) => (
            <li key={line} className="al-text-body-sm">
              {line}
            </li>
          ))}
        </ol>
      </details>
      <p className="al-text-body-sm al-muted">{S.keeps}</p>
    </Panel>
  );
}

function Ready({ view, step }: { readonly view: UpdateView; readonly step: Step }): ReactElement {
  if (view.install !== 'desktop') return <BrowserReady view={view} />;
  if (view.macFile || view.winFile) return <DesktopOther view={view} step={step} />;
  // A computer with no file of its own in the release (no in-app update there): the release page.
  return (
    <Panel id="upd-ready-t" title={S.ready(view.latest)}>
      <p className="al-text-body-sm al-muted">{S.readyLead}</p>
      <div>
        <ButtonLink
          variant="primary"
          href={view.download}
          target="_blank"
          rel="noopener noreferrer"
        >
          {S.download}
        </ButtonLink>
      </div>
      <ol className="upd-steps" aria-label={S.stepsLabel}>
        {S.otherSteps.map((line) => (
          <li key={line} className="al-text-body-sm">
            {line}
          </li>
        ))}
      </ol>
      <p className="al-text-body-sm al-muted">{S.keeps}</p>
    </Panel>
  );
}

export function UpdatesPage({
  api: givenApi,
  pollMs = 1000,
  os: givenOs,
  desktop: givenDesktop,
}: UpdatesPageProps): ReactElement {
  const [os] = useState<OsName>(() => givenOs ?? detectOs());
  const [desktop] = useState<boolean>(() => givenDesktop ?? inDesktopApp());
  const [api] = useState<ApiClient>(() => givenApi ?? createApiClient());
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const alive = useRef(true);
  const polling = useRef(false);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const readOnce = useCallback(
    async (path: string): Promise<Read> => {
      try {
        const result = await api.get(path);
        if (result.kind === 'not_available') return 'not_here';
        return result.kind === 'ok' ? parseUpdate(result.data) : undefined;
      } catch {
        return undefined;
      }
    },
    [api],
  );

  /** Reads until a running check ends (at most MAX_POLLS reads). */
  const follow = useCallback(
    async (first: Read): Promise<void> => {
      if (first === 'not_here') {
        if (alive.current) setLoad({ kind: 'not_here' });
        return;
      }
      let view = first;
      if (alive.current) setLoad(view === undefined ? { kind: 'failed' } : { kind: 'ready', view });
      if (polling.current) return;
      polling.current = true;
      try {
        let restartPolls = 0;
        const followed = (v: UpdateView | undefined): boolean => {
          if (v === undefined) return false;
          if (v.state === 'restarting' && v.install === 'desktop') {
            restartPolls += 1;
            return restartPolls <= MAX_RESTART_POLLS;
          }
          return FOLLOWED.includes(v.state);
        };
        const cap = view?.state === 'checking' ? MAX_POLLS : MAX_INSTALL_POLLS;
        for (let i = 0; i < cap && followed(view); i += 1) {
          await new Promise((r) => setTimeout(r, pollMs));
          if (!alive.current) return;
          const next = await readOnce(APP_UPDATE_PATH);
          if (next === undefined || next === 'not_here') continue;
          view = next;
          if (alive.current) setLoad({ kind: 'ready', view });
        }
      } finally {
        polling.current = false;
      }
    },
    [pollMs, readOnce],
  );

  const read = useCallback((): void => {
    setLoad({ kind: 'loading' });
    void readOnce(APP_UPDATE_PATH).then(follow);
  }, [readOnce, follow]);
  useEffect(read, [read]);

  const check = (): void => {
    void readOnce(APP_UPDATE_CHECK_PATH).then(follow);
  };

  // UPD-5: Update now / Restart now: one POST with no body each (the client sends it as the empty
  // octet-stream the server's gate takes); the answer is the new state.
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<Refused>(undefined);
  const step = (path: string, which: 'update' | 'restart'): void => {
    if (sending) return;
    setSending(true);
    setRefused(undefined);
    // The state the button was pressed in: an answer still in it started nothing.
    const pressedIn: UpdateState = which === 'update' ? 'available' : 'ready';
    void api
      .post(path)
      .then(
        (result): Read =>
          result.kind === 'not_available'
            ? 'not_here'
            : result.kind === 'ok'
              ? parseUpdate(result.data)
              : undefined,
        (): Read => undefined,
      )
      .then(async (next) => {
        if (alive.current) setSending(false);
        // UPD-BUTTON-FIX: refused, failed, unreadable or nothing started: say so on the card.
        const started = next !== undefined && next !== 'not_here' && next.state !== pressedIn;
        if (!started && next !== 'not_here' && alive.current) setRefused(which);
        // A refused or unreadable answer: read the state again rather than guess.
        await follow(next === undefined ? await readOnce(APP_UPDATE_PATH) : next);
      });
  };

  const view = load.kind === 'ready' ? load.view : undefined;
  // BETA-060-BUGS: where a running update was last seen, kept while its failure shows.
  const [stoppedIn, setStoppedIn] = useState<Step>(undefined);
  const now = view?.state;
  useEffect(() => {
    if (now === 'downloading' || now === 'verifying' || now === 'restarting') setStoppedIn(now);
    else if (now !== undefined && now !== 'install_failed') setStoppedIn(undefined);
  }, [now]);
  const line = view === undefined ? undefined : statusLine(view);
  const canCheck =
    view !== undefined &&
    view.state !== 'off' &&
    view.state !== 'checking' &&
    !RUNNING.includes(view.state);
  // FIRSTRUN-EXIT: the always-there fallbacks, unless the page already shows that version's card.
  // BROWSER-UPDATE: a running in-app update (the browser app's too) is that version's card.
  const versionCard =
    view !== undefined &&
    (view.state === 'available' || view.state === 'install_failed' || RUNNING.includes(view.state));
  const settled = load.kind !== 'loading';
  const appWindow = view === undefined ? desktop : view.install === 'desktop';
  // WIN-UPDATE (owner, 21 Nov 2026): the manual Windows download only after a definite failure: the
  // check failed or was offline, or the state could not be read or is not served here. Never while
  // checking, before a check (idle), with checks off, or when up to date (IR-FIRSTRUN-EXIT-1). An
  // offered or failed update has its own card (Update now, or Ready with the setup link).
  const checkFailed =
    load.kind === 'failed' ||
    load.kind === 'not_here' ||
    view?.state === 'failed' ||
    view?.state === 'offline';
  const windowsFallback = appWindow && os === 'windows' && !versionCard && checkFailed;
  const browserHow = settled && !appWindow && !versionCard;
  // BROWSER-UPDATE: the browser app too, when its server can update here.
  const inApp =
    view !== undefined &&
    (RUNNING.includes(view.state) || (view.state === 'available' && view.installable));

  return (
    <div className="upd-page">
      <PageHeader title={S.title} lead={S.lead} />

      {load.kind === 'loading' ? (
        <div role="status" aria-label={S.loading}>
          <Skeleton loading lines={2} />
        </div>
      ) : load.kind === 'not_here' ? (
        <p className="al-text-body al-muted">{S.notHere}</p>
      ) : load.kind === 'failed' ? (
        <Banner
          tone="warning"
          action={
            <Button variant="secondary" onClick={read}>
              {S.retry}
            </Button>
          }
        >
          {S.unreadable}
        </Banner>
      ) : (
        <>
          <Card label={S.version(load.view.current)} rows>
            <SettingRow
              icon={<SettingsIcon name="download" />}
              title={<span id="upd-version">{S.version(load.view.current)}</span>}
              description={
                line === undefined ? undefined : (
                  <span role="status" aria-live="polite" data-state={load.view.state}>
                    {line}
                  </span>
                )
              }
              control={
                load.view.state === 'off' ? undefined : (
                  <Button variant="secondary" onClick={check} disabled={!canCheck}>
                    {load.view.state === 'checking' ? S.checking : S.check}
                  </Button>
                )
              }
            />
          </Card>
          {inApp ? (
            <InApp
              view={load.view}
              sending={sending}
              refused={
                (refused === 'update' && load.view.state === 'available') ||
                (refused === 'restart' && load.view.state === 'ready')
                  ? refused
                  : undefined
              }
              onUpdate={() => step(APP_UPDATE_INSTALL_PATH, 'update')}
              onRestart={() => step(APP_UPDATE_RESTART_PATH, 'restart')}
            />
          ) : load.view.state === 'available' || load.view.state === 'install_failed' ? (
            <Ready view={load.view} step={stoppedIn} />
          ) : null}
        </>
      )}
      {windowsFallback ? <WindowsDownload /> : null}
      {browserHow ? <BrowserHow install={view?.install} /> : null}
    </div>
  );
}
