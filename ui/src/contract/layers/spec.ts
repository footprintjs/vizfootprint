import type { BarRendererOptions } from '../barMark.js';
import type { HistogramRendererOptions } from '../histogramMark.js';
import type { LineRendererOptions } from '../lineMark.js';
import type { ScatterRendererOptions } from '../pointMark.js';
import type { MarkScreen } from '../locate.js';

/**
 * One layer's MARK, as the host names it. The contract carries rows, never
 * marks (`RenderLayer` has no `chartKind`), because a renderer is free to draw
 * rows however it likes — so a frame renderer, whose whole job is to draw the
 * def's stack, is told here which mark each layer is and which row fields that
 * mark reads. `kind` is the def's `LayerDecl.chartKind`; the field names are
 * the same defaults the single-mark renderers use, in one bag so a spec can be
 * handed straight to whichever mark the kind names.
 */
export interface LayeredLayerSpec extends Pick<HistogramRendererOptions, 'highlightColor'>, Pick<ScatterRendererOptions, 'labelField' | 'brushAxis' | 'nearby'>, Pick<LineRendererOptions, 'dots' | 'legend' | 'selectSeries' | 'endLabels'> {
  /** The def's `chartKind`. A kind no frame can draw (map, network, heatmap, table) is REFUSED in words, never dropped. */
  readonly kind: string;
  /** point only. Opt in to the committed scatter marks of this layer. Disabled with includeValues: false. */
  readonly pointScreen?: MarkScreen;
  /** point · line: the row field carrying a stable STRING id (the id a mark says on the `hover` verb; a number is no id). Default `'id'`. */
  readonly idField?: string;
  /** bar · histogram: the row field listing the rows each mark counts (string ids; any other entry is a row with no id), for the `hover` verb and `RenderState.hover`. Default `'rowIds'`. */
  readonly rowIdsField?: string;
  /** bar · histogram: the row field carrying the host-aggregated count. Default `'count'`. */
  readonly countField?: string;
  /** bar: what `countField` measures, when it is not a number of rows. */
  readonly measure?: BarRendererOptions['measure'];
  /** bar · histogram: the row field carrying the host-aggregated HIGHLIGHTED count (the part of each mark a highlight keeps). */
  readonly highlightCountField?: string;
  /** histogram: the row fields carrying the host-computed bucket edges. Default `'x0'`/`'x1'`. */
  readonly x0Field?: string;
  readonly x1Field?: string;
  /** boxplot: the row field carrying the category label. Default `'category'`. */
  readonly categoryField?: string;
  /** histogram · boxplot: the unit word for tooltips. Default `'rows'`. */
  readonly countLabel?: string;
  /** The colour of one series/category. Takes `undefined` because a line's series and a point's category can both be absent. */
  readonly colorOf?: (name: string | undefined) => string;
}
