// UPD-5: "Update now" → progress → "Restart now" in Settings › Updates (the Mac app), on top of
// UPD-4's install (install.ts installFromProcess, restartForUpdate) and the signed manifest (index.ts
// checkForUpdate, kind `zip`).
//
// - Off unless this is a packaged, non-preview Mac copy inside an AgentLink.app bundle AND
//   root-key.json pins a real key. Today it holds the placeholder, so the in-app path is off and the
//   page keeps the download link (release-check.ts), exactly as in 0.5.2.
// - What the page sees is a pipe view (app-update.ts isAppUpdatePipeView): fixed states, versions,
//   the download link built from the version, a flag and a whole percentage. Nothing from the network
//   or the install's errors is shown or logged; a refusal is "install_failed" with the download link.
// - The core can only ask: `install()` runs only for the update this shell verified itself, one at a
//   time; `restart()` only once that update is ready. OD-D option 1: the restart waits for the click.
// - In-app updates are offered only for a plain x.y.z newer than this version (the link the page
//   shows is built from it); anything else stays with the release check.
// - IR-UPD-8-1 #9: the offer may be days old. "Update now" checks the signed manifest again and
//   installs only when it still names exactly the same update (version, URL, SHA-256, size);
//   "Restart now" checks it once more, and the swap goes ahead only if it still does.
// WIN-INAPP-UPDATE: the same on the Windows app installed per user in
// %LOCALAPPDATA%\Programs\AgentLink (install-win.ts); the page then shows the Windows setup link.
// After a failed in-app update the next launch says "Couldn't update here" with the download link
// (the failed version is never offered in-app again).
// BETA-060-BUGS: one offer, the right one first. The release check (GitHub) also runs daily, so it can
// name a release this updater has not asked the signed manifest about: `follow(latest)` asks, and
// until the answer is in the page sees "checking", never a release without Update now. A manifest that
// does not name it yet: nothing newer. A manifest that is missing or refused, or can't be read after a
// check the person asked for (or three quiet tries), is a failure, whose fallback is the download link. A copy that must
// move first (`place`, swap-mac.ts updatePlace) is found before anything is offered: `available`
// without `installable` means exactly that on a Mac. No signature or manifest rule changes.
import { appBundleOf } from './swap-mac.js';
import { configuredRoot } from './index.js';
import { winInstallDirOf } from './install-win.js';
import type { InstallOutcome } from './install.js';
import { UpdateRefusal, type AcceptedUpdate } from './manifest.js';
import {
  isNewerVersion,
  macDownloadUrl,
  winDownloadUrl,
  type AppUpdatePipeView,
  type AppUpdateView,
  type MacArch,
} from '../../shared/app-update.js';

/** True when this copy may update itself in place (see the header). */
export function inAppEnabled(opts: {
  readonly platform: string;
  readonly packaged: boolean;
  readonly preview: boolean;
  readonly execPath: string;
  /** Windows: %LOCALAPPDATA% (the one install folder is under it). */
  readonly localAppData?: string | undefined;
  /** Tests only: a root other than root-key.json. */
  readonly root?: unknown;
}): boolean {
  if (!opts.packaged || opts.preview) return false;
  if (opts.platform === 'darwin') {
    if (appBundleOf(opts.execPath) === null) return false;
  } else if (opts.platform === 'win32') {
    if (winInstallDirOf(opts.execPath, opts.localAppData) === null) return false;
  } else {
    return false;
  }
  return (opts.root === undefined ? configuredRoot() : configuredRoot(opts.root)) !== undefined;
}

/** What the install reports back while it runs. */
export interface InstallHooks {
  onProgress(done: number, total: number): void;
  onVerifying(): void;
  /** Resolves when the person chooses "Restart now". */
  confirmRestart(): Promise<void>;
}

export interface InAppUpdaterDeps {
  readonly enabled: boolean;
  readonly currentVersion: string;
  readonly arch: MacArch;
  /** `win32`: the download link is the Windows setup. Default: a Mac. */
  readonly platform?: string;
  /** The signed manifest's update for this computer (`zip` / `nsis`), or undefined. May reject (quiet). */
  readonly check: () => Promise<AcceptedUpdate | undefined>;
  /** The version a failed in-app update recorded (state.ts), or null. May reject (none). */
  readonly failedVersion?: () => Promise<string | null>;
  /** installFromProcess wrapped in restartForUpdate (it quits the app on `restarting`). */
  readonly install: (accepted: AcceptedUpdate, hooks: InstallHooks) => Promise<InstallOutcome>;
  /** The view changed (main.ts sends it to the core). */
  readonly onChange: () => void;
  /** Why `enabled` is false: the copy must move first, or it can never update itself. */
  readonly blocked?: 'move' | 'unable';
  /** Whether this copy can be swapped where it is open (swap-mac.ts updatePlace). Absent: yes. */
  readonly place?: () => Promise<'ok' | 'move'>;
  /** Asks again later after a quiet check that failed (main.ts: RETRY_MS). Absent: never. */
  readonly retryLater?: (again: () => void) => void;
}

/** How long after a quiet manifest check that failed the next one runs. */
export const RETRY_MS = 60 * 60 * 1000;
/** So many quiet checks may fail on the network before the page says so. */
const QUIET_FAILURES = 3;

/** What the last finished manifest check said (`offer`: see #offered). */
type Answer = 'offer' | 'none' | 'failed' | 'move';

type Phase = 'idle' | 'downloading' | 'verifying' | 'ready' | 'restarting' | 'failed';

/** The same signed update: version and the exact installer (URL, SHA-256, size, form). */
export function sameUpdate(a: AcceptedUpdate | undefined, b: AcceptedUpdate): boolean {
  return (
    a !== undefined &&
    a.version === b.version &&
    a.asset.url === b.asset.url &&
    a.asset.sha256 === b.asset.sha256 &&
    a.asset.size === b.asset.size &&
    a.asset.kind === b.asset.kind &&
    a.asset.platform === b.asset.platform &&
    a.asset.arch === b.asset.arch
  );
}

export class InAppUpdater {
  readonly #deps: InAppUpdaterDeps;
  #offered: AcceptedUpdate | undefined;
  #failed: string | null = null;
  #phase: Phase = 'idle';
  #percent = 0;
  #confirm: (() => void) | undefined;
  /** The newest release the release check named ('' for none yet). */
  #release = '';
  /** The release the last finished manifest check was asked about; undefined: ask again. */
  #settledFor: string | undefined;
  #answer: Answer = 'none';
  #failures = 0;
  #manual = false;
  #retrying = false;
  #running: Promise<void> | undefined;

  constructor(deps: InAppUpdaterDeps) {
    this.#deps = deps;
  }

  /**
   * Asks the signed manifest (enabled only, and not while an install runs). Never throws. `manual`:
   * the person asked, so a check that fails is shown at once. One at a time: a call while one runs
   * joins it, and a release named meanwhile is asked about right after.
   */
  check(manual = false): Promise<void> {
    if (!this.#canCheck()) return Promise.resolve();
    if (manual) {
      this.#manual = true;
      this.#settledFor = undefined;
    }
    this.#running ??= this.#checkAll().finally(() => {
      this.#running = undefined;
    });
    return this.#running;
  }

  /**
   * The release check names `latest`: asks the signed manifest about it, once per release. `again`
   * (the daily tick): also when the last answer was "nothing newer", which may have been a stale copy.
   */
  follow(latest: string, again = false): void {
    const settled = this.#settledFor === latest && !(again && this.#answer === 'none');
    if (this.#release === latest && (this.#running !== undefined || settled)) return;
    this.#release = latest;
    void this.check();
  }

  #canCheck(): boolean {
    return this.#deps.enabled && (this.#phase === 'idle' || this.#phase === 'failed');
  }

  async #checkAll(): Promise<void> {
    let asked: string;
    do {
      asked = this.#release;
      await this.#checkOnce(asked);
    } while (this.#canCheck() && this.#release !== asked && !this.#covers(this.#release));
    // A release named meanwhile that the answer already offers needs no question of its own.
    if (this.#covers(this.#release)) this.#settledFor = this.#release;
  }

  async #checkOnce(release: string): Promise<void> {
    let accepted: AcceptedUpdate | undefined;
    let answer: Answer = 'none';
    let definite = false;
    try {
      if ((await this.#deps.place?.()) === 'move') answer = 'move';
      else accepted = await this.#deps.check();
    } catch (error) {
      // "Not newer" is an answer of a manifest that passed every check; anything else is no answer.
      if (!(error instanceof UpdateRefusal && error.code === 'not_newer')) answer = 'failed';
      // A document that is missing or refused does not get better by waiting: said at once. Only a
      // request that failed is tried again in silence.
      definite = error instanceof UpdateRefusal && error.code !== 'download_failed';
    }
    let failed: string | null;
    try {
      failed = (await this.#deps.failedVersion?.()) ?? null;
    } catch {
      failed = null;
    }
    // Read at the end: the person may have asked while this check ran.
    const manual = this.#manual;
    this.#manual = false;
    if (!this.#canCheck()) return;
    this.#failed = failed;
    const plain =
      accepted !== undefined && isNewerVersion(accepted.version, this.#deps.currentVersion);
    this.#offered = plain ? accepted : undefined;
    this.#answer = plain ? 'offer' : answer;
    if (answer !== 'failed') this.#failures = 0;
    else {
      this.#failures = manual || definite ? QUIET_FAILURES : this.#failures + 1;
      if (release !== '') this.#retry();
    }
    this.#settledFor = release;
    this.#phase = 'idle';
    this.#deps.onChange();
  }

  /** One later try at a time. */
  #retry(): void {
    if (this.#retrying || this.#deps.retryLater === undefined) return;
    this.#retrying = true;
    this.#deps.retryLater(() => {
      this.#retrying = false;
      if (this.#answer === 'failed') void this.check();
    });
  }

  /** The offered update is `latest` or newer. */
  #covers(latest: string): boolean {
    return this.#offered !== undefined && !isNewerVersion(latest, this.#offered.version);
  }

  /** The page's view on top of the release check's `base`. */
  view(base: AppUpdateView): AppUpdatePipeView {
    const plainBase: AppUpdatePipeView = Object.freeze({ ...base, installable: false, percent: 0 });
    const without = (state: 'checking' | 'current' | 'idle'): AppUpdatePipeView =>
      Object.freeze({
        state,
        current: base.current,
        latest: '',
        download: '',
        installable: false,
        percent: 0,
      });
    const failedView = (): AppUpdatePipeView =>
      Object.freeze({ ...plainBase, state: 'install_failed' });
    const found = base.state === 'available';
    if (!this.#deps.enabled)
      return found && this.#deps.blocked === 'unable' ? failedView() : plainBase;
    if (this.#phase === 'idle' || this.#phase === 'failed') {
      if (base.state === 'checking') return plainBase;
      const asking = this.#settledFor === undefined && this.#running !== undefined;
      // The person asked again after a failure, or before anything was offered.
      if (
        asking &&
        (this.#phase === 'failed' || (this.#offered === undefined && base.state === 'current'))
      )
        return without('checking');
      // The last in-app update of exactly this version failed (it is never offered again, so there is
      // nothing to ask): say so, keep the download link.
      if (
        found &&
        this.#offered === undefined &&
        this.#failed !== null &&
        base.latest === this.#failed
      )
        return failedView();
      if (found && !this.#covers(base.latest) && this.#settledFor !== base.latest)
        return without('checking');
    }
    const offered = this.#offered;
    if (offered === undefined) {
      if (!found || this.#answer === 'move') return plainBase;
      if (this.#answer !== 'failed') return without('current');
      return this.#failures >= QUIET_FAILURES ? failedView() : without('idle');
    }
    const release = {
      current: this.#deps.currentVersion,
      latest: offered.version,
      download:
        this.#deps.platform === 'win32'
          ? winDownloadUrl(offered.version)
          : macDownloadUrl(offered.version, this.#deps.arch),
    };
    switch (this.#phase) {
      case 'idle':
        return Object.freeze({ state: 'available', ...release, installable: true, percent: 0 });
      case 'failed':
        return Object.freeze({
          state: 'install_failed',
          ...release,
          installable: false,
          percent: 0,
        });
      case 'downloading':
        return Object.freeze({
          state: 'downloading',
          ...release,
          installable: true,
          percent: this.#percent,
        });
      default:
        return Object.freeze({ state: this.#phase, ...release, installable: true, percent: 0 });
    }
  }

  /** "Update now": starts the install of the verified update. False when there is none to start. */
  install(): boolean {
    const offered = this.#offered;
    if (!this.#deps.enabled || offered === undefined || this.#phase !== 'idle') return false;
    this.#set('downloading', 0);
    const hooks: InstallHooks = {
      onProgress: (done, total) => {
        if (this.#phase !== 'downloading') return;
        const pct =
          Number.isFinite(done) && Number.isFinite(total) && total > 0
            ? Math.min(100, Math.max(0, Math.floor((done * 100) / total)))
            : 0;
        if (pct !== this.#percent) this.#set('downloading', pct);
      },
      onVerifying: () => this.#set('verifying', 0),
      confirmRestart: () =>
        new Promise<void>((resolve) => {
          this.#confirm = resolve;
          this.#set('ready', 0);
        }).then(async () => {
          // Right before the swap: the signed manifest must still name this update.
          if (!(await this.#stillOffered(offered))) throw new Error('update no longer offered');
        }),
    };
    void this.#stillOffered(offered)
      .then((same) =>
        same
          ? this.#deps.install(offered, hooks)
          : ({ kind: 'fallback', code: 'swap_failed' } as InstallOutcome),
      )
      .catch((): InstallOutcome => ({ kind: 'fallback', code: 'swap_failed' }))
      .then((outcome) => {
        this.#confirm = undefined;
        // `restarting`: the app quits now (restartForUpdate); the page keeps "Restarting".
        if (outcome.kind !== 'fallback') return;
        this.#set('failed', 0);
        // A newer release was named while this one was being installed: ask about it now.
        if (!this.#covers(this.#release)) void this.check();
      });
    return true;
  }

  /** "Restart now": only once the update is ready. */
  restart(): boolean {
    const confirm = this.#confirm;
    if (this.#phase !== 'ready' || confirm === undefined) return false;
    this.#confirm = undefined;
    this.#set('restarting', 0);
    confirm();
    return true;
  }

  /** The signed manifest checked again now; false when it is gone, refused or names another update. */
  async #stillOffered(offered: AcceptedUpdate): Promise<boolean> {
    try {
      return sameUpdate(await this.#deps.check(), offered);
    } catch {
      return false;
    }
  }

  #set(phase: Phase, percent: number): void {
    this.#phase = phase;
    this.#percent = percent;
    this.#deps.onChange();
  }
}
