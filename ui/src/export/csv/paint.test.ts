// @vitest-environment jsdom
// Case | previous | expected
// Filtered, repeated or empty observations | no chart CSV | two titled columns in paint order
// No current grant, other edition/recipient | image still readable | no CSV or partial data
// Changed grant or paint during return | no chart CSV | no bytes leave the old cut
// Duplicate/newline titles | sheet uses field names | both titles survive by position
// Coerced coordinate, unsupported or clipped drawing | no chart CSV | explicit refusal
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { readCSVRecords } from 'vizfootprint/data';
import { bindChartExport, exportView, readChartCsv, readViewExport, scatterRenderer, lineRenderer,
  type ChartCsvAccess, type ChartProvenance, type RenderState } from '../../index.js';
import { mountedChart, scatterState, yFrame } from '../stock.coverage.helpers.js';

const rows = [{ x: 0, y: 3 }, { x: 0, y: 3 }];
let provenance: ChartProvenance;
let version: string;
let grant: symbol | undefined;
let access: ChartCsvAccess;
const clean: (() => void)[] = [];

beforeEach(async () => {
  const session = buildDashboard({ defaultTable: 'samples', actors: { plot: { actor: 'user' } },
    data: { samples: { source: { format: 'rows', via: 'inline', at: rows } } } }).createSession();
  const overview = await session.overview();
  provenance = { viewId: 'plot', revision: session.revision, overview };
  version = overview.sources.samples!.version;
  grant = Symbol();
  access = { table: 'samples', version, grant, currentGrant: () => grant };
});
afterEach(() => { for (const dispose of clean.splice(0)) dispose(); });

function mount(factory: typeof scatterRenderer | typeof lineRenderer = scatterRenderer) {
  const chart = mountedChart(factory);
  clean.push(chart.dispose);
  return chart;
}
function coords(file: string) {
  return readCSVRecords(readChartCsv(file).body).records.map(row => row.cells);
}

it('keeps duplicate observations, a genuine zero and CSV-quoted duplicate axis titles by position', () => {
  const chart = mount();
  const label = 'Time, "Δ"\nreading';
  const hidden = vi.fn(() => { throw new Error('hidden column read'); });
  const source = rows.map(row => ({ ...row, get secret() { return hidden(); } }));
  const paint = chart.view.updateForExport({ state: { ...scatterState(source),
    fieldLabels: [{ field: 'x', label }, { field: 'y', label }] }, provenance, csv: access });
  source[0]!.x = 55;
  const file = exportView(chart.view, { format: 'csv', paint });
  expect(coords(file)).toEqual([[label,label], ['0','3'], ['0','3']]);
  expect(readChartCsv(file).table).toBe('samples');
  expect(readViewExport(file)).toMatchObject({ provenanceSource: 'host', revision: provenance.revision,
    sources: { samples: version }, commit: null, warnings: [] });
  expect(hidden).not.toHaveBeenCalled();
});

it('emits the named headers of an empty chart', () => {
  const chart = mount();
  const paint = chart.view.updateForExport({ state: scatterState([]), provenance, csv: access });
  expect(coords(exportView(chart.view, { paint, format: 'csv' }))).toEqual([['x','y']]);
});

it.each(['omitted','missing grant','missing issued grant','changed before paint','failed grant','async grant','missing table','other edition','empty edition','foreign table'])(
  'withholds CSV for %s, preserving a usable SVG from the same paint', condition => {
    const chart = mount();
    let csv: ChartCsvAccess | undefined = access;
    switch (condition) {
      case 'omitted': csv = undefined; break;
      case 'missing grant': grant = undefined; break;
      case 'missing issued grant': csv = { ...access, grant: undefined as never }; break;
      case 'changed before paint': grant = Symbol(); break;
      case 'failed grant': csv = { ...access, currentGrant() { throw new Error('policy detail'); } }; break;
      case 'async grant': csv = { ...access, currentGrant: (async () => Symbol()) as never }; break;
      case 'missing table': csv = { ...access, table: '' }; break;
      case 'other edition': csv = { ...access, version: 'other' }; break;
      case 'empty edition': csv = { ...access, version: '' }; break;
      case 'foreign table': csv = { ...access, table: 'toString' }; break;
    }
    const paint = chart.view.updateForExport({ state: scatterState(rows), provenance, ...(csv && { csv }) });
    expect(() => exportView(chart.view, { paint, format: 'csv' })).toThrow('row grant');
    expect(readViewExport(exportView(chart.view, { paint, format: 'svg' })).sources.samples).toBe(version);
  });

it.each([2,3,4])('withholds on a grant change at check %i, including the final return', at => {
  const chart = mount();
  let calls = 0;
  const next = Symbol();
  const paint = chart.view.updateForExport({ state: scatterState(rows), provenance, csv: {
    ...access, currentGrant: () => ++calls < at ? grant : next,
  } });
  expect(() => exportView(chart.view, { paint, format: 'csv' })).toThrow('row grant');
  expect(calls).toBe(at);
});

it('pins the receiver and the paint across regrant, replacement, a crossed handle and disposal', () => {
  const a = mount(), b = mount();
  const frame = { state: scatterState(rows), provenance, csv: access };
  const old = a.view.updateForExport(frame);
  const originalGrant = grant;
  grant = undefined;
  expect(() => exportView(a.view, { paint: old, format: 'csv' })).toThrow('row grant');
  grant = originalGrant;
  expect(() => exportView(a.view, { paint: old, format: 'csv' })).toThrow('row grant');
  grant = Symbol();
  expect(() => exportView(a.view, { paint: old, format: 'csv' })).toThrow('row grant');
  const successorFrame = { ...frame, csv: { ...access, grant } };
  const fresh = a.view.updateForExport(successorFrame);
  b.view.updateForExport(successorFrame);
  expect(() => exportView(b.view, { paint: fresh, format: 'csv' })).toThrow('paint');
  expect(() => exportView(a.view, { paint: old, format: 'csv' })).toThrow('paint');
  expect(coords(exportView(a.view, { paint: fresh, format: 'csv' }))).toHaveLength(3);
  a.view.unmount();
  expect(() => exportView(a.view, { paint: fresh, format: 'csv' })).toThrow('paint');
});

it('refuses a grant callback that replaces the paint during the final handoff', () => {
  const chart = mount();
  let calls = 0;
  const state = scatterState(rows);
  const paint = chart.view.updateForExport({ state, provenance, csv: { ...access, currentGrant() {
    if (++calls === 4) chart.view.update(state);
    return grant;
  } } });
  expect(() => exportView(chart.view, { paint, format: 'csv' })).toThrow('paint');
  expect(calls).toBe(4);
});

it.each(['null', 'numeric text', 'grouped', 'bounded', 'window-x', 'window-y', 'line'])('withholds an ineligible %s projection', kind => {
  const chart = mount(kind === 'line' ? lineRenderer : scatterRenderer);
  let state: RenderState = scatterState(rows);
  if (kind === 'null') state = scatterState([{ x: null, y: 0 }]);
  if (kind === 'numeric text') state = scatterState([{ x: 0, y: '3' }]);
  if (kind === 'grouped') state = { ...state, encodings: { x: 'x', y: 'y', color: 'x' } };
  if (kind === 'window-x') state = { ...state, window: { x: [0, 1] } };
  if (kind === 'window-y') state = { ...state, window: { y: [0, 2] } };
  if (kind === 'bounded') state = { ...state, frame: yFrame };
  const paint = chart.view.updateForExport({ state, provenance, csv: access });
  expect(() => exportView(chart.view, { paint, format: 'csv' })).toThrow('scatter projection');
});

it('withholds the two-column projection if a third field supplies point labels', () => {
  const element = document.body.appendChild(document.createElement('div'));
  const bound = bindChartExport(scatterRenderer, element, { viewId: 'plot', callbacks: {
    emit() {}, hover() {}, reencodeRequest() {}, navigate() {},
  } }, { labelField: 'name' });
  if (!bound.ok) throw new Error(bound.gap.detail);
  try {
    const paint = bound.view.updateForExport({ state: scatterState([{ x: 2, y: 3, name: 'sample' }]), provenance, csv: access });
    expect(element.querySelector('circle.vzf-dot')?.getAttribute('aria-label')).toContain('sample');
    expect(() => exportView(bound.view, { format: 'csv', paint })).toThrow('scatter projection');
  } finally { bound.view.unmount(); element.remove(); }
});

it('omits an unplaceable coordinate and retains the observation the chart drew', () => {
  const chart = mount();
  const state = scatterState([{ x: 1, y: Infinity }, { x: 2, y: 4 }]);
  const paint = chart.view.updateForExport({ state, provenance, csv: access });
  expect(chart.element.querySelectorAll('circle.vzf-dot')).toHaveLength(1);
  expect(coords(exportView(chart.view, { format: 'csv', paint }))).toEqual([['x','y'],['2','4']]);
});
