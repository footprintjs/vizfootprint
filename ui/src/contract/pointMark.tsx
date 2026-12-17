import { bindPickCells } from './pickCells.js';
import type { JSX } from 'react';
import { VizScatter, scatterBrushMode, type VizScatterProps } from '../charts/VizScatter.js';
import { boundField } from '../charts/binding.js';
import { hoverPort, rowIdOf } from '../charts/hover/index.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import type { MarkDraw } from './markDraw.js';
import type { EmissionKind } from './types.js';
import { perRows } from './rowData.js';
import { sharedScaleOf } from './sharedChannel.js';
import { cellOf, num } from './rowValues.js';
import { windowProps } from './windowProps.js';
import { epochOf } from '../primitives/scales.js';
import { slotName } from '../primitives/slotValues.js';

export interface ScatterRendererOptions extends Pick<VizScatterProps, 'brushAxis' | 'legend' | 'legendLimit' | 'selectGroups' | 'nearby'>, WarningPlacementOption {
  /** Source field containing the optional visible and accessible point name. */
  readonly labelField?: string;
  /** The row field carrying a stable point id. Default `'id'`. */
  readonly idField?: string;
  readonly colorOf?: (category: string | undefined) => string;
}

/**
 * What a scatter can land, by its brush: a box (`brushAxis: 'xy'`) lands one `cell` on its two fields, any
 * other mode one `interval`. Both doors declare it in their hello (`scatterRenderer`, `pointLayer`).
 */
export function pointEmissionKinds(brushAxis: unknown, selectGroups?: unknown, field?: string): readonly EmissionKind[] {
  const brush: EmissionKind = scatterBrushMode(brushAxis) === 'xy' ? 'cell' : 'interval';
  // a legend press selects one group: the point a bar press lands (`selectGroups`)
  const kinds: EmissionKind[] = [brush];
  if (selectGroups === true) kinds.push('point');
  if (field) kinds.push('match');
  return kinds;
}

/** Use the same instant as the temporal domain. An unreadable date has no position. */
function coordinate(cell: unknown, temporal: boolean): number {
  return temporal ? (epochOf(cell) ?? NaN) : num(cell);
}

/** One layer (or one view) of points. */
export function pointMark(d: MarkDraw, options: ScatterRendererOptions, screen?: VizScatterProps['screen']): JSX.Element {
  const x = boundField(d.encodings, 'x', 'x');
  const y = boundField(d.encodings, 'y', 'y');
  const color = d.encodings['color'];
  const idField = options.idField ?? 'id';
  // one datum a row, derived again only when the rows read differently (`perRows`): a host update that brings
  // the same rows (a hover, a selection) hands the chart the same data, so it keeps the points it drew
  const dateX = sharedScaleOf(d.frame, 'x') === 'temporal';
  const dateY = sharedScaleOf(d.frame, 'y') === 'temporal';
  const fields = [idField, x, y, ...(color === undefined ? [] : [color]), ...(options.labelField === undefined ? [] : [options.labelField])];
  const reading = JSON.stringify([idField, x, y, color ?? null, options.labelField ?? null, dateX, dateY]);
  const data = perRows({ owner: d.callbacks, mark: `point ${d.layerId ?? ''}`, reading, rows: d.rows, fields }, () => d.rows.map((r, i) => ({
    id: String(cellOf(r, idField) ?? i),
    x: coordinate(cellOf(r, x), dateX),
    y: coordinate(cellOf(r, y), dateY),
    // a group is named as a bar names its slot (`slotName`): a missing cell is the group "null" or "undefined"
    category: color !== undefined ? slotName(cellOf(r, color)) : undefined,
    // the colour cell as the row holds it: what a legend press lands (`VizScatter` · `categoryValue`)
    ...(color === undefined ? {} : { categoryValue: cellOf(r, color) }),
    row: r,
    // the row's own id, never the index fallback above: an index is no row id a host holds (`../charts/hover`)
    rowIds: [rowIdOf(cellOf(r, idField))],
  })));
  // WHAT A SELECTION DIMS IS DECIDED AGAIN ON EVERY HOST UPDATE. A clause is judged against the row itself,
  // under a field the points may not be drawn from, so a cell edited where it stands is not in the reading
  // above. A selection that is a new object makes the chart ask each row again (`VizScatter` · `keep`); the
  // points whose answer did not change are not built again (`../charts/markLayers`). No clause, nothing to ask.
  const selection = d.selection.clauses.size > 0 ? { ...d.selection } : d.selection;
  return (
    <VizScatter
      viewId={d.viewId}
      // the words declared for the fields it draws (2.3): the chart titles its axes with them, as when mounted directly
      {...(d.fieldLabels === undefined ? {} : { fieldLabels: d.fieldLabels })}
      data={data}
      nearby={bindPickCells(options.nearby, d.rows, options.idField)}
      screen={screen}
      labelField={options.labelField} brushAxis={options.brushAxis}
      {...(color === undefined ? {} : { colorField: color })}
      {...(options.legend === undefined ? {} : { legend: options.legend })}
      {...(options.legendLimit === undefined ? {} : { legendLimit: options.legendLimit })}
      {...(options.selectGroups === undefined ? {} : { selectGroups: options.selectGroups })}
      xField={x}
      yField={y}
      selection={selection}
      hover={hoverPort(d.hover, d.callbacks.hover, d.hoverPartly)}
      colorOf={options.colorOf}
      width={d.width}
      height={d.height}
      domain={d.domain}
      axes={d.axes}
      {...(d.axisSide === undefined ? {} : { axisSide: d.axisSide })}
      {...(d.scaleHue === undefined ? {} : { scaleHue: d.scaleHue })}
      onEmit={d.callbacks.emit}
      onReencodeRequest={d.callbacks.reencodeRequest}
      {...windowProps(d)}
    />
  );
}
