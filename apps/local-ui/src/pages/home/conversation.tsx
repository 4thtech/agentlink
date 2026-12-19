// W4-HOME: one person's conversation, opened in place under their row (prototype v23 A4/A10; W4 UX
// v2 "Conversation"; ux-inventory §9 item 1). Both directions, oldest first:
//
// - what your AI sent: its words, and a plain delivery word: Sent / Waiting to send (shown pending,
//   U0's optimistic style, until the relay takes it) / Not delivered, with what to do next;
// - what their AI sent: ONLY inside the untrusted container (I-5), never in a heading, a button or
//   a status line;
// - Copy text on every message; earlier messages page in with the cursor ("Load earlier messages").
//
// ATT-APP-ATTACH: with `attach`, the owner can attach light text files (Attach, or drop them on the
// conversation) and send them to this person (attach-composer.tsx); a removed connection has none.
//
// Under the hood adds each message's ID, exact time, size, sending agent, delivery receipt and
// proof. Reading here sends GETs only and never marks anything read for the AI.
import {
  AgentIcon,
  Banner,
  Button,
  CopyButton,
  Icon,
  SkeletonLine,
  UntrustedContent,
} from '@4thtech-io/ui';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { sizeText } from '../files/io.js';
import {
  oldestFirst,
  type MessageItem,
  type MessagePage,
  type MessagesApi,
} from '../messages/api.js';
import { AttachComposer, type AttachProps } from './attach-composer.js';
import { MessageFiles, type FilesContext } from './file-reader.js';
import { mergeThread } from './people-api.js';
import { receiptWord, receivedAgainWord, relaysWord, sentWord } from './delivery-word.js';
import { HOME_STRINGS as S, fmt } from './people-strings.js';
import { HISTORY_STRINGS as H } from '../history/strings.js';
import { termsLine, termsStateWord, type TermsEvent } from './terms-trail.js';
import { AskButton, AskStatus, ComposerAsk, OwnAsk, type AgreeContext } from './agree-ask.js';
import { AgreeCard } from './agree-card.js';
import { askLive, statementFits } from './agree-state.js';
import { AGREE_STRINGS as AG } from './agree-strings.js';
import { MessageProof } from './ask-badge.js';
import { AddProofAction, type AddProofContext } from './add-proof.js';

/** AGREE-UI-CARD (04 §3.4 "Caps"): a contact's open asks shown with Confirm, oldest first. */
export const ASKS_SHOWN = 5;

const SHORT = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});
const EXACT = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

/** "14:02" today, "29 Oct, 18:20" before. */
export function shortTime(at: number, now = Date.now()): string {
  const d = new Date(at * 1000);
  const today = new Date(now);
  return d.toDateString() === today.toDateString() ? SHORT.format(d) : DAY.format(d);
}

export const exactTime = (at: number): string => EXACT.format(new Date(at * 1000));

interface Box {
  readonly items: readonly MessageItem[];
  /** The cursor of the next older page; undefined when there is none. */
  readonly next?: string;
  /** An older page was read: the first page's own cursor no longer applies. */
  readonly paged: boolean;
}

type Thread =
  | { readonly state: 'loading' }
  | { readonly state: 'failed' }
  | { readonly state: 'ready'; readonly inbox: Box; readonly sent: Box };

/** Newest first, one copy per ID: the fresh first page wins over what was there. */
function mergeNewest(fresh: readonly MessageItem[], kept: readonly MessageItem[]): MessageItem[] {
  const ids = new Set(fresh.map((m) => m.id));
  return [...fresh, ...kept.filter((m) => !ids.has(m.id))].sort((a, b) => oldestFirst(b, a));
}

function refreshBox(prev: Box | undefined, page: MessagePage): Box {
  if (prev === undefined || !prev.paged) {
    return {
      items: page.items,
      ...(page.next === undefined ? {} : { next: page.next }),
      paged: false,
    };
  }
  return { ...prev, items: mergeNewest(page.items, prev.items) };
}

function olderBox(prev: Box, page: MessagePage): Box {
  return {
    items: mergeNewest(prev.items, page.items),
    ...(page.next === undefined ? {} : { next: page.next }),
    paged: true,
  };
}

/** The messages both ways, read again on every `tick`; earlier pages stay. */
export function useThread(
  api: MessagesApi,
  contactId: string,
  tick: number,
): { thread: Thread; loadEarlier: () => Promise<void> } {
  const [thread, setThread] = useState<Thread>({ state: 'loading' });
  const current = useRef<Thread>(thread);
  current.current = thread;
  useEffect(() => {
    let live = true;
    void (async () => {
      const [inbox, sent] = await Promise.all([
        api.messages(contactId, 'in'),
        api.messages(contactId, 'out'),
      ]);
      if (!live) return;
      if (!inbox.ok || !sent.ok) {
        setThread((prev) => (prev.state === 'ready' ? prev : { state: 'failed' }));
        return;
      }
      setThread((prev) => ({
        state: 'ready',
        inbox: refreshBox(prev.state === 'ready' ? prev.inbox : undefined, inbox.value),
        sent: refreshBox(prev.state === 'ready' ? prev.sent : undefined, sent.value),
      }));
    })();
    return () => {
      live = false;
    };
  }, [api, contactId, tick]);

  const loadEarlier = useCallback(async (): Promise<void> => {
    const t = current.current;
    if (t.state !== 'ready') return;
    const [inbox, sent] = await Promise.all([
      t.inbox.next === undefined ? undefined : api.messages(contactId, 'in', t.inbox.next),
      t.sent.next === undefined ? undefined : api.messages(contactId, 'out', t.sent.next),
    ]);
    setThread((prev) => {
      if (prev.state !== 'ready') return prev;
      return {
        state: 'ready',
        inbox: inbox?.ok === true ? olderBox(prev.inbox, inbox.value) : prev.inbox,
        sent: sent?.ok === true ? olderBox(prev.sent, sent.value) : prev.sent,
      };
    });
  }, [api, contactId]);

  return { thread, loadEarlier };
}

/** The delivery word of a message your AI sent (delivery-word.ts, SEC-RECEIPTS-DEFAULT). */
function Delivery({
  item,
  name,
  removed = false,
}: {
  readonly item: MessageItem;
  /** The contact's name as shown outside the untrusted block (the owner's alias or restricted). */
  readonly name: string;
  /** W6-FLOW-FIXES: the connection is gone, so "send it again" is no advice. */
  readonly removed?: boolean;
}): ReactElement | null {
  const status = item.status;
  if (status === 'sent') {
    return (
      <span className="hm-dl hm-f is-sent al-pop">
        <Icon name="check" size={13} />
        <span>{sentWord(item, name)}</span>
      </span>
    );
  }
  if (status === 'queued') {
    return (
      <span className="hm-dl hm-f is-waiting">
        <Icon name="clock" size={13} />
        <span>{S.waitingToSend}</span>
      </span>
    );
  }
  if (status === 'not_delivered') {
    return (
      <>
        <span className="hm-dl hm-f is-failed">
          <Icon name="triangle-alert" size={13} />
          <span>{S.notDelivered}</span>
        </span>
        {removed ? null : <span className="hm-dl-hint">{S.notDeliveredRetry}</span>}
      </>
    );
  }
  return null;
}

/**
 * RESTORE-TRACES (D-156): a quiet label under a message from them that arrived again after a
 * restore, in the delivery word's style (message meta); nothing for anything else.
 */
function ReceivedAgain({
  item,
  out,
}: {
  readonly item: MessageItem;
  readonly out: boolean;
}): ReactElement | null {
  const word = receivedAgainWord(item, out);
  if (word === undefined) return null;
  return (
    <span className="hm-dl hm-f is-again">
      <Icon name="refresh-cw" size={13} />
      <span>{word}</span>
    </span>
  );
}

function CopyText({ text }: { readonly text: string }): ReactElement {
  return (
    <CopyButton
      text={text}
      label={S.copy}
      copiedLabel={S.copied}
      failedLabel={S.copyFailed}
      ariaLabel={S.copyLabel}
      className="hm-copy"
    />
  );
}

/** PROOF-ADD-OWN-b: only your own, delivered-to-the-network messages without a proof. */
const ownProofable = (item: MessageItem, out: boolean): boolean =>
  out && item.status === 'sent' && !item.proof;

function Details({
  item,
  out,
  agent,
  name,
}: {
  readonly item: MessageItem;
  readonly out: boolean;
  readonly agent: string;
  readonly name: string;
}): ReactElement {
  const receipt = !out ? S.receiptTheirs : receiptWord(item, name);
  const relays = out ? relaysWord(item) : undefined;
  return (
    <p className="hm-msg-meta al-text-caption al-reveal">
      <span>
        {S.msgId} <span className="hm-v al-text-code">{item.id}</span>
      </span>
      <span>{exactTime(item.at)}</span>
      <span>{sizeText(item.size)}</span>
      <span>
        {S.msgBy} <span className="hm-v">{out ? agent : fmt(S.theirAgent, { name })}</span>
      </span>
      <span>
        {S.receipt} <span className="hm-v">{receipt}</span>
      </span>
      {relays === undefined ? null : <span>{relays}</span>}
      <span>
        {S.proof}{' '}
        <span className={item.proof ? 'hm-v is-proof' : 'hm-v'}>
          {item.proof ? S.proofYes : S.proofNo}
        </span>
      </span>
    </p>
  );
}

/** The time from which every box with more pages is loaded (newest first, so its last item). */
export function coveredFrom(boxes: readonly Box[]): number {
  let from = -Infinity;
  for (const b of boxes) {
    const oldest = b.items[b.items.length - 1];
    if (b.next !== undefined && oldest !== undefined) from = Math.max(from, oldest.at);
  }
  return from;
}

export function Conversation({
  name,
  agent,
  app,
  pro,
  thread,
  loadEarlier,
  removed = false,
  idSeed,
  files,
  terms = [],
  onDelete,
  attach,
  agree,
  addProof: addProofProp,
  selecting = false,
  onSelecting,
  asking = false,
  onAsking,
}: {
  /** RET-4: Select mode, started from the person's ⋯ menu (BETA-060-DESIGN). */
  readonly selecting?: boolean;
  readonly onSelecting?: ((on: boolean) => void) | undefined;
  /** D-160: the sheet for new words to confirm is open (from the button below or the ⋯ menu). */
  readonly asking?: boolean;
  readonly onAsking?: ((on: boolean) => void) | undefined;
  /** PROOF-ADD-OWN-b: "Add proof" on your own sent messages (absent, or removed: none). */
  readonly addProof?: AddProofContext | undefined;
  /**
   * AGREE-UI-ASK / AGREE-UI-CARD (D-160): Ask to confirm, Confirm, Decline, Change and Withdraw
   * (absent, or a removed connection: the states show, the actions don't).
   */
  readonly agree?: AgreeContext | undefined;
  /** RET-4: Select mode; Delete hands the chosen message IDs to the delete sheet. */
  readonly onDelete?: ((ids: readonly string[]) => void) | undefined;
  /**
   * ATT-APP-ATTACH: attach files and send them yourself (absent, or a removed connection: none).
   */
  readonly attach?: AttachProps | undefined;
  /** B9: the terms decided with this person, shown inline by time. */
  readonly terms?: readonly TermsEvent[];
  /** The person's name, as the name rule shows it (text only). */
  readonly name: string;
  /** The open agent's label (your AI). */
  readonly agent: string;
  /** The AI app that uses the open ID: the conversation says "You (Claude Code)". */
  readonly app?: string | undefined;
  readonly pro: boolean;
  readonly thread: Thread;
  readonly loadEarlier: () => Promise<void>;
  /** W6-FLOW-FIXES: the other side removed this connection (contact status `revoked`). */
  readonly removed?: boolean;
  /** W7-ID-X1: with more than one ID, the open ID's colour seed: a header names it. */
  readonly idSeed?: string | undefined;
  /** REL051-A34: each message's files as chips, and the reader (absent: no chips). */
  readonly files?: FilesContext | undefined;
}): ReactElement {
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState<ReadonlySet<string>>(() => new Set());
  const addProof = useMemo<AddProofContext | undefined>(
    () =>
      addProofProp === undefined
        ? undefined
        : {
            ...addProofProp,
            recording,
            markRecording: (id: string) => setRecording((prev) => new Set(prev).add(id)),
          },
    [addProofProp, recording],
  );
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string): void =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The menu that started it is closed: go on at the first box.
    if (selecting) list.current?.querySelector<HTMLElement>('.hs-pick')?.focus();
    else setPicked(new Set());
  }, [selecting]);
  const stopSelecting = (): void => onSelecting?.(false);
  if (thread.state === 'loading') {
    return (
      <div className="hm-thread hm-c" role="status" aria-busy="true">
        <span className="al-visually-hidden">{S.loadingConversation}</span>
        <SkeletonLine width={40} size="caption" />
        <SkeletonLine width={70} size="pill" />
        <SkeletonLine width={55} size="pill" />
      </div>
    );
  }
  if (thread.state === 'failed') {
    return <Banner tone="warning">{S.conversationUnavailable}</Banner>;
  }
  // IR-W4-HOME-1: each box pages on its own, so show only the stretch both cover: nothing older
  // than the oldest loaded message of a box that still has older ones (else that box's side of the
  // stretch would be missing). Load earlier moves the line back.
  const cutoff = coveredFrom([thread.inbox, thread.sent]);
  const items = mergeThread(thread.inbox.items, thread.sent.items, true).filter(
    // REL051-A34: a message with only a file shows too, as its file chip.
    ({ item }) =>
      (item.text !== '' ||
        item.ask !== undefined ||
        (files !== undefined && item.files.length > 0)) &&
      item.at >= cutoff,
  );
  const actions = removed ? undefined : agree;
  // D-160: one live ask per source message: your words that already wait or agreed offer no second.
  const asked = new Set(
    items
      .filter(({ item, out }) => out && item.ask !== undefined && askLive(item.ask))
      .map(({ item }) => item.ask?.untrusted?.statement ?? item.text),
  );
  // 04 §3.4 "Caps": their open asks beyond the first 5 are listed without Confirm.
  const openAsks = items
    .filter(
      ({ item, out }) => !out && item.ask?.side === 'confirmer' && item.ask.state === 'waiting',
    )
    .map(({ item }) => item.id);
  const capped = new Set(openAsks.slice(ASKS_SHOWN));
  const firstCapped = openAsks[ASKS_SHOWN];
  const timeline = [
    ...items.map((row) => ({ at: row.item.at, row, event: undefined })),
    ...terms
      .filter((e) => e.at >= cutoff)
      .map((event) => ({ at: event.at, row: undefined, event })),
  ].sort((a, b) => a.at - b.at);
  const offersAsk = ({ item, out }: (typeof items)[number]): boolean =>
    out &&
    actions !== undefined &&
    !(item.ask?.side === 'asker') &&
    item.status === 'sent' &&
    statementFits(item.text) &&
    !asked.has(item.text);
  const more = thread.inbox.next !== undefined || thread.sent.next !== undefined;
  const ours = app === undefined || app === '' ? S.yourAgent : fmt(S.yourAi, { name: app });
  const composer = attach !== undefined && !removed;
  const body = (
    <div ref={list} className="hm-thread hm-c">
      {idSeed === undefined || agent === '' ? null : (
        <p className="hm-thread-id hm-f al-text-caption al-muted" data-thread-id="">
          <AgentIcon label={agent} seed={idSeed} />
          <span>{agent}</span>
        </p>
      )}
      {onDelete === undefined || timeline.length === 0 || !selecting ? null : (
        <div className="hs-select-bar">
          <Button
            variant="danger"
            size="sm"
            disabled={picked.size === 0}
            onClick={() => {
              const ids = items.map(({ item }) => item.id).filter((id) => picked.has(id));
              stopSelecting();
              onDelete(ids);
            }}
          >
            {H.deleteSelected(picked.size)}
          </Button>
          <Button variant="ghost" size="sm" onClick={stopSelecting}>
            {H.cancel}
          </Button>
        </div>
      )}
      {more ? (
        <Button
          variant="ghost"
          size="sm"
          icon="clock"
          className="hm-earlier"
          disabled={loading}
          onClick={() => {
            setLoading(true);
            void loadEarlier().finally(() => setLoading(false));
          }}
        >
          {S.loadEarlier}
        </Button>
      ) : null}
      {timeline.length === 0 ? (
        <p className="al-text-body-sm al-muted">{fmt(S.noMessages, { name })}</p>
      ) : (
        <ol className="hm-msgs hm-c">
          {timeline.map(({ at, row, event }) => {
            if (event !== undefined) {
              return (
                <li
                  key={`t-${String(at)}-${event.kind}`}
                  className="hm-msg hm-c hm-terms"
                  data-terms={event.state}
                >
                  <span className="hm-msg-who">
                    {S.termsKicker} · {shortTime(at)}
                  </span>
                  <p className="hm-terms-line hm-f al-text-body-sm">
                    <Icon name="file" size={13} />
                    <span>{termsLine(event, name)}</span>
                    <span className="hm-terms-state al-text-label">
                      {termsStateWord(event.state)}
                    </span>
                  </p>
                  {pro ? (
                    <p className="hm-msg-meta al-text-caption al-reveal">
                      <span>{exactTime(at)}</span>
                      <span>{event.kind}</span>
                    </p>
                  ) : null}
                </li>
              );
            }
            const { item, out } = row;
            const theirAsk = !out && item.ask?.side === 'confirmer' ? item.ask : undefined;
            const myAsk = out && item.ask?.side === 'asker' ? item.ask : undefined;
            if (theirAsk !== undefined) {
              return (
                <li
                  key={`i-${item.id}`}
                  id={`msg-${item.id}`}
                  data-msg-id={item.id}
                  className="hm-msg hm-c is-in hm-ask"
                >
                  <span className="hm-msg-who">
                    {fmt(S.theirAi, { name })} · {shortTime(item.at)}
                  </span>
                  {item.id === firstCapped ? (
                    <p className="al-text-body-sm al-muted">
                      {AG.more(openAsks.length - ASKS_SHOWN, name)}
                    </p>
                  ) : null}
                  <AgreeCard
                    envelopeId={item.id}
                    ask={theirAsk}
                    name={name}
                    agree={actions}
                    capped={capped.has(item.id)}
                  />
                </li>
              );
            }
            const canAsk = offersAsk(row);
            return (
              <li
                key={`${out ? 'o' : 'i'}-${item.id}`}
                id={`msg-${item.id}`}
                data-msg-id={item.id}
                // UI-REFRESH-k: what another party wrote never moves in; your AI's words may.
                className={out ? 'hm-msg hm-c is-out al-reveal' : 'hm-msg hm-c is-in'}
              >
                {selecting ? (
                  <input
                    type="checkbox"
                    className="hs-pick"
                    aria-label={H.selectMessage}
                    checked={picked.has(item.id)}
                    onChange={() => toggle(item.id)}
                  />
                ) : null}
                {/* Who and when, with what you can do with the message beside it (quiet: people.css). */}
                <div className="hm-msg-head hm-msg-actions hm-f">
                  <span className="hm-msg-who">
                    {out ? ours : fmt(S.theirAi, { name })} · {shortTime(item.at)}
                  </span>
                  {item.text === '' ? null : <CopyText text={item.text} />}
                  {removed ||
                  addProof === undefined ||
                  myAsk !== undefined ||
                  !ownProofable(item, out) ? null : (
                    <AddProofAction envelopeId={item.id} name={name} ctx={addProof} />
                  )}
                  {canAsk && actions !== undefined ? (
                    <AskButton messageId={item.id} name={name} agree={actions} />
                  ) : null}
                </div>
                {out ? (
                  <>
                    {item.text === '' ? null : (
                      <div
                        className="hm-bubble al-optimistic"
                        data-state={item.status === 'queued' ? 'pending' : 'confirmed'}
                      >
                        {item.text}
                      </div>
                    )}
                    {/* A standalone ask (no message text): its stored statement once. In the
                        own-words frame "Your ask" only when you typed it in the app; an ask your
                        AI prepared (even one you approved) keeps the untrusted frame (I-5). */}
                    {item.text === '' && myAsk?.untrusted?.statement !== undefined ? (
                      myAsk.preparedBy === 'you' ? (
                        <OwnAsk statement={myAsk.untrusted.statement} />
                      ) : (
                        <UntrustedContent yourAi>{myAsk.untrusted.statement}</UntrustedContent>
                      )
                    ) : null}
                  </>
                ) : (
                  <>
                    {item.text === '' ? null : (
                      <UntrustedContent from={name} kind="message">
                        {item.text}
                      </UntrustedContent>
                    )}
                  </>
                )}
                {files === undefined ? null : (
                  <MessageFiles item={item} out={out} person={name} agent={agent} files={files} />
                )}
                <div className="hm-msg-state hm-f">
                  {out ? <Delivery item={item} name={name} removed={removed} /> : null}
                  <ReceivedAgain item={item} out={out} />
                  {item.proof && myAsk === undefined ? <MessageProof /> : null}
                </div>
                {myAsk === undefined ? null : (
                  <AskStatus
                    envelopeId={item.id}
                    ask={myAsk}
                    name={name}
                    text={item.text}
                    agree={actions}
                  />
                )}
                {pro ? <Details item={item} out={out} agent={agent} name={name} /> : null}
              </li>
            );
          })}
        </ol>
      )}
      {actions === undefined ? null : (
        <ComposerAsk
          name={name}
          agree={actions}
          open={asking}
          button={!items.some(offersAsk)}
          onOpen={() => onAsking?.(true)}
          onClose={() => onAsking?.(false)}
        />
      )}
      <p className="hm-note al-text-caption">
        {composer ? S.attachHint : S.replyHint} {fmt(S.encrypted, { name })}
      </p>
    </div>
  );
  if (!composer || attach === undefined) return body;
  return (
    <AttachComposer {...attach} name={name}>
      {body}
    </AttachComposer>
  );
}

export type { Thread };
