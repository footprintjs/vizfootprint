import { it, expect } from 'vitest';
import { whatFits } from '../whatFits.js';
import { proposeCharts } from './charts.js';
import type { Fit } from '../types.js';

const region = { name: 'region', type: 'string' } as const;
const measures = Array.from({ length: 5 }, (_, i) => ({ name: 'm' + (i + 1), type: 'number' as const }));
const columns = [region, ...measures];
const histogram = { chartKind: 'histogram', channels: ['x'] };
const bar = { chartKind: 'bar', channels: ['x', 'y'] };
const rules = { rules: [{ rule: 'only-with', column: 'm1', companion: 'region' }] } as const;

it('excludes impossible companions before the candidate limit and verifies the whole chart', () => {
  const result = proposeCharts({ columns, kinds: [histogram], rules });
  expect(result.proposals.map(p => p.channels.x)).toEqual(['m2', 'm3', 'm4', 'm5']);
  expect(result.notEnumerated).toEqual([]);
  expect(proposeCharts({ columns, kinds: [bar], rules }).proposals[0]!.channels).toEqual({ x: 'region', y: 'm1' });
});

it('treats a field as present when it is its own required companion, in both discovery and validation', () => {
  const self = { rules: [{ rule: 'only-with', column: 'm1', companion: 'm1' }] } as const;
  const request = { columns: [measures[0]!], rules: self };
  expect(whatFits({ ...request, ...histogram, bindings: { x: 'm1' } }).x![0]!.ok).toBe(true);
  expect(proposeCharts({ ...request, kinds: [histogram] }).proposals).toMatchObject([{ channels: { x: 'm1' } }]);
});

it('normalizes rankers to distinct fitting candidates without changing their order', () => {
  const ports = { recommender: { rank: (_: string, fits: readonly Fit[]) =>
    [{ field: 'absent', ok: true }, { field: 'region', ok: true }, fits[1]!, fits[1]!, fits[0]!] } };
  const fits = whatFits({ columns, ...histogram, ports }).x!;
  expect(fits.map(f => [f.field, f.ok])).toEqual([['m2', true], ['m1', true], ['region', false]]);
});

it('offers maps only when the host registers the matched geometry key', () => {
  expect(proposeCharts({ columns: [region] }).proposals).toEqual([]);
  const kinds = [{ chartKind: 'map', channels: ['region'] }];
  expect(proposeCharts({ columns, kinds }).proposals).toEqual([]);
  const geometry = { field: 'region', values: ['North'], featureKeys: ['North', 'East'] };
  expect(proposeCharts({ columns, kinds, geometry }).proposals[0]!.channels).toEqual({ region: 'region' });
  for (const bad of [{ values: [] }, { featureKeys: ['North', 'North'] }, { values: ['North', 'North'] },
    { values: ['unknown'] }, { values: [' '] }, { field: 'missing' },
    // A blank or numeric key stays out even when the geometry lists the same one.
    { values: [' '], featureKeys: [' '] }, { values: [7], featureKeys: [7] } as never]) {
    expect(proposeCharts({ columns, kinds, geometry: { ...geometry, ...bad } }).proposals).toEqual([]);
  }
  const counted = (cardinality: number) => proposeCharts({ columns: [{ ...region, cardinality }], kinds, geometry });
  expect(counted(1).proposals).toHaveLength(1);
  expect(counted(2)).toMatchObject({ proposals: [], notEnumerated: ['Match every distinct region value to one unique geometry key.'] });
  expect(proposeCharts({ columns, kinds: [{ chartKind: 'map', channels: ['x'] }], geometry }).proposals).toEqual([]);
});

it('restricts the candidate pool before the cap and covers every requested field', () => {
  const { proposals } = proposeCharts({ columns, fields: ['region', 'm5'] });
  expect(proposals[0]!.chartKind).toBe('bar');
  expect(proposals.every(p => Object.values(p.channels).sort().join() === 'm5,region')).toBe(true);
  expect(proposeCharts({ columns, fields: ['region', 'missing'] }).notEnumerated.join()).toMatch(/missing/);
  expect(proposeCharts({ columns, fields: ['m5', 'm5'] }).proposals).toEqual([]);
  const subset = [...columns, { name: 'comment', type: 'string', role: 'note' } as const];
  expect(proposeCharts({ columns: subset, fields: ['comment', 'm1'] }).proposals).toEqual([]);
  const blank = columns.map(c => c.name === 'm5' ? { ...c, nonMissing: 0 } : c);
  expect(proposeCharts({ columns: blank, fields: ['region', 'm5'] }).notEnumerated.join()).toMatch(/m5.*no value/);
});

it('uses the host family order for equally complete proposals at the same cost', () => {
  const kinds = [histogram, { chartKind: 'boxplot', channels: ['x', 'y'] }, bar];
  const offered = proposeCharts({ columns: [region, measures[0]!], kinds }).proposals;
  expect(offered.map(p => p.chartKind)).toEqual(['boxplot', 'bar', 'histogram']);
});

it('does not grant an unavailable coercer permission to bind a label as a number', () => {
  const request = { columns: [region], kinds: [histogram], rules: { onInvalid: 'quantitative' } };
  expect(proposeCharts(request).proposals).toEqual([]);
});
