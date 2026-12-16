// @vitest-environment jsdom
/**
 * The clause-addressable selection derivation — including the DELEGATION
 * CHECK that replaced the old parity pin.
 *
 * The pin used to assert that this tier's hand-written mirror AGREED with
 * `src/data`'s `matchesClause` on every shape the wire can carry. It agreed —
 * and the reason it did was that someone kept two translations in step by
 * hand. There is one translation now (`clauseFromWire`, through the
 * `vizfootprint/data` door) and `clausePredicate` calls it, so the question
 * changed: not "do the two readings agree?" but "is this still the same
 * reading, only compiled?".
 *
 * That is what {@link sameAsInterpreted} asks, on every case below:
 * `clausePredicate(triple)` must select exactly the rows
 * `matchesClause(row, clauseFromWire(triple))` selects. A regression here is a
 * compiler that lost a case, never two opinions about what a commit means —
 * the wire is read once, in the library.
 */
import { describe, it, expect } from 'vitest';
import { selfSelectedSet, brightPredicate, navigateDomain } from './selection.js';
import type { LinkGraphView } from '../adapter/types.js';
import { clauseFromWire, clauseMatcher, matchesClause } from 'vizfootprint/data';
import {
  clausePredicate,
  emptySelection,
  keepPredicate,
  selectionForView,
  selfSelectedValue,
  selfSelectedInterval,
  selfSelectedCell,
  selfSelectedNeighbourhood,
} from './selection.js';
import type { SelectionView } from '../adapter/types.js';

const ROWS = [
  { id: 'r1', price: 40, rating: 3, category: 'Casual', date: '2026-05-01', note: null },
  { id: 'r2', price: 160, rating: 5, category: 'Formal', date: '2026-06-10', note: 'x' },
  { id: 'r3', price: 220, rating: 2, category: 'Party', date: '2026-07-04', note: undefined },
  { id: 'r4', price: Number.NaN, rating: 4, category: 'Work', date: '2026-05-20', note: 'y' },
];

/**
 * The delegation check itself: this tier COMPILES what the library READS, so
 * the compiled predicate must answer exactly what the library's interpreter
 * answers over the very same translation.
 */
function sameAsInterpreted(
  kind: 'point' | 'interval' | 'match' | 'cell' | 'neighbourhood',
  field: string,
  value: unknown,
  fields?: readonly [string, string],
): void {
  const compiled = clausePredicate(kind, field, value, fields);
  const clause = clauseFromWire(kind, field, value, fields);
  for (const row of ROWS) {
    expect(compiled(row), `${kind} ${field} ${JSON.stringify(value)} on ${row.id}`).toBe(matchesClause(row, clause));
  }
}

describe('clausePredicate = clauseFromWire, compiled (the delegation check)', () => {
  // every wire shape: cleared point (`null`, the one spelling), value points, a
  // point value the wire cannot carry, cleared interval, numeric closed/half-open
  // intervals, string (ISO date) intervals, the match body and its polarity, and
  // the D30 cell (whose null SIDE is still a real IS NULL).
  const CASES: { kind: 'point' | 'interval' | 'match' | 'cell'; field: string; value: unknown; fields?: readonly [string, string] }[] = [
    { kind: 'point', field: 'category', value: null },
    { kind: 'point', field: 'category', value: 'Formal' },
    { kind: 'point', field: 'price', value: 160 },
    { kind: 'point', field: 'note', value: undefined },
    { kind: 'interval', field: 'price', value: null },
    { kind: 'interval', field: 'price', value: [50, 200] },
    { kind: 'interval', field: 'price', value: [150, null] },
    { kind: 'interval', field: 'price', value: [null, 100] },
    { kind: 'interval', field: 'date', value: ['2026-05-01', '2026-06-30'] },
    { kind: 'interval', field: 'date', value: ['2026-06-01', null] },
    { kind: 'interval', field: 'date', value: [null, '2026-05-31'] },
    { kind: 'interval', field: 'price', value: ['2026-01-01', '2026-12-31'] }, // string bounds over numeric cells
    { kind: 'interval', field: 'date', value: [0, 100] }, // numeric bounds over string cells
    { kind: 'match', field: 'category', value: null },
    { kind: 'match', field: 'category', value: { values: ['Formal', 'Party'] } },
    { kind: 'match', field: 'category', value: { values: ['Formal'], exclude: true } },
    { kind: 'match', field: 'category', value: { values: [] } },
    { kind: 'match', field: 'category', value: { values: [], exclude: true } },
    // the odd values, both polarities, over the rows that hold them (`price` NaN on r4, `note` null on r1 and undefined
    // on r3): NULL to the engine in the list and in the row, three-valued — the library's law, compiled here
    { kind: 'match', field: 'price', value: { values: [Number.NaN] } },
    { kind: 'match', field: 'price', value: { values: [40, Number.NaN] } },
    { kind: 'match', field: 'price', value: { values: [40], exclude: true } }, // keeps r2, r3 — never the NaN row
    { kind: 'match', field: 'price', value: { values: [40, Number.NaN], exclude: true } }, // keeps nothing
    { kind: 'match', field: 'price', value: { values: [Number.POSITIVE_INFINITY], exclude: true } },
    { kind: 'match', field: 'note', value: { values: [null] } },
    { kind: 'match', field: 'note', value: { values: [undefined] } },
    { kind: 'match', field: 'note', value: { values: ['x', null] } },
    { kind: 'match', field: 'note', value: { values: ['x'], exclude: true } }, // keeps r4 only — the null and undefined rows are NULL
    { kind: 'match', field: 'note', value: { values: ['x', null], exclude: true } },
    { kind: 'match', field: 'note', value: { values: [null], exclude: true } },
    { kind: 'cell', field: 'price × category', value: [[50, 200], 'Formal'], fields: ['price', 'category'] },
    { kind: 'cell', field: 'price × category', value: null, fields: ['price', 'category'] },
    { kind: 'cell', field: 'price × note', value: [[0, 300], null], fields: ['price', 'note'] },
    { kind: 'cell', field: 'price × category', value: [[50, 200], 'Formal'] }, // the pair never arrived
  ];

  it('answers what the library answers, on every case × every row', () => {
    for (const c of CASES) sameAsInterpreted(c.kind, c.field, c.value, c.fields);
  });

  it('the odd values are the SQL engine\'s answer, not `===`: a NULL row is kept by no non-empty list, and an exclude-list holding a NULL keeps nothing', () => {
    const kept = (value: unknown, field: string): string[] => ROWS.filter((r) => clausePredicate('match', field, value)(r)).map((r) => r.id);
    expect(kept({ values: [40], exclude: true }, 'price')).toEqual(['r2', 'r3']); // r4's NaN is NULL: `NULL NOT IN (40)` is not TRUE
    expect(kept({ values: [Number.NaN] }, 'price')).toEqual([]); // `IN (NULL)` keeps no row, not even the NaN row
    expect(kept({ values: [40, Number.NaN], exclude: true }, 'price')).toEqual([]); // `NOT IN (40, NULL)` is never TRUE
    expect(kept({ values: ['x'], exclude: true }, 'note')).toEqual(['r4']); // r1's null and r3's undefined are NULL rows
    expect(kept({ values: ['x', null] }, 'note')).toEqual(['r2']); // the NULL entry is ignored beside a real one
  });

  it('a value the wire\'s shape does not cover is CLEARED at both ends, and neither throws', () => {
    for (const bad of [5, 'ohno', [10], {}, true]) {
      sameAsInterpreted('interval', 'price', bad);
      sameAsInterpreted('match', 'category', bad);
      sameAsInterpreted('cell', 'price × category', bad, ['price', 'category']);
    }
  });

  it('a null point on the WIRE is CLEARED — one spelling, every kind; IS NULL survives inside a cell side', () => {
    expect(ROWS.every((r) => clausePredicate('point', 'note', null)(r))).toBe(true); // cleared, keep all
    expect(ROWS.map((r) => clausePredicate('cell', 'price × note', [[0, 300], null], ['price', 'note'])(r))).toEqual([true, false, true, false]);
  });
});

/** mulberry32: a seeded generator, so a failure names the seed that made it. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('an interval clause, compiled, keeps exactly the rows the library\'s own test keeps — on generated rows and ranges', () => {
  const DAYS = ['2026-01-01', '2026-01-15', '2026-02-01', '2026-03-01'];
  it('over 300 seeded tables: numbers on the ends, NaN, dates, nulls, the other kind; every end kept, left out or absent', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rand = seeded(seed);
      const cell = (): unknown => {
        const r = rand();
        if (r < 0.5) return Math.floor(rand() * 6) * 10;
        if (r < 0.65) return DAYS[Math.floor(rand() * DAYS.length)];
        if (r < 0.75) return Number.NaN;
        if (r < 0.85) return null;
        return rand() * 60;
      };
      const rows = Array.from({ length: 1 + Math.floor(rand() * 20) }, (_, i) => ({ id: i, v: cell() }));
      const dated = rand() < 0.3;
      const bound = (): unknown => (dated ? DAYS[Math.floor(rand() * DAYS.length)] : Math.floor(rand() * 6) * 10);
      const end = (): unknown => {
        const r = rand();
        return r < 0.2 ? null : r < 0.6 ? { exclusive: bound() } : bound();
      };
      let value = [end(), end()];
      if (value[0] === null && value[1] === null) value = [bound(), null];
      const compiled = clausePredicate('interval', 'v', value);
      const interpreted = clauseMatcher(clauseFromWire('interval', 'v', value));
      for (const row of rows) expect(compiled(row), `seed ${seed}: ${JSON.stringify(value)} on ${String(row.v)}`).toBe(interpreted(row));
    }
  });
});

const SELS: SelectionView[] = [
  { viewId: 'scatter', field: 'price', kind: 'interval', value: [50, 200] },
  { viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' },
];

describe('selectionForView', () => {
  it('builds one addressable clause per source view, keyed by viewId, with a working predicate', () => {
    const sel = selectionForView(SELS, 'scatter');
    expect(sel.selfClauseId).toBe('scatter');
    expect(sel.resolve).toBe('intersect');
    expect([...sel.clauses.keys()]).toEqual(['scatter', 'bar']);
    const bar = sel.clauses.get('bar')!;
    expect(bar.kind).toBe('point');
    expect(bar.field).toBe('category');
    expect(bar.value).toBe('Formal');
    expect(bar.predicate(ROWS[1]!)).toBe(true);
    expect(bar.predicate(ROWS[0]!)).toBe(false);
  });

  it('selfClauseId null = a whole-dashboard fold (nothing to exclude)', () => {
    const sel = selectionForView(SELS, null);
    expect(sel.selfClauseId).toBeNull();
    const keep = keepPredicate(sel);
    // both clauses apply: price in [50,200] AND category Formal → only r2
    expect(ROWS.filter((r) => keep(r)).map((r) => r.id)).toEqual(['r2']);
  });

  it('honors an explicit union resolve', () => {
    const sel = selectionForView(SELS, null, 'union');
    const keep = keepPredicate(sel);
    // price in [50,200] OR category Formal → r2 only? r2 matches both; r1 price 40 no, r3 220 no, r4 NaN no
    expect(ROWS.filter((r) => keep(r)).map((r) => r.id)).toEqual(['r2']);
    // widen: a row matching just ONE side is kept under union
    expect(keep({ price: 100, category: 'Party' })).toBe(true);
    expect(keep({ price: 500, category: 'Formal' })).toBe(true);
    expect(keep({ price: 500, category: 'Party' })).toBe(false);
  });
});

describe('keepPredicate', () => {
  it('excludes the self clause by default (dim under everyone’s brush but my own)', () => {
    const sel = selectionForView(SELS, 'scatter');
    const keep = keepPredicate(sel);
    // only bar's Formal clause applies → r2 kept, r1/r3/r4 dimmed
    expect(ROWS.map((r) => keep(r))).toEqual([false, true, false, false]);
  });

  it('includeSelf folds every clause (the whole-dashboard truth)', () => {
    const sel = selectionForView(SELS, 'scatter');
    const keep = keepPredicate(sel, { includeSelf: true });
    expect(ROWS.filter((r) => keep(r)).map((r) => r.id)).toEqual(['r2']);
  });

  it('an empty selection keeps everything', () => {
    const keep = keepPredicate(emptySelection('scatter'));
    expect(ROWS.every((r) => keep(r))).toBe(true);
  });

  it('a union fold with only the self clause keeps everything once self is excluded', () => {
    const sel = selectionForView([SELS[0]!], 'scatter', 'union');
    expect(ROWS.every((r) => keepPredicate(sel)(r))).toBe(true);
  });
});

describe('selfSelectedValue', () => {
  it('reads the consuming view’s own live point value as a string', () => {
    expect(selfSelectedValue(selectionForView(SELS, 'bar'))).toBe('Formal');
  });
  it('null when the view has no clause, a cleared clause, an interval, or no self at all', () => {
    expect(selfSelectedValue(selectionForView(SELS, 'map'))).toBeNull(); // no clause
    expect(selfSelectedValue(selectionForView(SELS, 'scatter'))).toBeNull(); // interval
    expect(selfSelectedValue(selectionForView(SELS, null))).toBeNull(); // whole-dashboard fold
    const cleared = selectionForView([{ viewId: 'map', field: 'region', kind: 'point', value: undefined }], 'map');
    expect(selfSelectedValue(cleared)).toBeNull(); // cleared point
  });
  it('a numeric point value stringifies (the selected-prop contract)', () => {
    const sel = selectionForView([{ viewId: 'table', field: 'price', kind: 'point', value: 160 }], 'table');
    expect(selfSelectedValue(sel)).toBe('160');
  });
});

describe('selfSelectedInterval (the interval sibling — the histogram’s own-range derivation)', () => {
  it('reads the consuming view’s own live interval value as the [lo, hi] tuple', () => {
    expect(selfSelectedInterval(selectionForView(SELS, 'scatter'))).toEqual([50, 200]);
    const dates = selectionForView(
      [{ viewId: 'line', field: 'date', kind: 'interval', value: ['2026-04-01', '2026-04-09'] }],
      'line',
    );
    expect(selfSelectedInterval(dates)).toEqual(['2026-04-01', '2026-04-09']);
  });
  it('null when the view has no clause, a cleared clause, a point, or no self at all', () => {
    expect(selfSelectedInterval(selectionForView(SELS, 'map'))).toBeNull(); // no clause
    expect(selfSelectedInterval(selectionForView(SELS, 'bar'))).toBeNull(); // point
    expect(selfSelectedInterval(selectionForView(SELS, null))).toBeNull(); // whole-dashboard fold
    const cleared = selectionForView([{ viewId: 'scatter', field: 'price', kind: 'interval', value: null }], 'scatter');
    expect(selfSelectedInterval(cleared)).toBeNull(); // cleared interval
  });
});

describe('D30 — the cell arm of clausePredicate (parity with the real evaluator)', () => {
  const CELL_CASES: { fields: readonly [string, string]; value: unknown }[] = [
    { fields: ['price', 'category'], value: [[50, 200], 'Formal'] }, // interval × point
    { fields: ['price', 'category'], value: [[150, null], 'Party'] }, // half-open side
    { fields: ['date', 'category'], value: [['2026-05-01', '2026-06-30'], 'Casual'] }, // ISO interval side
    { fields: ['category', 'rating'], value: ['Formal', 5] }, // point × point
    { fields: ['price', 'note'], value: [[0, 300], null] }, // null point side = IS NULL
    { fields: ['price', 'rating'], value: [[0, 300], [2, 4]] }, // interval × interval
    { fields: ['price', 'category'], value: null }, // cleared cell
  ];

  it('compiles what the library reads, on every cell case × every row', () => {
    for (const c of CELL_CASES) sameAsInterpreted('cell', `${c.fields[0]} × ${c.fields[1]}`, c.value, c.fields);
  });

  it('a cell wire row that lost its pair keeps ALL rows (honest fallback, never a guessed split)', () => {
    const p = clausePredicate('cell', 'price × category', [[50, 200], 'Formal']); // no fields
    expect(ROWS.every((r) => p(r))).toBe(true);
  });

  it('selectionForView carries the pair through to the addressable clause', () => {
    const sels: SelectionView[] = [
      { viewId: 'heatmap', field: 'price × category', kind: 'cell', value: [[50, 200], 'Formal'], fields: ['price', 'category'] },
    ];
    const sel = selectionForView(sels, 'heatmap');
    const own = sel.clauses.get('heatmap')!;
    expect(own.kind).toBe('cell');
    expect(own.fields).toEqual(['price', 'category']);
    expect(own.predicate(ROWS[1]!)).toBe(true); // Formal @ 160
    expect(own.predicate(ROWS[0]!)).toBe(false); // Casual @ 40 — both sides must hold
  });
});

describe('selfSelectedCell (the cell sibling — the heatmap’s own-cell derivation)', () => {
  const cellSel = (value: unknown, fields?: readonly [string, string]): SelectionView[] => [
    { viewId: 'heatmap', field: 'price × category', kind: 'cell', value, ...(fields ? { fields } : {}) },
  ];

  it('reads the consuming view’s own live cell: field pair + the two sides', () => {
    const sel = selectionForView(cellSel([[100, 150], 'Formal'], ['price', 'category']), 'heatmap');
    expect(selfSelectedCell(sel)).toEqual({ fields: ['price', 'category'], values: [[100, 150], 'Formal'] });
  });

  it('null when the view has no clause, a cleared cell, a non-cell clause, a lost pair, or no self at all', () => {
    expect(selfSelectedCell(selectionForView([], 'heatmap'))).toBeNull();
    expect(selfSelectedCell(selectionForView(cellSel(null, ['price', 'category']), 'heatmap'))).toBeNull();
    expect(
      selfSelectedCell(
        selectionForView([{ viewId: 'heatmap', field: 'price', kind: 'interval', value: [1, 2] }], 'heatmap'),
      ),
    ).toBeNull();
    expect(selfSelectedCell(selectionForView(cellSel([[100, 150], 'Formal']), 'heatmap'))).toBeNull(); // pair lost
    expect(selfSelectedCell(selectionForView(cellSel([[100, 150], 'Formal'], ['price', 'category']), null))).toBeNull();
  });
});

describe('SET-1 — the match arm through the one translation; selfSelectedSet is the view\'s own set', () => {
  const rows = [{ category: 'A' }, { category: 'B' }, { category: 'C' }];
  const sel = (value: unknown) => selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value }], null);
  it('keep: in the list; exclude: not in it; an empty keep-list matches nothing; an empty exclude-list keeps all; null is cleared', () => {
    const kept = (value: unknown) => rows.filter(keepPredicate(sel(value))).map((r) => r.category);
    expect(kept({ values: ['A', 'C'] })).toEqual(['A', 'C']);
    expect(kept({ values: ['A', 'C'], exclude: true })).toEqual(['B']);
    expect(kept({ values: [] })).toEqual([]);
    expect(kept({ values: [], exclude: true })).toEqual(['A', 'B', 'C']);
    expect(kept(null)).toEqual(['A', 'B', 'C']);
  });
  it('selfSelectedSet: a point is a one-value keep-set; a match is its list and polarity; an interval, a cell, a cleared clause or no clause is the empty keep-set', () => {
    const point = selectionForView([{ viewId: 'bar', field: 'category', kind: 'point', value: 'A' }], 'bar');
    expect(selfSelectedSet(point)).toEqual({ values: ['A'], exclude: false });
    const match = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: { values: ['A', 7], exclude: true } }], 'bar');
    expect(selfSelectedSet(match)).toEqual({ values: ['A', 7], exclude: true }); // typed — never widened to strings
    const clearedPoint = selectionForView([{ viewId: 'bar', field: 'category', kind: 'point', value: null }], 'bar');
    expect(selfSelectedSet(clearedPoint)).toEqual({ values: [], exclude: false }); // `null` is CLEARED, whatever the kind
    const interval = selectionForView([{ viewId: 'bar', field: 'price', kind: 'interval', value: [1, 2] }], 'bar');
    expect(selfSelectedSet(interval)).toEqual({ values: [], exclude: false });
    const cleared = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: null }], 'bar');
    expect(selfSelectedSet(cleared)).toEqual({ values: [], exclude: false });
    expect(selfSelectedSet(selectionForView([], 'bar'))).toEqual({ values: [], exclude: false });
    expect(selfSelectedSet(selectionForView([{ viewId: 'bar', field: 'category', kind: 'point', value: 'A' }], null))).toEqual({ values: [], exclude: false });
  });
});

describe('layer 4 — responses from the link graph decide what a clause does at each view', () => {
  const rows = [
    { category: 'A', region: 'North', price: 10, t: '2026-01-01' },
    { category: 'B', region: 'South', price: 20, t: '2026-02-01' },
    { category: 'C', region: 'North', price: 30, t: '2026-03-01' },
  ];
  const sels: SelectionView[] = [
    { viewId: 'bar', field: 'category', kind: 'point', value: 'A' },
    { viewId: 'map', field: 'region', kind: 'point', value: 'North' },
    { viewId: 'line', field: 't', kind: 'interval', value: ['2026-01-15', '2026-03-15'] },
  ];
  const graph = (edges: LinkGraphView['edges']): LinkGraphView => ({
    default: 'none',
    views: [{ viewId: 'bar', voice: ['point'] }, { viewId: 'map', voice: ['point'] }, { viewId: 'line', voice: ['interval'] }, { viewId: 'table', voice: ['point'] }],
    edges,
  });
  const edge = (source: string, kind: 'point' | 'interval', target: string, response: 'filter' | 'highlight' | 'navigate' | 'mirror' | 'none', extra: Partial<LinkGraphView['edges'][number]> = {}) => ({ id: `${source}:${kind}→${target}`, source, kind, target, response, origin: 'declared' as const, ...extra });

  it('no graph = the old rule: every other clause filters, and bright equals keep', () => {
    const sel = selectionForView(sels, 'table');
    expect(rows.filter(keepPredicate(sel)).map((r) => r.category)).toEqual([]); // A ∧ North ∧ Feb–Mar → nothing
    expect(rows.filter(brightPredicate(sel)).map((r) => r.category)).toEqual([]);
  });

  it('a filter edge drops rows; a highlight edge keeps them and dims; a none edge — or no edge — is a silence', () => {
    const sel = selectionForView(sels, 'table', 'intersect', graph([edge('bar', 'point', 'table', 'filter'), edge('map', 'point', 'table', 'highlight'), edge('line', 'interval', 'table', 'none')]));
    expect(rows.filter(keepPredicate(sel)).map((r) => r.category)).toEqual(['A']); // only bar filters
    expect(rows.filter(brightPredicate(sel)).map((r) => r.category)).toEqual(['A']); // A is North too
    expect(sel.clauses.has('line')).toBe(false); // none: the clause never arrives
    const silent = selectionForView(sels, 'table', 'intersect', graph([edge('map', 'point', 'table', 'highlight')]));
    expect(rows.filter(keepPredicate(silent)).map((r) => r.category)).toEqual(['A', 'B', 'C']); // nothing filters
    expect(rows.filter(brightPredicate(silent)).map((r) => r.category)).toEqual(['A', 'C']); // North stays bright
  });

  it('a mapping renames the clause field for the target (both sides of a cell; an unmapped field keeps its name); the whole-dashboard fold (null self) keeps every clause as-is', () => {
    const mapped = selectionForView(sels, 'table', 'intersect', graph([edge('map', 'point', 'table', 'filter', { mapping: [{ from: 'region', to: 'area' }] })]));
    expect(mapped.clauses.get('map')?.field).toBe('area');
    // no row carries `area`, so the clause says nothing about them and keeps every one —
    // the missing-column law (`judgeable`). This line used to assert `[]`: the mapped
    // clause dropped every row, which is exactly the blank chart the law closes.
    expect(rows.filter(keepPredicate(mapped))).toEqual(rows);
    // …and the same mapped clause over rows that DO carry `area` is judged as ever
    expect([{ area: 'North' }, { area: 'South' }].filter(keepPredicate(mapped))).toEqual([{ area: 'North' }]);
    const cellSel: SelectionView[] = [{ viewId: 'heat', field: 'price × region', kind: 'cell', value: [[5, 15], 'North'], fields: ['price', 'region'] }];
    const cellGraph: LinkGraphView = { default: 'none', views: [{ viewId: 'heat', voice: ['cell'] }, { viewId: 'table', voice: ['point'] }], edges: [{ id: 'heat:cell→table', source: 'heat', kind: 'cell', target: 'table', response: 'filter', origin: 'declared', mapping: [{ from: 'region', to: 'area' }] }] };
    const cellMapped = selectionForView(cellSel, 'table', 'intersect', cellGraph);
    expect(cellMapped.clauses.get('heat')?.fields).toEqual(['price', 'area']); // price unmapped keeps its name
    const whole = selectionForView(sels, null, 'intersect', graph([]));
    expect(whole.clauses.size).toBe(3);
  });

  it('a mirror edge outlines a longer list of values than one call takes arguments', () => {
    const values = Array.from({ length: 200_000 }, (_, i) => i);
    const mirrored = selectionForView([{ viewId: 'bar', field: 'id', kind: 'match', value: { values } }], 'table', 'intersect', graph([edge('bar', 'match' as 'point', 'table', 'mirror')]));
    expect(selfSelectedSet(mirrored)).toEqual({ values, exclude: false });
  });
  it('a mirror edge outlines the source values in a view with no clause of its own; the view\'s own clause wins when it has one', () => {
    const mirrored = selectionForView(sels, 'table', 'intersect', graph([edge('bar', 'point', 'table', 'mirror'), edge('map', 'point', 'table', 'mirror'), edge('line', 'interval', 'table', 'mirror')]));
    expect(selfSelectedSet(mirrored)).toEqual({ values: ['A', 'North'], exclude: false }); // an interval has no values to mirror
    expect(rows.filter(keepPredicate(mirrored))).toHaveLength(3); // a mirror never filters
    const own = selectionForView([...sels, { viewId: 'table', field: 'id', kind: 'point', value: 'r1' }], 'table', 'intersect', graph([edge('bar', 'point', 'table', 'mirror')]));
    expect(selfSelectedSet(own)).toEqual({ values: ['r1'], exclude: false });
    const excludedMirror = selectionForView([{ viewId: 'bar', field: 'category', kind: 'match', value: { values: ['A'], exclude: true } }], 'table', 'intersect', graph([edge('bar', 'match' as 'point', 'table', 'mirror')]));
    expect(selfSelectedSet(excludedMirror)).toEqual({ values: [], exclude: false }); // an exclude-set has nothing to outline
  });

  it('a navigate edge hands the target the source interval as a viewport, and never filters', () => {
    // the view's OWN clause comes first so the fold must step over it (it is never a viewport for itself)
    const nav = selectionForView([{ viewId: 'table', field: 't', kind: 'interval', value: ['2026-01-01', '2026-01-02'] }, ...sels], 'table', 'intersect', graph([edge('line', 'interval', 'table', 'navigate'), edge('bar', 'point', 'table', 'navigate')]));
    expect(navigateDomain(nav)).toEqual({ field: 't', range: ['2026-01-15', '2026-03-15'] });
    expect(rows.filter(keepPredicate(nav))).toHaveLength(3);
    expect(rows.filter(brightPredicate(nav))).toHaveLength(3);
    expect(navigateDomain(selectionForView(sels, 'table', 'intersect', graph([edge('bar', 'point', 'table', 'navigate')])))).toBeNull(); // a point cannot be a viewport
    expect(navigateDomain(selectionForView([{ viewId: 'line', field: 't', kind: 'interval', value: null }], 'table', 'intersect', graph([edge('line', 'interval', 'table', 'navigate')])))).toBeNull(); // cleared
  });
});

// ── protocol 1.3: the walk ────────────────────────────────────────────────────

/** Two edge rows over the same three nodes the walk tests use. */
const TIES = [
  { id: 'e1', source: 'flu', target: 'cold' },
  { id: 'e2', source: 'cold', target: 'strep' },
  { id: 'e3', source: 'measles', target: 'mumps' },
];

const walkBody = (over: Record<string, unknown> = {}): unknown => ({ seed: 'flu', derivation: 'ego', hops: 1, ids: ['flu', 'cold'], ...over });
const walkSel = (value: unknown, fields?: readonly [string, string]): SelectionView[] => [
  { viewId: 'net~edges', field: 'source ↔ target', kind: 'neighbourhood', value, ...(fields ? { fields } : {}) },
];

describe('the neighbourhood arm of clausePredicate — the induced ego subgraph on the rail', () => {
  it('keeps a row only when BOTH endpoints are in the walked set, and agrees with the interpreter', () => {
    const keep = clausePredicate('neighbourhood', 'source ↔ target', walkBody(), ['source', 'target']);
    // e2 (cold→strep) leaves the set, exactly as the chart draws it dim; e3 never touches it
    expect(TIES.filter(keep).map((r) => r.id)).toEqual(['e1']);
    for (const row of TIES) {
      expect(keep(row)).toBe(matchesClause(row, clauseFromWire('neighbourhood', 'source ↔ target', walkBody(), ['source', 'target'])));
    }
  });

  it('a nullish id is kept by no walk — `IN (NULL)` is not `IS NULL`, the library filter\'s own law', () => {
    const keep = clausePredicate('neighbourhood', 'source ↔ target', walkBody({ ids: [null, 'flu'] }), ['source', 'target']);
    expect(TIES.filter(keep)).toEqual([]);
    expect(keep({ source: null, target: null })).toBe(false);
  });

  it('an empty walk keeps NOTHING; a cleared one (and a body with no ids, or no pair) keeps everything', () => {
    expect(TIES.filter(clausePredicate('neighbourhood', 'l', walkBody({ ids: [] }), ['source', 'target']))).toEqual([]);
    for (const value of [null, walkBody({ ids: undefined }), 'nonsense']) {
      expect(TIES.filter(clausePredicate('neighbourhood', 'l', value, ['source', 'target']))).toHaveLength(3);
    }
    expect(TIES.filter(clausePredicate('neighbourhood', 'l', walkBody()))).toHaveLength(3); // the pair never arrived
  });

  it('the delegation check runs over the walk too — the same reading, evaluated the other way', () => {
    // over rows that CARRY both endpoint columns (`sameAsInterpreted` walks ROWS, which carry
    // neither — there the interpreter was never meant to be asked, see the missing-column law)
    for (const value of [walkBody(), null]) {
      const compiled = clausePredicate('neighbourhood', 'source ↔ target', value, ['source', 'target']);
      const clause = clauseFromWire('neighbourhood', 'source ↔ target', value, ['source', 'target']);
      for (const row of TIES) expect(compiled(row), `walk ${JSON.stringify(value)} on ${row.id}`).toBe(matchesClause(row, clause));
    }
    // and a row with NO endpoint column is kept by the walk, not dropped: it cannot be shown outside the subgraph
    expect(ROWS.every(clausePredicate('neighbourhood', 'source ↔ target', walkBody(), ['source', 'target']))).toBe(true);
  });
});

describe('selfSelectedNeighbourhood — the walk in force on this frame', () => {
  it('reads the view\'s OWN walk: the endpoint pair, the question and the set it recorded', () => {
    const sel = selectionForView(walkSel(walkBody(), ['source', 'target']), 'net~edges');
    expect(selfSelectedNeighbourhood(sel)).toEqual({ fields: ['source', 'target'], seed: 'flu', derivation: 'ego', hops: 1, ids: ['flu', 'cold'] });
  });

  it('reads a walk that REACHED this view — on a node-link the nodes draw what the edges asked', () => {
    const sel = selectionForView(walkSel(walkBody(), ['source', 'target']), 'net~nodes');
    expect(selfSelectedNeighbourhood(sel)?.seed).toBe('flu');
    // its own clause, when it has one of another kind, does not hide the walk that arrived
    const both = selectionForView([...walkSel(walkBody(), ['source', 'target']), { viewId: 'net~nodes', field: 'disease', kind: 'point', value: 'flu' }], 'net~nodes');
    expect(selfSelectedNeighbourhood(both)?.ids).toEqual(['flu', 'cold']);
  });

  it('a body that names a derivation or a distance this build does not mint still reads by its RECORDED ids', () => {
    const odd = selectionForView(walkSel(walkBody({ derivation: 7, hops: '2' }), ['source', 'target']), 'net~edges');
    expect(selfSelectedNeighbourhood(odd)).toMatchObject({ derivation: 'ego', hops: 1, ids: ['flu', 'cold'] });
    const two = selectionForView(walkSel(walkBody({ derivation: 'two-hop', hops: 2 }), ['source', 'target']), 'net~edges');
    expect(selfSelectedNeighbourhood(two)).toMatchObject({ derivation: 'two-hop', hops: 2 });
  });

  it('null when there is no walk at all, when it was cleared, when the pair was lost, or when it carries no set', () => {
    expect(selfSelectedNeighbourhood(selectionForView([], 'net~nodes'))).toBeNull();
    expect(selfSelectedNeighbourhood(selectionForView([{ viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' }], 'net~nodes'))).toBeNull();
    expect(selfSelectedNeighbourhood(selectionForView(walkSel(null, ['source', 'target']), 'net~edges'))).toBeNull();
    expect(selfSelectedNeighbourhood(selectionForView(walkSel(walkBody()), 'net~edges'))).toBeNull(); // pair lost
    expect(selfSelectedNeighbourhood(selectionForView(walkSel(walkBody({ ids: undefined }), ['source', 'target']), 'net~edges'))).toBeNull();
  });

  it('a whole-dashboard fold has no self to exclude, and the walk in it is still the walk in force', () => {
    // deliberately UNLIKE its point/interval/cell siblings, which answer about
    // the consuming view's own clause and have nothing to say without one: this
    // reader answers about the FRAME, and a fold with no self is the whole frame
    expect(selfSelectedNeighbourhood(selectionForView(walkSel(walkBody(), ['source', 'target']), null))?.seed).toBe('flu');
  });
});
