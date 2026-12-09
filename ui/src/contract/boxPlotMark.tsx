import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { boundField } from '../charts/binding.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import type { MarkDraw } from './markDraw.js';
import { cellOf } from './rowValues.js';
import { slotName } from '../primitives/slotValues.js';

export interface BoxPlotRendererOptions extends WarningPlacementOption {
  /** The row field carrying the category label. Default `'category'`. */
  readonly categoryField?: string;
  /** The unit word for tooltips. Default `'rows'`. */
  readonly countLabel?: string;
}

/** A summary field from a host row — numbers and ISO strings pass through, anything else is 0. */
function stat(v: unknown): number | string {
  return typeof v === 'number' || typeof v === 'string' ? v : 0;
}

/** A row's outliers array, defensively typed (a malformed host row degrades to none, never a crash). */
function outliersOf(v: unknown): readonly (number | string)[] {
  return Array.isArray(v) ? v.filter((o): o is number | string => typeof o === 'number' || typeof o === 'string') : [];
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
    q1: stat(r['q1']),
    median: stat(r['median']),
    q3: stat(r['q3']),
    whiskerLo: stat(r['whiskerLo']),
    whiskerHi: stat(r['whiskerHi']),
    outliers: outliersOf(r['outliers']),
    count: typeof r['count'] === 'number' ? r['count'] : 0,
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
