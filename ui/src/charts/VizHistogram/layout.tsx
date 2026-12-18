import type { VizHistogramProps } from './types.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { useFrameYFormat, withYTarget } from '../../primitives/yTarget.js';
import { boundField } from '../binding.js';
import { axisTitleOf } from '../axisTitle.js';
import { useMemo } from 'react';
import { completeBin } from '../positions/aggregates.js';
import { type BinGeom, toGeoms, inEdgeOrder, edgePos, pressedRange, isRangeInForce } from '../histogramBins.js';
import { type GroupPlan, overlaidBins } from '../groups/plan.js';
import { sharedBins } from '../groups/steps.js';
import { domainOr, scaleFor, countSpan, type OutsideAsk, dateOfEpoch, linearScale } from '../../primitives/scales.js';
import { HISTOGRAM_PAD as PAD } from '../chartPads.js';
import { overlayNotes } from '../groups/OverlaidBins.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { groupKeyLayout } from '../groups/GroupKey.js';
import { noteRoom } from '../frameWarnings/MarginNotes.js';
import { highlightedParts } from '../share/index.js';
import { forField } from '../lineSelection/selection.js';
import { selfSelectedInterval } from '../../contract/selection.js';
import { finiteBound, endValue } from '../../primitives/rangeInForce.js';
import type { ChartEmission } from 'vizfootprint/selection';

export function useHistogramLayout(props: VizHistogramProps) {
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'histogram',
    data: input,
    countLabel = 'rows',
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 420,
    height = 340,
  } = props;
  // ONE binding for the x channel — the session's when it named one, this chart's
  // own `field` otherwise; label, accessible name and emit all use it.
  const field = boundField(encoding, 'x', props.field ?? 'value');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const title = axisTitleOf(field, columns, props.label, props.fieldLabels, props.measurement?.unit);
  const label = title.text;

  // WHICH CURVE THE BIN AXIS IS DRAWN ON. Only x: this chart's y is a COUNT read as a length from a
  // baseline, and on a logarithmic axis a bar four times as long is not four times the value (the
  // def door's law 11c, `zeroAnchorsChannel`) — so `transform.y` is ignored. Log-spaced bins on x
  // are exactly the legitimate case that law leaves open.
  const given = useMemo(() => input.filter(completeBin), [input]);
  const noValue = input.length - given.length;
  const xKind = props.domain?.transform?.x;
  // GROUPED (`groupField`): the groups in the order the frame gave (`domain.groups`), else sorted, and the bins
  // drawn — one per group and pair of edges — with the rest said, or the chart refused when the groups'
  // edges differ (`./groups/plan.ts`, the one owner the adapter's words read too). Ungrouped, the bins as given.
  const placed = useMemo((): { readonly geoms: readonly BinGeom[]; readonly excluded: number; readonly overlay?: GroupPlan<BinGeom> } => {
    if (props.groupField === undefined) return toGeoms(given, xKind);
    const { plan, excluded } = overlaidBins(props.groupField, given, props.domain?.groups, xKind);
    return { geoms: plan.marks, excluded, overlay: plan };
  }, [given, xKind, props.groupField, props.domain?.groups]);
  const { geoms, excluded, overlay } = placed;
  const groupRead = overlay?.read;
  // THE BUCKETS a reader presses and the axis spans: one per pair of edges, IN EDGE ORDER, whatever order the
  // host gave them in (which bucket is last decides whether a press keeps its top edge, `pressedRange`).
  // Ungrouped they are the bins as given, sorted; grouped, the distinct edges of every group's bins (`./groups/steps.ts`)
  const spans = groupRead === undefined ? inEdgeOrder(geoms) : sharedBins(geoms);
  // the frame's domain when a frame gave one, the buckets' own span otherwise (../primitives/scales.ts).
  // No bins at all under a LOGARITHMIC axis falls back to [0, 0] rather than the ordinary [0, 1]: every
  // surviving `geom`'s edges are already positive (`toGeoms` filtered them), so [0, 1] here could only
  // ever be this empty placeholder — and handed to `logDomain` as a real span, its `1` would be read as
  // a genuine positive high bound instead of "nothing was placeable at all" (see `extentFor`'s doc).
  const [d0, d1] = domainOr(
    props.domain?.x,
    spans.length > 0 ? [spans[0]!.p0, spans[spans.length - 1]!.p1] : xKind === 'log' ? [0, 0] : [0, 1],
    xKind,
  );
  const x = scaleFor(xKind)(d0, d1, PAD.l, width - PAD.r);
  const axes = props.axes ?? true;

  // the frame's ceiling when a frame gave one (never below 1, so a bin always has height), this chart's own
  // maximum otherwise. Through `countSpan` (zero up to the ceiling, never below one; `domainOr` inside it holds the guard): a ceiling that is
  // not a finite number is not a ceiling, and scaling by it would draw every bin at nothing.
  const max = countSpan(props.domain?.y, withYTarget([0, Math.max(...geoms.map((g) => g.count))], props.domain?.yTarget, 'count'))[1];
  // …and the words for a bin outside the span it was GIVEN (`outsideNotes`, the one owner): on x a bin
  // that starts before the span or ends after it, on y a bin taller than the ceiling. Each is drawn at
  // its true place, which is past the plot's edge, so the count is what says it is there.
  const dated = geoms.length > 0 && typeof geoms[0]!.x0 === 'string';
  const outsideAxes: OutsideAsk[] = [
    { channel: 'x', given: props.domain?.x, values: geoms.map((g) => [g.p0, g.p1] as const), noun: ['bin', 'bins'], undeclared: true, ...(xKind === undefined ? {} : { kind: xKind }), ...(dated ? { format: dateOfEpoch } : {}) },
    { channel: 'y', given: props.domain?.y, values: geoms.map((g) => g.count), count: true, noun: ['bin', 'bins'], undeclared: true },
  ];
  const groupNotes = overlay === undefined ? [] : overlayNotes(overlay, given);
  const notes = { excluded, noValue, ...(groupNotes.length === 0 ? {} : { groups: groupNotes }) };
  const { excluded: unheld, noValue: missing, outside, hasOutside, grouped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notes);
  // the top margin grows only when this chart draws more than one note line itself (`noteRoom`), decided
  // before the plot is laid out, so the first render is already right; a grouped chart standing alone
  // draws its key below its notes (a frame draws it beside the plot)
  const keyAt = (w: number) => (groupRead !== undefined && props.groupKey !== false ? groupKeyLayout(groupRead, w - PAD.l - PAD.r, 'outline') : undefined);
  /** The plot's top at a width: the notes' room, then the key's rows (a function, so the room check reads the same layout). */
  const topAt = (w: number, room: number): number => { const k = keyAt(w); return k === undefined ? PAD.t + room : PAD.t + room + k.height; };
  const key = keyAt(width);
  const keyTop = PAD.t + noteRoom(groups);
  const top = topAt(width, noteRoom(groups));
  const plot = height - top - PAD.b;
  const plotBottom = height - PAD.b;
  const countHeight = linearScale(0, max, 0, plot);
  const y = (count: number) => plotBottom - countHeight(count);
  // THE HIGHLIGHTED PART of each bin, by the one rule every chart reads it with (`./share`): what the
  // host sent on the bin, its total, and the pixels between its edges, which is the room its label has
  // (overlaid outlines draw no highlighted part: `overlayNotes` says so when a host sent one)
  const hl = highlightedParts(groupRead === undefined ? geoms.map((g) => ({ sent: g.highlightCount, total: g.count, slot: x(g.p1) - x(g.p0) })) : [], ['bin', 'bins'], countLabel);
  // said in the chart's name, not drawn: the note line is the tallest bin's label line (`./share` · `unknownInName`)
  const named = [...outside, ...hl.inName, ...grouped];

  // the view's OWN live interval, from the addressable fold — the outline and
  // the click-again-clear comparison both ride it (never local state)
  const selection = props.measurement ? forField(props.selection, field) : props.selection;
  const own = selection ? selfSelectedInterval(selection) : null;
  // a bound is placed as every chart places one: an ISO date by its epoch, a number only when it is finite
  // (`finiteBound`), so a clause that cannot be placed outlines no bin
  const placeBound = (bound: unknown): number | null => (typeof bound === 'string' ? edgePos(bound) : finiteBound(bound));
  // an end that leaves its value out is placed at its value (`endValue`): the outline covers the bins inside the range
  const ownLo = own ? placeBound(endValue(own[0])) : null;
  const ownHi = own ? placeBound(endValue(own[1])) : null;
  const isSelected = (g: BinGeom): boolean => ownLo !== null && ownHi !== null && g.p0 >= ownLo && g.p1 <= ownHi;

  const clearedEmission = (): ChartEmission => ({ rawValue: null, encoding: { kind: 'interval', field } });
  // a press on bucket `at` lands the bin rule as a range (`pressedRange`): `[x0, { exclusive: x1 }]`, the last
  // bucket `[x0, x1]` — so the rows it selects are the rows the bar counts
  // (every bucket a press reaches is one of `spans`: the bars drawn ungrouped, the shared buckets grouped, the tap's hit)
  const pressOf = (g: BinGeom): readonly [unknown, unknown] => pressedRange(spans, spans.indexOf(g));
  // THE ONE TEST of what a press on a bucket does: it clears when the range it lands is the range in force.
  // The words ("click to clear") and `aria-pressed` say this; the outline (`isSelected`) is where the bar is drawn
  const pressClears = (g: BinGeom): boolean => isRangeInForce(own, pressOf(g));
  return {
    pressOf, own, onEmit, clearedEmission, field, dated, selection, x, xKind, label, placeBound,
    columns, spans, top, plot, width, onReencodeRequest, max, y, frameFormat, plotBottom,
    groupRead, geoms, countHeight, given, viewId, countLabel, input, overlay, height, linesAt,
    notes, topAt, axes, d0, d1, view, hasOutside, onReencode, report, unheld, missing, named,
    isSelected, pressClears, hl, title, groups, key, keyTop, fits, encoding,
  } as const;
}
