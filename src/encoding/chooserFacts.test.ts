/**
 * THE CHOOSER READS EVERY FACT IT IS HANDED — and says which one decided.
 *
 * | case | before | after |
 * |---|---|---|
 * | a column with no value in any row (`nonMissing: 0`) | a bar was built on it: an empty chart | never proposed, under any recommender; `notEnumerated` names it |
 * | a column with a value in 10 of 315 rows, beside full columns | a scatter and a histogram were built on it first | offered after every column that covers the rows; the reason says "only 10 of 315 rows have a value" |
 * | text whose values are nearly all different (a note per row) | a bar of it first: one bar per row, labels nobody reads | offered at the end on every channel, with the count in the reason |
 * | a number column declared a `dimension` (a cluster id) | refused by every channel that needs a discrete column | accepted there, and not called "continuous" in a reason |
 * | a column declared a `note` | proposed like any string | never proposed; `notEnumerated` names it |
 * | a host hands no counts | silent about coverage | proposed as before, and the reason says the count was not given |
 * | a host's own ranking (prefer a measured value over a predicted one) | the facet carried no `origin` to rank by | the declared `origin` reaches the facet, the host's rule ranks by it, and its sentence is the reason |
 *
 * Generated cases below draw random tables with a seeded generator and check
 * each claim against an oracle computed from the counts directly, never from
 * the code under test.
 */
import { describe, expect, it } from 'vitest';
import type { ColumnFacet, ColumnRole, ColumnType } from '../data/types.js';
import {
  COVERAGE_SENTENCES,
  OFFER_SENTENCES,
  RANKING_POLICY,
  SPARSE_SHARE,
  coverageOf,
  policyRecommender,
  proposeCharts,
  whatFits,
} from './index.js';
import type { Fit, FitColumn, ProposalKind, RankingRule, Recommender } from './index.js';

const fill = (template: string, slots: Readonly<Record<string, string>>): string => template.replace(/\{(\w+)\}/g, (whole, key: string) => slots[key] ?? whole);

/** The kinds a small host draws: a scatter, a histogram, and a bar that binds one column and counts rows. */
const HOST_KINDS: readonly ProposalKind[] = [
  { chartKind: 'scatter', channels: ['x', 'y'] },
  { chartKind: 'histogram', channels: ['x'] },
  { chartKind: 'bar', channels: ['x'] },
];
const ROWS = 315;
const full = (name: string, type: ColumnType, cardinality: number, extra: Partial<FitColumn> = {}): FitColumn => ({ name, type, cardinality, nonMissing: ROWS, rows: ROWS, ...extra });
const firstOf = (columns: readonly FitColumn[], kind: ProposalKind) => proposeCharts({ columns, kinds: [kind], limit: 1 }).proposals[0];

describe('the four faults, each on a small table', () => {
  it('a column with no values is never bound — the bar takes the column that has them, and the empty one is named', () => {
    const columns: FitColumn[] = [
      { name: 'blank_tag', type: 'string', cardinality: 0, nonMissing: 0, rows: ROWS },
      full('kind', 'string', 4),
      full('amount', 'number', 200),
    ];
    const bar = firstOf(columns, HOST_KINDS[2]!)!;
    expect(bar.channels).toEqual({ x: 'kind' });
    const all = proposeCharts({ columns, limit: 50 });
    expect(all.proposals.flatMap((p) => Object.values(p.channels))).not.toContain('blank_tag');
    expect(all.notEnumerated[0]).toBe(fill(OFFER_SENTENCES.empty, { column: 'blank_tag' }));
  });

  it('a column with values in 10 of 315 rows goes behind every full column — the reason names the count', () => {
    const columns: FitColumn[] = [
      { name: 'rare_score', type: 'number', cardinality: 10, nonMissing: 10, rows: ROWS },
      full('mass', 'number', 300),
      full('length', 'number', 290),
    ];
    expect(firstOf(columns, HOST_KINDS[1]!)!.channels).toEqual({ x: 'mass' });
    expect(firstOf(columns, HOST_KINDS[0]!)!.channels).toEqual({ x: 'mass', y: 'length' });
    const histogram = proposeCharts({ columns, kinds: [HOST_KINDS[1]!] }).proposals;
    expect(histogram.map((p) => p.channels['x'])).toEqual(['mass', 'length', 'rare_score']);
    expect(histogram[2]!.reasons['x']).toContain('only 10 of 315 rows have a value, fewer than half, so "rare_score" is offered after every column that covers the rows');
    expect(histogram[0]!.reasons['x']).toContain('315 of 315 rows have a value');
  });

  it('text that is nearly all different is not the bar\'s first category — the column that repeats is', () => {
    const columns: FitColumn[] = [
      full('remark', 'string', ROWS),
      full('tier', 'string', 3),
    ];
    const bars = proposeCharts({ columns, kinds: [HOST_KINDS[2]!] }).proposals;
    expect(bars.map((p) => p.channels['x'])).toEqual(['tier', 'remark']);
    expect(bars[1]!.reasons['x']).toContain('"remark" holds 315 different values in 315 cells, so nearly every value is different');
    // and the reported shape — twenty long notes in 315 rows — is behind on BOTH counts
    const sparseNotes: FitColumn[] = [{ name: 'remark', type: 'string', cardinality: 20, nonMissing: 20, rows: ROWS }, full('tier', 'string', 3)];
    expect(firstOf(sparseNotes, HOST_KINDS[2]!)!.channels).toEqual({ x: 'tier' });
  });

  it('a number column declared a dimension is offered as a category', () => {
    const columns: FitColumn[] = [full('cluster', 'number', 6, { role: 'dimension' }), full('score', 'number', 250)];
    // the host's bar binds one column; before, nothing fit it and no bar was offered at all
    expect(firstOf(columns, HOST_KINDS[2]!)!.channels).toEqual({ x: 'cluster' });
    // the library's own bar: the cluster on x, the score on y
    expect(firstOf(columns, { chartKind: 'bar', channels: ['x', 'y'] })!.channels).toEqual({ x: 'cluster', y: 'score' });
    // and on a line's x it is not called continuous: the person said it has no order to read
    const lineX = proposeCharts({ columns, kinds: [{ chartKind: 'line', channels: ['x', 'y'] }] }).proposals[0]!;
    expect(lineX.channels['x']).toBe('score');
  });
});

describe('the role for free text, and the declared facts', () => {
  it('a declared note is never proposed, even where it is the only column that fits', () => {
    const columns: FitColumn[] = [{ name: 'comment', type: 'string', role: 'note' }, { name: 'n', type: 'number' }];
    const { proposals, notEnumerated } = proposeCharts({ columns, kinds: [HOST_KINDS[2]!] });
    expect(proposals).toEqual([]);
    expect(notEnumerated).toEqual([fill(OFFER_SENTENCES.note, { column: 'comment' })]);
    // a picker that asks whatFits still sees it, last, with the reason
    const fits = whatFits({ columns, chartKind: 'line', channels: ['color'], ports: { recommender: policyRecommender() } })['color']!;
    expect(fits.find((f) => f.field === 'comment')!.reason).toContain('"comment" is a declared note');
  });

  it('a date declared a dimension is NOT widened onto a category channel — the rule is about numbers', () => {
    const columns: FitColumn[] = [{ name: 'week', type: 'date', role: 'dimension' }];
    expect(whatFits({ columns, chartKind: 'bar', channels: ['x'] })['x']![0]!.ok).toBe(false);
    expect(whatFits({ columns: [{ name: 'tier', type: 'number', role: 'dimension' }], chartKind: 'bar', channels: ['x'] })['x']![0]!.ok).toBe(true);
    // a number with no role, or a measure, is still refused where a discrete column is needed
    expect(whatFits({ columns: [{ name: 'n', type: 'number' }], chartKind: 'bar', channels: ['x'] })['x']![0]!.ok).toBe(false);
    expect(whatFits({ columns: [{ name: 'n', type: 'number', role: 'measure' }], chartKind: 'heatmap', channels: ['x'] })['x']![0]!.ok).toBe(false);
  });
});

describe('coverage, read and said', () => {
  const at = (over: Partial<ColumnFacet>): ColumnFacet => ({ field: 'v', type: 'number', ...over });
  it.each([
    ['nothing given', {}, false, fill(COVERAGE_SENTENCES.notGiven, { column: 'v' })],
    ['cells counted, rows not given', { nonMissing: 7 }, false, fill(COVERAGE_SENTENCES.noRows, { nonMissing: '7' })],
    ['no value, rows not given', { nonMissing: 0 }, true, fill(COVERAGE_SENTENCES.empty, { column: 'v' })],
    ['no value in 9 rows', { nonMissing: 0, rows: 9 }, true, fill(COVERAGE_SENTENCES.empty, { column: 'v' })],
    ['10 of 315', { nonMissing: 10, rows: 315 }, true, fill(COVERAGE_SENTENCES.sparse, { nonMissing: '10', rows: '315', column: 'v' })],
    ['exactly half', { nonMissing: 5, rows: 10 }, false, fill(COVERAGE_SENTENCES.covers, { nonMissing: '5', rows: '10' })],
    ['every row', { nonMissing: 315, rows: 315 }, false, fill(COVERAGE_SENTENCES.covers, { nonMissing: '315', rows: '315' })],
  ] as const)('%s', (_name, over, after, clause) => {
    expect(coverageOf(at(over))).toEqual({ after, clause });
  });

  it('every reason the default gives ends with what coverage read', () => {
    const fits = whatFits({ columns: [full('a', 'number', 9), { name: 'b', type: 'number' }], chartKind: 'histogram', channels: ['x'], ports: { recommender: policyRecommender() } })['x']!;
    expect(fits.map((f) => f.reason!.split('; ').at(-1))).toEqual(['315 of 315 rows have a value', COVERAGE_SENTENCES.notGiven]);
  });
});

// ── generated tables ─────────────────────────────────────────────────────────

/** A small seeded generator, so a failure can be replayed by its seed. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES: readonly ColumnType[] = ['number', 'string', 'date', 'boolean'];
const ROLES: readonly (ColumnRole | undefined)[] = [undefined, undefined, 'dimension', 'measure', 'identifier', 'note'];
const ORIGINS = [undefined, 'measured', 'predicted', 'derived'] as const;

/** A random table: 2–7 columns, random counts (sometimes withheld), random roles and origins. `narrow` draws from fewer types and roles, so two columns share both more often. */
function randomTable(seed: number, narrow = false): FitColumn[] {
  const r = mulberry32(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
  const types = narrow ? TYPES.slice(0, 2) : TYPES;
  const roles = narrow ? ROLES.slice(0, 3) : ROLES;
  const rows = 1 + Math.floor(r() * 400);
  const n = 2 + Math.floor(r() * 6);
  return Array.from({ length: n }, (_, i): FitColumn => {
    const counted = r() < 0.8;
    const nonMissing = r() < 0.15 ? 0 : r() < 0.3 ? Math.floor(r() * (rows / 2)) : rows - Math.floor(r() * (rows / 4));
    const cardinality = nonMissing === 0 ? 0 : 1 + Math.floor(r() * nonMissing);
    const role = pick(roles);
    const origin = pick(ORIGINS);
    return {
      name: `c${i}`,
      type: pick(types),
      ...(role === undefined ? {} : { role }),
      ...(origin === undefined ? {} : { origin }),
      ...(counted ? { nonMissing, cardinality, ...(r() < 0.85 ? { rows } : {}) } : {}),
    };
  });
}

const SEEDS = Array.from({ length: 300 }, (_, i) => 1000 + i);
/** The oracle's own reading of the counts — written from the ruling, not from `coverageOf`. */
const isFull = (c: FitColumn): boolean => c.rows !== undefined && c.nonMissing === c.rows && c.rows > 0;
const isSparse = (c: FitColumn): boolean => c.nonMissing === 0 || (c.rows !== undefined && c.nonMissing !== undefined && c.nonMissing / c.rows < SPARSE_SHARE);

/** A host's own ranking: the reverse of the table's order, with its own sentence — a strategy that knows nothing of coverage. */
const reverseRanking: Recommender = {
  rank: (_channel: string, fits: readonly Fit[]) => [...fits].reverse().map((f) => ({ ...f, reason: `"${f.field}" is offered by this host's reverse ranking` })),
};

describe('generated: for random tables, counts and roles', () => {
  it('no proposal binds a column with no values or a declared note — under the default ranking and under a host\'s own', () => {
    for (const seed of SEEDS) {
      const columns = randomTable(seed);
      const never = new Set(columns.filter((c) => c.nonMissing === 0 || c.role === 'note').map((c) => c.name));
      for (const ports of [undefined, { recommender: reverseRanking }]) {
        const { proposals, notEnumerated } = proposeCharts({ columns, limit: 100, ...(ports === undefined ? {} : { ports }) });
        for (const p of proposals) for (const field of Object.values(p.channels)) expect([seed, field, never.has(field)]).toEqual([seed, field, false]);
        expect(notEnumerated.filter((s) => s.includes('so no chart was proposed with it'))).toHaveLength(never.size);
      }
    }
  });

  it('a full-coverage column always ranks before a sparse one of the same type and role', () => {
    let pairs = 0;
    for (const seed of Array.from({ length: 1500 }, (_, i) => 5000 + i)) {
      const columns = randomTable(seed, true);
      const byName = new Map(columns.map((c) => [c.name, c] as const));
      for (const kind of HOST_KINDS) {
        const fits = whatFits({ columns, chartKind: kind.chartKind, channels: kind.channels, ports: { recommender: policyRecommender() } });
        for (const channel of kind.channels) {
          const order = fits[channel]!.filter((f) => f.ok).map((f) => byName.get(f.field)!);
          order.forEach((a, i) =>
            order.slice(i + 1).forEach((b) => {
              if (a.type !== b.type || a.role !== b.role) return;
              if (isSparse(a) && isFull(b)) throw new Error(`seed ${seed}: sparse "${a.name}" ranked before full "${b.name}" on ${kind.chartKind}.${channel}`);
              if (isFull(a) && isSparse(b)) pairs += 1;
            }),
          );
        }
      }
    }
    expect(pairs).toBeGreaterThan(80); // the generator does reach the case it is about
  });

  it('the same input gives the same output, and columns placed equally keep the order they were handed in', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      const columns = randomTable(seed);
      const once = proposeCharts({ columns, limit: 100 });
      expect(proposeCharts({ columns: structuredClone(columns), limit: 100 })).toEqual(once);
      // two copies of one column under two names: the first handed in is offered first, everywhere
      const twin: FitColumn[] = [...columns, { ...columns[0]!, name: 'twin_a' }, { ...columns[0]!, name: 'twin_b' }];
      for (const kind of HOST_KINDS) {
        const fits = whatFits({ columns: twin, chartKind: kind.chartKind, channels: kind.channels, ports: { recommender: policyRecommender() } });
        for (const channel of kind.channels) {
          const names = fits[channel]!.map((f) => f.field);
          expect(names.indexOf('twin_a')).toBeLessThan(names.indexOf('twin_b'));
        }
      }
    }
  });

  it('a host\'s own ranking strategy is honoured, and its choice is named in the reason', () => {
    // the host prefers a measured value over a predicted one — its own rule, slotted ahead of the shipped policy
    const measuredFirst: RankingRule = { id: 'measured-first', when: (f) => f.origin === 'measured', place: 'first', because: '"{column}" is {origin}, and this host prefers a measured value' };
    const recommender = policyRecommender([measuredFirst, ...RANKING_POLICY]);
    let checked = 0;
    for (const seed of SEEDS) {
      const columns = randomTable(seed);
      const byName = new Map(columns.map((c) => [c.name, c] as const));
      const { proposals } = proposeCharts({ columns, kinds: [HOST_KINDS[1]!], ports: { recommender }, limit: 1 });
      const first = proposals[0];
      if (first === undefined) continue;
      const chosen = byName.get(first.channels['x']!)!;
      // the oracle: among the columns the chooser may offer on a histogram's x that cover the rows, is any measured?
      const offerable = whatFits({ columns, chartKind: 'histogram', channels: ['x'] })['x']!
        .filter((f) => f.ok)
        .map((f) => byName.get(f.field)!)
        .filter((c) => c.nonMissing !== 0 && c.role !== 'note' && !isSparse(c));
      if (offerable.some((c) => c.origin === 'measured')) {
        checked += 1;
        expect([seed, chosen.origin]).toEqual([seed, 'measured']);
        expect(first.reasons['x']).toContain(`"${chosen.name}" is measured, and this host prefers a measured value`);
      }
      // a whole strategy of the host's own: its sentence is the reason, word for word
      const reversed = proposeCharts({ columns, kinds: [HOST_KINDS[1]!], ports: { recommender: reverseRanking }, limit: 1 }).proposals[0];
      if (reversed !== undefined) expect(reversed.reasons['x']).toContain(`"${reversed.channels['x']}" is offered by this host's reverse ranking`);
    }
    expect(checked).toBeGreaterThan(20);
  });
});
