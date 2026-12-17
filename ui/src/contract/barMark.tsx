import type { JSX } from 'react';
import { boundField } from '../charts/binding.js';
import { VizBar, type BarDatum, type VizBarProps } from '../charts/VizBar.js';
import type { RenderRow } from './types.js';
import type { MarkDraw } from './markDraw.js';
import { cellOf, num } from './rowValues.js';
import { slotName } from '../primitives/slotValues.js';
import { namedField, sentCount } from '../charts/share/index.js';
import { hoverPort, rowIdsOf } from '../charts/hover/index.js';
import { groupFieldOf } from '../charts/groups/groups.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import { barSlotChannel } from './barSlot.js';

// the slot channel's one owner lives in a file with no React, so the headless marks door reads it too
export { barSlotChannel } from './barSlot.js';

export interface BarRendererOptions extends WarningPlacementOption {
  /** The row field carrying the HOST-aggregated count. Default `'count'`. */
  readonly countField?: string;
  /** What that field measures, when it is not a number of rows: the chart's name, and the unit of every value (`VizBar` · `measure`). */
  readonly measure?: VizBarProps['measure'];
  /**
   * The row field carrying the HOST-aggregated HIGHLIGHTED count for the same
   * category: the part of the bar a highlight keeps, drawn solid over its
   * muted total ("this much of it", never dropped rows). Naming it (a
   * non-empty string) is what makes this renderer's `canHighlight` TRUE, and
   * the reason it must be named at all is the transform-ownership rule: rows
   * arrive as one row per category and the chart may never recount, so the
   * part can only reach it as a SECOND host aggregate on the row. Send the
   * field only while a highlight is live and leave it off every row on clear.
   * Absent = an ordinary chart, and `canHighlight: false`.
   */
  readonly highlightCountField?: string;
  readonly colorOf?: (category: string) => string;
  readonly recordRef?: VizBarProps['recordRef'];
  /**
   * The row field LISTING the rows each bar counts, one entry per row, so the
   * bar can take part in the contract's `hover`: it is drawn hovered when any
   * of them is in `RenderState.hover`, and says them on the `hover` verb.
   * Host-aggregated like the count. An entry is read as a row id by the one
   * rule (`rowIdText` from `vizfootprint/data`, through `../charts/hover` ·
   * `rowIdOf`): a text as written, a number no further than 2^53 - 1 from
   * zero as its shortest decimal (`7` is the row `"7"`, `1.50` the row
   * `"1.5"`), a bigint as its decimal; any other entry (a boolean, `null`,
   * `NaN`, a Date, a number past 2^53 - 1) is a row with no id, counted
   * but never hovered. Default
   * `'rowIds'`; a row without a list names no rows, and its bar neither shows
   * nor says a hover.
   */
  readonly rowIdsField?: string;
}

/** A layer's rows as the bars the chart draws, one owner: the mark reads it, and so do its adapter's words (`./layers/bar.ts`). */
export function barData(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, options: BarRendererOptions): BarDatum[] {
  const field = boundField(encodings, barSlotChannel(encodings), 'category');
  const countField = options.countField ?? 'count';
  // the row's own category CELL rides beside the label it is drawn under — the clause carries the
  // value, not the spelling (`BarDatum.cell` → `../primitives/slotValues.ts`, the one owner)
  const rowIdsField = options.rowIdsField ?? 'rowIds';
  // GROUPED where the layer binds `group` (`groupFieldOf`): each row's group cell rides beside its category,
  // and the chart reads it by the group rules (`../charts/groups`); unbound, the datum is as it always was
  const groupField = groupFieldOf(encodings);
  return rows.map((r) => ({ category: slotName(cellOf(r, field)), cell: cellOf(r, field), count: num(cellOf(r, countField)), rowIds: rowIdsOf(cellOf(r, rowIdsField)), ...(groupField === undefined ? {} : { group: cellOf(r, groupField) }) }));
}

/** One layer (or one view) of bars. `ownKey` false: a frame draws a grouped layer's key beside the plot, so the bar draws none in its box. */
export function barMark(d: MarkDraw, options: BarRendererOptions, ownKey = true): JSX.Element {
  const highlightField = namedField(options.highlightCountField);
  const field = boundField(d.encodings, barSlotChannel(d.encodings), 'category');
  const groupField = groupFieldOf(d.encodings);
  const grouped = (r: (typeof d.rows)[number]) => (groupField === undefined ? {} : { group: cellOf(r, groupField) });
  const data = barData(d.rows, d.encodings, options);
  // WHAT THE HOST SENT, AS SENT: a row that carries nothing on the field names no bar, and a cell
  // that is not a number reaches the chart as one it cannot read (`sentCount`), never as zero. Whether
  // a highlight is live, and what each bar then shows, is the chart's one rule (`../charts/share`).
  const highlight = highlightField === undefined ? undefined : d.rows.flatMap((r) => {
    const count = sentCount(cellOf(r, highlightField));
    return count === undefined ? [] : [{ category: slotName(cellOf(r, field)), count, ...grouped(r) }];
  });
  return (
    <VizBar
      viewId={d.viewId}
      // the words declared for the fields it draws (2.3): the chart titles its axes with them, as when mounted directly
      {...(d.fieldLabels === undefined ? {} : { fieldLabels: d.fieldLabels })}
      data={data}
      highlight={highlight}
      measure={options.measure}
      field={field}
      // the axis title asks for a field by the channel the layer bound (`barSlotChannel`)
      encoding={d.encodings}
      selection={d.selection}
      hover={hoverPort(d.hover, d.callbacks.hover, d.hoverPartly)}
      colorOf={options.colorOf}
      recordRef={options.recordRef}
      width={d.width}
      height={d.height}
      domain={d.domain}
      // a bar takes the FIRST scale — the LEFT edge — and never the second (law 2, refused upstream by
      // `stackRefusal`), so `'y'` reaches this chart and `d.axisSide` with it is always `'left'`: not
      // forwarded, because `VizBar` has no side to read — the only edge it can be handed is the one it draws on
      axes={d.axes}
      {...(d.scaleHue === undefined ? {} : { scaleHue: d.scaleHue })}
      onEmit={d.callbacks.emit}
      onReencodeRequest={d.callbacks.reencodeRequest}
      {...(groupField === undefined ? {} : { groupField, groupKey: ownKey })}
    />
  );
}
