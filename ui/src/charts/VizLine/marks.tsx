import {
  evenSlices, useSliceSelections, useSliceHovers, type PathBuilder, pathPieces,
  type MarkBuilder, useMarkDraw,
} from '../markLayers/index.js';
import {
  markHover, type DrawnMarks, useHoverVoice, type MarkHover, wholeHover, joinedHover,
  hoverWords, hoverClass, hoverAttrs, distinctIds,
} from '../hover/index.js';
import type { VizLineProps } from './types.js';
import type { useLineScales } from './scales.js';
import { useSeriesControls, FrameLegendActions } from '../lineSelection/controls.js';
import { useRef, useContext, useMemo, useCallback } from 'react';
import { forField } from '../lineSelection/selection.js';
import { selectedSet, markClass } from '../../primitives/useSelection.js';
import { setAsDrawn } from '../../primitives/heldValues.js';
import { selfSelectedInterval } from '../../contract/selection.js';
import { positionTest } from '../../primitives/rangeInForce.js';
import { lineBrush } from '../line/brush.js';
import { axisTitleOf } from '../axisTitle.js';
import { useHorizontalBrush } from '../../primitives/brush.js';
import { useReencodePicker } from '../../primitives/reencode.js';
import { dateTickLabel } from '../line/timeLabels.js';
import type { AxisTick } from '../../primitives/Axis.js';
import { namesTicks, MIN_PLOT } from '../tickFit.js';
import {
  TICK_CHAR_PX, type RoundTick, ticksThatFit, logTicks, logTickLabel, roundTicksThatFit,
  scaleFor, bandCentre, labelsFit, bandWidth,
} from '../../primitives/scales.js';
import { ticksOn } from '../../primitives/nothingDrawn.js';
import { zeroGuideFor } from '../../primitives/zeroGuide.js';
import { lineColor } from '../lineLegend/series.js';
import { useMarkScreen, markOutline } from '../markScreen.js';
import { markerPoints } from '../lineDots/markers.js';
import { type SeriesPoint, sectionKey } from '../line/geometry.js';
import { lineMarkId, lineMarks } from '../line/nearby.js';
import { measurementWords } from '../measurement.js';
import { meanText, numberText } from '../../primitives/amount.js';
import { lineEndLabels } from '../lineEnds/labels.js';
import { plotRoomRefusal } from '../refusal/plotRoom.js';
import { useNearbyMarks } from '../nearby/index.js';

/** The slices a chart is drawn in when it is told nothing else. */
const DEFAULT_SLICES = evenSlices();
/** What the view's own clause lays on a point, by its code (`MarkLook.selection`): nothing, the outline of a kept value, the outline of an excluded one (`markClass`). */
const OUTLINES = ['', ' vzf-selected', ' vzf-excluded'];
/** The hover of a series nobody hovers and nobody listens to: it says and shows nothing. */
const UNHOVERED = markHover(undefined);

export function useLineMarks(props: VizLineProps, layout: ReturnType<typeof useLineScales>) {
  const {
    encoding, data, aggregate, withoutPoint, onEmit, names, dateField, kind, band, allMeans, x, xKind, positions, slot,
    slotRows, width, height, top, pad, xLabel, formatDate, columns, gestures, bottom,
    onReencodeRequest, windowX, bandLabels, slanted, row, textScale, banded, painted, y, yKind,
    vlo, vhi, zeroAsk, colorOf, placed, elo, ehi, viewId, valueField, yLabel, dateLayout, sided,
    linesAt, notesAt, layoutAt, drawX, drawY, view, drawEnd,
  } = layout;

  // THE VIEW'S OWN SET — read for the band's outlines and for the POLARITY a band drag keeps (`VizBar` ·
  // `endRun` passes the same `set.exclude`: a drag inside an exclude-set removes from it, it never flips).
  // With no `selection` it is the empty keep-set, so `markClass` returns '' and a run is untouched.
  const colorField = encoding.color ?? props.seriesField;
  const seriesField = props.selectSeries ? encoding.color : undefined;
  const controls = useSeriesControls(seriesField, data, props.selection, onEmit);
  // THE VOICE. The dots are not all drawn by every render (`./markLayers`), and a series' ids are listed
  // only when it has to say them, so the voice is told how to ask for a mark (`DrawnMarks`): a dot it
  // holds, or a series the pointer or the focus lands on. The answer is set below, once the points and
  // the draw are known.
  const drawnMark = useRef<DrawnMarks | undefined>(undefined);
  const voice = useHoverVoice(props.hover, (mark) => drawnMark.current?.(mark));
  const frameLegend = useContext(FrameLegendActions);
  const inlineActions = props.selectSeries && names.length > 0 ? controls.legendActions(names) : undefined;
  const keyActions = frameLegend ?? inlineActions;
  // (the clause is read once per selection, so what it outlines is decided once per selection too)
  const selection = props.selection;
  // A series or row key can share a category's spelling without selecting that x slot.
  const qualifyX = !!props.measurement || seriesField !== undefined || !!props.nearby?.field || !!selection?.rowOutline;
  const xSelection = useMemo(() => (qualifyX ? forField(selection, dateField) : selection), [qualifyX, selection, dateField]);
  const set = useMemo(() => selectedSet(undefined, xSelection), [xSelection]);
  const drawnSet = useMemo(() => setAsDrawn(set, slotRows), [set, slotRows]);
  // …AND THE RUN'S OWN LIVE INTERVAL, which closes the numeric arm's round trip: the clause a numeric
  // drag emitted comes back through the read door and the points inside it wear the outline
  // (`selfSelectedInterval`, the ONE owner of "what interval does this view itself hold" — the very
  // function `VizHistogram` reads for the same clause). A run of DATES asks for none, which is what
  // keeps that arm byte-identical with or without the prop.
  const ownSpan = useMemo(() => (kind === 'numbers' && xSelection !== undefined ? selfSelectedInterval(xSelection) : null), [kind, xSelection]);
  /**
   * LAYER 2, THE SELECTION (`./markLayers`). The outline a point earns from the view's OWN clause: its slot
   * on a band, its place in the interval on a numeric run, nothing on a run of dates. One code a point
   * (`OUTLINES`), decided again only when the clause or the data changes; `null` when it outlines nothing.
   */
  const outlineOf = useMemo(() => {
    if (band !== undefined) return set.values.length === 0 ? null : (mark: number): number => OUTLINES.indexOf(markClass(allMeans[mark]!.key, drawnSet));
    if (ownSpan === null) return null;
    // the range's own test (`positionTest`, the library's one owner of "is this value in the range"): an open
    // side claims everything on it, an end left out claims nothing at its value, and a bound that is not this
    // axis's own quantity claims NOTHING — so a string interval landed by someone else outlines no numeric point
    const holds = positionTest(ownSpan);
    return (mark: number): number => (holds(allMeans[mark]!.at) ? 1 : 0);
  }, [band, set, drawnSet, ownSpan, allMeans]);
  const nearbyOptions = seriesField === undefined ? props.nearby : undefined;
  const nearbyEnabled = nearbyOptions !== undefined;
  // The brush owns pointer capture. Resolve a tap against the committed draw below.
  function tapDot(target: EventTarget) { return nearby.onDotTap(target); }
  const { inForce, options } = lineBrush({
    x, xKind, kind, positions, band, slot, slotRows, width, height, top, pad,
    dateField, xLabel: xLabel + measurementWords(props.measurement), formatDate, xSelection, set, onEmit,
    titleOf: (field) => axisTitleOf(field, columns, undefined, props.fieldLabels).text,
    onMarkTap: nearbyEnabled ? tapDot : seriesField === undefined ? undefined : controls.tap,
  });
  const { svgRef, brush, handlers, edges: brushEdges, drop: dropBrush } = useHorizontalBrush(options);

  gestures.place(svgRef, { left: pad.l, right: width - pad.r, top, bottom, width, height });

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // Tick only visible positions. Choose precision from the actual labels,
  // then fit the middle one between the two inward-facing edge labels.
  const tickPositions = windowX === undefined ? positions : positions.filter((p) => p.at >= windowX[0] && p.at <= windowX[1]);
  const first = tickPositions[0];
  const last = tickPositions.at(-1);
  const middle = tickPositions[Math.round((tickPositions.length - 1) / 2)];
  const nameOf = (key: string): string => (kind === 'dates' ? formatDate(key) : key);
  const timeLabel = kind === 'dates' && !props.formatDate && first && last
    ? dateTickLabel(tickPositions.length > 2 ? [first.at, middle!.at, last.at] : tickPositions.map(p => p.at),
        tickPositions.length === 1 && first.key.length > 10)
    : undefined;
  const tickLabel = (p: typeof positions[number]): string => timeLabel ? timeLabel(p.at) : nameOf(p.key);
  const xAxisTicks: AxisTick[] = [...namesTicks(bandLabels, slanted, row, textScale)];
  if (!banded && first && last && painted) {
    const single = first.at === last.at;
    const leftLabel = tickLabel(first);
    const rightLabel = tickLabel(last);
    xAxisTicks.push({ position: x(first.at), label: leftLabel, textAnchor: single ? 'middle' : 'start' });
    if (tickPositions.length > 2) {
      const label = tickLabel(middle!);
      const center = x(middle!.at);
      const half = label.length * TICK_CHAR_PX / 2;
      if (center - half > x(first.at) + leftLabel.length * TICK_CHAR_PX + 8 &&
          center + half < x(last.at) - rightLabel.length * TICK_CHAR_PX - 8) {
        xAxisTicks.push({ position: center, label, textAnchor: 'middle' });
      }
    }
    if (!single) xAxisTicks.push({ position: x(last.at), label: rightLabel, textAnchor: 'end' });
  }
  // a LINEAR value axis is ticked at round values inside the span it drew (`roundTicks`), each labelled
  // to the step's precision; a LOGARITHMIC one at decades, read off the scale's own clamped domain
  // (the span the marks were actually placed on) rather than the raw pair
  // …and only labels that do not touch are drawn: a coarser round step, or the decades that fit
  const lineYTicks = (sy: typeof y): readonly RoundTick[] =>
    yKind === 'log' ? ticksThatFit(logTicks(sy.domain[0], sy.domain[1], 4).map((value) => ({ value, label: logTickLabel(value) })), sy, 'height') : roundTicksThatFit(vlo, vhi, 4, sy, 'height');
  // WITH NO POINT PAINTED the value axis is ticked only over a span the host gave (`ticksOn`)
  const tickY = ticksOn(painted, props.domain?.y, yKind);
  const yTicks = tickY ? lineYTicks(y) : [];

  // ZERO IS A PLACE ON THE AXIS (law 12), and on a line it is a place on the VALUE axis only: a difference,
  // a log ratio or a z-score over time crosses zero and the sign is the reading. Its x does not take one —
  // a run of dates has no zero a reader reads a sign from (an epoch's is 1970, an accident of the encoding)
  // and a band of categories has no zero at all — which is the same channel list `transform` already keeps
  // here, and the def door refuses a `zeroGuide` on a line's x by name (`drawsZeroGuide`).
  //
  // IT IS NOT GATED ON `drawY`, AND THE OLD RULE THAT GATED IT WAS WRONG — the argument is written out
  // once, at `VizScatter`'s own guide: `axes: false` is a DENSITY decision (no room for tick labels), not
  // "this chart has no axis", and a tick label needs room to be legible where a line at zero needs one
  // pixel. Who ELSE might draw it is decided where that is known — a frame drawing the merged guide does
  // not ASK its layers (`layerDomain`, `../contract/renderers.tsx`).
  const zeroY = zeroGuideFor({ ...zeroAsk, place: y });

  // The same colour is used by marks and their legend swatches.
  const seriesColor = (name: string | undefined): string => lineColor(name, colorOf, props.scaleHue);
  const showLegend = names.length > 0;
  // ── THE POINTS, AS THREE DRAWINGS (`./markLayers`) ──
  // A mark is a POINT (a placed mean): the chart's points are counted series after series, and a series is
  // a run of the plan, so a slice never joins two series.
  const rule = props.draw?.slices ?? DEFAULT_SLICES;
  const plan = useMemo(() => rule.plan(placed.map((s) => s.points.length)), [rule, placed]);
  /** Where each series' first point stands among all the chart's points. */
  const bases = useMemo(() => {
    const firsts: number[] = [];
    let count = 0;
    for (const s of placed) {
      firsts.push(count);
      count += s.points.length;
    }
    return firsts;
  }, [placed]);
  // WHERE A POINT IS PUT: the two scales above, kept for as long as the spans and the plot's box are the same
  const [left, right] = [pad.l, width - pad.r];
  const place = useMemo(() => {
    const sx = scaleFor(xKind)(elo, ehi, left, right);
    return { x: (at: number): number => (banded ? bandCentre(left, slot, at) : sx(at)), y: scaleFor(yKind)(vlo, vhi, bottom, top) };
  }, [xKind, elo, ehi, left, right, banded, slot, yKind, vlo, vhi, bottom, top]);
  // the colour each series is drawn in, kept by VALUE: a `colorOf` made anew on every render that answers
  // the same colours is the same picture
  const asked = placed.map((s) => seriesColor(s.name));
  const strokeKey = asked.join('\u0000');
  const strokes = useMemo(() => asked, [strokeKey]);
  // LAYER 2, THE SELECTION: the view's own outline on each point (`outlineOf`, above)
  const selections = useSliceSelections(plan, outlineOf);
  // LAYER 3, THE HOVER: the points a hovered row id names, through the index of row ids …
  const rowIdsOf = useCallback((mark: number) => allMeans[mark]!.ids, [allMeans]);
  const rowsOf = useCallback((mark: number) => allMeans[mark]!.n, [allMeans]);
  const { hovers } = useSliceHovers(plan, props.hover, rowIdsOf, rowsOf);
  // … and each SERIES' hover, which is the sum of its hovered points' (`joinedHover`). What the series
  // holds as a whole is read once per data and only when it is first needed: its row count by the first
  // hover on it, and its ids (`wholeHover`: the costly list) only when it has to SAY them, to a pointer
  // or a focus on it. A series nobody hovers keeps the hover it had, so its paths are left alone.
  const voiced = props.hover?.say !== undefined;
  const wholeOf = useMemo(() => {
    const kept: (Pick<MarkHover, 'ids' | 'rows' | 'listed'> | undefined)[] = [];
    return (run: number): Pick<MarkHover, 'ids' | 'rows' | 'listed'> => (kept[run] ??= (() => {
      const { points } = placed[run]!;
      let listed = 0;
      let rows = 0;
      for (const p of points) {
        listed += p.ids.length;
        rows += p.n;
      }
      return wholeHover(() => points.flatMap((p) => p.ids), listed, rows);
    })());
  }, [placed]);
  const lines = useMemo(() => {
    const parts = placed.map((): MarkHover[] => []);
    for (const [slice, marks] of hovers) parts[plan.slices[slice]!.run]!.push(...marks.values());
    return parts.map((hovered, run) => (hovered.length > 0 ? joinedHover(wholeOf(run), hovered) : UNHOVERED));
  }, [hovers, plan, placed, wholeOf]);
  // a handler the voice gave out stays good across renders, so the marks keep theirs; they are made again
  // only when the port gains or loses its voice
  const speak = useRef(voice);
  speak.current = voice;
  // LAYER 1, ALL THE POINTS: each series' paths and dots, one spelling of each. They are the same functions
  // for as long as the data, the encoding and the plot's size are the same, and the layers keep everything
  // they built for as long (`MarkSlices`, `PathSlices`).
  const dots = props.dots;
  const measurement = props.measurement;
  // a line of source rows already says its statistic in its own label (`../observations/measureWords.ts`)
  const reading = aggregate ? yLabel : 'mean ' + yLabel;
  const isMean = !measurement && (aggregate === undefined || aggregate === 'mean');
  const screenMark = useMarkScreen(props.screen, svgRef, ['line', viewId, dateField, valueField, colorField, kind], data.length + withoutPoint);
  const layer = useMemo(() => placed.map((s, run) => {
    const base = bases[run]!;
    const count = s.points.length;
    // where each of its runs starts, counted within the series
    const starts: number[] = [];
    let start = 0;
    for (const joined of s.runs) {
      starts.push(start);
      start += joined.length;
    }
    // which of its points carry a dot (`markerPoints`, the one owner): all, none, or the ends of each run
    const shown = markerPoints(dots, s.points, s.runs);
    const some = shown === s.points ? undefined : new Set(shown);
    const marked = (p: SeriesPoint): boolean => some === undefined || some.has(p);
    const seriesMark = JSON.stringify(['series', s.name ?? null]);
    const stroke = strokes[run]!;
    // each slice's stretches of path, spelled once: a hover changes a path's look, never its geometry
    const geometry = new Map<number, readonly string[]>();
    const paths: PathBuilder = (slice, line) => {
      const pieces = pathPieces(starts, count, slice.from - base, slice.to - base);
      let spelled = geometry.get(slice.from);
      if (spelled === undefined) {
        spelled = pieces.map(({ from, to }) => s.points.slice(from, to)
          .map((p, i) => `${i ? 'L' : 'M'}${place.x(p.at)},${place.y(p.mean)}`).join(' '));
        geometry.set(slice.from, spelled);
      }
      const lineSaid = hoverWords(line);
      return pieces.map((piece, at) => (
        <path
          key={piece.from}
          className={`vzf-line-path${hoverClass(line)}`}
          {...hoverAttrs(line)}
          {...speak.current.pointerAsked(seriesMark)}
          d={spelled[at]}
          stroke={stroke}
        >{lineSaid === undefined ? null : <title>{`${s.name ?? yLabel} · ${lineSaid}`}</title>}</path>
      ));
    };
    const dot: MarkBuilder = (mark, look) => {
      const p = s.points[mark - base]!;
      if (!marked(p)) return null;
      const hovered = look.hover ?? markHover(undefined, p.ids, p.n);
      const said = hoverWords(hovered);
      const cx = place.x(p.at);
      const cy = place.y(p.mean);
      const name = nameOf(p.key) + (s.name ? ' · ' + s.name : '');
      const words = measurement
        ? `${measurement.statistic} ${yLabel} ${numberText(p.mean)}`
        : `${reading} ${isMean ? meanText(p.mean) : numberText(p.mean)} (${numberText(p.n)} row${p.n === 1 ? '' : 's'})`;
      return (
        <circle key={sectionKey(p.section, p.key)}
          data-vzf-nearby={nearbyEnabled ? lineMarkId(s.name, p) : undefined}
          ref={cx >= left && cx <= right && cy >= top && cy <= bottom ? screenMark?.({
            address: [s.name, p.section, p.key], label: name + (aggregate ? ' · ' + reading : measurementWords(measurement)), measure: p.mean,
            outline: markOutline(look.selection !== 0, look.selection === 2), rows: p.n, ...(isMean && { mean: true }),
          }) : undefined}
          className={`vzf-line-dot${OUTLINES[look.selection]!}${hoverClass(hovered)}`} {...hoverAttrs(hovered)} {...(voiced ? speak.current.pointer(hovered, JSON.stringify(['dot', s.name ?? null, sectionKey(p.section, p.key)])) : {})} cx={cx} cy={cy} r={3.5} fill={stroke}>
          <title>{`${name} · ${words}${said === undefined ? '' : ' · ' + said}`}</title>
        </circle>
      );
    };
    // whether the series draws anything at all: a path, or a dot
    return { paths, dot, marked, visible: s.runs.some((joined) => joined.length > 1) || (dots !== 'none' && count > 0) };
    // (`nameOf` is `kind` and `formatDate`)
  }), [placed, bases, dots, measurement, isMean, aggregate, strokes, place, yLabel, kind, formatDate, voiced, screenMark, nearbyEnabled, left, right, top, bottom]);
  /** A series' place by its name, and a dot's among its points by its key: read once per data, a series at a time, when the voice first asks. */
  const { runOf, dotAt } = useMemo(() => {
    let runs: Map<string | null, number> | undefined;
    const keys: (Map<string, number> | undefined)[] = [];
    const runOf = (name: string | null): number | undefined => (runs ??= new Map(placed.map((s, r) => [s.name ?? null, r]))).get(name);
    const dotAt = (name: string | null, key: string): { readonly run: number; readonly at: number } | undefined => {
      const run = runOf(name);
      if (run === undefined) return undefined;
      const at = (keys[run] ??= new Map(placed[run]!.points.map((p, i) => [sectionKey(p.section, p.key), i]))).get(key);
      return at === undefined ? undefined : { run, at };
    };
    return { runOf, dotAt };
  }, [placed]);
  const labelPlot = useMemo(() => ({ left, right, top, bottom }), [left, right, top, bottom]);
  const endLabels = props.endLabels;
  const everyLabel = useMemo(() => (endLabels ? lineEndLabels(placed, dots !== 'none', place.x, place.y, labelPlot) : undefined), [endLabels, placed, dots, place, labelPlot]);
  // a size that leaves the date-order band no plot beneath it draws no chart (`DateOrderRefusal`, below)
  const noPlot = dateLayout.height > 0 && bottom - top < MIN_PLOT;
  const legendDescription = Array.isArray(props.legend) && names.length ? `Series in legend: ${names.join(', ')}` : undefined;
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  // The labels this chart draws along a run's x, on a plot `length` long: its first and last (its middle label
  // is drawn only where it fits), anchored inward at the two ends of the run. Asked of the run spanning the
  // plot, which is what the size decides; a declared axis wider than the run places them by the data, at any
  // size. A band's labels slant and shorten to their slots (`fitTick`) and crowded slots are drawn and said
  // (`crowdedMarksNote`), so a band asks only the length.
  const xLabelsFit = (length: number): boolean => {
    if (banded || !first || !last || first.at === last.at) return true;
    const ends = [first, last].map((p, i) => ({ value: i * length, label: tickLabel(p) }));
    return labelsFit(ends, (v) => v, 'width', [0, length]);
  };
  // A repeated x would turn a host statistic into a mean of statistics.
  const duplicate = useMemo(() => !!measurement && allMeans.some(point => point.n > 1), [measurement, allMeans]);
  const cramped = noPlot ? undefined : duplicate
    ? 'Provide one measurement per horizontal position and series.'
    : plotRoomRefusal('line chart', { width, height }, {
    // the margins at a size, by the one layout above, with the notices that size has
    layoutAt: (at) => {
      const slotWidth = band === undefined ? 0 : bandWidth(sided.l, at.width - sided.r, band.length);
      const lines = linesAt(notesAt(slotWidth));
      const laid = layoutAt(at.width, at.height, lines.room, slotWidth);
      return { plot: { width: at.width - laid.pad.l - laid.pad.r, height: at.height - laid.top - laid.padB }, entries: lines.entries };
    },
    labelsFit: {
      ...(drawX ? { width: xLabelsFit } : {}),
      ...(drawY ? { height: (length: number) => { const sy = scaleFor(yKind)(vlo, vhi, top + length, top); return labelsFit(lineYTicks(sy), sy, 'height'); } } : {}),
    },
  }, view);
  // THE DRAW: whole in one pass up to `WHOLE_DRAW_MARKS` points, in slices past it. A chart refused for
  // room draws no point, so it has no draw (`null`): a draw still running for its old size is cancelled.
  const draw = useMarkDraw(noPlot || cramped !== undefined ? null : plan, layer, drawEnd, { ...props.draw, scope: svgRef });
  const readNearby = useCallback(() => lineMarks(placed, layer, draw.marks, place), [placed, layer, draw.marks, place, viewId, dateField, valueField, colorField]);
  const nearby = useNearbyMarks(nearbyOptions, readNearby, { left, right, top, bottom, width, height }, dropBrush, { onEmit, selection, ready: draw.status === 'whole' && painted > 0 && dots !== 'none' });
  drawnMark.current = (mark) => {
    // the chart's two names: `['series', name]` and `['dot', name, key]`
    const [what, name, key] = JSON.parse(mark) as readonly [string, string | null, string];
    if (what === 'series') {
      // a series says its ids only when it is asked (`pointerAsked`, `focusAsked`): they are listed here, the first time
      const run = runOf(name);
      // not a series of this data. One the draw has not reached is said all the same: its group is
      // there to take the focus from the first frame, as it always was
      if (run === undefined) return undefined;
      const { ids } = wholeOf(run);
      return ids.length === 0 ? undefined : ids;
    }
    const found = dotAt(name, key);
    // not a dot of this data, or a dot the draw has not reached
    if (found === undefined || bases[found.run]! + found.at >= draw.marks) return undefined;
    const p = placed[found.run]!.points[found.at]!;
    const ids = layer[found.run]!.marked(p) ? distinctIds(p.ids) : [];
    return ids.length === 0 ? undefined : ids;
  };
  return {
    draw, everyLabel, svgRef, left, right, tickY, place, layer, noPlot, cramped, controls,
    keyActions, selection, colorField, nearby, dots, voiced, tickPositions, legendDescription,
    brushEdges, seriesField, inForce, handlers, dropBrush, xAxisTicks, yTicks, zeroY, lines, voice,
    plan, selections, hovers, labelPlot, showLegend, seriesColor, inlineActions, brush, openPicker,
    pickerChannel, closePicker,
  } as const;
}
