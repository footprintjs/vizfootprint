import { bindPickCells } from './pickCells.js';
import type { JSX } from 'react';
import { VizLine, type VizLineProps } from '../charts/VizLine.js';
import { hoverPort } from '../charts/hover/index.js';
import type { WarningPlacementOption } from '../charts/frameWarnings/WarningNotes.js';
import { foldedDateOrder } from '../dateOrder/index.js';
import type { MarkDraw } from './markDraw.js';
import { lineData } from './lineData.js';
import { sharedScaleOf } from './sharedChannel.js';
import { windowProps } from './windowProps.js';

export interface LineRendererOptions extends Pick<VizLineProps, 'colorOf' | 'dots' | 'legend' | 'selectSeries' | 'endLabels' | 'nearby'>, WarningPlacementOption {
  /** The row field carrying a row's id, which a point and its series say on the `hover` verb and are drawn hovered by. Default `'id'`. */
  readonly idField?: string;
}

/**
 * One layer (or one view) of a line. Its points carry a NUMBER when the x
 * column holds one, a CATEGORY when the x column was folded as one — `domain.categories` when a multi-layer FRAME
 * merged a band order for the stack (`layerDomain` gives it exactly when the
 * column this layer binds to x was folded as categorical), or `d.frame`'s own
 * resolution of the `x` channel for a PLAIN view with no stack to merge one
 * from (`sharedOn` — the SAME test the layered path asks through
 * `xBinding`/`bandX`, so a line never answers "is my x a band" two ways) —
 * and a DATE otherwise: band versus run is the x column's, read off the fold,
 * never off a prop of the mark.
 *
 * THE THIRD ARM, AND THE DEFECT IT CLOSES (162 marks before a drag and 162
 * after, the refusal ledger climbing once per drag): every non-band row used
 * to become `{ date: String(value) }`, so a NUMBER reached the chart as a
 * date-shaped string — `Date.parse('107')` answers the year 0107 and
 * `Date.parse('13')` answers nothing at all — and the interval the drag landed
 * carried date-shaped strings a numeric column can never answer. A number on x
 * is now passed AS A NUMBER (`VizLine`'s `NumericLinePoint`) and the chart's
 * own one owner of "what kind is this axis" (`xKindOf`) does the deciding.
 * TWO READINGS OF THE EVIDENCE, in this order: the FOLD's answer when the host
 * folded one for the channel (`sharedOn(d.frame, 'x')?.scale`, whose one owner
 * is `frameScaleOf` — so a numeric column arriving as text is still a numeric
 * axis), and the row's OWN value type when it did not. This renderer decides
 * nothing about the axis; it hands the chart each row's quantity faithfully.
 *
 * THE BUG THE SECOND ARM FIXED: `viewDraw` builds no band order of its own
 * to merge (there is no stack), so a layerless view's `domain.categories` was
 * ALWAYS undefined (since `plainView` it is the fold's own list where the frame
 * holds one for x) — a line over a category the door had just accepted built
 * DATED points regardless, `Date.parse` could not place "flu" or "TX", and
 * every point was silently skipped. The door and the renderer agreeing is
 * exactly what this packet's law requires — pinned in `renderers.test.tsx`,
 * describe('lineRenderer — a layerless line over a category (packet V, the
 * blocking finding)').
 */
export function lineMark(d: MarkDraw, options: LineRendererOptions, input?: ReturnType<typeof lineData>): JSX.Element {
  const { dateField, valueField, data } = input ?? lineData(d, sharedScaleOf(d.frame, 'x'), options.idField);
  return (
    <VizLine
      viewId={d.viewId}
      // the words declared for the fields it draws (2.3): the chart titles its axes with them, as when mounted directly
      {...(d.fieldLabels === undefined ? {} : { fieldLabels: d.fieldLabels })}
      data={data}
      nearby={bindPickCells(options.nearby, d.rows, options.idField)}
      dots={options.dots}
      legend={options.legend}
      seriesField={d.encodings.color}
      selectSeries={options.selectSeries}
      encoding={options.selectSeries ? d.encodings : undefined}
      endLabels={options.endLabels}
      dateOrder={d.dateOrderOnFrame ? false : foldedDateOrder(d.frame, 'x')}
      dateField={dateField}
      valueField={valueField}
      selection={d.selection}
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
