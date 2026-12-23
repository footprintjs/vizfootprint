// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { matchEmission } from '../../primitives/pointSelect.js';
import { locatePort } from '../../contract/locate.js';
import type { GeoFeatureCollection } from '../../charts/VizMap.js';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { MAX_SCREEN_ROWS } from '../../contract/locate.js';
import { GeoMap } from '../GeoMap.js';

afterEach(cleanup);
const data = ['West', 'Middle', 'East'].map((region, i) => ({ region, value: i + 1 }));
const geo: GeoFeatureCollection = {
  type: 'FeatureCollection',
  features: data.map(({ region }, x) => ({
    type: 'Feature',
    properties: { name: region },
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [x, 0],
          [x, 1],
          [x + 1, 1],
          [x + 1, 0],
          [x, 0],
        ],
      ],
    },
  })),
};
async function scene(as: 'user' | 'agent' = 'user') {
  const session = buildDashboard({
    meta: { title: 'Test' },
    data: { t: { rows: data, key: 'region' } },
    defaultTable: 't',
    actors: { map: { actor: 'user' } },
    encodings: [{ viewId: 'map', chartKind: 'map', channels: ['region'], initial: { region: 'region' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as });
  await view.refresh();
  return { view, viewId: 'map', geo, data, regionField: 'region', locate: locatePort() };
}
const click = async (node: Element) =>
  act(async () => {
    fireEvent.click(node);
  });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

it('keeps the regional selection on both sides of each recorded camera move and ignores stale geometry', async () => {
  const props = await scene();
  const { view } = props;
  const { container, rerender } = render(
    <GeoMap {...props} layers={(frame) => <circle cx={frame.project([0.5, 0.5])[0]} r="1" />} />,
  );
  expect(button('Zoom to selection').disabled).toBe(true);
  const before = container.querySelector('circle')!.getAttribute('cx');
  await click(container.querySelector('[data-region="East"]')!);
  expect(button('Zoom to selection').disabled).toBe(false);
  const committed = view.getState().selections;
  await click(button('Zoom to selection'));
  expect(container.querySelector('circle')!.getAttribute('cx')).not.toEqual(before);
  expect(container.querySelector('[data-region="West"]')).toBeNull();
  expect(view.getState().commits).toHaveLength(2);
  const zoomed = container.querySelector('[data-region="East"]')!.getAttribute('d');
  await act(async () => {
    await view.stepBack();
  });
  expect(container.querySelector('[data-region="West"]')).toBeTruthy();
  await act(async () => {
    await view.stepForward();
  });
  expect(container.querySelector('[data-region="East"]')!.getAttribute('d')).toBe(zoomed);
  expect(view.getState().selections).toEqual(committed);
  rerender(<GeoMap {...props} projection="mercator" />);
  expect(screen.getByText(/Saved map view/)).toBeTruthy();
  await click(button('Zoom in'));
  expect(screen.queryByText(/Saved map view/)).toBeNull();
  await act(async () => { await view.stepBack(); });
  rerender(<GeoMap {...props} />);
  await click(button('Fit map'));
  await act(async () => {
    await view.emit('map', matchEmission('region', ['Middle'], true));
  });
  expect(button('Zoom to selection').disabled).toBe(true);
});

it('keeps navigation refusals visible, rejects invalid input and withholds unsupported inverse controls', async () => {
  const props = await scene('agent');
  const brush = { layers: ['points'], predicate: 'contained' as const, onApply: vi.fn() };
  const { rerender } = render(<GeoMap {...props} brush={brush} />);
  await click(button('Zoom in'));
  expect(screen.getByRole('alert').textContent).toBeTruthy();
  expect(props.view.getState().commits).toHaveLength(0);
  rerender(<GeoMap {...props} brush={brush} projection={{ id: 'custom', project: (p) => p }} />);
  expect(screen.getByText(/Area filters require/)).toBeTruthy();
  rerender(
    <GeoMap {...props} brush={brush} projection={{ id: 'opaque', project: (p) => p, axisAligned: true }} />,
  );
  expect(screen.getByText(/Area filters require/)).toBeTruthy();
  rerender(<GeoMap {...props} coordinates="planar" projection="mercator" />);
  expect(screen.getByText(/Check the map/)).toBeTruthy();
  rerender(<GeoMap {...props} budget={{ maxFeatures: -9 }} />);
  expect(screen.getByText(/Invalid boundary/)).toBeTruthy();
  for (const size of [{ width: 0 }, { height: 0 }, { width: Infinity }]) {
    rerender(<GeoMap {...props} {...size} />);
    expect(screen.getByText(/needs more room/)).toBeTruthy();
  }
});

it('a pick or a camera move whose door rejects is said to be unknown, never dropped, and the error goes to the host', async () => {
  const props = await scene();
  const reported: unknown[] = [];
  vi.stubGlobal('reportError', (error: unknown) => reported.push(error));
  const lost = new Error('the server went away');
  const said = 'the session did not answer: the server went away — it is not known whether this was recorded, so check before trying again';
  const view = { ...props.view, emit: () => Promise.reject(lost), setLayoutNote: () => Promise.reject(lost) };
  const { container } = render(<GeoMap {...props} view={view} />);
  await click(container.querySelector('[data-region="East"]')!);
  expect(screen.getByRole('alert').textContent).toBe(said);
  expect(reported).toEqual([lost]);
  cleanup();
  render(<GeoMap {...props} view={view} />);
  await click(button('Zoom in'));
  expect(screen.getByRole('alert').textContent).toBe(said);
  expect(reported).toEqual([lost, lost]);
  vi.unstubAllGlobals();
});

it('refuses transient locations, suppresses post-drag clicks and records only a completed changed gesture', async () => {
  const props = await scene();
  const { container, rerender } = render(<GeoMap {...props} />);
  const svg = container.querySelector('svg')!;
  const box = svg.parentElement!;
  box.setPointerCapture = vi.fn();
  const point = (type: string, x: number, y = 125, id = 1, button = 0) =>
    fireEvent(
      box,
      Object.assign(new MouseEvent('pointer' + type, { bubbles: true, clientX: x, clientY: y, button }), {
        pointerId: id,
      }),
    );
  point('down', 100);
  box.getBoundingClientRect = svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 420, height: 340 } as DOMRect);
  const locate = () => props.locate.locate({ kind: 'mark', mark: { by: 'category', category: 'Middle' } });
  const layer = container.querySelector('[data-vzf-geography]')!;
  expect(locate().found).toBe(true);
  point('down', 0);
  point('down', 420);
  point('down', 100, 0);
  point('down', 100, 339);
  point('down', 100, 50, 1, 2);
  point('move', 110);
  point('up', 120);
  point('down', 100);
  point('up', 100);
  point('down', 100);
  point('move', 110);
  point('cancel', 110);
  point('down', 100);
  point('move', 110);
  point('up', 110);
  expect(props.view.getState().commits).toHaveLength(0);
  expect(box.getAttribute('data-vzf-drag')).toBe('pinch'); // nowhere to move: one finger scrolls the page
  await click(button('Zoom in'));
  expect(box.getAttribute('data-vzf-drag')).toBe('xy');
  point('down', 100);
  point('down', 200, 125, 2);
  point('move', 150);
  point('up', 200, 125, 2);
  expect(layer.hasAttribute('transform')).toBe(true);
  expect(locate()).toMatchObject({ found: false, reason: 'not-answered' });
  point('cancel', 150);
  expect(layer.hasAttribute('transform')).toBe(false);
  point('down', 135);
  point('move', 190);
  fireEvent(window, new Event('blur'));
  point('up', 190);
  expect(layer.hasAttribute('transform')).toBe(false);
  point('down', 140);
  point('move', 220);
  rerender(<GeoMap {...props} sourceRevision="new-scope"/>);
  point('up', 220);
  expect(layer.hasAttribute('transform')).toBe(false);
  expect(props.view.getState().commits).toHaveLength(1);
  point('down', 180);
  point('move', 205);
  point('move', 225);
  await act(async () => {
    point('up', 225);
  });
  expect(layer.hasAttribute('transform')).toBe(false);
  expect(props.view.getState().commits).toHaveLength(2);
  const bar = container.querySelector('[data-region="Middle"]')!;
  fireEvent.click(bar, { detail: 1 });
  expect(props.view.getState().selections).toEqual([]);
  await click(bar);
  expect(props.view.getState().selections).toHaveLength(1);
});

it('a press with Ctrl moves nothing, and its click adds a region after the map has been moved too', async () => {
  const props = await scene();
  const { container } = render(<GeoMap {...props} />);
  const svg = container.querySelector('svg')!;
  const box = svg.parentElement!;
  box.setPointerCapture = vi.fn();
  box.getBoundingClientRect = svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 420, height: 340 } as DOMRect);
  const region = (name: string) => container.querySelector(`[data-region="${name}"]`)!;
  /** One press as a browser sends it: the pointer's events, then the click of the button it was pressed with. */
  const press = async (on: Element, from: number, to: number, ctrlKey = false) => {
    for (const [type, clientX] of [['pointerdown', from], ['pointermove', to], ['pointerup', to]] as const) {
      await act(async () => {
        fireEvent(on, Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 125, ctrlKey }), { pointerId: 1 }));
      });
    }
    await act(async () => { fireEvent.click(on, { detail: 1, ctrlKey }); });
  };
  const held = () => props.view.getState().selections.map(({ kind, value }) => [kind, value]);
  await click(button('Zoom in'));
  const layer = container.querySelector('[data-vzf-geography]')!;
  await press(region('Middle'), 180, 225);
  const moved = props.view.getState().commits.length;
  expect(moved).toBe(2); // the zoom, the move: the click that ended the drag picked nothing
  expect(held()).toEqual([]);
  // the first press after it, with Ctrl: it moves no map, and its click is the region's
  await press(region('Middle'), 200, 240, true);
  expect(layer.hasAttribute('transform')).toBe(false);
  expect(props.view.getState().commits).toHaveLength(moved + 1);
  expect(held()).toEqual([['match', { values: ['Middle'] }]]);
  await press(region('West'), 100, 100, true);
  expect(held()).toEqual([['match', { values: ['Middle', 'West'] }]]);
});

it('a second finger that touches a moving map does not make the click after the move a press on a region', async () => {
  const props = await scene();
  const { container } = render(<GeoMap {...props} />);
  const svg = container.querySelector('svg')!;
  const box = svg.parentElement!;
  box.setPointerCapture = vi.fn();
  box.getBoundingClientRect = svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 420, height: 340 } as DOMRect);
  await click(button('Zoom in'));
  const region = container.querySelector('[data-region="Middle"]')!;
  const finger = (type: string, pointerId: number, clientX: number) => act(async () => {
    fireEvent(region, Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY: 125 }), { pointerId }));
  });
  await finger('pointerdown', 1, 180);
  await finger('pointermove', 1, 225);
  await finger('pointerdown', 2, 300);
  await finger('pointerup', 2, 300);
  await finger('pointerup', 1, 225);
  expect(props.view.getState().commits).toHaveLength(2); // the zoom, the move
  await act(async () => { fireEvent.click(region, { detail: 1 }); });
  expect(props.view.getState().selections).toEqual([]);
});

it('publishes a revised screen description after camera and geometry changes, without embedding the rings', async () => {
  const props = await scene();
  const context = createDashboardContext();
  const picture = (shape: GeoFeatureCollection) => (
    <DashboardContextProvider context={context}>
      <GeoMap {...props} geo={shape} />
    </DashboardContextProvider>
  );
  const { rerender } = render(picture(geo));
  const current = () => context.read().charts[0]!;
  const original = current();
  expect(original).toMatchObject({ actions: ['select'], marks: 3, details: { zoom: 1, projection: 'regional' } });
  await click(button('Zoom in'));
  expect(current().details).toMatchObject({ zoom: 1.5 });
  expect(current().details?.mapRevision).not.toBe(original.details?.mapRevision);
  const more = {
    ...geo,
    features: Array.from({ length: MAX_SCREEN_ROWS + 1 }, (_, i) => ({
      ...geo.features[0]!,
      properties: { name: 'test' + i },
    })),
  };
  rerender(picture(more));
  expect(current().marks).toBe(MAX_SCREEN_ROWS + 1);
  expect(current().details?.mapRevision).not.toBe(original.details?.mapRevision);
  expect(JSON.stringify(current())).not.toContain('Polygon');
});
