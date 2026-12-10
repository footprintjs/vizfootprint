// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { vizAsTools } from 'vizfootprint/agent';
import type { RecordedFinding } from 'vizfootprint/session';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { scatterRenderer } from '../contract/renderers.js';
import { emptySelection } from '../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../contract/types.js';

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

it('draws the recorded findings over every matching stock point, labels unsupported positions and removes through the person’s act', async () => {
  const rows = [
    { id: 'a', price: 1, rating: 2, category: 'North' },
    { id: 'b', price: 3, rating: 4, category: 'North' },
    { id: 'c', price: 7, rating: 9, category: 'South' },
  ];
  const def = makeDashboardDef({ rows });
  const s = buildDashboard({ ...def, data: { data: { rows, key: 'id' } } }).createSession();
  const tools = vizAsTools(s, { annotations: true });
  const add = async (finding: unknown) => expect(await tools.call('viz.annotate', { viewId: 'scatter', finding })).toMatchObject({ ok: true });
  await add({ kind: 'marks', field: 'category', value: 'North', label: 'Two northern observations' });
  await add({ kind: 'marks', rowIds: ['a'], label: 'First observation' });
  await add({ kind: 'line', axis: 'y', field: 'rating', at: 4, label: 'Target' });
  await add({ kind: 'band', axis: 'x', field: 'price', from: 1, to: 3, label: 'Range' });
  await add({ kind: 'line', axis: 'y', field: 'price', at: 2, label: 'Different field' });
  await add({ kind: 'line', axis: 'x', field: 'price', at: 3, label: 'Third unit' });
  const findings = async () => (await s.overview()).views.find(v => v.viewId === 'scatter')!.annotations!;
  const size = { width: 500, height: 300 };
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockImplementation(function(this: SVGElement) {
    const [, , w, h] = (this.getAttribute('viewBox') ?? '0 0 500 300').split(' ').map(Number);
    return new DOMRect(10, 20, w, h);
  });
  const host = document.createElement('div');
  document.body.append(host);
  const callbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
  const chart = scatterRenderer().mount(host, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'scatter', callbacks });
  const base = { rows, encodings: { x: 'price', y: 'rating' }, selection: emptySelection('scatter'), theme: {}, hover: null, size };
  chart.update(base);
  const ordinary = host.innerHTML;
  const adapter = createSessionView(sessionSource(s), { as: 'user' });
  await adapter.refresh();
  const remove = vi.fn((id: string) => adapter.removeAnnotation!('scatter', id));
  const update = (annotations: readonly RecordedFinding[]) => chart.update({ ...base, annotations, removeAnnotation: remove });
  const active = await findings();
  update(active);
  const overlay = host.querySelector<SVGSVGElement>('svg[aria-hidden="true"][style*="pointer-events"]')!;
  expect(overlay.style.pointerEvents).toBe('none');
  const groups = overlay.querySelectorAll('g');
  expect(groups[0]!.querySelectorAll('ellipse')).toHaveLength(2);
  expect(groups[1]!.querySelectorAll('ellipse')).toHaveLength(1);
  const dots = host.querySelectorAll('circle.vzf-dot');
  expect(dots).toHaveLength(3);
  expect(Number(groups[2]!.querySelector('line')!.getAttribute('y1'))).toBeCloseTo(Number(dots[1]!.getAttribute('cy')));
  const rect = groups[3]!.querySelector('rect')!;
  expect(Number(rect.getAttribute('width'))).toBeCloseTo(Number(dots[1]!.getAttribute('cx')) - Number(dots[0]!.getAttribute('cx')));
  expect(groups[4]!.children).toHaveLength(0);
  expect(Number(groups[5]!.querySelector('line')!.getAttribute('x1'))).toBeCloseTo(Number(dots[1]!.getAttribute('cx')));
  const notes = [...host.querySelectorAll('ul[aria-label="Chart findings"] li')];
  expect(notes.map(li => li.textContent)).toEqual(active.map((f, i) => expect.stringContaining('Agent · ' + f.label + (i === 4 ? ' No placement on this chart.' : ''))));
  notes[0]!.querySelector('button')!.click();
  expect(remove).toHaveBeenCalledWith(active[0]!.id);
  await remove.mock.results[0]!.value;
  expect(s.log.records.at(-1)!.cause.requestedBy).toBe('user');
  update(await findings());
  expect(host.textContent).not.toContain('Two northern observations');
  expect(callbacks.emit).not.toHaveBeenCalled();
  chart.update(base);
  expect(host.innerHTML).toBe(ordinary);
  chart.unmount();
  adapter.dispose();
});
