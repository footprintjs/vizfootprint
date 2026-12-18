import { describe, expect, it, vi } from 'vitest';
import { recommendChart, type ChartRequest } from './recommend.js';
import { chartIntentTool, type ChartIntent } from './tool.js';
import { proposeCharts } from '../../encoding/propose.js';
import type { FitColumn } from '../../encoding/whatFits.js';

const field: FitColumn = { name: 'field', type: 'string', role: 'dimension', cardinality: 10, nonMissing: 10 };
const year: FitColumn = { name: 'year', type: 'date', cardinality: 2, nonMissing: 2 };
const value: FitColumn = { name: 'value', type: 'number', role: 'measure' };
const volume = { ...value, name: 'volume' };
const group = { ...field, name: 'region', cardinality: 8 };
const trend = { intent: 'trend', columns: [year, value] } as const;
const grouped = { intent: 'grouped', columns: [field, group, value], grain: { keys: ['field', 'region'], unit: 'kg' } } as const;

function accepted(input: ChartRequest) {
  const result = recommendChart(input);
  expect(result.ok).toBe(true);
  if (!result.ok) throw Error(result.reason);
  return result;
}

function refused(input: ChartRequest) {
  expect(recommendChart(input)).toMatchObject({ ok: false, reason: expect.any(String) });
}

describe('Goal before ranking', () => {
  it('takes actual field bindings, reasons and vetoes from the encoding plane', () => {
    const columns = [field, value];
    const bar = proposeCharts({ columns }).proposals.find(p => p.chartKind === 'bar')!;
    const chosen = accepted({ intent: 'compare', columns });
    expect(chosen).toMatchObject({ chartKind: 'bar', source: 'auto', channels: { x: 'field', y: 'value' } });
    expect(chosen.reasons).toEqual(bar.reasons);
    expect(accepted({ intent: 'distribution', columns })).toMatchObject({ chartKind: 'histogram', channels: { x: 'value' } });
    refused({ intent: 'compare', columns, rules: { rules: [{ rule: 'never-together', columns: ['field', 'value'] }] } });
    refused({ ...trend, rules: { rules: [{ rule: 'never-on', column: 'year', channels: ['x'] }] } });
  });

  it('sets time on x and never lets a date replace a second numeric measurement', () => {
    expect(accepted(trend)).toMatchObject({ chartKind: 'line', channels: { x: 'year', y: 'value' }, alternatives: ['scatter'] });
    expect(accepted({ intent: 'relationship', columns: [year, volume, value] })).toMatchObject({
      chartKind: 'scatter', channels: { x: 'volume', y: 'value' },
    });
    refused({ intent: 'relationship', columns: [year, value] });
    refused({ intent: 'trend', columns: [field, value] });
    refused({ ...trend, columns: [{ ...year, nonMissing: 1 }, value] });
    refused({ ...trend, columns: [{ ...year, cardinality: 1 }, value] });
  });

  it('chooses a group-aware encoding and respects the eight-series limit', () => {
    expect(accepted(grouped)).toMatchObject({ chartKind: 'bar', channels: { x: 'field', y: 'value', group: 'region' } });
    for (const cardinality of [undefined, 9]) {
      const input = { ...grouped, columns: [field, { ...group, cardinality }, value] };
      expect(accepted(input)).toMatchObject({ chartKind: 'heatmap', channels: { x: 'field', y: 'region', color: 'value' } });
      refused({ ...input, prefer: 'bar' });
    }
    expect(accepted({ ...grouped, intent: 'matrix' }).chartKind).toBe('heatmap');
    refused({ intent: 'matrix', columns: [value, field] });
  });

  it('requires matched region keys and directs computed coefficients to the recipe', () => {
    const geography = { intent: 'geography', columns: [field] } as const;
    refused(geography);
    refused({ ...geography, region: 'unknown' });
    const values = Array.from({ length: 10 }, (_, i) => String(i));
    expect(accepted({ ...geography, region: 'field', geometry: { field: 'field', values, featureKeys: values } }))
      .toMatchObject({ chartKind: 'map', channels: { region: 'field' } });
    const correlation = { ...grouped, intent: 'correlation' } as const;
    refused(correlation);
    refused({ ...correlation, coefficient: 'value' });
    refused({ intent: 'correlation', columns: [value, volume] });
  });

  it.each(['view', 'dashboard'] as const)('checks a required companion once the whole %s binding is known', scope => {
    const rules = { rules: [{ rule: 'only-with', column: 'value', companion: 'field', scope }] } as const;
    const request = { columns: [field, value], rules };
    expect(accepted({ ...request, intent: 'compare' }).channels).toEqual({ x: 'field', y: 'value' });
    refused({ ...request, intent: 'distribution' });
    refused({ ...request, intent: 'compare', columns: [group, value] });
  });

  it('respects mandatory host channels before offering a choice', () => {
    const rules = { channels: { line: [{ channel: 'color' }], bar: [{ channel: 'group' }] } };
    expect(accepted({ ...trend, rules }).chartKind).toBe('scatter');
    refused({ ...trend, rules, prefer: 'line' });
    refused({ intent: 'compare', columns: [field, value], rules });
    expect(accepted({ ...grouped, rules }).chartKind).toBe('bar');
  });

  it('distinguishes unknown counts from sparse, empty and inconsistent fields', () => {
    for (const counts of [{ rows: 0 }, { rows: 1 }, { cardinality: 0 }, { nonMissing: 1 },
      { rows: 3, nonMissing: 4 }, { cardinality: 5, rows: 4 }]) {
      refused({ ...trend, columns: [{ ...year, cardinality: 10 }, { ...value, ...counts }] });
      refused({ ...trend, columns: [{ ...year, ...counts }, value] });
    }
    for (const cardinality of [0, -1, NaN, Infinity, 0.5]) {
      refused({ ...grouped, columns: [field, { ...group, cardinality }, value] });
    }
    expect(accepted({ ...trend, columns: [year, { ...value, cardinality: 1, rows: 2 }] }).chartKind).toBe('line');
    refused({ intent: 'relationship', columns: [volume, { ...value, rows: 1 }] });
  });

  it('keeps absence fields off all axes and rejects unverified coefficients', () => {
    const status = { field: 'region', states: ['present', 'unknown'] } as const;
    refused({ ...grouped, absence: status });
    refused({ ...grouped, intent: 'matrix', absence: [{ ...status, field: 'value' }] });
    refused({ intent: 'geography', region: 'region', columns: [group], absence: [status] });
    refused({ intent: 'geography', region: 'region', columns: [{ ...group, role: 'absence' }] });
    refused({ intent: 'correlation', columns: [field, group, volume, value], coefficient: 'value' });
  });

  it('accepts up to 24 unique labels per bar but never an identifier as the category', () => {
    const summary = { ...field, cardinality: 24, nonMissing: 24, rows: 24 };
    const input = { intent: 'compare', columns: [summary, value] } as const;
    expect(accepted(input).chartKind).toBe('bar');
    refused({ ...input, columns: [{ ...field, cardinality: 51, nonMissing: 51, rows: 51 }, value] });
    refused({ ...input, columns: [{ ...summary, role: 'identifier' }, value] });
    expect(accepted({ ...input, columns: [{ ...summary, role: undefined }, value] }).chartKind).toBe('bar');
    refused({ ...input, rules: { rules: [{ rule: 'never-on', column: 'field', channels: ['x'] }] } });
  });

  it('never fills a missing measurement from a label, ID or other hidden column', () => {
    for (const role of ['identifier', 'dimension', 'absence', 'note'] as const) {
      refused({ intent: 'compare', columns: [field, { ...value, role }] });
    }
    refused({ intent: 'compare', columns: [field, { ...value, nonMissing: 0 }] });
    refused({ intent: 'distribution', columns: [value, volume] });
    refused({ intent: 'trend', columns: [year, value, value] });
    refused({ ...trend, columns: [{ ...year, name: ' ' }, value] });
    refused({ ...trend, intent: 'toString' as ChartIntent });
  });
});

describe('Consumer preferences', () => {
  it('can select an eligible alternative, defer, or reduce the set', () => {
    const selected = accepted({ ...trend, prefer: eligible => {
      expect(Object.isFrozen(eligible)).toBe(true);
      expect(eligible).toEqual(['line', 'scatter']);
      return 'scatter';
    } });
    expect(selected).toMatchObject({ source: 'consumer', chartKind: 'scatter', alternatives: ['line'] });
    expect(accepted({ ...trend, prefer: () => undefined }).source).toBe('auto');
    expect(accepted({ ...trend, available: ['scatter'] }).chartKind).toBe('scatter');
    expect(accepted({ ...grouped, prefer: 'heatmap' }).source).toBe('consumer');
  });

  it('cannot widen permissions or bypass a rejected binding', () => {
    const prefer = vi.fn(() => 'line' as const);
    refused({ ...trend, available: [], prefer });
    refused({ ...trend, columns: [year, { ...value, nonMissing: 0 }], prefer });
    expect(prefer).not.toHaveBeenCalled();
    refused({ ...trend, available: ['scatter'], prefer });
    expect(prefer).toHaveBeenCalledWith(['scatter']);
    refused({ ...trend, prefer: 'map' });
  });

  it('gives the model only offered goals and a way to abstain', () => {
    const { name, inputSchema, description } = chartIntentTool(['trend', 'trend', 'compare']);
    expect(name).toBe('chart_intent');
    expect(inputSchema).toEqual({ type: 'object', additionalProperties: false, required: ['intent'],
      properties: { intent: { type: 'string', enum: ['trend', 'compare', 'unsupported'] } } });
    expect(description).not.toContain('correlation');
    expect(() => chartIntentTool([])).toThrow(RangeError);
    expect(() => chartIntentTool(['constructor' as ChartIntent])).toThrow(RangeError);
  });
});
