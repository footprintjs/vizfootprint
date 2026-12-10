// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { bindChartExport, emptySelection, exportView, readViewExport, scatterRenderer,
  type ChartPaint, type ChartProvenance, type RenderState } from '../index.js';

const callbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
const rows = [{ x: 1, y: 5 }, { x: 2, y: 10 }];
const state: RenderState = { rows, encodings: { x: 'x', y: 'y' }, selection: emptySelection(),
  hover: null, theme: {}, size: { width: 420, height: 240 } };
let provenance: ChartProvenance;
beforeEach(async () => {
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { source: { format: 'rows', via: 'inline', at: rows } } } }).createSession();
  provenance = { viewId: 'plot', revision: session.revision, overview: await session.overview() };
});
const clean: (() => void)[] = [];
afterEach(() => { for (const fn of clean.splice(0)) fn(); });
function open() {
  const el = document.createElement('main');
  document.body.append(el);
  const result = bindChartExport(scatterRenderer, el, { viewId: 'plot', callbacks });
  if (!result.ok) throw new Error(result.gap.detail);
  const chart = result.view;
  clean.push(() => { chart.unmount(); el.remove(); });
  return { el, chart, update: () => chart.updateForExport({ state, provenance }),
    file: (paint: ChartPaint) => exportView(chart, { paint, format: 'svg' }) };
}

it('accepts only the latest completed paint of this binding, even for identical frames and view IDs', () => {
  const a = open(), b = open();
  const first = a.update(), other = b.update(), next = a.update();
  expect(() => a.file(first)).toThrow('paint');
  expect(() => a.file(other)).toThrow('paint');
  expect(() => b.file(next)).toThrow('paint');
  expect(readViewExport(a.file(next)).provenanceSource).toBe('host');
  expect(readViewExport(b.file(other)).viewId).toBe('plot');
  a.chart.update(state);
  expect(() => a.file(next)).toThrow('paint');
  const last = a.update();
  a.chart.unmount();
  expect(() => a.file(last)).toThrow('paint');
});

it('retires the handle before getters, including a reentrant update whose original error is caught', () => {
  const a = open(), previous = a.update();
  const getter = vi.fn(() => {
    expect(() => a.file(previous)).toThrow('paint');
    expect(() => a.chart.update(state)).toThrow('paint');
    return [];
  });
  expect(() => a.chart.updateForExport({ state, provenance: { ...provenance,
    get warnings() { return getter(); } } })).toThrow('paint');
  expect(getter).toHaveBeenCalledOnce();
  expect(() => a.file(previous)).toThrow('paint');
  expect(a.file(a.update())).toContain('Host provenance');
});

it('retires the old handle on a refused or throwing update and on a failed capture', () => {
  const a = open();
  const refused = { ...state, layers: [{ layerId: 'other', table: 'points', kind: 'point', rows, encodings: state.encodings }] };
  const first = a.update();
  expect(a.chart.update(refused)).toMatchObject({ ok: false, gap: { code: 'layers-unsupported' } });
  expect(() => a.file(first)).toThrow('paint');
  const second = a.update();
  expect(() => a.chart.updateForExport({ state: refused, provenance })).toThrow('not drawn');
  expect(() => a.file(second)).toThrow('paint');
  const third = a.update();
  const error = new Error('input unavailable');
  expect(() => a.chart.updateForExport({ provenance, get state(): never { throw error; } })).toThrow(error);
  expect(() => a.file(third)).toThrow('paint');
  const fourth = a.update();
  const measure = vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockImplementationOnce(() => { throw error; });
  try { expect(() => a.update()).toThrow(error); } finally { measure.mockRestore(); }
  expect(() => a.file(fourth)).toThrow('paint');
  expect(a.file(a.update())).toContain('Host provenance');
});

it('releases a mount on disposal during an update and on failed admission', () => {
  const a = open(), old = a.update();
  expect(() => bindChartExport(scatterRenderer, a.el, { viewId: 'plot', callbacks })).toThrow('already');
  expect(() => a.chart.updateForExport({ provenance, get state() { a.chart.unmount(); return state; } })).toThrow('paint');
  expect(() => a.file(old)).toThrow('paint');
  expect(() => a.update()).toThrow('paint');
  expect(() => Reflect.apply(bindChartExport, null, [() => ({}), a.el, { viewId: 'plot', callbacks }])).toThrow('stock');
  expect(bindChartExport(scatterRenderer, a.el, { viewId: 'plot', callbacks, hostProtocolVersion: '99.0' }).ok).toBe(false);
  const retry = bindChartExport(scatterRenderer, a.el, { viewId: 'plot', callbacks });
  expect(retry.ok).toBe(true);
  if (retry.ok) retry.view.unmount();
});

it('checks mount and handle again after caller options and file serialization', () => {
  const a = open(), old = a.update();
  expect(() => Reflect.apply(exportView, null, [{}, { paint: old, format: 'svg' }])).toThrow('paint');
  expect(() => Reflect.apply(exportView, null, [a.chart, { paint: old, format: 'pdf' }])).toThrow('SVG');
  expect(() => exportView(a.chart, { paint: old, format: 'svg', get caption() {
    a.update(); return true;
  } })).toThrow('paint');
  const current = a.update();
  const original = XMLSerializer.prototype.serializeToString;
  const spy = vi.spyOn(XMLSerializer.prototype, 'serializeToString').mockImplementationOnce(function (node) {
    a.chart.update(state);
    return original.call(new XMLSerializer(), node);
  });
  try { expect(() => a.file(current)).toThrow('paint'); } finally { spy.mockRestore(); }
});

it('refuses external changes before and after observer delivery, and a disconnected mount', async () => {
  const a = open(), old = a.update();
  a.el.querySelector('circle')!.setAttribute('r', '100');
  expect(() => a.file(old)).toThrow('changed');
  const next = a.update();
  a.el.querySelector('circle')!.setAttribute('r', '200');
  await Promise.resolve();
  expect(() => a.file(next)).toThrow('changed');
  a.el.remove();
  expect(() => a.update()).toThrow('mounted');
});

it('copies host disclosures before returning the handle and refuses host objects with deferred serialization', () => {
  const a = open(), warnings = ['known at paint'];
  const paint = a.chart.updateForExport({ state, provenance: { ...provenance, warnings } });
  warnings[0] = 'later';
  expect(readViewExport(a.file(paint)).warnings).toEqual(['known at paint']);
  const toJSON = vi.fn(() => 'later');
  expect(() => Reflect.apply(a.chart.updateForExport, a.chart, [{ state,
    provenance: { ...provenance, warnings: [{ toJSON }] } }])).toThrow('text values');
  expect(toJSON).not.toHaveBeenCalled();
  expect(() => a.file(paint)).toThrow('paint');
});

it('keeps the starting paint pinned when the format getter updates the view and substitutes a new handle', () => {
  const a = open();
  let paint = a.update();
  const options = { get format(): 'svg' { paint = a.update(); return 'svg'; }, get paint() { return paint; } };
  expect(() => exportView(a.chart, options)).toThrow('matching chart paint');
  expect(a.file(paint)).toContain('Host provenance');
});
