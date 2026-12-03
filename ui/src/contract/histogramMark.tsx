import { boundField } from '../charts/binding.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import type { MarkDraw } from './markDraw.js';
import { edge, num } from './rowValues.js';

export interface HistogramRendererOptions {
  /** The row field carrying the HOST-computed lower bucket edge. Default `'x0'`. */
  readonly x0Field?: string;
  /** The row field carrying the HOST-computed upper bucket edge. Default `'x1'`. */
  readonly x1Field?: string;
  /** The row field carrying the HOST-computed bucket count. Default `'count'`. */
  readonly countField?: string;
  /** The unit word for tooltips. Default `'rows'`. */
  readonly countLabel?: string;
}

/** One layer (or one view) of host-binned buckets. */
export function histogramMark(d: MarkDraw, options: HistogramRendererOptions): JSX.Element {
  const field = boundField(d.encodings, 'x', 'value');
  const x0Field = options.x0Field ?? 'x0';
  const x1Field = options.x1Field ?? 'x1';
  const countField = options.countField ?? 'count';
  const data = d.rows.map((r) => ({ x0: edge(r[x0Field]), x1: edge(r[x1Field]), count: num(r[countField]) }));
  return (
    <VizHistogram
      viewId={d.viewId}
      data={data}
      field={field}
      countLabel={options.countLabel}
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
