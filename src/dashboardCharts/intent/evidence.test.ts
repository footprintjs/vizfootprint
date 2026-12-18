import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { chartRules } from './rules.js';
import { recommendChart, type ChartRequest } from './recommend.js';
import { chartIntentTool } from './tool.js';

const region = { name: 'region', type: 'string', rows: 60, nonMissing: 60, cardinality: 4 } as const;
const day = { ...region, name: 'day', type: 'date', cardinality: 7 } as const;
const sales = { ...region, name: 'sales', type: 'number', cardinality: 15 } as const;
const shop = { ...region, name: 'shop', cardinality: 15 };
const compare = { intent: 'compare', columns: [region, sales] } as const;
const pair = { intent: 'matrix', columns: [region, shop, sales] } as const;
const grain = { keys: ['region', 'shop'], unit: 'USD' };
const trend = { intent: 'trend', columns: [day, sales] } as const;

function refuses(request: ChartRequest, message: RegExp) {
  expect(recommendChart(request)).toMatchObject({ ok: false, reason: expect.stringMatching(message) });
}

describe('Scope, grain and chart evidence', () => {
  it('keeps the public goal table aligned with the ordered rules', () => {
    const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
    expect(readme.split('\n').filter(line => line.startsWith('| `'))).toEqual(
      Object.entries(chartRules).map(([goal, rule]) =>
        '| `' + goal + '` | ' + rule.needs + ' | ' + (rule.kinds.map(k => k.kind).join(', ') || 'Recipe only') + ' |'));
  });

  it('does not send a named measurement to a count heatmap as a Pearson coefficient', () => {
    refuses({ ...pair, intent: 'correlation', coefficient: 'sales' }, /Pearson.*recipe/i);
  });

  it('refuses unverified text keys and unsupported mapped measures explicitly', () => {
    const geography = { intent: 'geography', region: 'region', columns: [region] } as const;
    refuses(geography, /geometry/i);
    const values = ['North', 'East', 'South', 'West'];
    const geometry = { field: 'region', values, featureKeys: values };
    const registered = { ...geography, geometry };
    refuses({ ...registered, geometry: { ...geometry, featureKeys: ['North'] } }, /geometry/);
    expect(recommendChart(registered)).toMatchObject({ ok: true, channels: { region: 'region' } });
    refuses({ ...registered, columns: [region, sales] }, /sales.*map/i);
  });

  it('rejects repeated keys, even with a declared grain or a chart preference', () => {
    const prefer = vi.fn();
    refuses({ ...compare, prefer }, /region.*one.*per/i);
    refuses({ ...trend, prefer: 'scatter' }, /day.*one.*per/i);
    refuses({ ...compare, grain: { keys: ['region'], unit: 'USD' } }, /region.*one.*per/i);
    expect(prefer).not.toHaveBeenCalled();
  });

  it('requires measured pairs, as even a full product of marginal counts can hide duplicates', () => {
    refuses(pair, /pair/i);
    refuses({ ...pair, grain: { ...grain, unit: ' ' } }, /unit/i);
    refuses({ ...pair, grain: { ...grain, keys: ['shop'] } }, /region/);
    expect(recommendChart({ ...pair, grain })).toMatchObject({ ok: true, chartKind: 'heatmap' });
    const sparse = { ...pair, columns: [region, { ...shop, cardinality: 19 }, sales] };
    refuses(sparse, /pair/i);
    expect(recommendChart({ ...sparse, grain }).ok).toBe(true);
    refuses({ ...pair, grain, columns: [region, { ...shop, cardinality: 14 }, sales] }, /pair/i);
  });

  it('reports the exact reason that blocked a binding', () => {
    refuses({ ...trend, available: [] }, /available/i);
    refuses({ ...trend, rules: { rules: [{ rule: 'never-on', column: 'day', channels: ['x'] }] } }, /day.*x/);
    refuses({ ...trend, columns: [day, { ...sales, nonMissing: 0, cardinality: 0 }] }, /sales.*no value/);
    refuses({ ...compare, rules: { rules: [{ rule: 'never-together', columns: ['region', 'sales'] }] } }, /region.*sales|sales.*region/);
    refuses({ ...compare, rules: { channels: { bar: [{ channel: 'color' }] } } }, /color/i);
    refuses({ intent: 'distribution', columns: [sales],
      rules: { rules: [{ rule: 'only-with', column: 'sales', companion: 'region' }] } }, /sales.*region/);
  });

  it('treats unknown counts, inconsistent units and missing measurements separately', () => {
    const key = { name: 'desk', type: 'string' } as const;
    const measure = { name: 'value', type: 'number', unit: 'ms' } as const;
    const request = { intent: 'compare', columns: [key, measure] } as const;
    refuses(request, /desk.*grain/);
    refuses({ ...request, grain: { keys: ['desk'], unit: 's' } }, /unit.*value/);
    expect(recommendChart({ ...request, grain: { keys: ['desk'], unit: 'ms' } }).ok).toBe(true);
    expect(recommendChart({ ...request, columns: [{ ...key, cardinality: 3, rows: 3 }, measure] }).ok).toBe(true);
    refuses({ ...compare, columns: [region, { ...sales, nonMissing: 15 }] }, /sales.*missing/);
    refuses({ ...request, columns: [key, { ...measure, role: 'measure', scale: 'discrete' }] }, /measurement/);
    refuses({ ...request, columns: [key, { name: 'unknown' }] }, /measurement/);
    refuses({ intent: 'distribution', columns: [{ ...measure, rows: 1 }] }, /two observations/);
    refuses({ intent: 'distribution', columns: [{ ...measure, nonMissing: 2, cardinality: 1 }] }, /no difference/);
  });

  it('respects declared numeric dimensions and reports unbound context', () => {
    const tier = { ...sales, name: 'tier', role: 'dimension', cardinality: 4, nonMissing: 4, rows: 4 } as const;
    const result = recommendChart({ ...compare, columns: [tier, { ...sales, rows: 4, nonMissing: 4, cardinality: 2 }, { name: 'extra', type: 'date' }] });
    expect(result).toMatchObject({ ok: true, channels: { x: 'tier', y: 'sales' }, unused: [{ field: 'extra', reason: expect.any(String) }] });
  });

  it('validates replies against the actual menu without invoking getters', () => {
    const { read } = chartIntentTool(['trend']);
    expect(read({ intent: 'trend' })).toBe('trend');
    expect(read({ intent: 'unsupported' })).toBe('unsupported');
    for (const value of [undefined, null, 'trend', [], {}, { intent: 'distribution' }, { intent: 'trend', field: 'name' },
      { get intent() { throw Error(); } }]) expect(read(value)).toBeUndefined();
    expect(() => chartIntentTool('trend' as never)).toThrow(RangeError);
  });

  it('handles malformed fields or preferences as refusals', () => {
    refuses({ ...trend, columns: [{} as never] }, /field/i);
    refuses({ intent: 'distribution', columns: [sales], prefer: () => { throw Error('private'); } }, /preference/i);
  });
});
