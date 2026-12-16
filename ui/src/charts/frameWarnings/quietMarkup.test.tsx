// @vitest-environment jsdom
/**
 * With nothing to say, a chart's markup is what 4.9.0 drew, byte for byte, whichever placement the host
 * chose: the view's warning box exists only while it has entries.
 *
 * | renderer                        | option absent              | `'badge'`                  |
 * |---------------------------------|----------------------------|----------------------------|
 * | scatter, line, bar, histogram, box plot (plain views) | 4.9.0's markup | 4.9.0's markup     |
 * | layered (a frame of one quiet layer) | 4.9.0's markup        | 4.9.0's markup             |
 *
 * The digests are SHA-256 of `innerHTML`, captured from 4.9.0 (commit 263745e) with this file's own
 * rows, options and size. A change to these charts' quiet markup must update them on purpose. The keyboard
 * brush edges a brushing chart draws since the keyboard path are removed before hashing (`withoutBrushEdges`);
 * a root that holds those controls is a `group`, not an `img` (an image's children are presentational), so the scatter's and the line's fingerprints were taken again; with that one attribute put back to `img` they are the earlier ones.
 * The window's keyboard control a scatter and a numeric line draw since a person's zoom is removed the same way (`withoutWindowKeys`).
 * So are the hooks that name a column (`data-vzf="axis-title"` and its `data-field`), drawn since a look at a whole column can be shown, and the drags a chart reads (`data-vzf-drag`), written since the page keeps the others (`withoutHooks`).
 */
import { createHash } from 'node:crypto';
import { withoutBrushEdges } from '../../primitives/brushEdges.coverage.helpers.js';
import { withoutWindowKeys } from '../window/windowKeys.coverage.helpers.js';
import { withoutHooks } from '../markupHooks.coverage.helpers.js';
import { expect, it, vi } from 'vitest';
import { barRenderer, boxPlotRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderRow } from '../../contract/types.js';

const RELEASED: Readonly<Record<string, string>> = {
  'scatter': '384b83d533104054c97314037c7a0efd1cdec5657f1b3066fad459ce22f8d754',
  'line': '967ed9513d388ec6ed877f33bae6c5269434f100367e21cd6ac30d2fd40ecd81',
  'bar': '54b3984ebf394a04b8fcf1ae159b1d70c6e8766fe8fbd5521294fc57e7f97723',
  'histogram': '0ae32315f36be22533516556448093a07615a21fd0ccea97e1e655133b6a8a87',
  'box plot': 'f217daadda375acbd940196a28693ce5864b2f218e2cf5e6d72a9fb0c12232da',
  'layered': '22e47ab7f542ec1f3f64ada08f797237957bd3f34c74227a06a7efea220fdfda',
};

/** Five plain views and one stack with nothing to say: small rows, no declared span. */
const QUIET: readonly { name: string; make: (o: object) => Renderer; rows: readonly RenderRow[]; encodings: Record<string, string>; layers?: boolean }[] = [
  { name: 'scatter', make: scatterRenderer, rows: [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 4 }], encodings: { x: 'x', y: 'y' } },
  { name: 'line', make: lineRenderer, rows: [{ x: 1, y: 2 }, { x: 3, y: 4 }], encodings: { x: 'x', y: 'y' } },
  { name: 'bar', make: barRenderer, rows: [{ category: 'A', count: 2 }, { category: 'B', count: 5 }], encodings: { category: 'category' } },
  { name: 'histogram', make: histogramRenderer, rows: [{ x0: 0, x1: 1, count: 2 }, { x0: 1, x1: 2, count: 5 }], encodings: { x: 'v' } },
  { name: 'box plot', make: boxPlotRenderer, rows: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [], count: 4 }], encodings: { x: 'category', y: 'y' } },
  { name: 'layered', make: (o) => layeredRenderer({ layers: { dots: { kind: 'point' } }, ...o }), rows: [{ id: 'a', x: 1, y: 2 }], encodings: { x: 'x', y: 'y' }, layers: true },
];

function quietMarkup(entry: (typeof QUIET)[number], options: object): string {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = entry.make(options).mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  handle.update({ rows: entry.rows, encodings: entry.encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 300, height: 200 },
    ...(entry.layers ? { layers: [{ layerId: 'dots', table: 't', rows: entry.rows, encodings: entry.encodings }] } : {}) });
  const html = withoutBrushEdges(withoutWindowKeys(withoutHooks(el)));
  handle.unmount();
  el.remove();
  return html;
}

it.each(QUIET.flatMap(entry => [{}, { warningPlacement: 'badge' }].map(options => ({ entry, options, name: entry.name, placement: JSON.stringify(options) }))))(
  'a quiet $name draws 4.9.0\'s markup ($placement)', ({ entry, options }) => {
    const html = quietMarkup(entry, options);
    expect(html).not.toMatch(/vzf-view|vzf-warning|vzf-frame-warnings/);
    expect(createHash('sha256').update(html).digest('hex')).toBe(RELEASED[entry.name]);
  });
