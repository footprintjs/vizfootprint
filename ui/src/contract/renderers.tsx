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

import { tableSortProps } from './arrangement/tableSort.js';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { paintReceiptRef } from './paintReceipt.js';
import { flushSync } from 'react-dom';
import { ChartFindings } from '../annotations/ChartFindings.js';
import { createRoot } from 'react-dom/client';
import {
  RENDERER_PROTOCOL_VERSION,
  type HostHandshake,
  type Renderer,
  type RendererCapabilities,
  type RenderEncodings,
  type RenderLayer,
  type RendererCallbacks,
  type RenderRow,
  type RenderSelection,
  type RenderState,
  type TitledColumn,
} from './types.js';
import { axisTitleOf, type AxisTitle } from '../charts/axisTitle.js';
import { frameDomains, firstScaleTakenRefusal, intervalGestureRefusal, zeroGuideKindRefusal, boundsFitACount, countBoundsRefusal as countBoundsSentence, countOffAxisRefusal as countOffAxisSentence, scaleKindOf, needsANumberRefusal, type ResolvedChannel } from 'vizfootprint/def';
import { boundField } from '../charts/binding.js';
import type { MarkDraw } from './markDraw.js';
import { cellOf, num, edge } from './rowValues.js';
import { barMark, type BarRendererOptions } from './barMark.js';
import { pointEmissionKinds, pointMark, type ScatterRendererOptions } from './pointMark.js';
import { lineMark, type LineRendererOptions } from './lineMark.js';
import { boxPlotMark, type BoxPlotRendererOptions } from './boxPlotMark.js';
import { sharedOn, type SharedChannel } from './sharedChannel.js';
import { GROUP_CHANNEL, alikeRefusal, groupFieldOf, groupOrder, groupWords, readGroups } from '../charts/groups/groups.js';
import type { LayeredLayerSpec } from './layers/spec.js';
import type { LayerAdapter, LayerFacts } from './layers/types.js';
import { FailedLayer, layerElement } from './layers/bridge.js';
import { attempt } from './layers/failure.js';
import { frameLayers, type FailedLayer as UnframedLayer, type FramedLayer } from './layers/framed.js';
import { widenedFrame, type ExtentAxis } from './layers/extent.js';
import { framedNotes, notesChecker, notesOverlay } from './layers/notes/frame.js';
import { valueAxis } from './layers/placeable.js';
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
import { bandOrder, countSpan, epochOf, type ChartDomain, type AxisSide, type ScaleKind } from '../primitives/scales.js';
import { withYTarget } from '../primitives/yTarget.js';
import { slotName } from '../primitives/slotValues.js';
import { targetScaleRefusal } from './yTarget.js';
import { ViewWarnings } from '../charts/frameWarnings/WarningList.js';
import type { WarningPlacement, WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import { VizFrame, framePlotBox, type FrameAxis, type VizFrameLayer } from '../charts/VizFrame.js';
import { VizMap, type GeoFeatureCollection } from '../charts/VizMap.js';
import { VizTable, type TableRow } from '../charts/VizTable.js';
import { hoverPort } from '../charts/hover/index.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { VizNetwork, type NetworkEdge, type NetworkNode, type NetworkWalkQuestion, type VizNetworkProps } from '../charts/VizNetwork.js';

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
              <div ref={paintReceiptRef(el)} className={state.annotations?.length ? 'vzf vzf-with-findings' : 'vzf'} style={state.theme as CSSProperties}>
                <ChartFindings findings={state.annotations} onRemove={state.removeAnnotation}>{spec.render(state, handshake)}</ChartFindings>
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
      emissionKinds: pointEmissionKinds(options.brushAxis, options.selectGroups),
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
      const regionField = boundField(state.encodings, 'region', 'region');
      const valueField = options.valueField ?? 'value';
      const data = state.rows.map((r) => ({ region: String(cellOf(r, regionField)), value: num(cellOf(r, valueField)) }));
      return (
        <VizMap
          viewId={handshake.viewId}
          geo={options.geo}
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
 * NOTHING rather than a fabricated 0 the way {@link edge} must (an edge is a
 * position and has to exist; a clause value does not, and the label then
 * stands as the value — `../primitives/slotValues.ts` · `slotValue`).
 */
function rowCell(v: unknown): number | string | boolean | undefined {
  return typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' ? v : undefined;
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
 * One endpoint cell as a real coordinate, or null. WHY not `num`: `bringOver`
 * writes `null` for an endpoint that names nothing in the related table and
 * COUNTS it, so coercing that to 0 would draw a link from the origin — a hub
 * where no node is — and drag the shared frame's extent to it. The absence
 * stays an absence, the way a highlighted count no row carries does (`sentCount`, `../charts/share`).
 */
function coordinateAt(row: RenderRow, field: string): number | null {
  const value = cellOf(row, field);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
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
    const sx = coordinateAt(row, endpoints.sx);
    const sy = coordinateAt(row, endpoints.sy);
    const tx = coordinateAt(row, endpoints.tx);
    const ty = coordinateAt(row, endpoints.ty);
    if (sx === null || sy === null || tx === null || ty === null) continue;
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
      {`this network has ${count} ${marks}, past the ${ceiling} one SVG frame draws legibly — ` +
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
      const domain = substrateOf(marks.nodes, marks.edges, layers, state.frame);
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

/** The three kinds a shared channel folds as. */
type ScaleOfColumn = ReturnType<typeof scaleKindOf>;

/**
 * WHAT A SHARED CHANNEL'S COLUMN IS: a number, a date or a category
 * (`scaleKindOf`, `vizfootprint/def`, its one owner): the fold's `scale` where
 * a span was folded, and the entry's `scaleKind` where the channel was
 * declared but had no span to fold (`UnfoldedDomain`). Every question about
 * the COLUMN asks it (is this x a band? which words name its type?), so a
 * declared axis with no readable cell is still the axis its column makes it.
 * A question about the SPAN asks {@link spanOf}.
 */
const kindOf = scaleKindOf;

/**
 * What this layer binds to x — the column, and the scale the frame folded it as
 * (`undefined` where it folded none: independent, or not shared) — or nothing
 * where the layer binds no x at all. The `layerDomain` law, read the other way
 * round: a scale folded over somebody else's column says nothing about an axis
 * this layer never declared.
 */
function xBinding(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): { readonly column: string; readonly scale: SharedChannel['scale'] | undefined } | undefined {
  const channel = f.facts.channels.x;
  const column = f.layer.encodings[channel];
  if (column === undefined) return undefined;
  const resolved = frame?.[channel];
  return { column, scale: resolved !== undefined && resolved.mode === 'shared' ? kindOf(resolved) : undefined };
}

/**
 * IS THIS LAYER'S x A BAND? Band versus run is a property of the x COLUMN, not
 * of the mark — except for the marks that decide it by themselves: a bar and a
 * box plot make slots of whatever they are given, and a histogram's bins sit
 * on a number (`LayerFacts.x`). A line and a point take it from the column they
 * bind to x: categorical means a band, a number or a date means a run. The
 * column's kind is the FOLD's answer (`frameScaleOf` in `src/encoding/frame.ts`
 * is the one owner of "a string or a boolean folds as categorical"; the frame
 * carries it as `ResolvedChannel.scale`), so this never re-derives a type from
 * the rows.
 */
function bandX(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  if (f.facts.x === 'band') return true;
  if (f.facts.x !== 'column') return false;
  return xBinding(f, frame)?.scale === 'categorical';
}

/** The words for a folded scale's column type, as the fold's `frameScaleOf` reads them back. */
const SCALE_TYPE_WORDS: Readonly<Record<ScaleOfColumn, string>> = Object.freeze({
  quantitative: 'a number',
  temporal: 'a date',
  categorical: 'a category',
});

/** Why this layer's x is a run, naming the column and its type — or the fact that the frame folded nothing for it. */
function runXWords(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): string {
  if (typeof f.facts.x === 'object') return f.facts.x.run;
  const x = xBinding(f, frame);
  if (x === undefined) return 'it binds no column to x';
  return x.scale === undefined ? `column "${x.column}" was not folded on this frame` : `column "${x.column}" is ${SCALE_TYPE_WORDS[x.scale]}`;
}

/**
 * WHAT A STACK MAY NOT BE, in words. Each of these is a picture that would be
 * DRAWN wrong rather than merely be empty, which is why it is refused instead
 * of attempted — and one sentence, not a list: the frame is refused, so the
 * next reason is the next thing the reader sees once this one is fixed.
 */
function stackRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const bands = framed.filter((f) => bandX(f, frame));
  const runs = framed.filter((f) => !bandX(f, frame));
  // A BAND AND A RUN CANNOT BE ONE X. A bar's slots carry no distance and a line's x
  // over a date or a number does; overlaid, the line's peak would sit over a band it
  // has nothing to do with. Which side a line or a point is on is its x COLUMN's
  // (`bandX`): a line whose x is categorical IS a band — its points sit at the slot
  // centres — so the refusal is only for the run it names, column and type included.
  if (bands.length > 0 && runs.length > 0) {
    const run = runs[0]!;
    return `layer "${run.layer.layerId}" draws its x as a run — ${runXWords(run, frame)} — over layer "${bands[0]!.layer.layerId}"'s bands; a ${run.kind} over bands must bind a category to x, or take a frame of its own.`;
  }
  // WHAT A LAYER CANNOT BE BY ITSELF, whatever stands beside it (`layerRefusal`, the list a view drawn
  // alone is judged by too)
  const alone = layerRefusal(framed, frame, frame?.y, layerNamed, ', or give it a frame of its own');
  if (alone !== null) return alone;
  const groups = groupsAcrossRefusal(framed);
  if (groups !== null) return groups;
  if (bands.length > 1) {
    // TWO BANDS LINE UP ONLY OFF ONE CATEGORY LIST. Without it each lays its slots
    // out from its own rows, and two tables with different values put "Formal"
    // over two different slots — the frame would draw a comparison nobody folded.
    if (bandsOf(sharedAxis(bands, frame, 'x')?.resolved) === undefined) {
      return `layers "${bands[0]!.layer.layerId}" and "${bands[1]!.layer.layerId}" both draw bands, and the frame folded no category list for them — each would order its slots by its own rows. Share their x channel as a categorical one, or give each a frame of its own.`;
    }
    // A MARK THAT ORDERS ITS SLOTS BY ITS OWN ROWS (a box plot reads no category list in this
    // version) cannot be the layer that lines up with another band; its adapter says why
    for (const f of bands) {
      const said = f.facts.refusals.sharedBand;
      if (said !== undefined) return said(`layer "${f.layer.layerId}"`, `layer "${bands.find((other) => other !== f)!.layer.layerId}"`);
    }
  }
  const line = colouredLineRefusal(framed);
  if (line !== null) return line;
  const count = countMixRefusal(framed, frame);
  if (count !== null) return count;
  // LAST, after the laws about who draws which axis: it speaks of a y axis that IS drawn, and a stack
  // those laws refuse (an x left to the layers, a third y) draws none
  return twoScalesRefusal(framed, frame) ?? countOffAxisRefusal(framed, frame);
}

/**
 * A COUNT THAT BINDS NO y, BESIDE A LAYER THAT DOES. A bar or a histogram
 * that binds no `y` is scaled by its own ceiling and draws no axis in a stack.
 * A layer that binds `y` has one drawn for it (the frame's merged guide, or
 * its own on an edge). So the plot holds ONE y axis and the count is not on
 * it: a bar of 100 stands full height beside an axis that reads 40…100, and
 * every length is read against numbers that are not its own. Nothing in the
 * picture says so, so it is refused.
 *
 * The way out is the one that makes the picture true: bind the count's `y` to
 * its count field, and the layers share one scale ({@link sharedYSpan}) or take
 * two said in words.
 *
 * ONLY WHERE A y AXIS IS DRAWN. That is when the frame holds an entry for `y`
 * (merged: the frame draws it; otherwise the layer draws its own on an edge),
 * or when the guide is per-layer, which gives a layer that binds `y` its own
 * axis. A stack in which no layer binds `y`, or whose merged guide was folded
 * with no `y`, draws no y axis at all, so no length is read against a wrong
 * one and it is not judged.
 *
 * FOLLOWED, the way out draws, or the stack is told its next step in words: a
 * bar declared second on a y of its own is told to be declared first, and a
 * shared y that reaches below zero or declares bounds a count cannot stand on
 * gets {@link countMixRefusal}'s sentence.
 *
 * THE DEFINITION DOOR REFUSES THE SAME STACK, in the same sentence
 * (`countOffAxisRefusal` in `vizfootprint/def`, its one owner; the door judges
 * what each layer binds at the start). This is the second fence, for a frame
 * and layers a host builds by hand.
 */
function countOffAxisRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const count = framed.find((f) => f.facts.countY && f.layer.encodings['y'] === undefined);
  const reader = framed.find((f) => f.layer.encodings['y'] !== undefined);
  if (count === undefined || reader === undefined) return null;
  if (frame?.['y'] === undefined && frameGuide(frame) === 'merged') return null;
  return countOffAxisSentence(`layer "${count.layer.layerId}"`, count.kind, `layer "${reader.layer.layerId}"`);
}

/**
 * WHAT ONE LAYER CANNOT BE, JUDGED BY ITSELF: the refusals that need no second
 * layer, in one list. A stack runs it over each of its layers and a view drawn
 * alone runs it over the one layer it is ({@link plainView}), so the two doors
 * cannot drift: a new per-layer refusal is added HERE and reaches both.
 *
 *   - a POINT ON A BAND: `VizScatter` places x on a run of numbers and draws no
 *     band in this version, so the picture would be drawn wrong;
 *   - a LOGARITHM ON A MAGNITUDE ({@link logExtentRefusal});
 *   - BOUNDS A COUNT CANNOT STAND ON ({@link countBoundsRefusal});
 *   - a LOGARITHM, BOUNDS OR `zero` ON AN AXIS THAT IS NOT A NUMBER AXIS
 *     ({@link numberSettingRefusal}), after the two above: a length or a
 *     count refuses its setting whatever the column, and says so first;
 *   - a ZERO LINE the mark does not draw ({@link zeroGuideRefusal});
 *   - a DRAG the x cannot carry ({@link intervalBrushRefusal}).
 *
 * `named` says what is being refused (a layer, or a view), and `apart` is the
 * way out only a layer has: a frame of its own. A view alone already has one.
 */
function layerRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, targetY: ResolvedChannel | undefined, named: Subject, apart: string): string | null {
  for (const f of framed) {
    // a mark that draws no band, on an x its column makes one: its adapter's own words (a point's)
    const onBand = f.facts.refusals.onBand;
    const x = f.facts.x === 'column' ? xBinding(f, frame) : undefined;
    if (onBand !== undefined && x?.scale === 'categorical') return onBand(named(f), x.column, apart);
  }
  return targetScaleRefusal(targetY, framed.map((f) => ({ layer: f.layer, kind: f.kind, countY: f.facts.countY }))) ?? logExtentRefusal(framed, frame, named) ?? countBoundsRefusal(framed, frame, named) ?? numberSettingRefusal(framed, frame, named) ?? zeroGuideRefusal(framed, frame, named) ?? intervalBrushRefusal(framed, frame, named);
}

/**
 * A LOGARITHM, BOUNDS OR `zero` ON AN AXIS THAT IS NOT A NUMBER AXIS. All
 * three are statements about numbers. Where the axis is a band or a run of
 * dates, the charts read them as nothing: it was drawn as if none had been
 * declared, with no word.
 *
 * The definition door refuses them where the column's type is DECLARED, for
 * the column a mark binds at the start. It cannot where the type is not
 * declared (inline rows with no `columns`: what such a column holds is known
 * only from its cells), nor for a column a view is re-encoded onto later.
 * This is the second fence, on what the fold made of the cells.
 *
 * TWO REASONS AN AXIS IS NOT A NUMBER AXIS, and each has its own true words:
 *   - the MARK makes it a band: a bar's category and a box plot's x are bands
 *     whatever their column holds, so the only way out is to drop the setting;
 *   - the FOLD made it a category or a date. That is said of the axis, not of
 *     this layer's column: in a stack another layer's column may be what
 *     decided the fold. Binding the channel to a number is a way out too.
 *
 * `zero` is seen here because the fold echoes it exactly where it could not
 * apply it (`ResolvedChannel.zero`). NOT SEEN, two cases:
 *   - `zero` on a band mark's x whose column the fold made a NUMBER (a bar's
 *     category bound to a number column of undeclared type). The fold applies
 *     it to a span the band never reads and does not echo it, so it reaches
 *     no picture. A definition that declares the column's type is stopped at
 *     the door, which wants a discrete column there.
 *   - a logarithm on an INDEPENDENT channel over columns that are not numbers,
 *     which the fold gives no scale kind.
 */
function numberSettingRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  for (const f of framed) {
    for (const axis of AXES) {
      const channel = f.facts.channels[axis];
      const column = f.layer.encodings[channel];
      const shared = sharedOn(frame, channel);
      if (column === undefined || shared === undefined) continue;
      const setting = shared.transform === 'log' ? 'transform "log"' : shared.bounds !== undefined ? 'bounds' : shared.zero !== undefined ? 'zero' : shared.target !== undefined ? 'target' : undefined;
      if (setting === undefined) continue;
      // a band by the mark's nature, whatever the column: nothing to bind instead
      if (axis === 'x' && f.facts.x === 'band') return `${setting} needs a number axis — ${named(f)} binds ${channel} to "${column}", and a ${f.kind}'s ${channel} is a band. Drop it.`;
      if (kindOf(shared) === 'quantitative') continue;
      return `${needsANumberRefusal(setting, named(f), channel, column, `on an axis the frame folded as ${SCALE_TYPE_WORDS[kindOf(shared)]}`)}. Drop it, or bind ${channel} to a number.`;
    }
  }
  return null;
}

/**
 * A LOGARITHMIC y UNDER A MARK WHOSE y IS A LENGTH: a bar, a box, a histogram
 * bin. The charts draw that y linearly whatever was asked, because on a
 * logarithmic axis a bar four times as long is not four times the value.
 * Without this the declared curve was dropped and the chart drew a linear axis
 * with no word.
 *
 * A mark whose y is a length carries its sentence (`LayerRefusals.logY`), each
 * with its owner in the definition door:
 *   - a BAR and a BOX: law 11c. The definition door refuses the declaration
 *     (`zeroAnchorsChannel`, its predicate); this is the second fence, for a
 *     frame folded by hand, in the door's own sentence (`logOnExtentRefusal`).
 *   - a HISTOGRAM: its bin axis (x) is a position and may be logarithmic; a
 *     histogram that binds y is binding its COUNT, which every chart draws as
 *     a length. One sentence, `histogramCountLogRefusal`, said by the
 *     definition door and here.
 */
function logExtentRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  for (const f of framed) {
    const logY = f.facts.refusals.logY;
    if (logY !== undefined && f.layer.encodings['y'] !== undefined && frame?.['y']?.transform === 'log') return logY(named(f));
  }
  return null;
}

/**
 * BOUNDS A COUNT CANNOT STAND ON: a bar or a histogram that binds a shared y
 * whose declared bounds are not a count's span (they do not start at zero, or
 * end below one). The chart draws a count from zero whatever it is handed, so
 * the declared low end was dropped with no word. A declaration is drawn as
 * declared or refused. (Beside a line the same bounds are refused by
 * {@link countMixRefusal}, in its own sentence; this is the count by itself.)
 *
 * One predicate and one sentence, both from `vizfootprint/def`
 * (`boundsFitACount`, `countBoundsRefusal`): the definition door asks them
 * too, so a definition it passes is not refused here.
 */
function countBoundsRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject): string | null {
  const bounds = sharedOn(frame, 'y')?.bounds;
  const f = framed.find((one) => one.facts.countY && one.layer.encodings['y'] !== undefined);
  if (bounds === undefined || f === undefined || sharedYReaders(framed, frame).position !== undefined) return null;
  return boundsFitACount(bounds) ? null : countBoundsSentence(named(f), f.kind, bounds);
}

/**
 * DOES A COUNT READ THIS STACK'S SHARED, NUMERIC y, and which layer reads it as
 * a position? A COUNT is a bar or a histogram bin, a length from zero; a
 * POSITION is a line, a point, a box. Every mark's y channel is the one name
 * `y` (`LayerFacts.channels`), so there is one shared y to ask about. Nothing where
 * it is not shared or is not a number. (A count on a logarithmic y never gets
 * here: {@link logExtentRefusal} refuses it first.)
 */
function sharedYReaders(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): { readonly count?: FramedLayer; readonly position?: FramedLayer } {
  const shared = sharedOn(frame, 'y');
  if (shared === undefined || kindOf(shared) !== 'quantitative') return {};
  const readers = framed.filter((f) => f.layer.encodings['y'] !== undefined);
  const [count, position] = [readers.find((f) => f.facts.countY), readers.find((f) => !f.facts.countY)];
  return { ...(count === undefined ? {} : { count }), ...(position === undefined ? {} : { position }) };
}

/**
 * THE SPAN EVERY LAYER ON A SHARED y DRAWS ON: ONE span.
 *
 * A count is read from zero, so a bar scales by `countSpan` whatever span it
 * is handed (zero up to the ceiling, never a ceiling below one), and the
 * merged guide ticks that span (`VizFrame.tsx · drawnSpan`). A line handed the
 * same folded pair used to scale by the pair itself. On a y folded as 40…100
 * the bar stood on 0…100 and the line on 40…100, in one plot, under one axis:
 * the line was mislabelled. So where a count reads the shared y, EVERY reader
 * takes the count's span. Widening is the only honest direction: a bar cut
 * off at 40 would lie about its length, and a line drawn from zero only loses
 * height.
 *
 * Only a span FOLDED FROM THE ROWS is ever widened. A stack whose declared
 * bounds are not the count's span, or whose fold reaches below zero, never
 * gets here ({@link countMixRefusal}).
 */
function sharedYSpan(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, span: readonly [number, number] | undefined): readonly [number, number] | undefined {
  if (span === undefined) return undefined;
  const count = sharedYReaders(framed, frame).count !== undefined;
  const y = frame?.y;
  const extent = count ? countSpan(span, span) : span;
  return y?.mode === 'shared' && y.bounds === undefined ? withYTarget(extent, y.target, count ? 'count' : y.transform) : extent;
}

/**
 * WOULD "RESOLVE y AS INDEPENDENT" DRAW THIS STACK? Only as the two-axis
 * figure: exactly two layers that bind y (a frame has two sides and no third,
 * `twoScalesRefusal`), the count being a mark that may take an edge of a
 * two-scale frame (`LayerFacts.ySide`; a bar's is the def door's own answer,
 * `mayTakeFirstScale`: a bar, never a histogram). Asked before a refusal names
 * that way out ({@link wayOut}).
 */
function twoScalesOpen(framed: readonly FramedLayer[], count: FramedLayer): boolean {
  return count.facts.ySide !== 'none' && framed.filter((f) => f.layer.encodings['y'] !== undefined).length === 2;
}

/**
 * THE WAY OUT A REFUSED COUNT-AND-POSITION STACK IS TOLD, and it is one that
 * draws when followed once. The two-axis figure where it is open
 * ({@link twoScalesOpen}); otherwise the counts leave for a frame of their
 * own. EVERY count that binds the y is named: with two bars and a line,
 * moving one bar out leaves the other beside the line, refused again.
 */
function wayOut(framed: readonly FramedLayer[], count: FramedLayer): string {
  if (twoScalesOpen(framed, count)) return `Declare the ${count.kind} first and resolve y as independent, so each layer has a y of its own`;
  const counts = framed.filter((f) => f.facts.countY && f.layer.encodings['y'] !== undefined);
  return counts.length === 1 ? `Draw the ${count.kind} on a frame of its own` : `Draw layers ${nameList(counts)} on a frame of their own`;
}

/**
 * A COUNT AND A POSITION THAT BIND ONE SHARED y, where no one span is right
 * for both. Two stacks, each refused in words:
 *
 *   - THE y HAS DECLARED BOUNDS that are not the count's span (they do not
 *     start at zero, or end below one). A declaration is drawn as declared or
 *     refused; a bar cannot be drawn from 40, and the line's "outside its
 *     declared bounds" sentence must quote the pair that was declared.
 *   - THE FOLDED y REACHES BELOW ZERO. A bar is drawn up from the plot's floor,
 *     not from a zero line inside it, so the floor would be labelled below
 *     zero under a bar that starts at zero.
 *
 * THE WAY OUT IS IN THE SENTENCE, and it is one that draws ({@link wayOut}):
 * a bar beside ONE other layer that binds y may take the first of two scales,
 * so it is told to; a histogram takes neither, and a frame has no third side,
 * so there every count is told to stand on a frame of its own.
 *
 * A count that binds NO y beside a layer that does never gets here:
 * {@link countOffAxisRefusal} refuses it first.
 */
function countMixRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const { count, position } = sharedYReaders(framed, frame);
  if (count === undefined || position === undefined) return null;
  const shared = sharedOn(frame, 'y')!; // both read it, so it is there
  const [who, apart] = [`layer "${count.layer.layerId}" is a ${count.kind}, read from zero, and the y it shares with layer "${position.layer.layerId}"`, wayOut(framed, count)];
  if (shared.bounds !== undefined) {
    // judged in order (`boundsFitACount`): a pair given backwards is drawn in order by every chart, so it is the same declaration
    if (boundsFitACount(shared.bounds)) return null;
    // the definition door's sentence (one owner), then the way out only this door can judge: two scales
    return `${countBoundsSentence(`layer "${count.layer.layerId}"`, count.kind, shared.bounds, `layer "${position.layer.layerId}"`)} ${apart}.`;
  }
  const span = spanOf(shared)!; // a folded quantitative channel has a span (the stackSpan boundary refuses a missing bound domain)
  const low = Math.min(span[0], span[1]);
  if (!(low < 0)) return null;
  return `${who} reaches below zero (${String(low)}): one scale cannot hold a length from zero and a ${position.kind} under it. ${apart}.`;
}

/**
 * LAW 13 AS THE FRAME REFUSES IT: a layer whose MARK declares it emits an
 * `interval` and draws no brush on the scale kind the frame folded for its x.
 * The sentence is the DEF DOOR's own (`intervalGestureRefusal`,
 * `vizfootprint/def`) and the predicate is the door's own too
 * (`drawsIntervalBrush`), so a def the door accepts is never a gesture the
 * renderer refuses — the law 9 and 12 arrangement, for the same reason it
 * exists there: `RenderState.frame` is a public shape a host may fold BY HAND,
 * skipping `validateFrame` entirely, and a gesture silently missing is worse
 * than one refused.
 *
 * AND THE FRAME IS THE ONE THAT KNOWS. The def door judges this only where the
 * DECLARATION settles the scale kind (a declared column type); here the fold
 * has already happened, so the scale kind is a FACT and not an inference.
 *
 * WHAT IT REFUSES IS A MARK THE STATE LEAVES MUTE — one whose declared
 * `interval` this x cannot carry and which declares no OTHER kind, so the
 * drag a reader is invited to make lands nothing at all. A LINE is the mark
 * that made law 13 necessary and it is never refused here: it declares the
 * `match` its band brush lands beside the `interval` its run brush does, and
 * is a complete picture on either x. So what this catches is a HISTOGRAM
 * whose bins were folded as CATEGORIES — `interval` and nothing else, over an
 * axis with no between. (A point on a band is refused two sentences earlier,
 * on stronger grounds: it draws no band at all.)
 */
function intervalBrushRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject = layerNamed): string | null {
  for (const f of framed) {
    const kinds = f.facts.emissionKinds;
    if (!kinds.includes('interval')) continue;
    const x = xBinding(f, frame);
    // no column bound to x, or a channel this frame folded nothing for: no scale kind, no evidence
    if (x?.scale === undefined) continue;
    if (f.facts.brushScales.includes(x.scale)) continue;
    // …and a mark with a SECOND kind still has a voice on this x — the line's band brush lands its match
    if (kinds.some((kind) => kind !== 'interval')) continue;
    return intervalGestureRefusal(named(f), f.kind, x.scale, x.column);
  }
  return null;
}

/**
 * LAW 12 AS THE FRAME REFUSES IT: a layer whose MARK draws no zero guide on the
 * channel one was asked for. The sentence is the DEF DOOR's own
 * (`zeroGuideKindRefusal`, `vizfootprint/def`) and the predicate is the door's
 * own too (`drawsZeroGuide`), so a def the door accepts is never a frame the
 * renderer refuses — the law 9 arrangement, for the same reason it exists
 * there: `RenderState.frame` is a public shape a host may fold BY HAND,
 * skipping `validateFrame` entirely, and a declaration silently dropped is
 * worse than one refused.
 *
 * Only a channel the layer BINDS is judged: a guide folded for somebody else's
 * column is no axis of this layer's (`layerDomain`'s law, read the other way
 * round). The key rides on BOTH modes, because an independent channel's
 * per-layer scale is an axis too.
 */
function zeroGuideRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, named: Subject = layerNamed): string | null {
  for (const f of framed) {
    for (const axis of AXES) {
      const channel = f.facts.channels[axis];
      if (f.layer.encodings[channel] === undefined || frame?.[channel]?.zeroGuide !== true || f.facts.zeroGuideChannels.includes(channel)) continue;
      return zeroGuideKindRefusal(named(f), f.kind, channel);
    }
  }
  return null;
}

/** How a refusal names what it refuses: a layer of a stack, or a view drawn alone ({@link plainView}). */
type Subject = (f: FramedLayer) => string;
const layerNamed: Subject = (f) => `layer "${f.layer.layerId}"`;

/** The two axes a frame has, in reading order — spelled once for the walks that ask about both. */
const AXES: readonly ('x' | 'y')[] = Object.freeze(['x', 'y']);

/**
 * TWO SCALES ON ONE FRAME ARE TWO CLAIMS, and the frame has two sides to make
 * them on — the laws of the two-axis figure, in words, for a per-layer guide
 * on two or more layers (`frameGuide`, the ONE place that decides merged vs
 * per-layer; a single layer draws its own pair and needs none of this).
 *
 *   law 1 — ONE FRAME HAS ONE X: it is the frame's, drawn once; an x left to
 *     the layers is refused by name (the band/run law already says a frame's x
 *     is one). And TWO SIDES, so at most two own y scales: a third is refused
 *     naming every layer that would draw one — there is no third edge.
 *   law 2 — A BAR MAY TAKE THE FIRST SCALE, AND ONLY THE FIRST: bars of a
 *     count on the LEFT with a line of a rate on the right is the commonest
 *     two-scale figure there is, and the left edge is where a reader reads an
 *     extent from a baseline. A bar SECOND — read against a second baseline
 *     behind a line — is the overstatement this law exists to prevent, and a
 *     histogram or a box plot takes NEITHER edge: each summarises a
 *     distribution on an axis of its own, and neither draws one on a frame's
 *     edge in this version. Which marks may do which is one predicate both
 *     twins ask (`mayTakeFirstScale`, `src/encoding/frame.ts`), and the second
 *     scale's refusal is one sentence both twins say
 *     (`firstScaleTakenRefusal`). The def door refuses the same shapes —
 *     `independent`, and `shared` drawn `per-layer` beside a second layer
 *     (`validateFrame`, law 9, the SAME reason in both branches) — so a def
 *     built through `buildDashboard` never reaches these refusals (packet W
 *     review, finding 1: it once did, through `shared + per-layer`, before the
 *     door's law 9 grew that second branch). They stay as the frame's OWN
 *     defense: `RenderState.frame` is a public shape a host may fold BY HAND,
 *     skipping `validateFrame` entirely, and the frame must refuse what it is
 *     handed on its own terms — it does not trust that everything upstream
 *     went through the door.
 *
 * The third law — the frame SAYS the scales are unrelated — is not a refusal
 * but a sentence, {@link twoScalesSentence}, rendered by the frame. Nor is the
 * fourth: the ink MATCHES the scale, one hue per edge, handed out by `VizFrame`
 * wherever that sentence is said and drawn by the layer (`scaleHue`).
 */
function twoScalesRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  if (framed.length < 2 || frameGuide(frame) !== 'per-layer') return null;
  if (!mergedX(framed, frame)) {
    return `x is per-layer on layers ${nameList(framed)} — one frame has one x, drawn once by the frame. Declare guide: 'merged' on x, or draw one layer.`;
  }
  const own = framed.filter((f) => ownY(f, frame));
  if (own.length > 2) {
    return `layers ${nameList(own)} each draw a y of their own — a frame has two sides, left and right, and no third. Draw two of them here, and the rest on a frame of their own.`;
  }
  // WHO MAY DRAW A Y OF ITS OWN, and WHERE (law 2), in the order the frame hands its edges out: a position
  // mark on either edge, a BAR on the first — the left — alone, and nothing else at all. Both halves of
  // the bar's answer are the DEF DOOR's own (`mayTakeFirstScale` for which marks, `firstScaleTakenRefusal`
  // for the words), so the two twins of law 9 cannot drift; `own` holds at most two here (a third
  // returned above), which is why the second one's index is all "would take the second scale" needs.
  for (const [index, f] of own.entries()) {
    if (f.facts.ySide === 'either') continue;
    if (f.facts.ySide === 'none') {
      return `layer "${f.layer.layerId}" is a ${f.kind} with a y of its own — a ${f.kind}'s extent is read against one baseline, so it takes neither side of a two-scale frame. Declare guide: 'merged' on y, or draw it on a frame of its own.`;
    }
    if (index > 0) return firstScaleTakenRefusal(`layer "${f.layer.layerId}"`, f.kind, `layer "${own[0]!.layer.layerId}"`);
  }
  return null;
}

/** TWO OR MORE layer ids as a sentence lists them: `"a", "b" and "c"` — both refusals that call it name at least two (a stack of two, or a third own y), so there is no one-name arm. */
function nameList(framed: readonly FramedLayer[]): string {
  const ids = framed.map((f) => `"${f.layer.layerId}"`);
  return `${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]!}`;
}

/** Is the stack's x the FRAME's to draw once — every channel it is bound on folded shared, with a merged guide? */
function mergedX(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  return axisChannels(framed, 'x').every((channel) => sharedOn(frame, channel)?.guide === 'merged');
}

/**
 * Does this layer draw a y of its OWN — it binds its y channel, and the
 * frame's fold of that channel is not the merged one (independent, shared
 * with a per-layer guide, or never folded at all)? A layer that binds no y
 * has none to draw: on a frame the axes are the frame's, which is the same
 * law that gives a y-unbound bar no merged axis of its own (`layerDomain`).
 */
function ownY(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): boolean {
  const channel = f.facts.channels.y;
  if (f.layer.encodings[channel] === undefined) return false;
  return sharedOn(frame, channel)?.guide !== 'merged';
}

/**
 * THE FRAME'S OWN WORDS FOR TWO SCALES (law 3) — the ONE owner of the sentence,
 * exported so a host drawing its own surface over a two-axis frame can quote
 * it. Said only when the two y axes are two SCALES: an independent y, or one
 * the frame never folded. A shared y drawn on both edges is one scale twice,
 * and heights across it ARE comparable — so it says nothing, rather than
 * something false.
 */
export function twoScalesSentence(left: string, right: string): string {
  return `two scales — left is ${left}, right is ${right}; heights are not comparable across them`;
}

/**
 * The sentence a stack earns, or nothing: exactly two own-y layers on two
 * scales — `twoScalesSentence` over their y fields, left then right.
 *
 * TWO FIELDS OF ONE NAME ON TWO TABLES ("left is value, right is value") is
 * true and useless — a reader still cannot tell which edge is which, which is
 * the one thing this sentence exists to fix. Named only where they collide (a
 * shared field name draws the same bare label at both edges too, so naming it
 * everywhere a def happens to pick two well-named fields would say the layer
 * id where nobody needed it) — the layer id beside the field, the same way
 * {@link nameList} already quotes a layer id to tell two "the same" things
 * apart.
 */
function frameWords(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | undefined {
  if (framed.length < 2 || frameGuide(frame) !== 'per-layer') return undefined;
  const own = framed.filter((f) => ownY(f, frame));
  if (own.length !== 2 || sharedOn(frame, 'y') !== undefined) return undefined;
  // both bind their y (that is what `ownY` asked first), so each has a field to name
  const fieldOf = (f: FramedLayer): string => f.layer.encodings[f.facts.channels.y]!;
  const [left, right] = [own[0]!, own[1]!];
  const [leftField, rightField] = [fieldOf(left), fieldOf(right)];
  const collide = leftField === rightField;
  const label = (f: FramedLayer, field: string): string => (collide ? `"${field}" on layer "${f.layer.layerId}"` : field);
  return twoScalesSentence(label(left, leftField), label(right, rightField));
}

/**
 * A split line with its default settings lays its legend INSIDE its own box, which moves its
 * plot top off every other layer's — the one thing a chart does to its own
 * margin that the frame cannot see. Refused rather than drawn a few pixels
 * high.
 */
function colouredLineRefusal(framed: readonly FramedLayer[]): string | null {
  for (const f of framed) {
    if (!f.facts.legendInBox) continue;
    const field = f.layer.encodings['color'];
    if (field === undefined) continue;
    const series = new Set(f.layer.rows.map((row) => String(cellOf(row, field))));
    if (series.size > 1) {
      return `layer "${f.layer.layerId}" is a ${f.kind} split into ${String(series.size)} series: its legend sits inside its own box and moves its plot top off the frame's. Draw one series per layer, or give it a frame of its own.`;
    }
  }
  return null;
}

/**
 * The CHANNELS a stack's axis is bound on, in declaration order, first-seen: one
 * name when every mark agrees (`x`, or `y`), and TWO on x when a bar — whose x
 * is its `category` channel — stands with a mark whose x is `x`. The def shares
 * CHANNELS, and an axis is where the marks' channels MEET: `LayerFacts.channels` is
 * what knows a bar's `category` is its x, so this is the one place that can say
 * two names are one axis.
 */
function axisChannels(framed: readonly FramedLayer[], axis: 'x' | 'y'): readonly string[] {
  return [...new Set(framed.map((f) => f.facts.channels[axis]))];
}

/**
 * THE ONE DOOR to a stack's shared axis: the channels it is bound on and the
 * resolution the host folded for them — or nothing where it was not shared.
 *
 * ONE name: that channel's resolution, as it always was. TWO names (a bar's
 * `category` beside a line's `x`): one band, when BOTH were folded as
 * categories — the two lists become one order the way `fullBandOrder` already
 * folds every layer's own rows in, first name first, the second's categories
 * appended (`bandOrder`), so a bar's "Formal" and the line's "Formal" are one
 * slot. Anything else under two names — one not folded, one a number — is not
 * one axis, and the stack gets the refusal that says so.
 */
function sharedAxis(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, axis: 'x' | 'y'): { readonly channels: readonly string[]; readonly resolved: SharedChannel } | undefined {
  const channels = axisChannels(framed, axis);
  const resolved = channels.map((channel) => sharedOn(frame, channel));
  const first = resolved[0];
  if (first === undefined) return undefined;
  if (channels.length === 1) return { channels, resolved: first };
  const bands = resolved.map((r) => bandsOf(r));
  if (bands.some((b) => b === undefined)) return undefined; // two names are one axis only as one band
  const domain = bands.slice(1).reduce<readonly string[]>((union, b) => bandOrder(union, b!), bands[0]!);
  return { channels, resolved: { ...first, scale: 'categorical', domain } };
}

/**
 * One shared channel as a SPAN a chart can scale by: its numbers, or a temporal
 * pair converted to the epoch milliseconds every chart positions dates on
 * (`epochOf`, the same function the charts use on their own rows). A category
 * list is not a span, and a date the parser cannot read is no axis at all.
 *
 * (`quantitativeDomain` above answers a different question — whether a channel
 * is a px-per-unit SUBSTRATE, which a date can never be.)
 */
function spanOf(channel: SharedChannel | undefined): readonly [number, number] | undefined {
  if (channel === undefined) return undefined;
  // WHAT THE QUANTITY CAN BE WINS OVER WHAT THESE ROWS REACH (law 14,
  // `ChannelResolution.bounds`): a torsion angle is −180…180 by definition, and an axis folded from the
  // residues that happen to be in the table draws one at 107° hard against the right edge, where it reads
  // as the edge of torsion space. The fold carries BOTH (`ResolvedChannel.bounds` beside `domain`), so
  // nothing is lost by preferring one here — and only on a QUANTITATIVE axis, because bounds are numbers
  // and the def door refuses them on a channel bound to anything else.
  // A DECLARED AXIS WITH NO SPAN TO FOLD (`UnfoldedDomain`) has only what was declared: its bounds, where
  // its column is a number (bounds on a date or a category axis are refused before any span is asked
  // for, `numberSettingRefusal`), or nothing, and then the mark draws on its own extent. No span is
  // invented for it.
  if (channel.scale === undefined) return channel.scaleKind === 'quantitative' ? channel.bounds : undefined;
  if (channel.scale === 'quantitative') return channel.bounds ?? channel.domain;
  if (channel.scale === 'categorical') return undefined;
  const lo = epochOf(channel.domain[0]);
  const hi = epochOf(channel.domain[1]);
  return lo === null || hi === null ? undefined : [lo, hi];
}

/** One shared channel as a BAND ORDER, when the frame folded it as categories. */
function bandsOf(channel: SharedChannel | undefined): readonly string[] | undefined {
  return channel !== undefined && channel.scale === 'categorical' ? channel.domain : undefined;
}

/**
 * THE FULL BAND ORDER a merged categorical x actually needs: the frame's own
 * fold, then every band layer's OWN categories not already in it, layer by
 * layer in declaration order — `bandOrder` applied progressively over the
 * whole stack, ONCE, before any chart sees a domain.
 *
 * WHY here, rather than leaving each chart's own `bandOrder` call to append
 * what its rows carry: a chart's band WIDTH is `plotWidth / bandCount`, so a
 * layer whose rows reach past the frame's fold would draw MORE bands, at a
 * NARROWER width, than the merged guide has ticks for — and every band, not
 * only the appended one, would drift off the axis it is meant to share (the
 * guide has no rows of its own to widen its ticks by; it only ever reads
 * `domain.categories`). Folding the union once and handing the SAME list to
 * the guide and to every layer turns each chart's own `bandOrder` call into a
 * no-op agreement instead of a second, narrower count.
 */
function fullBandOrder(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): readonly string[] | undefined {
  const given = bandsOf(sharedAxis(framed, frame, 'x')?.resolved);
  if (given === undefined) return undefined; // nothing merged on x — no union to keep, each layer keeps its own order
  // every layer here is a BAND by construction (`bandX` — a band mark, or a line whose x column is
  // categorical): `stackRefusal`'s band-over-run check already refused any stack that mixed a run
  // in, before this function is ever called. The filter is the same predicate, so it cannot drift.
  return framed
    .filter((f) => bandX(f, frame))
    .reduce<readonly string[]>((union, f) => {
      const field = f.layer.encodings[f.facts.channels.x];
      return field === undefined ? union : bandOrder(union, f.layer.rows.map((r) => slotName(cellOf(r, field)))); // "this layer never declared that axis" — the same silence `layerDomain` keeps
    }, given);
}

/**
 * THE FRAME'S OWN SCALES — the numbers its MERGED GUIDE is drawn from, taken
 * off the channels its layers' axes are bound on. The guide is the frame's
 * claim about the whole stack, so it reads the frame's fold; what each LAYER
 * is scaled by is narrower ({@link layerDomain}), and the two come from the
 * same `RenderState.frame` PLUS the same `categories` union ({@link fullBandOrder}),
 * so a tick can never disagree with a mark.
 */
function frameChartDomain(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined): ChartDomain {
  const on = (axis: 'x' | 'y'): SharedChannel | undefined => sharedAxis(framed, frame, axis)?.resolved;
  const x = spanOf(on('x'));
  // the raw fold: the guide widens it by the count's rule itself (`VizFrame.tsx · drawnSpan`). For the
  // layers that bind this y that is the span `sharedYSpan` hands them (a count that binds no y beside
  // them is refused, `countOffAxisRefusal`)
  const rawY = spanOf(on('y'));
  const y = frame?.y?.target === undefined ? rawY : sharedYSpan(framed, frame, rawY);
  const onAxis = (axis: 'x' | 'y'): readonly string[] => axisChannels(framed, axis);
  return { ...(frame?.y?.target === undefined ? {} : { yTarget: frame.y.target }), ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }), ...(categories === undefined ? {} : { categories }), ...transformAsk(frame, onAxis), ...zeroGuideAsk(frame, onAxis) };
}

/**
 * THE ZERO GUIDE ONE AXIS WAS ASKED FOR (law 12), as a `ChartDomain` fragment —
 * read off `RenderState.frame` and PASSED THROUGH, never decided here. Whether
 * zero is actually on the axis is the CHART's answer, against the domain it
 * drew on (`zeroGuideFor`, `../primitives/zeroGuide.ts`, its one owner); a door
 * that decided it here would be a second owner holding the wrong numbers, since
 * a layer handed no span draws its own extent.
 *
 * It rides on BOTH modes, because an independent channel's per-layer scale is
 * an axis too, and the whole key is ABSENT unless something asked — so a frame
 * that declares none hands out the object it always did.
 */
function zeroGuideAsk(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channelsOf: (axis: 'x' | 'y') => readonly string[]): Pick<ChartDomain, 'zeroGuide'> {
  const asked = (axis: 'x' | 'y'): boolean => channelsOf(axis).some((channel) => frame?.[channel]?.zeroGuide === true);
  const zeroGuide = { ...(asked('x') ? { x: true } : {}), ...(asked('y') ? { y: true } : {}) };
  return Object.keys(zeroGuide).length === 0 ? {} : { zeroGuide };
}

/**
 * WHICH CURVE EACH AXIS IS DRAWN ON (protocol 1.6) — read off `RenderState.frame`
 * and PASSED THROUGH, the twin of {@link zeroGuideAsk} and for the same reason:
 * the curve is the axis's own nature, declared once
 * (`ChannelResolution.transform`) and never folded, so there is nothing for this
 * door to decide.
 *
 * WHY IT EXISTS, recorded because its absence was a defect: the frame handed
 * every mark a span and no curve, so a def declaring a LOGARITHMIC channel got
 * a LINEAR axis through the generic frame renderer — a drawn lie, and the one
 * kind of picture change that is a fix rather than a regression. `VizFrame` was
 * already reading `domain.transform` for its merged guide (`curveOf`); nothing
 * was filling it.
 *
 * It rides on BOTH modes (an independent channel's per-layer scale is an axis
 * too) and the whole key is ABSENT unless something declared one, so a frame
 * that declares none hands out the object it always did. An axis bound on
 * SEVERAL channels takes the first curve declared among them, in
 * {@link axisChannels} order — one resolution per channel is the library's law,
 * so two answers for one axis cannot be declared through the def door.
 */
function transformAsk(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channelsOf: (axis: 'x' | 'y') => readonly string[]): Pick<ChartDomain, 'transform'> {
  const curve = (axis: 'x' | 'y'): ScaleKind | undefined => channelsOf(axis).map((channel) => frame?.[channel]?.transform).find((kind) => kind !== undefined);
  const [x, y] = [curve('x'), curve('y')];
  const transform = { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) };
  return Object.keys(transform).length === 0 ? {} : { transform };
}

/**
 * The frame's scales AS ONE LAYER RECEIVES THEM — and only for the channels
 * THAT layer binds. The frame never puts a number on an axis a layer never
 * declared: a bar that binds no y keeps its own count ceiling, because a value
 * span folded over somebody else's column is not this bar's height. `categories`
 * is the SAME union {@link frameChartDomain} drew its ticks from ({@link fullBandOrder}) —
 * never this layer's own narrower fold — so this layer's band count can never
 * outrun the guide's tick count.
 */
function layerDomain(f: FramedLayer, framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined, frameDraws: Readonly<Record<'x' | 'y', boolean>>): ChartDomain {
  const channels = f.facts.channels;
  const bound = (channel: string): SharedChannel | undefined => {
    if (f.layer.encodings[channel] === undefined) return undefined; // this layer never declared that axis
    const resolved = frame?.[channel];
    return resolved !== undefined && resolved.mode === 'shared' ? resolved : undefined;
  };
  const x = spanOf(bound(channels.x));
  // the span every reader of this y draws on: the count's, where a count reads it (`sharedYSpan`)
  const y = sharedYSpan(framed, frame, spanOf(bound(channels.y)));
  const boundCategories = bound(channels.x) === undefined ? undefined : categories;
  // the groups' one order, for a layer bound on `group` only (`groupDomain`)
  const groups = groupFieldOf(f.layer.encodings) === undefined ? undefined : groupDomain(framed, frame);
  // WHICH PAIR IS A DECLARATION (`ChartDomain.declared`): the one read off `bounds`. Only this door knows;
  // a chart told nothing says only that a mark stands outside the span it was given, and blames nobody
  const declares = (span: readonly [number, number] | undefined, channel: SharedChannel | undefined): boolean => span !== undefined && channel?.bounds !== undefined;
  const [declaredX, declaredY] = [declares(x, bound(channels.x)), declares(y, bound(channels.y))];
  const declared = declaredX || declaredY ? { declared: { ...(declaredX ? { x: true } : {}), ...(declaredY ? { y: true } : {}) } } : {};
  // the curve reaches a layer for the channels it BINDS — the same law as the spans above, and on both
  // modes, because an independent channel's per-layer scale is an axis too and still has to be the one the
  // def asked for
  const onBound = (axis: 'x' | 'y'): readonly string[] => (f.layer.encodings[channels[axis]] === undefined ? [] : [channels[axis]]);
  // WHO IS ASKED FOR THE ZERO GUIDE, and this is the ONE place it is decided. The guide is an axis's own
  // furniture, so it belongs to whoever draws that axis: where the frame draws the merged one it draws the
  // zero line for the stack too (`frameZeroes`, `../charts/VizFrame.tsx`), and asking the layers as well
  // would stack N identical lines — and N copies of the refusal sentence — on one pixel.
  //
  // WHY HERE AND NOT IN THE CHART'S `axes` FLAG, which is what used to carry it: `axes: false` is a
  // DENSITY decision at the chart's door (no room for tick labels) as often as it is "the frame draws
  // this one", and a chart cannot tell those apart. This door can: it is the one that decided which axes
  // the frame draws. So the chart now draws the guide it was asked for whatever `axes` says, and the ask
  // stops here for an axis that is not this layer's to draw.
  const zero = zeroGuideAsk(frame, (axis) => (frameDraws[axis] ? [] : onBound(axis)));
  return { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }), ...declared, ...(boundCategories === undefined ? {} : { categories: boundCategories }), ...(groups === undefined ? {} : { groups }), ...transformAsk(frame, onBound), ...zero };
}

/**
 * GROUPS ARE FRAME-WIDE: every grouped layer draws its groups in the frame's
 * one order and one set of colours, so the layers must agree on what a group
 * is. Two grouped layers bound to different columns would put two meanings in
 * one colour; values that print alike across layers (`1` in one, `"1"` in
 * another) would draw as one group, one hue, with no word. Both refuse the
 * frame in words, naming the layers.
 */
function groupsAcrossRefusal(framed: readonly FramedLayer[]): string | null {
  const grouped = framed.filter((f) => groupFieldOf(f.layer.encodings) !== undefined);
  if (grouped.length < 2) return null; // one grouped layer judges its own groups (`groupRefusal`)
  const layers = `layers ${groupWords(grouped.map((f) => `"${f.layer.layerId}"`))}`;
  const fields = [...new Set(grouped.map((f) => groupFieldOf(f.layer.encodings)!))];
  if (fields.length > 1) return `${layers} group by different columns (${groupWords(fields.map((field) => `"${field}"`))}) — one frame draws one set of groups, one colour each. Bind group to one column on every layer, or give each a frame of its own.`;
  const field = fields[0]!;
  const alike = alikeRefusal(readGroups(field, grouped.flatMap((f) => f.layer.rows.map((r) => cellOf(r, field)))), 'frame');
  return alike === undefined ? null : `across ${layers}: ${alike}`;
}

/**
 * THE GROUPS' ONE ORDER ON THIS FRAME (`ChartDomain.groups`): the frame's fold of
 * the `group` channel — a list whatever the column's type, over the table its
 * basis names (unfiltered by default) — then every group the grouped layers hold
 * that it does not name, sorted (`groupOrder`, the one owner). One list for
 * every grouped layer, so one group is one sub-slot and one hue on every layer
 * and under every filter. With no fold (a host that passed no frame) the
 * layers' own groups, sorted: they agree across layers and row orders, but a
 * group filtered away gives up its place.
 */
function groupDomain(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): readonly string[] {
  const cells = framed.flatMap((f) => {
    const field = groupFieldOf(f.layer.encodings);
    return field === undefined ? [] : f.layer.rows.map((r) => cellOf(r, field));
  });
  return groupOrder(bandsOf(sharedOn(frame, GROUP_CHANNEL)), cells);
}

/**
 * ONE GUIDE, OR ONE PER LAYER. Merged only while every channel the frame folded
 * asks for a merged guide: a chart draws BOTH its axes or neither (`axes` is one
 * prop), so a single `guide: 'per-layer'` channel gives every layer its own
 * pair. A frame that folded nothing has nothing merged to draw, and each layer
 * draws its own on its own extents — the honest `independent` picture.
 */
function frameGuide(frame: Readonly<Record<string, ResolvedChannel>> | undefined): 'merged' | 'per-layer' {
  const channels = Object.values(frame ?? {});
  return channels.length > 0 && channels.every((channel) => channel.guide === 'merged') ? 'merged' : 'per-layer';
}

/**
 * One axis of the merged guide, or nothing when that axis was not shared with a
 * MERGED guide — the frame draws only the axes that are its own. A shared y
 * whose guide is per-layer is the layers' to draw (each on its own edge of a
 * two-axis frame), so handing it to the frame too would draw one scale three
 * times.
 */
function frameAxisOf(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, axis: 'x' | 'y', label: string | undefined): FrameAxis | undefined {
  const shared = sharedAxis(framed, frame, axis);
  if (shared === undefined || shared.resolved.guide !== 'merged') return undefined;
  // the caller's own words win, as on a chart mounted directly (`xLabel`), and are never cut
  const title = label === undefined ? channelTitle(framed, shared.channels) : { text: label, declared: false };
  const field = oneField(framed, shared.channels);
  return { scale: kindOf(shared.resolved), ...(title === undefined ? {} : { label: title.text, ...(title.declared ? { declared: true } : {}) }), ...(field === undefined ? {} : { field }) };
}

/** The one field every layer binding any of the axis's channels agrees on; none when they bind two, or none at all. */
function oneField(framed: readonly FramedLayer[], channels: readonly string[]): string | undefined {
  const fields = new Set(framed.flatMap((f) => channels.map((channel) => f.layer.encodings[channel])).filter((field): field is string => field !== undefined));
  return fields.size === 1 ? [...fields][0] : undefined;
}

/**
 * The title a merged axis carries: the one field every layer binding any of the axis's channels agrees on
 * (an axis of two fields has no single name), titled by the built-in charts' one owner (`axisTitleOf`) with
 * what each of those layers was handed for its own table (`RenderLayer.fieldLabels`, 2.3). Two layers whose
 * tables declare different words for that field have no single title either: the field's name stands.
 */
function channelTitle(framed: readonly FramedLayer[], channels: readonly string[]): AxisTitle | undefined {
  const field = oneField(framed, channels);
  if (field === undefined) return undefined;
  const titles = framed.filter((f) => channels.some((channel) => f.layer.encodings[channel] === field)).map((f) => axisTitleOf(field, f.layer.fieldLabels));
  return titles.every((t) => t.text === titles[0]!.text) ? titles[0]! : { text: field, declared: false };
}

/**
 * EACH AXIS AS LAW 4 READS IT (`./layers/extent.ts` · `widenedFrame`): the
 * channels it is bound on, and the axis a value placed by its data value
 * stands on — the stack's shared resolution of it, the band's one order, and
 * a count's floor at zero (`countSpan`, which the frame draws a count's y
 * from) — judged by the one owner the notes layer draws by
 * (`./layers/placeable.ts` · `valueAxis`).
 */
function frameAxes(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined, categories: readonly string[] | undefined): Readonly<Record<'x' | 'y', ExtentAxis>> {
  const shared = sharedAxes(framed, frame);
  const counts = framed.some((f) => f.facts.countY);
  return {
    x: { channels: axisChannels(framed, 'x'), on: valueAxis(shared.x, 'x', categories) },
    y: { channels: axisChannels(framed, 'y'), on: valueAxis(shared.y, 'y', categories, counts) },
  };
}

/** The stack's shared resolution of each axis, under the axis's own name — what the notes layer places on (`./layers/axisPlacement.ts`). */
function sharedAxes(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): Readonly<Record<string, ResolvedChannel>> {
  return Object.fromEntries(AXES.flatMap((axis) => {
    const shared = sharedAxis(framed, frame, axis);
    return shared === undefined ? [] : [[axis, shared.resolved]];
  }));
}

/**
 * THE FOLD AS ONE LAYER IS HANDED IT (`MarkDraw.frame`): the channels this
 * layer binds and no other — the `layerDomain` law again, so a scale folded
 * over somebody else's column says nothing about an axis this layer never
 * declared. A line asks it whether its x is a band.
 */
function boundFold(f: FramedLayer, frame: Readonly<Record<string, ResolvedChannel>> | undefined): Pick<MarkDraw, 'frame'> {
  return frame === undefined ? {} : { frame: Object.fromEntries(Object.entries(frame).filter(([channel]) => f.layer.encodings[channel] !== undefined)) };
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
              render: (draw) =>
                layerElement(f.adapter, f.spec, {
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
                }, { layerId: f.layer.layerId, kind: f.kind, description: f.description }),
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
