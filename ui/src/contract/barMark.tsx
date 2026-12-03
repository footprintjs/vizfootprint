import { boundField } from '../charts/binding.js';
import { VizBar } from '../charts/VizBar.js';
import type { MarkDraw } from './markDraw.js';
import { num } from './rowValues.js';

export interface BarRendererOptions {
  /** The row field carrying the HOST-aggregated count. Default `'count'`. */
  readonly countField?: string;
  /**
   * The row field carrying the HOST-aggregated BRIGHT count for the same
   * category — the Layer-4 highlight share, drawn as a narrower inner bar
   * ("this much of it", never dropped rows). Naming it is what makes this
   * renderer's `canHighlight` TRUE, and the reason it must be named at all
   * is the transform-ownership rule: rows arrive as one row per category and
   * the chart may never recount, so the bright share can only reach it as a
   * SECOND host aggregate on the row. Absent = no overlay, and
   * `canHighlight: false` — an honest "this bound renderer does not do that".
   */
  readonly highlightCountField?: string;
  readonly colorOf?: (category: string) => string;
}

/** One layer (or one view) of bars. */
export function barMark(d: MarkDraw, options: BarRendererOptions): JSX.Element {
  const highlightField = options.highlightCountField;
  const field = boundField(d.encodings, 'category', 'category');
  const countField = options.countField ?? 'count';
  // the row's own category CELL rides beside the label it is drawn under — the clause carries the
  // value, not the spelling (`BarDatum.cell` → `../primitives/slotValues.ts`, the one owner)
  const data = d.rows.map((r) => ({ category: String(r[field]), cell: r[field], count: num(r[countField]) }));
  // The overlay rides only while the host is actually sending the share.
  // A frame whose rows carry no such number means no highlight edge is
  // live, and an overlay of zeros would draw a claim of its own ("none of
  // this bar is bright") over every bar — so the absence stays an absence.
  const highlight =
    highlightField === undefined || !d.rows.some((r) => typeof r[highlightField] === 'number')
      ? undefined
      : d.rows.map((r) => ({ category: String(r[field]), count: num(r[highlightField]) }));
  return (
    <VizBar
      viewId={d.viewId}
      data={data}
      highlight={highlight}
      field={field}
      selection={d.selection}
      colorOf={options.colorOf}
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
    />
  );
}
