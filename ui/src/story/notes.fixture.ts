/**
 * A made-up log with notes, for the story's note tests: one main lineage with
 * two bookmarks and five notes (one let go), and a side path.
 *
 * main: 1 (select) → 2 (select) → 3 (bookmark "Start" at 2) → 4 (note n1: cites 1, by the analyst)
 *       → 5 (select) → 6 (note n2: cites bookmark b1, by Ada) → 7 (note n3: cites nothing)
 *       → 8 (select) → 9 (bookmark "End" at 8) → 10 (note n4: cites a saved selection, a side commit and a bookmark let go)
 *       → 11 (note n5) → 12 (note n5 taken away) → 13 (note n1 gets a title)
 * side: x1 forks off 1.
 */
import type { RawPollState } from '../adapter/sessionView.js';

type Raw = RawPollState['records'][number];

export const rec = (id: string, parent: string | null, viewId: string, field: string, value: unknown, intent?: string, requestedBy = 'user'): Raw =>
  ({ id, parent, viewId, kind: 'point', field, value, cause: { requestedBy, ...(intent !== undefined ? { intent } : {}) } }) as Raw;

/** One slot of a note, as a describe lands it (`null` takes the slot away). */
export const noteRec = (id: string, parent: string, note: string, slot: 'title' | 'caption', record: Readonly<Record<string, unknown>> | null, requestedBy = 'user'): Raw =>
  rec(id, parent, `prose:note:${note}`, slot, record, `write note ${note}`, requestedBy);

const AGENT = { kind: 'agent', model: 'm-7' } as const;

export const NOTES_RAW: RawPollState = {
  defaultTable: 'data',
  records: [
    rec('1', null, 'bar', 'category', 'Casual', 'pick casual'),
    rec('2', '1', 'bar', 'colour', 'blue', 'pick blue'),
    rec('3', '2', 'bookmark:0', '__bookmark__', 'Start'),
    noteRec('4', '3', 'n1', 'caption', { text: 'Casual leads from the first pick.', author: AGENT, refs: [{ span: [0, 6], commit: '1', label: 'Casual' }] }, 'agent'),
    rec('5', '4', 'bar', 'category', 'Formal', 'pick formal'),
    noteRec('6', '5', 'n2', 'caption', { text: 'Blue held at the start.', author: { kind: 'human', by: 'Ada' }, refs: [{ span: [13, 22], bookmark: 'b1', label: 'Start' }] }),
    noteRec('7', '6', 'n3', 'caption', { text: 'Formal is thin.', author: { kind: 'human' } }),
    rec('8', '7', 'bar', 'size', 'L', 'pick L'),
    rec('9', '8', 'bookmark:1', '__bookmark__', 'End'),
    noteRec('10', '9', 'n4', 'caption', {
      text: 'Coastal, the side and the gone one.',
      author: { kind: 'humanEdited', by: 'Ada', model: 'm-7' },
      refs: [
        { span: [0, 7], saved: 'p1', label: 'coastal' },
        { span: [13, 17], commit: 'x1', label: 'side' },
        { span: [22, 30], bookmark: 'b9', label: 'gone' },
      ],
    }),
    noteRec('11', '10', 'n5', 'caption', { text: 'scratch', author: { kind: 'human' } }),
    noteRec('12', '11', 'n5', 'caption', null),
    noteRec('13', '12', 'n1', 'title', { text: 'Big orders', author: AGENT }, 'agent'),
    rec('x1', '1', 'bar', 'category', 'Sport', 'elsewhere'),
  ],
  bookmarks: [
    { id: 'b1', label: 'Start', commitId: '3', at: '2', ts: 3, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
    { id: 'b2', label: 'End', commitId: '9', at: '8', ts: 9, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' },
  ],
  saved: [{ id: 'p1', name: 'coastal', conditions: [], by: 'user', at: '2026-09-01T00:00:00Z' }],
  head: '13',
  paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip: '13', steps: 13, lastTs: 13, active: true }, { name: 'side', tip: 'x1', steps: 2, lastTs: 14, active: false }] },
};
