/**
 * THE BAND ORDER a frame hands a band chart: the categories, in the order the
 * frame folded them (`frameDomains`' categorical union — first-seen across the
 * layers in declaration order). A bar layer and a bar layer over two different
 * tables put "Casual" over the same slot only if one list decides the slots, and
 * that list is this one.
 *
 * It rides on {@link ChartDomain} beside `x`/`y` rather than in a prop of its
 * own because it IS the x domain when the shared channel is categorical — a
 * band chart has no quantitative x to scale, so `domain.x` is dead there and
 * `domain.categories` is what a frame can honestly give it.
 *
 * NOT read through `domainOr`: that one holds the guards a LINEAR scale needs
 * (two finite numbers, a widened flat span, divide-by-zero), and a category
 * list has none of them — {@link bandOrder} is its sibling, and the two are
 * deliberately separate so neither has to ask what kind of thing it was given.
 */
/**
 * The bands to lay out, left to right: the frame's list, then any category the
 * chart's own rows carry that the frame's list does not name, in the chart's
 * own order.
 *
 * TWO LAWS, both the same law the numeric domains keep:
 *
 *   1. NOTHING IS DROPPED. A category outside the frame's list is APPENDED, not
 *      hidden — the band-axis spelling of "a value outside the domain is drawn
 *      at its true position". A frame folded over the whole table and a layer
 *      drawing rows that reach past it is a data fact the reader should see.
 *   2. A BAND WITH NO ROW IS EMPTY, never a zero. The chart draws no mark in
 *      it, because "this layer has no row for Formal" and "this layer counted
 *      none" are two different sentences, and a zero-height bar with a tooltip
 *      saying 0 tells the second one.
 *
 * With no frame list the answer is the chart's own order, unchanged — which is
 * what every band chart did before a frame existed.
 */
export function bandOrder(given: readonly string[] | undefined, own: readonly string[]): readonly string[] {
  if (given === undefined) return own;
  return [...given, ...own.filter((category) => !given.includes(category))];
}

/**
 * THE SLOT GEOMETRY OF A BAND AXIS — and its ONE owner. A band axis divides its
 * plot width into equal slots, one per category in {@link bandOrder}'s order;
 * every mark that stands on a band places itself off these three numbers, so a
 * bar's slot and a line's point for one category sit at ONE x by construction
 * rather than by two charts agreeing on an arithmetic (`VizBar` draws its rect
 * inside `bandStart`..`+bandWidth`, `VizLine` puts a band point at
 * `bandCentre`, and `VizFrame`'s merged guide puts the tick there too).
 *
 * `bandWidth` is clamped at zero — a cell pushed narrower than its own margins
 * never draws a negative width — and divides by at least 1, so an empty band has
 * a width without a divide-by-zero (it is never read: no category, no slot).
 */
export function bandWidth(from: number, to: number, count: number): number {
  return Math.max(0, (to - from) / Math.max(1, count));
}

/** Where slot `index` begins: the axis's start plus `index` slots. */
export function bandStart(from: number, width: number, index: number): number {
  return from + width * index;
}

/** The middle of slot `index` — where a band point sits, and where its tick is drawn. */
export function bandCentre(from: number, width: number, index: number): number {
  return bandStart(from, width, index) + width / 2;
}

/**
 * WHICH SLOTS A PIXEL RANGE COVERS — the ONE owner of that question, and the
 * band's half of the drag gesture (`VizLine`'s band brush, handed to
 * `useHorizontalBrush` through its `select` arm).
 *
 * A SLOT IS COVERED WHEN ITS CENTRE IS IN THE RANGE, because the centre is
 * where the mark stands ({@link bandCentre} — a line's point, a bar's tick,
 * the frame's merged tick). A slot whose mark the drag never reached would be
 * a category the reader did not touch, and a band's edges are SLOTS and not
 * pixels: which pixel a drag stopped on inside a slot says nothing, and only
 * whether it got past the mark does.
 *
 * THE ANSWER IS IN THE BAND'S OWN ORDER, ascending by slot index, whichever
 * way the drag ran — so a right-to-left drag and a left-to-right one over the
 * same slots are the same selection. The order is the band's
 * ({@link bandOrder}) and never the pixel order of a pointer.
 *
 * EMPTY IS AN ANSWER: a drag that covers no slot's centre covers NO slot, and
 * its caller says so ({@link noSlotsCoveredNote}) rather than emitting a
 * clause over an empty list — an empty keep-list matches nothing
 * (`matchEmission`'s own law).
 *
 * WHY THIS IS NOT `VizBar`'s arithmetic: a bar asks a different question —
 * which BARS did the pointer press and release on (`VizBar` · `bandAt`, one
 * pixel to the slot it is inside, clamped into the band) — and the run between
 * two marks the reader actually pressed is the honest answer there. This is
 * the question a BRUSH asks: which marks does this span reach. The two
 * questions share their CLAUSE (`matchEmission` over the slot names, the one
 * owner of those words), which is what keeps two charts over one band from
 * meaning two different things.
 */
export function slotsCovered(from: number, to: number, count: number, aPx: number, bPx: number): readonly number[] {
  const width = bandWidth(from, to, count);
  const lo = Math.min(aPx, bPx);
  const hi = Math.max(aPx, bPx);
  const covered: number[] = [];
  for (let index = 0; index < count; index++) {
    const centre = bandCentre(from, width, index);
    if (centre >= lo && centre <= hi) covered.push(index);
  }
  return covered;
}

/**
 * WHICH SLOT ONE PIXEL IS INSIDE — the ONE owner of that question, and the
 * other half of a band's pointer arithmetic ({@link slotsCovered} answers it
 * for a RANGE). A press is a point, not a span: the slot it lands in is the
 * one whose territory holds it, and a press outside the band clamps to the
 * nearest end slot, because a pointer that fell in the axis margin still
 * pressed the chart and the nearest slot is the only honest answer.
 *
 * ASKED BY BOTH CHARTS THAT STAND ON A BAND, which is why it is here and not
 * in either of them: `VizBar` · `bandAt` (one pixel to the bar its drag-run
 * ends on) and `VizLine`'s band TAP (one pixel to the slot a click selects).
 * The two used to be one arithmetic spelled once and quoted in a comment;
 * they are one function now, so a bar's slot and a line's slot cannot drift.
 *
 * THE SLOTS TILE THE AXIS, which is the whole reason a press can be answered
 * at all when the marks are 5px apart — and also the reason a pointer TARGET
 * may never be wider than one ({@link pointerTargetWidth}): overlapping
 * targets would make a press land on a neighbour.
 *
 * `count === 0` answers `-1` — no slot, because there is no band. Its caller
 * reads that as "nothing was pressed" rather than as slot 0.
 */
export function slotAt(from: number, to: number, count: number, px: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor((px - from) / bandWidth(from, to, count))));
}

/**
 * THE WORDS FOR A DRAG THAT COVERED NO SLOT — the band brush's own sentence,
 * owned here beside {@link slotsCovered} exactly as {@link excludedNote} owns
 * the words for what a transform could not place. Said out loud by the chart
 * (`announce`, the library's one polite live region), because a gesture that
 * selected nothing is news a sighted reader sees and a screen-reader user
 * would otherwise meet as silence.
 */
export function noSlotsCoveredNote(): string {
  return 'a drag selects the slots whose points it crosses — this one crossed none, so nothing was selected';
}

/**
 * THE VALUES A NUMERIC SPAN COVERS — {@link slotsCovered}'s twin for a RUN of
 * numbers, and the one owner of that question, asked in DATA space so the
 * caller's own scale stays the only thing that inverts a pixel (`VizLine`'s
 * numeric brush inverts through its `linearScale` and asks this).
 *
 * WHY A RUN NEEDS ONE AT ALL, when the clause it lands is the span itself: a
 * drag that covers no value is not a selection — an interval nothing can
 * answer is the empty keep-list one layer along, and the band arm already
 * refuses that shape ({@link noSlotsCoveredNote}). So the chart asks what the
 * span reached before it emits, and says {@link noValuesCoveredNote} when the
 * answer is nothing.
 *
 * INCLUSIVE at both ends, and ORDER-FREE in its bounds, exactly as
 * {@link slotsCovered} is: a right-to-left drag and a left-to-right one over
 * one span are one selection. The answer keeps the order it was GIVEN — the
 * caller's positions are the axis's own order, never the pointer's.
 */
export function valuesCovered(values: readonly number[], a: number, b: number): readonly number[] {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return values.filter((v) => v >= lo && v <= hi);
}

/**
 * THE WORDS FOR A DRAG OVER A RUN THAT COVERED NO VALUE — the numeric brush's
 * own sentence, owned here beside {@link noSlotsCoveredNote} for the reason
 * that one is: a gesture that selected nothing is news, and one owner means
 * two charts cannot word it two ways. Its own words, not the band's: a run has
 * no slots, and a reader told about slots on an axis of numbers would go
 * looking for something that is not there.
 */
export function noValuesCoveredNote(): string {
  return 'a drag selects the values its span covers — this one covered none, so nothing was selected';
}

/**
 * THE WORDS FOR A HISTOGRAM RANGE THAT COVERED NO BUCKET — {@link noValuesCoveredNote}'s sentence for the
 * histogram, whose brush snaps to whole buckets: a drag or a key range between them, or past the last one,
 * selects nothing, and the reader is told so rather than meeting silence.
 */
export function noBucketsCoveredNote(): string {
  return 'a range selects the buckets it covers — this one covered none, so nothing was selected';
}
