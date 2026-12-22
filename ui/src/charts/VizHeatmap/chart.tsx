import type { VizHeatmapProps } from './types.js';
import type { JSX } from 'react';
import { useCellLayout, edgesOf, type ColumnGeom, edgePos, PAD, labelGutter, edgeLabel, fitLabel, yCompat } from './layout.js';
import { slotPress } from '../../primitives/slotValues.js';
import { sameValue } from '../../primitives/heldValues.js';
import { pressedRange, isRangeInForce } from '../histogramBins.js';
import { selfSelectedCell } from '../../contract/selection.js';
import { finiteBound, endValue } from '../../primitives/rangeInForce.js';
import { announce } from '../../primitives/announce.js';
import type { CellSide } from 'vizfootprint/data';
import { useReencodePicker } from '../../primitives/reencode.js';
import type { LocateValue, NoPlaceReason, MarkName } from '../../contract/locate.js';
import { dateValue, type SvgBox, rectBox, boundsIndex, usePlotLocator, type MarkAnswer, drawnBox } from '../locate/index.js';
import { edgeTicks, edgeLabelsFit } from '../edgeTicks.js';
import { plotRoomRefusal } from '../refusal/plotRoom.js';
import { scaleFor, TICK_LINE_PX, TICK_GAP_PX, excludedNote, noValueNote, rampStep, EMPTY_FILL, SEQ_RAMP_STEPS } from '../../primitives/scales.js';
import { ChartRefusal } from '../refusal/ChartRefusal.js';
import { markOutline } from '../markScreen.js';
import { amountText } from '../../primitives/amount.js';
import { keyActivates } from '../../primitives/pointSelect.js';
import { AxisLabel } from '../../primitives/AxisLabel.js';
import { MarginNotes } from '../frameWarnings/MarginNotes.js';
import { EncodingPicker } from '../EncodingPicker.js';
import { defaultCompat } from '../../primitives/compat.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';

export function VizHeatmap(props: VizHeatmapProps): JSX.Element {
  const layout = useCellLayout(props);
  const {
    data, rows, cols, selection, onEmit, xField, yField, onReencodeRequest, d0, d1, unknown,
    seenRows, cellRect, svgRef, padL, width, top, plotBottom, x, xKind, height, linesAt, excluded,
    axes, view, countLabel, xName, yName, report, unheld, missing, outside, counts, max,
    screenMark, rowY, rowH, maxChars, xTitle, yTitle, groups, viewId, columns, fits, onReencode,
    hasOutside, input,
  } = layout;

  // WHAT EACH ROW LABEL STANDS FOR — the y side of this chart's cell is a BAND, so the value it
  // addresses is the one the ROWS hold under that label and never the label itself (`slotPress` →
  // `slotValues`, the one owner the bar's click and the band line's tap ask). Folded ONCE per row
  // label, because both readers below need it: the outline (a landed cell holds the typed value, so a
  // comparison against the label would never match its own clause) and the gesture. A row a press
  // cannot address — the labels name several values — is answered with the owner's own sentence.
  const ySlotRows = data.map((c) => ({ name: c.y, cell: c.yCell }));
  const pressedY = new Map(rows.map((y) => [y, slotPress(y, ySlotRows)] as const));
  // WHAT A PRESS ON EACH COLUMN SELECTS on the x side: the bucket as the bins count it, through the
  // histogram's own press (`pressedRange` → the library's one owner, `binRange`) over the columns this
  // chart draws, sorted by their edges above — every column leaves out its top edge, the last keeps it
  const bucketEdges = cols.map(edgesOf);
  const xSide = (c: ColumnGeom): readonly [unknown, unknown] => pressedRange(bucketEdges, cols.indexOf(c));
  // the view's OWN live cell, from the addressable fold — the outline and the toggle both read it
  const own = selection ? selfSelectedCell(selection) : null;
  // every row label in `rows` came from `data`, so the fold above has an answer for each one
  const onRow = (y: string): boolean => {
    const press = pressedY.get(y)!;
    if (own === null || 'note' in press) return false;
    // a date by its moment, whichever way the record holds it; anything else with its type
    return press.value instanceof Date ? sameValue(own.values[1], press.value) : JSON.stringify(own.values[1]) === JSON.stringify(press.value);
  };
  // WHAT IS DRAWN (the histogram's rule): a cell is outlined when its row is the y value in force and its
  // column lies inside the x range in force, by position — each end placed at its value (`endValue`, so a
  // left-out end is placed where it is), a date by its epoch, a number only when finite. A cell in force is
  // always shown, whatever range a press on it would land: an old closed range, an agent's, a wider one.
  const xSideHeld = own !== null && Array.isArray(own.values[0]) ? (own.values[0] as readonly unknown[]) : null;
  const placeBound = (bound: unknown): number | null => (typeof bound === 'string' ? edgePos(bound) : finiteBound(bound));
  const heldLo = xSideHeld === null ? null : placeBound(endValue(xSideHeld[0]));
  const heldHi = xSideHeld === null ? null : placeBound(endValue(xSideHeld[1]));
  const isDrawnInForce = (c: ColumnGeom, y: string): boolean => heldLo !== null && heldHi !== null && c.p0 >= heldLo && c.p1 <= heldHi && onRow(y);
  // WHAT A PRESS DOES: it clears only when the range it lands IS the range in force — compared end by end
  // (`isRangeInForce` → `sameRange`: a carried copy of the pair is not the recorded object, and a left-out
  // end must match a left-out end). Only then does the cell say "click to clear" and stand `aria-pressed`.
  const isSelected = (c: ColumnGeom, y: string): boolean => onRow(y) && isRangeInForce(own!.values[0], xSide(c));

  const emitCell = (c: ColumnGeom, y: string): void => {
    if (isSelected(c, y)) {
      // clicking the selected cell again CLEARS the whole cell — both constraints release
      onEmit?.({ rawValue: null, encoding: { kind: 'cell', fields: [xField, yField] } });
      return;
    }
    const press = pressedY.get(y)!;
    if ('note' in press) {
      announce(press.note);
      return;
    }
    // `edgesOf` keeps both edges of a column of one kind, so the range is a side the cell rail holds; a `Date` is a
    // plain value a side is compared with as a moment, which its type leaves unsaid
    onEmit?.({ rawValue: [xSide(c) as CellSide, press.value as CellSide], encoding: { kind: 'cell', fields: [xField, yField] } });
  };

  const { pickerChannel, openPicker, closePicker } = useReencodePicker(onReencodeRequest);

  // WHERE IS IT ON SCREEN (`./locate`): the bucket axis and the band of rows, read only when the host asks. A
  // cell is the rect drawn for one column and one row, the two bands of D3's and Vega's heatmap; it is found by
  // the bucket a press on it selects, so a range that spans several columns, or part of one, names no cell.
  const isDate = cols.length > 0 && typeof cols[0]!.x0 === 'string';
  const readX = (value: LocateValue): number | null => (isDate ? dateValue(value) : typeof value === 'number' ? value : null);
  type Side = LocateValue | readonly [LocateValue, LocateValue];
  /** The drawn column and row a cell names, or why it names none. */
  type DrawnCell = { readonly col: ColumnGeom; readonly row: string };
  const cellOf = (xSide: Side, ySide: Side): DrawnCell | { readonly missing: NoPlaceReason } => {
    // a heatmap cell is one bucket by one row: one value on x, or a range of rows, is no cell of it
    if (!Array.isArray(xSide) || Array.isArray(ySide)) return { missing: 'no-mark' };
    const ends = xSide as readonly [LocateValue, LocateValue];
    const a = readX(ends[0]);
    const b = readX(ends[1]);
    if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || typeof ySide !== 'string') return { missing: 'not-placeable' };
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const col = cols.find((c) => c.p0 === lo && c.p1 === hi);
    if (col === undefined) {
      // a bucket the chart was given but could not place on its axis is held, not drawn
      if (data.some((c) => edgePos(c.x0) === lo && edgePos(c.x1) === hi)) return { missing: 'not-drawn' };
      const [low, high] = [Math.min(d0, d1), Math.max(d0, d1)];
      return lo < low || hi > high ? { missing: 'outside-domain' } : { missing: 'no-mark' };
    }
    if (unknown.has(`${col.x0}|${ySide}`)) return { missing: 'not-drawn' };
    return seenRows.has(ySide) ? { col, row: ySide } : { missing: 'no-mark' };
  };
  const boxOfCell = (col: ColumnGeom, row: string): SvgBox => {
    const r = cellRect(col, row);
    return rectBox(r.x, r.y, r.width, r.height);
  };
  const cellAt = boundsIndex<DrawnCell>(
    () => rows.flatMap(row => cols.filter(col => !unknown.has(`${col.x0}|${row}`)).map(col => ({ col, row }))),
    cell => boxOfCell(cell.col, cell.row),
  );
  usePlotLocator(props.locate, svgRef, () => ({
    plot: { left: padL, right: width - PAD.r, top, bottom: plotBottom },
    // with no column and no domain a frame declared, the chart draws no bucket and no edge: no scale on x
    ...(cols.length > 0 || props.domain?.x !== undefined ? { x: { type: 'number' as const, scale: x, ...(xKind === undefined ? {} : { kind: xKind }), read: readX, field: xField } } : {}),
    ...(rows.length > 0 ? { y: { type: 'band' as const, categories: rows, from: top, to: plotBottom, field: yField } } : {}),
    mark: (name): MarkAnswer => {
      if (name.by !== 'cell') return { missing: 'not-answered' };
      const cell = cellOf(name.x, name.y);
      return 'missing' in cell ? cell : drawnBox(boxOfCell(cell.col, cell.row));
    },
    // buckets may overlap: a press lands on the cell drawn last there, row by row and column by column as drawn below
    onTop: (name, at) => {
      // asked only of a mark `mark` above answered with a box, so a cell this chart draws
      const asked = name as Extract<MarkName, { readonly by: 'cell' }>;
      const cell = cellOf(asked.x, asked.y) as DrawnCell;
      const on = cellAt(at);
      return on !== undefined && on.col === cell.col && on.row === cell.row;
    },
  }));

  // x edge ticks, thinned by available pixels (`./edgeTicks.ts`, shared with the histogram)
  const edges = edgeTicks(cols, x, width - padL - PAD.r);

  const legendW = 18;
  const legendX = (i: number): number => padL + i * (legendW + 2);
  // a size that leaves the plot too little room to draw readably, along either axis: refused in words naming what is missing (`./refusal/plotRoom.ts`, the one owner),
  // never drawn at no size, a negative one or mirrored, nor with its labels on each other. Its other warnings still go to the collection above it.
  const cramped = plotRoomRefusal('heatmap', { width, height }, {
    // the margins at a size: the label gutter the width gives, the top grown by the notes' lines as above
    layoutAt: (at) => { const lines = linesAt({ excluded }); return { plot: { width: at.width - labelGutter(at.width).padL - PAD.r, height: at.height - PAD.t - lines.room - PAD.b }, entries: lines.entries }; },
    ...(axes
      ? {
          labelsFit: {
            // the edge labels under the columns, chosen by the same rule on a plot that long
            width: (length: number) => { const at = scaleFor(xKind)(d0, d1, 0, length); return edgeLabelsFit(cols, edgeTicks(cols, at, length), at); },
            // one row label per row: each row at least a line of tick text and the gap the axes keep
            height: (length: number) => length / Math.max(1, rows.length) >= TICK_LINE_PX + TICK_GAP_PX,
          },
        }
      : {}),
  }, view);
  const name = props.ariaLabel ?? `${countLabel} by ${xName} and ${yName}`;
  // Count cells in the actual drawing pass. A sparse grid paints neutral cells
  // for absent combinations but leaves an explicit missing count blank.
  let cells = 0;
  let supplied = 0;
  const picture = cramped !== undefined ? <>{report}<ChartRefusal sentence={cramped} /></> : (
    <>
      <svg
        ref={svgRef}
        className={`vzf-chart vzf-heatmap${props.className ? ' ' + props.className : ''}`}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={name + excludedNote(unheld) + noValueNote(missing) + outside.map((note) => ` — ${note}`).join('')}
      >
        {/* cells: color = count on the shared ramp; 0 = the honest neutral */}
        {rows.map((yLabel) =>
          cols.map((c) => {
            if (unknown.has(`${c.x0}|${yLabel}`)) return null;
            const value = counts.get(`${c.x0}|${yLabel}`);
            cells++;
            if (value !== undefined) supplied++;
            const count = value ?? 0;
            const hasData = count > 0 && max > 0;
            const drawn = isDrawnInForce(c, yLabel);
            const clears = isSelected(c, yLabel);
            const rect = cellRect(c, yLabel);
            const range = `${edgeLabel(c.x0)}–${edgeLabel(c.x1)}`;
            return (
              <rect
                key={`${c.x0}|${yLabel}`}
                ref={value !== undefined && value >= 0 && c.p0 >= d0 && c.p1 <= d1 ? screenMark?.({
                  address: [c.x0, c.x1, yLabel], label: `${range} × ${yLabel}`, measure: value, outline: markOutline(drawn),
                }) : undefined}
                className={`vzf-heatcell${hasData ? '' : ' vzf-heatcell-empty'}${drawn ? ' vzf-selected' : ''}`}
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={2}
                fill={hasData ? `var(--vzf-seq-${rampStep(count, max)})` : EMPTY_FILL}
                role="button"
                tabIndex={0}
                aria-pressed={clears}
                aria-label={
                  hasData
                    ? `${xName} ${range} and ${yName} ${yLabel} · ${amountText(count, countLabel)}`
                    : `${xName} ${range} and ${yName} ${yLabel} · no ${countLabel}`
                }
                data-cell={`${c.x0}|${yLabel}`}
                onClick={() => emitCell(c, yLabel)}
                onKeyDown={keyActivates(() => emitCell(c, yLabel))}
              >
                <title>
                  {hasData
                    ? `${range} × ${yLabel} · ${amountText(count, countLabel)} · click to ${clears ? 'clear' : 'select'}`
                    : `${range} × ${yLabel} · no ${countLabel} under the current selection`}
                </title>
              </rect>
            );
          }),
        )}
        {/* y category labels (row headers) — absent while the FRAME draws one merged guide for the stack */}
        {axes && rows.map((yLabel) => (
          <text key={yLabel} className="vzf-tick vzf-heat-row" x={padL - 6} y={rowY(yLabel) + rowH / 2 + 3} textAnchor="end">
            {fitLabel(yLabel, maxChars)}
          </text>
        ))}
        {/* x baseline + edge ticks — the emitted intervals name exactly these edges */}
        {axes && <line className="vzf-axis" x1={padL} y1={plotBottom} x2={width - PAD.r} y2={plotBottom} />}
        {axes && edges.map((e, i) => (
          <g key={`e${i}`}>
            <line className="vzf-axis" x1={x(e.pos)} y1={plotBottom} x2={x(e.pos)} y2={plotBottom + 4} />
            <text className="vzf-tick" x={x(e.pos)} y={plotBottom + 16} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}
        {/* legend: the shared five-step ramp; honest absence line when empty (the map precedent) */}
        <g className="vzf-heat-legend" aria-hidden="true">
          {Array.from({ length: SEQ_RAMP_STEPS }, (_, i) => (
            <rect key={i} className="vzf-map-swatch" x={legendX(i)} y={height - 30} width={legendW} height={8} rx={2} fill={`var(--vzf-seq-${i + 1})`} />
          ))}
          {max > 0 ? (
            <text className="vzf-map-minmax" x={legendX(SEQ_RAMP_STEPS) + 4} y={height - 22}>
              0 – {amountText(max, countLabel)}
            </text>
          ) : (
            <text className="vzf-map-note" x={legendX(0)} y={height - 22}>
              no {countLabel} under the current selection
            </text>
          )}
        </g>
        {/* the two interactive axis labels — both re-encode affordances */}
        {axes && <AxisLabel x={(padL + width - PAD.r) / 2} y={height - 8} text={xName} channel="x" field={xField} onOpen={openPicker} {...(xTitle.declared ? { room: width - padL - PAD.r } : {})} />}
        {axes && <AxisLabel x={14} y={(top + plotBottom) / 2} text={yName} channel="y" field={yField} rotate={-90} onOpen={openPicker} {...(yTitle.declared ? { room: plotBottom - top } : {})} />}
        {/* what a transform could not place and a column outside its span: one stack in the top margin
            (`MarginNotes`), never inside the plot or over an axis label; the accessible name carries the same */}
        <MarginNotes groups={groups} x={padL} y={PAD.t - 4} />
        {report}
        <desc>{`view ${viewId}: click a cell to select ${xName} and ${yName} together; click it again to clear`}</desc>
      </svg>
      <EncodingPicker
        open={pickerChannel !== null}
        viewId={viewId}
        channel={pickerChannel ?? 'x'}
        columns={columns}
        fits={fits}
        currentField={pickerChannel === 'y' ? yField : xField}
        compatible={(channel, column) => (channel === 'y' ? yCompat(channel, column) : defaultCompat(channel, column))}
        onReencode={(v, c, f) => onReencode?.(v, c, f)}
        onClose={closePicker}
      />
    </>
  );
  useChartDescription(() => ({
    viewId, kind: 'heatmap', title: name, unavailable: cramped, columns, fieldLabels: props.fieldLabels,
    channels: {
      x: { field: xField, label: xName, scale: isDate ? 'date' : xKind ?? 'linear', domain: cols.length || props.domain?.x ? x.domain : undefined },
      y: { field: yField, label: yName, scale: 'band', domain: rows },
      color: { label: countLabel, scale: 'quantized', domain: max > 0 ? [0, max] : undefined },
    },
    marks: hasOutside ? undefined : cells, omitted: input.length - supplied, selection,
    actions: [
      ...(onEmit && cells ? ['select'] : []),
      ...(axes && (onReencodeRequest || onReencode) ? ['reencode'] : []),
    ],
    details: { rows: rows.length, columns: cols.length, sparseCells: cells - supplied, outsideAxis: hasOutside },
  }));
  return picture;
}
