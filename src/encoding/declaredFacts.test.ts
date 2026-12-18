/**
 * WHAT THE CHOOSER DOES WITH WHAT A PERSON DECLARED ABOUT A COLUMN'S MEANING,
 * and the row name it never offers as a group.
 *
 * | fact | what it moves | what it says |
 * |---|---|---|
 * | `origin` | on a scatter only, and only when the columns that fit declare both: a prediction first for x, a measurement first for y | "… the observed-against-predicted plot" |
 * | `better` | nothing, anywhere | every reason for the column ends "lower values of … are better, as declared — … it did not move the column" |
 * | `group` | nothing | nothing: it names a column's family, not a column whose values repeat |
 * | none of them | nothing | the main line's words (`rankingParity.test.ts`) |
 *
 * And a text column whose values are nearly all different (a row name) is
 * never proposed on a channel that groups rows (a colour, a category, a
 * bar's group, a box plot's x); it is still proposed, last, on an axis that
 * places marks (a bar's x beside its y).
 */
import { describe, expect, it } from 'vitest';
import { fill } from './sentences.js';
import { DISTINCT_AT_LEAST, DISTINCT_SHARE, OFFER_SENTENCES, READING_SENTENCES, RANKING_POLICY, placeIn, policyRecommender, proposeCharts, whatFits } from './index.js';
import type { FitColumn, ProposalKind } from './index.js';

const ROWS = 40;
const num = (name: string, extra: Partial<FitColumn> = {}): FitColumn => ({ name, type: 'number', cardinality: ROWS, nonMissing: ROWS, rows: ROWS, ...extra });
const ranked = (columns: readonly FitColumn[], chartKind: string, channel: string) =>
  whatFits({ columns, chartKind, channels: [channel], ports: { recommender: policyRecommender() } })[channel]!.filter((fit) => fit.ok);
const SCATTER: ProposalKind = { chartKind: 'scatter', channels: ['x', 'y'] };
const reading = (better: string, column: string): string => fill(READING_SENTENCES.better, { better, column });

describe('origin: the observed-against-predicted plot, on a scatter only', () => {
  const columns = [num('dose'), num('observed', { origin: 'measured' }), num('fitted', { origin: 'predicted' })];

  it('alone, it proposes the prediction on x and the measurement on y, and says why', () => {
    const first = proposeCharts({ columns, kinds: [SCATTER] }).proposals[0]!;
    expect(first.channels).toEqual({ x: 'fitted', y: 'observed' });
    expect(first.reasons['x']).toContain('"fitted" is declared predicted, and the observed-against-predicted convention puts a prediction on x');
    expect(first.reasons['y']).toContain('"observed" is declared measured, and the observed-against-predicted convention puts a measurement on y');
    // the same table with nothing declared: the table's order decides
    const plain = columns.map(({ origin: _origin, ...rest }) => rest);
    expect(proposeCharts({ columns: plain, kinds: [SCATTER] }).proposals[0]!.channels).toEqual({ x: 'dose', y: 'observed' });
    // `point` is the same chart under its other name
    expect(ranked(columns, 'point', 'x')[0]!.field).toBe('fitted');
  });

  it('a measured measure is offered for y ahead of a predicted measure', () => {
    const measures = [num('model', { role: 'measure', origin: 'predicted' }), num('lab', { role: 'measure', origin: 'measured' })];
    expect(ranked(measures, 'scatter', 'y').map((fit) => fit.field)).toEqual(['lab', 'model']);
  });

  it('on any other chart it moves nothing and is not said', () => {
    for (const [chartKind, channel] of [['line', 'x'], ['line', 'y'], ['bar', 'y'], ['scatter', 'size'], ['histogram', 'x']] as const) {
      const plain = columns.map(({ origin: _origin, ...rest }) => rest);
      expect([chartKind, channel, ranked(columns, chartKind, channel)]).toEqual([chartKind, channel, ranked(plain, chartKind, channel)]);
    }
    // a derived value moves nothing even on a scatter
    const derived = [num('a'), num('ratio', { origin: 'derived' })];
    expect(ranked(derived, 'scatter', 'x').map((fit) => fit.field)).toEqual(['a', 'ratio']);
  });

  it('a one-sided table ranks as with no facts and names no partner: only measured, only predicted', () => {
    const strip = (cols: readonly FitColumn[]) => cols.map(({ origin: _origin, ...rest }) => rest);
    const onlyMeasured = [num('weight', { origin: 'measured' }), num('age'), num('height', { origin: 'measured' })];
    const onlyPredicted = [num('fit', { origin: 'predicted' }), num('age')];
    for (const cols of [onlyMeasured, onlyPredicted]) {
      expect(proposeCharts({ columns: cols, kinds: [SCATTER] })).toEqual(proposeCharts({ columns: strip(cols), kinds: [SCATTER] }));
      for (const channel of ['x', 'y']) {
        expect(ranked(cols, 'scatter', channel)).toEqual(ranked(strip(cols), 'scatter', channel));
        for (const fit of ranked(cols, 'scatter', channel)) expect(fit.reason).not.toMatch(/predicted|measured/);
      }
    }
  });

  it('a partner that cannot be drawn there is no partner: empty, a note, or one the channel refuses', () => {
    const observed = num('observed', { origin: 'measured' });
    for (const partner of [num('fitted', { origin: 'predicted', nonMissing: 0 }), num('fitted', { origin: 'predicted', role: 'note' }), { name: 'fitted', type: 'string' as const, origin: 'predicted' as const }]) {
      const columns: FitColumn[] = [num('dose'), observed, partner];
      const plain = columns.map(({ origin: _origin, ...rest }) => rest);
      expect(ranked(columns, 'scatter', 'y')).toEqual(ranked(plain, 'scatter', 'y'));
    }
  });

  it('with no chart kind handed in, the origin rules do not speak', () => {
    expect(placeIn({ field: 'fitted', type: 'number', scale: 'continuous', origin: 'predicted' }, 'x').rule).toBe('an-order-on-an-axis');
    const rule = RANKING_POLICY.find((r) => r.id === 'a-measurement-on-y')!;
    expect(rule.when({ field: 'observed', type: 'number', origin: 'measured' }, 'y')).toBe(false);
  });
});

describe('better: said on every reason, and it moves nothing', () => {
  it('alone: the order is the same, and every reason ends with the reading clause', () => {
    const columns = [num('err', { role: 'measure', better: 'lower' }), num('score', { role: 'measure', better: 'higher' }), num('n')];
    const plain = columns.map(({ better: _better, ...rest }) => rest);
    for (const [chartKind, channel] of [['line', 'y'], ['scatter', 'x'], ['scatter', 'size'], ['histogram', 'x']] as const) {
      const got = ranked(columns, chartKind, channel);
      const was = ranked(plain, chartKind, channel);
      expect(got.map((fit) => fit.field)).toEqual(was.map((fit) => fit.field));
      for (const fit of got) {
        const column = columns.find((c) => c.name === fit.field)!;
        expect(fit.reason).toBe(column.better === undefined ? was.find((w) => w.field === fit.field)!.reason : `${was.find((w) => w.field === fit.field)!.reason}; ${reading(column.better, column.name)}`);
      }
    }
    expect(fill(READING_SENTENCES.better, { better: 'lower', column: 'err' })).toBe('lower values of "err" are better, as declared — that says which way to read the chart, and it did not move the column');
  });

  it('it rides into a proposal\'s reason too', () => {
    const first = proposeCharts({ columns: [num('err', { better: 'lower' })], kinds: [{ chartKind: 'histogram', channels: ['x'] }] }).proposals[0]!;
    expect(first.reasons['x']!.endsWith(reading('lower', 'err'))).toBe(true);
  });
});

describe('group: never read, never said', () => {
  it('a declared group moves nothing on any channel and is not in any reason', () => {
    const columns: FitColumn[] = [num('a', { group: 'error' }), { name: 'kind', type: 'string', cardinality: 3, nonMissing: ROWS, rows: ROWS, group: 'labels' }, num('b')];
    const plain = columns.map(({ group: _group, ...rest }) => rest);
    for (const [chartKind, channel] of [['bar', 'x'], ['bar', 'group'], ['line', 'color'], ['scatter', 'y'], ['heatmap', 'x']] as const) {
      const got = ranked(columns, chartKind, channel);
      expect(got).toEqual(ranked(plain, chartKind, channel));
      for (const fit of got) expect(fit.reason).not.toMatch(/error|labels/);
    }
  });
});

describe('the three together', () => {
  it('origin moves, better is said after the coverage clause, group is silent', () => {
    const columns = [
      num('dose'),
      num('fitted', { origin: 'predicted', better: 'higher', group: 'model', nonMissing: 5 }),
      num('fitted2', { origin: 'predicted', better: 'lower', group: 'model' }),
      num('observed', { origin: 'measured', group: 'lab' }),
    ];
    const x = ranked(columns, 'scatter', 'x');
    // a covering prediction first, then what no rule named the scatter's way, the sparse prediction last
    expect(x.map((fit) => fit.field)).toEqual(['fitted2', 'dose', 'observed', 'fitted']);
    expect(x[3]!.reason).toBe(
      [
        '"fitted" is declared predicted, and the observed-against-predicted convention puts a prediction on x so a measurement can be read against it on y',
        'only 5 of 40 rows have a value, fewer than half, so "fitted" is offered after every column that covers the rows',
        reading('higher', 'fitted'),
      ].join('; '),
    );
    expect(ranked(columns, 'scatter', 'y')[0]!.field).toBe('observed');
    for (const fit of [...x, ...ranked(columns, 'scatter', 'y')]) expect(fit.reason).not.toMatch(/model|lab\b/);
  });
});

describe('a row name never groups', () => {
  /** A text column of `cardinality` distinct values in `nonMissing` cells. */
  const text = (name: string, cardinality: number, nonMissing: number, extra: Partial<FitColumn> = {}): FitColumn => ({ name, type: 'string', cardinality, nonMissing, rows: nonMissing, ...extra });
  const LINE: ProposalKind = { chartKind: 'line', channels: ['x', 'y', 'color'] };
  const GROUPED_BAR: ProposalKind = { chartKind: 'bar', channels: ['x', 'y', 'group'] };
  /** The studio's bar: it binds one category and counts rows. */
  const COUNT_BAR: ProposalKind = { chartKind: 'bar', channels: ['category'] };
  const BOX: ProposalKind = { chartKind: 'boxplot', channels: ['x', 'y'] };
  const offeredOn = (kind: ProposalKind, channel: string, columns: readonly FitColumn[]): string[] =>
    proposeCharts({ columns, kinds: [kind], limit: 64 }).proposals.map((p) => p.channels[channel]!);

  // the oracle, from the ruling: at least ten cells, and distinct values at least 0.9 of them
  const isRowName = (cardinality: number, cells: number): boolean => cells >= 10 && cardinality >= 0.9 * cells;

  it('the thresholds are the ones the ruling names', () => {
    expect([DISTINCT_AT_LEAST, DISTINCT_SHARE]).toEqual([10, 0.9]);
  });

  // one under, at and one over the share line on 20 cells (18 is the line), and both sides of the ten-cell floor
  it.each([
    [17, 20],
    [18, 20],
    [19, 20],
    [20, 20],
    [9, 9],
    [10, 10],
    [9, 10],
  ] as const)('%i different values in %i cells', (cardinality, cells) => {
    const columns = [{ name: 't', type: 'date' as const }, num('v', { nonMissing: cells, rows: cells }), text('name', cardinality, cells), text('kind', 3, cells)];
    const groups = !isRowName(cardinality, cells);
    // a colour, a bar's group, a category, a box plot's x: offered only below the line
    expect(offeredOn(LINE, 'color', columns).includes('name')).toBe(groups);
    expect(offeredOn(GROUPED_BAR, 'group', columns).includes('name')).toBe(groups);
    expect(offeredOn(COUNT_BAR, 'category', columns).includes('name')).toBe(groups);
    expect(offeredOn(BOX, 'x', columns).includes('name')).toBe(groups);
    const box = ranked(columns, 'boxplot', 'x').find((fit) => fit.field === 'name')!;
    expect(box.reason!.includes('so nearly every row would be a x of its own and the x would group nothing')).toBe(!groups);
    // an axis beside a quantity keeps it, last where it is a row name
    const barX = offeredOn({ chartKind: 'bar', channels: ['x', 'y'] }, 'x', columns);
    expect(barX.includes('name')).toBe(true);
    expect(barX[0]).toBe(groups ? 'name' : 'kind');
    // the ranking says the rule in its words on a colour, and keeps the axis sentence on a bar's x
    const colour = ranked(columns, 'line', 'color').find((fit) => fit.field === 'name')!;
    expect(colour.reason!.includes('so nearly every row would be a color of its own and the color would group nothing — no chart is proposed with it on color; a label or a tooltip may carry it')).toBe(!groups);
    const axis = ranked(columns, 'bar', 'x').find((fit) => fit.field === 'name')!;
    expect(axis.reason!.includes('as a category it is a label or a note rather than a group')).toBe(!groups);
    // and the proposer names what it left out, once per kind and channel
    const said = proposeCharts({ columns, kinds: [LINE] }).notEnumerated;
    const sentence = fill(OFFER_SENTENCES.rowName, { chart: 'line', column: 'name', channel: 'color', cardinality: String(cardinality), nonMissing: String(cells) });
    expect(said.includes(sentence)).toBe(!groups);
  });

  it('a heatmap of rows by column, a map and a node-link still take a row name', () => {
    const columns = [text('gene', 30, 30), text('sample', 4, 30), num('level', { nonMissing: 30, rows: 30 })];
    expect(offeredOn({ chartKind: 'heatmap', channels: ['x', 'y', 'color'] }, 'y', columns)).toContain('gene');
    const values = Array.from({ length: 30 }, (_, i) => 'Region ' + i);
    const geometry = { field: 'gene', values, featureKeys: values };
    const kinds = [{ chartKind: 'map', channels: ['region'] }];
    expect(proposeCharts({ columns, geometry, kinds }).proposals[0]!.channels.region).toBe('gene');
    expect(offeredOn({ chartKind: 'network', channels: ['key'] }, 'key', columns)).toContain('gene');
  });

  it('one rule, one answer: wherever the ranking names a row name with its "never proposed" rule, the proposer drops it, and nowhere else', () => {
    const columns = [text('name', 30, 30), text('kind', 3, 30), num('v', { nonMissing: 30, rows: 30 })];
    const kinds: ProposalKind[] = [LINE, GROUPED_BAR, COUNT_BAR, BOX, { chartKind: 'bar', channels: ['x', 'y'] }, { chartKind: 'heatmap', channels: ['x', 'y'] }, { chartKind: 'heatmap', channels: ['x', 'y', 'color'] }, { chartKind: 'scatter', channels: ['x', 'y', 'shape', 'facet'] }];
    for (const kind of kinds) {
      const { notEnumerated } = proposeCharts({ columns, kinds: [kind], limit: 64 });
      const fits = whatFits({ columns, chartKind: kind.chartKind, channels: kind.channels, ports: { recommender: policyRecommender() } });
      for (const channel of kind.channels) {
        const fit = fits[channel]!.find((f) => f.field === 'name');
        if (fit === undefined || !fit.ok) continue;
        const named = fit.reason!.includes('no chart is proposed with it on');
        const dropped = notEnumerated.includes(fill(OFFER_SENTENCES.rowName, { chart: kind.chartKind, column: 'name', channel, cardinality: '30', nonMissing: '30' }));
        expect([kind.chartKind, channel, named]).toEqual([kind.chartKind, channel, dropped]);
      }
    }
    // a heatmap a caller binds with two categories and no value colour keeps a row name, last: its axes place cells
    expect(offeredOn({ chartKind: 'heatmap', channels: ['x', 'y'] }, 'x', columns)).toContain('name');
  });

  it('a count nobody gave or a type nobody gave makes no row name; a declared discrete text can be one', () => {
    const columns: FitColumn[] = [
      { name: 'uncounted', type: 'string' },
      { name: 'untyped', cardinality: 30, nonMissing: 30 },
      { name: 'cells', type: 'string', cardinality: 30 },
      { name: 'kinds', type: 'string', nonMissing: 30 },
      text('declared', 30, 30, { scale: 'discrete' }),
      text('kind', 3, 30),
    ];
    const named = proposeCharts({ columns, kinds: [COUNT_BAR] }).notEnumerated.filter((sentence) => sentence.includes('would be a group of its own'));
    expect(named).toEqual([fill(OFFER_SENTENCES.rowName, { chart: 'bar', column: 'declared', channel: 'category', cardinality: '30', nonMissing: '30' })]);
  });

  it('a row name refused on the channel, or never proposed at all, is not named twice', () => {
    const columns = [text('name', 30, 30), text('remark', 30, 30, { role: 'note' }), text('kind', 3, 30)];
    const { notEnumerated } = proposeCharts({
      columns,
      kinds: [COUNT_BAR],
      rules: { rules: [{ rule: 'never-on', column: 'name', channels: ['category'] }] },
    });
    expect(notEnumerated).toEqual([fill(OFFER_SENTENCES.note, { column: 'remark' })]);
  });
});
