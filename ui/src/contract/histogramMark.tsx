import type { JSX } from 'react';
import { boundField } from '../charts/binding.js';
import { VizHistogram, type VizHistogramProps } from '../charts/VizHistogram.js';
import type { MarkDraw } from './markDraw.js';
import type { HistogramBinDatum } from '../charts/histogramBins.js';
import type { RenderRow } from './types.js';
import { cellOf, edge, num } from './rowValues.js';
import { namedField, sentCount } from '../charts/share/index.js';
import { hoverPort, rowIdsOf } from '../charts/hover/index.js';
import { groupFieldOf } from '../charts/groups/groups.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';

export interface HistogramRendererOptions extends Pick<VizHistogramProps, 'highlightColor' | 'recordRef'>, WarningPlacementOption {
  /** The colour of one group, where the layer binds `group` (`VizHistogramProps.groupField`). Absent = the group palette. */
  readonly colorOf?: (group: string) => string;
  /** The row field carrying the HOST-computed lower bucket edge. Default `'x0'`. */
  readonly x0Field?: string;
  /** The row field carrying the HOST-computed upper bucket edge. Default `'x1'`. */
  readonly x1Field?: string;
  /** The row field carrying the HOST-computed bucket count. Default `'count'`. */
  readonly countField?: string;
  /**
   * The row field carrying the HOST-computed HIGHLIGHTED count of the same
   * bucket (`recountBins` over the rows a highlight keeps, on the same edges).
   * Naming it (a non-empty string) makes this renderer's `canHighlight` TRUE.
   * Send the field only while a highlight is live and leave it off every row
   * on clear. Absent = an ordinary chart, and `canHighlight: false`.
   */
  readonly highlightCountField?: string;
  /** The unit word for tooltips. Default `'rows'`. */
  readonly countLabel?: string;
  /**
   * The row field LISTING the rows each bucket counts, one entry per row, so the
   * bucket can take part in the contract's `hover`: it is drawn hovered when any
   * of them is in `RenderState.hover`, and says them on the `hover` verb.
   * Host-computed like the count. An entry is read as a row id by the one
   * rule (`rowIdText` from `vizfootprint/data`, through `../charts/hover` ·
   * `rowIdOf`): a text as written, a number no further than 2^53 - 1 from
   * zero as its shortest decimal (`7` is the row `"7"`, `1.50` the row
   * `"1.5"`), a bigint as its decimal; any other entry (a boolean, `null`,
   * `NaN`, a Date, a number past 2^53 - 1) is a row with no id, counted
   * but never hovered. Default
   * `'rowIds'`; a row without a list names no rows, and its bucket neither shows
   * nor says a hover.
   */
  readonly rowIdsField?: string;
}

/** A layer's rows as the bins the histogram draws, one owner: the mark reads it, and so do its adapter's words (`./layers/histogram.ts`). */
export function histogramData(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, options: HistogramRendererOptions): HistogramBinDatum[] {
  const x0Field = options.x0Field ?? 'x0';
  const x1Field = options.x1Field ?? 'x1';
  const countField = options.countField ?? 'count';
  const highlightField = namedField(options.highlightCountField);
  // what the host sent on the row, as sent (`sentCount`): the chart's one rule reads it (`../charts/share`)
  const rowIdsField = options.rowIdsField ?? 'rowIds';
  // OVERLAID where the layer binds `group` (`groupFieldOf`): each bin's group cell rides beside its edges
  const groupField = groupFieldOf(encodings);
  return rows.map((r) => ({ x0: edge(cellOf(r, x0Field)), x1: edge(cellOf(r, x1Field)), count: num(cellOf(r, countField)), rowIds: rowIdsOf(cellOf(r, rowIdsField)), ...(highlightField === undefined ? {} : { highlightCount: sentCount(cellOf(r, highlightField)) }), ...(groupField === undefined ? {} : { group: cellOf(r, groupField) }) }));
}

/** One layer (or one view) of host-binned buckets. `ownKey` false: a frame draws a grouped layer's key beside the plot, so the histogram draws none in its box. */
export function histogramMark(d: MarkDraw, options: HistogramRendererOptions, ownKey = true): JSX.Element {
  const field = boundField(d.encodings, 'x', 'value');
  const groupField = groupFieldOf(d.encodings);
  const data = histogramData(d.rows, d.encodings, options);
  return (
    <VizHistogram
      viewId={d.viewId}
      // the words declared for the fields it draws (2.3): the chart titles its axes with them, as when mounted directly
      {...(d.fieldLabels === undefined ? {} : { fieldLabels: d.fieldLabels })}
      data={data}
      field={field}
      countLabel={options.countLabel}
      highlightColor={options.highlightColor}
      recordRef={options.recordRef}
      selection={d.selection}
      hover={hoverPort(d.hover, d.callbacks.hover, d.hoverPartly)}
      width={d.width}
      height={d.height}
      domain={d.domain}
      // a histogram and a box plot take neither side of a two-scale frame (law 2, refused upstream by
      // `stackRefusal`), so `'y'` never arrives here; `=== true` keeps the chart's boolean prop honest without a cast
      axes={d.axes === true}
      onEmit={d.callbacks.emit}
      onReencodeRequest={d.callbacks.reencodeRequest}
      {...(groupField === undefined ? {} : { groupField, groupKey: ownKey, ...(options.colorOf === undefined ? {} : { colorOf: options.colorOf }) })}
    />
  );
}
