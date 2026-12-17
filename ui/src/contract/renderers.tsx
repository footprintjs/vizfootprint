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

import { numericScale, TextScale } from '../theme/TextScale.js';
import { TOKEN_VARS } from '../theme/tokens.js';
import { mountContexts, storeFor } from '../chartContext/store.js';
import { LayerIdentity, Registry } from '../chartContext/useChartDescription.js';
import { placedEdge, placedNode } from '../charts/positions/network.js';
import { tableSortProps } from './arrangement/tableSort.js';
import { useState, type JSX, type CSSProperties } from 'react';
import { paintReceiptRef } from './paintReceipt.js';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { RENDERER_PROTOCOL_VERSION, type HostHandshake, type Renderer, type RendererCapabilities, type RenderEncodings, type RenderLayer, type RenderRow, type RenderState, type TitledColumn } from './types.js';
import { frameDomains, type ResolvedChannel } from 'vizfootprint/def';
import { boundField } from '../charts/binding.js';
import type { MarkDraw } from './markDraw.js';
import { cellOf, num, edge } from './rowValues.js';
import { barMark, type BarRendererOptions } from './barMark.js';
import { pointEmissionKinds, pointMark, type ScatterRendererOptions } from './pointMark.js';
import { lineMark, type LineRendererOptions } from './lineMark.js';
import { boxPlotMark, type BoxPlotRendererOptions } from './boxPlotMark.js';
import { GROUP_CHANNEL, groupFieldOf } from '../charts/groups/groups.js';
import type { LayeredLayerSpec } from './layers/spec.js';
import type { LayerAdapter } from './layers/types.js';
import { FailedLayer, layerElement } from './layers/bridge.js';
import { attempt } from './layers/failure.js';
import { frameLayers, type FailedLayer as UnframedLayer, type FramedLayer } from './layers/framed.js';
import { widenedFrame } from './layers/extent.js';
import { framedNotes, notesChecker, notesOverlay } from './layers/notes/frame.js';
import { frameCapabilities, layerNamer } from './layers/named.js';
import { defaultLayerAdapters } from './layers/defaults.js';
import { barLayer } from './layers/bar.js';
import { boxPlotLayer } from './layers/boxplot.js';
import { histogramLayer } from './layers/histogram.js';
import { lineLayer } from './layers/line.js';
import { pointLayer } from './layers/point.js';
import { histogramMark, type HistogramRendererOptions } from './histogramMark.js';
import { namedField } from '../charts/share/index.js';
import { frameDateOrderNotes } from '../dateOrder/index.js';
import { stackSpan } from '../frameSpan/index.js';
import { numberText } from '../primitives/amount.js';
import type { ChartDomain } from '../primitives/scales.js';
import { missingPosition } from '../charts/positions/missing.js';
import { slotName } from '../primitives/slotValues.js';
import { ViewWarnings } from '../charts/frameWarnings/WarningList.js';
import type { WarningPlacement, WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import { VizFrame, framePlotBox, type VizFrameLayer } from '../charts/VizFrame.js';
import { VizMap, type GeoFeatureCollection, type VizMapProps } from '../charts/VizMap.js';
import { VizTable, type TableRow } from '../charts/VizTable.js';
import { hoverPort } from '../charts/hover/index.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizNetwork, type NetworkEdge, type NetworkNode, type NetworkWalkQuestion, type VizNetworkProps } from '../charts/VizNetwork.js';
import { stackRefusal } from './layers/stackRefusal.js';
import { layerRefusal } from './layers/layerRefusal.js';
import { AXES, frameGuide, boundFold } from './layers/channels.js';
import { ownY, frameWords } from './layers/twoScales.js';
import { fullBandOrder, frameAxisOf, frameAxes, sharedAxes } from './layers/axes.js';
import { frameChartDomain, layerDomain, groupDomain } from './layers/domains.js';

export { twoScalesSentence } from './layers/twoScales.js';

/** The bridge spec: declared capabilities + a pure state→element function. */
export interface ReactRendererSpec {
  readonly capabilities: RendererCapabilities;
  render(state: RenderState, handshake: HostHandshake): JSX.Element;
}

/**
 * Wrap a React element function as a contract {@link Renderer}. Any React
 * chart can join the protocol through this one bridge; the ten first-party
 * factories below are its reference uses.
 */
export function reactRenderer(spec: ReactRendererSpec): Renderer {
  return {
    mount(el, handshake) {
      const root = createRoot(el as HTMLElement);
      const context = mountContexts.get(handshake);
      const registry = context ? storeFor(context) : null;
      return {
        hello: {
          protocolVersion: RENDERER_PROTOCOL_VERSION,
          capabilities: spec.capabilities,
          transforms: [], // the host owns all aggregation/decimation — declared, not implied
        },
        update(state) {
          // synchronous render: the host's next line sees the settled DOM
          flushSync(() => {
            root.render(
              <div ref={paintReceiptRef(el)} className="vzf" style={state.theme as CSSProperties}>
                <TextScale.Provider value={numericScale(state.theme[TOKEN_VARS.typography.scale], 1)}>
                  <Registry.Provider value={registry}>{spec.render(state, handshake)}</Registry.Provider>
                </TextScale.Provider>
              </div>,
            );
          });
        },
        unmount() {
          root.unmount();
        },
      };
    },
  };
}

/** The ids hovered only in part (protocol 2.2), when the host pushed any — absent otherwise, so a 2.1 host's draw is unchanged. */
function partlyOf(state: RenderState): { readonly hoverPartly?: readonly string[] } {
  return state.hoverPartly === undefined || state.hoverPartly === null ? {} : { hoverPartly: state.hoverPartly };
}

/** A whole view as one mark's material: its rows, its voice, its own guide, and the scales it was declared (`{}` = its own extents). */
function viewDraw(state: RenderState, handshake: HostHandshake, domain: ChartDomain): MarkDraw {
  return {
    viewId: handshake.viewId,
    rows: state.rows,
    encodings: state.encodings,
    selection: state.selection,
    hover: state.hover,
    ...partlyOf(state),
    width: state.size.width,
    height: state.size.height,
    callbacks: handshake.callbacks,
    domain,
    axes: true,
    frame: state.frame,
    ...labelsOf(state.fieldLabels),
    ...(state.window === undefined ? {} : { window: state.window }),
    ...(state.windowNote === undefined ? {} : { windowNote: state.windowNote }),
  };
}

/** The declared words for the drawn fields (protocol 2.3), when the host pushed any — absent otherwise, so a 2.2 host's draw is unchanged. */
function labelsOf(fieldLabels: readonly TitledColumn[] | undefined): { readonly fieldLabels?: readonly TitledColumn[] } {
  return fieldLabels === undefined ? {} : { fieldLabels };
}

/**
 * A VIEW DRAWN ALONE IS A STACK OF ONE, wherever its definition said anything
 * about an axis.
 *
 * A view with no layers may declare things about an axis: the curve it is
 * drawn on, a line at zero, what the quantity can be, that the axis reaches
 * zero, which rows it is measured over. The host folds them onto
 * `RenderState.frame`, per channel. This door used to hand every plain view
 * `{}`, so a view that declared any of them was drawn exactly as one that
 * declared nothing, and nothing said so. A stack of layers always honoured
 * them.
 *
 * ONE RULE, not a second copy of the stack's: the view is described as the one
 * layer it is and asked the stack's own questions ({@link layerDomain} for the
 * scales, {@link layerRefusal} for what its mark cannot honour: every refusal
 * that judges a layer by itself, in one list both doors run). So a declaration
 * means the same thing on a plain view and on a stack, and a new axis setting
 * or a new per-layer refusal reaches both or neither.
 *
 * WHAT IT COSTS, on purpose: an axis the definition declared something about
 * is drawn on the span the fold gives it, as a layer's is, and that span has
 * no empty margin at its ends. A chart on its own extent leaves one. A
 * declared axis is drawn as declared.
 *
 * PER AXIS, and only where declared: a channel this mark binds to x or y with
 * an entry on the frame. A view that declared nothing gets `{}` and is the
 * chart it always was; one that declared only its y keeps its own x.
 *
 * The stack's other refusals judge one layer against another (a band under a
 * run, two bands, two scales, a count beside a line) or a layer's place in a
 * shared box (a split line with its default legend), and a view alone has neither.
 */
function plainView(state: RenderState, handshake: HostHandshake, adapter: LayerAdapter<LayeredLayerSpec>, mark: (draw: MarkDraw) => JSX.Element, placement?: WarningPlacement): JSX.Element {
  // the view as the one layer it is, asked the stack's questions through its kind's adapter. Its table is
  // not known at this door and no question asked here reads it.
  const spec = { kind: adapter.kind };
  const self: FramedLayer = { layer: { layerId: handshake.viewId, table: '', rows: state.rows, encodings: state.encodings }, kind: adapter.kind, spec, adapter, facts: adapter.facts(spec, state.rows, state.encodings), description: adapter.describe(spec, state.rows, state.encodings) };
  // the view's warnings go to the one collection, like a frame's: never drawn over its plot or axes. A list
  // takes its room from the chart's height, so the view stays inside the size its host gave it
  const collected = (domain: ChartDomain): JSX.Element => (
    <ViewWarnings viewId={handshake.viewId} width={state.size.width} height={state.size.height} placement={placement}
      plot={framePlotBox(self.facts.pad, state.size.width, state.size.height)}>
      {(height) => mark(viewDraw(height === state.size.height ? state : { ...state, size: { ...state.size, height } }, handshake, domain))}
    </ViewWarnings>
  );
  const declared = AXES.some((axis) => state.encodings[self.facts.channels[axis]] !== undefined && state.frame?.[self.facts.channels[axis]] !== undefined);
  // a view bound on `group` with the group channel folded takes the frame's order of its groups, axes declared or not
  if (!declared) return collected(groupFieldOf(state.encodings) !== undefined && state.frame?.[GROUP_CHANNEL] !== undefined ? { groups: groupDomain([self], state.frame) } : {});
  const named = (): string => `view "${handshake.viewId}"`;
  const boundY = state.encodings.y === undefined ? undefined : state.frame?.y;
  const refused = layerRefusal([self], state.frame, boundY, named, '');
  if (refused !== null) return frameRefusal(refused);
  // nothing else draws this view's axes, so it is asked for all of its own furniture
  const domain = layerDomain(self, [self], state.frame, fullBandOrder([self], state.frame), { x: false, y: false });
  return collected(boundY?.target === undefined ? domain : { ...domain, yTarget: boundY.target });
}

// ── scatter ────────────────────────────────────────────────────────────────────

export type { ScatterRendererOptions } from './pointMark.js';

/**
 * Interval brush on the configured axis · dims under the non-self clauses · axis re-encode requests · a legend
 * that counts each colour group, pressed to select one where `selectGroups` asks.
 *
 * `point` IS DECLARED FOR THE MOUNT, NOT FOR A STATE (law 13, the line's precedent below): the hello is fixed
 * at mount, before any state, and the handshake carries no encodings, so the mount cannot know whether a
 * colour field will be bound. With `selectGroups` it declares the `point` a state with a bound `color`
 * delivers (a re-encode may bind one later); a state with none draws no legend and lands no `point`, and
 * `runConformance`'s `stateKinds` is where a plan says so.
 */
export function scatterRenderer(options: ScatterRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: true,
      // a legend press selects a group, where the host asked for it (`selectGroups`)
      canPointSelect: options.selectGroups === true,
      canHighlight: true,
      canReencode: true,
      canPanZoom: true, // a window on x and y (`../charts/window`)
      emissionKinds: pointEmissionKinds(options.brushAxis, options.selectGroups, options.nearby?.field),
    },
    render(state, handshake) {
      return plainView(state, handshake, pointLayer, (draw) => pointMark(draw, options), options.warningPlacement);
    },
  });
}

// ── line ───────────────────────────────────────────────────────────────────────

export type { LineRendererOptions } from './lineMark.js';

/**
 * Time brush on x · axis re-encode requests. The HOST passes rows already
 * crossfiltered (and decimated if it chooses); with one row per (date,
 * series) the chart's per-date mean is the identity — it never re-aggregates
 * host-prepared data.
 *
 * THREE KINDS, TWO GESTURES (law 13, and the reachability law after it): band
 * versus run is a property of the x COLUMN and the hello is fixed at MOUNT,
 * before any state — so a line honestly declares ALL of the `interval` its
 * drag lands over a run of DATES (as ISO strings) or a run of NUMBERS (as
 * numbers — one kind, each arm addressing its own axis), the `match` the same
 * drag lands over a band of categories (`VizLine`'s band brush, `slotsCovered`), and the `point` its
 * TAP lands on a band, which is how a 5px slot is reachable with one click
 * (`VizLine` · `tapSlot`, the bar's own `clickEmission`). `canPointSelect` says
 * the same thing about the same mount, and for the same reason it cannot be
 * per-state: a band state delivers it and a run state does not. Which kinds a
 * given state delivers is the state's answer, and `runConformance`'s
 * `declared-delivered` step is where a plan says which ones its state can.
 */
export function lineRenderer(options: LineRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: true,
      canPointSelect: true, // on a BAND: a tap selects the slot under the pointer (the reachability law)
      canHighlight: options.selectSeries === true,
      canReencode: true,
      canPanZoom: { x: true }, // a window on x only: the value axis keeps its span (`../charts/window`)
      emissionKinds: ['interval', 'match', 'point'],
    },
    render(state, handshake) {
      return plainView(state, handshake, lineLayer, (draw) => lineMark(draw, options), options.warningPlacement);
    },
  });
}

// ── bar ────────────────────────────────────────────────────────────────────────

export type { BarRendererOptions } from './barMark.js';

/**
 * Point select on the category · axis re-encode requests · the highlighted
 * part of each bar when the host names its field. Rows arrive
 * host-AGGREGATED: one row per category, its count on `countField` (and its
 * highlighted count on `highlightCountField`, while a highlight is live) — the
 * chart never counts (the transform-ownership rule).
 *
 * `canHighlight` is COMPUTED, not asserted: this chart has no rows on screen
 * to dim, so the only highlight it can draw is the part the host aggregated
 * for it. It is decided from the OPTIONS, before any row exists: true exactly
 * when `highlightCountField` names a field (`namedField`, the one reading the
 * mark uses too), so the flag and the drawing cannot disagree about the name.
 */
export function barRenderer(options: BarRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: namedField(options.highlightCountField) !== undefined,
      canReencode: true,
      canPanZoom: false,
      emissionKinds: ['point', 'match'], // SET-1: shift-click adds to the view's own set
    },
    render(state, handshake) {
      return plainView(state, handshake, barLayer, (draw) => barMark(draw, options), options.warningPlacement);
    },
  });
}

// ── map ────────────────────────────────────────────────────────────────────────

export interface MapRendererOptions {
  /** The GeoJSON FeatureCollection the choropleth draws — geometry is host data, not chart data. */
  readonly geo: GeoFeatureCollection;
  readonly coordinates?: VizMapProps['coordinates'];
  readonly valueKind?: VizMapProps['valueKind'];
  readonly recordRef?: VizMapProps['recordRef'];
  readonly locate?: VizMapProps['locate'];
  /** Explicit local measurement grant. Withheld by a dashboard requesting descriptions only. */
  readonly screen?: VizMapProps['screen'];
  /** The feature property carrying the region name. Default `'name'`. */
  readonly nameProperty?: string;
  /** The row field carrying the HOST-aggregated per-region value. Default `'value'`. */
  readonly valueField?: string;
  /** The unit word for tooltips/legend. Default `'rows'`. */
  readonly valueLabel?: string;
}

/**
 * Point select on a region (click-again clears). Rows arrive host-AGGREGATED:
 * one row per region, its value on `valueField`. No re-encode affordance and
 * no pan/zoom — the capabilities say so honestly.
 */
export function mapRenderer(options: MapRendererOptions): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: false,
      canReencode: false,
      canPanZoom: false,
      emissionKinds: ['point', 'match'], // SET-1: shift-click adds to the view's own set
    },
    render(state, handshake) {
      const context = mountContexts.get(handshake);
      const regionField = boundField(state.encodings, 'region', 'region');
      const valueField = options.valueField ?? 'value';
      const data = state.rows.map((r) => {
        const key = cellOf(r, regionField);
        return { region: missingPosition(key) ? '' : String(key), value: num(cellOf(r, valueField)) };
      });
      return (
        <VizMap
          viewId={handshake.viewId}
          geo={options.geo}
          coordinates={options.coordinates}
          valueKind={options.valueKind}
          recordRef={options.recordRef}
          locate={options.locate}
          screen={context && storeFor(context).options.includeValues === false ? undefined : options.screen}
          regionField={regionField}
          nameProperty={options.nameProperty}
          data={data}
          valueLabel={options.valueLabel}
          selection={state.selection}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
        />
      );
    },
  });
}

// ── histogram ──────────────────────────────────────────────────────────────────

export type { HistogramRendererOptions } from './histogramMark.js';

/**
 * A ROW-LABEL CELL as the y side of a cell clause can carry it — `CellSide`'s
 * point arm (`vizfootprint/data`), which is a scalar. Anything else offers
 * no typed clause value. A present non-scalar keeps its existing display label.
 */
function rowCell(v: unknown): number | string | boolean | undefined {
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
  return v == null ? undefined : slotName(v);
}

/**
 * Bucket-snapping interval brush on x (a bar click = that bucket's interval;
 * click-again clears) · axis re-encode requests · the highlighted part of each
 * bucket when the host names its field. Rows arrive host-BINNED: one row per
 * bucket carrying its edges and count (`src/data`'s
 * `equalWidthBins`/`recountBins` shape) — the chart never bins or counts
 * (the transform-ownership rule). `canHighlight` is the bar's law: true exactly
 * when `highlightCountField` names a field, decided from the options.
 */
export function histogramRenderer(options: HistogramRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: true,
      canPointSelect: false,
      canHighlight: namedField(options.highlightCountField) !== undefined,
      canReencode: true,
      canPanZoom: false,
      emissionKinds: ['interval'],
    },
    render(state, handshake) {
      return plainView(state, handshake, histogramLayer, (draw) => histogramMark(draw, options), options.warningPlacement);
    },
  });
}

// ── heatmap ────────────────────────────────────────────────────────────────────

export interface HeatmapRendererOptions {
  /** The row field carrying the HOST-computed lower x edge. Default `'x0'`. */
  readonly x0Field?: string;
  /** The row field carrying the HOST-computed upper x edge. Default `'x1'`. */
  readonly x1Field?: string;
  /** The row field carrying the category row label. Default `'y'`. */
  readonly yRowField?: string;
  /** The row field carrying the HOST-computed cell count. Default `'count'`. */
  readonly countField?: string;
  /** The unit word for tooltips/legend. Default `'rows'`. */
  readonly countLabel?: string;
}

/**
 * The D30 CELL renderer (protocol 1.1): one cell click emits the compound
 * two-field emission — `emissionKinds: ['cell']`, honestly the ONLY kind it
 * produces. Rows arrive host-BINNED 2-D: one row per cell carrying its x
 * edges, category row, and count — the chart never bins or counts (the
 * transform-ownership rule, one dimension up from the histogram). Both axis
 * labels ask the host to re-encode.
 */
export function heatmapRenderer(options: HeatmapRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: false,
      canHighlight: false,
      canReencode: true,
      canPanZoom: false,
      emissionKinds: ['cell'],
    },
    render(state, handshake) {
      const xField = boundField(state.encodings, 'x', 'value');
      const yField = boundField(state.encodings, 'y', 'category');
      const x0Field = options.x0Field ?? 'x0';
      const x1Field = options.x1Field ?? 'x1';
      const yRowField = options.yRowField ?? 'y';
      const countField = options.countField ?? 'count';
      const data = state.rows.map((r) => ({
        x0: edge(cellOf(r, x0Field)),
        x1: edge(cellOf(r, x1Field)),
        y: slotName(cellOf(r, yRowField)),
        // the y side of a cell clause is a BAND, so the row's own cell rides beside the label it is
        // drawn under (`HeatmapCellDatum.yCell` — the `BarDatum.cell` law; the x side never needed one
        // because bucket EDGES already travel as the numbers or ISO strings they are)
        yCell: rowCell(cellOf(r, yRowField)),
        count: num(cellOf(r, countField)),
      }));
      return (
        <VizHeatmap
          viewId={handshake.viewId}
          data={data}
          xField={xField}
          yField={yField}
          countLabel={options.countLabel}
          {...labelsOf(state.fieldLabels)}
          selection={state.selection}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
          onReencodeRequest={handshake.callbacks.reencodeRequest}
        />
      );
    },
  });
}

// ── box plot ───────────────────────────────────────────────────────────────────

export type { BoxPlotRendererOptions } from './boxPlotMark.js';

/**
 * Point select on the category (click-again clears) · axis re-encode
 * requests on BOTH channels. Rows arrive host-SUMMARIZED: one row per
 * category carrying its box-plot statistics (`src/data`'s `boxSummary` is
 * the canonical host helper) — the chart never computes a quantile (the
 * transform-ownership rule, one tier up from counting/binning).
 */
export function boxPlotRenderer(options: BoxPlotRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: false,
      canReencode: true,
      canPanZoom: false,
      emissionKinds: ['point'],
    },
    render(state, handshake) {
      return plainView(state, handshake, boxPlotLayer, (draw) => boxPlotMark(draw, options), options.warningPlacement);
    },
  });
}

// ── table ──────────────────────────────────────────────────────────────────────

export interface TableRendererOptions {
  /** Which fields to render, in order — the host knows its data shape. */
  readonly columns: readonly string[];
  /** The field a row click selects by. Default `'id'`. */
  readonly idField?: string;
  /** Optional column header overrides (field → display label). */
  readonly labels?: Readonly<Record<string, string>>;
}

/** Row gestures select by ID. Header gestures request a view layout change. */
export function tableRenderer(options: TableRendererOptions): Renderer {
  return reactRenderer({
    capabilities: {
      canArrange: true,
      canBrush: false,
      canPointSelect: true,
      canHighlight: true,
      canReencode: false,
      canPanZoom: false,
      emissionKinds: ['point', 'match'], // SET-1: shift-click adds to the view's own set
    },
    render(state, handshake) {
      return (
        <VizTable
          viewId={handshake.viewId}
          data={state.rows as readonly TableRow[]}
          {...tableSortProps(state.arrangement, handshake.callbacks.onArrange, state)}
          settledSortRequests={state.settledSortRequests}
          columns={options.columns}
          idField={options.idField}
          labels={options.labels}
          selection={state.selection}
          // the shared hover, both ways (`../charts/hover`): a row reads its id off `idField`, as a point does
          hover={hoverPort(state.hover, handshake.callbacks.hover, state.hoverPartly)}
          width={state.size.width}
          height={state.size.height}
          onEmit={handshake.callbacks.emit}
        />
      );
    },
  });
}

// ── network (protocol 1.2 — the first first-party renderer that layers) ────────

/**
 * How many nodes ONE SVG frame draws before this renderer refuses to draw it.
 * A ceiling, not a capability: capabilities are booleans about BEHAVIOUR, and
 * "how many circles one DOM carries" is a size judgement about this medium.
 * The chart underneath knows nothing about it and would happily draw 20,000.
 */
export const NETWORK_NODE_CEILING = 1000;

/**
 * How many LINKS the same frame draws — the other half of the same judgement,
 * and the half that usually bites first: edges grow as n² in a co-occurrence
 * graph, and each one is a `<line>` plus a `<title>` exactly as each node is a
 * `<circle>` plus a `<title>`. Four times the node ceiling: past four links per
 * node at 1000 nodes the picture is ink rather than structure, which is the
 * same size the matrix reading is offered for.
 */
export const NETWORK_EDGE_CEILING = 4000;

export interface NetworkRendererOptions {
  /** The nodes layer's key column, when its layer binds no `key` channel. Default `'id'`. */
  readonly keyField?: string;
}

/** The four endpoint-position channels an EDGE layer binds — `bringOver`'s columns, named by the `network` requirement row. */
const ENDPOINT_CHANNELS = ['sourceX', 'sourceY', 'targetX', 'targetY'] as const;

/** The four endpoint fields, NAMED — no positional tuple, so a reorder of `ENDPOINT_CHANNELS` cannot swap a link's geometry. */
interface EndpointFields {
  readonly sx: string;
  readonly sy: string;
  readonly tx: string;
  readonly ty: string;
}

/**
 * The four endpoint fields this layer binds — or null when it binds fewer,
 * which is how the renderer tells the EDGE layer from the nodes one.
 *
 * WHY the channels and not the chart kind: a `RenderLayer` carries no chartKind —
 * a renderer receives a layer's table, rows and ENCODINGS, and the encodings are
 * where the endpoints were named (src/encoding/requirements.ts, the `network`
 * row's optional channels). A layer binding three of the four cannot be drawn as
 * links, so it draws none — no half-links, no guessing.
 */
function endpointFieldsOf(layer: RenderLayer): EndpointFields | null {
  const [sx, sy, tx, ty] = ENDPOINT_CHANNELS.map((channel) => layer.encodings[channel]);
  if (sx === undefined || sy === undefined || tx === undefined || ty === undefined) return null;
  return { sx, sy, tx, ty };
}

/**
 * Does this layer carry ANY endpoint column? A layer that does is an edge table
 * by construction, and is therefore never the NODES layer — which is the law
 * the partition is written in. Choosing the nodes layer by exclusion instead
 * ("whatever is not the one edge layer") makes a layer binding three of four,
 * or a SECOND edge layer of a multiplex graph, draw its own rows as the node
 * circles and drop the real node table in silence.
 */
function bindsEndpoint(layer: RenderLayer): boolean {
  return ENDPOINT_CHANNELS.some((channel) => layer.encodings[channel] !== undefined);
}

/** The edge layer and the fields it binds, found in ONE pass so the four never have to be recovered with a `!`. */
function edgeLayerOf(layers: readonly RenderLayer[]): { readonly layer: RenderLayer; readonly endpoints: EndpointFields } | null {
  for (const layer of layers) {
    const endpoints = endpointFieldsOf(layer);
    if (endpoints !== null) return { layer, endpoints };
  }
  return null;
}

/** The nodes of one layer's rows, positioned by the columns the layout act wrote. */
function nodesOf(rows: readonly RenderRow[], encodings: RenderEncodings, keyField: string): NetworkNode[] {
  const xField = boundField(encodings, 'x', 'x');
  const yField = boundField(encodings, 'y', 'y');
  const colorField = encodings['color'];
  return rows.map((row) => ({
    id: String(cellOf(row, keyField)),
    x: num(cellOf(row, xField)),
    y: num(cellOf(row, yField)),
    ...(colorField === undefined ? {} : { category: String(cellOf(row, colorField)) }),
    row,
  }));
}

/**
 * The edges layer's endpoint IDENTITY columns — what each link NAMES, as
 * against the four position columns it is drawn by. One spelling, because two
 * readers ask for them now: the links (whose ends these are) and the walk
 * (whose seed is judged against one of them).
 */
function endpointKeysOf(layer: RenderLayer): readonly [string, string] {
  return [boundField(layer.encodings, 'source', 'source'), boundField(layer.encodings, 'target', 'target')];
}

/**
 * The edges of the endpoint layer's rows — both ends already carried over by
 * `bringOver`, and a row missing either end is an absence rather than a link.
 * Each link keeps its SOURCE row, the way `nodesOf` keeps a node's: it is what
 * the edges layer's own fold judges (protocol 1.8, `VizNetwork.edgeSelection`).
 */
function edgesOf(layer: RenderLayer, endpoints: EndpointFields): NetworkEdge[] {
  const [sourceField, targetField] = endpointKeysOf(layer);
  const edges: NetworkEdge[] = [];
  for (const row of layer.rows) {
    const sx = num(cellOf(row, endpoints.sx));
    const sy = num(cellOf(row, endpoints.sy));
    const tx = num(cellOf(row, endpoints.tx));
    const ty = num(cellOf(row, endpoints.ty));
    edges.push({ source: String(cellOf(row, sourceField)), target: String(cellOf(row, targetField)), sx, sy, tx, ty, row });
  }
  return edges;
}

/**
 * THE SUBSTRATE A NODE-LINK IS DRAWN ON — the union of every node position and
 * every edge endpoint, folded by the LIBRARY.
 *
 * WHY `frameDomains` and not an extent here: a union over layers is the frame's
 * fold, and it has one owner (`vizfootprint/def`). This renderer used to hold a
 * second copy of it, which is how an axis and its marks come to disagree.
 *
 * The HOST's fold wins when it pushed one (protocol 1.5) — it read the whole
 * table, not just the rows on screen, so a filter elsewhere leaves the layout
 * where it was. It is taken only when it carries BOTH axes as shared
 * quantitative domains: half a fold from the host and half from here would put
 * one px-per-unit substrate on two different reads. And per axis it is the
 * UNION of every channel that axis is bound on — a node's own `x` and both of
 * the edge layer's endpoint channels — because a host folds per CHANNEL and
 * `x` alone is only where the nodes are.
 */
function substrateOf(nodes: readonly NetworkNode[], edges: readonly NetworkEdge[], layers: readonly RenderLayer[], pushed: Readonly<Record<string, ResolvedChannel>> | undefined): ChartDomain | undefined {
  const fromHost = { x: hostSpan(pushed, SUBSTRATE_CHANNELS.x), y: hostSpan(pushed, SUBSTRATE_CHANNELS.y) };
  if (fromHost.x !== undefined && fromHost.y !== undefined) return { x: fromHost.x, y: fromHost.y };
  const folded = frameDomains([
    { layerId: layers[0]?.layerId ?? 'nodes', chartKind: 'point', channels: { x: { type: 'number', values: nodes.map((n) => n.x) }, y: { type: 'number', values: nodes.map((n) => n.y) } } },
    // both ends of every edge: a link running off the plot is a lie about where its far end is
    { layerId: layers[1]?.layerId ?? 'edges', chartKind: 'line', channels: { x: { type: 'number', values: edges.flatMap((e) => [e.sx, e.tx]) }, y: { type: 'number', values: edges.flatMap((e) => [e.sy, e.ty]) } } },
  ]);
  const x = quantitativeDomain(folded['x']);
  const y = quantitativeDomain(folded['y']);
  return x === undefined || y === undefined ? undefined : { x, y };
}

/** One resolved channel's numbers, when it is a shared quantitative one — otherwise nothing, never a coerced pair. */
function quantitativeDomain(channel: ResolvedChannel | undefined): readonly [number, number] | undefined {
  return channel !== undefined && channel.mode === 'shared' && channel.scale === 'quantitative' ? channel.domain : undefined;
}

/**
 * Which channels each AXIS of the substrate is bound on: the nodes' own
 * position and, off {@link ENDPOINT_CHANNELS} so the names have one owner, both
 * ends of every edge.
 */
const SUBSTRATE_CHANNELS: Readonly<Record<'x' | 'y', readonly string[]>> = {
  x: ['x', ...ENDPOINT_CHANNELS.filter((channel) => channel.endsWith('X'))],
  y: ['y', ...ENDPOINT_CHANNELS.filter((channel) => channel.endsWith('Y'))],
};

/** One axis of the host's fold: the union of the shared quantitative domains it pushed for that axis's channels, or nothing where it pushed none. */
function hostSpan(pushed: Readonly<Record<string, ResolvedChannel>> | undefined, channels: readonly string[]): readonly [number, number] | undefined {
  const domains = channels.map((channel) => quantitativeDomain(pushed?.[channel])).filter((domain): domain is readonly [number, number] => domain !== undefined);
  return domains.length === 0 ? undefined : [Math.min(...domains.map(([lo]) => lo)), Math.max(...domains.map(([, hi]) => hi))];
}

/** The refusal a frame past a ceiling gets — the count, the ceiling, and the reading that survives at this size. */
function ceilingRefusal(count: number, marks: string, ceiling: number): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this network has ${numberText(count)} ${marks}, past the ${numberText(ceiling)} one SVG frame draws legibly — ` +
        'read it as a matrix instead (a heatmap of source × target), which stays readable where a node-link is a hairball'}
    </p>
  );
}

/** The refusal a frame whose nodes have no identity gets — a node id is the emitted value and the edges' join key, so there is nothing to guess with. */
function keyRefusal(keyField: string, first: RenderRow): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this network keys its nodes by "${keyField}", which no row carries — the first row's columns are ${Object.keys(first).join(', ')}. ` +
        'Bind the `key` channel on the nodes layer, or name the column with the renderer’s `keyField` option.'}
    </p>
  );
}

/** The refusal a frame carrying more than the two tables this renderer draws gets — a dropped layer is never silent. */
function layersRefusal(layers: readonly RenderLayer[]): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {`this node-link draws two tables — the nodes and the edges — and this frame carried ${layers.length}: ` +
        `${layers.map((layer) => layer.layerId).join(', ')}. Draw the extra layers on a frame of their own.`}
    </p>
  );
}

/**
 * The node-link: TWO tables on ONE frame (protocol 1.2). It reads
 * `state.layers` — the layer binding the four endpoint positions supplies the
 * edges, the layer carrying NONE of them supplies the nodes — and a node
 * gesture speaks through THAT layer's callback bundle, so the commit lands
 * under `viewId~nodes` and the layer finds its own clause by its own address.
 * A frame carrying no layers is drawn as a nodes-only network over
 * `state.rows`: honest, and exactly what a host that has laid its nodes out
 * but carried no edges over has to show.
 *
 * THE HOST FOLDS PER LAYER (protocol 1.8): each layer carries
 * `RenderLayer.selection`, the fold at its own address —
 * `selectionForView(selections, layerAddress(viewId, layerId), …)`. The nodes
 * layer reads its own (its click clause is self: outlined, never dimmed by,
 * click-again clears) and the edges layer reads ITS own, judged on the edge
 * ROWS beside the two-ends rule — so a declared `highlight` edge from
 * `viewId~nodes` to `viewId~edges` is honoured at the links, which one fold
 * could never do. Sibling layers hold no default edge between them, so with
 * nothing declared the edges' fold carries no clause of the nodes' and the
 * picture is exactly what the one fold drew.
 *
 * WHY THE FALLBACK IS THE NODES' FOLD (a 1.7 host, no `layer.selection`):
 * `RenderState.selection` is read for both layers then, and it must be
 * `selectionForView(selections, layerAddress(viewId, <the nodes layerId>))` —
 * folded for the VIEW instead, the way the other eight are wired, the nodes
 * layer's own clause reads as FOREIGN, so the clicked node loses its outline,
 * its neighbours dim by this chart's own clause, and click-again never clears.
 * The edges are then judged by their two ends alone, as they always were
 * (`netState` in conformance.test.tsx pins both hosts).
 *
 * Point select on a node (click-again clears) · shift-click toggles it in this
 * view's own set (SET-1) · ALT-CLICK asks the WALK (protocol 1.3: the node and
 * everything it links to, landed as one commit under the EDGES address, since
 * the clause reads their endpoint columns) · dims under the non-self clauses.
 * No brush, no pan/zoom and no re-encode affordance: a node-link's x and y are the LAYOUT
 * act's output rather than a quantity anyone reads off an axis, so there is no
 * axis to click and the capabilities say so.
 *
 * THE SVG CEILING lives here and not in the chart: past
 * {@link NETWORK_NODE_CEILING} nodes the frame is refused in a sentence naming
 * the count, the ceiling and the reading that still works at that size.
 */
/**
 * THE FOUR WALKS a reader can pick between, as data — the label, and the
 * question it sets on the chart's walk door.
 *
 * WHY these four and not every combination the session accepts: they are the
 * questions a person asks of a node-link out loud. Two hops is the most an ego
 * walk is offered (the session's own policy), and a path is the one that takes
 * two gestures — the chart says so in its own words as you go.
 */
const WALK_CHOICES: readonly { readonly label: string; readonly question: NetworkWalkQuestion }[] = [
  { label: 'neighbours', question: { derivation: 'ego', hops: 1 } },
  { label: 'two hops', question: { derivation: 'ego', hops: 2 } },
  { label: 'component', question: { derivation: 'component' } },
  { label: 'path', question: { derivation: 'path' } },
];

/**
 * The node-link plus the ONE piece of chrome this wrapper owns: a labelled
 * select for WHICH walk an alt-click asks for (protocol 1.4).
 *
 * WHY here and not in `<VizNetwork>`: the chart draws what it is given and asks
 * what it is told to ask — a control inside it would make it own a choice, and
 * every host embedding it would inherit that choice whether it wanted the
 * chrome or not. WHY not in the host instead: this renderer is the only place a
 * node-link is PLACED in this repo, and a capability nothing reaches is a
 * capability nobody has.
 *
 * The pick is local, unrecorded state — it changes what the NEXT gesture ASKS,
 * and nothing about it lands until somebody alt-clicks (at which point the
 * question rides on the commit, where it can be read back). A frame with no
 * edges layer has no walk door and no walk to choose between, so no picker is
 * drawn.
 */
function NetworkFrame(props: VizNetworkProps): JSX.Element {
  const [pick, setPick] = useState(0);
  const asked = WALK_CHOICES[pick]!; // the select's own option values ARE this array's indices
  return (
    <>
      {props.walk === undefined ? null : (
        <label className="vzf-net-walk">
          {'alt-click asks for '}
          <select
            className="vzf-input"
            aria-label="which walk an alt-click asks for"
            value={pick}
            onChange={(e) => setPick(Number(e.target.value))}
          >
            {WALK_CHOICES.map((choice, i) => (
              <option key={choice.label} value={i}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <VizNetwork {...props} {...(props.walk === undefined ? {} : { walk: { ...props.walk, question: asked.question } })} />
    </>
  );
}

export function networkRenderer(options: NetworkRendererOptions = {}): Renderer {
  return reactRenderer({
    capabilities: {
      canBrush: false,
      canPointSelect: true,
      canHighlight: true,
      canReencode: false,
      canPanZoom: false,
      // SET-1: shift-click adds to the view's own set. Protocol 1.3: alt-click
      // ASKS THE WALK — declared here because this renderer really does speak
      // it through the contract whenever the frame carries an edges layer with
      // a voice of its own (`walk` below); a frame with no links has nothing to
      // walk and the modifier stays silent.
      emissionKinds: ['point', 'match', 'neighbourhood'],
      canLayer: true,
    },
    render(state, handshake) {
      const layers = state.layers ?? [];
      if (layers.length > 2) return layersRefusal(layers);
      const edge = edgeLayerOf(layers);
      // POSITIVELY, not by exclusion: a layer carrying any endpoint column is an edge table
      const nodeLayer = layers.find((layer) => !bindsEndpoint(layer));
      const rows = nodeLayer === undefined ? state.rows : nodeLayer.rows;
      const encodings = nodeLayer === undefined ? state.encodings : nodeLayer.encodings;
      if (rows.length > NETWORK_NODE_CEILING) return ceilingRefusal(rows.length, 'nodes', NETWORK_NODE_CEILING);
      if (edge !== null && edge.layer.rows.length > NETWORK_EDGE_CEILING) return ceilingRefusal(edge.layer.rows.length, 'links', NETWORK_EDGE_CEILING);
      const keyField = boundField(encodings, 'key', options.keyField ?? 'id');
      const first = rows[0];
      // a node id is the value a click emits AND the key the edges point at, so
      // an absent key column is refused rather than minted as "undefined"
      if (first !== undefined && !rows.some((row) => cellOf(row, keyField) !== undefined)) return keyRefusal(keyField, first);
      // the LAYER speaks whenever it has a bundle: a node click lands under
      // `viewId~<its layer>`. With none — a 1.1 host, or a layerId the bind did
      // not mint — the view speaks and the ADDRESS is lost, not the gesture
      // (renderers.test.tsx: 'a 1.1 host loses the address, not the gesture').
      const voice = (nodeLayer === undefined ? undefined : handshake.layers?.[nodeLayer.layerId]) ?? handshake.callbacks;
      // THE WALK IS THE EDGES' ACT (protocol 1.3): its clause reads their two
      // endpoint columns, so it must land under THEIR address — and unlike a
      // node click there is no honest fallback to the view's own voice, because
      // a clause naming edge columns judged against the nodes table selects
      // nothing and refuses everything after it. No edges layer, or no bundle
      // for it, means no walk to offer — never a walk spoken from the wrong
      // address.
      const edgeVoice = edge === null ? undefined : handshake.layers?.[edge.layer.layerId];
      const walk = edge === null || edgeVoice === undefined ? undefined : { field: endpointKeysOf(edge.layer)[0], emit: edgeVoice.emit };
      const marks = { nodes: nodesOf(rows, encodings, keyField), edges: edge === null ? [] : edgesOf(edge.layer, edge.endpoints) };
      // the substrate both groups are placed by — the library's fold, or the host's when it pushed one
      const domain = substrateOf(marks.nodes.filter(placedNode), marks.edges.filter(placedEdge), layers, state.frame);
      return (
        <NetworkFrame
          viewId={handshake.viewId}
          nodes={marks.nodes}
          edges={marks.edges}
          keyField={keyField}
          // each layer's own fold (1.8), the frame's where a layer carries none (1.7); the edges' fold
          // is a SECOND prop because the chart judges edge rows by it and node rows by the other
          selection={nodeLayer?.selection ?? state.selection}
          {...(edge?.layer.selection === undefined ? {} : { edgeSelection: edge.layer.selection })}
          width={state.size.width}
          height={state.size.height}
          onEmit={voice.emit}
          {...(domain === undefined ? {} : { domain })}
          {...(walk === undefined ? {} : { walk })}
        />
      );
    },
  });
}

// ── the frame (R6 — the first GENERIC layered renderer) ───────────────────────

export type { LayeredLayerSpec } from './layers/spec.js';

export interface LayeredRendererOptions extends WarningPlacementOption {
  /** Per layerId, its mark. A layer with no entry is REFUSED in words — a frame cannot guess what a table should be drawn as. */
  readonly layers?: Readonly<Record<string, LayeredLayerSpec>>;
  /**
   * The adapters this frame draws with (`./layers`): the first whose `kind` a spec names draws that
   * layer, and a kind none of them draws is refused in words. Default: the library's five
   * (`defaultLayerAdapters`). Passed explicitly, never registered: two frames may draw with two lists.
   */
  readonly adapters?: readonly LayerAdapter[];
  /** The merged x axis's label. Default: the field every layer binding that channel agrees on, or none. */
  readonly xLabel?: string;
  /** The merged y axis's label. Same default. */
  readonly yLabel?: string;
}

/**
 * A LAYER THAT FAILED, as the frame places it: its sentence in its own box and
 * in the warning collection. It binds nothing and keeps no margin, so the
 * scales and the margin are the drawing layers' alone.
 */
function failedSlot(f: UnframedLayer): VizFrameLayer {
  return { layerId: f.layer.layerId, kind: f.kind, pad: NO_PAD, countY: false, ownY: false, bindsY: false, render: () => <FailedLayer sentence={f.failed} /> };
}
const NO_PAD = Object.freeze({ l: 0, r: 0, t: 0, b: 0 });

/** A stack this renderer will not draw, said in words in the space the frame would have filled (the `layersRefusal` grammar). */
function frameRefusal(sentence: string): JSX.Element {
  return (
    <p className="vzf-chart-refusal" role="status">
      {sentence}
    </p>
  );
}

/**
 * THE FRAME: the def's layers, in declaration order, over ONE margin box and
 * ONE pair of scales (protocol 1.5). Each layer is drawn by the mark its spec
 * names, given the frame's domain for the channels IT binds; the guide is the
 * frame's when every folded channel asked for a merged one, and each layer's
 * own otherwise. Paint order is declaration order — the first layer is the
 * bottom one.
 *
 * A gesture on a layer speaks through THAT layer's callback bundle
 * (`handshake.layers[layerId]`), so the commit lands under `viewId~layerId` —
 * the 1.2 law. With no bundle for it the view speaks and the ADDRESS is lost,
 * not the gesture — and on a frame with no own binding (a layered view with
 * no view-level `initial`: THE FRAME IS ITS LAYERS, `src/def/README.md`
 * "Layers", law 6a) the session then REFUSES that gesture by name, listing the
 * layers it should have landed under (`session.ts` · `probeGuard`), because
 * the frame's address reads no rows for a clause to filter. Register the
 * bundles: a 1.1 host that mounts a frame without them loses the gesture too.
 *
 * THE FRAME FOLDS PER LAYER (protocol 1.8): a layer reads the clauses that
 * reached ITS address, folded with ITS clause as self (`RenderLayer.selection`
 * — `selectionForView(selections, layerAddress(viewId, layerId), …)`, the
 * host's fold); the frame's one `RenderState.selection` is the fallback a 1.7
 * host still gets, byte-identical. So on a frame of two point layers a brush on
 * the second is that layer's SELF (never dimmed by it) and the first layer's
 * FOREIGN (dimmed where a link lets it reach) — which one fold could never
 * say, since a self-exclusion fold names one address and the host had to
 * choose whose clause was "self". (A line reads no fold of its own — its shape
 * moves with its rows — so a two-line frame folds per layer and shows no
 * difference on screen; the other four marks read theirs.)
 *
 * A stack it cannot draw is REFUSED IN WORDS (`stackRefusal`) rather than drawn
 * wrong: an unframeable kind, a run over bands (a line whose x column is a date
 * or a number, over a bar — a line whose x is a category IS a band and draws),
 * a point on a band, two bands with no category list, a box plot on a shared
 * band, a split line with its default legend, or — on a per-layer guide over two or more
 * layers — an x left to the layers, a third own y, a histogram or box plot
 * with a y of its own, or a BAR that would take the second scale rather than
 * the first (`twoScalesRefusal`), a count and a line on one shared y that no
 * one span fits (`countMixRefusal`), or a count that binds no y beside a layer
 * with a y axis (`countOffAxisRefusal`). Two own y scales are THE TWO-AXIS FIGURE:
 * left and right, x drawn once by the frame, the frame's own sentence beneath
 * (`twoScalesSentence`), and each of the two layers drawing its axis — and its
 * unsplit marks — in the hue the frame hands it (`FrameLayerDraw.scaleHue`,
 * law 4: the ink matches the scale). A bar may be the LEFT one of the two: it
 * draws its count axis from its zero baseline and the line keeps the right
 * edge (law 2).
 */
export function layeredRenderer(options: LayeredRendererOptions = {}): Renderer {
  const name = layerNamer(options.adapters ?? defaultLayerAdapters);
  // the view's notes arrive on the render state (protocol 2.1), checked once per list, so the same list keeps one mount
  const notesOf = notesChecker();
  return reactRenderer({
    capabilities: frameCapabilities(Object.values(options.layers ?? {}), name),
    render(state, handshake) {
      const layers = state.layers ?? [];
      // a frame IS its layers: with none there is no stack, and drawing `state.rows`
      // as some default mark would be this renderer inventing a picture
      if (layers.length === 0) return frameRefusal('this frame carried no layers — a frame is its layers, so there is nothing to draw. Push at least one layer, or bind a single-mark renderer for a plain view.');
      const framing = frameLayers(layers, options.layers, name);
      if (typeof framing === 'string') return frameRefusal(framing);
      // only the layers that draw take part in the scales and the refusals; a failed one keeps its place
      const { entries, framed } = framing;
      // Resolve only the axes each layer actually binds, using the existing mark/channel owner.
      const assessed = stackSpan(state.frame, framed.map(f => ({ layerId: f.layer.layerId, encodings: f.layer.encodings, channels: [f.facts.channels.x, f.facts.channels.y] })));
      if ('refused' in assessed) return frameRefusal(assessed.refused);
      // what the stack refuses is judged on the host's fold; what it draws on reaches what its layers add (law 4)
      const refusal = stackRefusal(framed, assessed.frame);
      if (refusal !== null) return frameRefusal(refusal);
      const notes = notesOf(state.notes);
      const noted = notes === undefined ? undefined : framedNotes(notes, layers);
      const extents = [...framed, ...(noted === undefined || 'failed' in noted ? [] : [noted])].map((f) => f.facts.extent);
      // the ONE band union every layer AND the merged guide draw off — see `fullBandOrder`; a band never widens, so it is the same before and after
      const categories = fullBandOrder(framed, assessed.frame);
      const frame = widenedFrame(assessed.frame, frameAxes(framed, assessed.frame, categories), extents);
      const x = frameAxisOf(framed, frame, 'x', options.xLabel);
      const y = frameAxisOf(framed, frame, 'y', options.yLabel);
      const guide = frameGuide(frame);
      // WHICH AXES THE FRAME DRAWS, spelled with the SAME two conditions `VizFrame` gates its own guide on
      // — it has a guide to draw at all (merged, or a stack whose x it draws once) AND it was given that
      // axis. The layers are then asked for exactly the furniture the frame is not drawing for them
      // (`layerDomain`), so a zero guide is drawn once and by whoever draws its axis.
      const hasOwnGuide = guide === 'merged' || framed.length > 1;
      const frameDraws = { x: hasOwnGuide && x !== undefined, y: hasOwnGuide && y !== undefined };
      // the words for two scales (law 3), or nothing — one owner, `twoScalesSentence`
      const words = frameWords(framed, frame);
      return (
        <VizFrame
          viewId={handshake.viewId}
          layers={entries.map((f) => {
            if ('failed' in f) return failedSlot(f);
            const domain = layerDomain(f, framed, frame, categories, frameDraws);
            const selection = f.layer.selection ?? state.selection;
            const callbacks = handshake.layers?.[f.layer.layerId] ?? handshake.callbacks;
            // the fold of what THIS layer binds: the key and the marks read the same one
            const fold = boundFold(f, frame);
            // the names and swatches beside the plot, where the layer's kind has a key (a line's legend)
            const key = attempt(f.layer.layerId, f.kind, 'seriesKey', () => f.adapter.seriesKey?.(f.spec, { layerId: f.layer.layerId, rows: f.layer.rows, encodings: f.layer.encodings, domain, selection, callbacks, ...fold }));
            if ('failed' in key) return failedSlot({ ...f, failed: key.failed });
            const field = f.layer.encodings[f.facts.channels.y];
            return {
              seriesKey: key.value,
              layerId: f.layer.layerId,
              kind: f.kind,
              // its margin and whether its y is a count, as its adapter says: the frame's margin and y guide read them
              pad: f.facts.pad,
              countY: f.facts.countY,
              // its own y (an independent or per-layer y it binds) takes an edge on a two-axis frame — the frame picks which
              ownY: ownY(f, frame),
              bindsY: f.layer.encodings.y !== undefined,
              yChannel: field === undefined ? undefined : { field, unit: f.layer.fieldLabels?.find(column => column.field === field)?.unit },
              render: (draw) => (
                <LayerIdentity.Provider value={{ viewId: handshake.viewId, layerId: f.layer.layerId }}>
                  {layerElement(f.adapter, f.spec, {
                    viewId: handshake.viewId,
                    layerId: f.layer.layerId,
                    rows: f.layer.rows,
                    encodings: f.layer.encodings,
                    // the fold at THIS layer's address (1.8); the frame's one fold where the host pushed none (1.7)
                    selection,
                    // the frame has ONE hover; each layer's marks read it by their own row ids
                    hover: state.hover,
                    ...partlyOf(state),
                    width: draw.width,
                    height: draw.height,
                    // the LAYER speaks whenever it has a bundle; with none the view speaks and the address is lost, not the gesture
                    callbacks,
                    // ONLY what THIS layer binds — never the frame's whole fold (`draw.domain`), because
                    // an axis a layer never declared is not its axis: a bar that binds no y keeps its own
                    // count ceiling rather than taking somebody else's value span as its height
                    domain: { ...domain, ...(draw.domain.yTarget === undefined ? {} : { yTarget: draw.domain.yTarget }) },
                    dateOrderOnFrame: true,
                    ...fold,
                    // the words declared for what THIS layer draws, against its own table (2.3)
                    ...labelsOf(f.layer.fieldLabels),
                    axes: draw.axes,
                    ...(draw.axisSide === undefined ? {} : { axisSide: draw.axisSide }),
                    // the ink of this layer's scale, when the frame decided there are two of them (law 4)
                    ...(draw.scaleHue === undefined ? {} : { scaleHue: draw.scaleHue }),
                  }, { layerId: f.layer.layerId, kind: f.kind, description: f.description })}
                </LayerIdentity.Provider>
              ),
            };
          })}
          dateOrderNotes={frameDateOrderNotes(framed.map((f) => ({ layer: f.layer, dateText: f.facts.dateText })), frame)}
          domain={frameChartDomain(framed, frame, categories)}
          guide={guide}
          {...(x === undefined ? {} : { x })}
          {...(y === undefined ? {} : { y })}
          {...(words === undefined ? {} : { words })}
          width={state.size.width}
          height={state.size.height}
          ariaLabel={`${String(entries.length)} layers on one frame`}
          warningPlacement={options.warningPlacement}
          {...(noted === undefined ? {} : { overlay: notesOverlay(noted, { viewId: handshake.viewId, selection: state.selection, callbacks: handshake.callbacks, axes: sharedAxes(framed, frame) }) })}
        />
      );
    },
  });
}
