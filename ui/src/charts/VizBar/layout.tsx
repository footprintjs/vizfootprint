import { missingPosition, missingSlot } from '../positions/missing.js';
import type { ColumnView } from '../../adapter/types.js';
import { type Compatibility, defaultCompat } from '../../primitives/compat.js';
import type { VizBarProps } from '../barProps.js';
import { barSlotChannel } from '../../contract/barSlot.js';
import { boundField } from '../binding.js';
import { axisTitleOf } from '../axisTitle.js';
import { groupedBars } from '../groups/plan.js';
import { undrawnWords } from '../../contract/marks/words.js';
import { typedBarSet } from '../barSelection.js';
import { forField } from '../lineSelection/selection.js';
import { selectedSet } from '../../primitives/useSelection.js';
import { setAsDrawn } from '../../primitives/heldValues.js';
import { barDomain, barScale, barExtent } from '../barGeometry.js';
import { type OutsideAsk, bandOrder, bandWidth, crowdedMarksNote, pointerTargetWidth, bandStart } from '../../primitives/scales.js';
import { categoryIndex } from '../locate/index.js';
import { BAR_PAD as PAD } from '../chartPads.js';
import { ticksOn } from '../../primitives/nothingDrawn.js';
import { useMarkWarnings } from '../frameWarnings/markWarnings.js';
import { groupKeyLayout } from '../groups/GroupKey.js';
import { noteRoom } from '../frameWarnings/MarginNotes.js';
import { namesMargin, fitsBand, VALUE_CHAR_PX } from '../tickFit.js';
import { totalText } from '../share/index.js';
import { unitSign } from '../../primitives/amount.js';
import { bandSlots } from '../groups/bandSlots.js';
import { groupOf } from '../groups/groups.js';

/** How many steps this chart's own COUNT axis ASKS for when it draws one (`axes="y"`). A target, not a count: the round step nearest to it is taken, so the axis shows two to five labels. */
export const COUNT_TICK_STEPS = 3;
/** The room between a grouped chart's key and its plot: a value label above the tallest bar stands in it. */
const KEY_GAP = 10;

/** Does this count draw a bar? A finite number, or text that reads as one; never a missing count (`null` / `undefined`, which `Number` would read as 0). */
function drawsCount(count: unknown): boolean {
  if (missingPosition(count)) return false;
  return Number.isFinite(Number(count));
}

/** A bar's slots take any column, whichever channel they are bound on: an `x` here is a category, never a magnitude. */
export const slotCompat = (_channel: string, column: ColumnView): Compatibility => defaultCompat('category', column);

export function useBarLayout(props: VizBarProps, textScale: number, omitted: number) {
  const {
    data: input,
    columns = [],
    encoding = {},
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
  const absentSlot = input.length - given.length + omitted;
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
  const selection = props.measurement ? forField(props.selection, field) : props.selection;
  const active = selectedSet(props.selected, selection);
  // Explicit display-label selection retains its documented precedence.
  const set = props.selected === undefined ? typedBarSet(active, slotRows) : active;
  const drawnSet = setAsDrawn(set, slotRows);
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
  const unit = props.measurement?.unit ?? props.measure?.unit;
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
  return {
    slots, bands, band, groupRead, unit, outside, grouped, slotRows, field, set, drawnSet, selection,
    width, bandNamed, span, countY, drawX, slanted, row, axisY, extentOf, data,
    top, categories, tickY, grouping, input, min, max, rejected, counted, height,
    linesAt, notesAt, topAt, namesAt, drawY, label, columns, hasOutside, barsDrawn, report,
    uncounted, crowded, baseline, hitWidth, plot, showValues, markInk, valueText, groups, key,
    keyTop, slotChannel, title, encoding,
  } as const;
}
