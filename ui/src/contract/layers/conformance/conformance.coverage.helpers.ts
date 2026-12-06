/**
 * THE CONFORMANCE FIXTURE: `dots`, a plain-DOM layer adapter that keeps every
 * law of the port, and the two cases the tests check it on. A broken adapter
 * is `dots` with one thing replaced (`Breaks`).
 *
 * Test-only (`*.coverage.helpers.*` is outside the coverage gate).
 */
import { hoverAttrs, hoverPort, markHover } from '../../../charts/hover/index.js';
import type { MarkDraw } from '../../markDraw.js';
import type { RenderRow, ResolvedChannel } from '../../types.js';
import type { LayerAdapter, LayerContext, LayerFacts } from '../types.js';
import type { LayerConformanceCase } from './types.js';

export const SVG = 'http://www.w3.org/2000/svg';
export const FACTS: LayerFacts = {
  channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: { l: 30, r: 10, t: 10, b: 30 },
  brush: false, point: true, highlight: false, emissionKinds: ['point'],
  ySide: 'either', brushScales: [], zeroGuideChannels: [], legendInBox: false, dateText: false, refusals: {},
};

/** What a broken adapter replaces in `dots`. */
export interface Breaks {
  readonly check?: LayerAdapter['check'];
  readonly facts?: (rows: readonly RenderRow[]) => unknown;
  readonly describe?: (rows: readonly RenderRow[]) => unknown;
  readonly seriesKey?: () => never;
  /** Run inside every paint, with the `<g>`, the draw and the context. */
  readonly paint?: (g: SVGGElement, draw: MarkDraw, context: LayerContext) => void;
  /** Draws each dot's hover look itself, in place of the shared owner's. */
  readonly look?: (row: RenderRow, draw: MarkDraw) => Readonly<Record<string, string | undefined>>;
  readonly click?: (draw: MarkDraw, row: RenderRow) => void;
  readonly report?: (context: LayerContext, warnings: string[]) => void;
  readonly mount?: () => void;
  readonly update?: (draw: MarkDraw) => void;
  readonly unmount?: (g: SVGGElement) => void;
  /** Paint the rows of the first draw on every update. */
  readonly stale?: boolean;
}

/** A row's ids, for the hover owner: its `ids` list, or its `id`. */
export const idsOf = (row: RenderRow): string[] => (Array.isArray(row['ids']) ? (row['ids'] as string[]) : typeof row['id'] === 'string' ? [row['id']] : []);

export function dots(breaks: Breaks = {}): LayerAdapter {
  return {
    kind: 'dot',
    check: breaks.check ?? (() => ({ spec: {} })),
    facts: (_spec, rows) => (breaks.facts?.(rows) ?? FACTS) as LayerFacts,
    describe: (_spec, rows) => (breaks.describe === undefined ? `${String(rows.length)} dots` : breaks.describe(rows)) as string,
    ...(breaks.seriesKey === undefined ? {} : { seriesKey: breaks.seriesKey }),
    mount(g, draw, _spec, context) {
      breaks.mount?.();
      const first = draw.rows;
      const paint = (d: MarkDraw): void => {
        const rows = breaks.stale === true ? first : d.rows;
        const port = hoverPort(d.hover);
        const unplaced = rows.filter((row) => typeof row['y'] !== 'number');
        g.replaceChildren(...rows.filter((row) => typeof row['y'] === 'number').map((row) => {
          const dot = document.createElementNS(SVG, 'circle');
          dot.setAttribute('cx', String(row['x']));
          dot.setAttribute('cy', String(row['y']));
          const look = breaks.look?.(row, d) ?? hoverAttrs(markHover(port, idsOf(row)));
          for (const [name, value] of Object.entries(look)) if (value !== undefined) dot.setAttribute(name, value);
          dot.addEventListener('click', () => (breaks.click ?? ((dd: MarkDraw, r: RenderRow) => dd.callbacks.emit({ rawValue: r['x'], encoding: { kind: 'point', field: 'x' } })))(d, row));
          return dot;
        }));
        const warnings = unplaced.map((row) => `the dot at x ${String(row['x'])} has no number for y and is not drawn.`);
        (breaks.report ?? ((c: LayerContext, w: string[]) => c.report(w)))(context, warnings);
        breaks.paint?.(g, d, context);
      };
      paint(draw);
      return {
        update(next) {
          breaks.update?.(next);
          paint(next);
        },
        unmount: () => (breaks.unmount ?? ((gg: SVGGElement) => gg.replaceChildren()))(g),
      };
    },
  };
}

const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;
export const RUN = { x: shared([0, 10]), y: shared([0, 10]) };
const ROWS: readonly RenderRow[] = [{ x: 2, y: 3, id: 'a' }, { x: 5, y: 1, ids: ['b', 'c'] }, { x: 8, y: 9, id: 'd' }];

/** The cases every adapter here is checked on: a plain run with a partial hover, and rows with one it cannot draw. */
export const CASES: readonly LayerConformanceCase[] = [
  { name: 'run', spec: { kind: 'dot' }, rows: ROWS, encodings: { x: 'x', y: 'y' }, frame: RUN, words: ['3 dots'], hover: { keys: ['a', 'b'], all: 1, some: 1 } },
  { name: 'gap', spec: { kind: 'dot' }, rows: [{ x: 1, y: 2 }, { x: 4, y: null }, { x: 6, y: 5 }], encodings: { x: 'x', y: 'y' }, frame: RUN, cannotDraw: true },
];

