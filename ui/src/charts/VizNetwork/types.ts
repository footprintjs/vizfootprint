import type { RenderRow, RenderSelection } from '../../contract/types.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ChartDomain } from '../../primitives/scales.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';

/** One node: its key, the position the layout act wrote, and the source row the clauses judge. */
export interface NetworkNode {
  /** The node's name: what is drawn, and what the edges' `source` and `target` point at. */
  readonly id: string;
  /**
   * The node's key as its row holds it, when that is not text: `7`, where `id` is `"7"`. A press and a walk
   * send it, so the act finds the node's rows. Absent, they send `id`.
   */
  readonly cell?: unknown;
  readonly x: number;
  readonly y: number;
  /** Optional visible caption; omitted uses the id, and an empty string hides it. */
  readonly label?: string;
  /** A group name for the label — the colour channel is a LAYER's to bind, not this prop's to invent. */
  readonly category?: string;
  /**
   * The SOURCE row this node was derived from — the clause predicates in
   * `selection` evaluate against it. A node without a row is never dimmed
   * (honest: no evidence, no dimming) — the `<VizScatter>` rule.
   */
  readonly row?: RenderRow;
}

/**
 * One edge, with BOTH endpoints already positioned: `sx`/`sy` and `tx`/`ty`
 * are what `bringOver` wrote across the declared relation (source_x, source_y,
 * target_x, target_y). The chart never looks a position up by id — an edge
 * pointing at a node that is not on this frame still draws where it says.
 */
export interface NetworkEdge {
  readonly source: string;
  readonly target: string;
  readonly sx: number;
  readonly sy: number;
  readonly tx: number;
  readonly ty: number;
  /** Optional visible caption. Edges without a nonempty label have no caption. */
  readonly label?: string;
  /**
   * The SOURCE row this link was derived from — what the EDGES layer's own fold
   * (`edgeSelection`, protocol 1.8) judges. A link without a row is never
   * dimmed by that fold (no evidence, no dimming — the `NetworkNode.row` rule),
   * so a hand-built edge draws exactly as it did before the row existed.
   */
  readonly row?: RenderRow;
}

/**
 * The WALK door (protocol 1.3) — what an alt/option click on a node ASKS, and
 * who it asks.
 *
 * Two halves that cannot be separated, so they arrive as one prop: a walk is a
 * clause over the EDGES table (both endpoints in the walked set), so it is
 * spoken through the edges layer's own voice and lands under the edges
 * address — and the column it names must be one of that table's endpoints.
 * Absent = this frame carries no edges to walk, and the modifier is not a
 * gesture here (an alt-click then selects the node, exactly as a plain one
 * does — a chart never files an act it cannot carry).
 */
export interface NetworkWalk {
  /** The EDGES table's endpoint column the seed is judged against. */
  readonly field: string;
  /**
   * A node's key as the EDGES table holds it, for a table that spells it another way than the nodes do (`7` in
   * one, `"7"` in the other). Absent, a walk sends the node's own key.
   */
  readonly keyOf?: (node: NetworkNode) => unknown;
  /** The edges layer's own voice — a walk narrows the LINKS, so their bundle speaks it. */
  readonly emit: (emission: ChartEmission) => void;
  /**
   * WHICH walk an alt-click asks for (protocol 1.4). Absent = one hop of
   * `'ego'`, and the emission then carries no `walk` at all — byte-identical
   * to what this chart has always sent.
   *
   * `'path'` is the one that changes the GESTURE: a path needs two nodes, so
   * the first alt-click lands the seed's neighbourhood and the second asks for
   * the path from that seed to the node clicked. Alt-clicking the seed itself
   * clears, in every mode — the point's own click-again rule.
   */
  readonly question?: NetworkWalkQuestion;
}

/** The walk a frame asks for — the session's own vocabulary, narrowed to what a chart can ask before a click happens (a path's far end IS the click). */
export interface NetworkWalkQuestion {
  /** `'upstream'` and `'downstream'` follow the direction the dashboard's relations declare with `end`. Where they declare none the session refuses the walk and says what to declare. */
  readonly derivation: 'ego' | 'path' | 'component' | 'upstream' | 'downstream';
  /** `'ego'` only, 1 or 2 — the session refuses it anywhere else, and refuses more than two. */
  readonly hops?: 1 | 2;
}

export interface VizNetworkProps {
  /** The chart's accessible name — the chart text layer's `altShort` lands here; absent = the chart names itself. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  readonly nodes: readonly NetworkNode[];
  readonly edges: readonly NetworkEdge[];
  /** The DATA field a node click emits on — the nodes table's key. */
  readonly keyField: string;
  /**
   * The clause-addressable crossfilter selection — the NODES layer's
   * fold: nodes whose source `row` fails the non-self clauses are dimmed, and
   * an edge is only as bright as its two ends. The chart's OWN clause never
   * dims it.
   */
  readonly selection?: RenderSelection;
  /**
   * PROTOCOL 1.8 — THE EDGES LAYER'S OWN FOLD, judged on the edge ROWS: a link
   * whose `row` fails this fold's non-self clauses is dimmed, on top of the
   * two-ends rule above. The walk is this fold's SELF (it lands under the
   * edges address), so it never dims a link here — the ego set reaches the
   * links through their ends, as it always did. What this prop makes possible
   * is a declared link INTO the edges address: a `highlight` edge from the
   * nodes layer, mapped onto an endpoint column, dims every link the clicked
   * node is not the named end of — which one fold could never say. Absent = a
   * 1.7 host: the links are judged by their ends alone, byte-identically.
   */
  readonly edgeSelection?: RenderSelection;
  readonly onEmit?: (emission: ChartEmission) => void;
  /** Protocol 1.3: the walk door. Absent = no edges layer, so no walk to ask for. */
  readonly walk?: NetworkWalk;
  readonly width?: number;
  readonly height?: number;
  /** Visible captions are opt-in and never change selection identifiers. */
  readonly showNodeLabels?: boolean;
  readonly showEdgeLabels?: boolean;
  /** Optional node fill. Returning undefined preserves the theme's default. */
  readonly colorOfNode?: (node: NetworkNode) => string | undefined;
  /** Optional edge stroke. Returning undefined preserves the theme's default. */
  readonly colorOfEdge?: (edge: NetworkEdge) => string | undefined;
  /** Optional SVG stroke-dasharray. Returning undefined preserves the default solid line. */
  readonly edgeDashOf?: (edge: NetworkEdge) => string | undefined;
  /** Radius in SVG units, from 1 through 16. Invalid values fall back to 5. */
  readonly nodeRadius?: number;
  readonly className?: string;
  /**
   * THE FRAME'S SCALES (protocol 1.5): the x and y span this substrate is laid
   * out in, in layout units. Given one, this chart scales to THAT instead of
   * folding its own union of node positions and edge endpoints — which is how
   * `networkRenderer` hands it the union `frameDomains` folded over the two
   * layers, so the union has ONE owner in the library rather than a copy here.
   * Absent = this chart's own union, byte-identical to before the prop existed.
   *
   * Still ONE px-per-unit for both axes whatever is passed: a node-link's x and
   * y are one spatial substrate, not two quantities (see {@link frameOf}).
   *
   * AND THAT IS WHY `transform` (protocol 1.6) IS NOT READ HERE. A logarithmic
   * axis traverses its span by factors, so equal layout distances would land at
   * unequal pixel distances depending on where in the span they sit — the exact
   * thing the one-px-per-unit law exists to prevent, and it would turn a ring
   * into a spiral. A node-link has no axis to make logarithmic: it has a
   * substrate. This is the same answer {@link VizBar} gives for the same
   * reason — the channel is not a quantitative scale, so the key is ignored
   * rather than half-honoured.
   */
  readonly domain?: ChartDomain;
  /**
   * The host's locate port (`../contract/locate.ts`): asked where a node is (by its id, as a row), the chart
   * answers the circle drawn for it. A node draws no axis, so a value has no place here, and a link is not a mark
   * a press acts on.
   */
  readonly locate?: LocatePort;
  /** Read node degrees, as shown in each node’s accessible label from this mount. */
  readonly screen?: MarkScreen;
}
