// Proof detail (PROOF-LIST-DETAIL; audit P5; design Proof-detail, PD-2, B-8; 11 §5, §6.12; I-5).
//
// Opens from a row of the proofs list. Shows what was proven in fixed words (never inbound text or
// a file name), with whom, the receipts timeline, what the proof does and does not prove, and a
// link back to the conversation. "Check proof" asks the node to verify the stored proof here on
// this computer; "Save proof file" asks it to write the proof file to AgentLink/Proofs. Neither
// sends the document key: that choice (with an approval) is a later part of B-8, so this page
// offers no way to include it. Only fixed words come back; nothing from the server is shown as text.
import {
  Banner,
  Button,
  ButtonLink,
  Card,
  Icon,
  PageHeader,
  ProofBadge,
  SettingRow,
} from '@4thtech-io/ui';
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
  return <time dateTime={date.toISOString()}>{TIME.format(date)}</time>;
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
    <section className="pf-page" aria-label={title}>
      <Button variant="ghost" size="sm" icon="chevron-right" className="pf-back" onClick={onBack}>
        {S.back}
      </Button>
      <PageHeader
        title={title}
        lead={
          <>
            <Moment seconds={row.createdAt} />
            {name === undefined ? null : (
              <span className="pf-parties">{` · ${agreement ? `You · ${name}` : name}`}</span>
            )}
            {row.contact?.selfDeclared === true ? (
              <>
                {' · '}
                <span className="pf-unchecked">{S.notCheckedYet}</span>
              </>
            ) : null}
            {row.cost === undefined ? null : ` · ${COST_WORDS[row.cost]}`}
          </>
        }
        actions={<ProofBadge state={row.state} />}
      />
      <Card title={S.receiptsHeading} rows={receipts.length > 0}>
        {receipts.length === 0 ? (
          <p className="al-text-body al-muted">
            {row.receiptNote === undefined ? noReceiptsWords(name) : NOTE_WORDS[row.receiptNote]}
          </p>
        ) : (
          <ol className="pf-timeline al-text-body">
            {receipts.map((r) => (
              <li key={r.kind}>
                <Icon name="check" size={16} />
                <span>{RECEIPT_WORDS[r.kind]}</span>
                {r.at === undefined ? null : <Moment seconds={r.at} />}
              </li>
            ))}
          </ol>
        )}
      </Card>
      <Card label={S.provesHeading} rows>
        <SettingRow
          icon={<Icon name="check" size={20} />}
          title={S.provesHeading}
          description={agreement ? S.agreementProves : S.proves}
        />
        <SettingRow
          icon={<Icon name="info" size={20} />}
          title={S.doesntHeading}
          description={agreement ? S.agreementDoesnt : S.doesnt}
        />
      </Card>
      <div className="pf-end">
        <div className="pf-actions">
          <Button disabled={row.id === undefined || check.kind === 'working'} onClick={runCheck}>
            {check.kind === 'working' ? S.checking : S.checkProof}
          </Button>
          <Button disabled={row.id === undefined || save.kind === 'working'} onClick={runSave}>
            {save.kind === 'working' ? S.saving : S.saveProof}
          </Button>
          {row.contact?.id === undefined ? null : (
            <ButtonLink href={conversationHref(row.contact.id)}>{S.openConversation}</ButtonLink>
          )}
        </div>
        <Said outcome={check} />
        <Said outcome={save} />
        <p className="al-text-body-sm al-muted">{S.exportLine}</p>
      </div>
    </section>
  );
}

/** What a button's work came to, next to the buttons. */
function Said({ outcome }: { readonly outcome: Outcome }): ReactElement | null {
  if (outcome.kind !== 'done' && outcome.kind !== 'failed') return null;
  return (
    <Banner tone={outcome.kind === 'done' ? 'success' : 'warning'} compact>
      {outcome.line}
    </Banner>
  );
}
