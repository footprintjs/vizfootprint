/**
 * A SEQUENCE LOGO, as a layer adapter written from outside the library: it
 * imports only the package's public exports (`vizfootprint-ui`), the way any
 * consumer would, and draws plain SVG with no dependency of its own.
 *
 * - x: one band slot per position, in the frame's band order when the frame
 *   folded one, else every position from the first to the last;
 * - y: bits, from 0 to log2 of the alphabet's size; each position's letters
 *   stacked by their share of its information content (`./plan.ts`);
 * - each letter is the letter itself in its colour, so colour is never the
 *   only cue;
 * - a host hover outlines a position through the library's one hover rule
 *   (`markHover`, `hoverAttrs`), the pointer says the position's row id on
 *   the `hover` verb, and a click selects the position (a point);
 * - a position it cannot draw, and a gap, are warnings in the frame's list
 *   (`context.report`), never drawn in the picture.
 */
import { hoverAttrs, hoverPort, hoverWords, markHover, type LayerAdapter, type LayerFacts, type MarkDraw } from 'vizfootprint-ui';
import { bitsWords, logoPlan, logoWords, type LogoColumn, type LogoSpec } from './plan.js';

export type { LogoSpec } from './plan.js';

/** The kind a definition names to draw a sequence logo. */
export const SEQUENCE_LOGO_KIND = 'sequence-logo';

/** The classic nucleotide colours (WebLogo's): A green, C blue, G orange, T and U red. Any other letter is grey unless the spec names a colour. */
const NUCLEOTIDE_COLORS: Readonly<Record<string, string>> = Object.freeze({ A: '#109648', C: '#255c99', G: '#f7b32b', T: '#d62839', U: '#d62839' });
const OTHER = '#5f6b7a';

const SVG = 'http://www.w3.org/2000/svg';
const PAD = Object.freeze({ l: 44, r: 12, t: 12, b: 32 });
/** A glyph's box at font size 100: its advance and its cap height, roughly, for a bold monospace face. */
const GLYPH = Object.freeze({ width: 60, height: 72 });

const FACTS: LayerFacts = Object.freeze({
  channels: Object.freeze({ x: 'x', y: 'y' }),
  x: 'band',
  countY: false,
  pad: PAD,
  brush: false,
  point: true,
  highlight: false,
  emissionKinds: Object.freeze(['point'] as const),
  ySide: 'none',
  brushScales: Object.freeze([]),
  zeroGuideChannels: Object.freeze([]),
  legendInBox: false,
  dateText: false,
  refusals: Object.freeze({}),
});

/** The letters of an alphabet as given: a string of letters or a list of them. */
function lettersOf(alphabet: unknown): readonly string[] | undefined {
  const letters = typeof alphabet === 'string' ? [...alphabet] : Array.isArray(alphabet) ? alphabet : undefined;
  return letters?.every((letter) => typeof letter === 'string' && /^\p{L}$/u.test(letter)) === true ? (letters as string[]) : undefined;
}

function element<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Readonly<Record<string, string>>, text?: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** One drawn position: its letters bottom to top, outlined when the host hovers its row. */
function columnNode(column: Extract<LogoColumn, { letters: unknown }>, at: { readonly x: number; readonly width: number; readonly base: number; readonly perBit: number }, spec: LogoSpec, draw: MarkDraw): SVGGElement {
  const hover = markHover(hoverPort(draw.hover), column.id === undefined ? [] : [column.id]);
  const said = hoverWords(hover);
  const name = `position ${String(column.position)}: ${column.letters.map((one) => `${one.letter} ${(one.frequency * 100).toFixed(0)}%`).reverse().join(', ')}, ${bitsWords(column.bits)}${said === undefined ? '' : ` — ${said}`}`;
  const group = element('g', { class: 'sequence-logo-position', 'data-position': String(column.position), role: 'img', 'aria-label': name, ...hoverAttrs(hover) });
  let y = at.base;
  for (const one of column.letters) {
    const height = one.bits * at.perBit;
    y -= height;
    const scale = `scale(${String((at.width * 0.9) / GLYPH.width)}, ${String(height / GLYPH.height)})`;
    group.append(element('text', { class: 'sequence-logo-letter', fill: spec.colors[one.letter] ?? OTHER, 'font-size': '100', 'font-family': 'monospace', 'font-weight': '700', 'text-anchor': 'middle', transform: `translate(${String(at.x + at.width / 2)}, ${String(y + height)}) ${scale}` }, one.letter));
  }
  if (hover.hovered > 0) group.append(element('rect', { class: 'sequence-logo-outline', x: String(at.x), y: String(y), width: String(at.width), height: String(at.base - y), fill: 'none', stroke: 'currentColor', 'stroke-dasharray': hover.hovered === hover.rows ? 'none' : '4 3' }));
  if (column.id !== undefined) {
    const id = column.id;
    group.addEventListener('pointerenter', () => draw.callbacks.hover([id]));
    group.addEventListener('pointerleave', () => draw.callbacks.hover(null));
  }
  const field = draw.encodings['x'];
  if (field !== undefined) {
    const select = () => draw.callbacks.emit({ rawValue: column.position, encoding: { kind: 'point', field } });
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.addEventListener('click', select);
    group.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) select();
    });
  }
  return group;
}

/** The logo's own guides, when the frame draws none: a bits axis on the left and each position under its slot. */
function guides(slots: readonly string[], step: number, plot: { readonly w: number; readonly h: number }, maxBits: number): SVGElement[] {
  const ticks = Array.from({ length: Math.floor(maxBits) + 1 }, (_, bits) => bits);
  return [
    element('line', { class: 'sequence-logo-axis', x1: String(PAD.l), x2: String(PAD.l), y1: String(PAD.t), y2: String(PAD.t + plot.h), stroke: 'currentColor' }),
    ...ticks.map((bits) => element('text', { class: 'sequence-logo-tick', x: String(PAD.l - 6), y: String(PAD.t + plot.h - (bits / maxBits) * plot.h), 'text-anchor': 'end', 'dominant-baseline': 'middle', 'font-size': '11' }, String(bits))),
    element('text', { class: 'sequence-logo-axis-label', transform: `translate(12, ${String(PAD.t + plot.h / 2)}) rotate(-90)`, 'text-anchor': 'middle', 'font-size': '11' }, 'bits'),
    ...slots.map((slot, i) => element('text', { class: 'sequence-logo-tick', x: String(PAD.l + (i + 0.5) * step), y: String(PAD.t + plot.h + 16), 'text-anchor': 'middle', 'font-size': '11' }, slot)),
  ];
}

/**
 * THE ADAPTER. Its spec, as a host names it beside the kind:
 * `{ kind: 'sequence-logo', alphabet: 'ACGT', frequenciesField?: 'frequencies', idField?: 'id', colors?: { A: '#…' } }`.
 * Each row is one position: `{ position: 3, frequencies: { A: 0.7, C: 0.1, G: 0.1, T: 0.1 }, id: 'p3' }`,
 * with the position column bound on `x`.
 */
export const sequenceLogo: LayerAdapter<LogoSpec> = {
  kind: SEQUENCE_LOGO_KIND,
  check(given) {
    const spec = given as unknown as Readonly<Record<string, unknown>>;
    const alphabet = lettersOf(spec['alphabet']);
    if (alphabet === undefined || alphabet.length < 2) return { refused: 'a sequence logo needs its alphabet: two or more single letters, such as "ACGT".' };
    const twice = alphabet.filter((letter, i) => alphabet.indexOf(letter) !== i);
    if (twice.length > 0) return { refused: `a sequence logo's alphabet names each letter once, and "${alphabet.join('')}" names ${[...new Set(twice)].join(', ')} twice.` };
    const colors = spec['colors'];
    if (colors !== undefined && (typeof colors !== 'object' || colors === null || Object.values(colors).some((color) => typeof color !== 'string'))) return { refused: 'a sequence logo\'s colors map a letter to a colour, such as { A: "#109648" }.' };
    const named = (key: string, fallback: string): string => (typeof spec[key] === 'string' && spec[key] !== '' ? (spec[key] as string) : fallback);
    return { spec: { alphabet, frequenciesField: named('frequenciesField', 'frequencies'), idField: named('idField', 'id'), colors: { ...NUCLEOTIDE_COLORS, ...(colors as Record<string, string> | undefined) } } };
  },
  facts: () => FACTS,
  describe: (spec, rows, encodings = {}) => logoWords(logoPlan(rows, encodings, spec), spec),
  mount(g, draw, spec, context) {
    const paint = (next: MarkDraw): void => {
      const plan = logoPlan(next.rows, next.encodings, spec);
      const slots = next.domain.categories ?? plan.columns.map((column) => String(column.position));
      const plot = { w: Math.max(0, next.width - PAD.l - PAD.r), h: Math.max(0, next.height - PAD.t - PAD.b) };
      const step = slots.length === 0 ? 0 : plot.w / slots.length;
      const columns = plan.columns.flatMap((column) => {
        const slot = slots.indexOf(String(column.position));
        if (!('letters' in column) || slot < 0) return [];
        return [columnNode(column, { x: PAD.l + slot * step, width: step, base: PAD.t + plot.h, perBit: plot.h / plan.maxBits }, spec, next)];
      });
      g.replaceChildren(...(next.axes === true ? guides(slots, step, plot, plan.maxBits) : []), ...columns);
      // the frame's band may leave a position out: said, never dropped
      const offBand = plan.columns.filter((column) => !slots.includes(String(column.position))).map((column) => `position ${String(column.position)} is not on the frame's band, so it is not drawn.`);
      context.report([...plan.warnings, ...offBand]);
    };
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};
