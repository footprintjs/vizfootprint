import { type RawBarProps, useBarRows } from '../observations/bar.js';
import { dateBarPress, SEVERAL_DATES } from '../observations/dateBars.js';
import { useTextScale } from '../../theme/TextScale.js';
import { useViewRoom } from '../refusal/viewRoom.js';
import { useFrameYFormat } from '../../primitives/yTarget.js';
import { useReencodePicker } from '../../primitives/reencode.js';
import { useRef } from 'react';
import { useHoverVoice } from '../hover/index.js';
import type { VizBarProps, BarDatum } from '../barProps.js';
import type { JSX, PointerEvent as ReactPointerEvent } from 'react';
import { useBarLayout, COUNT_TICK_STEPS, slotCompat } from './layout.js';
import { highlightedParts, shareTip, countWords, ShareMark } from '../share/index.js';
import { groupOf, groupInk, groupedName } from '../groups/groups.js';
import { slotPress, slotValues } from '../../primitives/slotValues.js';
import { announce } from '../../primitives/announce.js';
import { toggleInSetEmission, clickEmission, matchEmission } from '../../primitives/pointSelect.js';
import { svgPoint } from '../../primitives/svgPoint.js';
import { slotAt, bandStart, bandWidth, labelsFit, roundTicksThatFit, bandCentre } from '../../primitives/scales.js';
import { BAR_PAD as PAD } from '../chartPads.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import { drawYTarget } from '../../primitives/yTarget.js';
import { fitTick, TICK_ANGLE } from '../tickFit.js';
import { type PlotGeometry, type SvgBox, rectBox, type MarkAnswer, drawnBox, namesRow, usePlotLocator } from '../locate/index.js';
import { useBarScreen } from '../barScreen.js';
import { useMarkScreen } from '../markScreen.js';
import { barMarkRefusal, barHover, BarHit, BarButton } from '../barMarks.js';
import { plotRoomRefusal } from '../refusal/plotRoom.js';
import { barScale, visibleShare } from '../barGeometry.js';
import { measureTitle } from '../axisTitle.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { ChartRefusal } from '../refusal/ChartRefusal.js';
import { nothingDrawn, EmptyNote } from '../../primitives/nothingDrawn.js';
import { Axis, placeTicks } from '../../primitives/Axis.js';
import { inSet, markClass } from '../../primitives/useSelection.js';
import { GroupedBand } from '../groups/GroupedBand.js';
import { hoverWords } from '../hover/index.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { GroupKey } from '../groups/GroupKey.js';
import { measurementWords, measurementDetails } from '../measurement.js';
import { AxisLabel } from '../../primitives/AxisLabel.js';
import { EncodingPicker } from '../EncodingPicker.js';
import { boundField } from '../binding.js';

export function VizBar(props: RawBarProps): JSX.Element;
export function VizBar(props: VizBarProps): JSX.Element;
export function VizBar(inputProps: VizBarProps | RawBarProps): JSX.Element {
  const { props, aggregate, omitted = 0 } = useBarRows(inputProps);
  const { viewId = 'bar', highlight, colorOf, onEmit, onReencode, onReencodeRequest, fits } = props;
  const textScale = useTextScale();
  // the layout this chart is drawn inside, if any: a refusal names the host's size (`./refusal/viewRoom.tsx`)
  const view = useViewRoom();
  const frameFormat = useFrameYFormat();
  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);
  // SET-1 drag-run: pointer down on one bar, release over another selects the RUN between them (a
  // match). The run is tracked by CATEGORY (a poll may reorder the data mid-drag) and the pointer by
  // its x over the whole plot (a bar's own height is not the hit target; touch works through capture).
  const run = useRef<{ readonly pointer: number; readonly start: string; end: string } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const voice = useHoverVoice(props.hover);

  const {
    slots, bands, band, groupRead, unit, outside, grouped, slotRows, field, set, selection,
    width, bandNamed, span, countY, drawX, slanted, row, axisY, extentOf, data,
    top, categories, tickY, grouping, input, min, max, rejected, counted, height,
    linesAt, notesAt, topAt, namesAt, drawY, label, columns, hasOutside, barsDrawn, report,
    uncounted, crowded, baseline, hitWidth, plot, showValues, markInk, valueText, groups, key,
    keyTop, slotChannel, title, encoding,
  } = useBarLayout(props, textScale, omitted);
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
    if (aggregate !== undefined && pressed.value instanceof Date) {
      const held = inSet(category, set);
      const date = dateBarPress(field, pressed.value, { this: held, other: !held && set.values.length > 0 }, additive);
      if ('note' in date) announce(date.note);
      else onEmit?.(date.emission);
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
    const values = slotValues(bands.slice(lo, hi + 1).map((slot) => slot.category), slotRows);
    if (aggregate !== undefined && values.some((value) => value instanceof Date)) announce(SEVERAL_DATES);
    else onEmit?.(matchEmission(field, values, set.exclude));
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
  useChartDescription(includeValues => ({
    viewId, kind: 'bar', unitlessY: aggregate === 'count', title: name, unavailable: cramped, columns, fieldLabels: props.fieldLabels,
    channels: {
      x: { field, label, scale: 'band', domain: categories },
      y: { field: props.measure?.field, label: measured,
        unit, scale: 'linear', domain: tickY ? span : undefined },
      group: groupRead && { field: groupRead.field, scale: 'band', domain: groupRead.names },
    },
    marks: hasOutside ? undefined : barsDrawn, omitted: input.length - barsDrawn + omitted,
    selection, outline: set, hover: props.hover, details: { ...(aggregate ? { aggregate } : {}), ...measurementDetails(props.measurement, includeValues), outsideAxis: hasOutside },
    actions: [
      ...(onEmit && barsDrawn ? ['select', 'brush'] : []),
      ...(props.hover?.say && barsDrawn ? ['hover'] : []),
      ...(drawX && !props.measurement && (onReencodeRequest || onReencode) ? ['reencode'] : []),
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
        aria-label={name + measurementWords(props.measurement) + (empty?.name ?? (uncounted === undefined ? '' : ` — ${uncounted}`)) + (groupRead === undefined ? '' : groupedName(groupRead)) + crowded + named.map((note) => ` — ${note}`).join('') + target.words}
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
        {drawX && <AxisLabel x={width / 2} y={height - 8} text={label} channel={slotChannel} field={field} onOpen={props.measurement ? undefined : openPicker} {...(title.declared ? { room: width - PAD.l - PAD.r } : {})} />}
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
