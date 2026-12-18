import type { Actor } from '../../cause/index.js';
import type { EmissionKind } from '../../links/types.js';
import type { Fit } from '../../encoding/index.js';
import type { ProseStatus, ProposalStatus } from '../../prose/index.js';
import type { ViewWindow } from '../viewWindow.js';
import type { ViewSort } from '../viewSort.js';
import type { ChannelResolution } from '../../def/types.js';
import type { NoteDecl } from '../../def/notes.js';
import type { ViewSilence } from './adapters.js';

export interface ViewInfo {
  readonly viewId: string;
  readonly actor: Actor;
  readonly label?: string;
  /** Layer 4: what acting on this view DOES, in one sentence — the routing text a phrase is matched against (`actors[viewId].does`). */
  readonly does?: string;
  /**
   * The chart kind the definition declares for this view
   * (`encodings[].chartKind`, the same string `features(def).views[].chartKind`
   * reads), echoed verbatim. Absent when the view declares no encoding: never
   * guessed from its channels or its layers (a layer's own kind is on
   * `layers[].chartKind`). So two charts of one kind are told apart by
   * `viewId` and `label`, and a reader can say "the scatter" without reading
   * the definition.
   */
  readonly chartKind?: string;
  /**
   * Which SELECTION kinds this view can emit (R3 capability — renamed from
   * the old `encodings` to free that name for the visual-channel sense below;
   * nothing shipped ever read the old name off `Overview`). Typed from
   * `EMISSION_KINDS` itself, so a new kind reaches this projection with the
   * voice that answers it.
   */
  readonly selectionKinds: readonly EmissionKind[];
  readonly canProbe: boolean;
  /**
   * WHY no clause can be about this view — present exactly when it declares it
   * cannot probe, absent otherwise. See {@link ViewSilence}: the library knew
   * this and did not say it, so every host reworded it off `canProbe`.
   */
  readonly silent?: ViewSilence;
  readonly mounted: boolean;
  /**
   * Rows this chart keeps under the filters that reach it; absent when no
   * filter reaches it or it could not be read. Worked out only when the
   * caller asks (`overview({ rowCounts: true })`); `viz.whats_here` always
   * asks, the screen's adapter does not.
   *
   * It is what `viewQuery({ viewId })` counts at the cursor — the same
   * clauses, a filter on a column the table lacks dropped, a filter that
   * travelled a relation applied as it arrived — the full count under that
   * position's filters, not a screen's window. Present only where at least one
   * filter reaches the view (a live selection, or a cleared one a `leave` or
   * `excludeAll` link holds); a view nothing filters keeps the table's rows
   * (`Overview.sources[table].rows`). Absent, never guessed, wherever the
   * window would not answer: a frame, a mapped column the table lacks, an
   * engine that refused, a refresh or a gesture during the read. A 0 is a
   * real 0. Behind the head it is read at the rows that position saw (a
   * growing source at the extent the commit stamped); where the view's table,
   * or the table of a filter that travelled a relation into it, was replaced
   * since (or the commit names no version for it), it is absent and
   * `TimeState.notJudged` says why.
   *
   * Cost: one engine count per reached view on the first read at a position,
   * none on a repeat (a table a host answers through `providers` is counted
   * on every read); an overview that does not ask pays nothing. Reading it
   * moves nothing and lands nothing. See `../README.md`, "How many rows a
   * linked chart keeps".
   */
  readonly rowCount?: number;
  /**
   * The current CHANNEL→field visual-encoding map at the cursor (the
   * `reencode` verb's fold; SPEC Q6 8th-verb). Empty if the view declares no
   * encoding surface. Seeking the cursor back in time restores the OLD map.
   */
  readonly encodings: Readonly<Record<string, string>>;
  /*
   * There is deliberately no per-view `columns` list here. It used to carry the
   * columns available to encode onto — and it was the same ARRAY REFERENCE as
   * `Overview.columns[defaultTable]`, written once at a single site with no
   * per-view branch, because a view has no table of its own (`ViewDecl`
   * declares none). Repeated across N views it was the largest single item in
   * the answer — half of `views`, ~38% of the whole payload on a large
   * dashboard — restating one fact the same answer already carries at a
   * twentieth of the cost. Two surfaces answer "what can I put on x?" better:
   * `Overview.columns[defaultTable]` (what exists) and this view's own
   * `accepts` (what actually FITS each channel, judged, with the sentence for
   * every refusal). If a view ever gains a table of its own, or a per-view
   * subset, the list becomes information rather than repetition and belongs
   * back here — carrying the DIFFERENCE from the table's list, not a copy.
   */
  /**
   * The encoding plane (src/encoding): per channel, every column judged as if
   * bound there now — fitting ones first, refused ones with their sentence.
   * Present only for a view with a declared encoding surface.
   */
  readonly fits?: Readonly<Record<string, readonly Fit[]>>;
  /**
   * What the view SHOWS (encoding links): its own bindings with followed
   * channels laid over them, one hop, each judged by this view's own rules.
   * Present only for a view with an encoding surface. Hosts render this and
   * edit `encodings`.
   */
  readonly effective?: EffectiveEncoding;
  /** The chart text layer: every slot the view carries at the cursor, each with its staleness judged against what is on screen. */
  readonly prose: readonly ProseStatus[];
  /** The chart text layer: the proposals on the table for this view at the cursor, one per slot (the latest), with their derived status. */
  readonly proposals: readonly ProposalStatus[];
  /**
   * The view's layers, when it draws more than one table on one frame (a
   * node-link: edges under nodes). Projected from the MAP — the declared
   * facts, nothing judged; an act on a layer names it by the address
   * `viewId~layerId` (`vizfootprint/def`'s `layerAddress`), and is gated on
   * the layer's table. Absent on a view that declares none.
   */
  readonly layers?: readonly LayerInfo[];
  /**
   * THE FRAME: per channel, how its scale is resolved across those layers —
   * the DECLARATION (`ViewEncodingDecl.frame`), projected verbatim, in which no
   * number can be typed. A host folds it into actual domains with
   * `frameDomains` at every update, over rows it reads through one door.
   * Absent on a view that declares none. A view with NO layers may declare
   * one too: its entries are the axis keys with no `mode`, and they are
   * projected the same way.
   */
  readonly frame?: Readonly<Record<string, ChannelResolution>>;
  /** The declared grid layout. Its current field is the effective facet binding. */
  readonly facet?: import('../../def/facet.js').FacetDecl;
  /**
   * THE NOTES: words on the frame's own axes (`ViewEncodingDecl.notes`),
   * projected verbatim, the way {@link frame} is. A host hands them to the
   * renderer as they are (`RenderState.notes`), and the frame draws them above
   * its layers. Absent on a view that declares none.
   */
  readonly notes?: readonly NoteDecl[];
  /**
   * THE WINDOW: the range of x and / or y the view was ASKED to show, set by a
   * `navigate` with `window` and folded at the cursor like a layout (seek and
   * a branch each restore their own). It filters nothing: every count is the
   * whole one. Absent when the view shows its whole range on both channels.
   * A channel's window is served only while the channel shows the column it
   * was set on and the window's rules accept it (`../windowAsk.ts` ·
   * `windowOfView`). The session does not know which channels the chart on
   * screen can draw (that is the renderer's `canPanZoom`): a chart that cannot
   * draw a window says so on screen.
   */
  readonly window?: ViewWindow;
  /** Why a recorded window is not applied: it cannot be read, its channel shows another column now, or the window's rules refuse it. Absent otherwise. */
  readonly windowNote?: string;
  /**
   * THE SORT: the order the view was ASKED to show its rows in, first key
   * first (each a column, `dir`, and where missing values go), set by a
   * `navigate` with `sort` and folded at the cursor like a layout (undo, seek
   * and a branch each restore their own). It filters nothing. Absent when the
   * rows are in the table's own order. Served only while every key names a
   * column of the view's table (`../sortAsk.ts` · `sortOfView`); the session
   * does not know whether the chart on screen orders rows (a table does).
   */
  readonly sort?: ViewSort;
  /** Why a recorded sort is not applied: it cannot be read, or a column it names is gone. Absent otherwise. */
  readonly sortNote?: string;
}

/** One layer of a view as the overview projects it: its address parts, its table, its encoding surface and the plane's verdicts for it. */
export interface LayerInfo {
  readonly layerId: string;
  /** The table the layer reads — what a select on `viewId~layerId` is judged against. */
  readonly table: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  /**
   * The channel→field map the layer DECLARES (`LayerDecl.initial`) — which is
   * also what it shows: a layer's axes are declared on the layer and no act
   * moves them (`reencode` at a layer is refused), so there is no later commit
   * to read. The same map rides in the encoding fold under the layer's address
   * (`Overview.encodings['viewId~layerId']`); this is where a reader holding
   * one layer finds it. Absent when the layer declares none.
   */
  readonly initial?: Readonly<Record<string, string>>;
  /**
   * The encoding plane for this LAYER: per channel, every column of the
   * LAYER's table judged as if bound there now, with the sentence for each
   * refusal — the per-view {@link ViewInfo.fits} asked of the layer's own
   * surface and its own columns, never the default table's.
   *
   * Absent when this cursor has no columns for the layer's table at all (a
   * MINTED table before the act that mints it has landed): a verdict list
   * judged against nothing would say every column is refused, when the truth
   * is that nothing has been judged.
   */
  readonly fits?: Readonly<Record<string, readonly Fit[]>>;
  readonly label?: string;
}

/** A view's effective bindings under the link graph (see src/links/README.md, the encoding kind). */
export interface EffectiveEncoding {
  /** The bindings on screen: own, overlaid by every followed channel that passed this view's rules. */
  readonly bindings: Readonly<Record<string, string>>;
  /** channel → the edge it follows, the source view, and the source channel it reads. */
  readonly followed: Readonly<Record<string, { readonly edge: string; readonly from: string; readonly sourceChannel: string }>>;
  /** channel → a follow this view's own rules refused (the view keeps its own binding; the sentence says why). */
  readonly refused: Readonly<Record<string, { readonly edge: string; readonly field: string; readonly sentence: string }>>;
}
