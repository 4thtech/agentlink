// Settings › Backup & restore (design-1112 §6.2 to §6.4; WP-R4; D-147). One recovery kit covers every
// ID. The status card is read from the server's kit record (GET /api/ui/backup), so it is true in
// every browser; where the record is unreadable the page says so in plain words and never invents a
// state. The kit is saved right here, behind Touch ID or the master code (export-kit.tsx). Restore is
// the wizard of WP-R3 (/restore/*); these rows only link to it.
import {
  Button,
  ButtonLink,
  Card,
  Icon,
  InlineError,
  Link,
  PageHeader,
  SettingRow,
  useHood,
} from '@4thtech-io/ui';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { createApiClient, type ApiClient } from '../../api/client.js';
import { setKitRecordState } from '../../states/index.js';
import { ExportKit, type ExportKitProps } from './export-kit.js';
import { BACKUP_REVEAL_PATH } from './save-checklist.js';
import { UNKNOWN_STATUS, dayOf, parseKitStatus, type KitStatus } from './status.js';
import { BACKUP_STRINGS as S } from './strings.js';
import './backup.css';

export const RESTORE_PATH = '/restore/kit';
export const RESTORE_CHECK_PATH = '/restore/check';
export const RESTORE_MOVE_PATH = '/restore/move';

export type BackupPageProps = Pick<ExportKitProps, 'api' | 'passkey' | 'checkKit' | 'openWindow'>;

function useKitStatus(api: ApiClient): { status: KitStatus | undefined; reload: () => void } {
  const [status, setStatus] = useState<KitStatus | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void api.get(BACKUP_READ).then(
      (r) => {
        if (!live) return;
        const next = r.kind === 'ok' ? parseKitStatus(r.data) : UNKNOWN_STATUS;
        setStatus(next);
        setKitRecordState(next.state === 'unknown' ? undefined : next.state);
      },
      () => live && setStatus(UNKNOWN_STATUS),
    );
    return () => {
      live = false;
    };
  }, [api, tick]);
  return { status, reload: useCallback(() => setTick((t) => t + 1), []) };
}
const BACKUP_READ = '/api/ui/backup';

const Names = ({ list }: { list: readonly string[] }): ReactElement => (
  <>
    {list.map((n, i) => (
      <span key={`${n}-${i}`}>
        {i === 0 ? '' : i === list.length - 1 ? ' and ' : ', '}
        <bdi>
          <strong>{n}</strong>
        </bdi>
      </span>
    ))}
  </>
);

function StatusText({ status }: { status: KitStatus }): ReactElement {
  const date = status.at === undefined ? '' : dayOf(status.at);
  switch (status.state) {
    case 'backed_up':
      return (
        <>
          <h2 className="al-text-title-3">{S.upToDateTitle}</h2>
          <p className="al-text-body">
            {`Saved ${date}.`}
            {status.covers.length > 0 ? (
              <>
                {' Covers '}
                <Names list={status.covers} />.
              </>
            ) : null}
          </p>
        </>
      );
    case 'out_of_date': {
      return (
        <>
          <h2 className="al-text-title-3">{S.staleTitle}</h2>
          <p className="al-text-body">
            {`Saved ${date}.`}
            {status.covers.length > 0 ? (
              <>
                {' It covers '}
                <Names list={status.covers} />.
              </>
            ) : null}
            {status.missingIds.length > 0 || status.missingPeople > 0 ? (
              <>
                {' Not in it yet: '}
                {status.missingIds.length > 0 ? <Names list={status.missingIds} /> : null}
                {status.missingIds.length > 0 && status.missingPeople > 0 ? ' and ' : ''}
                {status.missingPeople > 0 ? S.peopleJoined(status.missingPeople) : ''}.
              </>
            ) : null}
          </p>
        </>
      );
    }
    case 'unfinished':
      return (
        <>
          <h2 className="al-text-title-3">{S.unfinishedTitle}</h2>
          <p className="al-text-body">
            {`Saved ${date}. `}
            {S.unfinishedLine}
          </p>
        </>
      );
    case 'none':
      return (
        <>
          <h2 className="al-text-title-3">{S.noneTitle}</h2>
          <p className="al-text-body">{S.noneLine}</p>
        </>
      );
    default:
      return (
        <>
          <h2 className="al-text-title-3">{S.unknownTitle}</h2>
          <p className="al-text-body">{S.unknownLine}</p>
        </>
      );
  }
}

/** What a kit brings back, and what to set up again: two plain lists side by side, no boxes. */
function Kept({
  title,
  icon,
  items,
}: {
  readonly title: string;
  readonly icon: 'check' | 'arrow-right';
  readonly items: readonly string[];
}): ReactElement {
  return (
    <section className="bk-list" aria-label={title}>
      <h2 className="al-group-title al-text-label">{title}</h2>
      <ul className="al-text-body">
        {items.map((t) => (
          <li key={t}>
            <Icon name={icon} size={16} className={icon === 'check' ? 'bk-yes' : 'bk-next'} />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Where the desktop app's native Touch ID switch (NativeSettings) is mounted at desktop integration.
 * Empty in the browser. Do not render anything here from this page.
 */
export function NativeSettingsSlot(): ReactElement {
  return (
    <div className="bk-native-slot" data-native-slot="touch-id" aria-label={S.touchSlotLabel} />
  );
}

export function BackupPage({ api: given, ...rest }: BackupPageProps): ReactElement {
  const [api] = useState<ApiClient>(() => given ?? createApiClient());
  const { status, reload } = useKitStatus(api);
  const hood = useHood();
  const [shown, setShown] = useState<string | undefined>(undefined);
  const state = status?.state ?? 'unknown';
  const hasKit = state === 'backed_up' || state === 'out_of_date' || state === 'unfinished';
  const tone = state === 'backed_up' ? 'good' : 'warn';

  const reveal = (): void => {
    setShown(undefined);
    void api.post(BACKUP_REVEAL_PATH).then(
      (r) => {
        if (r.kind !== 'ok') setShown(S.showFailed);
      },
      () => setShown(S.showFailed),
    );
  };

  return (
    <div className="bk-page">
      <PageHeader title={S.title} lead={S.lead} />

      <Card label={S.title} className="bk-kit">
        <div
          className={`bk-status is-${tone}`}
          data-kit-state={status === undefined ? 'loading' : state}
        >
          <Icon
            name={state === 'backed_up' ? 'check' : 'triangle-alert'}
            size={20}
            className="bk-status-ic"
          />
          <div className="bk-status-text" aria-live="polite">
            {status === undefined ? (
              <p className="al-text-body al-muted">{S.loading}</p>
            ) : (
              <StatusText status={status} />
            )}
          </div>
          {status === undefined ? null : (
            <ExportKit
              {...rest}
              api={api}
              known={status.export === 'unknown' ? undefined : status.export}
              hasKit={hasKit}
              onSaved={reload}
              onDone={reload}
            />
          )}
        </div>
      </Card>

      <Card title={S.partsTitle} rows>
        <SettingRow
          title={S.colFileTitle}
          description={S.colFileBody}
          icon={<Icon name="file" size={20} />}
          {...(hasKit
            ? {
                control: (
                  <Button size="sm" onClick={reveal}>
                    {S.showInFinder}
                  </Button>
                ),
              }
            : {})}
        >
          {hood ? (
            <span className="bk-facts al-text-caption al-muted" data-hood-facts>
              {S.hoodFormat} <span className="al-text-code">{S.hoodFormatValue}</span>
            </span>
          ) : null}
          {shown === undefined ? null : <InlineError>{shown}</InlineError>}
        </SettingRow>
        <SettingRow
          title={S.colCodeTitle}
          description={
            <>
              {S.colCodeBody} <strong>{S.neverToAi}</strong>
            </>
          }
          icon={<Icon name="key-round" size={20} />}
        />
        <SettingRow
          title={S.colBackTitle}
          description={S.colBackBody}
          icon={<Icon name="life-buoy" size={20} />}
          control={
            <ButtonLink size="sm" href={RESTORE_CHECK_PATH}>
              {S.checkLink}
            </ButtonLink>
          }
        />
      </Card>

      <Card title={S.restoreGroupTitle} rows>
        <SettingRow
          title={S.restoreTitle}
          description={S.restoreBody}
          icon={<Icon name="download" size={20} />}
          control={
            <ButtonLink size="sm" href={RESTORE_PATH}>
              {S.restoreAction}
            </ButtonLink>
          }
        />
        <SettingRow
          title={S.moveTitle}
          description={
            <>
              {S.moveBody} <Link href={RESTORE_MOVE_PATH}>{S.moveAction}</Link>
            </>
          }
          icon={<Icon name="hard-drive" size={20} />}
        />
      </Card>

      <details className="bk-more">
        <summary className="al-text-body">{S.moreTitle}</summary>
        <div className="bk-lists">
          <Kept title={S.comesBackTitle} icon="check" items={S.comesBack} />
          <Kept title={S.againTitle} icon="arrow-right" items={S.again} />
        </div>
      </details>

      <p className="al-text-body-sm al-muted">{S.footnote}</p>
      <NativeSettingsSlot />
    </div>
  );
}
