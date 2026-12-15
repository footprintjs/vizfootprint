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
