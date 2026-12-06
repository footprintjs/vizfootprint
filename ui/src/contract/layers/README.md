# `ui/src/contract/layers` — the layer port

A frame (`layeredRenderer`) draws a definition's stack of layers over one plot box. Each layer is drawn through an **adapter**: one object per mark kind that answers what the frame asks about that kind and draws the layer into the SVG `<g>` the frame gives it.

## Why

A scientific figure needs marks the library does not have: a note on the chart, a sequence logo, a field's own glyph. Before this port the frame's kinds were a closed list, and the frame asked about each one with a `kind === '…'` test scattered through `renderers.tsx`. Now the frame asks the adapter, so a consumer's layer is asked exactly what the library's own five are asked, and adding a kind means writing an adapter, not editing the frame.

The convention is Observable Plot's custom mark: a mark declares the channels it binds to the plot's scales, draws plain SVG, and is passed explicitly in the list a plot draws (`marks: [...]`), never registered. Here the declaration is `facts`, the drawing is `mount`, and the list is `adapters`.

## The port

```ts
interface LayerAdapter<Spec> {
  readonly kind: string;                                     // the definition's chartKind it draws
  check(spec): { spec: Spec } | { refused: string };          // its options; a refusal is a sentence
  facts(spec: Spec, rows): LayerFacts;                        // what the frame asks about the layer
  mount(g: SVGGElement, draw: MarkDraw, spec: Spec): { update(draw): void; unmount(): void };
  seriesKey?(spec: Spec, draw): FrameSeriesKey | undefined;   // names beside the plot (a line's legend)
}
```

- **Framework-free.** `mount` draws into the `<g>`, which spans the layer's box (its pad included) at one user unit per pixel. A consumer needs no React.
- **`facts` answers every per-kind question**: the channels its axes are bound on, whether its x is a band, a run or its column's, whether its y is a count, its margin, its capabilities and emission kinds, which edge of a two-scale frame it may take, the scales its drag can be drawn over, where it draws a zero guide, whether its default legend sits in its own box, and the sentences only its kind can say (a point on a band, a logarithmic y under a length, a box plot on a shared band). `facts` is asked with no rows when the frame states its capabilities at mount, so what a mark can do must not depend on its rows.
- **Passed explicitly.** `layeredRenderer({ layers, adapters })`; the default list is `defaultLayerAdapters` (line, bar, point, histogram, boxplot). The first adapter whose `kind` a spec names draws it. A kind no adapter in the list draws is refused in words.
- **Acts go through `draw.callbacks`**, the layer's own bundle, as for every mark: an adapter never writes the record.

## One bridge, both ways (`bridge.tsx`)

The library's five kinds keep their React marks (`barMark`, `lineMark`, …) behind one bridge, `reactLayer`. Its `mount` renders the mark into the `<g>` through a React root of its own, so they work through the port like any adapter. When a frame draws one of them it renders the mark inline instead, in the frame's own tree, so its markup is byte-identical to 4.10.0 (`markup.test.tsx` holds the fingerprints captured before the port). Any other adapter is mounted into its `<g>` once, updated with each draw, and unmounted with the frame.

## Example

A dot layer in plain DOM, beside the library's own kinds:

```ts
import { defaultLayerAdapters, layeredRenderer, type LayerAdapter } from 'vizfootprint-ui';

const dots: LayerAdapter<{ radius: number }> = {
  kind: 'dot',
  check: () => ({ spec: { radius: 3 } }),
  facts: () => ({
    channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: { l: 30, r: 10, t: 10, b: 30 },
    brush: false, point: true, highlight: false, emissionKinds: ['point'], ySide: 'either',
    brushScales: [], zeroGuideChannels: [], legendInBox: false, refusals: {},
  }),
  mount(g, draw, spec) {
    const paint = (d) => { /* one <circle> per d.rows entry, placed on d.domain.x and d.domain.y */ };
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};

layeredRenderer({ layers: { trend: { kind: 'line' }, samples: { kind: 'dot' } }, adapters: [...defaultLayerAdapters, dots] });
```

`custom.test.tsx` draws this fixture alone, beside a line, and through `buildDashboard` → store → `frameFor`.

## Not in this folder yet

The notes layer, grouped bars and overlaid histograms, the picture panel, and the public conformance check any adapter can run (with its accessible-name law) are later steps of the figure design. A spec for a consumer's own adapter is typed as the library's spec bag today: build it as a value (`const samples = { kind: 'dot', radius: 4 }`) and read its own keys in `check`.
