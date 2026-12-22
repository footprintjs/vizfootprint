// @vitest-environment jsdom
/**
 * A CHART THAT FINDS THE PLACES ITSELF.
 *
 * | what is asked                                   | answer                                                              |
 * |-------------------------------------------------|---------------------------------------------------------------------|
 * | how often the layout runs                       | once for one network; again for a node, a size, an edge, a direction |
 * | hover, focus, a selection, the size of the chart | it does not run                                                    |
 * | a layout that refuses, throws or is none        | the chart says which and why, and draws no map                      |
 * | a node the layout has no place for              | not drawn, and counted                                              |
 * | a small map, a large map                        | whole; scrolls, opens where the keyboard begins and follows it      |
 * | new rows, a tab that opens, a narrower page     | the map moves only for the mark of the keyboard, by the least       |
 */
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { grid, layered, stress, type NetworkLayout } from 'vizfootprint/analysis';
import type { ChartEmission } from 'vizfootprint/selection';
import { locatePort, type LocatePort, type MarkFrame, type MarkScreen } from '../../contract/locate.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import type { SelectionView } from '../../index.js';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { TextScale } from '../../theme/TextScale.js';
import { boxNode } from '../networkBox/boxNode.js';
import { boxSize } from '../networkBox/size.js';
import { autoLayout, VizNetwork, type NetworkEdge, type NetworkNode, type VizNetworkProps } from '../VizNetwork.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const node = (id: string): NetworkNode => ({ id, x: NaN, y: NaN, row: { item: id } });
const edge = (source: string, target: string): NetworkEdge => ({ source, target, sx: NaN, sy: NaN, tx: NaN, ty: NaN, row: { step: `${source} to ${target}` } });
const nodes = ['flour', 'dough', 'bread', 'toast'].map(node);
const edges = [edge('flour', 'dough'), edge('dough', 'bread'), edge('dough', 'bread'), edge('bread', 'toast'), edge('dough', 'dough')];
const chart = (props: Partial<VizNetworkProps>) => <VizNetwork viewId="v" keyField="item" nodes={nodes} edges={edges} directed layout={autoLayout(layered)} {...props} />;

/** The layered layout, which counts its runs. */
const counted = () => { const place = vi.fn(layered.place); return { place, layout: { name: 'counted', place } satisfies NetworkLayout }; };
const svgOf = (container: Element) => container.querySelector<SVGSVGElement>('svg.vzf-net-picture')!;
const frameOf = (container: Element) => container.querySelector('.vzf-net-scroll')!;
const placeOf = (container: Element, id: string) => { const [x, y] = /\((.*),(.*)\)/.exec(container.querySelector(`[data-node="${id}"]`)!.getAttribute('transform')!)!.slice(1).map(Number); return { x: x!, y: y! }; };
const boxOf = (container: Element) => svgOf(container).getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];

/** A page of 200 by 150 px for the frame: jsdom lays nothing out, so this does it as a browser does, one to one. */
function page(width = 200, height = 150) {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element): DOMRect {
    if (this.matches('.vzf-net-scroll')) return new DOMRect(0, 0, width, height);
    const frame = this.closest('.vzf-net-scroll');
    if (!frame) return new DOMRect(0, 0, 0, 0);
    const [x, y, w, h] = boxOf(frame);
    if (this.matches('svg')) return new DOMRect(-frame.scrollLeft, -frame.scrollTop, w, h);
    const id = this.closest('[data-node]')!.getAttribute('data-node')!, at = placeOf(frame, id);
    return new DOMRect(at.x - x - frame.scrollLeft - 5, at.y - y - frame.scrollTop - 5, 10, 10);
  });
}
/** Where a node is on that page. */
const onPage = (container: Element, id: string) => { const at = placeOf(container, id), [x, y] = boxOf(container), { scrollLeft, scrollTop } = frameOf(container); return { clientX: at.x - x - scrollLeft, clientY: at.y - y - scrollTop }; };
const pressAt = (svg: Element, at: object) => { for (const type of ['pointerDown', 'pointerUp'] as const) fireEvent[type](svg, { ...at, pointerId: 1, isPrimary: true, button: 0 }); };

describe('the layout runs', () => {
  it('once for one network, whatever is pointed at, focused, selected or resized, and also when it is written again in every render', () => {
    const { layout, place } = counted();
    const again = (props: Partial<VizNetworkProps> = {}) => chart({ layout: autoLayout(layout), node: boxNode(), onEmit() {}, ...props });
    const { container, rerender } = render(again());
    expect(place).toHaveBeenCalledTimes(1);
    const svg = svgOf(container), map = svg.getAttribute('viewBox');
    fireEvent.pointerMove(svg, { clientX: placeOf(container, 'dough').x, clientY: placeOf(container, 'dough').y, pointerId: 1, isPrimary: true });
    expect(container.querySelector('g > title')!.textContent).toContain('dough');
    act(() => svg.focus());
    for (const key of ['Home', 'ArrowDown', 'ArrowRight', 'Enter', 'End']) fireEvent.keyDown(svg, { key });
    rerender(again({ selection: selectionForView([{ viewId: 'v', field: 'item', kind: 'point', value: 'dough' }] as unknown as SelectionView[], 'v') }));
    expect(container.querySelectorAll('.vzf-net-box.vzf-selected')).toHaveLength(1);
    rerender(again({ width: 900, height: 200, nodes: nodes.map((each) => ({ ...each, row: { ...each.row } })), edges: edges.map((each) => ({ ...each })) }));
    expect(place).toHaveBeenCalledTimes(1);
    expect(svg.getAttribute('viewBox')).toBe(map);
  });

  it('again for a node, an edge, a direction, a size, the size of the text, and another layout', () => {
    const { layout, place } = counted();
    const base: Partial<VizNetworkProps> = { layout: autoLayout(layout), node: boxNode() };
    const { rerender } = render(chart(base));
    for (const change of [{ nodes: [...nodes, node('jam')] }, { edges: edges.slice(1) }, { directed: false }, { node: boxNode({ width: 240 }) }, { nodeChannels: { subtitle: { field: 'what' } } }]) {
      const before = place.mock.calls.length;
      rerender(chart({ ...base, ...change }));
      expect(place.mock.calls.length, JSON.stringify(change)).toBe(before + 1);
    }
    const before = place.mock.calls.length;
    rerender(<TextScale.Provider value={1.5}>{chart(base)}</TextScale.Provider>);
    expect(place.mock.calls.length).toBe(before + 1);
    const [other, all] = [counted(), place.mock.calls.length];
    rerender(<TextScale.Provider value={1.5}>{chart({ ...base, layout: autoLayout(other.layout) })}</TextScale.Provider>);
    expect([other.place.mock.calls.length, place.mock.calls.length]).toEqual([1, all]);
  });

  it('for circles with no direction and no position in the rows, and gives the same map each time', () => {
    for (const layout of [layered, grid, stress]) {
      const draw = () => { const { container } = render(<StrictMode>{chart({ directed: false, layout: autoLayout(layout) })}</StrictMode>); const at = nodes.map(({ id }) => placeOf(container, id)); expect(container.textContent).not.toMatch(/Not drawn/); return [at, container.querySelectorAll('[data-edge]').length, container.querySelectorAll('polygon').length, svgOf(container).innerHTML]; };
      const first = draw();
      expect(new Set((first[0] as { x: number; y: number }[]).map(({ x, y }) => `${x} ${y}`)).size, layout.name).toBe(4);
      expect(first.slice(1, 3)).toEqual([5, 0]);
      expect(draw()).toEqual(first);
    }
  });

  it('on a server too', () => {
    const html = renderToString(chart({ node: boxNode() }));
    expect(html.match(/vzf-net-box-ground/g)).toHaveLength(4);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe('a layout with no map to give', () => {
  const said = (props: Partial<VizNetworkProps>) => { const { container } = render(chart(props)); const words = container.querySelector('[role=status]')?.textContent; expect(container.querySelector('svg.vzf-net-picture')).toBeNull(); cleanup(); return words; };
  const by = (place: unknown) => ({ layout: autoLayout({ name: 'spiral', place } as NetworkLayout) });

  it('is named in the words of the chart, with its reason', () => {
    expect(said(by(() => { throw new Error('too many turns'); }))).toBe('this network cannot be drawn: the layout "spiral" stopped: too many turns');
    expect(said(by(() => []))).toMatch(/^this network cannot be drawn: the layout "spiral" .*4/);
  });

  it('or is no layout, or stands there without autoLayout', () => {
    for (const none of ['layered', undefined, null, {}]) expect(said({ layout: autoLayout(none as never) })).toMatch(/^this network cannot be drawn: a layout is an object .*such as layered, grid or stress/);
    for (const bare of [layered, grid, stress, layered.name, {}]) expect(said({ layout: bare as never })).toBe('this network cannot be drawn: write its layout as autoLayout(layered)');
  });

  it('draws one node all the same, and says which it had no place for', () => {
    const { container } = render(chart({ ...by(() => { throw new Error('too many turns'); }), nodes: nodes.slice(0, 1), edges: [] }));
    expect(container.querySelectorAll('[data-node]')).toHaveLength(1);
    cleanup();
    const some = render(chart(by((input: Parameters<NetworkLayout['place']>[0]) => layered.place(input).map((place, i) => (i === 3 ? null : place))))).container;
    expect([some.querySelectorAll('[data-node]').length, some.querySelectorAll('[data-edge]').length]).toEqual([3, 4]);
    expect(some.querySelector('.vzf-net-notes')!.textContent).toContain('Not drawn: 1 node with no place, 1 edge of a node with no place.');
    expect(some.querySelector('.vzf-net-notes')!.textContent).toContain('A layout has to give every node a place.');
  });

  it('or has no nodes: an empty frame, and the first map that comes opens as a map does', () => {
    page();
    const { container, rerender } = render(chart({ nodes: [], edges: [], node: boxNode() }));
    expect([frameOf(container).scrollLeft, container.querySelectorAll('[data-node]').length]).toEqual([0, 0]);
    expect(svgOf(container).innerHTML).not.toMatch(/NaN|Infinity/);
    rerender(chart({ nodes: ['flour', 'milk', 'eggs', 'sugar', 'dough'].map(node), edges: [edge('flour', 'dough')], layout: autoLayout({ name: 'row', place: ({ nodes: all }) => all.map((_, i) => ({ x: 400 - 100 * i, y: i === 0 ? 0 : 200 })) }), node: boxNode() }));
    expect(frameOf(container).scrollLeft).toBeGreaterThan(200);
  });
});

describe('what a node is called', () => {
  const pointAt = (container: Element, id: string) => { const { x, y } = placeOf(container, id); fireEvent.pointerMove(svgOf(container), { clientX: x, clientY: y, pointerId: 1, isPrimary: true }); return container.querySelector('g > title')!.textContent; };

  it.each([['', 'nothing'], [' ', 'a space'], ['\u200b', 'a sign of no width'], ['\u2068\u2069', 'signs of direction']])('is its key, where the label is %j, %s: in a box and in every sentence. A circle has no caption then', (label) => {
    const given = nodes.map((each) => ({ ...each, label }));
    const boxes = render(chart({ node: boxNode(), nodes: given })).container;
    expect([...boxes.querySelectorAll('.vzf-net-box-name')].map(({ textContent }) => textContent)).toEqual(['flour', 'dough', 'bread', 'toast']);
    expect(pointAt(boxes, 'dough')).toMatch(/^dough\. /);
    cleanup();
    for (const layout of [autoLayout(layered), undefined]) {
      const circles = render(chart({ layout, nodes: given.map((each, x) => ({ ...each, x, y: 0 })), edges: edges.map((each) => ({ ...each, label })), showNodeLabels: true, showEdgeLabels: true })).container;
      expect(circles.querySelectorAll('.vzf-net-node-label')).toHaveLength(0);
      expect(circles.querySelectorAll('.vzf-net-edge-label')).toHaveLength(0);
      expect(pointAt(circles, 'dough')).toMatch(/^dough\. /);
      cleanup();
    }
  });

  it('and is the caption of a circle without a label, unless the key has nothing to see', () => {
    const { container } = render(chart({ nodes: [...nodes, node(' ')], showNodeLabels: true }));
    expect([container.querySelectorAll('[data-node]').length, container.querySelectorAll('.vzf-net-node-label').length]).toEqual([5, 4]);
  });

  it('and what else it says reaches the assistant only where it is drawn: a circle has its name and no more', () => {
    const context = createDashboardContext({});
    const channels = { label: { field: 'name', label: 'Name' }, status: { field: 'state', label: 'State' } };
    const show = (props: Partial<VizNetworkProps>) => <DashboardContextProvider context={context}>{chart({ nodeChannels: channels, ...props })}</DashboardContextProvider>;
    const { rerender } = render(show({ node: boxNode() }));
    expect(JSON.stringify(context.read())).toContain('"State"');
    rerender(show({}));
    expect(JSON.stringify(context.read())).toContain('"Name"');
    expect(JSON.stringify(context.read())).not.toContain('"State"');
    rerender(show({ nodeChannels: { status: channels.status } }));
    expect(JSON.stringify(context.read())).not.toContain('"State"');
  });
});

describe('the frame of the map', () => {
  it('is as large as the map, keeps the notes above it, and takes their room from the chart', () => {
    const { container, rerender } = render(chart({ height: 300 }));
    const [, , w, h] = boxOf(container);
    const style = () => frameOf(container).getAttribute('style');
    expect(style()).toBe(`height: 300px; --vzf-map-width: ${w}px; --vzf-map-height: ${h}px;`);
    expect(container.querySelector('.vzf-net-notes')).toBeNull();
    rerender(chart({ height: 300, edges: [...edges, edge('flour', 'jam')] }));
    const notes = container.querySelector('.vzf-net-notes')!, room = Number(notes.getAttribute('height'));
    expect(notes.querySelectorAll('text').length).toBeGreaterThan(0);
    expect(svgOf(container).querySelectorAll('.vzf-group-note')).toHaveLength(0);
    expect(Math.max(...[...notes.querySelectorAll('text')].map((line) => Number(line.getAttribute('y'))))).toBeLessThan(room);
    expect(style()).toContain(`height: ${300 - room}px`);
    rerender(chart({ height: 5, edges: [...edges, edge('flour', 'jam')] }));
    expect(style()).toContain('height: 0px');
  });

  it('sets the notes as far apart as their letters are large, and gives them the room', () => {
    const lost = [...edges, edge('flour', 'jam')], gone = autoLayout({ name: 'short', place: (input) => layered.place(input).map((place, i) => (i === 3 ? null : place)) });
    const at = (textScale: number) => {
      const { container } = render(<TextScale.Provider value={textScale}>{chart({ height: 300, edges: lost, layout: gone })}</TextScale.Provider>);
      const notes = container.querySelector('.vzf-net-notes')!;
      const answer = { texts: [...notes.querySelectorAll('text')].map((note) => note.textContent), ys: [...notes.querySelectorAll('text')].map((note) => Number(note.getAttribute('y'))), room: Number(notes.getAttribute('height')), frame: parseFloat((frameOf(container) as HTMLElement).style.height) };
      cleanup();
      return answer;
    };
    const [one, two] = [at(1), at(2)];
    expect(one.ys.length).toBeGreaterThan(1);
    expect(one.ys).toEqual(one.ys.map((_, i) => 16 + 11 * i));
    expect(two.texts).toEqual(one.texts);
    expect(two.ys).toEqual(one.ys.map((y) => 2 * y));
    expect([one.room + one.frame, two.room]).toEqual([300, 2 * one.room]);
  });

  it('holds the whole map also in a chart far smaller than it, where a drawing with places of the host would be cut', () => {
    const { container } = render(chart({ width: 60, height: 40, node: boxNode() }));
    const [x, y, w, h] = boxOf(container);
    expect(h).toBeGreaterThan(400);
    for (const { id } of nodes) {
      const at = placeOf(container, id), { width, height } = boxSize({});
      expect([at.x - width / 2 > x, at.x + width / 2 < x + w, at.y - height / 2 > y, at.y + height / 2 < y + h], id).toEqual([true, true, true, true]);
    }
  });

  it('opens where the keyboard begins, follows the keyboard with room for its ring, and stays where a person left it', () => {
    page();
    const { container, rerender } = render(chart({ node: boxNode(), onEmit() {} }));
    const svg = svgOf(container), frame = frameOf(container);
    const { height: high } = boxSize({});
    const inside = (id: string) => { const { clientX, clientY } = onPage(container, id); return [clientX - 84, 200 - clientX - 84, clientY - high / 2, 150 - clientY - high / 2]; };
    expect(onPage(container, 'flour').clientX).toBeCloseTo(100, 0);
    act(() => svg.focus());
    const seen = new Set<string>();
    for (const key of ['Home', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'End', 'Home', 'End']) {
      fireEvent.keyDown(svg, { key });
      const id = container.querySelector('.vzf-net-ring')?.closest('[data-node]')?.getAttribute('data-node');
      if (!id) continue;
      seen.add(id);
      for (const room of inside(id)) expect(room, `${key} to ${id}`).toBeGreaterThanOrEqual(12.99);
    }
    expect(seen).toEqual(new Set(nodes.map(({ id }) => id)));
    act(() => svg.blur());
    Object.assign(frame, { scrollLeft: 3, scrollTop: 7 });
    rerender(chart({ node: boxNode(), onEmit() {}, nodes: [...nodes, node('jam')] }));
    expect([frame.scrollLeft, frame.scrollTop]).toEqual([3, 7]);
  });

  it('moves by the least that shows a mark with room for its ring, down and up again', () => {
    page();
    const { container } = render(chart({ node: boxNode() }));
    const svg = svgOf(container), half = boxSize({}).height / 2;
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'Home' });
    for (const id of ['dough', 'bread']) {
      fireEvent.keyDown(svg, { key: 'ArrowRight' });
      fireEvent.keyDown(svg, { key: 'ArrowRight' });
      expect(container.querySelector('.vzf-net-nodes .vzf-net-ring')!.closest('[data-node]')!.getAttribute('data-node')).toBe(id);
      expect(150 - onPage(container, id).clientY - half, id).toBeCloseTo(13, 5);
    }
    fireEvent.keyDown(svg, { key: 'Home' });
    expect(onPage(container, 'flour').clientY - half).toBeCloseTo(13, 5);
  });

  // the last row stands at the left, so a row put before the others moves none of them
  const row = autoLayout({ name: 'row', place: ({ nodes: all }) => all.map((_, i) => ({ x: 300 * (all.length - i), y: 0 })) });

  it('stays where a person scrolled it when new rows come, and follows the mark of the keyboard when they move it', () => {
    page();
    const show = (all: readonly NetworkNode[]) => chart({ node: boxNode(), layout: row, edges: [], nodes: all });
    const { container, rerender } = render(show(nodes));
    const svg = svgOf(container), frame = frameOf(container);
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'End' });
    const ringed = () => container.querySelector('.vzf-net-ring')?.closest('[data-node]')?.getAttribute('data-node');
    const [id] = [ringed()!];
    frame.scrollLeft = 400;
    // the number of each row changes, and its place does not
    rerender(show([node('jam'), ...nodes]));
    expect([ringed(), frame.scrollLeft]).toEqual([id, 400]);
    rerender(show([node('jam'), ...nodes, node('cake')]));
    expect([ringed(), frame.scrollLeft === 400]).toEqual([id, false]);
    expect(Math.min(onPage(container, id).clientX - 84, 200 - onPage(container, id).clientX - 84)).toBeCloseTo(13, 5);
    // the same mark again after the focus was away is a new way to it
    frame.scrollLeft = 700;
    act(() => svg.blur());
    expect(frame.scrollLeft).toBe(700);
    act(() => svg.focus());
    expect(frame.scrollLeft).not.toBe(700);
    // its row goes: nothing to follow
    frame.scrollLeft = 123;
    rerender(show([node('jam'), ...nodes, node('cake')].filter((each) => each.id !== id)));
    expect([ringed(), frame.scrollLeft]).toEqual([undefined, 123]);
  });

  it('follows the mark of the keyboard also when only the corner of the map moves', () => {
    page();
    const show = (lines: readonly NetworkEdge[]) => chart({ node: boxNode(), layout: row, edges: lines });
    const { container, rerender } = render(show([]));
    const svg = svgOf(container), frame = frameOf(container);
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'End' });
    const id = container.querySelector('.vzf-net-ring')!.closest('[data-node]')!.getAttribute('data-node')!;
    const [place, corner] = [placeOf(container, id), boxOf(container).slice(0, 2)];
    frame.scrollLeft = 400;
    // a line from a node to itself reaches past the edge, so the map begins further out and every mark moves on the page
    rerender(show([edge('flour', 'flour')]));
    expect(placeOf(container, id)).toEqual(place);
    expect(boxOf(container).slice(0, 2)).not.toEqual(corner);
    expect(Math.min(onPage(container, id).clientX - 84, 200 - onPage(container, id).clientX - 84)).toBeCloseTo(13, 5);
  });

  describe('when the page changes its size', () => {
    let changed: () => void = () => undefined;
    // the first stands at the top, far to the right
    const far = autoLayout({ name: 'far', place: ({ nodes: all }) => all.map((_, i) => (i === 0 ? { x: 1200, y: 0 } : { x: 300 * i, y: 200 })) });
    const ended = vi.fn();
    const watched = () => vi.stubGlobal('ResizeObserver', class { constructor(tell: () => void) { changed = tell; } observe() {} disconnect() { ended(); } });
    const resize = (...size: readonly [number, number]) => { page(...size); act(() => changed()); };
    afterEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); });

    it('opens where the keyboard begins once it has a size, as in a tab that was closed', () => {
      watched();
      page(0, 0);
      const { container, unmount } = render(chart({ node: boxNode(), layout: far, edges: [] }));
      const frame = frameOf(container);
      expect(frame.scrollLeft).toBe(0);
      resize(200, 150);
      expect(onPage(container, 'flour').clientX).toBeCloseTo(100, 5);
      expect(frame.scrollLeft).toBeGreaterThan(800);
      // once open it is the person's
      frame.scrollLeft = 40;
      resize(120, 150);
      expect(frame.scrollLeft).toBe(40);
      unmount();
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it('opens on the left side of a box that is wider than the tab', () => {
      watched();
      page(0, 0);
      const { container } = render(chart({ node: boxNode(), layout: far, edges: [] }));
      resize(120, 150);
      expect(onPage(container, 'flour').clientX - 84).toBeCloseTo(13, 5);
    });

    it('keeps the mark of the keyboard in view by the least move, unless a person scrolled away from it', () => {
      watched();
      page(600, 150);
      const { container } = render(chart({ node: boxNode(), layout: far, edges: [] }));
      const svg = svgOf(container), frame = frameOf(container);
      act(() => svg.focus());
      fireEvent.keyDown(svg, { key: 'Home' });
      const [x, , w] = boxOf(container), at = placeOf(container, 'flour').x - x;
      frame.scrollLeft = at - 400; // the box ends at 484 of 600
      resize(600, 150);
      expect(frame.scrollLeft).toBe(at - 400);
      resize(300, 150);
      expect(300 - onPage(container, 'flour').clientX - 84).toBeCloseTo(13, 5);
      expect(w).toBeGreaterThan(900);
      frame.scrollLeft = 0;
      resize(250, 150);
      expect(frame.scrollLeft).toBe(0);
    });
  });

  it('brings the middle of a line into view, where its caption stands', () => {
    page(120, 40);
    const { container } = render(chart({ nodeRadius: 5 }));
    const svg = svgOf(container);
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'Home' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(container.querySelector('.vzf-net-links .vzf-net-ring')).not.toBeNull();
    const [from, to] = [onPage(container, 'flour'), onPage(container, 'dough')];
    const middle = (from.clientY + to.clientY) / 2;
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(40);
  });

  it('turns the captions inward at the edges of the map, and not of the chart', () => {
    const row = autoLayout({ name: 'row', place: ({ nodes: all }) => all.map((_, i) => ({ x: 300 * i, y: 0 })) });
    const { container } = render(chart({ layout: row, showNodeLabels: true, showEdgeLabels: true, width: 100, height: 20, edges: edges.map((each) => ({ ...each, label: 'by hand' })) }));
    const labels = [...container.querySelectorAll('.vzf-net-node-label')];
    expect(labels.map((label) => label.getAttribute('text-anchor'))).toEqual(['start', 'start', 'middle', 'end']);
    // below the first row, and not over the marks
    for (const label of labels) expect(Number(label.getAttribute('y'))).toBeGreaterThan(placeOf(container, 'flour').y + 5);
    expect(container.querySelector('.vzf-net-edge-label')!.getAttribute('text-anchor')).toBe('start');
  });

  it('presses a node at its place on the page, scrolled or not', () => {
    page();
    const sent: ChartEmission[] = [];
    const { container } = render(chart({ node: boxNode(), onEmit: (emission) => sent.push(emission) }));
    frameOf(container).scrollTop = 200;
    pressAt(svgOf(container), onPage(container, 'bread'));
    expect(sent).toEqual([{ rawValue: 'bread', encoding: { kind: 'point', field: 'item' } }]);
  });

  it('tells a host which marks are scrolled out, and brings one in when it is asked to', () => {
    page();
    const [ofNodes, ofEdges] = [locatePort(), locatePort()];
    let onScreen: () => MarkFrame | undefined = () => undefined;
    const reader: MarkScreen = { attach(get) { onScreen = get; return () => {}; } };
    const props = { screen: reader, locate: ofNodes, edgePress: { field: 'step', emit() {}, locate: ofEdges } };
    const own = edges.filter((_, i) => i !== 2); // one row for each key
    const { container, rerender } = render(chart({ ...props, node: boxNode(), edges: own }));
    const ask = (id: string) => ({ kind: 'mark', mark: { by: 'row', id } }) as const;
    const where = (port: LocatePort, id: string) => { const place = port.locate(ask(id)); return place.found || place.reason; };
    const marks = () => (onScreen()!.marks as readonly { label: string }[]).map(({ label }) => label);
    expect([where(ofNodes, 'flour'), where(ofNodes, 'toast'), where(ofEdges, 'bread to toast'), where(ofNodes, 'cake')]).toEqual([true, 'scrolled-out', 'scrolled-out', 'no-mark']);
    expect(marks()).toEqual(['flour']);
    // what a host reads off the screen is what the box is called, once a column says so
    rerender(chart({ ...props, node: boxNode(), edges: own, nodes: nodes.map((each) => ({ ...each, label: `The ${each.id}` })), nodeChannels: { label: { field: 'name' } } }));
    expect(marks()).toEqual(['The flour']);
    rerender(chart({ ...props, node: boxNode(), edges: own }));
    ofNodes.reveal!(ask('toast'));
    expect([where(ofNodes, 'flour'), where(ofNodes, 'toast')]).toEqual(['scrolled-out', true]);
    expect(marks()).toEqual(['bread', 'toast']);
    ofEdges.reveal!(ask('flour to dough'));
    expect(where(ofEdges, 'flour to dough')).toBe(true);
    rerender(chart({ node: boxNode(), edges: own, edgePress: { field: 'step', emit() {} } }));
    expect([where(ofNodes, 'flour'), where(ofEdges, 'flour to dough')]).toEqual(['not-mounted', 'not-mounted']);
  });
});
