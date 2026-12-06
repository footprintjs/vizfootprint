/**
 * A COLUMN OF ONE VALUE IS OFFERED LAST — the default policy's `one-value-last`.
 *
 * | case | today | after |
 * |---|---|---|
 * | a number column holding one value (a spread of 0.0 in every row), on any axis (line, scatter, histogram x/y) | preferred by `an-order-on-an-axis`, offered among the first | demoted: after every preferred column and every column no rule names, with its own sentence |
 * | the same column with empty cells among the 0.0s | preferred (the empty cell made `distinct` 2) | demoted — a missing cell is not a value (`cardinality` does not count it) |
 * | a declared measure of one value, on y | preferred by `measure-on-a-magnitude` | demoted — the count the data gave speaks before the declaration |
 * | a date column of one day, on x | preferred by `date-on-an-axis` | demoted |
 * | a string column of one value, on a category channel (colour) | the default band, in table order | demoted; a declared identifier (also demoted, later in the policy) still follows it |
 * | a column with two values or more | as today | as today |
 * | a column with no value at all (every cell empty, `cardinality` 0) | as today | as today — "every row holds the same value" would be false of it |
 * | a column nobody counted (no `cardinality`: a `FitColumn` without it, a provider's column) | as today | as today — no evidence, no demotion |
 * | which columns FIT, and the sentences refusing the rest, on every channel of every kind | — | identical with and without the count (the recommender's law) |
 * | `proposeCharts` over a table with a constant column | proposals bind the constant column at cost 1 | the varying columns take those slots; the constant one only where nothing else fits |
 * | a host's own rule about its own tag (a column it marks as a placeholder) | — | the host's data, slotted into the list it passes (`policyRecommender(mine)`); the library ships no such tag |
 *
 * Every row goes through the real door a wizard walks: `describeTable` on untyped rows or CSV text,
 * its columns handed to `whatFits` / `proposeCharts` with `policyRecommender()`.
 */
import { describe, expect, it } from 'vitest';
import { describeTable } from '../data/describeTable.js';
import type { Row } from '../data/types.js';
import { RANKING_POLICY, acceptsOf, channelsOf, chartKindsOf, placeIn, policyRecommender, proposeCharts, resolveFacets, whatFits } from './index.js';
import type { Fit, FitColumn, RankingRule } from './index.js';

const ONE_VALUE_REASON = (column: string): string =>
  `every row of "${column}" that holds a value holds the same one, so a chart of it shows no difference — it is offered after every column a rule prefers and every column no rule names`;

/** A table shaped like the reported one: a pair id, a free-energy score, a spread that is 0.0 everywhere (one cell empty), a small integer code, a group. */
const CSV = ['pair,dG,spread,code,group', 'A,-3.2,0.0,1,x', 'B,-1.15,0.0,2,y', 'C,0.4,0.0,1,x', 'D,2.75,,3,y'].join('\n');

/** The wizard's own step: the description's type and count, nothing declared. */
const described = (input: string | readonly Row[]): FitColumn[] => describeTable(input).columns.map((c) => ({ name: c.name, type: c.type, cardinality: c.cardinality }));
/** The same columns with the count withheld — what the plane saw before this rule. */
const uncounted = (columns: readonly FitColumn[]): FitColumn[] => columns.map(({ cardinality: _dropped, ...rest }) => rest);

/** The fitting columns on one channel, in the default policy's order. A channel the kind marks optional (a line's colour) is asked for by name. */
const ranked = (columns: readonly FitColumn[], chartKind: string, channel: string): readonly Fit[] =>
  whatFits({ columns, chartKind, channels: [...new Set([...channelsOf(chartKind), channel])], ports: { recommender: policyRecommender() } })[channel]!.filter((f) => f.ok);
const order = (fits: readonly Fit[]): string[] => fits.map((f) => f.field);

describe('a column of one value is offered last, through the wizard\'s door', () => {
  const columns = described(CSV);

  it('the description counts the spread as ONE value — the empty cell is not one', () => {
    expect(columns.find((c) => c.name === 'spread')).toEqual({ name: 'spread', type: 'number', cardinality: 1 });
  });

  it.each([
    ['line', 'x', ['dG', 'code', 'pair', 'group', 'spread']],
    ['line', 'y', ['dG', 'code', 'spread']],
    ['scatter', 'x', ['dG', 'code', 'spread']],
    ['scatter', 'y', ['dG', 'code', 'spread']],
    ['histogram', 'x', ['dG', 'code', 'spread']],
    ['heatmap', 'color', ['dG', 'code', 'spread']],
  ])('%s %s: the spread comes after every column that varies', (kind, channel, expected) => {
    expect(order(ranked(columns, kind, channel))).toEqual(expected);
    expect(ranked(columns, kind, channel).find((f) => f.field === 'spread')!.reason).toBe(ONE_VALUE_REASON('spread'));
  });

  it('without the count it was offered among the first — the order the rule changes', () => {
    // `an-order-on-an-axis` names any continuous number, and a spread of zeros is one
    expect(order(ranked(uncounted(columns), 'line', 'y'))).toEqual(['dG', 'spread', 'code']);
    expect(order(ranked(uncounted(columns), 'line', 'x'))).toEqual(['dG', 'spread', 'code', 'pair', 'group']);
  });

  it('proposeCharts stops building charts on it while a varying column can take the slot', () => {
    const proposals = proposeCharts({ columns }).proposals;
    expect(proposals.map((p) => Object.values(p.channels)).flat()).not.toContain('spread');
    // and before, it sat on half of the eight proposals
    const before = proposeCharts({ columns: uncounted(columns) }).proposals;
    expect(before.filter((p) => Object.values(p.channels).includes('spread'))).toHaveLength(4);
  });

  it('a constant column is still proposed where nothing else fits — order, never membership', () => {
    const only = described([{ spread: 0 }, { spread: 0 }]);
    expect(proposeCharts({ columns: only }).proposals.map((p) => [p.chartKind, p.channels])).toEqual([['histogram', { x: 'spread' }]]);
  });
});

describe('the cases beside it', () => {
  it('a declared measure of one value is demoted on a magnitude — the count speaks before the declaration', () => {
    const columns: FitColumn[] = [
      { name: 'flat', type: 'number', role: 'measure', cardinality: 1 },
      { name: 'cases', type: 'number', role: 'measure', cardinality: 40 },
    ];
    expect(order(ranked(columns, 'line', 'y'))).toEqual(['cases', 'flat']);
  });

  it('a date column of one day is demoted on x', () => {
    const day = new Date('2026-01-01');
    const columns = described([{ when: day, at: new Date('2026-01-01'), n: 1 }, { when: new Date('2026-01-01'), at: new Date('2026-02-01'), n: 2 }]);
    expect(order(ranked(columns, 'line', 'x'))).toEqual(['at', 'n', 'when']);
  });

  it('a string column of one value is demoted on a category channel, and a declared identifier still follows it', () => {
    const columns: FitColumn[] = [
      { name: 'site', type: 'string', role: 'identifier', cardinality: 4 },
      { name: 'batch', type: 'string', cardinality: 1 },
      { name: 'group', type: 'string', cardinality: 2 },
    ];
    expect(order(ranked(columns, 'line', 'color'))).toEqual(['group', 'batch', 'site']);
  });

  it('two values, no value at all, and nobody counting: nothing moves', () => {
    const facet = (cardinality: number | undefined) => resolveFacets([{ name: 'v', type: 'number', ...(cardinality === undefined ? {} : { cardinality }) }])[0]!;
    expect(placeIn(facet(2), 'y').rule).toBe('an-order-on-an-axis');
    expect(placeIn(facet(0), 'y').rule).toBe('an-order-on-an-axis');
    expect(placeIn(facet(undefined), 'y').rule).toBe('an-order-on-an-axis');
    expect(placeIn(facet(1), 'y')).toEqual({ rule: 'one-value-last', rank: 1, reason: ONE_VALUE_REASON('v') });
  });

  it('the facet carries the count only when one was given — an uncounted column\'s facet is the one it always was', () => {
    expect(resolveFacets([{ name: 'v', type: 'number' }])).toEqual([{ field: 'v', type: 'number', scale: 'continuous' }]);
    expect(resolveFacets([{ name: 'v', type: 'number', cardinality: 3 }])).toEqual([{ field: 'v', type: 'number', scale: 'continuous', cardinality: 3 }]);
  });
});

describe('the law, over every kind and channel: ordering only, never membership', () => {
  const columns = described(CSV);
  const cases = chartKindsOf().flatMap((kind) => channelsOf(kind).map((channel) => [kind, channel] as const));

  it.each(cases)('%s %s: the same columns fit and the same sentences refuse, with and without the count', (kind, channel) => {
    const judge = (cols: readonly FitColumn[]) => whatFits({ columns: cols, chartKind: kind, channels: channelsOf(kind), ports: { recommender: policyRecommender() } });
    const counted = judge(columns);
    const plain = judge(uncounted(columns));
    expect([...acceptsOf(counted)[channel]!].sort()).toEqual([...acceptsOf(plain)[channel]!].sort());
    const refused = (fits: readonly Fit[]) => fits.filter((f) => !f.ok).map((f) => [f.field, f.because]);
    expect(refused(counted[channel]!)).toEqual(refused(plain[channel]!));
  });

  it.each(cases)('%s %s: where the spread fits, nothing preferred or unnamed comes after it', (kind, channel) => {
    const fits = ranked(columns, kind, channel);
    const at = fits.findIndex((f) => f.field === 'spread');
    if (at === -1) return; // it does not fit here, and membership is not the rule's to change
    const facets = resolveFacets(columns.map((c) => ({ name: c.name, type: c.type!, ...(c.cardinality === undefined ? {} : { cardinality: c.cardinality }) })));
    for (const later of fits.slice(at + 1)) expect(placeIn(facets.find((f) => f.field === later.field)!, channel).rank).toBeGreaterThan(0);
  });
});

describe('a host\'s own tag stays the host\'s rule', () => {
  it('a column the host marks as a placeholder is demoted by a rule the host passes — the library names no such tag', () => {
    const placeholders = new Set(['pending']); // the host's own data, read from wherever it keeps its tags
    const mine: readonly RankingRule[] = [
      { id: 'a-placeholder-last', when: (f) => placeholders.has(f.field), place: 'last', because: '"{column}" is marked as a placeholder by this host' },
      ...RANKING_POLICY,
    ];
    const columns: FitColumn[] = [
      { name: 'pending', type: 'number', cardinality: 12 },
      { name: 'dG', type: 'number', cardinality: 40 },
    ];
    const fits = whatFits({ columns, chartKind: 'line', channels: ['x', 'y'], ports: { recommender: policyRecommender(mine) } })['y']!.filter((f) => f.ok);
    expect(fits.map((f) => [f.field, f.reason])).toEqual([
      ['dG', '"dG" is continuous — it carries an order of its own, and y is an ordered axis; a category has no order to read along one'],
      ['pending', '"pending" is marked as a placeholder by this host'],
    ]);
  });
});
