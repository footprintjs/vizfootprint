/**
 * AN AGGREGATE'S GROUP A SELECTION HOLDS ONLY SOME OF, through the real path:
 * buildDashboard → session (`savedRows`) → `phraseRows` → the view's port on the
 * dashboard hover (`hoverPortOn`, what every first-party chart and the sheet
 * read) → the hover owner's look and words. The books: poetry = b1 (paperback),
 * b2 (hardback), b5 (paperback); letters = b4 (paperback); atlases = b3.
 *
 * | case | before | after |
 * |---|---|---|
 * | `paperbacks` (b1 b4 b5) lights the `by_shelf` bars | poetry AND letters drawn `all`; "2/2", no words | poetry `some` ("hovered only in part": b2 is in that bar too), letters `all`; `on "bars~agg" 1 of 2 rows is only partly in it` |
 * | `poetry` (b1 b2 b5) — the poetry group fully covered | poetry `all` | poetry `all`, no words |
 * | an ids-only consumer (`RenderState.hover`) | poetry handed as hovered | only the WHOLE ids (`hoverOn`): letters — never poetry |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import type { DashboardDef } from 'vizfootprint/def';
import type { InteractionSession } from 'vizfootprint/session';
import { hoverAttrs, hoverOn, hoverPortOn, hoverWords, markHover } from '../charts/hover/index.js';
import { phraseRows } from './phraseRows.js';
import { allCalculations } from 'vizfootprint/calculations';

const BOOKS = [
  { id: 'b1', shelf: 'poetry', binding: 'paperback', year: 1955 },
  { id: 'b2', shelf: 'poetry', binding: 'hardback', year: 1971 },
  { id: 'b3', shelf: 'atlases', binding: 'hardback', year: 1971 },
  { id: 'b4', shelf: 'letters', binding: 'paperback', year: 1988 },
  { id: 'b5', shelf: 'poetry', binding: 'paperback', year: 1990 },
];
const cause = { requestedBy: 'user', computedBy: 'user' } as const;

async function lit(name: string, field: string, value: string) {
  const s: InteractionSession = buildDashboard({
    data: { books: { rows: BOOKS, key: 'id' } },
    actors: { shelves: { actor: 'user' }, bars: { actor: 'user' } },
    analyses: { byShelf: { builtin: 'aggregate', table: 'books', name: 'by_shelf', ops: 1, groupBy: ['shelf'], measures: [{ as: 'n', expr: { op: 'sum', args: [{ col: 'year' }] } }] } },
    encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'agg', table: 'by_shelf', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'shelf', y: 'n' } }] }],
    defaultTable: 'books',
  } as unknown as DashboardDef, { analyses: allCalculations }).createSession();
  await s.declareAnalysis('byShelf', { cause });
  const made = s.saveSelection(name, { conditions: [{ viewId: 'shelves', kind: 'point', field, value }] });
  if (!made.ok) throw new Error(made.rejected);
  const phrase = phraseRows(made.saved.id, await s.savedRows(made.saved.id));
  if (phrase.kind !== 'rows') throw new Error(phrase.kind);
  // each bar of the by_shelf layer, as the port of a view on that table reads it
  const port = hoverPortOn(phrase.rows, 'by_shelf');
  const bar = (shelf: string) => {
    const h = markHover(port, [shelf]);
    return [hoverAttrs(h)['data-hovered'] ?? '-', hoverWords(h) ?? '-'];
  };
  return { phrase, bar, whole: hoverOn(phrase.rows, 'by_shelf') };
}

describe('an aggregate group held in part is drawn and said in part', () => {
  it('`paperbacks`: the poetry bar is `some` (hardback b2 is in it too), letters `all`, and the words say so', async () => {
    const { phrase, bar, whole } = await lit('paperbacks', 'binding', 'paperback');
    expect([bar('poetry'), bar('letters'), bar('atlases')]).toEqual([['some', 'hovered only in part'], ['all', 'hovered'], ['-', '-']]);
    expect(phrase.said).toBe('lit on 2 of 2 views; on "bars~agg" 1 of 2 rows is only partly in it');
    expect(whole).toEqual(['letters']);
  });

  it('`poetry`: every poetry book is held, so the poetry bar is wholly lit and nothing is said', async () => {
    const { phrase, bar, whole } = await lit('poetry', 'shelf', 'poetry');
    expect([bar('poetry'), bar('letters')]).toEqual([['all', 'hovered'], ['-', '-']]);
    expect(phrase.said).toBeUndefined();
    expect(whole).toEqual(['poetry']);
  });
});
