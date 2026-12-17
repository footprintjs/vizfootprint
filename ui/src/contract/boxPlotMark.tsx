import type { JSX } from 'react';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { boundField } from '../charts/binding.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import type { MarkDraw } from './markDraw.js';
import { cellOf, edge, num } from './rowValues.js';
import { slotName } from '../primitives/slotValues.js';

export interface BoxPlotRendererOptions extends WarningPlacementOption {
  /** The row field carrying the category label. Default `'category'`. */
  readonly categoryField?: string;
  /** The unit word for tooltips. Default `'rows'`. */
  readonly countLabel?: string;
}

/** A row's outliers array, defensively typed (a malformed host row degrades to none, never a crash). */
function outliersOf(v: unknown): readonly (number | string)[] {
  return Array.isArray(v) ? v.map(edge) : [];
}

/** One layer (or one view) of host-summarized boxes. */
export function boxPlotMark(d: MarkDraw, options: BoxPlotRendererOptions): JSX.Element {
  const xField = boundField(d.encodings, 'x', 'category');
  const yField = boundField(d.encodings, 'y', 'value');
  const categoryField = options.categoryField ?? 'category';
  const countLabel = options.countLabel;
  const data = d.rows.map((r) => ({
    category: slotName(cellOf(r, categoryField)),
    // the clause carries the CELL, not the label (`BoxPlotDatum.cell` — the `BarDatum.cell` law on the
    // band this mark stands on, through the same one owner)
    cell: cellOf(r, categoryField),
    q1: edge(cellOf(r, 'q1')),
    median: edge(cellOf(r, 'median')),
    q3: edge(cellOf(r, 'q3')),
    whiskerLo: edge(cellOf(r, 'whiskerLo')),
    whiskerHi: edge(cellOf(r, 'whiskerHi')),
    outliers: outliersOf(r['outliers']),
    // a summary that says no count has none: the box is drawn, and no row count is said of it
    count: num(cellOf(r, 'count')),
  }));
  return (
    <VizBoxPlot
      viewId={d.viewId}
      // the words declared for the fields it draws (2.3): the chart titles its axes with them, as when mounted directly
      {...(d.fieldLabels === undefined ? {} : { fieldLabels: d.fieldLabels })}
      data={data}
      xField={xField}
      yField={yField}
      countLabel={countLabel}
      selection={d.selection}
      width={d.width}
      height={d.height}
      domain={d.domain}
      // a histogram and a box plot take neither side of a two-scale frame (law 2, refused upstream by
      // `stackRefusal`), so `'y'` never arrives here; `=== true` keeps the chart's boolean prop honest without a cast
      axes={d.axes === true}
      onEmit={d.callbacks.emit}
      onReencodeRequest={d.callbacks.reencodeRequest}
    />
  );
}
