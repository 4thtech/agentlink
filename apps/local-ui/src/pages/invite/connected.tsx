// W4-PEOPLE-INVITE: the "Connected ✓" moment, on both sides (prototype v23 A7; 04 §3.6.1).
// Two letters meet and a check pops (U0 al-pop; a fade only under reduced motion), "You and {name}
// are connected", and "Say hello to {name}" (a prompt to copy for your AI). The 12 digits (12
// digits in 0.4.6) is not shown by default (UX 2026-11-12 S-1): an optional check says in one line
// what it is for, and only then is the code read from this app's server for the new contact. It
// exists only once the pairing completed. "Numbers don't match?" says what to do next in plain
// words; nothing is signed here.
// Marking the code as checked stays on the person (People), behind Touch ID.
//
// BETA-060-W2-PEOPLE: one calm screen with its own header (the title, and Done), the new contact's
// name once with its "Not checked yet" label, and one next step: Say hello. Renaming and the Contact
// check are quiet actions under it that open their own section. It replaces the People list while
// it shows; it is never drawn on top of it.
// UX1113-N1 (run1113b B §3): naming is optional. The contact's own name shows once, plainly, with
// its identity chip ("Not checked yet": the Contact check, the only "check" here); the hello prompt
// stays generic. "Use your own name for them" opens the field with one "Save with Touch ID" (one
// gesture, the same signed `contact.rename`); the Contact check link comes last, then Done.
import { Banner, Button, Card, ContactName, CopyPrompt, PageHeader } from '@4thtech-io/ui';
import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { createApiClient, type ApiClient } from '../../api/client.js';
import { contactPath, parseCode } from '../contacts/data.js';
import { createOwnerClient, type OwnerClient } from '../contacts/owner.js';
import type { Gesture } from '../contacts/presence-button.js';
import type { Platform } from '../first-run/strings.js';
import type { NativeStatus } from '../../presence/native-api.js';
import { showingConnected } from './connected-shown.js';
import { CheckMark } from './icons.js';
import { NameContact } from './name-contact.js';
import { INVITE_STRINGS as S, codeLabel, connectedWith, helloPrompt, letterOf } from './strings.js';
import './invite.css';

export interface ConnectedMomentProps {
  /** The new contact's name (name-rule output), rendered as text. */
  readonly name: string;
  /** Your own name, for the first letter (optional). */
  readonly me?: string;
  /** The new contact's ref, for the 12 digits. */
  readonly contactRef?: string;
  readonly api?: ApiClient;
  /** The name came from the other side, not from your own alias: it is never our heading or prompt. */
  readonly selfDeclared?: boolean;
  /** For naming the contact (tests); the page's own owner client by default. */
  readonly owner?: OwnerClient;
  readonly onDone?: () => void;
  /** Seams (tests): the passkey gesture, the platform, native status, user agent, check delay. */
  readonly gesture?: Gesture;
  readonly platform?: Platform;
  readonly nativeStatus?: () => Promise<NativeStatus>;
  readonly userAgent?: string;
  readonly checkDelayMs?: number;
}

type Code =
  | { readonly kind: 'loading' }
  | { readonly kind: 'none' }
  | { readonly kind: 'ok'; readonly code: string };

export function ConnectedMoment({
  name,
  me = '',
  contactRef,
  api: givenApi,
  onDone,
  selfDeclared = true,
  owner: givenOwner,
  gesture,
  platform,
  nativeStatus,
  userAgent,
  checkDelayMs,
}: ConnectedMomentProps): ReactElement {
  const [api] = useState<ApiClient>(() => givenApi ?? createApiClient());
  const [owner] = useState<OwnerClient>(() => givenOwner ?? createOwnerClient());
  const [naming, setNaming] = useState(false);
  const [code, setCode] = useState<Code>(
    contactRef === undefined ? { kind: 'none' } : { kind: 'loading' },
  );
  const [mismatch, setMismatch] = useState(false);
  const [checking, setChecking] = useState(false);
  // The alias the owner confirmed (null while the name is only the contact's own, I-5).
  const [named, setNamed] = useState<string | null>(null);
  const shown = selfDeclared ? named : name;
  const who = shown ?? S.thisContact;
  const digitsId = useId();
  const digitsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (checking) digitsRef.current?.focus();
  }, [checking]);

  useEffect(() => {
    if (!checking) return undefined;
    if (contactRef === undefined) {
      setCode({ kind: 'none' });
      return undefined;
    }
    let live = true;
    setCode({ kind: 'loading' });
    let path: string;
    try {
      path = contactPath(contactRef, 'safety-code');
    } catch {
      setCode({ kind: 'none' });
      return undefined;
    }
    void api.get(path).then(
      (res) => {
        if (!live) return;
        const answer = res.kind === 'ok' ? parseCode(res.data) : ({ kind: 'unavailable' } as const);
        setCode(answer.kind === 'ok' ? { kind: 'ok', code: answer.code } : { kind: 'none' });
      },
      () => {
        if (live) setCode({ kind: 'none' });
      },
    );
    return () => {
      live = false;
    };
  }, [api, contactRef, checking]);

  // While this screen shows, the shell's toast does not repeat it (for this contact only).
  useEffect(
    () => (contactRef === undefined ? undefined : showingConnected(contactRef)),
    [contactRef],
  );

  // The owner may give their own name only while the shown name is the contact's own.
  const canName = selfDeclared && named === null && contactRef !== undefined;
  const quietRef = useRef<HTMLDivElement>(null);
  // IR-UX1113-N1-1 #8: the focused Save button goes away on success, so focus moves to "Saved.".
  const savedRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (named !== null) savedRef.current?.focus();
  }, [named]);
  const closeNaming = (): void => {
    setNaming(false);
    // Focus goes back to the link that opened the field (after it is drawn again).
    setTimeout(() => quietRef.current?.querySelector('button')?.focus(), 0);
  };
  const groups = code.kind === 'ok' ? code.code.split(' ') : [];
  const heading = shown === null ? S.connectedGeneric : connectedWith(shown);
  return (
    <section className="inv-connected al-reveal" aria-label={heading}>
      <PageHeader
        title={heading}
        actions={
          <Button className="al-press" onClick={onDone}>
            {S.done}
          </Button>
        }
      />
      <div className="inv-moment-who">
        <div className="inv-pair" aria-hidden="true">
          {/* The two letters meet (U0 al-slide-in; the right one mirrored so it comes from the right),
              then the check pops (al-pop). Reduced motion: the kit's switch, no movement. */}
          <span className="inv-meet al-slide-in">
            <span className="inv-avatar inv-avatar--me">{letterOf(me)}</span>
          </span>
          <span className="inv-meet inv-from-right">
            <span className="inv-meet al-slide-in">
              <span className="inv-avatar inv-avatar--them inv-unflip">{letterOf(name)}</span>
            </span>
          </span>
          <span className="inv-pair-check al-pop">
            <CheckMark />
          </span>
        </div>
        {selfDeclared && named === null ? (
          // The contact's own name, once, as theirs: the label is about who they are (11 §5.2).
          <p className="al-text-body">
            <ContactName name={name} label="selfdeclared" showLabel />
          </p>
        ) : selfDeclared && named !== null ? (
          <p className="al-text-body-sm al-muted" role="status" tabIndex={-1} ref={savedRef}>
            {S.saved}
          </p>
        ) : null}
      </div>
      <CopyPrompt
        title={S.sayHello(shown)}
        prompt={helloPrompt(shown)}
        {...(naming || checking ? {} : { size: 'hero' as const })}
      />
      <div className="inv-quiet" ref={quietRef}>
        {canName && !naming ? (
          <div className="inv-quiet-row">
            <Button
              variant="ghost"
              aria-describedby={`${digitsId}-n`}
              onClick={() => setNaming(true)}
            >
              {S.useOwnName}
            </Button>
            <span id={`${digitsId}-n`} className="al-text-body-sm al-muted">
              {S.useOwnNameWhy}
            </span>
          </div>
        ) : null}
        <div className="inv-quiet-row">
          <Button
            variant="ghost"
            aria-expanded={checking}
            aria-controls={digitsId}
            {...(checking ? {} : { 'aria-describedby': `${digitsId}-c` })}
            onClick={() => setChecking((on) => !on)}
          >
            {S.checkCode}
          </Button>
          {/* BETA-060-FINAL: said once. Open, the section below explains the check; its title is
              the button above, so the section has none. */}
          {checking ? null : (
            <span id={`${digitsId}-c`} className="al-text-body-sm al-muted">
              {S.checkWhy(who)}
            </span>
          )}
        </div>
      </div>
      {canName && naming ? (
        <Card label={S.useOwnName} className="al-reveal">
          <NameContact
            contactRef={contactRef}
            chosen={name}
            api={api}
            owner={owner}
            onNamed={(alias) => {
              setNaming(false);
              setNamed(alias);
            }}
            onCancel={closeNaming}
            {...(gesture === undefined ? {} : { gesture })}
            {...(platform === undefined ? {} : { platform })}
            {...(nativeStatus === undefined ? {} : { nativeStatus })}
            {...(userAgent === undefined ? {} : { userAgent })}
            {...(checkDelayMs === undefined ? {} : { checkDelayMs })}
          />
        </Card>
      ) : null}
      {checking ? (
        <Card label={S.safetyCode} className="al-reveal">
          <div
            id={digitsId}
            className="inv-code"
            role="group"
            aria-label={S.safetyCode}
            tabIndex={-1}
            ref={digitsRef}
          >
            <p className="al-text-body-sm">{S.checkPurpose(who)}</p>
            {code.kind === 'ok' ? (
              <p className="inv-code-digits" role="img" aria-label={codeLabel(code.code)}>
                {groups.map((g, i) => (
                  <span key={i}>
                    {i > 0 ? <span className="inv-code-sep"> · </span> : null}
                    {g}
                  </span>
                ))}
              </p>
            ) : (
              <p className="al-text-body-sm al-muted" role="status">
                {code.kind === 'loading' ? S.codeLoading : S.codeLater}
              </p>
            )}
            {mismatch ? null : (
              <div>
                <Button variant="ghost" onClick={() => setMismatch(true)}>
                  {S.dontMatch}
                </Button>
              </div>
            )}
          </div>
        </Card>
      ) : null}
      {/* Outside the card: closing the check never hides the warning. */}
      {mismatch ? <Banner tone="warning">{S.mismatch(who)}</Banner> : null}
    </section>
  );
}
