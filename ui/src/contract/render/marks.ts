import type { Renderer } from '../types.js';
import { barMark, type BarRendererOptions } from '../barMark.js';
import { pointEmissionKinds, pointMark, type ScatterRendererOptions } from '../pointMark.js';
import { lineMark, type LineRendererOptions } from '../lineMark.js';
import { boxPlotMark, type BoxPlotRendererOptions } from '../boxPlotMark.js';
import { barLayer } from '../layers/bar.js';
import { boxPlotLayer } from '../layers/boxplot.js';
import { histogramLayer } from '../layers/histogram.js';
import { lineLayer } from '../layers/line.js';
import { pointLayer } from '../layers/point.js';
import { histogramMark, type HistogramRendererOptions } from '../histogramMark.js';
import { namedField } from '../../charts/share/index.js';
import { reactRenderer } from './react.js';
import { plainView } from './view.js';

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
