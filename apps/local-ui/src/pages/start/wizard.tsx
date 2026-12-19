// W4-WIZARD (W4 UX v2 layer 1; owner-approved artboards A1 "Get started: pick and connect", A2
// "Connected", A3 "Invite someone"): the frame and the steps that hold no secret. The frame is the
// focused column's own header: the brand, a segmented progress bar with "Step n of m · …" and
// "Skip to Home" on every step (FILES-ONB-1: five steps with Files; four in Connect another AI app). The connect step's gesture lives in the first-run page (it holds the
// one-time master code); this file only draws.
//
// Motion comes from the U0 kit only (al-reveal, al-pop, al-draw, al-press); under reduced motion the
// kit turns every one into a fade. Names from the server (an app, the agent) are rendered as text.
import { IdExplainerCard } from './id-explainer.js';
import {
  Button,
  ButtonLink,
  Card,
  Icon,
  Link,
  Lockup,
  agentIconTone,
  agentInitial,
  SettingRow,
  Skeleton,
  TextField,
} from '@4thtech-io/ui';
import {
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useTitleFocus } from '../welcome/index.js';
import type { DetectedApp } from '../first-run/apps-api.js';
import { skipToHome } from './guard.js';
import { SetupExitLinks } from './setup-exit.js';
import {
  CONNECTED_STEP as D,
  CONNECT_STEP as C,
  INVITE_STEP as I,
  NAME_STEP as N,
  PICK_STEP as P,
  FILES_STEP as F,
  STEP_IDS,
  WIZARD as W,
  type StepId,
} from './strings.js';
import './start.css';

/** The path of a step. */
export const stepPath = (step: StepId): string => `/start/${step}`;

/** The step a path shows; anything else under `/start` is step 1. */
export function stepOf(path: string): StepId {
  const id = path.replace(/^\/start\//, '');
  return (STEP_IDS as readonly string[]).includes(id) ? (id as StepId) : 'app';
}

/** One segment per step: done, current, to do. */
function Segments({
  step,
  steps,
}: {
  readonly step: StepId;
  readonly steps: readonly StepId[];
}): ReactElement {
  const at = steps.indexOf(step);
  return (
    <span className="st-segs" aria-hidden="true">
      {steps.map((id, i) => (
        <span
          key={id}
          className="st-seg"
          data-state={i < at ? 'done' : i === at ? 'current' : 'todo'}
        />
      ))}
    </span>
  );
}

export interface WizardFrameProps {
  readonly step: StepId;
  readonly children?: ReactNode;
  /** Test seam: where "Skip to Home" goes. Default: Home, in the app. */
  readonly onSkip?: () => void;
  /** W4-WIRE-2: the step's name when it is not the route's own (Add agent's "Name your agent"). */
  readonly stepName?: string;
  /** R1-UI-01: no "Skip to Home" while there is no ID (Home would be a dead end). */
  readonly hideSkip?: boolean;
  /** FILES-ONB-1: this run's steps (Connect another AI app has no Files step). */
  readonly steps?: readonly StepId[];
}

/** The focused column's header and the step under it. */
export function WizardFrame({
  step,
  children,
  onSkip,
  stepName,
  hideSkip = false,
  steps = STEP_IDS,
}: WizardFrameProps): ReactElement {
  const n = Math.max(steps.indexOf(step), 0) + 1;
  const label = W.stepLabel(n, steps.length, stepName ?? W.stepNames[step]);
  const skip = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (onSkip !== undefined) onSkip();
    else skipToHome();
  };
  return (
    <div className="st-wizard">
      <header className="st-head">
        <Lockup size={22} />
        <div className="st-head-end">
          <span
            className="st-progress"
            role="progressbar"
            aria-label={W.progressLabel}
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={n}
            aria-valuetext={label}
          >
            <Segments step={step} steps={steps} />
            <span className="st-eyebrow">{label}</span>
          </span>
          {/* FIRSTRUN-EXIT: a way out on every step, also before an ID exists (no owner needed). */}
          <SetupExitLinks />
          {hideSkip ? (
            // Keeps its room (no layout shift when the mode is known), but is not there to use.
            <span className="al-btn al-btn-ghost al-btn-sm st-skip st-skip-gone" aria-hidden="true">
              {W.skip}
            </span>
          ) : (
            <ButtonLink variant="ghost" size="sm" className="st-skip" href="/" onClick={skip}>
              {W.skip}
            </ButtonLink>
          )}
        </div>
      </header>
      <div className="st-body">{children}</div>
    </div>
  );
}

/** One tile of step 1: an AI app, found here or not yet. */
export interface AppTile {
  readonly id: string;
  readonly name: string;
  readonly found: boolean;
  /** The card's label (F5: the Claude Code card reads "Claude Code CLI"); `name` stays the app's name. */
  readonly label: string;
  /** F6: the app is open right now (the detector knows it for Claude Desktop only). */
  readonly open: boolean;
  /** Already runs the open agent (Connect another AI app): shown, not picked again. */
  readonly connected: boolean;
  /**
   * W8-S5 (F7): the ID the found app's entry runs now, when it is another one: its label, an ID that
   * was removed (no folder, or its removal did not finish), or another ID when the IDs were not read.
   * Picking it moves the app to the new ID (begin's statement says so).
   */
  readonly uses?:
    | { readonly kind: 'id'; readonly label: string }
    | { readonly kind: 'removed' }
    | { readonly kind: 'other' };
  /** W8-S5 (F7): an `agentlink` entry AgentLink did not write: "Set up by hand", never picked. */
  readonly byHand: boolean;
}

/** W8-S5 (F7): what the pick knows of the owner's IDs (folder name, label, half-removed). */
export interface KnownId {
  readonly name: string;
  readonly label: string;
  readonly removing?: boolean;
}

/** The apps the tiles always offer, in order, when the look did not find them (A1). */
export const KNOWN_APPS: readonly { readonly id: string; readonly name: string }[] = [
  { id: 'claude-code', name: 'Claude Code' },
  { id: 'cursor', name: 'Cursor' },
  { id: 'claude-desktop', name: 'Claude Desktop' },
  { id: 'codex', name: 'Codex' },
];

/** F5 (owner decision): the card label where it differs from the app's name. */
const CARD_LABELS: Readonly<Record<string, string>> = { 'claude-code': 'Claude Code CLI' };

/** The tiles: every found app first (in the look's order), then the known apps not found yet. */

export function appTiles(
  found: readonly DetectedApp[] | undefined,
  agent?: string,
  ids?: readonly KnownId[],
): AppTile[] {
  const usesOf = (a: DetectedApp): AppTile['uses'] => {
    if (a.state !== 'connected' || a.agent === undefined || a.agent === agent) return undefined;
    if (ids === undefined) return { kind: 'other' };
    const id = ids.find((i) => i.name === a.agent);
    return id === undefined || id.removing === true
      ? { kind: 'removed' }
      : { kind: 'id', label: id.label };
  };
  const tiles: AppTile[] = (found ?? []).map((a) => {
    const uses = usesOf(a);
    return {
      id: a.id,
      name: a.name,
      label: CARD_LABELS[a.id] ?? a.name,
      found: true,
      open: a.quitFirst,
      connected: agent !== undefined && a.state === 'connected' && a.agent === agent,
      byHand: a.state === 'not_ours',
      ...(uses === undefined ? {} : { uses }),
    };
  });
  for (const known of KNOWN_APPS) {
    if (!tiles.some((t) => t.id === known.id))
      tiles.push({
        ...known,
        label: CARD_LABELS[known.id] ?? known.name,
        found: false,
        open: false,
        connected: false,
        byHand: false,
      });
  }
  return tiles;
}

/**
 * The app picked by default: the first found one no ID uses yet and that is not open now (it would
 * need quitting); else the first free one that is open; else (W8-S5) the first found one
 * whose ID was removed; else the first one free to pick. Never one another ID uses.
 */
export function defaultChoice(tiles: readonly AppTile[]): string {
  const free = (t: AppTile): boolean => !t.connected && !t.byHand && t.uses === undefined;
  return (
    (
      tiles.find((t) => t.found && free(t) && !t.open) ??
      tiles.find((t) => t.found && free(t)) ??
      tiles.find((t) => t.found && t.uses?.kind === 'removed') ??
      tiles.find(free)
    )?.id ?? ''
  );
}

/** W8-S5 (F7): a found app's line: what it uses now, else found here (open now). */
function foundLine(t: AppTile, mac: boolean): string {
  if (t.byHand) return P.byHand;
  if (t.uses?.kind === 'id') return P.uses(t.uses.label);
  if (t.uses?.kind === 'removed') return P.usesRemoved;
  if (t.uses?.kind === 'other') return P.usesAnother;
  return `${mac ? P.found : P.foundElsewhere}${t.open ? P.openNow : ''}`;
}

/**
 * One mark per AI app: its first letter in its own colour (no logos, nothing fetched). The letter is
 * drawn by the style from `data-letter`, so the tile's text stays the app's name and its state.
 */
export function AppGlyph({
  id,
  name,
}: {
  readonly id: string;
  readonly name: string;
}): ReactElement {
  return (
    <span
      className={`al-agent-icon is-lg is-${agentIconTone(id)} st-app-letter`}
      data-letter={agentInitial(name)}
      aria-hidden="true"
    />
  );
}

export interface PickStepProps {
  readonly tiles: readonly AppTile[] | 'loading';
  readonly choice: string;
  readonly onChoose: (id: string) => void;
  readonly onContinue: () => void;
  readonly eyebrow?: string;
  /** The look for apps gave no answer: a plain line; the tiles still work. */
  readonly lookFailed?: boolean;
  /** Mac: "Found on this Mac"; elsewhere "Found on this computer". */
  readonly mac?: boolean;
  /** W4-WIRE-2: Add agent's way back to "Name your agent". */
  readonly onBack?: () => void;
}

/** A1, step 1: "Which AI app do you use?" with one tile per app and "Continue with {app}". */
export function PickStep({
  tiles,
  choice,
  onChoose,
  onContinue,
  eyebrow = P.eyebrow,
  lookFailed = false,
  mac = true,
  onBack,
}: PickStepProps): ReactElement {
  const title = useTitleFocus<HTMLHeadingElement>();
  const picked = tiles === 'loading' ? undefined : tiles.find((t) => t.id === choice);
  return (
    <section className="st-screen st-w-640" aria-labelledby="st-h">
      {onBack === undefined ? null : <BackButton onBack={onBack} label={C.back} />}
      <div className="st-intro">
        <span className="st-eyebrow">{eyebrow}</span>
        <h1 id="st-h" ref={title} tabIndex={-1} className="st-title">
          {P.title}
        </h1>
        <p className="st-lead">{P.body}</p>
      </div>
      {tiles === 'loading' ? (
        // The same four tiles while the look runs, so nothing moves when it answers (CLS).
        <div className="st-tiles" aria-busy="true" aria-label={P.loading}>
          {KNOWN_APPS.map((t) => (
            <div key={t.id} className="st-tile is-loading">
              <span className="st-tile-top">
                <AppGlyph id={t.id} name={t.name} />
              </span>
              <span className="st-tile-name">{CARD_LABELS[t.id] ?? t.name}</span>
              <span className="st-tile-skel">
                <Skeleton loading label={P.loading} lines={1} />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="st-tiles" role="group" aria-labelledby="st-h">
          {tiles.map((t) => {
            const selected = t.id === choice;
            return (
              <button
                key={t.id}
                type="button"
                className="st-tile al-press"
                aria-pressed={selected}
                disabled={t.connected || t.byHand}
                data-selected={selected ? 'true' : undefined}
                onClick={() => onChoose(t.id)}
              >
                <span className="st-tile-top">
                  <AppGlyph id={t.id} name={t.name} />
                  {selected ? (
                    <span className="st-tile-check al-pop" aria-hidden="true">
                      <Icon name="check" size={14} strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span className="st-tile-name">{t.label}</span>
                {t.connected ? (
                  <span className="st-tile-state is-found">{P.connected}</span>
                ) : t.found && (t.byHand || t.uses !== undefined) ? (
                  <span className="st-tile-state">{foundLine(t, mac)}</span>
                ) : t.found ? (
                  <span className="st-tile-state is-found">
                    <span className="st-dot" aria-hidden="true" />
                    {foundLine(t, mac)}
                  </span>
                ) : (
                  <span className="st-tile-state">{P.notFound}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="st-actions">
        <Button
          variant="primary"
          size="lg"
          className="al-press"
          disabled={picked === undefined}
          onClick={onContinue}
        >
          {P.next(picked?.name ?? '')}
        </Button>
        {/* One line either way, so a failed look moves nothing. */}
        <p className="st-note" role="status">
          {lookFailed ? P.lookFailed : P.later}
        </p>
      </div>
      {eyebrow === P.eyebrow ? (
        <p className="st-note">
          {P.restoreLead}{' '}
          <Link href="/restore/kit" data-restore-link="">
            {P.restore}
          </Link>
        </p>
      ) : null}
    </section>
  );
}

export interface NameStepProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onContinue: () => void;
  /** Why the name can't be used (an agent-name rule, or the server refused it). */
  readonly error?: string;
  /** The server is checking the name. */
  readonly working?: boolean;
  /** IR-W4-WIRE-2X-1: another agent already has this name (a hint). */
  readonly taken?: boolean;
}

/**
 * W4-WIRE-2 (owner Decision 52 (2)): Add agent's "Name your agent", before the pick. The A1 column
 * (eyebrow, title, one line), one field and one primary button; Enter continues.
 */
export function NameStep({
  value,
  onChange,
  onContinue,
  error,
  working = false,
  taken = false,
}: NameStepProps): ReactElement {
  const title = useTitleFocus<HTMLHeadingElement>();
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!working) onContinue();
  };
  return (
    <section className="st-screen st-w-560" aria-labelledby="st-h">
      <div className="st-intro">
        <span className="st-eyebrow">{N.eyebrow}</span>
        <h1 id="st-h" ref={title} tabIndex={-1} className="st-title">
          {N.title}
        </h1>
        <p className="st-lead">{N.body}</p>
      </div>
      <IdExplainerCard />
      <form className="st-actions" onSubmit={submit}>
        <TextField
          label={N.field}
          name="agent-name"
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={value}
          readOnly={working}
          placeholder={N.placeholder}
          hint={taken ? N.taken : N.hint}
          {...(error === undefined ? {} : { error })}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="al-press"
          disabled={working || value.trim() === ''}
        >
          {N.next}
        </Button>
        {/* One line either way, so the check moves nothing. */}
        <p className="st-note" role="status" aria-live="polite">
          {working ? N.checking : N.then}
        </p>
      </form>
    </section>
  );
}

/** The back control of step 2 (A1). */
export function BackButton({ onBack, label }: { onBack: () => void; label: string }): ReactElement {
  return (
    <button type="button" className="st-back" onClick={onBack}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
      {label}
    </button>
  );
}

/** The agent card of step 2: its letter, its name, "Will work in {app}". */
export function AgentCard({
  name,
  line,
  action,
}: {
  readonly name: string;
  readonly line: string;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <Card rows label={name}>
      <SettingRow
        icon={<span className="st-agent-letter">{[...name][0]?.toUpperCase() ?? ''}</span>}
        title={name}
        description={line}
        control={action}
      />
    </Card>
  );
}

/** The fingerprint glyph of "Connect with Touch ID" (A1; Lucide, as the prototype). */
export function FingerprintGlyph(): ReactElement {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </svg>
  );
}

export interface ConnectedStepProps {
  /** The agent's name (text). */
  readonly label: string;
  /** The app and whether its entry was written (E1: false keeps the agent and offers Connect). */
  readonly app?: { readonly name: string; readonly connected: boolean };
  readonly onInvite: () => void;
  /** FILES-ONB-1: the Files step comes next: the primary button reads "Continue" and opens it. */
  readonly onFiles?: () => void;
  readonly onHome: () => void;
  /** E1: connect the app now (the ordinary signed AI apps step). */
  readonly onConnect?: () => void;
  /** W4-WIRE-2: Add agent: open the new agent (named by `label`), only when asked. */
  readonly onOpen?: () => void;
}

/** A2, step 3: the Connected ✓ moment, or E1's "{agent} is ready" with Connect. */
export function ConnectedStep({
  label,
  app,
  onInvite,
  onFiles,
  onHome,
  onConnect,
  onOpen,
}: ConnectedStepProps): ReactElement {
  const title = useTitleFocus<HTMLHeadingElement>();
  const connected = app?.connected === true;
  const appName = app?.name;
  return (
    <section className="st-screen st-w-520 st-center" aria-labelledby="st-h">
      <div
        className={`st-done al-pop${connected ? '' : ' is-pending'}`}
        aria-hidden="true"
        data-state={connected ? 'connected' : 'pending'}
      >
        {connected ? (
          <svg
            className="al-draw"
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        ) : (
          <Icon name="agent" size={30} />
        )}
      </div>
      {/* The title takes focus and is read once; no live region around it (IR-W4-WIZARD-1 L). */}
      <div className="st-intro st-center al-reveal st-delay-1">
        <h1 id="st-h" ref={title} tabIndex={-1} className="st-title">
          {connected && appName !== undefined ? D.title(appName) : D.notConnectedTitle(label)}
        </h1>
        <p className="st-lead">
          {connected ? D.body : appName === undefined ? D.noAppBody : D.notConnectedBody(appName)}
        </p>
      </div>
      <div className="st-row al-reveal st-delay-2">
        {!connected && appName !== undefined && onConnect !== undefined ? (
          <Button variant="primary" size="lg" className="al-press" onClick={onConnect}>
            {D.connect(appName)}
          </Button>
        ) : onFiles !== undefined ? (
          <Button variant="primary" size="lg" className="al-press" onClick={onFiles}>
            {D.next}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            icon="user-plus"
            className="al-press"
            onClick={onInvite}
          >
            {D.invite}
          </Button>
        )}
        {onOpen === undefined ? null : (
          <Button variant="secondary" size="lg" onClick={onOpen}>
            {D.open(label)}
          </Button>
        )}
        <Button variant="secondary" size="lg" onClick={onHome}>
          {D.home}
        </Button>
      </div>
      {connected && appName !== undefined ? (
        <>
          <p className="st-note">{D.restart(appName)}</p>
          <p className="st-note">
            {D.then} {D.example(appName)}
          </p>
        </>
      ) : null}
    </section>
  );
}

export interface InviteStepProps {
  /** U4's invite panel, once it exists; until then a link to where invites are made. */
  readonly panel?: ReactNode;
  /** Where invites are made today (People). */
  readonly inviteHref: string;
  /** Done: the link made here stays and waits on Home, copied or not (REL051-B2). */
  readonly onHome: () => void;
  /** Skip for now: no invite (the page ends a link that never left the screen). Default: onHome. */
  readonly onSkip?: () => void;
  /** FILES-ONB-1: back to the step before (Files, or Connected in Connect another AI app). */
  readonly onBack?: () => void;
  /**
   * SEC-INVITE-CAPS UX: a link is on screen. Before that the panel's Create invite is the one
   * primary action and only "Skip for now" leaves; "Done, go to Home" (primary) comes with the link.
   * Without a panel (the link to People) Done is always there.
   */
  readonly linkMade?: boolean;
}

/** A3, the last step (optional): invite someone; "Skip for now" and "Done, go to Home". */
export function InviteStep({
  panel,
  inviteHref,
  onHome,
  onSkip = onHome,
  onBack,
  linkMade = false,
}: InviteStepProps): ReactElement {
  const done = panel === undefined || linkMade;
  const title = useTitleFocus<HTMLHeadingElement>();
  return (
    <section className="st-screen st-w-600" aria-labelledby="st-h">
      {onBack === undefined ? null : <BackButton onBack={onBack} label={F.back} />}
      <div className="st-intro">
        <h1 id="st-h" ref={title} tabIndex={-1} className="st-title-2">
          {I.title}
        </h1>
        <p className="st-lead">{I.body}</p>
      </div>
      {panel ?? (
        <div className="al-reveal st-delay-1">
          <ButtonLink
            variant="primary"
            size="lg"
            icon="user-plus"
            className="al-press"
            href={inviteHref}
          >
            {I.create}
          </ButtonLink>
        </div>
      )}
      <div className="st-row st-end">
        <Button variant="ghost" size="lg" onClick={onSkip}>
          {I.skip}
        </Button>
        {done ? (
          <Button
            variant={panel === undefined ? 'secondary' : 'primary'}
            size="lg"
            onClick={onHome}
          >
            {I.done}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/**
 * FILES-ONB-1 (D-152; 08 §1 "Connect step"; 11 §5.7): the one-line files card above the one
 * gesture, in the style of the agent card. `folder` is shown as text (home as `~`, Windows with
 * backslashes); "Change" only notes the wish: the Files step opens its folder choice after the
 * connect, and nothing changes before the gesture.
 */
export function SendFolderCard({
  folder,
  onChange,
  chosen = false,
}: {
  readonly folder: string;
  readonly onChange?: () => void;
  /** The wish was already noted (kept while the steps change). */
  readonly chosen?: boolean;
}): ReactElement {
  const [pressed, setPressed] = useState(chosen);
  return (
    <div data-send-folder-card>
      <Card rows label={C.filesLabel}>
        <SettingRow
          icon={<Icon name="folder" size={20} />}
          title={C.filesLabel}
          description={<span className="al-text-code">{folder}</span>}
          {...(onChange === undefined
            ? {}
            : {
                control: (
                  <Button
                    size="sm"
                    aria-label={C.filesChangeLabel}
                    aria-pressed={pressed}
                    onClick={() => {
                      setPressed(true);
                      onChange();
                    }}
                  >
                    {C.filesChange}
                  </Button>
                ),
              })}
        >
          {pressed ? (
            <span className="al-text-caption al-muted" data-change-later>
              {C.filesChangeLater}
            </span>
          ) : null}
        </SettingRow>
      </Card>
    </div>
  );
}
