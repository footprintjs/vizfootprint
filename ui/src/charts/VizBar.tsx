/**
 * `<VizBar>` — a responsive SVG bar chart (count by category), click-to-select.
 * Controlled: bar heights come from `data` (host-aggregated counts — the
 * transform-ownership rule: this chart never bins or counts), the outline
 * from `selected`, OR — RP-1 — from the clause-addressable `selection`'s own
 * point clause when `selected` is omitted. A click emits the R3 POINT shape
 * `{ rawValue: category, encoding: { kind:'point' } }` — the chart never
 * builds a clause. The category axis label is an interactive affordance:
 * `onReencodeRequest` asks the HOST (contract mode); otherwise it opens the
 * built-in {@link EncodingPicker} for the categorical channel.
 *
 * A MARK A READER IS MEANT TO PRESS MUST BE REACHABLE. The drawn bar is a poor
 * target — 185 categories in a 940px pane make it ~5px wide, and a bar of 2 in
 * a chart of 200 is ~3px tall — so each bar carries a TRANSPARENT POINTER
 * TARGET over its whole slot column (`pointerTargetWidth`, the WCAG 2.2 AA
 * floor of 24, or the SLOT when the slot is narrower) and the bar itself is
 * drawn exactly as the data says: a hit area is not a mark. Bounded by the
 * slot because overlapping targets would land a press on a NEIGHBOUR, and
 * when the slot is under the floor the chart says so (`crowdedMarksNote`) in
 * the picture and in its accessible name.
 *
 * ON A FRAME it draws the guide it is told to (`axes`): both its own, none at
 * all while the frame draws one merged guide — or, with `axes="y"`, its COUNT
 * axis alone on the LEFT edge, from zero, in the hue the frame handed it. That
 * last one is the two-scale figure a bar may stand in: bars of a count on the
 * left with a line of a rate on the right (a bar takes the FIRST scale and
 * never the second — `mayTakeFirstScale`, the one predicate the def door and
 * the frame both ask).
 */
import { BAR_PAD as PAD } from './chartPads.js';
import { missingPosition, missingSlot } from './positions/missing.js';

import { useMarkWarnings } from './frameWarnings/markWarnings.js';
import { MarginNotes, noteRoom } from './frameWarnings/MarginNotes.js';
import { drawYTarget, useFrameYFormat } from '../primitives/yTarget.js';
import { useRef, type JSX, type PointerEvent as ReactPointerEvent } from 'react';
import { useTextScale } from '../theme/TextScale.js';
import { TICK_ANGLE, VALUE_CHAR_PX, fitTick, fitsBand, namesMargin } from './tickFit.js';
import { Axis, placeTicks } from '../primitives/Axis.js';
import { unitSign } from '../primitives/amount.js';
import { AxisLabel } from '../primitives/AxisLabel.js';
import { axisTitleOf, measureTitle } from './axisTitle.js';
import { bandOrder, bandWidth, bandStart, bandCentre, type OutsideAsk, labelsFit, roundTicksThatFit, slotAt, pointerTargetWidth, crowdedMarksNote } from '../primitives/scales.js';
import { clickEmission, matchEmission, toggleInSetEmission } from '../primitives/pointSelect.js';
import { slotValues, slotPress } from '../primitives/slotValues.js';
import { heldByAnother, startsDrag, takeDrag } from '../primitives/takeDrag.js';
import { announce } from '../primitives/announce.js';
import { EmptyNote, nothingDrawn, ticksOn } from '../primitives/nothingDrawn.js';
import type { ColumnView } from '../adapter/types.js';
import { barSlotChannel } from '../contract/barSlot.js';
import { undrawnWords } from '../contract/marks/words.js';
import { inSet, markClass, selectedSet } from '../primitives/useSelection.js';
import { useReencodePicker } from '../primitives/reencode.js';
import { defaultCompat, type Compatibility } from '../primitives/compat.js';
import { boundField } from './binding.js';
import { ShareMark, countWords, highlightedParts, shareTip, totalText } from './share/index.js';
import { EncodingPicker } from './EncodingPicker.js';
import { hoverWords, useHoverVoice } from './hover/index.js';
import { BarButton, BarHit, barHover, barMarkRefusal } from './barMarks.js';
import { barDomain, barExtent, barScale, visibleShare } from './barGeometry.js';
import { svgPoint } from '../primitives/svgPoint.js';
import { bandSlots } from './groups/bandSlots.js';
import { GroupedBand } from './groups/GroupedBand.js';
import { GroupKey, groupKeyLayout } from './groups/GroupKey.js';
import { ChartRefusal } from './refusal/ChartRefusal.js';
import { plotRoomRefusal } from './refusal/plotRoom.js';
import { useViewRoom } from './refusal/viewRoom.js';
import { groupInk, groupOf, groupedName } from './groups/groups.js';
import { groupedBars } from './groups/plan.js';
import { useBarScreen } from './barScreen.js';
import { useMarkScreen } from './markScreen.js';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { BarDatum, VizBarProps } from './barProps.js';
import { categoryIndex, drawnBox, namesRow, rectBox, usePlotLocator, type MarkAnswer, type PlotGeometry, type SvgBox } from './locate/index.js';

export type { BarDatum, VizBarProps } from './barProps.js';

/**
 * THE MARGIN BOX this chart draws inside — and its ONE owner. EXPORTED so a
 * frame can put this chart's plot box exactly where every other layer's is
 * (`VizFrame`): the frame offsets each layer by its own pad, so an alignment
 * computed there can never drift from the box drawn here.
 */
export { PAD };
/** How many steps this chart's own COUNT axis ASKS for when it draws one (`axes="y"`). A target, not a count: the round step nearest to it is taken, so the axis shows two to five labels. */
const COUNT_TICK_STEPS = 3;
/** The room between a grouped chart's key and its plot: a value label above the tallest bar stands in it. */
const KEY_GAP = 10;

/** Does this count draw a bar? A finite number, or text that reads as one; never a missing count (`null` / `undefined`, which `Number` would read as 0). */
function drawsCount(count: unknown): boolean {
  if (missingPosition(count)) return false;
  return Number.isFinite(Number(count));
}

/** A bar's slots take any column, whichever channel they are bound on: an `x` here is a category, never a magnitude. */
const slotCompat = (_channel: string, column: ColumnView): Compatibility => defaultCompat('category', column);

export function VizBar(props: VizBarProps): JSX.Element {
  const textScale = useTextScale();
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const {
    viewId = 'bar',
    data: input,
    highlight,
    colorOf,
    selection,
    columns = [],
    fits,
    encoding = {},
    onEmit,
    onReencode,
    onReencodeRequest,
    width = 360,
    height = 340,
  } = props;
  // ONE binding for the slots — the session's when it named one, this chart's own `field` otherwise;
  // everything below names only this. The channel they are bound on is `category`, or `x` where the
  // view bound its x instead (`barSlotChannel`, the one owner).
  const slotChannel = barSlotChannel(encoding);
  const field = boundField(encoding, slotChannel, props.field ?? 'category');
  // a declared label and unit title the axis ("Mass (kg)"); with none, the field as always
  const title = axisTitleOf(field, columns, props.label, props.fieldLabels);
  const label = title.text;
  // GROUPED (`groupField`): the groups in the order the frame gave (`domain.groups`), else sorted, and the bars
  // drawn — one per category and group, each naming a group — with the rest said (`./groups/plan.ts`, the
  // one owner the adapter's words read too). Ungrouped, `data` is what was given, untouched.
  const given = input.filter((d) => !missingSlot(d.category, d));
  const absentSlot = input.length - given.length;
  const grouping = props.groupField === undefined ? undefined : groupedBars(props.groupField, given, props.domain?.groups);
  const groupRead = grouping?.read;
  const data = grouping === undefined ? given : grouping.marks;
  // THE BARS IT CAN DRAW: a count that is a finite number (a host's numeric text, `'4'`, is read as its number, as the bar always sized it). A count with no value (`null` / `undefined`) or one
  // that is not a finite number draws no bar and no value label (its band stays, as a band with no bar does),
  // and is counted apart, in the doors' words, in the chart's name
  const isMeasure = props.measure !== undefined;
  const finite = data.filter((d) => drawsCount(d.count));
  const counted = isMeasure ? finite : finite.filter(d => d.count >= 0);
  const rejected = finite.length - counted.length;
  const noCount = given.reduce((n, d) => n + (missingPosition(d.count) ? 1 : 0), 0);
  const missing = undrawnWords({ filtered: 0, noValue: noCount + absentSlot, notANumber: data.filter(d => !drawsCount(d.count) && !missingPosition(d.count)).length, outside: 0 }, { takes: 'number' });
  const uncounted = rejected === 0 ? missing : [missing, `${rejected} negative row ${rejected === 1 ? 'count omitted' : 'counts omitted'}`].filter(Boolean).join('. ');
  // explicit `selected` wins; otherwise the outline derives from the fold's own point OR match clause (SET-1)
  const set = selectedSet(props.selected, selection);
  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);
  // SET-1 drag-run: pointer down on one bar, release over another selects the RUN between them (a
  // match). The run is tracked by CATEGORY (a poll may reorder the data mid-drag) and the pointer by
  // its x over the whole plot (a bar's own height is not the hit target; touch works through capture).
  const run = useRef<{ readonly pointer: number; readonly start: string; end: string } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const voice = useHoverVoice(props.hover);

  const values = counted.map(d => Number(d.count));
  const span = barDomain(values, props.domain, isMeasure);
  const [min, max] = span;
  const outsideAxes: OutsideAsk[] = [{
    channel: 'y', given: isMeasure ? span : props.domain?.y, values,
    ...(!isMeasure && { count: true as const }), noun: ['bar', 'bars'], undeclared: true,
  }];
  // WHICH AXES THIS CHART DRAWS: both (`true`), neither (`false` — the frame's merged guide), or its COUNT
  // axis alone (`'y'` — one scale of a two-scale frame whose x the frame draws once). Two flags, so the
  // category-side markup below reads one word and the count-side another.
  const axes = props.axes ?? true;
  const drawX = axes === true;
  const drawY = axes === 'y';
  // what a bar is drawn with when nothing else names it: the hue its scale was handed, the brand where
  // there is none (a chart given `colorOf` keeps its answer — identity is never colour-alone)
  const markInk = props.scaleHue ?? 'var(--vzf-brand)';
  // THE BANDS, left to right: the FRAME's order when a frame gave one, this chart's own otherwise
  // (`bandOrder`, ../primitives/scales.ts). One slot per category, holding this layer's datum for it or
  // NOTHING — so two bar layers on one frame put "Casual" over the same slot, and a category this layer
  // has no row for stays an EMPTY band instead of a bar claiming zero.
  const categories = bandOrder(props.domain?.categories, groupRead === undefined ? data.map((d) => d.category) : [...new Set(data.map((d) => d.category))]);
  const datumNamed = categoryIndex(counted, d => d.category);
  const bands = categories.map((category) => ({ category, datum: counted[datumNamed(category)] }));
  const bandNamed = categoryIndex(bands, b => b.category);
  // WHAT THIS CHART'S SLOTS STAND FOR — its own rows as the one owner of that question reads them
  // (`../primitives/slotValues.ts`): the label a slot is drawn with, and the CELL the row holds there.
  // This chart's rows are already one per slot, so there is nothing to fold — the `cell` is simply
  // carried through, and a datum without one says "the label is the value". A bar over several cells
  // (`cells`: `7` and `"7"` under one slot) hands every one, so the owner sees the slot is mixed.
  const slotRows = data.flatMap((d) => (d.cells ?? [d.cell]).map((cell) => ({ name: d.category, cell })));
  // the slot geometry is `bandWidth`/`bandStart`/`bandCentre` (../primitives/scales.ts), the ONE owner shared with
  // the line's band points and the frame's merged ticks — so one category is one x on every mark that stands on it
  const band = bandWidth(PAD.l, width - PAD.r, bands.length);
  // THE BARS IT DRAWS: with none, the count axis is ticked only over a ceiling the host gave (`ticksOn`), and the
  // chart says why it is empty (`nothingDrawn`). A band the frame gave with no bar of this layer is a slot, not a bar.
  const barsDrawn = counted.length;
  const tickY = ticksOn(barsDrawn, props.domain?.y);
  // the notes this chart draws itself are decided before its plot is laid out: the top margin grows only
  // when it draws more than one line (`noteRoom`, the one owner), so the first render is already right
  const groupNotes = grouping === undefined ? [] : grouping.notes;
  /** The notices at a band width: the crowded-marks sentence comes and goes with the slots' width. */
  const notesAt = (slot: number) => ({ ...(uncounted === undefined ? {} : { undrawn: uncounted }), crowded: crowdedMarksNote(slot), ...(groupNotes.length === 0 ? {} : { groups: groupNotes }) });
  const { outside, hasOutside, crowded, grouped, groups, report, linesAt } = useMarkWarnings(outsideAxes, notesAt(band));
  // a grouped chart standing alone draws its key at the top of its own box, below its notes (a frame draws it beside the plot)
  const keyAt = (w: number) => (groupRead !== undefined && props.groupKey !== false ? groupKeyLayout(groupRead, w - PAD.l - PAD.r, 'fill') : undefined);
  /** The plot's top at a width: the notes' room, then the key's rows and the gap under them (a function, so the room check reads the same layout). */
  const topAt = (w: number, room: number): number => { const k = keyAt(w); return k === undefined ? PAD.t + room : PAD.t + room + k.height + KEY_GAP; };
  const key = keyAt(width);
  const keyTop = PAD.t + noteRoom(groups);
  const top = topAt(width, noteRoom(groups));
  // the names under the axis: level while they all fit their bands, else the whole row written the way that keeps
  // more of them, which on a slant makes the plot shorter (`namesMargin`, the one owner).
  // No names, no room for them: with `axes={false}` the guide is the FRAME's — and with `axes="y"` the
  // CATEGORY names are the frame's too — so giving up 40px of plot for labels this chart is not drawing
  // would move its baseline off every other layer's.
  /** The bottom margin and the row of names at a size (a function, so the room check reads the same law). */
  const namesAt = (slot: number, h: number, at: number) => namesMargin(drawX ? categories : [], { band: slot, from: PAD.l, pad: PAD.b, height: h, top: at }, textScale);
  const { bottom: padB, slanted, row } = namesAt(band, height, top);
  const plot = Math.max(0, height - top - padB);
  const axisY = height - padB;
  /** Where a COUNT lands on the count axis — the BARS' own arithmetic (`h` below), so a tick and a bar can never be folded from two different numbers. */
  const countY = barScale(span, axisY, top);
  const extentOf = (value: number) => barExtent(countY, value, isMeasure);
  const baseline = countY(0);
  // what a bar is measured in, when the host said (`measure`): its sign is written with every value (`13.3%`)
  const unit = props.measure?.unit;
  const valueText = (count: number): string => `${totalText(count)}${unitSign(unit)}`;
  // value labels are all-or-nothing: omitting only the wide ones would keep the small numbers and drop the large
  const valueRoom = groupRead === undefined ? band : (band * 0.76) / Math.max(1, groupRead.names.length);
  const showValues = data.every((d) => fitsBand(valueText(d.count), valueRoom, VALUE_CHAR_PX * textScale));
  // A MARK A READER IS MEANT TO PRESS MUST BE REACHABLE. A bar IS pressable, and the drawn rect is a
  // terrible target: 185 categories in a 940px pane make it ~5px wide, and a bar of 2 in a chart of 200
  // is ~3px tall. So each bar gets a TRANSPARENT POINTER TARGET over its whole slot column — full plot
  // height, `pointerTargetWidth` wide (../primitives/scales.ts, the one owner of that number and of the
  // WCAG floor behind it) — and THE BAR ITSELF IS DRAWN EXACTLY AS THE DATA SAYS: a hit area is not a
  // mark, and a bar whose width lied about its category would be worse than a bar that is hard to press.
  // Bounded by the SLOT, because targets that overlapped would land a press on a NEIGHBOUR; and when the
  // slot is under the floor this chart SAYS SO (`crowdedMarksNote`, in the picture and in its accessible
  // name) instead of promising a reach it does not have. Empty when the slots are wide enough, so a chart
  // whose marks already clear the floor is byte-identical to the one before this packet.
  const hitWidth = pointerTargetWidth(band);
  // THE HIGHLIGHTED PART of each bar, by the one rule every chart reads it with (`./share`): what the
  // host sent for the bar's category (the first entry naming it), its total, and the band its label has
  // GROUPED: one sub-slot per group in every band (`./groups/bandSlots.ts`), the bar for that category and group or nothing,
  // and each bar's highlighted part matched by its category AND its group
  const slots = groupRead === undefined ? undefined : bands.map((b, i) => bandSlots(bandStart(PAD.l, band, i), band, groupRead.names, (g) => counted.find((d) => d.category === b.category && groupOf(groupRead, d.group) === g)));
  const hl = highlightedParts(
    slots === undefined
      ? bands.map((b) => b.datum && { sent: highlight?.find((h) => h.category === b.category)?.count, total: b.datum.count, slot: band })
      : slots.flat().map((slot) => slot.datum && { sent: highlight?.find((h) => h.category === slot.datum!.category && groupOf(groupRead!, h.group) === slot.group)?.count, total: slot.datum.count, slot: slot.room }),
    ['bar', 'bars'],
    unit,
  );
  // said in the chart's name, not drawn: the note line is the tallest bar's label line (`./share` · `unknownInName`)
  const named = [...outside, ...hl.inName, ...grouped];

  // plain click: read against the view's own set (a member of an exclude-set leaves it; the single
  // kept value clears; anything else selects a point); shift/⌘/ctrl-click: toggle in the SET — SET-1.
  // WHAT IS LANDED IS THE SLOT'S VALUE, not its label (`slotPress` → `slotValues`, the one owner —
  // this bar's click and `VizLine`'s band tap ask the same function for the same pixel). A slot the
  // rows name no value for, and a slot naming SEVERAL (a point addresses one), land nothing and say
  // why; on a band of strings the label IS the value and nothing moves.
  const emit = (category: string, additive: boolean): void => {
    const pressed = slotPress(category, slotRows);
    if ('note' in pressed) {
      announce(pressed.note);
      return;
    }
    onEmit?.(additive ? toggleInSetEmission(field, pressed.value, set) : clickEmission(field, pressed.value, set));
  };
  /** The band index under a pointer event, from its x over the svg (viewBox units; identity when unmeasured); -1 for an event without a position. */
  const bandAt = (e: ReactPointerEvent<SVGSVGElement>): number => {
    const sx = svgPoint(e).x;
    if (!Number.isFinite(sx)) return -1;
    // WHICH SLOT ONE PIXEL IS INSIDE is `slotAt`'s question, not this chart's (../primitives/scales.ts,
    // the one owner) — `VizLine`'s band tap asks the very same one, so a bar's slot and a line's slot
    // for one pixel can never be two different slots
    return slotAt(PAD.l, width - PAD.r, bands.length, sx);
  };
  /** Any press in the chart, read at its root before the bar's own handler: what an earlier one left is over, unless another finger still draws its run. */
  const onPress = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (heldByAnother(svgRef.current, run.current?.pointer, e)) return;
    run.current = null;
    if (onEmit !== undefined && startsDrag(e)) takeDrag(e);
  };
  const beginRun = (category: string, e: ReactPointerEvent): void => {
    if (run.current === null && startsDrag(e)) run.current = { pointer: e.pointerId, start: category, end: category };
  };
  const moveRun = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (run.current === null || run.current.pointer !== e.pointerId || bands.length === 0) return;
    const idx = bandAt(e);
    if (idx < 0) return; // a pointer event with no position says nothing about where the pointer is
    const end = bands[idx]!.category;
    if (end === run.current.end) return;
    // the pointer has left the pressed bar: this is a DRAG now, so capture it — a plain click never
    // captures (capturing on pointerdown would retarget the click away from the bar in real browsers)
    const svg = svgRef.current as (SVGSVGElement & { setPointerCapture?: (id: number) => void; hasPointerCapture?: (id: number) => boolean }) | null;
    if (svg?.setPointerCapture !== undefined && svg.hasPointerCapture?.(e.pointerId) !== true) svg.setPointerCapture(e.pointerId);
    run.current.end = end;
  };
  const endRun = (e: { pointerId: number }): void => {
    const r = run.current;
    if (r === null || r.pointer !== e.pointerId) return;
    run.current = null;
    if (r.start === r.end) return; // a press-and-release on one bar is the click handler's business
    const a = bandNamed(r.start);
    const b = bandNamed(r.end);
    if (a < 0 || b < 0) return; // the data changed under the drag — nothing honest to select
    const [lo, hi] = a < b ? [a, b] : [b, a];
    // the RUN is the bands the pointer crossed, and WHAT IT LANDS IS WHAT THEY STAND FOR (`slotValues`,
    // the one owner — the very function `VizLine`'s band drag asks, so two charts over one band cannot
    // mean two different things). On a band of STRINGS the names are the values and the empty slots ride
    // along exactly as they always did: a drag across a slot this layer has no row for still means
    // "these categories", and dropping it would emit a set the reader did not draw. On a band whose
    // labels are NOT its values there is nothing to put in an empty slot — inventing one would be a
    // clause the reader did not make — so it is skipped, and a run of only such slots lands NOTHING
    // and says so rather than an empty keep-list.
    // NOTHING TO SAY FOR AN EMPTY ANSWER, because there cannot be one: a run always STARTS on a drawn
    // bar (`beginRun` hangs off the mark and its target, and an empty band gets neither — see the
    // pointer-target comment below), so the slice always holds a row and always names at least one
    // value. The band line's drag is the one that needs the guard: a BRUSH can sweep a span of purely
    // empty slots, and it says so (`noSlotValuesNote`).
    onEmit?.(matchEmission(field, slotValues(bands.slice(lo, hi + 1).map((slot) => slot.category), slotRows), set.exclude));
  };
  const cancelRun = (e: { pointerId: number }): void => {
    if (run.current?.pointer === e.pointerId) run.current = null;
  };

  const target = drawYTarget(props.domain?.yTarget, span, countY, PAD.l, width - PAD.r, COUNT_TICK_STEPS, undefined, frameFormat);
  /** A band's name, written the way its row is and whole in a title where it is cut; none where the row leaves it out, or while the frame draws the guide. */
  const tickOf = (category: string, tx: number, i: number): JSX.Element | null => {
    if (!drawX) return null;
    const tick = fitTick(category, slanted, row, i, textScale);
    if (tick === undefined) return null;
    const place = tick.rotate
      ? { y: axisY + 12, textAnchor: 'end' as const, transform: `rotate(-${String(TICK_ANGLE)} ${String(tx)} ${String(axisY + 12)})` }
      : { y: axisY + 16, textAnchor: 'middle' as const };
    return (
      <text className="vzf-tick" x={tx} {...place}>
        {tick.clipped ? <title>{category}</title> : null}
        {tick.text}
      </text>
    );
  };
  // WHERE IS IT ON SCREEN (`./locate`): the bands and the count axis above, read only when the host asks.
  // A bar's box is the rect it is drawn as; a grouped band's is the box round its drawn bars, and a row's
  // is the one bar whose datum names it.
  const geometry = (): PlotGeometry => {
    const barBox = (left: number, width: number, count: number): SvgBox => {
      const { y, height } = extentOf(count);
      return rectBox(left, y, width, height);
    };
    const plainBar = (i: number, d: BarDatum): SvgBox => barBox(bandStart(PAD.l, band, i) + band * 0.12, band * 0.76, d.count);
    const bandBox = (i: number): MarkAnswer => {
      const drawn = slots?.[i]!.filter((slot) => slot.datum !== undefined);
      if (drawn === undefined) {
        const d = bands[i]!.datum;
        return d === undefined ? { missing: 'no-mark' } : drawnBox(plainBar(i, d));
      }
      // an empty band draws no bar, so it is no mark
      if (drawn.length === 0) return { missing: 'no-mark' };
      const boxes = drawn.map((slot) => barBox(slot.x, slot.width, slot.datum!.count));
      return drawnBox({ left: boxes[0]!.left, right: boxes[boxes.length - 1]!.right, top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)) });
    };
    const rowBox = (id: string): MarkAnswer => {
      for (let i = 0; i < bands.length; i++) {
        const slot = slots?.[i]!.find((s) => namesRow(s.datum?.rowIds, id));
        if (slot !== undefined) return drawnBox(barBox(slot.x, slot.width, slot.datum!.count));
        const d = bands[i]!.datum;
        if (slots === undefined && d !== undefined && namesRow(d.rowIds, id)) return drawnBox(plainBar(i, d));
      }
      // a row the chart was handed but drew no bar for (a second datum for one category) is held, not drawn
      return data.some((d) => namesRow(d.rowIds, id)) ? { missing: 'not-drawn' } : { missing: 'no-mark' };
    };
    return {
      plot: { left: PAD.l, right: width - PAD.r, top, bottom: axisY },
      x: { type: 'band', categories, from: PAD.l, to: width - PAD.r, field },
      // a placeholder ceiling is no scale, so a count asked there has no place (the histogram's rule)
      ...(tickY ? { y: { type: 'number' as const, scale: countY, field: props.measure?.field } } : {}),
      mark: (name) => {
        if (name.by === 'bin' || name.by === 'cell') return { missing: 'not-answered' };
        if (name.by === 'row') return rowBox(name.id);
        const i = bandNamed(name.category);
        return i < 0 ? { missing: 'no-mark' } : bandBox(i);
      },
    };
  };
  usePlotLocator(props.locate, svgRef, geometry);
  useBarScreen(props.screen, svgRef, { viewId, field, grouped: grouping !== undefined, total: input.length, data, bands, slotRows, set, min, max, rejected, geometry });
  // A grouped bar has its own visible rectangle, distinct from the band's shared press target.
  const markRef = useMarkScreen(props.markScreen, svgRef, ['bar', viewId, field, props.groupField, props.measure?.field], input.length,
    props.markScreen && barMarkRefusal(categories, slotRows, counted, grouping !== undefined));
  // groups a reader could not tell apart (more than the palette holds, or two values that print alike): the
  // chart is refused in words, never truncated and never merged
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = grouping?.refused ?? plotRoomRefusal('bar chart', { width, height }, {
    // the chart's layout at a size: its slots, their notices, its key and its names' room. The names slant or
    // shorten to their slots (`fitTick`), and crowded slots are drawn and said (`crowdedMarksNote`),
    // so no labels are judged along the width
    layoutAt: (at) => {
      const slot = bandWidth(PAD.l, at.width - PAD.r, bands.length);
      const lines = linesAt(notesAt(slot));
      const t = topAt(at.width, lines.room);
      return { plot: { width: at.width - PAD.l - PAD.r, height: at.height - t - namesAt(slot, at.height, t).bottom }, entries: lines.entries };
    },
    // the count axis this chart draws with `axes="y"`, ticked by the same rule, on a plot that long
    ...(drawY ? { labelsFit: { height: (length: number) => { const at = barScale(span, length, 0); return labelsFit(roundTicksThatFit(min, max, COUNT_TICK_STEPS, at, 'height'), at, 'height'); } } } : {}),
  }, view);
  const measured = measureTitle(props.measure);
  const name = props.ariaLabel ?? `${measured} by ${label}`;
  useChartDescription(() => ({
    viewId, kind: 'bar', title: name, unavailable: cramped, columns, fieldLabels: props.fieldLabels,
    channels: {
      x: { field, label, scale: 'band', domain: categories },
      y: { field: props.measure?.field, label: measured,
        unit, scale: 'linear', domain: tickY ? span : undefined },
      group: groupRead && { field: groupRead.field, scale: 'band', domain: groupRead.names },
    },
    marks: hasOutside ? undefined : barsDrawn, omitted: input.length - barsDrawn,
    selection, outline: set, hover: props.hover, details: { outsideAxis: hasOutside },
    actions: [
      ...(onEmit && barsDrawn ? ['select', 'brush'] : []),
      ...(props.hover?.say && barsDrawn ? ['hover'] : []),
      ...(drawX && (onReencodeRequest || onReencode) ? ['reencode'] : []),
    ],
  }));
  if (grouping?.refused !== undefined) return <ChartRefusal sentence={grouping.refused} />;
  if (cramped !== undefined) return <>{report}<ChartRefusal sentence={cramped} /></>;
  const inkOf = (group: string): string => groupInk(groupRead!, group, colorOf);
  const empty = nothingDrawn({ drawn: barsDrawn, given: input.length, ...(props.undrawn === undefined ? {} : { undrawn: props.undrawn }), takes: 'number', ...(uncounted === undefined ? {} : { unsaid: uncounted }) });

  return (
    <>
      <svg
        className={`vzf-chart vzf-bar${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        ref={svgRef}
        role="group"
        aria-label={name + (empty?.name ?? (uncounted === undefined ? '' : ` — ${uncounted}`)) + (groupRead === undefined ? '' : groupedName(groupRead)) + crowded + named.map((note) => ` — ${note}`).join('') + target.words}
        // the run of bars a finger can draw; any other drag is the page's (`ChartDrag`, `../primitives/brush.tsx`)
        data-vzf-drag={onEmit === undefined ? undefined : 'x'}
        onPointerDownCapture={onPress}
        onPointerMove={moveRun}
        onPointerUp={endRun}
        onPointerCancel={cancelRun}
        onPointerLeave={cancelRun}
      >
        {/* the axis line — absent while the FRAME draws one merged guide for the stack, and while the
            frame draws the x of a two-scale figure once (`axes="y"`): a bar's zero baseline IS that x */}
        {drawX && <line className="vzf-axis" x1={PAD.l} y1={baseline} x2={width - PAD.r} y2={baseline} />}
        {/* THE COUNT AXIS, on the LEFT edge and from ZERO — this layer's own scale on a two-scale frame,
            in the hue that frame handed it (`Axis`, the one part every chart's axis is drawn by). Its ticks
            are ROUND values from the baseline up to the ceiling the bars are drawn against (`max`), placed
            by the bars' own scale, so a tick and a bar can never be folded from two different numbers.
            Zero is always one of them while the ceiling is a number: a bar's length is read from it. */}
        {drawY && (
          <Axis orient="left" ticks={tickY ? placeTicks(roundTicksThatFit(min, max, COUNT_TICK_STEPS, countY, 'height'), countY) : []} at={PAD.l} range={[top, axisY]} labelBounds={[0, width]} hue={props.scaleHue} />
        )}
        {bands.map(({ category, datum: d }, i) => {
          const cx = bandStart(PAD.l, band, i);
          const { y: barY, height: h, visible } = extentOf(d?.count ?? 0);
          const isSel = inSet(category, set);
          const tx = bandCentre(PAD.l, band, i);
          if (slots !== undefined) {
            const n = groupRead!.names.length;
            return (
              <g key={category}>
                <GroupedBand
                  markRef={markRef}
                  recordRef={props.recordRef}
                  category={category}
                  slots={slots[i]!}
                  parts={hl.parts.slice(i * n, (i + 1) * n)}
                  hit={slots[i]!.some((slot) => slot.datum !== undefined) ? { x: tx - hitWidth / 2, y: top, width: hitWidth, height: plot } : null}
                  extentOf={extentOf}
                  min={min}
                  max={max}
                  selectedClass={markClass(category, set)}
                  pressed={isSel && !set.exclude}
                  excluded={isSel && set.exclude}
                  showValues={showValues}
                  unit={unit}
                  hover={props.hover}
                  voice={voice}
                  inkOf={inkOf}
                  onPress={(additive) => emit(category, additive)}
                  onPointerDown={(e) => beginRun(category, e)}
                />
                {tickOf(category, tx, i)}
              </g>
            );
          }
          const { share, label: shareLabel } = hl.parts[i]!;
          const colour = colorOf ? colorOf(category) : markInk;
          // the bar's rows under the host's hover (`./hover`, the one rule): the outline, the words, and its voice
          const hovered = barHover(props.hover, d);
          const said = hoverWords(hovered);
          // a bar that measures something says the amount in its tooltip, where a word of a unit has room; a counting bar's value stands over it
          const amount = props.measure === undefined || d === undefined ? shareTip(share, unit) : ` · ${countWords(share, d.count, unit)}`;
          const tip = `click to select ${category}${amount}${said === undefined ? '' : ` · ${said}`}`;
          return (
            <g key={category} {...voice.both(hovered, category)}>
              {/* the pointer target, under the marks (`./barMarks.tsx` · `BarHit`); never for an EMPTY band */}
              {d === undefined ? null : (
                <BarHit x={tx - hitWidth / 2} y={top} width={hitWidth} height={plot} tip={tip} onPress={(additive) => emit(category, additive)} onPointerDown={(e) => beginRun(category, e)} />
              )}
              {/* the highlighted part, UNDER the bar: the bar then wears no fill and stays the one button, its outline on top */}
              <ShareMark share={visibleShare(share, visible)} x={cx + band * 0.12} y={barY} width={band * 0.76} height={h} rx={3} colour={colour} />
              {d === undefined ? null : <BarButton count={d.count}
                recordRef={props.recordRef?.(d)}
                mark={markRef && { bind: markRef, category, min, max }}
                selectedClass={markClass(category, set)}
                hovered={hovered}
                share={share}
                x={cx + band * 0.12}
                y={barY}
                width={band * 0.76}
                height={h}
                fill={colour}
                pressed={isSel && !set.exclude}
                ariaLabel={`select ${category} (${countWords(share, d.count, unit)})${isSel && set.exclude ? ' — excluded' : ''}${said === undefined ? '' : ` — ${said}`}`}
                tip={tip}
                onPress={(additive) => emit(category, additive)}
                onPointerDown={(e) => beginRun(category, e)}
              />}
              {showValues && d !== undefined ? (
                <text className="vzf-barval" x={tx} y={barY - 5} textAnchor="middle">
                  {shareLabel ?? valueText(d.count)}
                </text>
              ) : null}
              {tickOf(category, tx, i)}
            </g>
          );
        })}
        {/* the notes no warning collection holds (static markup, or this chart used by itself): one stack
            in the top margin, never over the bars or the axis labels. The accessible name carries the same. */}
        <MarginNotes groups={groups} x={PAD.l} y={PAD.t - 6} />
        {empty !== undefined && <EmptyNote text={empty.text} plot={{ left: PAD.l, right: width - PAD.r, top, bottom: axisY }} />}
        {key === undefined ? null : <GroupKey read={groupRead!} layout={key} left={PAD.l} top={keyTop} swatch="fill" colorOf={colorOf} />}
        {drawX && <AxisLabel x={width / 2} y={height - 8} text={label} channel={slotChannel} field={field} onOpen={openPicker} {...(title.declared ? { room: width - PAD.l - PAD.r } : {})} />}
        {target.mark}
        {report}
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? slotChannel}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === null ? undefined : boundField(encoding, pickerChannel, field)}
        compatible={slotCompat}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
}
