// @vitest-environment jsdom
/**
 * BOXES IN THE CHART, on maps of random tables: every mix of bound columns, cells of every kind, the three layouts, and
 * text of several sizes. What must hold in every one of the pictures:
 *
 * | what          | rule                                                                             |
 * |---------------|----------------------------------------------------------------------------------|
 * | the size      | the outline the lines and the layout know is the border that is drawn            |
 * | the words     | inside the border; a text that is cut ends in "…", and the name of the box has it whole |
 * | the map       | holds every box with its ring, and every line; no box lies on another            |
 * | a line        | starts and ends on the borders of its own two boxes                              |
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { grid, layered, stress } from 'vizfootprint/analysis';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import type { SelectionView } from '../../index.js';
import { TextScale } from '../../theme/TextScale.js';
import { autoLayout, VizNetwork, type NetworkEdge, type NetworkNode, type NetworkNodeChannels, type VizNetworkProps } from '../VizNetwork.js';
import { boxNode } from './boxNode.js';
import { LETTER } from './size.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const CHANNELS: NetworkNodeChannels = { subtitle: { field: 'what', label: 'Kind' }, status: { field: 'state', label: 'State' }, tone: { field: 'health', label: 'Health' }, badge: { field: 'left', label: 'Left' } };
const node = (id: string, cells: object = {}, label?: string): NetworkNode => ({ id, x: NaN, y: NaN, row: { item: id, ...cells }, ...(label !== undefined && { label }) });
const edge = (source: string, target: string): NetworkEdge => ({ source, target, sx: NaN, sy: NaN, tx: NaN, ty: NaN });
const oven = node('oven', { what: 'stone, with two doors', state: 'stopped', health: 'bad', left: 1234 }, 'Oven');
const chart = (props: Partial<VizNetworkProps> = {}) => <VizNetwork viewId="v" keyField="item" nodes={[oven, node('shelf')]} edges={[edge('oven', 'shelf')]} directed layout={autoLayout(layered)} node={boxNode()} nodeChannels={CHANNELS} {...props} />;
const placeOf = (mark: Element) => /\((.*),(.*)\)/.exec(mark.getAttribute('transform')!)!.slice(1).map(Number) as [number, number];
const num = (mark: Element, name: string) => Number(mark.getAttribute(name));

function chance(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number): number => Math.floor(next() * n);
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5): boolean => next() < share };
}
const WORDS = ['rye', 'bread', 'from', 'the', 'mill', 'by', 'river', '1,234.5', '12:30', 'sourdough-and-seeds', 'パン屋', '🍞', 'à point', '٣٫٥'];

/** How many columns a text takes, counted the simple way: two for a sign wider than a letter. */
const columns = (text: string) => [...text].reduce((n, sign) => n + (/[\u1100-\u{1ffff}]/u.test(sign) ? 2 : 1), 0);

/** A point of a curve from its own stops, by de Casteljau. */
function along(stops: readonly number[], t: number): [number, number] {
  let at = stops;
  while (at.length > 2) at = at.slice(2).map((next, i) => at[i]! + (next - at[i]!) * t);
  return [at[0]!, at[1]!];
}

describe('boxes on random maps', () => {
  it('stay whole, lose nothing without a sign of it, and lines end on their borders', () => {
    let cut = 0, lines = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const c = chance(seed), why = `seed ${seed}`;
      const text = () => Array.from({ length: c.upTo(8) }, () => c.pick(WORDS)).join(' ');
      const cell = () => c.pick([text, text, text, () => null, () => undefined, () => 0, () => c.upTo(1e9), () => new Date(Date.UTC(2026, 2, 1 + c.upTo(20))), () => c.maybe()])();
      const nodes = Array.from({ length: 1 + c.upTo(9) }, (_, i) => node(`n${i}`, { what: cell(), state: cell(), health: c.pick(['good', 'warning', 'bad', 'Good', null]), left: cell() }, c.maybe(0.8) ? text() : undefined));
      const edges = Array.from({ length: c.upTo(12) }, () => edge(c.pick(nodes).id, c.pick(nodes).id));
      const channels = Object.fromEntries(Object.entries(CHANNELS).filter(() => c.maybe(0.7))) as NetworkNodeChannels;
      const textScale = c.pick([1, 1, 1.25, 1.5]), slot = boxNode(c.maybe() ? {} : { width: 80 + c.upTo(240) });
      const layout = c.pick([layered, grid, stress]), directed = c.maybe();
      const { container } = render(<TextScale.Provider value={textScale}>{chart({ nodes, edges, nodeChannels: channels, node: slot, layout: autoLayout(layout), directed })}</TextScale.Provider>);
      const svg = container.querySelector('svg.vzf-net-picture')!;
      const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
      expect(svg.innerHTML, why).not.toMatch(/NaN|undefined|Infinity|\[object/);

      const boxes = [...svg.querySelectorAll('[data-node]')].map((mark, i) => {
        const [cx, cy] = placeOf(mark), box = mark.querySelector('.vzf-net-box')!, ground = box.querySelector('.vzf-net-box-ground')!;
        const shape = slot.shape as (of: NetworkNode, at: object) => { width: number; height: number };
        const size = shape(nodes[i]!, { textScale, channels });
        const [dx, dy] = placeOf(box);
        expect([dx, dy], why).toEqual([-size.width / 2, -size.height / 2]);
        // the border is drawn inside the outline, by half of its own width
        const inset = num(ground, 'x');
        expect([num(ground, 'width') + 2 * inset, num(ground, 'height') + 2 * inset], why).toEqual([size.width, size.height]);
        expect([cx - size.width / 2 - 5 >= x, cx + size.width / 2 + 5 <= x + w, cy - size.height / 2 - 5 >= y, cy + size.height / 2 + 5 <= y + h], why).toEqual([true, true, true, true]);
        const all = slot.words!(nodes[i]!, { textScale, channels }).replace(/[\u2066-\u2069\u200e\u200f]/g, '').replace(/\s+/g, ' ');
        const written = [...box.querySelectorAll('text')];
        for (const line of written) {
          const said = line.textContent!.replace(/[\u2066-\u2069\u200e\u200f]/g, ''), font = num(line, 'font-size');
          const from = num(line, 'x') - (line.getAttribute('text-anchor') === 'middle' ? columns(said) * font * LETTER / 2 : 0);
          expect(from, `${why} ${said}`).toBeGreaterThanOrEqual(0);
          expect(from + columns(said) * font * LETTER, `${why} ${said}`).toBeLessThanOrEqual(size.width + 0.01);
          expect([num(line, 'y') - font >= -0.01, num(line, 'y') <= size.height], `${why} ${said}`).toEqual([true, true]);
          const shown = said.replace(/…$/, '').trim().replace(/\s+/g, ' ');
          if (said.endsWith('…')) cut++;
          expect(all, why).toContain(shown);
        }
        return { cx, cy, dx: size.width / 2, dy: size.height / 2 };
      });
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(Math.abs(a.cx - b.cx) >= a.dx + b.dx || Math.abs(a.cy - b.cy) >= a.dy + b.dy, `${why} ${layout.name}`).toBe(true);
      for (const [i, line] of [...svg.querySelectorAll('[data-edge]')].entries()) {
        const at = line.querySelector('path')!.getAttribute('d')!.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
        const tip = line.querySelector('polygon')?.getAttribute('points')!.split(' ')[0]!.split(',').map(Number) ?? at.slice(-2);
        const off = ([px, py]: readonly number[], id: string) => { const { cx, cy, dx, dy } = boxes[Number(id.slice(1))]!; return Math.abs(Math.max(Math.abs(px! - cx) - dx, Math.abs(py! - cy) - dy)); };
        const { source, target } = edges[i]!, ends = [at.slice(0, 2), tip] as const;
        const away = ([a, b]: readonly (readonly number[])[]) => Math.max(off(a!, source), off(b!, target));
        // with no direction neither end is the first
        expect(Math.min(away(ends), directed ? Infinity : away([tip, ends[0]])), `${why} edge ${i}`).toBeLessThan(0.02);
        for (let t = 0; t <= 1; t += 1 / 16) {
          const [px, py] = along(at, t);
          expect([px >= x, px <= x + w, py >= y, py <= y + h], why).toEqual([true, true, true, true]);
        }
        lines++;
      }
      cleanup();
    }
    expect([cut > 100, lines > 300]).toEqual([true, true]);
  }, 60_000);
});

describe('a box as a node of the chart', () => {
  const box = (container: Element, id = 'oven') => container.querySelector(`[data-node="${id}"] .vzf-net-box`)!;
  const said = (container: Element) => container.querySelector('g > title')!.textContent;
  const over = (container: Element, id = 'oven') => {
    const [clientX, clientY] = placeOf(container.querySelector(`[data-node="${id}"]`)!);
    fireEvent.pointerMove(container.querySelector('svg.vzf-net-picture')!, { clientX, clientY, pointerId: 1, isPrimary: true });
  };

  it('says all of itself in its title, whole, and only its name at the end of a line', () => {
    const { container } = render(chart({ onEmit() {} }));
    over(container);
    expect(said(container)).toBe('Oven · stone, with two doors · stopped (bad) · 1,234. 0 edges in, 1 out. · click to select or let go');
    act(() => container.querySelector<SVGSVGElement>('svg.vzf-net-picture')!.focus());
    fireEvent.keyDown(container.querySelector('svg.vzf-net-picture')!, { key: 'ArrowRight' });
    expect(document.querySelector('.vzf-live-region')!.textContent).toMatch(/Edge from Oven to shelf\.$/);
  });

  it('reads no cell when no column is named, and has the row for the name only', () => {
    const { container } = render(chart({ nodeChannels: {} }));
    expect(box(container).querySelectorAll('text')).toHaveLength(1);
    over(container);
    expect(said(container)).toBe('Oven. 0 edges in, 1 out.');
    const rowless = render(chart({ nodes: [{ id: 'oven', x: 0, y: 0 }], edges: [], keyField: 'id' })).container;
    expect(box(rowless).textContent).toBe('oven');
  });

  it('wears the selection, a set that leaves it out, and the fading as a circle does', () => {
    const held = (row: object) => selectionForView([{ viewId: 'v', field: 'item', ...row }] as unknown as SelectionView[], 'v');
    const classes = (selection: VizNetworkProps['selection']) => { const { container } = render(chart({ selection })); const seen = box(container).getAttribute('class'); cleanup(); return seen; };
    expect(classes(held({ kind: 'point', value: 'oven' }))).toBe('vzf-net-box vzf-selected');
    expect(classes(held({ kind: 'match', value: { values: ['oven'], exclude: true } }))).toBe('vzf-net-box vzf-excluded');
    expect(classes(held({ kind: 'point', value: 'shelf' }))).toBe('vzf-net-box');
    const { container } = render(chart({ selection: held({ kind: 'point', value: 'shelf' }), nodes: [oven, node('shelf'), node('tray')] }));
    over(container, 'shelf');
    expect(container.querySelector('[data-node="tray"] .vzf-dim .vzf-net-box')).not.toBeNull();
    expect(container.querySelector('[data-node="oven"] .vzf-dim')).toBeNull();
  });

  it('is called by its label, by the day of a date, or by its key, in the box and in the words alike', () => {
    const named = (props: Partial<NetworkNode>) => {
      const { container } = render(chart({ nodes: [{ ...oven, ...props }], edges: [], nodeChannels: {} }));
      over(container, String(props.id ?? 'oven'));
      const seen = [box(container, String(props.id ?? 'oven')).querySelector('.vzf-net-box-name')!.textContent, said(container)!.split('. ')[0]];
      cleanup();
      return seen;
    };
    const day = new Date('2026-03-01');
    expect(named({ label: 'Oven' })).toEqual(['Oven', 'Oven']);
    expect(named({ label: ' ' })).toEqual(['oven', 'oven']);
    expect(named({ id: 'day', cell: day, label: '', row: { item: day } })).toEqual(['2026-03-01', '2026-03-01']);
    expect(named({ id: 'none', cell: new Date(NaN), label: '', row: { item: 'none' } })).toEqual(['none', 'none']);
  });

  it('keeps its drawing and is called by its name when words of a host throw, and the host hears of it', () => {
    const told: unknown[] = [];
    vi.stubGlobal('reportError', (error: unknown) => told.push(error));
    const { container } = render(chart({ node: { ...boxNode(), words: () => { throw new Error('no words'); } } }));
    over(container);
    expect([said(container), box(container).querySelectorAll('text').length > 1]).toEqual(['Oven. 0 edges in, 1 out.', true]);
    expect(told.map(String)).toContain('Error: no words');
    vi.stubGlobal('reportError', undefined);
  });

  it('tells the assistant the columns by name and label, and no cell of them', () => {
    for (const includeValues of [true, false]) {
      const context = createDashboardContext({ includeValues, hoverKeys: false });
      const { container } = render(<DashboardContextProvider context={context}>{chart({ nodes: [{ ...oven, label: 'Great oven' }], edges: [], nodeChannels: { ...CHANNELS, label: { field: 'name', label: 'Name' } } })}</DashboardContextProvider>);
      over(container);
      const seen = JSON.stringify(context.read());
      for (const [name, { field, label }] of Object.entries({ ...CHANNELS, label: { field: 'name', label: 'Name' } })) expect(seen, name).toContain(`"${name}":{"field":"${field}","label":"${label}"}`);
      expect(seen).not.toMatch(/Great oven|stone|stopped|1,?234|"bad"/);
      cleanup();
    }
  });
});
