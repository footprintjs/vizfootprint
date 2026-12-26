// @vitest-environment node
//
// The plain-language compare normalizer: every FoldEntry kind reads as words a
// non-developer understands, and every defensive wire arm (a compare arriving
// as poll JSON) is exercised — missing gap detail, absent diff arrays, unknown
// value shapes.
import { describe, it, expect } from 'vitest';
import { mapCompareResult, entryLabel, entryDetail } from './compareView.js';

const SEL_POINT = { kind: 'selection', viewId: 'bar', clause: { kind: 'point', field: 'category', value: 'Formal' }, commitId: 'c1' } as const;
const SEL_RANGE = { kind: 'selection', viewId: 'scatter', clause: { kind: 'interval', field: 'price', value: [30, 210] }, commitId: 'c2' } as const;
const SEL_CLEAR = { kind: 'selection', viewId: 'scatter', clause: { kind: 'interval', field: 'price', value: null }, commitId: 'c3' } as const;
const ENC = { kind: 'encoding', viewId: 'scatter', channel: 'x', field: 'x', value: 'price', commitId: 'c4' } as const;
// the test lane's value is the ACT — `{ id, table, pValue }` — so a replay can re-perform it
const TEST = { kind: 'analysis', analysisId: 'correlation', field: 'pValue', value: { id: 'correlation', table: 'data', pValue: 0.004 }, commitId: 'c5' } as const;
const TRANSFORM = { kind: 'analysis', analysisId: 'cluster', field: '__analysis__', value: 'done', commitId: 'c6' } as const;

describe('entryLabel / entryDetail — plain language for each fold-entry kind', () => {
  it('selections read as "field is value" / "field lo – hi" / "filter cleared"', () => {
    expect(entryLabel(SEL_POINT)).toBe('bar');
    expect(entryDetail(SEL_POINT)).toBe('category is Formal');
    expect(entryDetail(SEL_RANGE)).toBe('price 30 – 210');
    expect(entryDetail(SEL_CLEAR)).toBe('price filter cleared');
  });

  it('encodings read as "channel axis shows field"; analyses surface p when numeric', () => {
    expect(entryLabel(ENC)).toBe('scatter');
    expect(entryDetail(ENC)).toBe('x axis shows price');
    expect(entryLabel(TEST)).toBe('correlation');
    expect(entryDetail(TEST)).toBe('test ran (p = 0.0040)');
    expect(entryDetail(TRANSFORM)).toBe('ran');
  });

  it('a tiny p reads as a bound — plain words, never a float dump and never "p = 0"', () => {
    expect(entryDetail({ kind: 'analysis', analysisId: 'corr', field: 'pValue', value: { id: 'corr', table: 'data', pValue: 0.00001855381883775209 } })).toBe('test ran (p < 0.0001)');
    expect(entryDetail({ kind: 'analysis', analysisId: 'corr', field: 'pValue', value: { id: 'corr', table: 'data', pValue: 0 } })).toBe('test ran (p < 0.0001)');
    // the shape before this law — a bare number on the lane — is not read as a p any more
    expect(entryDetail({ kind: 'analysis', analysisId: 'corr', field: 'pValue', value: 0.004 })).toBe('ran');
    expect(entryDetail({ kind: 'analysis', analysisId: 'corr', field: 'pValue', value: null })).toBe('ran');
  });

  it('a run over rows that the app handed in says so: two of them are listed as a change, whatever their numbers', () => {
    expect(entryDetail({ kind: 'analysis', analysisId: 'cluster', field: '__analysis__', value: { id: 'cluster', table: 'data', rows: 'given' } })).toBe('ran over rows that the app handed in');
    expect(entryDetail({ kind: 'analysis', analysisId: 'corr', field: 'pValue', value: { id: 'corr', table: 'data', rows: 'given', pValue: 0.004 } })).toBe('test ran (p = 0.0040) over rows that the app handed in');
  });

  it.each<[string, unknown, string]>([
    ['the columns that its rows had, where they were the table\'s with some of them left out', { columns: ['id', 'cases'] }, 'ran over the table\'s rows with only these columns: id, cases'],
    ['that they had none', { columns: [] }, 'ran over the table\'s rows with no columns'],
    ['nothing for a word that is none', { columns: 'id' }, 'ran'],
    ['nothing where it read the table itself', undefined, 'ran'],
  ])('a run says %s', (_, rows, words) => {
    expect(entryDetail({ kind: 'analysis', analysisId: 'cluster', field: '__analysis__', value: { id: 'cluster', table: 'data', rows } })).toBe(words);
  });

  it('defensive wire arms: missing viewId/analysisId/clause/channel and non-scalar values stay safe words', () => {
    expect(entryLabel({ kind: 'selection' })).toBe('view');
    expect(entryLabel({ kind: 'analysis' })).toBe('analysis');
    expect(entryDetail({ kind: 'selection' })).toBe('a selection'); // no clause on the wire
    expect(entryDetail({ kind: 'encoding', value: 'price' })).toBe('? axis shows price'); // no channel
    // word(): null/undefined → '—'; an object value never dumps
    expect(entryDetail({ kind: 'selection', clause: { kind: 'point', field: 'f', value: undefined } })).toBe('f is —');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'point', field: 'f', value: { deep: true } } })).toBe('f is a value');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'f', value: [null, 9] } })).toBe('f up to 9');
  });
});

describe('entryDetail — FILTER-1: half-open interval bounds read as "at least"/"up to"', () => {
  it('a lower-bound-only interval ([lo, null]) reads "at least lo"', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'price', value: [150, null] } })).toBe('price at least 150');
  });

  it('an upper-bound-only interval ([null, hi]) reads "up to hi"', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'price', value: [null, 150] } })).toBe('price up to 150');
  });

  // CHANGED ON PURPOSE (a date-only end says its moment): a kept high end said the bare day, "up to 2026-05-31",
  // which reads as the whole of the 31st and keeps only its first moment
  it('a half-open DATE interval reads in the same words, a kept high day with the moment it is', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'date', value: [null, '2026-05-31'] } })).toBe('date up to 2026-05-31 00:00 UTC');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'date', value: ['2026-05-01', null] } })).toBe('date at least 2026-05-01');
  });

  it('a full [lo, hi] interval reads "lo – hi", the words of every other reader', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'date', value: ['2026-05-01', '2026-05-31'] } })).toBe(
      'date 2026-05-01 – 2026-05-31 00:00 UTC',
    );
  });
});

describe('entryDetail — a range is said by the library\'s one owner of range words', () => {
  it('a pressed bar, an end that leaves its value out, and a cell side holding one', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'price', value: [20, { exclusive: 30 }] } })).toBe('price at least 20, less than 30');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'price', value: [{ exclusive: 150 }, null] } })).toBe('price more than 150');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'day', value: ['2026-01-01', { exclusive: '2026-02-01' }] } })).toBe('day from 2026-01-01, before 2026-02-01');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'cell', field: 'a × b', fields: ['a', 'b'], value: [[20, { exclusive: 30 }], 'q'] } })).toBe('a at least 20, less than 30 and b is q');
  });

  it('an end it cannot say is said end by end, never dumped', () => {
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'f', value: [true, null] } })).toBe('f true – —');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'f', value: [{ deep: 1 }, { exclusive: 2 }] } })).toBe('f a value – 2');
    // CHANGED ON PURPOSE (a stored range says its reading): no bound on either side was "f — – —"; the one owner says it now
    expect(entryDetail({ kind: 'selection', clause: { kind: 'interval', field: 'f', value: [null, null] } })).toBe('f any value (no bound on either side)');
    expect(entryDetail({ kind: 'selection', clause: { kind: 'cell', field: 'a × b', fields: ['a', 'b'], value: [[null, null], 'q'] } })).toBe('a any value (no bound on either side) and b is q');
  });
});

describe('mapCompareResult', () => {
  it('normalizes a full ok result: sides, ancestor, changed with per-side words, only-lists', () => {
    const v = mapCompareResult({
      ok: true,
      a: { ref: 'main', tip: 't1', rows: 12 },
      b: { ref: 'premium', tip: 't2', rows: null },
      ancestor: 'c0',
      changed: [{ key: 'selection|scatter', a: SEL_RANGE, b: { ...SEL_RANGE, clause: { kind: 'interval', field: 'price', value: [120, 220] } } }],
      onlyA: [{ key: 'analysis|correlation', value: TEST }],
      onlyB: [{ key: 'encoding|scatter|x', value: ENC }],
    });
    expect(v).toEqual({
      ok: true,
      a: { ref: 'main', tip: 't1', rows: 12 },
      b: { ref: 'premium', tip: 't2', rows: null },
      ancestor: 'c0',
      changed: [{ key: 'selection|scatter', kind: 'selection', label: 'scatter', a: 'price 30 – 210', b: 'price 120 – 220' }],
      onlyA: [{ key: 'analysis|correlation', kind: 'analysis', label: 'correlation', detail: 'test ran (p = 0.0040)' }],
      onlyB: [{ key: 'encoding|scatter|x', kind: 'encoding', label: 'scatter', detail: 'x axis shows price' }],
    });
  });

  it('fills absent diff arrays and a missing ancestor defensively (sparse poll JSON)', () => {
    const v = mapCompareResult({ ok: true, a: { ref: 'a', tip: 'a', rows: null }, b: { ref: 'b', tip: 'b', rows: null } });
    expect(v).toEqual({ ok: true, a: { ref: 'a', tip: 'a', rows: null }, b: { ref: 'b', tip: 'b', rows: null }, ancestor: null, changed: [], onlyA: [], onlyB: [] });
  });

  it('a rejected compare keeps the gap detail as the honest reason, with a fallback', () => {
    expect(mapCompareResult({ ok: false, gap: { detail: 'unknown path or commit id(s): zz' } })).toEqual({ ok: false, reason: 'unknown path or commit id(s): zz' });
    expect(mapCompareResult({ ok: false })).toEqual({ ok: false, reason: 'compare failed' });
  });
});

describe('D30 — a cell selection entry in plain words', () => {
  it('renders both sides joined with "and" (interval + point, half-open included)', () => {
    expect(
      entryDetail({
        kind: 'selection',
        viewId: 'heatmap',
        clause: { kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: [[100, 150], 'Formal'] },
      }),
    ).toBe('price 100 – 150 and category is Formal');
    expect(
      entryDetail({
        kind: 'selection',
        viewId: 'heatmap',
        clause: { kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: [[150, null], 'Formal'] },
      }),
    ).toBe('price at least 150 and category is Formal');
    expect(
      entryDetail({
        kind: 'selection',
        viewId: 'heatmap',
        clause: { kind: 'cell', field: 'date × category', fields: ['date', 'category'], value: [[null, '2026-05-31'], 'Party'] },
      }),
    ).toBe('date up to 2026-05-31 00:00 UTC and category is Party');
    expect(
      entryDetail({
        kind: 'selection',
        viewId: 'heatmap',
        clause: { kind: 'cell', field: 'category × rating', fields: ['category', 'rating'], value: ['Formal', 5] },
      }),
    ).toBe('category is Formal and rating is 5');
  });

  it('a cleared cell — or one that lost its pair — reads honestly, never a guessed split', () => {
    expect(
      entryDetail({ kind: 'selection', viewId: 'heatmap', clause: { kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: null } }),
    ).toBe('price × category cell cleared');
    expect(
      entryDetail({ kind: 'selection', viewId: 'heatmap', clause: { kind: 'cell', field: 'price × category', value: [[1, 2], 'x'] } }),
    ).toBe('price × category cell cleared');
  });
});

describe('entryDetail — match (SET-1)', () => {
  const entry = (value: unknown) => ({ kind: 'selection' as const, viewId: 'bar', clause: { kind: 'match' as const, field: 'category', value }, commitId: 'c1' });
  it('reads "in {…}" / "not in {…}" — the chips\' and the commit log\'s own words; a cleared match says so', () => {
    expect(entryDetail(entry({ values: ['A', 'B'] }))).toBe('category in {A, B}');
    expect(entryDetail(entry({ values: ['A'], exclude: true }))).toBe('category not in {A}');
    expect(entryDetail(entry(null))).toBe('category match cleared');
    expect(entryDetail(entry({}))).toBe('category in {}');
  });
});

describe('entryDetail — a link entry (layer 4)', () => {
  it('names the edge; a bare link entry says so', () => {
    expect(entryDetail({ kind: 'link', edgeId: 'map:point→bar', link: { source: 'map', kind: 'point', target: 'bar', response: 'highlight' }, commitId: 'l1' })).toBe('map point → bar: highlight');
    expect(entryDetail({ kind: 'link', edgeId: 'map:point→bar', commitId: 'l1' })).toBe('a link edit');
  });
});

describe('the prose plane in a compare', () => {
  it('names the slot and reads the words', () => {
    expect(entryLabel({ kind: 'prose', viewId: 'map', slot: 'caption' })).toBe('map.caption');
    expect(entryLabel({ kind: 'prose' })).toBe('view.words');
    expect(entryDetail({ kind: 'prose', viewId: 'map', slot: 'caption', record: { text: 'Oklahoma leads.', author: { kind: 'agent' } } })).toBe('says "Oklahoma leads." (agent)');
    expect(entryDetail({ kind: 'prose', viewId: 'map', slot: 'howToRead', record: { author: { kind: 'derived' } } })).toBe('words derived (derived)');
    expect(entryDetail({ kind: 'prose', viewId: 'map', slot: 'title', record: null })).toBe('words derived');
  });
});
