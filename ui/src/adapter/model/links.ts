import type { RelationEndView } from './selections.js';

/** The normalized dashboard state — the single render source. */
/** One edge of the link graph as the wire carries it (src/links `LinkEdge`, verbatim JSON). */
export interface LinkEdgeView {
  readonly id: string;
  readonly source: string;
  /** An emission kind (a selection), or `encoding` — the source's channel BINDING, which the target may follow. */
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood' | 'encoding';
  readonly target: string;
  /** `follow` and `none` are the responses of an encoding edge; the rest answer a selection. */
  readonly response: 'filter' | 'highlight' | 'navigate' | 'mirror' | 'none' | 'follow';
  readonly origin: 'declared' | 'default' | 'edited';
  readonly mapping?: readonly { readonly from: string; readonly to: string }[];
  /** Encoding edges: which channels follow (source channel → target channel), always written out. */
  readonly channels?: readonly { readonly from: string; readonly to: string }[];
  readonly onClear?: 'leave' | 'showAll' | 'excludeAll';
  readonly fold?: string;
  readonly label?: string;
  /** WHY the edge crosses tables: the declared relation(s) joining the two views' tables (`src/links` · `LinkEdge.via`, verbatim JSON). Absent = same table, or a shared column name. */
  readonly via?: readonly { readonly from: RelationEndView; readonly to: RelationEndView }[];
}

/** One node of the link graph as the wire carries it (src/links `LinkView`, verbatim JSON). */
export interface LinkNodeView {
  readonly viewId: string;
  readonly voice: readonly ('point' | 'interval' | 'cell' | 'match' | 'neighbourhood' | 'encoding')[];
  readonly channels?: readonly string[];
  /**
   * THE FRAME IS ITS LAYERS (`vizfootprint/def` "Layers" law 6a) — NOT the
   * channel-resolution `ViewView.frame` (a different field of a different
   * row: that one is `Record<channel, ChannelResolution>` on a VIEW's own
   * projection; this one is a plain address list on its LINK-GRAPH node).
   * Present, non-empty, exactly when this address reads no rows of its own
   * (a layered view with no view-level `initial`) — the layer addresses that
   * read for it, in declaration order. Absent on every plain or own-bound
   * view, byte-identical to before this field existed.
   */
  readonly frame?: readonly string[];
}

/**
 * One default edge the reach law DECLINED to mint, as the wire carries it
 * (src/links `DeclinedEdge`, verbatim JSON).
 *
 * WHY the cockpit is handed these at all: "declared === drawn" cuts both ways,
 * so a reader who sees a brush reach nothing at a chart is owed the map's own
 * reason rather than a silence (`src/links/README.md`, "A declined edge is a
 * fact, not a silence"). The editor prints one as a NOTE, never as a row with
 * controls — there is no edge here to edit.
 */
export interface DeclinedEdgeView {
  /** `${source}:${kind}→${target}` — the id the edge WOULD have had. */
  readonly id: string;
  readonly source: string;
  readonly kind: LinkEdgeView['kind'];
  readonly target: string;
  /** The map's own sentence (`src/links` · `unreachableWords`) — quoted verbatim, never re-worded. */
  readonly reason: string;
}

/** The materialized link graph (layer 4): what each view's emission does to every other view. */
export interface LinkGraphView {
  readonly default: 'crossfilter' | 'none';
  readonly views: readonly LinkNodeView[];
  readonly edges: readonly LinkEdgeView[];
  /** The default edges the reach law declined, each with its reason. Absent = none were, so a graph judged by no reach reads exactly as it did before this key existed. */
  readonly declined?: readonly DeclinedEdgeView[];
}
