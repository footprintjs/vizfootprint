import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import { openOrderedHistory, readNoteCitation, restoreOrderedHistory, type InteractionSession, type NoteCitationGrant } from 'vizfootprint/session';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { pointEmission } from '../../primitives/index.js';

// Synthetic observations. West has a boundary but no observation in 2025.
// Never join years by the printed region name or use the history cursor as a year.
export const observations = [
  { id: 'n24', region: 'North', year: 2024, count: 4 },
  { id: 'w24', region: 'West', year: 2024, count: 9 },
  { id: 'n25', region: 'North', year: 2025, count: 8 },
];
export const identity = { stream: 'synthetic-regions', generation: '1', dataRevision: 'annual-1' };
const create = () => buildDashboard({
  meta: { title: 'Synthetic regional totals' },
  data: { observations: { rows: observations, key: 'id' } }, defaultTable: 'observations',
  actors: { period: { actor: 'user' }, map: { actor: 'user' }, bars: { actor: 'user' }, trend: { actor: 'user' } },
  linkDefault: 'none',
  links: [
    { source: 'period', kind: 'point', target: 'map', response: 'filter' },
    { source: 'period', kind: 'point', target: 'bars', response: 'filter' },
    { source: 'map', kind: 'point', target: 'bars', response: 'mirror' },
  ],
}).createSession({ recordNoteGroups: true });

export async function begin() {
  const history = openOrderedHistory(create(), identity);
  const view = createSessionView(sessionSource(history.session), { as: 'user' });
  await view.refresh();
  await view.emit('period', pointEmission('year', 2024));
  return { history, view };
}

export async function save(session: InteractionSession, region: string) {
  const saved = session.bookmark(region);
  if (!saved.ok) throw Error(saved.rejected);
  const note = await vizAsTools(session, { notes: true }).call('viz.note', {
    text: region + ' was selected on the map.', refs: [{ span: [0, region.length], bookmark: saved.bookmark.id }],
  });
  if (!note.ok) throw Error(JSON.stringify(note));
  return session.cursor()!;
}

export async function reopen({ history, view }: Awaited<ReturnType<typeof begin>>) {
  const checkpoint = await history.checkpoint();
  view.dispose();
  const restored = await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256);
  const reader = createSessionView(sessionSource(restored.session), { as: 'user' });
  await reader.refresh();
  return { history: restored, view: reader };
}

export function citations(session: InteractionSession) {
  let grant: NoteCitationGrant | undefined;
  const allow = (): NoteCitationGrant => ({
    session, reader: 'user', revision: 'allowed', allowGroups: true,
    allows: (id, field) => (id === 'period' && field === 'year') || (id === 'map' && field === 'region'),
    allowsRows: (id, table, key) => (id === 'period' || id === 'map') && table === 'observations' && key === 'id',
  });
  return {
    permit: () => { grant = allow(); },
    read: (id: string) => readNoteCitation(session, id, 0, { as: 'user', currentGrant: () => grant }),
    retire: () => { grant = undefined; },
  };
}
