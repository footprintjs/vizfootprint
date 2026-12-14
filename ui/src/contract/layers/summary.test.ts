// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {
  bindRenderer, createDashboardContext, emptySelection, errorBarLayer, layeredRenderer,
  type LayerMount, type LayerSummary,
} from '../../index.js';

const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach(release => release()); });

function paint(summary: LayerMount['summary'], includeValues = true) {
  const spec = { kind: 'threshold' };
  const onUpdate = vi.fn();
  const mount = {
    ...errorBarLayer, kind: spec.kind,
    describe: () => 'Private annotation',
    mount: () => ({
      update: onUpdate, unmount: vi.fn(),
      ...(summary && { summary }),
    }),
  };
  const renderer = layeredRenderer({ layers: { sample: spec }, adapters: [mount] });
  const dashboardContext = createDashboardContext({ includeValues });
  const callbacks = { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() };
  const el = document.createElement('div');
  const bound = bindRenderer(renderer, el, { viewId: 'plot', callbacks, dashboardContext });
  if (!bound.ok) throw Error(bound.gap.detail);
  cleanups.push(() => bound.view.unmount());
  const update = () => bound.view.update({
    rows: [], encodings: {}, selection: emptySelection('plot'), hover: null, theme: {},
    size: { width: 480, height: 320 }, layers: [{
      layerId: 'sample', table: 't', rows: [{ a: 1 }], encodings: { x: 'a', y: 'a' },
    }],
  });
  update();
  return {
    update, el, read: () => dashboardContext.read().charts.find(c => c.viewId === 'plot~sample'),
    failUpdate: () => onUpdate.mockImplementationOnce(() => { throw Error('failed paint'); }),
  };
}

it('does not infer a summary from the accessible name and only republishes approved fields', () => {
  const unregistered = paint(undefined);
  expect(unregistered.el.querySelector('svg.vzf-layer-mount')?.getAttribute('aria-label')).toBe('Private annotation');
  expect(unregistered.read()).toBeUndefined();
  const details = { average: 3 };
  const { read, update } = paint(() => ({
    marks: 1, omitted: 0, details, title: 'Private title', viewId: 'different', rows: ['secret'],
  }));
  const before = read()!;
  expect(before.details).toEqual({ average: 3 });
  expect(JSON.stringify(before)).not.toMatch(/Private|different|secret/);
  details.average = 4;
  update();
  expect(read()!.details).toEqual({ average: 4 });
  expect(before.details).toEqual({ average: 3 });
});

it('withdraws the committed layer after an update throws', () => {
  const { failUpdate, update, read } = paint(() => ({ marks: 0, omitted: 1 }));
  expect(read()).toMatchObject({ marks: 0, omitted: 1 });
  failUpdate();
  update();
  expect(read()).toBeUndefined();
});

it('replaces an unsafe or failed summary without copying thrown text or invoking field getters', () => {
  const getter = vi.fn();
  let summary: LayerSummary = { marks: 1, omitted: 0, details: { average: 4 } };
  const { read, update } = paint(() => summary);
  expect(read()!.marks).toBe(1);
  for (const next of [
    Object.defineProperty({}, 'marks', { get: getter }),
    { marks: -1, omitted: 0 }, { marks: 0, omitted: -1 },
    { marks: 0, omitted: 0, partial: 'true' }, { marks: 1.4, omitted: 0 },
    { marks: 0, omitted: NaN },
  ]) {
    summary = next as LayerSummary;
    update();
    expect(read()).toMatchObject({ unavailable: 'Layer description unavailable', partial: true });
    expect(read()!.details).toBeUndefined();
  }
  const failing = paint(() => { throw Error('never expose'); });
  expect(failing.read()!.unavailable).toBe('Layer description unavailable');
  const hidden = paint(() => Object.defineProperty({ marks: 3, omitted: 2 }, 'details', { get: getter }), false);
  expect(hidden.read()).toMatchObject({ marks: 3, omitted: 2 });
  expect(getter).not.toHaveBeenCalled();
});
