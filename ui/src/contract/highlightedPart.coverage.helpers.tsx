/**
 * The fixture of the highlighted-part tests (`highlightedPart*.test.tsx`): a few
 * marks, drawn as a bar chart or a histogram through each of the three doors a
 * host has (chart props · the standalone renderer · a layered frame with a
 * second layer), and read back off the DOM. Test-only: nothing here ships.
 */
import { afterEach, expect, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { barRenderer, histogramRenderer, layeredRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type RenderLayer, type RenderRow, type RenderSelection, type RenderState, type RendererCallbacks, type ResolvedChannel } from './types.js';

/** Unmount every chart a test drew, through either door. */
export function reset(): void {
  cleanup();
  document.body.replaceChildren();
}
/** Register {@link reset} after each test of the calling file. */
export function resetAfterEach(): void {
  afterEach(reset);
}

// ── the fixture: three marks, read through six doors ──────────────────────────

/** A value no host sent: the key is left off the row (and the bar's list has no entry). */
export const ABSENT = Symbol('absent');
export interface Mark {
  readonly name: string;
  readonly total: number;
  readonly sent: unknown;
}
export type Chart = 'bar' | 'histogram';
export type Door = 'props' | 'renderer' | 'frame';
export const CHARTS: readonly Chart[] = ['bar', 'histogram'];
export const DOORS: readonly Door[] = ['props', 'renderer', 'frame'];
export const SIZE = { width: 480, height: 340 };

export const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
export const SHARED = (scale: 'quantitative' | 'categorical', domain: unknown): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale, domain }) as ResolvedChannel;
export const sentOn = (mark: Mark): Record<string, unknown> => (mark.sent === ABSENT ? {} : { hl: mark.sent });
export const state = (rows: readonly RenderRow[], encodings: Record<string, string>, selection: RenderSelection = emptySelection('v')): RenderState => ({ rows, encodings, selection, hover: null, theme: {}, size: SIZE });

export interface Drawn {
  /** The chart's own svg (inside its layer box, on a frame). */
  readonly svg: SVGSVGElement;
  readonly root: HTMLElement;
  readonly emit: ReturnType<typeof vi.fn>;
  readonly canHighlight: boolean | undefined;
}

export interface DrawOptions {
  readonly highlightColor?: string;
  /** The renderer option, when it is not the fixture's `'hl'`. `null` = no option at all. */
  readonly field?: string | null;
  readonly selection?: RenderSelection;
  readonly width?: number;
}

/** Draw `marks` as `chart` through `door`. A bin `i` spans `2i` to `2i + 2`. */
export function draw(chart: Chart, door: Door, marks: readonly Mark[], options: DrawOptions = {}): Drawn {
  const size = { ...SIZE, ...(options.width === undefined ? {} : { width: options.width }) };
  const field = options.field === undefined ? 'hl' : options.field;
  const option = {
    ...(field === null ? {} : { highlightCountField: field }),
    ...(options.highlightColor === undefined ? {} : { highlightColor: options.highlightColor }),
  };
  const selection = options.selection ?? emptySelection('v');
  const ceiling = Math.max(1, ...marks.map((m) => m.total));
  const emit = vi.fn();
  if (door === 'props') {
    const { container } =
      chart === 'bar'
        ? render(<VizBar viewId="v" data={marks.map((m) => ({ category: m.name, count: m.total }))} {...(field === null ? {} : { highlight: marks.filter((m) => m.sent !== ABSENT).map((m) => ({ category: m.name, count: m.sent as number })) })} selection={selection} onEmit={emit} {...size} />)
        : render(<VizHistogram highlightColor={options.highlightColor} viewId="v" field="t" data={marks.map((m, i) => ({ x0: 2 * i, x1: 2 * i + 2, count: m.total, ...(field === null || m.sent === ABSENT ? {} : { highlightCount: m.sent as number }) }))} selection={selection} onEmit={emit} {...size} />);
    return { svg: container.querySelector('svg')!, root: container, emit, canHighlight: undefined };
  }
  const root = document.createElement('div');
  document.body.appendChild(root);
  const view = { ...callbacks(), emit };
  const barRows: RenderRow[] = marks.map((m) => ({ category: m.name, count: m.total, ...sentOn(m) }));
  const binRows: RenderRow[] = marks.map((m, i) => ({ x0: 2 * i, x1: 2 * i + 2, count: m.total, ...sentOn(m) }));
  if (door === 'renderer') {
    const mounted = (chart === 'bar' ? barRenderer(option) : histogramRenderer(option)).mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: view });
    mounted.update({ ...(chart === 'bar' ? state(barRows, { category: 'category' }, selection) : state(binRows, { x: 't' }, selection)), size });
    return { svg: root.querySelector('svg.vzf-chart')!, root, emit, canHighlight: mounted.hello.capabilities.canHighlight };
  }
  // a FRAME with a second layer: bars under a line on their band, or bins under points on their run
  const second = chart === 'bar' ? 'line' : 'point';
  const mounted = layeredRenderer({ layers: { a: { kind: chart, ...option }, b: { kind: second } } }).mount(root, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { a: view, b: callbacks() } });
  const names = marks.map((m) => m.name);
  const layers: RenderLayer[] =
    chart === 'bar'
      ? [
          { layerId: 'a', table: 't', rows: barRows, encodings: { category: 'category', y: 'count' }, selection },
          { layerId: 'b', table: 't', rows: marks.map((m) => ({ category: m.name, mean: m.total / 2 })), encodings: { x: 'category', y: 'mean' } },
        ]
      : [
          { layerId: 'a', table: 't', rows: binRows, encodings: { x: 't', y: 'count' }, selection },
          { layerId: 'b', table: 't', rows: marks.map((m, i) => ({ id: m.name, t: 2 * i + 1, n: m.total / 2 })), encodings: { x: 't', y: 'n' } },
        ];
  const frame: Record<string, ResolvedChannel> = chart === 'bar' ? { category: SHARED('categorical', names), x: SHARED('categorical', names), y: SHARED('quantitative', [0, ceiling]) } : { x: SHARED('quantitative', [0, 2 * marks.length]), y: SHARED('quantitative', [0, ceiling]) };
  mounted.update({ ...state([], {}), size, layers, frame });
  expect(root.querySelector('.vzf-chart-refusal')?.textContent ?? '').toBe('');
  // the second layer is drawn: a dot for every mark whose half-total has a place (one at a NaN position is not drawn)
  expect(root.querySelectorAll(`[data-layer="b"] ${second === 'line' ? '.vzf-line-dot' : '.vzf-dot'}`).length).toBe(marks.filter((m) => Number.isFinite(Number(m.total) / 2)).length);
  return { svg: root.querySelector<SVGSVGElement>(`[data-layer="a"] svg.${chart === 'bar' ? 'vzf-bar' : 'vzf-histogram'}`)!, root, emit, canHighlight: mounted.hello.capabilities.canHighlight };
}

/** A numeric attribute; one that is not there is NaN, so it equals nothing (never a silent 0). */
export const num = (el: Element | null | undefined, name: string): number => Number(el!.getAttribute(name) ?? Number.NaN);
export const box = (el: Element | null | undefined): number[] => ['x', 'y', 'width', 'height'].map((a) => num(el, a));

/** Everything one mark draws and says, read off the DOM. */
export function read(chart: Chart, svg: SVGSVGElement, index: number) {
  const target = chart === 'bar' ? '.vzf-barrect' : '.vzf-hist-hit';
  const g = [...svg.querySelectorAll(':scope > g')].filter((group) => group.querySelector(target) !== null)[index]!;
  const own = g.querySelector(chart === 'bar' ? '.vzf-barrect' : '.vzf-histbar')!;
  const button = g.querySelector(target)!;
  return {
    g,
    /** The chart's own mark: the bar (also its button), or the bin's bar. */
    own,
    button,
    name: button.getAttribute('aria-label'),
    tips: [...g.querySelectorAll('title')].map((t) => t.textContent),
    label: g.querySelector('.vzf-barval')?.textContent ?? null,
    /** The group every element of the share is drawn in; `null` when the mark has no share. */
    share: g.querySelector('.vzf-share'),
    context: g.querySelector('.vzf-share-context'),
    part: g.querySelector('.vzf-share-part'),
    level: g.querySelector('.vzf-share-level'),
    /** The sign of "not known". */
    hatch: g.querySelector('.vzf-share-unknown'),
    /** The classes of the mark's elements, in paint order (the share's group is read as its elements). */
    order: [...g.children].flatMap((el) => (el.matches('.vzf-share') ? [...el.children] : [el])).map((el) => el.getAttribute('class')!.split(' ')[0]),
  };
}

/** The lines of a hatch, read off its path alone: each `[x1, y1, x2, y2]`. A path that is anything but `M…L…` pairs is refused. */
export function hatchLines(path: Element | null | undefined): number[][] {
  const d = path!.getAttribute('d')!;
  expect(d).toMatch(/^(M-?[\d.]+,-?[\d.]+L-?[\d.]+,-?[\d.]+)+$/);
  return [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)].map((m) => m.slice(1, 5).map(Number));
}

/**
 * THE SIGN OF "NOT KNOWN", said by what it is in the markup, with literals:
 * a path of straight lines in the theme's ink, one unit thick, each rising to
 * the right at 60°, all inside the mark's own box, and ON THE CHART'S ONE
 * LATTICE: both ends of a line have the same x + y / √3, a multiple of five,
 * in the svg's own coordinates, with a line for every multiple the box holds.
 * A SMALL mark (width plus height / √3 under 10, counted inside the 1 the
 * lines keep from an edge with room) carries one line of its own instead,
 * through its middle. A path is written to two decimals, so an end may be
 * 0.008 off its line. Nothing here is read from the library's constants.
 * Returns each line's x + y / √3 as its ends give it, and whether the mark is
 * a small one.
 */
export function expectHatchOver(hatch: Element | null | undefined, own: Element): { readonly sums: number[]; readonly small: boolean } {
  expect(hatch).not.toBeNull();
  expect(hatch!.tagName).toBe('path');
  expect([hatch!.getAttribute('stroke'), hatch!.getAttribute('stroke-width'), hatch!.getAttribute('fill')]).toEqual(['var(--vzf-ink)', '1', 'none']);
  const [x, y, width, height] = box(own) as [number, number, number, number];
  const lines = hatchLines(hatch) as [number, number, number, number][];
  expect(lines.length).toBeGreaterThanOrEqual(1);
  const steep = Math.sqrt(3); // tan 60°
  const sums = lines.map(([x1, y1, x2, y2]) => {
    expect(x2 - x1).toBeGreaterThan(0);
    expect(y1 - y2).toBeGreaterThan(0); // rising to the right
    for (const px of [x1, x2]) expect(px >= x - 0.01 && px <= x + width + 0.01, `x ${px} in ${x}…${x + width}`).toBe(true);
    for (const py of [y1, y2]) expect(py >= y - 0.01 && py <= y + height + 0.01, `y ${py} in ${y}…${y + height}`).toBe(true);
    const [from, to] = [x1 + y1 / steep, x2 + y2 / steep];
    expect(Math.abs(from - to), `one x + y / √3 at both ends of M${x1},${y1}L${x2},${y2}`).toBeLessThanOrEqual(0.016); // 60°
    return (from + to) / 2;
  });
  const [roomX, roomY] = [width > 4 ? 1 : 0, height > 4 ? 1 : 0];
  const low = x + roomX + (y + roomY) / steep;
  const high = x + width - roomX + (y + height - roomY) / steep;
  const small = high - low < 10;
  if (small) {
    expect(sums).toHaveLength(1);
    expect(Math.abs(sums[0]! - (low + high) / 2)).toBeLessThanOrEqual(0.008);
  } else {
    // every multiple of five the box holds, and nothing else: no part of the total is left bare, and no line is the mark's own
    const held: number[] = [];
    for (let s = Math.ceil((low + 0.02) / 5) * 5; s <= high - 0.02; s += 5) held.push(s); // a multiple of five that only touches a corner is no line
    expect(sums.map((s) => Math.round(s))).toEqual(held);
    for (const [i, s] of sums.entries()) expect(Math.abs(s - held[i]!), `line ${i} on x + y / √3 = ${held[i]}`).toBeLessThanOrEqual(0.008);
  }
  return { sums, small };
}

export const noteOf = (svg: SVGSVGElement): string[] => [...svg.querySelectorAll('.vzf-outside-note')].map((t) => t.textContent!);
/** Every DRAWN text of the chart that speaks of a highlight in a sentence (a mark's `N of T` label is not one). */
export const drawnWords = (svg: SVGSVGElement): string[] => [...svg.querySelectorAll('text')].map((t) => t.textContent!).filter((words) => /highlight|not known/.test(words));
export const shareElements = (root: ParentNode): number => root.querySelectorAll('.vzf-share, .vzf-share-context, .vzf-share-part, .vzf-share-level, .vzf-share-unknown').length;
export const labelsOf = (svg: ParentNode): (string | null)[] => [...svg.querySelectorAll('.vzf-barval')].map((t) => t.textContent);

/** The three marks every state is drawn among: A is the one under test, B and C keep the chart live. */
export const marksWith = (sent: unknown): Mark[] => [
  { name: 'A', total: 4, sent },
  { name: 'B', total: 2, sent: 1 },
  { name: 'C', total: 1, sent: 0 },
];
export const NOUN: Record<Chart, string> = { bar: 'bars', histogram: 'bins' };
/** A mark's name and tooltips, given the words for its count. */
export const wordsOf = (chart: Chart, said: { bar: string; histogram: string }, name = 'A', range = '0–2') =>
  chart === 'bar'
    ? { name: `select ${name} (${said.bar})`, tips: [`click to select ${name} · ${said.bar}`, `click to select ${name} · ${said.bar}`] }
    : { name: `t ${range} (${said.histogram})`, tips: [`${range} · ${said.histogram} · click to select`] };
