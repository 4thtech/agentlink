// Restore wizard (UX1113-R3; D-147; design-1112 spec §6.4 to §6.6; 04 §2.3.3 "Restore in the app"):
// four steps in the focused column, each its own state of one page, Cancel on every step.
//   /restore/kit    1 Your kit file, 2 Your recovery code, 3 What comes back, 4 Protect and reconnect
//   /restore/check  Check my kit: steps 1 and 2, then "This kit opens." and nothing is written
//   /restore/move   How to move to a new computer
// The page never reads the kit, never derives a key and never signs: it sends the recovery code, the
// master code or the passkey assertion once, to the local server, and shows only fixed fields. The
// recovery code lives in this component's state until the kit opens; the new master code lives in
// state until "Go to Home". Neither is stored, put in a URL or rendered into an attribute.
import { Lockup } from '@4thtech-io/ui';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { mayLeave, useLeaveGuard } from '../../leave-guard.js';
import { navigate } from '../../router.js';
import { createOwnerClient, passkeyProof as browserPasskeyProof } from '../contacts/owner.js';
import type { OwnerClient, PasskeyInfo, PresenceProof } from '../contacts/owner.js';
import { createAppsApi, type AppsApi, type DetectedApp } from '../first-run/apps-api.js';
import { ConnectApp } from '../first-run/connect-app.js';
import { detectPlatform } from '../first-run/passkey.js';
import { SENSOR, type Platform } from '../first-run/strings.js';
import { markLeavingStart } from '../start/guard.js';
import { SetupExitLinks } from '../start/setup-exit.js';
import {
  createRestoreApi,
  type Failure,
  type FoundKit,
  type RestoreApi,
  type Summary,
} from './api.js';
import { emptyGroups, codeOf } from './code-field.js';
import { getOutcome, setOutcome, takeFinishRestore, useOutcome } from './outcome.js';
import { createMasterCodeApi, type MasterCodeApi } from './master-code-api.js';
import { canRestoreHere, createRestorePasskey, getRestorePrf } from './passkey.js';
import {
  CheckedStep,
  CodeStep,
  Frame,
  HowToMove,
  KitStep,
  NeedsTerminal,
  PresenceStep,
  ProtectStep,
  ReviewStep,
  rowName,
  formatDate,
  type ReviewState,
} from './steps.js';
import { CODE, KIT, PROBLEMS, PROTECT, WIZARD, type StepId } from './strings.js';

export type RestoreMode = 'restore' | 'check';

type View =
  | { readonly k: 'kit' }
  | { readonly k: 'presence' }
  | { readonly k: 'code' }
  | { readonly k: 'checked'; readonly summary: Summary }
  | { readonly k: 'review' }
  | { readonly k: 'terminal' };

export interface RestoreWizardProps {
  readonly mode?: RestoreMode;
  readonly api?: RestoreApi;
  readonly appsApi?: AppsApi;
  readonly owner?: OwnerClient;
  readonly platform?: Platform;
  /** Test seam: one passkey get() for the stored passkey. */
  readonly passkeyProof?: (info: PasskeyInfo) => Promise<PresenceProof | undefined>;
  /** Test seam: leaves the wizard (Cancel, Done, Go to Home). Default: a full load of Home. */
  readonly onLeave?: (to: string) => void;
  /**
   * REL051-CF3: step 4's master code again after a reload. Default: the server's (with a test `api`
   * and none given: nothing held).
   */
  readonly masterCodeApi?: MasterCodeApi;
}

function leaveDefault(to: string): void {
  markLeavingStart();
  window.location.assign(to);
}

const stepOf = (view: View): StepId =>
  view.k === 'kit'
    ? 'kit'
    : view.k === 'presence' || view.k === 'code' || view.k === 'terminal'
      ? 'code'
      : view.k === 'checked'
        ? 'code'
        : view.k === 'review'
          ? 'review'
          : 'review';

function problemText(f: Failure): string {
  if (f.problem === 'wait' && f.retryAfter !== undefined) return CODE.wait(f.retryAfter);
  return PROBLEMS[f.problem];
}

export function RestoreWizard({
  mode = 'restore',
  api: givenApi,
  appsApi: givenApps,
  owner: givenOwner,
  platform: givenPlatform,
  passkeyProof = browserPasskeyProof,
  onLeave = leaveDefault,
  masterCodeApi: givenMasterCode,
}: RestoreWizardProps = {}): ReactElement {
  const check = mode === 'check';
  const [api] = useState<RestoreApi>(() => givenApi ?? createRestoreApi());
  const [masterCode] = useState<MasterCodeApi>(
    () =>
      givenMasterCode ??
      (givenApi === undefined
        ? createMasterCodeApi()
        : { show: () => Promise.resolve({ kind: 'none' }), saved: () => Promise.resolve() }),
  );
  const [appsApi] = useState<AppsApi>(() => givenApps ?? createAppsApi());
  const [owner] = useState<OwnerClient>(() => givenOwner ?? createOwnerClient());
  const [platform] = useState<Platform>(() => givenPlatform ?? detectPlatform());
  const sensor = SENSOR[platform];

  const outcome = useOutcome();
  const [view, setView] = useState<View>({ k: 'kit' });
  const [kits, setKits] = useState<readonly FoundKit[] | undefined>(undefined);
  const [choice, setChoice] = useState<string | undefined>(undefined);
  const [picked, setPicked] = useState<{ name: string; savedAt: number } | undefined>(undefined);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [errorHint, setErrorHint] = useState<string | undefined>(undefined);
  const [ownerPresent, setOwnerPresent] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [groups, setGroups] = useState<string[]>(emptyGroups);
  const [waitUntil, setWaitUntil] = useState(0);
  const [kitHandle, setKitHandle] = useState<string | undefined>(undefined);
  const [summary, setSummary] = useState<Summary | undefined>(undefined);
  const [review, setReview] = useState<ReviewState>({ selected: new Set(), names: {} });
  const [saved, setSaved] = useState(false);
  const [apps, setApps] = useState<readonly DetectedApp[] | undefined>(undefined);
  const [connecting, setConnecting] = useState<string | undefined>(undefined);
  const gestureBusy = useRef(false);
  /** One request at a time: Continue and Open stay off while one is in flight (no double submit). */
  const inflight = useRef(false);
  const [finishing] = useState(() => takeFinishRestore());

  // REL051-CF3 (R1-CLASS-03): a reload on step 4 shows the same new master code and outcome again
  // (the server keeps them for this page session only, 10 minutes, until "I saved it").
  useEffect(() => {
    if (check || getOutcome() !== undefined) return undefined;
    let live = true;
    void masterCode.show().then((held) => {
      if (!live || held.kind !== 'shown' || held.which !== 'restore') return;
      if (getOutcome() !== undefined) return;
      setOutcome({
        restored: held.ids.filter((i) => i.outcome === 'restored').map((i) => i.label ?? i.name),
        restoredFolders: held.ids.filter((i) => i.outcome === 'restored').map((i) => i.name),
        failed: held.ids.filter((i) => i.outcome === 'failed').map((i) => i.label ?? i.name),
        masterCode: held.code,
        touchId: held.touchId,
        kitDate: undefined,
      });
    });
    return () => {
      live = false;
    };
  }, [check, masterCode]);

  // Found kit files (name pattern and header only; nothing is opened).
  useEffect(() => {
    let live = true;
    void api.found().then((r) => {
      if (!live) return;
      if (r.kind === 'ok') {
        setKits(r.kits);
        const first = r.kits[0];
        if (first !== undefined) setChoice((c) => c ?? first.handle);
      } else {
        setKits([]);
        if (r.problem === 'session' || r.problem === 'offline') setError(problemText(r));
      }
    });
    return () => {
      live = false;
    };
  }, [api]);

  // The wait after wrong tries counts down on screen.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitUntil]);
  const waiting = waitUntil > now ? Math.ceil((waitUntil - now) / 1000) : 0;
  useEffect(() => {
    if (waitUntil !== 0 && waiting === 0) {
      setError(undefined);
      setWaitUntil(0);
    }
  }, [waiting, waitUntil]);

  const savedAt = picked?.savedAt ?? kits?.find((k) => k.handle === choice)?.modifiedAt;

  const fail = (f: Failure, hint?: string): void => {
    setError(problemText(f));
    setErrorHint(hint);
    if (f.problem === 'wait' && f.retryAfter !== undefined) {
      setNow(Date.now());
      setWaitUntil(Date.now() + f.retryAfter * 1000);
    }
  };

  const leave = useCallback(
    (to: string): void => {
      setOutcome(undefined);
      onLeave(to);
    },
    [onLeave],
  );

  // R1-UI-02 (IR-FIRSTRUN-EXIT-1 High): the restore is done and its new master code is on screen,
  // shown once: every way out asks first (Cancel, the header's Check for updates and Help, the router,
  // closing the window), with the one fixed sentence. Off once "I saved it" is ticked.
  const codeUnsaved = outcome?.masterCode !== undefined && !saved;
  useLeaveGuard(codeUnsaved ? PROTECT.leaveUnsaved : undefined);

  const cancel = (): void => {
    // mayLeave asks with the guard's sentence and turns it off on yes, so the move asks only once.
    if (codeUnsaved && !mayLeave()) return;
    if (kitHandle !== undefined) void api.cancel(kitHandle);
    leave('/');
  };

  // --- step 1 ---------------------------------------------------------------------------------

  const chooseFile = async (file: File): Promise<void> => {
    setError(undefined);
    setErrorHint(undefined);
    setWorking(true);
    const r = await api.upload(file);
    setWorking(false);
    if (r.kind === 'error') return fail(r);
    setChoice(r.handle);
    setPicked({ name: file.name, savedAt: Math.floor(file.lastModified / 1000) });
  };

  const continueKit = async (): Promise<void> => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      await continueKitNow();
    } finally {
      inflight.current = false;
    }
  };
  const continueKitNow = async (): Promise<void> => {
    setError(undefined);
    setErrorHint(undefined);
    if (choice === undefined) return setError(KIT.needsFile);
    setWorking(true);
    const r = await api.header(choice);
    setWorking(false);
    if (r.kind === 'error') return fail(r);
    if (r.header === 'not_a_kit') return setError(KIT.notAKit);
    if (r.header === 'newer_version') return setError(KIT.newer);
    if (r.header === 'other_owner') {
      setError(KIT.otherOwner);
      return setErrorHint(KIT.otherOwnerHint);
    }
    setOwnerPresent(r.ownerPresent);
    if (!check && r.ownerPresent) {
      setHasPasskey((await owner.passkey()) !== undefined);
      return setView({ k: 'presence' });
    }
    setView({ k: 'code' });
  };

  // --- presence -------------------------------------------------------------------------------

  const presence = async (proof: PresenceProof | undefined): Promise<void> => {
    if (choice === undefined) return;
    setError(undefined);
    if (proof === undefined) return setError(PROBLEMS.presence_rejected);
    setWorking(true);
    const r = await api.presence(choice, proof);
    setWorking(false);
    if (r.kind === 'error') return fail(r);
    setView({ k: 'code' });
  };

  // REL051-UF3 (R1-UI-06): one sensor question per press; a double click is ignored until it settles.
  const passkeyPresence = async (): Promise<void> => {
    if (inflight.current) return;
    inflight.current = true;
    setWorking(true);
    try {
      const info = await owner.passkey();
      if (info === undefined) return setError(PROBLEMS.presence_rejected);
      const proof = await passkeyProof(info).catch(() => undefined);
      await presence(proof);
    } finally {
      inflight.current = false;
      setWorking(false);
    }
  };

  // --- step 2 ---------------------------------------------------------------------------------

  const openKit = async (): Promise<void> => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      await openKitNow();
    } finally {
      inflight.current = false;
    }
  };
  const openKitNow = async (): Promise<void> => {
    if (choice === undefined || waiting > 0) return;
    setError(undefined);
    setWorking(true);
    const bytes = new TextEncoder().encode(codeOf(groups));
    if (check) {
      const r = await api.check(choice, bytes);
      setWorking(false);
      if (r.kind === 'error') return fail(r);
      setGroups(emptyGroups());
      return setView({ k: 'checked', summary: r.summary });
    }
    const r = await api.open(choice, bytes);
    setWorking(false);
    if (r.kind === 'error') {
      if (r.problem === 'needs_terminal') return setView({ k: 'terminal' });
      if (r.problem === 'presence_required') return setView({ k: 'presence' });
      return fail(r);
    }
    setGroups(emptyGroups());
    setKitHandle(r.kit);
    setSummary(r.summary);
    setReview({
      selected: new Set(
        r.summary.ids
          .filter((x) => x.state === 'new' || x.state === 'name_taken')
          .map((x) => x.agentId),
      ),
      names: Object.fromEntries(
        r.summary.ids
          .filter((x) => x.state === 'name_taken' && x.suggestedName !== undefined)
          .map((x) => [x.agentId, x.suggestedName as string]),
      ),
    });
    setView({ k: 'review' });
  };

  // --- step 3 ---------------------------------------------------------------------------------

  const finishRestore = (
    ids: readonly { name: string; label?: string; outcome: 'restored' | 'failed' }[],
    code: string | undefined,
    withTouchId: boolean,
  ): void => {
    // IR-REL051-R2C-2: "Finish restoring" restores no ID: the IDs already here are the ones ready.
    const here = (summary?.ids ?? []).filter((r) => r.state === 'already_here');
    setOutcome({
      restored: ids.filter((i) => i.outcome === 'restored').map((i) => i.label ?? i.name),
      restoredFolders: ids.filter((i) => i.outcome === 'restored').map((i) => i.name),
      ...(ids.length === 0 && here.length > 0
        ? { ready: here.map((r) => rowName(r)), readyFolders: here.map((r) => r.name) }
        : {}),
      failed: ids.filter((i) => i.outcome === 'failed').map((i) => i.label ?? i.name),
      masterCode: code,
      touchId: withTouchId,
      kitDate: summary?.createdAt,
    });
    setSaved(false);
    setKitHandle(undefined);
  };

  const restore = async (): Promise<void> => {
    if (kitHandle === undefined || summary === undefined || gestureBusy.current) return;
    gestureBusy.current = true;
    setError(undefined);
    setWorking(true);
    try {
      const selection = summary.ids
        .filter((r) => review.selected.has(r.agentId))
        .map((r) => r.agentId);
      const names: Record<string, string> = {};
      for (const id of selection) {
        const n = review.names[id];
        if (n !== undefined) names[id] = n;
      }
      const begun = await api.applyBegin(kitHandle, selection, names);
      if (begun.kind === 'error') return fail(begun);
      const { answer } = begun;
      if (answer.status === 'done') return finishRestore(answer.ids, undefined, false);
      // No owner here: one passkey gesture creates the owner's protection (04 §2.5).
      if (!canRestoreHere()) return setView({ k: 'terminal' });
      const made = await createRestorePasskey(answer.publicKey, { platform: platform !== 'other' });
      if (made.kind === 'unsupported') return setView({ k: 'terminal' });
      if (made.kind === 'cancelled') return setError(PROBLEMS.presence_rejected);
      let finished = await api.applyFinish(answer.nonce, made.body);
      if (finished.kind === 'ok' && finished.answer.status === 'prf_needed') {
        const second = await getRestorePrf(finished.answer.publicKey, made.created);
        if (second.kind === 'unsupported') return setView({ k: 'terminal' });
        if (second.kind === 'cancelled') return setError(PROBLEMS.presence_rejected);
        finished = await api.applyFinish(finished.answer.nonce, second.body);
      }
      if (finished.kind === 'error') return fail(finished);
      if (finished.answer.status !== 'done') return setError(PROBLEMS.failed);
      finishRestore(
        finished.answer.ids,
        finished.answer.masterCode,
        finished.answer.touchId === true,
      );
    } finally {
      gestureBusy.current = false;
      setWorking(false);
    }
  };

  // --- step 4 ---------------------------------------------------------------------------------

  const lookForApps = useCallback((): void => {
    void appsApi.list().then((r) => setApps(r.kind === 'ok' ? r.apps : []));
  }, [appsApi]);
  useEffect(() => {
    if (outcome !== undefined) lookForApps();
  }, [outcome, lookForApps]);

  // --- render ---------------------------------------------------------------------------------

  const eyebrow = check ? WIZARD.eyebrowCheck : WIZARD.eyebrow;
  const frame = (children: ReactElement, step: StepId = stepOf(view)): ReactElement => (
    <Frame step={step} check={check} onCancel={cancel}>
      {children}
    </Frame>
  );
  const shownError = waiting > 0 ? CODE.wait(waiting) : error;

  if (outcome !== undefined) {
    // The restore is done; this survives the page being mounted again for the ID that opened.
    const first = outcome.restoredFolders[0] ?? outcome.readyFolders?.[0] ?? '';
    const firstLabel = outcome.restored[0] ?? outcome.ready?.[0] ?? first;
    return frame(
      <ProtectStep
        restored={outcome.restored}
        {...(outcome.ready === undefined ? {} : { ready: outcome.ready })}
        failed={outcome.failed}
        masterCode={outcome.masterCode}
        sensor={sensor}
        touchId={outcome.touchId}
        savedDate={outcome.kitDate === undefined ? '' : formatDate(outcome.kitDate)}
        apps={apps}
        idName={first}
        idLabel={firstLabel}
        connecting={connecting}
        onConnect={setConnecting}
        connectView={
          connecting === undefined || apps === undefined ? null : (
            <ConnectApp
              appsApi={appsApi}
              appId={connecting}
              appName={apps.find((a) => a.id === connecting)?.name ?? ''}
              folder={first}
              agentLabel={firstLabel}
              sensor={sensor}
              passkeyProof={passkeyProof}
              onDone={() => {
                setConnecting(undefined);
                lookForApps();
              }}
              onConnected={() => lookForApps()}
            />
          )
        }
        saved={saved}
        onSaved={setSaved}
        onHome={() => {
          // REL051-CF3: "I saved it" was ticked: the server forgets the code it kept for a reload.
          if (outcome.masterCode !== undefined && saved) void masterCode.saved();
          leave('/');
        }}
        storage={false}
      />,
      'protect',
    );
  }
  switch (view.k) {
    case 'kit':
      return frame(
        <KitStep
          eyebrow={eyebrow}
          kits={kits}
          choice={choice}
          onChoice={(h) => {
            setChoice(h);
            setPicked(undefined);
          }}
          picked={picked}
          onFile={(f) => void chooseFile(f)}
          working={working}
          error={error}
          finishing={finishing}
          {...(errorHint === undefined ? {} : { errorHint })}
          onContinue={() => void continueKit()}
          onStartFresh={() => leave('/')}
        />,
      );
    case 'presence':
      return frame(
        <PresenceStep
          sensor={sensor}
          hasPasskey={hasPasskey}
          working={working}
          error={error}
          onPasskey={() => void passkeyPresence()}
          onCode={(code) => void presence({ kind: 'code', code })}
          onBack={() => {
            setError(undefined);
            setView({ k: 'kit' });
          }}
        />,
      );
    case 'code':
      return frame(
        <CodeStep
          eyebrow={eyebrow}
          savedDate={savedAt === undefined ? undefined : formatDate(savedAt)}
          groups={groups}
          onGroups={setGroups}
          working={working}
          blocked={waiting > 0}
          error={shownError}
          onOpen={() => void openKit()}
          onBack={() => {
            setGroups(emptyGroups());
            setError(undefined);
            setView({ k: 'kit' });
          }}
          onStartFresh={() => leave('/')}
        />,
      );
    case 'checked':
      return frame(
        <CheckedStep
          summary={view.summary}
          onDone={() => leave('/settings/backup')}
          onAnother={() => {
            setError(undefined);
            setView({ k: 'kit' });
          }}
        />,
      );
    case 'review':
      return frame(
        <ReviewStep
          summary={summary as Summary}
          state={review}
          onState={setReview}
          sensor={sensor}
          newOwner={!ownerPresent}
          working={working}
          error={error}
          onRestore={() => void restore()}
          onBack={() => {
            if (kitHandle !== undefined) void api.cancel(kitHandle);
            setKitHandle(undefined);
            setError(undefined);
            setView({ k: 'kit' });
          }}
          onDone={cancel}
        />,
      );
    case 'terminal':
      return frame(
        <NeedsTerminal
          onBack={() => {
            setError(undefined);
            setView({ k: 'kit' });
          }}
        />,
      );
  }
}

export function RestoreKitPage(): ReactElement {
  return <RestoreWizard mode="restore" />;
}

export function RestoreCheckPage(): ReactElement {
  return <RestoreWizard mode="check" />;
}

export function RestoreMovePage(): ReactElement {
  return (
    <div className="rs-wizard">
      <header className="rs-head">
        <Lockup size={22} />
        <div className="rs-head-end">
          <SetupExitLinks />
        </div>
      </header>
      <div className="rs-body">
        <HowToMove onStart={() => navigate('/restore/kit')} onBack={() => history.back()} />
      </div>
    </div>
  );
}
