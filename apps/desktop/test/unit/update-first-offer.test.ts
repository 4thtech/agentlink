// BETA-060-BUGS (owner report, Mac): the first offer must be the right one. The daily release check
// (GitHub) and the signed-manifest check are two requests; a newer release is offered only once the
// signed manifest was asked about it, so the page never says "Download update" first and "Update
// now" a moment later. A copy that can't update where it is open says so; a failed check is a failure
// with a reason, not a download button. Nothing here loosens a signature, manifest or location check.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchDocument } from '../../src/main/updater/download.js';
import { InAppUpdater, type InAppUpdaterDeps } from '../../src/main/updater/in-app.js';
import { UpdateRefusal, type AcceptedUpdate } from '../../src/main/updater/manifest.js';
import {
  LAUNCH_CHECK_DELAY_MS,
  ReleaseChecker,
  type ReleaseFetch,
} from '../../src/main/updater/release-check.js';
import { updatePlace } from '../../src/main/updater/swap-mac.js';
import {
  isAppUpdatePipeView,
  macDownloadUrl,
  type AppUpdatePipeView,
  type AppUpdateView,
} from '../../src/shared/app-update.js';

const accepted = (version = '0.5.3'): AcceptedUpdate => ({
  version,
  required: false,
  asset: {
    platform: 'darwin',
    arch: 'arm64',
    kind: 'zip',
    url: `https://github.com/4thtech/agentlink/releases/download/v${version}/AgentLink-${version}-mac-arm64.zip`,
    sha256: '0'.repeat(64),
    size: 1000,
  },
});
const CURRENT: AppUpdateView = { state: 'current', current: '0.5.2', latest: '', download: '' };
const found = (latest = '0.5.3'): AppUpdateView => ({
  state: 'available',
  current: '0.5.2',
  latest,
  download: macDownloadUrl(latest, 'arm64'),
});
const notNewer = (): Promise<never> => Promise.reject(new UpdateRefusal('not_newer'));
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function updater(
  answers: (() => Promise<AcceptedUpdate | undefined>)[],
  over: Partial<InAppUpdaterDeps> = {},
): { u: InAppUpdater; calls: () => number } {
  let calls = 0;
  const u = new InAppUpdater({
    enabled: true,
    currentVersion: '0.5.2',
    arch: 'arm64',
    check: () => {
      const answer = answers[Math.min(calls, answers.length - 1)]!;
      calls += 1;
      return answer();
    },
    install: () => Promise.resolve({ kind: 'restarting', version: '0.5.3' }),
    onChange: () => undefined,
    ...over,
  });
  return { u, calls: () => calls };
}

describe('a release found after launch is offered only once the signed manifest was asked', () => {
  it('the daily check finds it: "checking" meanwhile, then Update now; never a download first', async () => {
    const t = updater([notNewer, () => Promise.resolve(accepted())]);
    await t.u.check();
    expect(t.u.view(CURRENT).state).toBe('current');
    // The daily GitHub check now names 0.5.3; the launch answer of the manifest is a day old.
    expect(t.u.view(found())).toMatchObject({ state: 'checking', latest: '', installable: false });
    t.u.follow('0.5.3');
    expect(t.u.view(found()).state).toBe('checking');
    await tick();
    expect(t.calls()).toBe(2);
    expect(t.u.view(found())).toMatchObject({
      state: 'available',
      latest: '0.5.3',
      installable: true,
    });
    expect(isAppUpdatePipeView(t.u.view(found()))).toBe(true);
  });

  it('a release named while a manifest check runs is asked about again after it', async () => {
    let first: (v: undefined) => void = () => undefined;
    const t = updater([
      () => new Promise<undefined>((r) => (first = r)),
      () => Promise.resolve(accepted()),
    ]);
    void t.u.check();
    await tick();
    t.u.follow('0.5.3');
    first(undefined);
    await tick();
    await tick();
    expect(t.calls()).toBe(2);
    expect(t.u.view(found())).toMatchObject({ state: 'available', installable: true });
  });

  it('following the same release again asks nothing more', async () => {
    const t = updater([() => Promise.resolve(accepted())]);
    t.u.follow('0.5.3');
    await tick();
    t.u.follow('0.5.3');
    t.u.follow('0.5.3');
    await tick();
    expect(t.calls()).toBe(1);
  });

  it('a release the signed manifest does not name yet is not offered at all', async () => {
    const t = updater([notNewer]);
    t.u.follow('0.5.3');
    await tick();
    expect(t.u.view(found())).toEqual({ ...CURRENT, installable: false, percent: 0 });
    expect(t.u.install()).toBe(false);
  });

  it('a newer release than the one offered waits for its own signed answer', async () => {
    const t = updater([
      () => Promise.resolve(accepted('0.5.3')),
      () => Promise.resolve(accepted('0.5.4')),
    ]);
    await t.u.check();
    expect(t.u.view(found('0.5.4')).state).toBe('checking');
    t.u.follow('0.5.4');
    await tick();
    expect(t.u.view(found('0.5.4'))).toMatchObject({ latest: '0.5.4', installable: true });
  });
});

describe('a manifest check that fails', () => {
  const refused = (): Promise<never> => Promise.reject(new UpdateRefusal('download_failed'));

  it('asked by the person: a failure (the download is the fallback), never "available"', async () => {
    const t = updater([refused]);
    t.u.follow('0.5.3');
    await t.u.check(true);
    expect(t.u.view(found())).toMatchObject({
      state: 'install_failed',
      latest: '0.5.3',
      installable: false,
    });
  });

  it('in the background: quiet, tried again later; a failure only after three', async () => {
    const later: (() => void)[] = [];
    const t = updater([refused], { retryLater: (again) => void later.push(again) });
    t.u.follow('0.5.3');
    await tick();
    expect(t.u.view(found())).toMatchObject({ state: 'idle', latest: '', installable: false });
    later.shift()!();
    await tick();
    expect(t.u.view(found()).state).toBe('idle');
    later.shift()!();
    await tick();
    expect(t.calls()).toBe(3);
    expect(t.u.view(found()).state).toBe('install_failed');
  });

  it('a retry that works offers Update now', async () => {
    const later: (() => void)[] = [];
    const t = updater([refused, () => Promise.resolve(accepted())], {
      retryLater: (again) => void later.push(again),
    });
    t.u.follow('0.5.3');
    await tick();
    later.shift()!();
    await tick();
    expect(t.u.view(found())).toMatchObject({ state: 'available', installable: true });
  });

  it('Check for updates after a failed install shows "checking", then offers it again', async () => {
    const t = updater([() => Promise.resolve(accepted())], {
      install: () => Promise.resolve({ kind: 'fallback', code: 'download_failed' }),
    });
    t.u.follow('0.5.3');
    await tick();
    t.u.install();
    await tick();
    await tick();
    expect(t.u.view(found()).state).toBe('install_failed');
    const again = t.u.check(true);
    expect(t.u.view(found()).state).toBe('checking');
    await again;
    expect(t.u.view(found())).toMatchObject({ state: 'available', installable: true });
  });
});

describe('a copy that cannot update where it is open', () => {
  it('a movable copy is told apart before anything is offered or downloaded', async () => {
    const t = updater([() => Promise.resolve(accepted())], {
      place: () => Promise.resolve('move'),
    });
    t.u.follow('0.5.3');
    await tick();
    expect(t.u.view(found())).toEqual({ ...found(), installable: false, percent: 0 });
    expect(t.u.install()).toBe(false);
    expect(t.calls()).toBe(0);
  });

  it('a build with no in-app update at all keeps the download as its fallback', () => {
    const t = updater([notNewer], { enabled: false, blocked: 'unable' });
    expect(t.u.view(found())).toMatchObject({ state: 'install_failed', installable: false });
  });

  // Audit M1: the home folder on another disk than /Applications is not a place to move from.
  it('updatePlace: only a translocated copy or a disk image must move', () => {
    const yes = (): boolean => true;
    const no = (): boolean => false;
    expect(updatePlace('/Applications/AgentLink.app', yes)).toBe('ok');
    expect(updatePlace('/Applications/AgentLink.app', no)).toBe('ok');
    expect(updatePlace('/Volumes/Work/AgentLink.app', yes)).toBe('ok');
    expect(updatePlace('/Volumes/AgentLink/AgentLink.app', no)).toBe('move');
    expect(updatePlace('/private/var/folders/x/AppTranslocation/1/d/AgentLink.app', yes)).toBe(
      'move',
    );
  });

  it('a data folder on another disk ends in the failure with the download, not a dead end', async () => {
    const t = updater([() => Promise.resolve(accepted())], {
      place: () => Promise.resolve(updatePlace('/Applications/AgentLink.app', () => true)),
      install: () => Promise.resolve({ kind: 'fallback', code: 'other_volume' }),
    });
    t.u.follow('0.5.3');
    await tick();
    expect(t.u.view(found())).toMatchObject({ state: 'available', installable: true });
    t.u.install();
    await tick();
    expect(t.u.view(found())).toMatchObject({
      state: 'install_failed',
      download: found().download,
    });
  });
});

describe('answers that will not change by waiting, and answers that will (audit L1, L2)', () => {
  it.each(['not_published', 'bad_signature', 'wrong_key'] as const)(
    '%s in the background is shown at once; no network failure is',
    async (code) => {
      const t = updater([() => Promise.reject(new UpdateRefusal(code))]);
      t.u.follow('0.5.3');
      await tick();
      expect(t.u.view(found()).state).toBe('install_failed');
    },
  );

  it('a missing document is told apart from a failed request', async () => {
    const at = (status: number) => () => Promise.resolve(new Response('', { status }));
    const url =
      'https://github.com/4thtech/agentlink/releases/latest/download/desktop-update-7efc699ddc401adc.json';
    await expect(fetchDocument(url, 1000, at(404))).rejects.toMatchObject({
      code: 'not_published',
    });
    await expect(fetchDocument(url, 1000, at(503))).rejects.toMatchObject({
      code: 'download_failed',
    });
  });

  it('a stale "not newer" is asked about again on the daily tick, and only then', async () => {
    const t = updater([notNewer, () => Promise.resolve(accepted())]);
    t.u.follow('0.5.3');
    await tick();
    t.u.follow('0.5.3');
    await tick();
    expect(t.calls()).toBe(1);
    t.u.follow('0.5.3', true);
    expect(t.u.view(found()).state).toBe('current');
    await tick();
    expect(t.u.view(found())).toMatchObject({ state: 'available', installable: true });
    t.u.follow('0.5.3', true);
    await tick();
    expect(t.calls()).toBe(2);
  });
});

describe('the release check waits for the signed manifest to be attached', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
  });
  const KEYED = 'desktop-update-7efc699ddc401adc.json';
  async function checker(names: string[], signed: readonly string[] | undefined) {
    const stateDir = await mkdtemp(join(tmpdir(), 'al-first-'));
    dirs.push(stateDir);
    const fetch: ReleaseFetch = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            tag_name: 'v0.5.3',
            draft: false,
            prerelease: false,
            assets: names.map((name) => ({ name })),
          }),
          { status: 200 },
        ),
      );
    return new ReleaseChecker({
      currentVersion: '0.5.2',
      platform: 'darwin',
      arch: 'arm64',
      enabled: true,
      stateDir,
      isOnline: () => true,
      fetch,
      timers: { setTimeout: () => undefined },
      ...(signed === undefined ? {} : { signedNames: signed }),
    });
  }
  const DMG = 'AgentLink-0.5.3-mac-arm64.dmg';

  it('the release is Latest but not signed yet: up to date; signed: available', async () => {
    const names = [KEYED, 'desktop-update.json'];
    expect((await (await checker([DMG], names)).check()).state).toBe('current');
    expect((await (await checker([DMG, KEYED], names)).check()).state).toBe('available');
    // Signed with a newer key than this app trusts: still found, so the person can be told.
    expect((await (await checker([DMG, 'desktop-update.json'], names)).check()).state).toBe(
      'available',
    );
    expect((await (await checker([DMG], undefined)).check()).state).toBe('available');
  });

  it('the daily check, as the shell wires it, never shows a download before Update now', async () => {
    const shown: AppUpdatePipeView[] = [];
    const queue: { cb: () => void; ms: number }[] = [];
    let day = Date.UTC(2026, 11, 1);
    let latest = '0.5.2';
    const stateDir = await mkdtemp(join(tmpdir(), 'al-first-'));
    dirs.push(stateDir);
    const t = updater([notNewer, () => Promise.resolve(accepted())]);
    const release: ReleaseChecker = new ReleaseChecker({
      currentVersion: '0.5.2',
      platform: 'darwin',
      arch: 'arm64',
      enabled: true,
      stateDir,
      isOnline: () => true,
      now: () => day,
      fetch: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              tag_name: `v${latest}`,
              draft: false,
              prerelease: false,
              assets: [{ name: `AgentLink-${latest}-mac-arm64.dmg` }, { name: KEYED }],
            }),
          ),
        ),
      signedNames: [KEYED],
      timers: { setTimeout: (cb, ms) => queue.push({ cb, ms }) },
      onChange: (view) => {
        shown.push(t.u.view(view));
        if (view.state === 'available') t.u.follow(view.latest);
      },
    });
    await release.start();
    await t.u.check();
    expect(queue[0]?.ms).toBe(LAUNCH_CHECK_DELAY_MS);
    queue.shift()!.cb();
    for (let i = 0; i < 50 && queue.length === 0; i += 1)
      await new Promise((r) => setTimeout(r, 5));
    latest = '0.5.3';
    day += 2 * 24 * 60 * 60 * 1000;
    queue.shift()!.cb();
    for (let i = 0; i < 50 && queue.length === 0; i += 1)
      await new Promise((r) => setTimeout(r, 5));
    shown.push(t.u.view(release.view()));
    expect(shown.filter((v) => v.state === 'available' && !v.installable)).toEqual([]);
    expect(shown.at(-1)).toMatchObject({ state: 'available', latest: '0.5.3', installable: true });
  });

  it('names the found release on every daily tick, also when nothing changed', async () => {
    const stateDir = await mkdtemp(join(tmpdir(), 'al-first-'));
    dirs.push(stateDir);
    const queue: (() => void)[] = [];
    const daily: string[] = [];
    let day = Date.UTC(2026, 11, 1);
    const release = new ReleaseChecker({
      currentVersion: '0.5.2',
      platform: 'darwin',
      arch: 'arm64',
      enabled: true,
      stateDir,
      isOnline: () => true,
      now: () => day,
      fetch: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              tag_name: 'v0.5.3',
              draft: false,
              prerelease: false,
              assets: [{ name: DMG }],
            }),
          ),
        ),
      timers: { setTimeout: (cb) => queue.push(cb) },
      onDaily: (latest) => void daily.push(latest),
    });
    await release.start();
    for (const n of [1, 2]) {
      queue.shift()!();
      for (let i = 0; i < 50 && queue.length === 0; i += 1)
        await new Promise((r) => setTimeout(r, 5));
      expect(daily).toEqual(Array.from({ length: n }, () => '0.5.3'));
      day += 2 * 24 * 60 * 60 * 1000;
    }
  });
});
