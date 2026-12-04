// Proof detail (PROOF-LIST-DETAIL; audit P5; design Proof-detail, PD-2, B-8; 11 §5, §6.12; I-5).
//
// Opens from a row of the proofs list. Shows what was proven in fixed words (never inbound text or
// a file name), with whom, the receipts timeline, what the proof does and does not prove, and a
// link back to the conversation. "Check proof" asks the node to verify the stored proof here on
// this computer; "Save proof file" asks it to write the proof file to AgentLink/Proofs. Neither
// sends the document key: that choice (with an approval) is a later part of B-8, so this page
// offers no way to include it. Only fixed words come back; nothing from the server is shown as text.
import { Button, Icon, PageNotice, ProofBadge, Surface } from '@4thtech-io/ui';
import { useState, type ReactElement } from 'react';
import type { ApiClient } from '../../api/client.js';
import {
  checkPath,
  conversationHref,
  parseCheck,
  parseSave,
  savePath,
  type ProofRow,
} from './data.js';
import {
  COST_WORDS,
  NOTE_WORDS,
  PROOFS_STRINGS as S,
  RECEIPT_WORDS,
  contactWords,
  noReceiptsWords,
  whatLabel,
} from './strings.js';

const TIME = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

function Moment({ seconds }: { seconds: number }): ReactElement {
  const date = new Date(seconds * 1000);
  return (
    <time className="al-text-code" dateTime={date.toISOString()}>
      {TIME.format(date)}
    </time>
  );
}

/** The receipts of a row as words: "Delivered · Opened · Accepted", or why there are none. */
export function receiptsLine(row: ProofRow): string {
  const words = (row.receipts ?? []).map((r) => RECEIPT_WORDS[r.kind]);
  if (words.length > 0) return words.join(' · ');
  return row.receiptNote === undefined ? '' : NOTE_WORDS[row.receiptNote];
}

type Outcome =
  | { readonly kind: 'idle' }
  | { readonly kind: 'working' }
  | { readonly kind: 'done'; readonly line: string }
  | { readonly kind: 'failed'; readonly line: string };

export interface ProofDetailProps {
  readonly row: ProofRow;
  readonly api: ApiClient;
  readonly onBack: () => void;
}

export function ProofDetail({ row, api, onBack }: ProofDetailProps): ReactElement {
  const [check, setCheck] = useState<Outcome>({ kind: 'idle' });
  const [save, setSave] = useState<Outcome>({ kind: 'idle' });
  const name = contactWords(row.contact);
  const agreement = row.kind === 'agreement';
  const title = whatLabel(row.kind, row.direction, name, row.version);
  const receipts = row.receipts ?? [];

  const runCheck = (): void => {
    if (row.id === undefined) return;
    setCheck({ kind: 'working' });
    void api.post(checkPath(row.id)).then((res) => {
      const result = res.kind === 'ok' ? parseCheck(res.data) : undefined;
      setCheck(
        result === 'valid'
          ? { kind: 'done', line: S.checkValid }
          : result === 'record_only'
            ? { kind: 'done', line: S.checkRecordOnly }
            : result === 'invalid'
              ? { kind: 'failed', line: S.checkInvalid }
              : { kind: 'failed', line: S.checkFailed },
      );
    });
  };
  const runSave = (): void => {
    if (row.id === undefined) return;
    setSave({ kind: 'working' });
    void api.post(savePath(row.id)).then((res) => {
      setSave(
        res.kind === 'ok' && parseSave(res.data)
          ? { kind: 'done', line: S.saved }
          : { kind: 'failed', line: S.saveFailed },
      );
    });
  };

  return (
    <section className="pf-detail" aria-label={title}>
      <nav className="pf-crumbs al-text-body-sm" aria-label={S.back}>
        <button type="button" className="pf-crumb-back" onClick={onBack}>
          {S.back}
        </button>
        <span aria-hidden="true"> / </span>
        <span aria-current="page">{title}</span>
      </nav>
      <Surface as="div" level={2} className="pf-stamp">
        <div>
          <h2 className="al-text-title-1">{title}</h2>
          <p className="al-text-body-sm al-muted">
            <Moment seconds={row.createdAt} />
            {name === undefined || agreement ? null : ` · ${name}`}
          </p>
          {row.contact?.selfDeclared === true ? (
            <p className="al-text-body-sm al-muted pf-unchecked">{S.notCheckedYet}</p>
          ) : null}
          {agreement && name !== undefined ? (
            <p className="al-text-body-sm al-muted pf-parties">{`You · ${name}`}</p>
          ) : null}
        </div>
        <ProofBadge state={row.state} />
      </Surface>
      <div className="pf-detail-grid">
        <Surface as="section" level={2} aria-label={S.receiptsHeading}>
          <h3 className="al-text-label al-muted">{S.receiptsHeading}</h3>
          {receipts.length === 0 ? (
            <p className="al-text-body-sm al-muted">
              {row.receiptNote === undefined ? noReceiptsWords(name) : NOTE_WORDS[row.receiptNote]}
            </p>
          ) : (
            <ol className="pf-timeline">
              {receipts.map((r) => (
                <li key={r.kind}>
                  <Icon name="check" size={16} />
                  <span>{RECEIPT_WORDS[r.kind]}</span>
                  {r.at === undefined ? null : <Moment seconds={r.at} />}
                </li>
              ))}
            </ol>
          )}
          {row.cost === undefined ? null : (
            <p className="al-text-body-sm al-muted">{COST_WORDS[row.cost]}</p>
          )}
        </Surface>
        <Surface as="section" level={2} aria-label={S.provesHeading}>
          <h3 className="al-text-label al-muted">{S.provesHeading}</h3>
          <p className="al-text-body">{agreement ? S.agreementProves : S.proves}</p>
          <h3 className="al-text-label al-muted">{S.doesntHeading}</h3>
          <p className="al-text-body-sm al-muted">{agreement ? S.agreementDoesnt : S.doesnt}</p>
        </Surface>
      </div>
      <div className="pf-actions">
        <Button
          size="sm"
          variant="secondary"
          disabled={row.id === undefined || check.kind === 'working'}
          onClick={runCheck}
        >
          {check.kind === 'working' ? S.checking : S.checkProof}
        </Button>
        <Button
          size="sm"
          disabled={row.id === undefined || save.kind === 'working'}
          onClick={runSave}
        >
          {save.kind === 'working' ? S.saving : S.saveProof}
        </Button>
        {row.contact?.id === undefined ? null : (
          <a className="al-link pf-link" href={conversationHref(row.contact.id)}>
            {S.openConversation}
          </a>
        )}
      </div>
      <p className="al-text-caption al-muted">{S.exportLine}</p>
      {check.kind === 'done' || check.kind === 'failed' ? (
        <PageNotice tone={check.kind === 'done' ? 'success' : 'warning'} title={check.line} />
      ) : null}
      {save.kind === 'done' || save.kind === 'failed' ? (
        <PageNotice tone={save.kind === 'done' ? 'success' : 'warning'} title={save.line} />
      ) : null}
    </section>
  );
}
