// RET-4 (D-148; 08 §1 "Free up space"; 11 §5): Settings > Storage's Free up space. Filters by
// person, by age and "Files only"; Review asks the server what that removes (counts and sizes, the
// delete sheet with its fixed lines) before anything is deleted. The people list is the Messages
// read (names as core shows them, text only, I-5). RET-7: opened from a link (agentlink_tidy gives
// one), it fills the filters only; Review, presence and Undo stay the owner's (IR-RET-67-1 Low 3).
import { Banner, Button, Card } from '@4thtech-io/ui';
import { useEffect, useState, type ReactElement } from 'react';
import type { ApiClient } from '../../api/client.js';
import { parseConversations, type Conversation } from '../messages/api.js';
import type { DeleteTarget } from '../history/api.js';
import { DeleteSheet } from '../history/delete-sheet.js';
import { HISTORY_STRINGS as H } from '../history/strings.js';
import { SelectRow, SwitchRow } from './rows.js';

const AGES: readonly (readonly [string, string])[] = [
  ['', H.anyAge],
  ['30', H.days30],
  ['90', H.days90],
  ['365', H.days365],
];

/** RET-7: the filter of an agentlink_tidy proposal, from the page link (parseTidyProposal). */
export interface TidyProposal {
  readonly contact?: string;
  readonly olderThanDays: 30 | 90 | 365;
  readonly include: 'files' | 'both';
}

const TIDY_KEYS: ReadonlySet<string> = new Set(['tidy', 'days', 'contact']);
const CONTACT_ID = /^0x[0-9a-f]{40}$/;

/**
 * RET-7: `?tidy=files|both&days=30|90|365[&contact=0x…]`, each key once and nothing else; anything
 * else is no proposal (the page then opens as usual). It only fills the filters: the server plans,
 * and the owner confirms with presence (RET-4).
 */
export function parseTidyProposal(search: string): TidyProposal | undefined {
  let query: URLSearchParams;
  try {
    query = new URLSearchParams(search);
  } catch {
    return undefined;
  }
  const keys = [...query.keys()];
  if (keys.length === 0 || keys.some((k) => !TIDY_KEYS.has(k))) return undefined;
  if (new Set(keys).size !== keys.length) return undefined;
  const tidy = query.get('tidy');
  const days = query.get('days');
  const contact = query.get('contact');
  if (tidy !== 'files' && tidy !== 'both') return undefined;
  if (days !== '30' && days !== '90' && days !== '365') return undefined;
  if (contact !== null && !CONTACT_ID.test(contact)) return undefined;
  return {
    ...(contact === null ? {} : { contact }),
    olderThanDays: Number(days) as 30 | 90 | 365,
    include: tidy,
  };
}

export function FreeUpSpace({
  api,
  fetch: givenFetch,
  token,
  onApplied,
  proposal,
}: {
  readonly api: ApiClient;
  readonly fetch?: typeof fetch | undefined;
  readonly token?: string | undefined;
  readonly onApplied: () => void;
  /** RET-7: the AI's proposal from the page link: the filters filled and the sheet open. */
  readonly proposal?: TidyProposal | undefined;
}): ReactElement {
  const [people, setPeople] = useState<readonly Conversation[]>([]);
  const [person, setPerson] = useState(proposal?.contact ?? '');
  const [age, setAge] = useState(proposal === undefined ? '' : String(proposal.olderThanDays));
  const [filesOnly, setFilesOnly] = useState(proposal?.include === 'files');
  // IR-RET-67-1 Low 3: a link only fills the filters; the owner presses Review.
  const [review, setReview] = useState<{ target: DeleteTarget; filesOnly: boolean } | undefined>(
    undefined,
  );
  const [suggested, setSuggested] = useState(proposal !== undefined);

  useEffect(() => {
    let live = true;
    void api.get('/api/ui/messages').then(
      (res) => {
        if (!live || res.kind !== 'ok') return;
        setPeople(parseConversations(res.data) ?? []);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [api]);

  const start = (): void => {
    const target: DeleteTarget = {
      ...(person === '' ? {} : { contact: person }),
      ...(age === '' ? {} : { olderThanDays: Number(age) }),
    };
    setReview({ target, filesOnly });
  };
  // "Everyone, any age" would be everything: Review needs a person or an age.
  const canReview = person !== '' || age !== '';
  const chosenName = people.find((p) => p.contactId === person)?.name;

  return (
    <Card title={H.freeTitle} rows>
      <div className="sto-extra">
        <p className="al-text-body-sm al-muted">{H.freeLead}</p>
        {suggested ? (
          <Banner tone="info" compact>
            {H.fromLink} {H.fromLinkNext}
          </Banner>
        ) : null}
      </div>
      <SelectRow
        title={H.person}
        value={person}
        onChange={(v) => {
          setPerson(v);
          setReview(undefined);
        }}
      >
        <option value="">{H.everyone}</option>
        {people.map((p) => (
          <option key={p.contactId} value={p.contactId}>
            {p.name}
          </option>
        ))}
      </SelectRow>
      <SelectRow
        title={H.olderThan}
        value={age}
        onChange={(v) => {
          setAge(v);
          setReview(undefined);
        }}
      >
        {AGES.map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </SelectRow>
      <SwitchRow
        title={H.filesOnly}
        checked={filesOnly}
        onChange={(on) => {
          setFilesOnly(on);
          setReview(undefined);
        }}
      />
      <div className="sto-extra">
        <div>
          <Button variant="secondary" disabled={!canReview} onClick={start}>
            {H.review}
          </Button>
        </div>
        {review === undefined ? null : (
          <DeleteSheet
            name={chosenName}
            target={review.target}
            include={review.filesOnly ? 'files' : 'both'}
            {...(givenFetch === undefined ? {} : { fetch: givenFetch })}
            {...(token === undefined ? {} : { token })}
            onClose={() => {
              setReview(undefined);
              setSuggested(false);
            }}
            onApplied={onApplied}
          />
        )}
      </div>
    </Card>
  );
}
