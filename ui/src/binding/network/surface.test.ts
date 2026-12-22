// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NetworkMark } from 'vizfootprint/interaction';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import { locatePort } from '../../contract/locate.js';
import type { ContextSink } from '../types.js';
import { networkDescription } from './description.js';
import { NAMES, PLACES, point, recipe, UNKEYED } from './recipe.fixture.js';
import { networkSurface, type NetworkSurfaceFrame, type NetworkSurfaceOptions, type NetworkSurfaceState } from './surface.js';

const NS = 'http://www.w3.org/2000/svg';
const FLOUR = [50, 50] as const, DOUGH = [150, 150] as const, EMPTY = [20, 280] as const;
const middle = (frame: NetworkSurfaceFrame, edge: number) => { const { x, y } = frame.picture.edges[edge]!.middle; return [x, y] as const; };
type At = readonly [number, number];

function host({ element = document.createElement('div') as HTMLElement | SVGSVGElement, frame = recipe() as NetworkSurfaceFrame, blank = false, act = (): Promise<NetworkAnswer> | void => undefined, ...more }: Partial<Pick<NetworkSurfaceOptions, 'act' | 'locate'>> & { element?: HTMLElement | SVGSVGElement; frame?: NetworkSurfaceFrame; blank?: boolean } = {}) {
  document.body.append(element);
  element.style.touchAction ??= ''; // jsdom does not know it
  const acts: NetworkGesture[] = [], said: string[] = [], states: NetworkSurfaceState[] = [];
  const sink = { commit: vi.fn<ContextSink['commit']>(), invalidate: vi.fn(), dispose: vi.fn() };
  const surface = networkSurface(element, { label: 'Recipe', say: (words) => said.push(words), sink, onState: (state) => states.push(state), ...more, act: (gesture) => { acts.push(gesture); return act(gesture); } });
  if (!blank) surface.show(frame);
  const pointer = (type: string, [x, y]: At, init: PointerEventInit = {}) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...init });
    Object.assign(event, { pointerId: 1, pointerType: 'mouse', isPrimary: true, ...Object.fromEntries(Object.entries(init).filter(([k]) => ['pointerId', 'pointerType', 'isPrimary'].includes(k))) });
    element.dispatchEvent(event);
    return event;
  };
  const press = (at: At, init?: PointerEventInit) => { pointer('pointerdown', at, init); pointer('pointerup', at, init); };
  const drag = (path: readonly At[]) => { pointer('pointerdown', path[0]!); for (const at of path.slice(1)) pointer('pointermove', at); pointer('pointerup', path.at(-1)!); };
  const key = (name: string, init: KeyboardEventInit = {}) => { const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }); element.dispatchEvent(event); return event; };
  const last = () => states.at(-1);
  return { element, surface, acts, said, states, sink, pointer, press, drag, key, last };
}
afterEach(() => document.body.replaceChildren());

describe('networkSurface: the pointer', () => {
  it('hands over the mark under a press, and empty space', () => {
    const frame = recipe();
    const { press, acts } = host({ frame });
    press(FLOUR);
    press(middle(frame, 2));
    press(EMPTY);
    press(DOUGH, { altKey: true });
    press(EMPTY, { altKey: true });
    expect(acts).toEqual([{ kind: 'press', mark: { node: 0 } }, { kind: 'press', mark: { edge: 2 } }, { kind: 'press', mark: undefined }, { kind: 'walk', mark: { node: 2 } }, { kind: 'press', mark: undefined }]);
  });

  it('gives a finger more reach than a mouse', () => {
    const { press, acts } = host();
    const beside: At = [100 + 7, 100 - 7]; // about 10 px from the line between flour and dough
    press(beside);
    press(beside, { pointerType: 'touch' });
    expect(acts).toEqual([{ kind: 'press', mark: undefined }, { kind: 'press', mark: { edge: 0 } }]);
  });

  it('hands over nothing for a press that moved, began elsewhere, left, was cancelled, or used another button', () => {
    const { pointer, press, acts } = host();
    pointer('contextmenu', FLOUR); pointer('pointerup', FLOUR);
    pointer('pointerdown', FLOUR); pointer('pointermove', [90, 50]); pointer('pointerup', FLOUR);
    pointer('pointerdown', FLOUR); pointer('pointerleave', FLOUR); pointer('pointerup', FLOUR);
    pointer('pointerdown', FLOUR); pointer('pointercancel', FLOUR); pointer('pointerup', FLOUR);
    pointer('pointerdown', FLOUR); pointer('contextmenu', FLOUR); pointer('pointerup', FLOUR);
    pointer('pointerdown', FLOUR); pointer('pointerup', FLOUR, { pointerId: 2 });
    pointer('pointerup', FLOUR);
    expect(acts).toEqual([{ kind: 'press', mark: { node: 0 } }]); // another pointer's release says nothing about this one
    press(FLOUR, { button: 2 });
    expect(acts).toHaveLength(1);
  });

  it('goes on with a press when another element takes its capture, and never selects the text under an area', () => {
    const { surface, pointer, acts } = host();
    pointer('pointerdown', FLOUR); pointer('lostpointercapture', FLOUR); pointer('pointerup', FLOUR);
    expect(acts).toHaveLength(1);
    const selects = () => !document.body.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }));
    surface.show({ ...recipe(), mode: 'box' });
    pointer('pointerdown', EMPTY);
    expect(selects()).toBe(true); // held back
    pointer('pointercancel', EMPTY);
    expect(selects()).toBe(false);
  });

  it('takes two fingers that rest and lift for no press', () => {
    const { pointer, acts } = host();
    const [one, two] = [{ pointerType: 'touch', pointerId: 1 }, { pointerType: 'touch', pointerId: 2, isPrimary: false }];
    pointer('pointerdown', FLOUR, one); pointer('pointerdown', DOUGH, two); pointer('pointerup', DOUGH, two); pointer('pointerup', FLOUR, one);
    expect(acts).toEqual([]);
  });

  it('leaves a pinch to the page, whatever a drag does', () => {
    for (const mode of ['nearest', 'lasso'] as const) {
      const { surface, pointer, acts, last } = host();
      surface.show({ ...recipe(), mode });
      const [one, two] = [{ pointerType: 'touch', pointerId: 1 }, { pointerType: 'touch', pointerId: 2, isPrimary: false }];
      pointer('pointerdown', EMPTY, one); pointer('pointerdown', DOUGH, two);
      pointer('pointermove', [40, 260], one); pointer('pointermove', [170, 170], two);
      pointer('pointerup', DOUGH, two); pointer('pointerup', EMPTY, one);
      expect([mode, acts, last()?.area ?? []]).toEqual([mode, [], []]);
    }
  });

  it('draws an area, shows it on the way and hands it over once', () => {
    const { surface, element, drag, acts, states, last, pointer, press } = host();
    expect(element.style.touchAction).toBe('');
    surface.show({ ...recipe(), mode: 'lasso' });
    expect(element.style.touchAction).toBe('none');
    const path: At[] = [[0, 0], [300, 0], [300, 200], [0, 200]];
    drag(path);
    expect(acts).toEqual([{ kind: 'area', region: { mode: 'lasso', vertices: path.map(([x, y]) => ({ x, y })) } }]);
    expect(states.map(({ area }) => area.length)).toEqual([1, 2, 3, 4, 0]);
    expect(last()).toEqual({ pointed: undefined, focused: undefined, area: [] });
    // over a node, an area is an area. Shift leaves the press an ordinary one
    pointer('pointerdown', DOUGH);
    expect(last()!.pointed).toBeUndefined();
    pointer('pointermove', FLOUR);
    expect(last()!.pointed).toBeUndefined();
    pointer('pointercancel', FLOUR);
    press(DOUGH, { shiftKey: true });
    expect(acts.at(-1)).toEqual({ kind: 'press', mark: { node: 2 } });
    surface.show({ ...recipe(), mode: 'box' });
    drag([[0, 0], [100, 100]]);
    expect(acts.at(-1)).toEqual({ kind: 'area', region: { mode: 'box', box: { left: 0, top: 0, right: 100, bottom: 100 } } });
    surface.show({ ...recipe(), mode: 'radius' });
    press(DOUGH);
    expect(acts.at(-1)).toEqual({ kind: 'area', region: { mode: 'radius', center: { x: 150, y: 150 }, radius: 12 } });
    surface.show(recipe());
    expect(element.style.touchAction).toBe('');
  });

  it('shows a box and a circle by their corners, so any tool can draw them as one line', () => {
    const { surface, pointer, last } = host();
    surface.show({ ...recipe(), mode: 'box' });
    pointer('pointerdown', [10, 20]);
    expect(last()!.area).toEqual([{ x: 10, y: 20 }]);
    pointer('pointermove', [100, 80]);
    expect(last()!.area).toEqual([{ x: 10, y: 20 }, { x: 100, y: 20 }, { x: 100, y: 80 }, { x: 10, y: 80 }]);
    surface.show({ ...recipe(), mode: 'radius' });
    expect(last()!.area).toEqual([]);
    pointer('pointerdown', [50, 50]); pointer('pointermove', [80, 90]);
    const { area } = last()!;
    expect(area).toHaveLength(48);
    for (const { x, y } of area) expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(50, 9);
  });

  it('captures the pointer for an area, takes the focus, and says when nothing was drawn', () => {
    const { surface, element, press, drag, acts, said, pointer } = host();
    const capture = vi.fn();
    Object.assign(element, { setPointerCapture: capture });
    drag([FLOUR, DOUGH]);
    expect(capture).not.toHaveBeenCalled();
    surface.show({ ...recipe(), mode: 'lasso' });
    press(FLOUR);
    expect(capture).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(element);
    expect([acts, said]).toEqual([[], ['Draw a region. No change.']]);
    pointer('pointerdown', FLOUR); pointer('pointermove', DOUGH); pointer('pointerleave', DOUGH); pointer('pointermove', EMPTY); pointer('pointerup', EMPTY);
    expect(acts).toHaveLength(1); // a captured area goes on outside
    pointer('pointerdown', FLOUR); pointer('pointermove', DOUGH); pointer('lostpointercapture', DOUGH); pointer('pointerup', DOUGH);
    expect(acts).toHaveLength(1);
  });

  it('gives an area up with Escape, also when the pointer is lifted after it', () => {
    const { surface, pointer, key, acts, said, last } = host();
    surface.show({ ...recipe(), mode: 'box' });
    pointer('pointerdown', [0, 0]); pointer('pointermove', [300, 200]);
    expect(key('Escape').defaultPrevented).toBe(true);
    expect(last()!.area).toEqual([]);
    pointer('pointermove', [300, 220]); pointer('pointerup', [300, 220]);
    expect([acts, said]).toEqual([[], ['Area given up. No change.']]);
  });

  it('shows what is under the pointer and records none of it', () => {
    const frame = recipe();
    const { pointer, states, acts, sink } = host({ frame });
    const committed = sink.commit.mock.calls.length;
    pointer('pointermove', FLOUR); pointer('pointermove', [51, 51]); pointer('pointermove', middle(frame, 0)); pointer('pointermove', EMPTY); pointer('pointerleave', EMPTY);
    expect(states.map(({ pointed }) => pointed)).toEqual([{ node: 0 }, { edge: 0 }, undefined]);
    expect([acts, sink.commit.mock.calls.length]).toEqual([[], committed]);
  });

  it('ends a press when another picture is drawn, and not when the same one is shown again', () => {
    const frame = recipe();
    const { surface, pointer, acts, last } = host({ frame });
    pointer('pointermove', FLOUR); surface.show(recipe({ places: [] , ends: [] }));
    expect(last()!.pointed).toBeUndefined(); // what was under the pointer went with its picture
    surface.show(frame);
    pointer('pointerdown', FLOUR); surface.show({ ...frame }); pointer('pointerup', FLOUR);
    expect(acts).toHaveLength(1);
    pointer('pointerdown', FLOUR); surface.show(recipe()); pointer('pointerup', FLOUR);
    expect(acts).toHaveLength(1);
  });
});

describe('networkSurface: the keyboard', () => {
  it('is one tab stop, says where it is, and hands over what Enter, Alt+Enter and Delete ask for', () => {
    const { element, key, acts, said, last } = host();
    expect([element.tabIndex, element.getAttribute('role'), element.getAttribute('aria-label')]).toEqual([0, 'application', 'Recipe']);
    element.focus();
    expect(said).toEqual(['4 nodes and 4 edges. Each edge points from uses to makes. Arrow keys move along the edges and between the nodes. Enter selects, Alt and Enter walks from a node, Delete lets go. flour. 0 edges in, 1 out.']);
    expect(last()).toMatchObject({ focused: { node: 0 } });
    key('ArrowRight');
    expect(last()).toMatchObject({ focused: { edge: 0, from: 'source' } });
    key('ArrowRight');
    key('ArrowLeft'); key('ArrowDown'); key('Escape');
    expect(said.slice(1)).toEqual(['Edge from flour to dough.', 'dough. 2 edges in, 2 out.', 'Edge from flour to dough.', 'Edge from water to dough.', 'dough. 2 edges in, 2 out.']);
    for (const name of ['Enter', ' ', 'Delete', 'Backspace']) expect(key(name).defaultPrevented).toBe(true);
    key('Enter', { altKey: true });
    expect(acts).toEqual([{ kind: 'press', mark: { node: 2 } }, { kind: 'press', mark: { node: 2 } }, { kind: 'clear' }, { kind: 'clear' }, { kind: 'walk', mark: { node: 2 } }]);
    key('Enter', { repeat: true }); key('Delete', { repeat: true });
    expect(acts).toHaveLength(5);
  });

  it('reaches every node and every edge, and says each by its name', () => {
    const frame = recipe();
    const { element, key, said, last } = host({ frame });
    element.focus();
    const reached = new Set<string>();
    const note = () => { const at = last()!.focused!; reached.add('node' in at ? `node ${at.node}` : `edge ${at.edge}`); };
    note();
    for (let node = 0; node < 4; node += 1) {
      const row = last()!.focused!;
      key('ArrowRight');
      for (let step = 0; step < 4 && 'edge' in last()!.focused!; step += 1) { note(); key('ArrowDown'); }
      note();
      key('Home');
      while (JSON.stringify(last()!.focused) !== JSON.stringify(row) && 'node' in row) key('ArrowDown');
      key('ArrowDown'); note();
    }
    expect([...reached].sort()).toEqual(['edge 0', 'edge 1', 'edge 2', 'edge 3', 'node 0', 'node 1', 'node 2', 'node 3']);
    for (const name of NAMES) expect(said.join(' ')).toContain(name);
  });

  it('keeps the page from scrolling on its own keys, and leaves every other key alone', () => {
    const { element, key, said, acts } = host({ frame: recipe({ directed: false }) });
    element.focus();
    const heard = said.length;
    expect(key('ArrowLeft').defaultPrevented).toBe(true); // nothing comes before a node here
    expect(said).toHaveLength(heard);
    for (const [name, init] of [['Tab', {}], ['a', {}], ['Escape', {}], ['ArrowRight', { ctrlKey: true }], ['ArrowLeft', { altKey: true }], ['Enter', { metaKey: true }]] as const) expect([name, key(name, init).defaultPrevented]).toEqual([name, false]);
    expect(acts).toEqual([]);
  });

  it('hears only the keys pressed on itself', () => {
    const { element, acts } = host();
    const inside = document.createElement('button');
    element.append(inside);
    inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(acts).toEqual([]);
  });

  it('hides the mark while the focus is elsewhere and finds it again, and goes on from what was pressed', () => {
    const { element, key, press, said, states, last } = host();
    press(DOUGH);
    expect(states).toEqual([]); // a press is no key
    key('ArrowRight');
    expect(last()).toMatchObject({ focused: { edge: 2 } });
    element.focus();
    element.blur();
    expect(last()).toMatchObject({ focused: undefined });
    element.focus();
    expect(said.at(-1)).toBe('Edge from dough to bread. 1 of 2 with these ends.'); // the way in is said once
    expect(last()).toMatchObject({ focused: { edge: 2 } });
    press(EMPTY); // the pointer takes over, and the place is kept
    expect(last()).toMatchObject({ focused: undefined });
    key('ArrowRight');
    expect(last()).toMatchObject({ focused: { node: 3 } });
  });

  it('is silent when a press brings the focus', () => {
    const { element, said, states } = host();
    element.matches = () => false; // what a browser answers for :focus-visible after a press. jsdom says yes to every focus
    element.focus();
    expect([said, states]).toEqual([[], []]);
  });

  it('takes Enter before any mark was reached for nothing, not for a clear', () => {
    const { element, key, acts, said } = host({ frame: recipe({ places: [], ends: [] }) });
    element.focus();
    expect(said).toEqual(['There are no nodes to draw.']);
    key('Enter');
    expect(acts).toEqual([]);
  });

  it('follows its mark into the next picture by key, and an edge without one by its ends', () => {
    const at = (frame: NetworkSurfaceFrame, go: readonly string[], next: NetworkSurfaceFrame): NetworkMark | undefined => {
      const { element, key, surface, last } = host({ frame });
      element.focus();
      for (const name of go) key(name);
      surface.show(next);
      return last()!.focused;
    };
    const turned = (more = {}) => recipe({ keyOf: (i) => ['bread', 'dough', 'water', 'flour'][i], places: [...PLACES].reverse(), ends: [[1, 0], [2, 1], [1, 0], [3, 1]], ...more });
    expect(at(recipe(), [], turned())).toEqual({ node: 3 });
    expect(at(recipe(), ['ArrowRight'], turned({ stepOf: (i: number) => `s${3 - i}` }))).toEqual({ edge: 3, from: 'source' });
    // the second of the two edges from dough to bread is still the second
    expect(at(recipe({ columns: UNKEYED }), ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown'], turned({ columns: UNKEYED }))).toEqual({ edge: 2, from: 'source' });
    const dated = (first: number) => recipe({ keyOf: (i) => new Date(Date.UTC(2026, 0, (first + i) % 4 + 1)), ends: [], stepOf: () => null });
    expect(at(dated(0), [], dated(3))).toEqual({ node: 1 });
  });

  it('says when its mark went away, and starts again from the first', () => {
    const { element, key, surface, said, last } = host();
    element.focus();
    surface.show(recipe({ keyOf: (i) => (i ? NAMES[i] : 'yeast') }));
    expect([said.at(-1), last()!.focused]).toEqual(['It is no longer drawn.', undefined]);
    key('ArrowRight');
    expect(said.at(-1)).toBe('yeast. 0 edges in, 1 out.');
    // an edge goes with its key, though its ends are still there
    key('ArrowRight');
    surface.show(recipe({ keyOf: (i) => (i ? NAMES[i] : 'yeast'), stepOf: (i) => `t${i}` }));
    expect(said.at(-1)).toBe('It is no longer drawn.');
  });

  it('says its mark again when it was selected, and not when nothing about it changed', () => {
    const frame = recipe();
    const { element, surface, said } = host({ frame });
    surface.show({ ...frame });
    expect(said).toEqual([]);
    element.focus();
    const heard = said.length;
    surface.show({ ...frame });
    expect(said).toHaveLength(heard);
    surface.show({ ...frame, ...pick(recipe({ selected: [point('items', 'item', 'flour')] })) });
    expect(said.slice(heard)).toEqual(['flour. 0 edges in, 1 out. Selected.']);
    surface.show({ ...frame, nameOf: (key) => String(key).toUpperCase() });
    expect(said.at(-1)).toBe('FLOUR. 0 edges in, 1 out.');
  });
});
const pick = ({ selection, edgeSelection }: NetworkSurfaceFrame) => ({ selection, edgeSelection });

describe('networkSurface: the words', () => {
  it('commits the description of every draw', () => {
    const frame = recipe();
    const { surface, sink } = host({ frame });
    expect(sink.commit.mock.calls).toEqual([[networkDescription(frame)]]);
    const next = recipe({ ends: [[0, 1]] });
    surface.show(next);
    expect(sink.commit).toHaveBeenLastCalledWith(networkDescription(next));
  });

  it('says why there is no picture, takes no gesture meanwhile, and picks its place up again after', () => {
    const { element, surface, sink, press, pointer, key, acts, said, last } = host();
    element.focus();
    key('ArrowDown');
    surface.show({ unavailable: 'loading' });
    expect(sink.commit).toHaveBeenLastCalledWith({ kind: 'network', channels: {}, unavailable: 'loading' });
    expect([said.at(-1), last()!.focused]).toEqual(['loading', undefined]);
    press(FLOUR); pointer('pointermove', FLOUR); key('Enter'); key('Delete');
    element.blur(); element.focus();
    expect([acts, said.at(-1), last()!.pointed]).toEqual([[], 'loading', undefined]);
    surface.show(recipe());
    key('ArrowRight');
    expect(said.at(-1)).toBe('Edge from water to dough.');
    element.blur();
    const heard = said.length;
    surface.show({ unavailable: 'loading' });
    expect(said).toHaveLength(heard);
  });

  it('says a refusal in the words of the session, and what found nothing', async () => {
    const answers: NetworkAnswer[] = [
      { kind: 'dispatched', result: { ok: false, rejection: { detail: 'the position moved' } } as never },
      { kind: 'dispatched', result: { ok: true } as never }, { kind: 'miss' }, { kind: 'unavailable' },
    ];
    const { surface, press, drag, said } = host({ act: () => Promise.resolve(answers.shift() ?? { kind: 'miss' }) });
    for (let i = 0; i < 4; i += 1) press(FLOUR);
    await Promise.resolve(); await Promise.resolve();
    expect(said).toEqual(['the position moved', 'This drawing has no edge layer to select in.']);
    surface.show({ ...recipe(), mode: 'box' });
    drag([[0, 0], [9, 9]]);
    await Promise.resolve(); await Promise.resolve();
    expect(said.at(-1)).toBe('No node is inside that area.');
  });

  it('works for a drawing that no assistant reads and that shows nothing of its state', () => {
    const element = document.createElement('div');
    const surface = networkSurface(element, { label: 'Recipe', act: () => undefined, say: () => undefined, sink: undefined });
    surface.show(recipe());
    surface.show({ unavailable: 'loading' });
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(() => surface.dispose()).not.toThrow();
  });
});

describe('networkSurface: its place on the page', () => {
  const box = (element: Element, rect: DOMRect, own: Record<string, number> = { offsetWidth: rect.width, offsetHeight: rect.height }) => {
    element.getBoundingClientRect = () => rect;
    for (const [name, value] of Object.entries(own)) Object.defineProperty(element, name, { value });
  };

  it('reads an HTML element inside its border, scrolled and scaled', () => {
    const element = document.createElement('div');
    // drawn at twice its size
    box(element, new DOMRect(100, 20, 820, 420), { offsetWidth: 410, offsetHeight: 210, clientLeft: 5, clientTop: 5, scrollLeft: 30, scrollTop: 40 });
    const nodes = locatePort();
    const { press, acts } = host({ element, locate: { nodes } });
    const place = nodes.locate({ kind: 'mark', mark: { by: 'row', id: 'dough' } });
    expect(place).toEqual({ found: true, kind: 'box', box: { left: 330, top: 230, width: 40, height: 40 } });
    press([368, 250]);
    press([350, 268]);
    press([372, 250]);
    expect(acts).toEqual([{ kind: 'press', mark: { node: 2 } }, { kind: 'press', mark: { node: 2 } }, { kind: 'press', mark: undefined }]);
  });

  it('reads an SVG in its own units', () => {
    const element = document.createElementNS(NS, 'svg');
    element.setAttribute('viewBox', '0 0 400 400');
    box(element, new DOMRect(10, 10, 200, 200));
    Object.defineProperty(element, 'viewBox', { value: {}, configurable: true });
    const [nodes, edges] = [locatePort(), locatePort()];
    const frame = recipe();
    const { press, acts } = host({ element, frame, locate: { nodes, edges } });
    press([10 + 75, 10 + 75]);
    expect(acts).toEqual([{ kind: 'press', mark: { node: 2 } }]);
    expect(nodes.locate({ kind: 'mark', mark: { by: 'row', id: 'water' } })).toEqual({ found: true, kind: 'box', box: { left: 125, top: 30, width: 20, height: 10 } });
    const { x, y } = frame.picture.edges[2]!.middle;
    expect(edges.locate({ kind: 'mark', mark: { by: 'row', id: 's2' } })).toEqual({ found: true, kind: 'position', point: { x: 10 + x / 2, y: 10 + y / 2 } });
  });

  it('names a reason where there is no place, and never answers for a mark another one covers', () => {
    const [nodes, edges] = [locatePort(), locatePort()];
    const element = document.createElement('div');
    const { surface } = host({ element, blank: true, locate: { nodes, edges } });
    const why = (port: typeof nodes, id: string) => { const place = port.locate({ kind: 'mark', mark: { by: 'row', id } }); return place.found || place.reason; };
    expect(why(nodes, 'dough')).toBe('no-plot');
    surface.show(recipe({ places: [{ x: 50, y: 50, r: 30 }, { x: 52, y: 50, r: 30 }, { x: 150, y: 150, r: 10 }, undefined] }));
    expect(why(nodes, 'dough')).toBe('not-laid-out');
    box(element, new DOMRect(0, 0, 300, 300));
    expect(why(nodes, 'dough')).toBe(true);
    expect([why(nodes, 'flour'), why(nodes, 'bread'), why(nodes, 'yeast'), why(edges, 's2'), why(edges, 's9')]).toEqual(['not-answered', 'not-drawn', 'no-mark', 'not-drawn', 'no-mark']);
    expect(nodes.locate({ kind: 'value', channel: 'x', value: 3 })).toMatchObject({ reason: 'not-answered' });
    expect(nodes.locate({ kind: 'mark', mark: { by: 'category', category: 'dough' } })).toMatchObject({ reason: 'not-answered' });
    // a node that stands on the middle of an edge takes the press there
    surface.show(recipe({ places: [{ x: 0, y: 0, r: 5 }, { x: 50, y: 0, r: 10 }, { x: 100, y: 0, r: 5 }, { x: 0, y: 200, r: 5 }] }));
    expect([why(edges, 's0'), why(edges, 's1')]).toEqual(['not-answered', true]);
    // two edges that cross at their middles: only the one drawn last is there
    surface.show(recipe({ places: [{ x: 0, y: 0, r: 5 }, { x: 200, y: 0, r: 5 }, { x: 0, y: 200, r: 5 }, { x: 200, y: 200, r: 5 }], ends: [[0, 3], [1, 2]] }));
    expect([why(edges, 's0'), why(edges, 's1')]).toEqual(['not-answered', true]);
    surface.dispose();
    expect(why(nodes, 'dough')).toBe('not-mounted');
  });

  it('leaves the element as it found it, and hears nothing after', () => {
    const element = document.createElement('div');
    element.setAttribute('role', 'img');
    element.style.touchAction = 'pan-y';
    const { surface, press, key, acts, sink } = host({ element });
    surface.show({ ...recipe(), mode: 'lasso' });
    surface.dispose();
    surface.dispose();
    expect([element.getAttribute('role'), element.hasAttribute('tabindex'), element.hasAttribute('aria-label'), element.style.touchAction]).toEqual(['img', false, false, 'pan-y']);
    press(FLOUR); key('Delete');
    expect([acts, sink.invalidate.mock.calls.length]).toEqual([[], 1]);
  });
});
