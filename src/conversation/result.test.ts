import { describe, expect, it, vi } from 'vitest';
import {
  addResult, conversationResultIssue, createConversationDashboard, readPanel,
  type ConversationResult,
} from './index.js';

const common = {
  conversation: 'chat-1', resultId: 'checkins', revision: 0, title: 'Time in queue',
  subject: 'Wait for check-in', scope: 'All desks', window: '2026-03-01 UTC',
  unit: 'min', statistic: 'mean', grain: 'aggregate',
} as const;

const compare: ConversationResult = {
  ...common, intent: 'compare', fields: ['desk', 'wait'],
  rows: [{ desk: 'Booking', wait: 5 }, { desk: 'Billing', wait: 2 }],
};
const matrix: ConversationResult = {
  ...common, intent: 'matrix', fields: ['desk', 'team', 'wait'],
  rows: [{ desk: 'A', team: 3, wait: 7 }, { desk: 'B', team: 3, wait: 8 }, { desk: 'B', team: 4, wait: 9 }],
};
const trend: ConversationResult = {
  ...common, intent: 'trend', fields: ['time', 'wait'],
  rows: [{ time: '2026-03-01T11:35Z', wait: 4 }, { time: '2026-03-01T12:15Z', wait: 2 }],
};
const scatter: ConversationResult = {
  ...common, intent: 'relationship', fields: ['size', 'wait'], xUnit: 'people',
  rows: [{ size: 12, wait: 7 }, { size: 3, wait: 2 }],
};
const histogram: ConversationResult = {
  ...common, intent: 'distribution', fields: ['wait'], grain: 'observation', statistic: 'Observed',
  rows: [{ wait: 1 }, { wait: 3 }, { wait: 3 }],
};

function view(input: ConversationResult) {
  expect(conversationResultIssue(input)).toBeUndefined();
  const { panels } = addResult(createConversationDashboard(input.conversation), input);
  expect(panels).toHaveLength(1);
  return readPanel(panels[0]!, () => input)!;
}

function refused(input: ConversationResult, reason: RegExp = /./) {
  expect(conversationResultIssue(input)).toMatch(reason);
  const state = createConversationDashboard(common.conversation);
  expect(addResult(state, input).panels).toHaveLength(0);
}

describe('The five conversation intents', () => {
  it('uses the recommended bindings without aggregation, imputation or repairing a missing pair', () => {
    expect(view(trend)).toMatchObject({ chartKind: 'line', channels: { x: 'time', y: 'wait' }, rows: trend.rows });
    expect(view(compare)).toMatchObject({ chartKind: 'bar', channels: { x: 'desk', y: 'wait' }, rows: compare.rows });
    expect(view(matrix)).toMatchObject({
      chartKind: 'heatmap', channels: { x: 'desk', y: 'team', color: 'wait' }, rows: matrix.rows,
    });
    expect(view(scatter)).toMatchObject({
      chartKind: 'scatter', channels: { x: 'size', y: 'wait' }, xUnit: 'people', unit: 'min', rows: scatter.rows,
    });
    expect(view(histogram)).toMatchObject({ chartKind: 'histogram', channels: { x: 'wait' }, rows: histogram.rows });
  });

  it('accepts the numeric trend alternative and refuses a numeric brush on text dates', () => {
    const rows = [{ time: 0, wait: 8 }, { time: 1_780_000_000_000, wait: 1 }];
    const epoch = view({ ...trend, rows });
    const alternative = view({ ...trend, rows, prefer: 'scatter' });
    expect(epoch.chartKind).toBe('line');
    expect(alternative).toMatchObject({ id: epoch.id, chartKind: 'scatter', rows, prefer: 'scatter' });
    expect(view(trend).id).not.toBe(epoch.id);
    refused({ ...trend, prefer: 'scatter' }, /preferred chart/);
    refused({ ...compare, prefer: 'line' }, /preferred chart/);
    refused({ ...compare, prefer: 'map' as never }, /supported/);
  });

  it('distinguishes the unit and order of two measurements in a refresh', () => {
    expect(view(scatter).id).not.toBe(view({ ...scatter, xUnit: 'groups' }).id);
    expect(view(scatter).id).not.toBe(view({ ...scatter, fields: ['wait', 'size'] }).id);
    refused({ ...scatter, xUnit: undefined }, /x-axis/);
    expect(view({ ...scatter, xUnit: 'unitless' }).xUnit).toBe('unitless');
    refused({ ...trend, xUnit: 'hour' }, /second unit/);
    refused({ ...scatter, xUnit: '  ' });
  });

  it('requires distinct valid instants in one representation, with years the chart can display', () => {
    const series = (...times: unknown[]) => ({ ...trend, rows: times.map(time => ({ time, wait: 10 })) });
    expect(view(series('2024-02-29', '2024-03-01')).chartKind).toBe('line');
    expect(view(series(-62135596800000, 253402300799999)).chartKind).toBe('line');
    refused(series('2026-03-01'), /two dates/);
    refused(series('2026-02-30', '2026-03-01'), /ISO/);
    refused(series('2026-03-01', '2026-03-01T01:00+01:00'), /distinct/);
    refused(series('2026-03-01T00:00:00.000001Z', '2026-03-01T00:00:00.000002Z'), /distinct/);
    refused(series('2026-03-01', 10), /representation/);
    refused(series(0, 0), /distinct/);
    for (const value of [NaN, Infinity, 1.2, -62135596800001, 253402300800000, null, true, new Date()]) {
      refused(series(0, value));
    }
  });

  it('keeps the original category cell and refuses duplicates or ambiguous labels', () => {
    const bars = (...desks: unknown[]) => ({ ...compare, rows: desks.map(desk => ({ desk, wait: -3 })) });
    expect(view(bars(false, true)).rows).toEqual([{ desk: false, wait: -3 }, { desk: true, wait: -3 }]);
    expect(view(bars('1', 2)).rows[1]!.desk).toBe(2);
    refused(bars(1, '1'), /same label/);
    refused(bars('Desk A', ' Desk  A '), /same label/);
    refused(bars('Desk A', 'Desk A\u200b'), /same label/);
    refused(bars('Café', 'Cafe\u0301'), /same label/);
    refused(bars('\u200b'));
    refused(bars(true, true), /one measured/);
    for (const value of [null, [], {}, undefined, Infinity, '  ', 'A\u202e']) refused(bars(value));
    refused({ ...matrix, rows: [...matrix.rows, { desk: 'B', team: 4, wait: 8 }] }, /one measured/);
    refused({ ...matrix, rows: [...matrix.rows, { desk: 'C', team: '3', wait: 8 }] }, /same label/);
    refused({ ...matrix, rows: [{ desk: 'B', wait: 8 }, { team: 4, wait: 6 }] }, /category/);
    const desks = Array.from({ length: 24 }, (_, i) => i);
    expect(view(bars(...desks)).rows).toHaveLength(24);
    refused(bars(...desks, 24), /24/);
  });

  it('separates a change of category type even if the displayed labels are unchanged', () => {
    const desks = (...values: unknown[]) => ({ ...compare, rows: values.map(desk => ({ desk, wait: 1 })) });
    const first = addResult(createConversationDashboard(compare.conversation), desks(7));
    const refreshed = addResult(first, { ...desks(9), revision: 1 });
    expect(refreshed.panels).toHaveLength(1);
    expect(refreshed.panels[0]!.id).toBe(first.panels[0]!.id);
    const changed = addResult(first, { ...desks('7'), revision: 1 });
    expect(changed.panels).toHaveLength(2);
    expect(changed.panels[1]!.id).not.toBe(first.panels[0]!.id);
    expect(view(desks('7', 9)).id).toBe(view(desks(9, '7')).id);
    expect(view(desks('7', 9)).id).not.toBe(view(desks(7, '9')).id);
    const cell = (desk: unknown, team: unknown) => view({ ...matrix, rows: [{ desk, team, wait: 1 }] });
    expect(cell(7, true).id).not.toBe(cell(7, 'true').id);
    expect(cell(7, true).id).not.toBe(cell('7', true).id);
    expect(cell(7, true).id).toBe(cell(8, false).id);
  });

  it('refuses separate rankings, missing partners, one observation and non-finite numeric cells', () => {
    refused({ ...scatter, rows: [{ size: 3 }, { wait: 2 }] }, /finite/);
    refused({ ...scatter, rows: [scatter.rows[0]!] }, /two observations/);
    for (const wait of [null, undefined, '', '3', false, 2n, NaN, Infinity, {}, []]) {
      refused({ ...scatter, rows: [...scatter.rows, { size: 3, wait }] }, /finite/);
    }
    expect(view({ ...scatter, rows: [{ size: -0, wait: 0 }, { size: 0, wait: 0 }] }).rows[0]!.size).toBe(0);
  });

  it('requires actual observations and representable bins before showing a histogram', () => {
    refused({ ...histogram, grain: 'aggregate', statistic: 'p95' }, /individual observations/);
    refused({ ...histogram, fields: ['lo', 'hi', 'count'] }, /fields/);
    refused({ ...histogram, rows: [{ wait: 1 }, { wait: 1 }] }, /edges/);
    refused({ ...histogram, rows: [{ wait: 1 }, { wait: 1 + Number.EPSILON }] }, /edges/);
    refused({ ...histogram, statistic: 'p95' }, /individual observations/);
    expect(view(histogram).bins?.reduce((n, b) => n + b.count, 0)).toBe(3);
    expect(view(histogram).rows).toHaveLength(3);
  });
});

describe('Boundary of a completed result', () => {
  it('requires a valid address, scope, metadata and ordered fields', () => {
    for (const revision of ['0', -1, NaN, Number.MAX_SAFE_INTEGER + 1, 0.5]) {
      refused({ ...compare, revision: revision as number }, /revision/);
    }
    for (const name of ['conversation', 'resultId', 'scope', 'subject', 'title', 'window', 'unit', 'statistic']) {
      refused({ ...compare, [name]: '' });
      refused({ ...compare, [name]: 'a'.repeat(161) });
      refused({ ...compare, [name]: ['x'] });
    }
    refused({ ...compare, grain: 'unknown' as never }, /aggregate/);
    refused({ ...compare, intent: 'constructor' as never }, /supported/);
    refused({ ...compare, intent: 42 as never });
    refused({ ...compare, fields: ['desk', 'desk'] }, /distinct/);
    refused({ ...compare, fields: ['desk', ' desk'] }, /distinct/);
    refused({ ...compare, fields: ['desk', 'desk\u200b'] }, /distinct/);
    refused({ ...compare, unit: '\u200b' });
    refused({ ...compare, fields: ['desk', '   '] });
    refused({ ...compare, fields: null as never });
    refused({ ...compare, fields: ['desk'] });
  });

  it('uses plain, explicit data fields without invoking accessors or inherited properties', () => {
    const getter = vi.fn(() => 'sensitive');
    const property = { enumerable: true, get: getter };
    refused(Object.defineProperty({ ...compare }, 'prefer', property));
    refused({ ...compare, rows: [Object.defineProperty({ desk: 'A' }, 'wait', property)] });
    refused({ ...compare, rows: Object.defineProperty([], 0, property) });
    refused({ ...compare, rows: [Object.create({ desk: 'A', wait: 1 })] });
    refused({ ...compare, rows: [Object.defineProperty({ desk: 'A' }, 'wait', { value: 4 })] });
    refused({ ...compare, rows: [Object.create(null)] });
    refused({ ...compare, rows: [null as never] });
    refused({ ...compare, rows: [[] as never] });
    refused({ ...compare, rows: null as never });
    refused({ ...compare, rows: [] });
    refused({ ...compare, rows: Array(100_001) });
    refused({ ...compare, rows: Array(1) });
    expect(getter).not.toHaveBeenCalled();
  });

  it('never passes an unexpected exception to a reader', () => {
    const broken = new Proxy(compare, { getOwnPropertyDescriptor() { throw Error('private'); } });
    expect(conversationResultIssue(broken)).toBe('Could not verify this result.');
    expect(() => addResult(createConversationDashboard(common.conversation), broken)).toThrow('private');
  });
});
