// W4-PEOPLE-INVITE: the invite panel (prototype v23 A3 and A5; D-139 short invites; 11 §5; I-7).
// Get started step 4 and the Invite screen both use it.
//
// - SEC-INVITE-CAPS (owner decision 18 Nov 2026): the link is made when the owner confirms Create
//   invite with their presence (Touch ID, Windows Hello, passkey or master code), once per invite
//   (a short link on the encrypted drop; the server falls back to a long one when the drop is down,
//   and the panel says so in plain words). The name and the long link are chosen before that. It exists only as the text of
//   the link box, as the text of Email's `mailto:` address and, Under the hood, as the QR code's
//   drawing: never the title, the address, a log or an error. Everything goes to this same-origin
//   server only; a `mailto:` link is opened by the computer's mail app, not by us.
// - The optional name is only for your list (the invite's local label). A name added before the
//   link went anywhere makes a fresh link with that name and cancels the unnamed one; once the link
//   was copied, emailed, shared or shown as a QR code, the name is fixed.
// - REL051-B2 (owner test, 13 Nov; replaces "a link that never left the screen is cancelled when
//   the panel goes"): leaving keeps the link, copied or not. REL051-R2C (R2-UI-05): an unnamed
//   link that went nowhere is reused by the next visit, so looking never piles up waiting invites. It waits under Home and People, where
//   Copy link and Show link get it again (the app keeps it, sealed) and Cancel invite ends it. Only
//   Get started's "Skip for now" (`discard`) ends a link that never left the screen.
// - Copy (✓ moment), Email (a real `mailto:` link with our share text; a click does not count as
//   sent, since nothing tells us a mail app opened), Copy invite message (the whole share text, the
//   dependable way when there is no mail app), Share (only where the browser has a share sheet).
// - Under the hood: the invite's facts, a long link instead (D-139 fallback, nothing stored on the
//   service) and the QR code.
import {
  Button,
  COPIED_MS,
  Card,
  InlineError,
  PageNotice,
  SkeletonLine,
  Switch,
  useHood,
} from '@4thtech-io/ui';
import { useCallback, useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { CONTACTS_CHANGED } from '../../api/contact-changes.js';
import { createAgentsApi, type AgentsApi } from '../agents/api.js';
import { InviteNameGate } from '../agents/name-update.js';
import { createInviteApi, type CreatedInvite, type InviteApi } from '../contacts/invite-api.js';
import { createOwnerClient, type OwnerClient, type PresenceProof } from '../contacts/owner.js';
import { PresenceButton } from '../contacts/presence-button.js';
import { CONTACTS_STRINGS as CS } from '../contacts/strings.js';
import { QrCode } from '../proofs/qr.js';
import { CheckMark, CopyMark, MailIcon, ShareIcon } from './icons.js';
import { INVITE_STRINGS as S, linkLabel, mailtoOf, usedLine, worksFor } from './strings.js';
import {
  clearUnsentInvites,
  forgetScreenInvite,
  rememberScreenInvite,
  screenInvite,
} from './unsent-invites.js';
import './invite.css';

const DAY_MS = 86_400_000;
const MAX_NAME = 32;

export interface InvitePanelProps {
  /** For tests; the page's own same-origin clients by default. */
  readonly invites?: InviteApi;
  /** A link was made (the pending list can read again). */
  readonly onCreated?: () => void;
  /** Whether a link is on screen that has not gone anywhere yet. */
  readonly onUnsent?: (unsent: boolean) => void;
  /**
   * SEC-INVITE-CAPS UX: whether a link is on screen (made with the owner's presence, or this tab's
   * kept one). Until then the page offers only its way out, not "Done".
   */
  readonly onLink?: (shown: boolean) => void;
  /**
   * REL051-B2: set to true just before the panel goes when the owner chose not to invite ("Skip for
   * now" in Get started): a link that never left the screen is then cancelled. Otherwise it stays.
   */
  readonly discard?: { readonly current: boolean };
  /** WP-1: the IDs and owner clients of the name update asked before an invite (tests). */
  readonly agents?: AgentsApi;
  readonly owner?: OwnerClient;
  readonly now?: () => number;
}

interface Made {
  readonly invite: CreatedInvite;
  /** This invite's public ID, from its own create answer (never looked up in a list). */
  readonly id: string;
  /** The name the link was made for ('' for none). */
  readonly label: string;
  /** A long link was asked for (Under the hood), not a fallback. */
  readonly askedLong: boolean;
}

/** SEC-INVITE-CAPS: `confirm` waits for the owner's Create invite (presence). */
type Phase = 'confirm' | 'making' | 'ready' | 'error';

/** BETA-060-BUGS: how often an open panel asks whether its link still works. */
const LINK_POLL_MS = 5_000;

/** What the panel says once its link stopped working (the link itself is dropped). */
interface Ended {
  readonly line: string | undefined;
  readonly sentence: string;
}

/** True when the browser has a share sheet that takes this text. */
function canShareText(text: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return true;
  try {
    return navigator.canShare({ text });
  } catch {
    return false;
  }
}

function isAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as Error).name === 'AbortError';
}

/** RFC 3339 to the minute, UTC: the exact expiry Under the hood. */
const exact = (ms: number): string =>
  `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export function InvitePanel({
  invites: givenInvites,
  onCreated,
  onUnsent,
  onLink,
  discard,
  now = () => Date.now(),
  agents: givenAgents,
  owner: givenOwner,
}: InvitePanelProps): ReactElement {
  const [invites] = useState<InviteApi>(() => givenInvites ?? createInviteApi());
  const [agents] = useState<AgentsApi>(() => givenAgents ?? createAgentsApi());
  const [owner] = useState<OwnerClient>(() => givenOwner ?? createOwnerClient());
  // WP-1 (R-2; D-141): the card still carries an older name: ask for the update before a link.
  const [nameGate, setNameGate] = useState<
    | {
        readonly cardName: string;
        readonly label: string;
        readonly name: string;
        readonly long: boolean;
      }
    | undefined
  >(undefined);
  const hood = useHood();
  const nameId = useId();
  const hintId = `${nameId}-hint`;
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>('making');
  // SEC-INVITE-CAPS: chosen before Create (each invite is one presence).
  const [wantLong, setWantLong] = useState(false);
  const [useOldName, setUseOldName] = useState(false);
  const [made, setMade] = useState<Made | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [ended, setEnded] = useState<Ended | undefined>(undefined);
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [copiedMessage, setCopiedMessage] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [shareFailed, setShareFailed] = useState(false);
  const [qr, setQr] = useState(false);
  const [announce, setAnnounce] = useState('');

  // The latest values for the leave-time cancel and for stale answers.
  const madeRef = useRef<Made | undefined>(undefined);
  const sharedRef = useRef(false);
  // An Email click: the mail app may hide the page; the invite stays pending (not shown as sent).
  const keptRef = useRef(false);
  const run = useRef(0);
  useEffect(() => {
    onUnsent?.(made !== undefined && !shared && !keptRef.current);
  }, [made, shared, onUnsent]);
  const live = useRef(true);
  madeRef.current = made;
  sharedRef.current = shared || keptRef.current;

  // REL051-UF3 (R1-UI-04): the link being made right now and the name it is for, so a Copy pressed
  // while the name is being saved copies that link, not nothing (the field's blur used to disable
  // Copy between the mouse press and the click, and the click was lost).
  const pendingRef = useRef<
    { readonly label: string; readonly promise: Promise<Made | undefined> } | undefined
  >(undefined);
  const makeNow = useCallback(
    async (
      label: string,
      long: boolean,
      oldName: boolean,
      proof: PresenceProof,
    ): Promise<Made | undefined> => {
      const mine = (run.current += 1);
      const previous = madeRef.current;
      setPhase('making');
      setError(undefined);
      setNameError(undefined);
      setNameGate(undefined);
      const outcome = await invites.create(
        label === '' ? undefined : label,
        long || oldName
          ? { ...(long ? { long } : {}), ...(oldName ? { oldName } : {}) }
          : undefined,
        proof,
      );
      if (outcome.kind !== 'ok') {
        if (mine !== run.current || !live.current) return undefined;
        if (outcome.kind === 'name_update') {
          setNameGate({ cardName: outcome.cardName, label: outcome.label, name: label, long });
          setPhase(previous === undefined ? 'error' : 'ready');
          return undefined;
        }
        if (outcome.kind === 'invalid_name') {
          setNameError(S.nameInvalid);
          setPhase(previous === undefined ? 'error' : 'ready');
          if (previous === undefined) setError(S.cantCreate);
          return undefined;
        }
        // SEC-INVITE-CAPS: a refused or missing presence made nothing; Create stays.
        if (
          outcome.kind === 'presence_rejected' ||
          outcome.kind === 'presence_required' ||
          outcome.kind === 'busy' ||
          outcome.kind === 'wait'
        ) {
          setPhase(previous === undefined ? 'confirm' : 'ready');
          setError(
            outcome.kind === 'presence_rejected'
              ? proof.kind === 'code'
                ? CS.presenceRejected
                : CS.sensorRefused
              : outcome.kind === 'presence_required'
                ? CS.presenceRequired
                : CS.busy,
          );
          return undefined;
        }
        setPhase(previous === undefined ? 'error' : 'ready');
        setError(
          outcome.kind === 'not_set_up'
            ? S.notSetUp
            : outcome.kind === 'session_expired'
              ? S.sessionExpired
              : S.cantCreate,
        );
        return undefined;
      }
      // IR-W4-PEOPLE-INVITE-1 (M): the ID comes only from this create's own answer, so the panel can
      // never cancel another invite (one sent earlier, or one the AI app made meanwhile).
      const id = outcome.invite.inviteId;
      const next: Made = { invite: outcome.invite, id, label, askedLong: long };
      if (mine !== run.current || !live.current) {
        // A newer link (or leaving) won: this one never reached the screen.
        void invites.cancel(id);
        return undefined;
      }
      madeRef.current = next;
      // IR-REL051-B2-1 (4): a reload shows this invite again instead of making another.
      rememberScreenInvite(id, label);
      setMade(next);
      setPhase('ready');
      onCreated?.();
      // The one it replaces never left the screen: it goes.
      if (previous !== undefined && !sharedRef.current) void invites.cancel(previous.id);
      return next;
    },
    [invites, onCreated],
  );
  const make = useCallback(
    (
      label: string,
      long: boolean,
      oldName: boolean,
      proof: PresenceProof,
    ): Promise<Made | undefined> => {
      const promise = makeNow(label, long, oldName, proof);
      const entry = { label, promise };
      pendingRef.current = entry;
      const done = (): void => {
        if (pendingRef.current === entry) pendingRef.current = undefined;
      };
      promise.then(done, done);
      return promise;
    },
    [makeNow],
  );

  useEffect(() => {
    live.current = true;
    // REL051-B2: an older build kept unsent invite IDs in this tab to cancel them later; those
    // invites now wait under Home and People instead, so the key is only cleared.
    clearUnsentInvites();
    // IR-REL051-B2-1 (4): this tab's screen made an invite before the reload: show it again, while
    // it is still open (the link route answers only an open invite); otherwise make one.
    const kept = screenInvite();
    // SEC-INVITE-CAPS: no link is made without the owner: show Create invite (and, WP-1, ask for the
    // name update first while the card still carries an older name).
    const confirm = async (): Promise<void> => {
      if (!live.current || madeRef.current !== undefined) return;
      setPhase('confirm');
      try {
        const name = await agents.cardName();
        if (live.current && name.kind === 'differs') {
          setNameGate({ cardName: name.cardName, label: '', name: '', long: false });
        }
      } catch {
        // A read that fails never blocks an invite.
      }
    };
    const reuse = async (): Promise<void> => {
      if (kept === undefined || invites.link === undefined) {
        await confirm();
        return;
      }
      const out = await invites.link(kept.id);
      if (!live.current) return;
      if (out.kind !== 'ok' || madeRef.current !== undefined) {
        forgetScreenInvite();
        if (madeRef.current === undefined) await confirm();
        return;
      }
      const next: Made = {
        invite: {
          inviteUrl: out.inviteUrl,
          shareText: out.shareText,
          expiresAt: out.expiresAt,
          format: out.format,
          inviteId: kept.id,
        },
        id: kept.id,
        label: kept.label,
        askedLong: false,
      };
      madeRef.current = next;
      setName(kept.label);
      setMade(next);
      setPhase('ready');
    };
    void reuse();
    return () => {
      live.current = false;
      // The link stays (Home and People can copy it again), unless the owner chose not to invite.
      const last = madeRef.current;
      const discarded = discard?.current === true && last !== undefined && !sharedRef.current;
      if (discarded) void invites.cancel(last.id);
      // REL051-R2C (R2-UI-05): an unnamed invite that never went anywhere is the one draft: the next
      // visit shows it again instead of leaving another nameless waiting invite. One that went out or
      // has a name is done here: the next visit is a new invite.
      const draft = !discarded && last !== undefined && !sharedRef.current && last.label === '';
      if (!draft) forgetScreenInvite();
    };
    // Made once per panel.
  }, []);

  useEffect(() => {
    if (copied !== 'copied') return undefined;
    const t = setTimeout(() => setCopied('idle'), COPIED_MS);
    return () => clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    if (copiedMessage !== 'copied') return undefined;
    const t = setTimeout(() => setCopiedMessage('idle'), COPIED_MS * 2);
    return () => clearTimeout(t);
  }, [copiedMessage]);

  useEffect(() => {
    onLink?.(made !== undefined);
  }, [made]);

  // BETA-060-BUGS: one link = one connection. While the panel is open it asks this app whether its
  // link still works (a contacts event, the tab coming back, every few seconds, and before each
  // copy, share or email). It reads the list of open invites, never the link itself. Once the link was used, cancelled or ran out, it leaves the page: the box, the QR code,
  // Copy, Email and Share. Any other answer (the app is busy or offline) changes nothing.
  const stillOpen = useCallback(async (): Promise<boolean> => {
    const current = madeRef.current;
    if (current === undefined) return false;
    if (invites.listed === undefined) return true;
    const out = await invites.listed().catch(() => undefined);
    if (out === undefined || out.open.some((o) => o.inviteId === current.id)) return true;
    if (madeRef.current !== current) return false;
    madeRef.current = undefined;
    sharedRef.current = false;
    forgetScreenInvite();
    if (!live.current) return false;
    setMade(undefined);
    setQr(false);
    const used = out.used.find((u) => u.inviteId === current.id);
    setEnded(
      used === undefined
        ? { line: undefined, sentence: S.linkEnded }
        : { line: usedLine(used.name, used.usedAt), sentence: S.usedOnce },
    );
    setAnnounce(S.linkEnded);
    return false;
  }, [invites]);
  useEffect(() => {
    if (made === undefined || invites.listed === undefined) return undefined;
    const ask = (): void => {
      if (!document.hidden) void stillOpen();
    };
    const timer = setInterval(ask, LINK_POLL_MS);
    window.addEventListener(CONTACTS_CHANGED, ask);
    window.addEventListener('focus', ask);
    return () => {
      clearInterval(timer);
      window.removeEventListener(CONTACTS_CHANGED, ask);
      window.removeEventListener('focus', ask);
    };
  }, [made, invites, stillOpen]);
  const makeAnother = (): void => {
    setEnded(undefined);
    setShared(false);
    keptRef.current = false;
    setCopied('idle');
    setCopiedMessage('idle');
    setError(undefined);
    setPhase('confirm');
  };

  const markShared = (): void => {
    sharedRef.current = true;
    setShared(true);
  };

  // IR-1 low (a): any copy whose selection holds the link counts as sent (the box, a triple-click,
  // a selection that spans the page), so leaving never cancels a link that went out.
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onCopy = (): void => {
      const url = madeRef.current?.invite.inviteUrl;
      const selection = document.getSelection();
      if (url === undefined || selection === null || selection.rangeCount === 0) return;
      const box = boxRef.current;
      let inBox = false;
      for (let i = 0; i < selection.rangeCount && box !== null; i += 1) {
        const range = selection.getRangeAt(i);
        if (box.contains(range.commonAncestorContainer) || range.intersectsNode(box)) inBox = true;
      }
      if (inBox || selection.toString().includes(url.slice(-12))) {
        sharedRef.current = true;
        setShared(true);
      }
    };
    document.addEventListener('copy', onCopy);
    return () => document.removeEventListener('copy', onCopy);
  }, []);

  /** SEC-INVITE-CAPS: the name is chosen before Create; once the link is made it is fixed. */
  const commitName = (): void => undefined;

  /**
   * REL051-UF3 (R1-UI-04): the link a Copy, Email or Share click sends. A name typed and not saved
   * yet (the click came before or during the field's blur) is saved first, so what goes out is the
   * link for that name; a link being made is waited for. Undefined when making it failed (the panel
   * then says why).
   */
  const finalInvite = (): CreatedInvite | Promise<CreatedInvite | undefined> | undefined => {
    const current = madeRef.current;
    const pending = pendingRef.current;
    // BETA-060-BUGS: asked first, so a link used a moment ago is never copied, shared or emailed.
    if (pending === undefined && current !== undefined && invites.listed !== undefined) {
      return stillOpen().then((open) => (open ? current.invite : undefined));
    }
    // SEC-INVITE-CAPS: one presence makes one link; a pending one is waited for, nothing new is made.
    if (pending !== undefined) {
      return pending.promise.then((m) => m?.invite ?? madeRef.current?.invite);
    }
    return current?.invite;
  };

  /**
   * Puts the text on the clipboard. While the link is still being made, a ClipboardItem holding a
   * promise keeps the click's user gesture (Safari needs that); without one it writes once made.
   * 'none' when there was no link to copy (the panel already says why), 'failed' when refused.
   */
  const writeClip = (
    text: string | Promise<string | undefined>,
  ): Promise<'copied' | 'failed' | 'none'> => {
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (clip === undefined) return Promise.resolve('failed');
    if (typeof text === 'string') {
      return clip.writeText(text).then(
        () => 'copied' as const,
        () => 'failed' as const,
      );
    }
    let none = false;
    const later = text.then((t) => {
      if (t === undefined) none = true;
      return t;
    });
    const Item = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
    const written: Promise<unknown> =
      Item !== undefined && typeof clip.write === 'function'
        ? clip.write([
            new Item({
              'text/plain': later.then((t) => {
                if (t === undefined) throw new Error('no link');
                return new Blob([t], { type: 'text/plain' });
              }),
            }),
          ])
        : later.then((t) => (t === undefined ? undefined : clip.writeText(t)));
    return written.then(
      () => (none ? ('none' as const) : ('copied' as const)),
      () => (none ? ('none' as const) : ('failed' as const)),
    );
  };

  const invite = made?.invite;
  const ready = phase === 'ready' && invite !== undefined;
  // A link is on screen (a fresh one may be on its way for a new name): Copy, Email and Share work.
  const usable = invite !== undefined && phase !== 'error';
  const fellBack = invite !== undefined && invite.format === 'long' && made?.askedLong !== true;
  const days =
    invite === undefined ? 7 : Math.max(1, Math.round((invite.expiresAt - now()) / DAY_MS));

  const copy = (): void => {
    if (madeRef.current === undefined) return;
    const target = finalInvite();
    const text = target instanceof Promise ? target.then((i) => i?.inviteUrl) : target?.inviteUrl;
    if (text === undefined) return;
    void writeClip(text).then((result) => {
      if (!live.current || result === 'none') return;
      if (result === 'failed') {
        setCopied('failed');
        return;
      }
      markShared();
      setCopied('copied');
      setAnnounce(S.copiedAnnounce);
    });
  };
  const keepPending = (): void => {
    keptRef.current = true;
    sharedRef.current = true;
  };
  // The whole invite text (our words around the link), for a mail written by hand or a chat.
  const copyMessage = (): void => {
    if (madeRef.current === undefined) return;
    const target = finalInvite();
    const text = target instanceof Promise ? target.then((i) => i?.shareText) : target?.shareText;
    if (text === undefined) return;
    void writeClip(text).then((result) => {
      if (!live.current || result === 'none') return;
      if (result === 'failed') {
        setCopiedMessage('failed');
        return;
      }
      markShared();
      setCopiedMessage('copied');
      setAnnounce(S.copiedMessageAnnounce);
    });
  };
  const share = (): void => {
    if (madeRef.current === undefined) return;
    setShareFailed(false);
    const send = (target: CreatedInvite | undefined): void => {
      if (target === undefined || !live.current) return;
      void navigator.share({ title: S.shareTitle, text: target.shareText }).then(
        () => markShared(),
        (e: unknown) => {
          if (!isAbort(e)) setShareFailed(true);
        },
      );
    };
    const target = finalInvite();
    if (target instanceof Promise) void target.then(send);
    else send(target);
  };
  // Email: a name not saved yet is saved first, then the mail app opens with that name's link.
  const email = (e: { preventDefault: () => void }): void => {
    const target = finalInvite();
    if (!(target instanceof Promise)) {
      keepPending();
      return;
    }
    e.preventDefault();
    void target.then((next) => {
      if (next === undefined || !live.current) return;
      keepPending();
      window.location.href = mailtoOf(next.shareText);
    });
  };

  const wanted = name.trim();
  const announcer = (
    <p className="al-visually-hidden" role="status" aria-live="polite">
      {announce}
    </p>
  );
  if (ended !== undefined) {
    return (
      <div className="inv-panel">
        <PageNotice
          tone="info"
          title={ended.line ?? ended.sentence}
          actions={
            <Button className="al-press" onClick={makeAnother}>
              {S.makeNew}
            </Button>
          }
        >
          {ended.line === undefined ? undefined : ended.sentence}
        </PageNotice>
        {announcer}
      </div>
    );
  }
  return (
    <div className="inv-panel">
      <div className="inv-one">
        <p className="al-text-body-sm">{S.oneLink}</p>
        <p className="al-text-body-sm al-muted">{S.ownComputer}</p>
      </div>
      <form
        className="inv-name"
        onSubmit={(e) => {
          e.preventDefault();
          commitName();
        }}
      >
        <label htmlFor={nameId} className="inv-name-label al-text-body">
          {S.whoFor} <span className="al-muted">{S.optional}</span>
        </label>
        <div className="al-input-wrap inv-input-wrap">
          <input
            id={nameId}
            type="text"
            className="al-input inv-input"
            name="invite-name"
            autoComplete="off"
            placeholder={S.placeholder}
            maxLength={MAX_NAME}
            value={name}
            readOnly={shared || made !== undefined || phase === 'making'}
            aria-describedby={hintId}
            aria-invalid={nameError === undefined ? undefined : 'true'}
            onChange={(e) => setName(e.currentTarget.value)}
            onBlur={commitName}
          />
        </div>
        <span id={hintId} className="al-text-caption al-muted">
          {nameError ?? S.whoForHint}
        </span>
      </form>

      {nameGate === undefined ? null : (
        <InviteNameGate
          cardName={nameGate.cardName}
          label={nameGate.label}
          agents={agents}
          owner={owner}
          onUpdated={() => setNameGate(undefined)}
          onOldName={() => {
            setUseOldName(true);
            setNameGate(undefined);
          }}
        />
      )}
      {phase === 'confirm' && nameGate === undefined && made === undefined ? (
        <Card label={S.createStatement} className="al-reveal inv-confirm">
          <div className="inv-stack">
            <Switch label={S.createLong} checked={wantLong} onChange={setWantLong} />
            <PresenceButton
              withSensor={S.createWith}
              withCode={S.createWithCode}
              statement={S.createStatement}
              busy={false}
              error={error}
              notUsed={CS.passkeyNotUsed}
              onProof={(proof) => void make(wanted, wantLong, useOldName, proof)}
              owner={owner}
            />
            <p className="al-text-body-sm al-muted inv-create-note" aria-hidden="true">
              {S.createStatement}
            </p>
          </div>
        </Card>
      ) : null}
      {(nameGate !== undefined && made === undefined) || phase === 'confirm' ? null : (
        <Card title={linkLabel(wanted)} className="al-reveal inv-made">
          <div className="inv-stack">
            <div className="inv-row">
              <div
                ref={boxRef}
                className="inv-url"
                // A long link scrolls inside its box: the box takes focus so it can be read by keyboard.
                tabIndex={0}
                role="group"
                aria-label={linkLabel(wanted)}
                data-state={ready ? 'ready' : 'making'}
                aria-busy={ready ? undefined : 'true'}
              >
                {invite !== undefined && phase !== 'making' ? (
                  invite.inviteUrl
                ) : phase === 'error' ? null : (
                  <>
                    <SkeletonLine width={70} />
                    <span className="al-visually-hidden">{S.making}</span>
                  </>
                )}
              </div>
              <Button
                variant="primary"
                className="inv-copy al-press"
                disabled={!usable}
                onClick={copy}
              >
                <span className="inv-btn-in">
                  {copied === 'copied' ? <CheckMark /> : <CopyMark />}
                  {copied === 'copied' ? S.copied : S.copy}
                </span>
              </Button>
            </div>
            <div className="inv-ways">
              {/* A real link: the mail app opens when there is one. Nothing tells us it did, so the
                click is not "sent" (Copy invite message is); it fixes the name and keeps Skip for
                now from cancelling the invite, which then waits until it expires. */}
              {usable ? (
                <a
                  className="al-btn al-btn-secondary al-press inv-email"
                  href={mailtoOf(invite.shareText)}
                  onClick={email}
                >
                  <span className="inv-btn-in">
                    <MailIcon />
                    {S.email}
                  </span>
                </a>
              ) : (
                <Button className="al-press" disabled>
                  <span className="inv-btn-in">
                    <MailIcon />
                    {S.email}
                  </span>
                </Button>
              )}
              <Button className="al-press" disabled={!usable} onClick={copyMessage}>
                <span className="inv-btn-in">
                  {copiedMessage === 'copied' ? <CheckMark /> : <CopyMark />}
                  {S.copyMessage}
                </span>
              </Button>
              {invite !== undefined && canShareText(invite.shareText) ? (
                <Button className="al-press" disabled={!usable} onClick={share}>
                  <span className="inv-btn-in">
                    <ShareIcon />
                    {S.share}
                  </span>
                </Button>
              ) : null}
            </div>
            <p className="al-text-body-sm al-muted inv-note">{worksFor(days)}</p>
            {fellBack ? <p className="al-text-body-sm inv-note">{S.fellBack}</p> : null}
            {copiedMessage === 'copied' ? (
              <p className="al-text-body-sm inv-status" role="status">
                <CheckMark />
                <span>{S.copiedMessage}</span>
              </p>
            ) : null}
            {copied === 'failed' || copiedMessage === 'failed' ? (
              <InlineError>{S.copyFailed}</InlineError>
            ) : null}
            {shareFailed ? <InlineError>{S.shareFailed}</InlineError> : null}
            {error === undefined ? null : (
              <InlineError
                action={
                  <Button size="sm" onClick={() => setPhase('confirm')}>
                    {S.tryAgain}
                  </Button>
                }
              >
                {error}
              </InlineError>
            )}
            {hood && invite !== undefined ? (
              <section className="inv-details al-expand" aria-label={S.details}>
                <h3 className="al-text-label al-muted">{S.details}</h3>
                <dl className="inv-facts al-text-body-sm">
                  <dt>{S.kind}</dt>
                  <dd>{invite.format === 'short' ? S.kindShort : S.kindLong}</dd>
                  <dt>{S.expires}</dt>
                  <dd className="inv-mono">{exact(invite.expiresAt)}</dd>
                </dl>
                <div className="inv-ways">
                  <Button
                    size="sm"
                    aria-expanded={qr}
                    disabled={!ready}
                    onClick={() => {
                      if (!qr) markShared();
                      setQr((on) => !on);
                    }}
                  >
                    {qr ? S.hideQr : S.showQr}
                  </Button>
                </div>
                {qr ? (
                  <figure className="inv-qr al-reveal">
                    <QrCode value={invite.inviteUrl} label={S.qrLabel} className="inv-qr-code" />
                    <figcaption className="al-text-caption al-muted">{S.qrCaption}</figcaption>
                  </figure>
                ) : null}
              </section>
            ) : null}
          </div>
        </Card>
      )}
      {announcer}
    </div>
  );
}
