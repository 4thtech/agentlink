// Advanced › Connections map (W4-SETTINGS-ADVANCED). The same live map as the Map view on My IDs,
// drawn from the same reads; never a second, different picture and never a "coming next" stub.
import { PageHeader, Skeleton } from '@4thtech-io/ui';
import type { ReactElement } from 'react';
import { AgentsMap } from '../agents/map/index.js';
import { useAgents } from '../agents/use-agents.js';
import './advanced.css';

export const MAP_STRINGS = {
  title: 'Connections map',
  lead: 'Who your IDs are talking with right now.',
  unknown: "Couldn't load your IDs.",
} as const;

export function ConnectionsMapPage(): ReactElement {
  const { state } = useAgents(undefined);
  const list = state.kind === 'ready' ? state.list : (state.last ?? undefined);
  return (
    <div className="ad-page">
      <PageHeader title={MAP_STRINGS.title} lead={MAP_STRINGS.lead} />
      <Skeleton loading={state.kind === 'loading' && list === undefined} lines={3}>
        {list === undefined ? (
          <p className="al-text-body al-muted">{MAP_STRINGS.unknown}</p>
        ) : (
          <AgentsMap agents={list.agents} untitled />
        )}
      </Skeleton>
    </div>
  );
}
