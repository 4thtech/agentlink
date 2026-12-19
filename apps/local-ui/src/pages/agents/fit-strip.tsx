// WP-I1 (spec §2.1, §4): the "how it fits" strip on My IDs: AI app -> ID -> people. It shows until the
// owner hides it, and always while there is exactly one ID with no people yet. The hiding is a
// preference in this browser (try/catch; no storage means it shows again), not setup state.
import { Banner } from '@4thtech-io/ui';
import { keepInApp } from '../../prefs/app-kept.js';
import { useState, type ReactElement } from 'react';
import type { AgentRow } from './data.js';
import { AGENTS_STRINGS as S } from './strings.js';

export const FIT_STRIP_HIDDEN_KEY = 'agentlink.idsFit.hidden';

function hiddenHere(): boolean {
  try {
    return localStorage.getItem(FIT_STRIP_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

/** Always shown while one ID has no people (the owner has nothing else to look at yet). */
export function fitStripForced(rows: readonly AgentRow[]): boolean {
  return rows.length === 1 && (rows[0]?.contacts ?? 0) === 0;
}

export function FitStrip({ rows }: { rows: readonly AgentRow[] }): ReactElement | null {
  const [hidden, setHidden] = useState(hiddenHere);
  const forced = fitStripForced(rows);
  if (hidden && !forced) return null;
  const hide = (): void => {
    try {
      localStorage.setItem(FIT_STRIP_HIDDEN_KEY, '1');
      keepInApp(FIT_STRIP_HIDDEN_KEY);
    } catch {
      // Not remembered: hidden until the page loads again.
    }
    setHidden(true);
  };
  return (
    <Banner
      tone="info"
      icon="agent"
      compact
      className="ag-fit"
      {...(forced ? {} : { onDismiss: hide, dismissLabel: S.fitHide })}
    >
      {S.fitLine}
    </Banner>
  );
}
