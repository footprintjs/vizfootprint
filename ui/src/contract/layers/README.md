# `ui/src/contract/layers` — the layer port

A frame (`layeredRenderer`) draws a definition's stack of layers over one plot box. Each layer is drawn through an **adapter**: one object per mark kind that answers what the frame asks about that kind and draws the layer into the SVG `<g>` the frame gives it.

## Why

A scientific figure needs marks the library does not have: a note on the chart, a sequence logo, a field's own glyph. Before this port the frame's kinds were a closed list, and the frame asked about each one with a `kind === '…'` test scattered through `renderers.tsx`. Now the frame asks the adapter, so a consumer's layer is asked exactly what the library's own five are asked, and adding a kind means writing an adapter, not editing the frame.

The convention is Observable Plot's custom mark: a mark declares the channels it binds to the plot's scales, draws plain SVG, and is passed explicitly in the list a plot draws (`marks: [...]`), never registered. Here the declaration is `facts`, the drawing is `mount`, and the list is `adapters`.

For vertical error bars from row fields, pass the [error-bar adapter](errorBars/README.md) alongside the stock adapters.

## How a frame decides what to draw

For a bar and a trend over the same months, declare the two marks through the public renderer. The frame must bind both horizontal channels to categories. A month added by either layer gets the same slot in both marks and in the guide.

```ts
import { layeredRenderer } from 'vizfootprint/ui';

const renderer = layeredRenderer({ layers: { bars: { kind: 'bar' }, trend: { kind: 'line' } } });
```

[The renderer](../renderers.tsx) handles mounting and drawing. The following modules decide which marks share a plot and which scales each receives.

1. [Framing](framed.ts) asks adapters for facts about the layers. [Channels](channels.ts) reads their bindings and the host's scale declarations.
2. [Layer checks](layerRefusal.ts) apply to single charts and to each member of a stack. [Stack checks](stackRefusal.ts) also catch incompatible combinations, such as a numeric run drawn over category slots. [Counts](counts.ts) handles count baselines and shared spans. [Two scales](twoScales.ts) assigns independent y axes and explains their different units to the reader.
3. [Axes](axes.ts) computes the common band order and labels. [Domains](domains.ts) passes the guide and each layer their bounds, transforms and zero guides. A layer receives only the scales it binds.

[Policy tests](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.0/ui/src/contract/layers/policy.test.ts) walk the two-layer example and its incompatible counterpart without mounting React. [Markup tests](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.0/ui/src/contract/layers/markup.test.tsx) compare the rendered results.

## The port

```ts
interface LayerAdapter<Spec> {
  readonly kind: string;                                     // the definition's chartKind it draws
  check(spec): { spec: Spec } | { refused: string };          // its options; a refusal is a sentence
  facts(spec: Spec, rows, encodings): LayerFacts;             // what the frame asks about the layer
  describe(spec: Spec, rows, encodings?): string;             // the layer in words: its mount's accessible name
  mount(g: SVGGElement, draw: MarkDraw, spec: Spec, context: LayerContext): LayerMount;
  seriesKey?(spec: Spec, draw): FrameSeriesKey | undefined;   // names beside the plot (a line's legend)
}
interface LayerContext {
  readonly includeValues?: boolean;
  report(warnings: readonly string[]): void;
}
interface LayerMount {
  update(draw: MarkDraw): void;
  unmount(): void;
  summary?(): LayerSummary;
}
```

- **Framework-free.** `mount` draws into the `<g>`, which spans the layer's box (its pad included) at one user unit per pixel. A consumer needs no React.
- **`facts` answers every per-kind question**: the channels its axes are bound on, whether its x is a band, a run or its column's, whether its y is a count, its margin, its capabilities and emission kinds, which edge of a two-scale frame it may take, the scales its drag can be drawn over, where it draws a zero guide, whether its default legend sits in its own box, whether it reads its x column's dates as text (`dateText`: the frame's date-order note), and the sentences only its kind can say (a point on a band, a logarithmic y under a length, a box plot on a shared band). `facts` is asked with no rows when the frame states its capabilities at mount, so what a mark can do must not depend on its rows.
- **Passed explicitly.** `layeredRenderer({ layers, adapters })`; the default list is `defaultLayerAdapters` (line, bar, point, histogram, boxplot). The first adapter whose `kind` a spec names draws it. A kind no adapter in the list draws is refused in words.
- **Acts go through `draw.callbacks`**, the layer's own bundle, as for every mark: an adapter never writes the record.

## Share a layer with the dashboard

Bind the renderer with `bindRenderer(renderer, element, { viewId, callbacks, dashboardContext })`.
To share a custom SVG layer, return a synchronous `summary()` from its mount.
Report the final drawing after placement, clipping and omissions.
The frame calls the function after a successful paint and publishes the result at
`layerAddress(viewId, layerId)`. Its kind is `custom`. A failed draw or unmount
removes the entry. A failed summary replaces the prior description with a generic
unavailable message and leaves the drawing alone.

The summary contains nonnegative integer counts `marks` and `omitted`. It can include
`partial: true` and up to 16 approved `details` with string, finite number or boolean
values. Keep keys and strings within 160 code units. The frame never infers values
from the accessible name. A dashboard with `includeValues: false` withholds all custom
details. Honor that setting when connecting any additional readers.

An assistant can receive just the description when the host lists this address in
`describeOnly`. Measurement and pointing require their own grant. The
[error-bar adapter](errorBars/README.md) shows both paths. On a source or
permission change, advance the data version or replace the scope even when the
summary happens to be identical.

For a point layer, pass `pointScreen: assistant.marks(layerAddress(viewId, layerId))`
in its layer spec. With `includeValues: false`, both point and error-bar layers
still draw but neither attaches a measurement reader.

## Laws the frame enforces now

On every adapter, the library's five included (`portLaws.test.tsx`):

1. **A failure stays in its layer.** A throw from `check`, `facts`, `describe`, `seriesKey`, `mount` or `update` replaces that layer alone with one sentence (`layer "r" is not drawn: the ring adapter's mount threw "boom".`), in its own box and in the frame's warning collection; the renderer's `mount()` and `update()` never throw for it, and every other layer still draws. A failed `update` unmounts the adapter; a throw from `unmount` is swallowed, since the layer is already gone. With no layer left to draw, the frame is refused in the first one's sentence. A layer that failed claims no capability. (A `check` that RETURNS a refusal, a layer with no spec, and a kind no adapter draws still refuse the whole frame, as before: those are the stack's own mistakes, not one layer's.)
2. **Warnings go through the collection.** A layer reports with `context.report(sentences)`; each call replaces the last, `[]` clears them. A library mark inside a frame reports through the collection's own context; mounted through the port with no React around it, its notes go to `context.report` and are never drawn inside its box.
3. **A layer in words.** `describe` is required; the frame names the layer's mount with it (`role="group"`, `aria-label`). An empty, blank or non-string answer refuses that layer. It is handed the layer's bindings too, so it can name what it draws by. The library's five draw inline, where their charts already carry their own names; their `describe` says their rows (`a line over 12 rows`, `3 bars`), and a bar or histogram bound on `group` its groups (`5 bars, grouped by year: 2023 and 2024`).
4. **Scale contributions.** What a layer places on an axis besides its rows (a note's coordinates) it declares in `facts.extent`, one `ExtentMark` per thing it draws by data value; the frame widens a shared number or date axis that declares no bounds to reach the marks it can draw (`extent.ts` · `widenedFrame`), so the layer is never clipped silently, as a Vega-Lite `datum` or an Observable Plot reference mark joins its scale. Only what is drawn widens: a mark is judged whole by the one owner of what a value can stand on (`placeable.ts` · `valueAt`, which the notes layer draws by), so a mark with a value its axis cannot place (a category off the band, a value outside the bounds, zero on a logarithm, below zero on a count, an unreadable date, an axis the layers do not share) moves no axis, on either side. Declared bounds are never widened, a band is never given a category, and what a stack refuses is judged before the widening. The channel `facts.channels` names for an axis is the one the layer binds for it. Only where the layer binds none of that axis's own channels (`x` or `category` on x, `y` on y) may it name one of them unbound, which leaves it without that axis (a line drawn with no x, a count whose y is its own). A channel it does not bind while it binds another for that axis (`category` named, `x` bound), or a name of its own, refuses that layer alone, so it can never take an axis away from the other layers. `facts` is handed the layer's bindings for this: the library's bar names `category`, or `x` where the layer binds that (`barMark.tsx` · `barSlotChannel`, which the bar also draws its slots from).

The frame never asks a kind's name for a decision: the y-target check reads `facts.countY`, the date-order note reads `facts.dateText`, so a consumer's adapter named `bar` or `line` gets none of their behaviour. (The definition door's own laws still name kinds: which kinds may own a y target, for one.)

## The conformance check (`conformance/`)

`checkLayerAdapter(adapter, cases)`, exported beside `runConformance`, draws an adapter through this frame on the cases its author gives and reports, per law, whether every case held it, in a sentence. It never throws for its inputs. It also checks what the frame alone cannot see: no act while drawing, during a reader's hover (every pointer, mouse and focus event of it) or as it unmounts, including acts deferred by a timer, an animation frame or a microtask it set, and acts it cannot tie to a phase (named as such); a throw from `unmount`, which the frame contains silently; warnings never on the console or in the picture; the same facts and capabilities with and without rows, and words and facts on the update too; every field of `facts` present and typed; an update that draws what a mount draws; and nothing left behind after unmount (no node, listener or running timer). Which laws it checks mechanically and which only in part is in [conformance/README.md](conformance/README.md). The library's five kinds and the notes layer pass it.

## One bridge, both ways (`bridge.tsx`)

The library's five kinds keep their React marks (`barMark`, `lineMark`, …) behind one bridge, `reactLayer`, which decides the path, and never creates or unmounts a React root while React is rendering:

- A frame drawing a bridged adapter renders its mark **inline**, in the frame's own tree, so its markup is byte-identical to 4.10.0 (`markup.test.tsx` holds the fingerprints captured before the port). The mark is found by the adapter's `mount` function, so `{ ...lineLayer, kind: 'myline' }` is drawn inline too.
- A bridged `mount` called by a React frame (a consumer's adapter that wraps it) renders through the frame's **portal** into the `<g>`.
- A bridged `mount` called with no React around it renders into the `<g>` through a **React root of its own**, synchronously, and reports its notes through `context.report`.

Any other adapter is mounted into its `<g>` in a layout effect, once, updated with each draw, and unmounted with the frame.

## Example

A dot layer in plain DOM, beside the library's own kinds:

```ts
import { defaultLayerAdapters, layeredRenderer, type LayerAdapter } from 'vizfootprint/ui';

const dots: LayerAdapter<{ radius: number }> = {
  kind: 'dot',
  check: () => ({ spec: { radius: 3 } }),
  facts: () => ({
    channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: { l: 30, r: 10, t: 10, b: 30 },
    brush: false, point: true, highlight: false, emissionKinds: ['point'], ySide: 'either',
    brushScales: [], zeroGuideChannels: [], legendInBox: false, dateText: false, refusals: {},
  }),
  describe: (_spec, rows) => `${rows.length} dots`,
  mount(g, draw, spec, context) {
    const paint = (d) => {
      /* one <circle> per d.rows entry, placed on d.domain.x and d.domain.y */
      // a warning goes to the frame's list, never into the picture; [] clears it
      const hidden = d.rows.filter((row) => typeof row.y !== 'number').length;
      context.report(hidden > 0 ? [`${hidden} dots have no number for y and are not drawn.`] : []);
    };
    paint(draw);
    return { update: paint, unmount: () => g.replaceChildren() };
  },
};

layeredRenderer({ layers: { trend: { kind: 'line' }, samples: { kind: 'dot' } }, adapters: [...defaultLayerAdapters, dots] });
```

`custom.test.tsx` draws this fixture alone, beside a line, and through `buildDashboard` → store → `frameFor`; `portLaws.test.tsx` holds a case for each law above.

## Notes, the first adapter beyond the five

A view's declared notes (a text, an arrow, a region, in data coordinates) arrive on the render state (`RenderState.notes`, protocol 2.1, as the overview serves them) and are drawn by `notesLayer`, a framework-free adapter on this port, above every data layer. The frame adds it itself, so it is not in `defaultLayerAdapters`. A note an axis cannot place is a warning naming the note, never drawn, and moves no axis. See [notes/README.md](notes/README.md).

## Grouped bars and overlaid histograms

A bar or histogram layer that binds `group` draws one mark per group, through the same adapters: the bar side by side in each band (Vega-Lite's `xOffset`), the histogram as one outline step per group on shared edges (Observable Plot's `rectY` + `binX` with `stroke`). Nothing about the frame changes: the adapters' facts are the same, the frame asks no kind's name, and the groups reach it only through two hooks every adapter has. `describe` names them, and `seriesKey` hands the frame their key (each group's name and ink, and, for an outline, its dash), which the frame draws beside the plot, so the mark draws none in its own box. Both read the same plan the chart draws by (`charts/groups/plan.ts`), so the words, the key and the marks name the same groups in the same order. The frame hands every grouped layer one order of the groups (`ChartDomain.groups`: its fold of the `group` channel, a list whatever the column's type, then the layers' other groups, sorted), so one group is one sub-slot and one hue on every layer. A grouped layer's key is the frame's (`FrameSeriesKey.heading`): drawn once, under the grouped column, however many layers hand it. Layers whose groups disagree (values that print alike across layers, or different group columns) refuse the frame in words. The rules (order, `MAX_GROUPS`, the words) live in [`../../charts/groups`](../../charts/groups/README.md).

```ts
layeredRenderer({ layers: { sales: { kind: 'bar' } } });
// a layer { rows: [{ region: 'East', year: '2024', count: 12 }, …], encodings: { category: 'region', y: 'count', group: 'year' } }
// draws East's 2023 and 2024 bars side by side, and the frame's key names 2023 and 2024
```

## Not in this folder yet

The picture panel's frame form is a later step of the figure design. A spec for a consumer's own adapter is typed as the library's spec bag today: build it as a value (`const samples = { kind: 'dot', radius: 4 }`) and read its own keys in `check`.
