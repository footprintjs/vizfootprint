// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { pinCitation, verifyFigure, type WorkspaceFigure } from './citation.js';
import { comparison } from './compare.js';

const address = { sheetId: 'orders', revision: 'r', sourceVersion: 'd', commitId: 'c', chartId: 'bars' };
const held: WorkspaceFigure = {
  citation: address, label: 'East', phrase: 'East orders', filters: 'All',
  measure: 'Items', period: 'Q1', unit: 'boxes', value: 15, render: () => null,
};
describe('an exact saved figure', () => {
  it('copies only the five address fields, independently of changes to the source and of display names', () => {
    const source = { ...address, grant: 'not an address', label: 'old' };
    const pinned = pinCitation(source);
    source.sheetId = 'another';
    expect(Object.isFrozen(pinned)).toBe(true);
    expect(pinned).toEqual(address);
    const read = vi.fn((_pin: typeof address) => held);
    expect(verifyFigure(JSON.parse(JSON.stringify(pinned)), read)?.value).toBe(15);
    expect(Object.isFrozen(read.mock.calls[0]![0])).toBe(true);
  });

  it.each(Object.keys(address))('refuses empty, corrupt or changed %s before exposing the figure', field => {
    const read = vi.fn((_pin: typeof address) => held);
    expect(verifyFigure({ ...address, [field]: ' ' }, read)).toBeUndefined();
    expect(verifyFigure({ ...address, [field]: 5 }, read)).toBeUndefined();
    expect(read).not.toHaveBeenCalled();
    expect(verifyFigure({ ...address, [field]: 'different' }, read)).toBeUndefined();
  });

  it('treats incomplete measurements and aborted reads as unavailable', () => {
    for (const change of [{ value: Infinity }, { unit: '' }, { period: ' ' }, { signal: AbortSignal.abort() }]) {
      expect(verifyFigure(address, () => ({ ...held, ...change }))).toBeUndefined();
    }
    expect(verifyFigure(address, () => undefined)).toBeUndefined();
    expect(verifyFigure(address, () => { throw Error('private'); })).toBeUndefined();
  });
});

describe('comparison of exactly two verified snapshots', () => {
  it('handles missing evidence on either side and never guesses a pair', () => {
    for (const pair of [[], [held], [undefined, held], [held, undefined], [held, held, held]]) {
      expect(comparison(pair)).toBeUndefined();
    }
  });
  it.each(['period', 'measure', 'unit'])('explains a %s mismatch', field => {
    expect(comparison([held, { ...held, [field]: 'different' }])).toBe(`The ${field}s differ, so no difference is shown.`);
  });
  it('computes second minus first with an explicit approximation, zero and overflow rules', () => {
    expect(comparison([held, { ...held, value: 0 }])).toBe('Second minus first = -15 boxes');
    expect(comparison([held, held])).toBe('Second minus first = 0 boxes');
    expect(comparison([held, { ...held, value: 1515 }])).toBe('Second minus first = 1,500 boxes');
    expect(comparison([{ ...held, unit: '%' }, { ...held, unit: '%', value: 13 }])).toBe('Second minus first = -2%');
    expect(comparison([held, { ...held, value: 15 + 1 / 3 }])).toBe('Second minus first ≈ 0.333 boxes');
    expect(comparison([{ ...held, value: -Number.MAX_VALUE }, { ...held, value: Number.MAX_VALUE }])).toMatch(/numeric range/);
  });
});
