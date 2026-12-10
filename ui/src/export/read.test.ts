// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { readViewExport } from '../index.js';

const ns = 'http://www.w3.org/2000/svg';
const record = { provenanceSource: 'host', viewId: 'plot', revision: 'revision', commit: null, sources: {}, resources: {},
  exportedAt: '2026-04-01T12:00:00.000Z', warnings: [] };
const entry = (data: unknown) => `<metadata data-format="vizfootprint/chart-export" data-version="1">${JSON.stringify(data)}</metadata>`;
const svg = (inside: string) => `<svg xmlns="${ns}">${inside}</svg>`;

it.each([
  'not SVG', '<svg/>', `<g xmlns="${ns}">${entry(record)}</g>`,
  svg(`<g>${entry(record)}</g>`), svg(entry(record) + entry(record)),
  svg('<metadata xmlns="urn:other" data-format="vizfootprint/chart-export"/>'),
  svg('<metadata data-format="other"/>'),
])('accepts exactly one top-level chart record in its namespace', file => {
  expect(() => readViewExport(file)).toThrow('one chart export record');
});

it.each([null, { ...record, provenanceSource: 'session' }, { ...record, viewId: 1 }, { ...record, viewId: '' }, { ...record, revision: 1 }, { ...record, revision: '' },
  { ...record, commit: false }, { ...record, sources: { table: 3 } }, { ...record, sources: [] },
  { ...record, resources: null }, { ...record, resources: 0 }, { ...record, exportedAt: 0 },
  { ...record, exportedAt: 'not a date' }, { ...record, warnings: null }, { ...record, warnings: [1] }])(
  'refuses an incomplete or invalid record', data => { expect(() => readViewExport(svg(entry(data)))).toThrow('Invalid chart export record'); });

it('refuses a future record version', () => {
  expect(() => readViewExport(svg(entry(record).replace('data-version="1"', 'data-version="2"')))).toThrow('record version');
});
