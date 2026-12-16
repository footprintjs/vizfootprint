import { mapPollState, type RawPollState } from '../adapter/sessionView.js';
import type { CommitView } from './index.js';

export const fork: RawPollState = {
  records: ['start', 'inner', 'last', 'other'].map((id, i) => ({
    id, parent: i === 0 ? null : i === 1 ? 'start' : 'inner',
    viewId: 'chart', kind: 'point', field: 'category', value: id, cause: { requestedBy: 'user' },
  })),
  cursor: 'inner', head: 'last', bookmarks: [{ label: 'Named', commitId: 'inner', ts: 1, by: 'user', madeAt: '2026-01-01' }],
};
export const state = mapPollState(fork);
export const skip = (c: CommitView) => c.id === 'inner';

/** One path with words on it: a pick with a note and a bookmark, then a split with a note. A second bookmark names the first note. */
export const written = mapPollState({
  records: [
    { id: 'pick', parent: null, viewId: 'chart', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'user' } },
    { id: 'pick-note', parent: 'pick', viewId: 'prose:note:n1', kind: 'point', field: 'caption', value: { text: 'Formal leads.', author: { kind: 'human' } }, cause: { requestedBy: 'user' } },
    { id: 'pick-flag', parent: 'pick-note', viewId: 'bookmark:0', kind: 'point', field: '__bookmark__', value: 'Picked', cause: { requestedBy: 'user' } },
    { id: 'split', parent: 'pick-flag', viewId: 'encoding:chart', kind: 'point', field: 'x', value: 'region', cause: { requestedBy: 'agent' } },
    { id: 'split-note', parent: 'split', viewId: 'prose:note:n2', kind: 'point', field: 'caption', value: { text: 'In every region.', author: { kind: 'agent' } }, cause: { requestedBy: 'agent' } },
  ],
  cursor: 'split-note', head: 'split-note',
  bookmarks: [
    { label: 'Picked', commitId: 'pick-flag', at: 'pick', ts: 1, by: 'user', madeAt: '2026-01-01' },
    { label: 'Written', commitId: null, at: 'pick-note', ts: 2, by: 'user', madeAt: '2026-01-01' },
  ],
});
export const writing = ({ viewId }: CommitView) => viewId.startsWith('prose:') || viewId.startsWith('bookmark:');
