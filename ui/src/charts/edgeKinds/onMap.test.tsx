// @vitest-environment jsdom
/**
 * KINDS OF EDGES ON A MAP THE CHART LAYS OUT, with boxes, captions and arrows.
 *
 * | the drawing             | the legend                                           | an exported picture                 |
 * |-------------------------|------------------------------------------------------|-------------------------------------|
 * | fits the chart          | in the drawing's own SVG, under it                   | that SVG                            |
 * | a map that scrolls      | in an SVG of its own under the frame, and it stays   | the whole map, the legend under it  |
 * | no edge, so no kind     | none                                                 | the drawing alone                   |
 *
 * Over generated networks: every line has the look of its entry, the parts of the chart are together as high as the
 * host asked, and the picture holds every mark and the legend once.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { grid, layered } from 'vizfootprint/analysis';
import type { ChartEmission } from 'vizfootprint/selection';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import { captureDrawing } from '../../export/file.js';
import { staticPlot } from '../../export/staticSvg.js';
import { chartWarnings } from '../../export/warnings.js';
import type { SelectionView } from '../../index.js';
import { TextScale } from '../../theme/TextScale.js';
import { boxNode } from '../networkBox/boxNode.js';
import { autoLayout, VizNetwork, type NetworkEdge, type VizNetworkProps } from '../VizNetwork.js';
import { edgeKinds } from './edgeKinds.js';
import type { EdgeKindsOptions } from './types.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(cleanup);

const NAMES = ['flour', 'water', 'starter', 'butter', 'dough', 'bread', 'croissant', 'toast'];
const nodeOf = (id: string, i: number) => ({ id, x: i % 3, y: Math.floor(i / 3), row: { item: id } });
const edgeOf = (from: number, to: number, how: unknown, i = 0, label?: string): NetworkEdge => {
  const [a, b] = [nodeOf(NAMES[from]!, from), nodeOf(NAMES[to]!, to)];
  return { source: a.id, target: b.id, sx: a.x, sy: a.y, tx: b.x, ty: b.y, row: { step: `s${i}`, how }, ...(label !== undefined && { label }) };
};
const EDGES = [edgeOf(0, 2, 'hand', 0), edgeOf(1, 2, 'machine', 1), edgeOf(2, 4, 'hand', 2), edgeOf(4, 5, 'machine', 3)];
const chart = (props: Partial<VizNetworkProps> = {}, options: Partial<EdgeKindsOptions> = {}) => (
  <VizNetwork keyField="item" nodes={NAMES.map(nodeOf)} edges={EDGES} onEmit={() => {}} node={boxNode()} layout={autoLayout(layered)} edgeKinds={edgeKinds({ field: 'how', ...options })} {...props} />
);
const mapOf = (root: Element) => root.querySelector('svg.vzf-net-picture')!;
const legendOf = (root: Element) => root.querySelector('svg.vzf-net-below');
const box = (svg: Element) => svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
const lookOf = (el: Element) => `${el.classList.contains('vzf-net-light') ? 'thin ' : ''}${(el.querySelector('path') ?? el as SVGElement).style.strokeDasharray}`;
const legend = (root: Element) => new Map([...root.querySelectorAll('.vzf-net-kinds > g')].map((entry) => [entry.querySelector('text')!.textContent!, lookOf(entry.querySelector('line')!)]));
const lines = (root: Element) => [...root.querySelectorAll('[data-edge] .vzf-net-edge')];

describe('the legend of a map that scrolls', () => {
  it('stands under the frame and not in it, and the frame leaves it its height', () => {
    const { container } = render(chart({ height: 240, edgePress: { field: 'nothing', emit: () => {} } }));
    const parts = [...container.children].map((part) => part.getAttribute('class'));
    expect(parts.slice(0, 3)).toEqual(['vzf-net-notes', 'vzf-net-scroll', 'vzf-net-below']);
    expect(mapOf(container).closest('.vzf-net-scroll')!.querySelector('.vzf-net-kinds')).toBeNull();
    const [notes, frame, under] = container.children as unknown as [Element, HTMLElement, Element];
    expect(Number(notes.getAttribute('height')) + parseFloat(frame.style.height) + Number(under.getAttribute('height'))).toBeCloseTo(240);
    expect(box(under)).toEqual([0, 0, 420, Number(under.getAttribute('height'))]);
    expect([...legend(container).keys()]).toEqual(['hand', 'machine']);
  });

  it('is pressed as in any other network, and the map hears nothing of it', () => {
    const [kinds, nodes] = [vi.fn<(emission: ChartEmission) => void>(), vi.fn()];
    const { container } = render(chart({ onEmit: nodes }, { emit: kinds }));
    const entry = legendOf(container)!.querySelector('[role="button"]')!;
    for (const type of ['pointerDown', 'pointerUp', 'click'] as const) fireEvent[type](entry, { pointerId: 1, isPrimary: true, button: 0 });
    expect(kinds.mock.calls).toEqual([[{ encoding: { kind: 'point', field: 'how' }, rawValue: 'hand' }]]);
    expect(nodes).not.toHaveBeenCalled();
  });

  it('shows what is selected', () => {
    const selection = selectionForView([{ viewId: 'v~steps', field: 'how', kind: 'point', value: 'machine' }] as never as SelectionView[], 'v~steps');
    const { container } = render(chart({ edgeSelection: selection }, { emit: () => {} }));
    expect([...legendOf(container)!.querySelectorAll('[role="button"]')].map((entry) => entry.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(container.querySelectorAll('.vzf-net-links .vzf-selected')).toHaveLength(2);
  });

  it('is not there when there is no edge', () => {
    const { container } = render(chart({ edges: [] }));
    expect([legendOf(container), parseFloat((container.querySelector('.vzf-net-scroll') as HTMLElement).style.height)]).toEqual([null, 340]);
  });
});

describe('an exported map with a legend', () => {
  const copy = (root: Element) => staticPlot(root, document, new Set());

  it('is the whole map with the legend under it, once', () => {
    for (const [width, nodes] of [[420, NAMES], [2000, NAMES]] as const) {
      const { container } = render(chart({ width, nodes: nodes.map(nodeOf) }));
      const { drawing, ...size } = copy(container);
      const [map, below] = [...drawing.children] as [Element, Element];
      const [, , across, down] = box(mapOf(container)), [, , wide, high] = box(legendOf(container)!);
      expect(drawing.children).toHaveLength(2);
      expect(size).toEqual({ width: Math.max(across, wide), height: down + high });
      expect(box(drawing)).toEqual([0, 0, size.width, size.height]);
      // a map narrower than the chart stands in the middle, as on the page
      expect(['x', 'y', 'width', 'height'].map((name) => Number(map.getAttribute(name)))).toEqual([(size.width - across) / 2, 0, across, down]);
      expect(['x', 'y', 'width', 'height'].map((name) => Number(below.getAttribute(name)))).toEqual([0, down, wide, high]);
      expect(map.getAttribute('viewBox')).toBe(mapOf(container).getAttribute('viewBox'));
      expect(below.textContent).toBe('handmachine');
      for (const name of NAMES) expect(map.textContent).toContain(name);
      cleanup();
    }
  });

  it('is one file, and none while the map is still drawing', () => {
    const { container } = render(chart());
    const basis = { warnings: [] } as never;
    const file = captureDrawing(container, basis)(false);
    expect(file.match(/<svg/g)!.length).toBeGreaterThanOrEqual(4); // the file, the drawing and its two parts
    mapOf(container).setAttribute('aria-busy', 'true');
    expect(() => captureDrawing(container, basis)).toThrow('The chart is still drawing.');
  });

  it('is still refused for two charts in one view, and for a legend alone', () => {
    const refused = 'Chart export requires one mounted SVG plot in the supplied view.';
    const { container } = render(<div>{chart()}{chart()}</div>);
    expect(() => copy(container)).toThrow(refused);
    const alone = document.body.appendChild(container.querySelector('.vzf-net-below')!.cloneNode(true)) as Element;
    expect(() => copy(alone)).toThrow(refused);
    alone.remove();
  });

  it('keeps the legend at its full size, as the map, where a narrow page shows it smaller', () => {
    const { container } = render(chart());
    const [, , across, down] = box(mapOf(container)), [, , wide, high] = box(legendOf(container)!);
    mapOf(container).getBoundingClientRect = () => new DOMRect(0, 0, across + 7, down + 9); // the plot is as large as on the page
    legendOf(container)!.getBoundingClientRect = () => new DOMRect(0, 0, wide / 2, high / 2);
    const [map, below] = [...copy(container).drawing.children].map((part) => ['width', 'height'].map((name) => Number(part.getAttribute(name))));
    expect([map, below]).toEqual([[across + 7, down + 9], [wide, high]]);
  });

  it('needs a size for each part', () => {
    const { container } = render(chart());
    legendOf(container)!.setAttribute('viewBox', '0 0 0 20');
    expect(() => copy(container)).toThrow('Chart export requires a finite plot viewBox with positive width and height.');
  });
});

/** Numbers that look random and are the same in every run. */
function chance(seed: number) {
  let state = seed;
  const upTo = (n: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * n); };
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5) => upTo(1000) < share * 1000 };
}

it('draws and exports every mix of a layout, boxes, kinds, captions and arrows the same way', () => {
  const layouts = [autoLayout(layered), autoLayout(grid)], boxed = boxNode();
  let complete = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const c = chance(seed), why = `seed ${seed}`;
    const nodes = NAMES.slice(0, 1 + c.upTo(NAMES.length)).map(nodeOf);
    const edges = Array.from({ length: c.upTo(10) }, (_, i) => edgeOf(c.upTo(nodes.length), c.upTo(nodes.length), c.pick(['hand', 'oven', 'machine', 7, null, '', 'night', 'slow']), i, c.pick([undefined, `step ${i}`, '\u200b'])));
    const looks = { ...(c.maybe() && { hand: { label: 'By hand', light: c.maybe() } }), ...(c.maybe() && { oven: { line: c.pick(['dotted', 'dash-dot'] as const) } }) };
    const layout = c.maybe(0.7) ? c.pick(layouts) : undefined, node = c.pick([undefined, boxed, { shape: { r: 9 }, draw: () => <circle r={9} /> }]);
    const [directed, all, focus, width, height, textScale] = [c.maybe(), c.maybe(), c.maybe(), c.pick([90, 420, 1500]), c.pick([60, 340]), c.pick([1, 2])];
    const { container, unmount } = render(
      <TextScale.Provider value={textScale}>
        <VizNetwork keyField="item" nodes={nodes} edges={edges} onEmit={() => {}} edgeKinds={edgeKinds({ field: 'how', looks, emit: () => {} })} width={width} height={height}
          {...(layout && { layout })} {...(node && { node })} {...(directed && { directed })} {...(all && { showEdgeLabels: true })} {...(focus && { edgeLabelsOnFocus: true })} showNodeLabels={c.maybe()} />
      </TextScale.Provider>);

    const seen = legend(container), drawn = lines(container);
    const says = (how: unknown) => (how === null || how === '' ? 'no kind given' : how === 'hand' ? looks.hand?.label ?? 'hand' : String(how));
    const whole = drawn.length === edges.length;
    if (whole) complete++;
    else {
      // on the host's places large nodes can leave a line no room, and the chart says so. A layout always leaves some
      expect(layout, why).toBeUndefined();
      expect(container.textContent, why).toContain('leave');
    }
    const cut = [...seen.keys()].some((name) => name.endsWith('…')); // a narrow legend cuts its names
    if (whole && !cut) edges.forEach(({ row }, i) => { expect(lookOf(drawn[i]!), `${why}, line ${i}`).toBe(seen.get(says((row as { how: unknown }).how))); });
    expect(container.querySelectorAll('.vzf-net-edge polygon'), why).toHaveLength(directed ? drawn.length : 0);
    if (whole) expect(container.querySelectorAll('.vzf-net-edge-label'), why).toHaveLength(all ? edges.filter(({ label }) => label?.startsWith('step')).length : 0);
    expect(container.querySelectorAll('.vzf-net-kinds'), why).toHaveLength(edges.length ? 1 : 0);

    const map = mapOf(container), below = legendOf(container);
    expect(map.querySelectorAll('.vzf-net-kinds'), why).toHaveLength(edges.length && !layout ? 1 : 0);
    const { nodes: notes } = chartWarnings(container), { drawing } = staticPlot(container, document, notes);
    expect(Boolean(below), why).toBe(Boolean(layout && edges.length));
    if (layout) {
      const frame = container.querySelector<HTMLElement>('.vzf-net-scroll')!, under = Number(below?.getAttribute('height') ?? 0);
      const above = Number(container.querySelector('.vzf-net-notes')?.getAttribute('height') ?? 0);
      // a legend never takes more than half, so a chart that is too small for both grows
      expect(parseFloat(frame.style.height), why).toBeCloseTo(Math.max(0, Math.max(height - under, height / 2) - above));
    }
    // the picture holds what the page shows, each once, and the notes go to the foot of the file
    const kept = (root: Element | null, tag: string) => [...root?.querySelectorAll(tag) ?? []].filter((each) => !notes.has(each)).length;
    for (const tag of ['path', 'polygon', 'line', 'text']) expect(drawing.querySelectorAll(tag), `${why}, ${tag}`).toHaveLength(kept(map, tag) + kept(below, tag));
    act(() => unmount());
  }
  expect(complete).toBeGreaterThan(200);
}, 120_000);
