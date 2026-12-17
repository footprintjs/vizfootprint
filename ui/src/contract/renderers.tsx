/**
 * The FIRST-PARTY REFERENCE IMPLEMENTATIONS of the renderer contract (RP-1):
 * each of the nine charts (scatter · line · bar · map · table · histogram ·
 * heatmap · box plot · network), wrapped as a framework-agnostic
 * {@link Renderer} via one generic React bridge (`reactRenderer`) — and the
 * TENTH, which draws no chart of its own: `layeredRenderer`, the generic FRAME
 * (R6), which composes the 2D marks of a def's layer stack over one margin box
 * through `<VizFrame>`. Each 2D mark is ONE function here (`barMark`,
 * `lineMark`, …), used by its single-mark renderer and by the frame alike: two
 * spellings of "how a bar is drawn from rows" is the one that goes stale.
 *
 * They are proof, not assertion — the first eight pass the conformance kit
 * (`conformance.test.tsx`) end to end, the heatmap including the D30 cell arm.
 * The ninth, `networkRenderer`, is the first to declare `canLayer`, and it is
 * also the first whose every mark belongs to a LAYER rather than to the view:
 * it passes the kit's arms up to `commit-lands`, where the kit asks for a
 * view-level gesture a two-table node-link does not have. That stop is pinned,
 * explained and proven around in `conformance.test.tsx` — read it before
 * changing either side.
 *
 * What the bridge does — and deliberately does NOT do:
 *   - mount() creates a React root inside the host's element and answers the
 *     hello (protocol version, honest capabilities, transforms: [] — these
 *     renderers own NO aggregation; `rows` arrive host-prepared, so e.g. the
 *     bar renderer expects one row per category carrying its count).
 *   - update() renders synchronously (flushSync) so an imperative host sees
 *     the DOM settle before its next line — the contract has no async render
 *     acknowledgement on purpose. A REACT host pushing from inside its own
 *     render (an effect) has to defer the push by a microtask, or React warns
 *     that flushSync ran while it was rendering: `ui/gallery/frame.tsx` shows
 *     the one-line shape, and it is the price of the sync render, not a bug.
 *   - A table header sends `onArrange`. A selection gesture sends `emit`; an
 *     axis-label click → `reencodeRequest` (the HOST owns the picker — the
 *     charts' built-in EncodingPicker never opens in contract mode). None of
 *     the nine pans or zooms, and each says so where it counts
 *     (`canPanZoom: false` — a host-driven navigate lands a typed gap
 *     instead of silently recording nothing). The scatter, line, bar,
 *     histogram and table speak `hover` both ways (`RenderState.hover` drawn as an
 *     outline, the `hover` verb on pointer and focus — `../charts/hover`, the
 *     one owner); the other four do not yet, and no capability says either BY
 *     DESIGN: hover records nothing, so a host loses nothing by discovering
 *     the silence at runtime — see the note on `RendererCallbacks.hover` in types.ts.
 *   - Every capability here is a promise about the BOUND renderer, never
 *     about the chart underneath it (the capability-honesty law — types.ts
 *     header, worked example in this folder's README.md). Where a chart can
 *     do more by hand than the wrapper delivers, the flag stays false until
 *     the wrapper delivers it: that is why `barRenderer`'s `canHighlight` is
 *     computed from its options rather than written as a constant.
 *   - RenderState.theme (a `--vzf-*` token map) lands as CSS variables on the
 *     `.vzf` wrapper, so a themed host stays themed inside the mount.
 *   - `encodings` picks the fields: x/y (scatter, line), color (series),
 *     category (bar), region (map). Missing entries fall back to each chart's
 *     own documented defaults — through `boundField` (`../charts/binding.ts`),
 *     the ONE law for "which field does this channel encode", so a renderer
 *     cannot drift from the charts it wraps.
 */

export { twoScalesSentence } from './layers/twoScales.js';
export type { ScatterRendererOptions } from './pointMark.js';
export type { LineRendererOptions } from './lineMark.js';
export type { BarRendererOptions } from './barMark.js';
export type { HistogramRendererOptions } from './histogramMark.js';
export type { BoxPlotRendererOptions } from './boxPlotMark.js';
export type { LayeredLayerSpec } from './layers/spec.js';

export { type ReactRendererSpec, reactRenderer } from './render/react.js';
export { scatterRenderer, lineRenderer, barRenderer, histogramRenderer, boxPlotRenderer } from './render/marks.js';
export { type MapRendererOptions, mapRenderer } from './render/map.js';
export { type HeatmapRendererOptions, heatmapRenderer } from './render/heatmap.js';
export { type TableRendererOptions, tableRenderer } from './render/table.js';
export { NETWORK_NODE_CEILING, NETWORK_EDGE_CEILING, type NetworkRendererOptions } from './render/networkData.js';
export { networkRenderer } from './render/network.js';
export { type LayeredRendererOptions, layeredRenderer } from './render/layers.js';
