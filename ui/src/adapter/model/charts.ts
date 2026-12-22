import type { Actor } from 'vizfootprint/cause';
import type { ChannelResolution, DeclaredEnds, NoteDecl } from 'vizfootprint/def';
import type { ViewSort, ViewWindow } from 'vizfootprint/session';
import type { ProseStatusView, ProposalView } from './prose.js';

/** One column facet — name, type, and what the def declared (role, label, unit). VALUES never ride here (schema only). */
export interface ColumnView {
  readonly field: string;
  readonly type: string;
  /** What the column IS to a chart, when the def declared (or derived) one: `identifier | dimension | measure | absence`. Absent on an older wire. */
  readonly role?: string;
  /** The declared absence vocabulary, when the def named this column as one of the table's state columns — words, never values. */
  readonly absence?: readonly string[];
  /** The display label a person declared for the column, echoed verbatim. A built-in chart titles its axis with it (`columnTitle`). Absent when none was declared. */
  readonly label?: string;
  /** The unit a person declared for the column's values ('kg', 'per 100,000'), echoed verbatim. A built-in chart prints it in brackets after the title. Absent when none was declared. */
  readonly unit?: string;
}

/**
 * One layer of a view, as the overview projects it (`ViewInfo.layers[]`): the
 * declared facts — its id, ITS table, chart kind and channels. A gesture on it
 * dispatches under the address `viewId~layerId` (join it with `layerAddress`
 * from the contract barrel, never by hand) and is judged against `table`.
 */
export interface LayerView {
  readonly layerId: string;
  readonly table: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  /**
   * The channel→field map the layer DECLARES — which is also what it draws:
   * nothing can re-encode a layer, so the declaration is the binding. The same
   * map rides in `SessionViewState.encodings` under this layer's address, which
   * is where `boundField` reads it; this is where a host holding one layer
   * finds it. Absent when the layer declares none, and on an older wire.
   */
  readonly initial?: ViewEncoding;
  /**
   * The encoding plane for this layer: per channel, every column of the
   * LAYER's table judged as if bound there now — the picker greys with
   * `because`, exactly as it does from `ViewView.fits`. Absent on an older
   * wire, and when the cursor has no columns for the layer's table yet (a
   * minted table before its act lands).
   */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  readonly label?: string;
  /**
   * Experimental. The two columns the relations declare as the ends of this layer's edges (`end`), when another layer of
   * the view draws the nodes they point at. A host hands it to the renderer on `RenderLayer.ends`, and a network then has
   * arrows. Absent when no direction is declared, and on an older wire.
   */
  readonly ends?: DeclaredEnds;
}

/**
 * WHY A VIEW IS OUTSIDE THE SELECTION GRAMMAR (src/session `ViewSilence`, as
 * the wire serves it).
 *
 * WHAT CROSSES, and the argument: the TYPED reason always, the declaration's
 * OWN words only when it wrote any. The derivation is the library's law — what
 * *outside the grammar* means is not a host's to decide, and a host deriving it
 * from `canProbe` plus an empty `selectionKinds` was re-deriving one fact from
 * its own two symptoms. The SENTENCE is the host's, or the def author's: the
 * library carries words, it does not author them for a reader's screen (the
 * `label` / `chartKind` precedent, and the ActorMeta question answered the same
 * way).
 */
export interface ViewSilenceView {
  /** What put it outside the grammar: `'declared'` — the def (or the mounted adapter) declared `canProbe: false`; `'picture'` — the view draws a declared picture, which has no rows to select. */
  readonly reason: 'declared' | 'picture';
  /** The declaration's own words (`CapabilityDecl.silentBecause`), echoed verbatim — absent when it wrote none. */
  readonly words?: string;
}

/** A view (chart) the session exposes, with its clause-kind capabilities. */
export interface ViewView {
  readonly viewId: string;
  readonly actor: Actor;
  readonly label?: string;
  /** The view's layers when it declares any (a node-link: edges under nodes, each its own table). Absent on a plain view and on an older wire. */
  readonly layers?: readonly LayerView[];
  /**
   * THE FRAME (protocol 1.5): per channel, how its scale is resolved across
   * those layers — the DECLARATION, in words, exactly as the def wrote it. A
   * host folds it into `RenderState.frame` with the adapter's `frameFor` door
   * (for a view with no layers, `viewFrameFor`), which reads the rows and
   * applies the absence law. Absent on a view that
   * declares none and on an older wire.
   */
  readonly frame?: Readonly<Record<string, ChannelResolution>>;
  readonly facet?: import('vizfootprint/def').FacetDecl;
  /**
   * THE NOTES: words on the frame's own axes (`ViewEncodingDecl.notes`), as
   * the overview projects them — the def's own list, unjudged here. A host
   * hands them to the renderer AS THEY ARE, on `RenderState.notes`, the way it
   * hands it the layers; the frame's notes layer judges them with the def
   * door's own rule and says what it refuses. Absent on a view that declares
   * none and on an older wire.
   */
  readonly notes?: readonly NoteDecl[];
  /**
   * THE WINDOW: the range of x and / or y the view is asked to show (`views[].window`), set by a person's zoom or an
   * agent's `navigate`; it filters nothing. A host hands it to the renderer on `RenderState.window`. Absent
   * when no window is asked for, and on an older wire.
   */
  readonly window?: ViewWindow;
  /** Why a recorded window is not applied (`views[].windowNote`). Absent otherwise. */
  readonly windowNote?: string;
  /**
   * THE SORT: the order the view is asked to show its rows in, first key first (`views[].sort`), set by a
   * person's header click or an agent's `navigate`; it filters nothing. A host hands it to the renderer on
   * `RenderState.sort`. Absent when the rows are in the table's own order, and on an older wire.
   */
  readonly sort?: ViewSort;
  /** Why a recorded sort is not applied (`views[].sortNote`). Absent otherwise. */
  readonly sortNote?: string;
  /** Which point/interval/cell/match SELECTION kinds this view can emit (R3 capability). */
  readonly selectionKinds: readonly ('point' | 'interval' | 'cell' | 'match' | 'neighbourhood')[];
  readonly canProbe: boolean;
  /**
   * WHY NO CLAUSE CAN BE ABOUT THIS VIEW — present exactly when it declares it
   * cannot probe, absent otherwise (and absent on an older wire).
   *
   * THE DISTINCTION IT HANDS A RENDERER WITHOUT INFERENCE: *no clause can reach
   * me* (this key) against *a clause reached me and I could not judge it* (a
   * crossfilter's own reason). A consumer with a view deliberately outside the
   * grammar had to rebuild that sentence from two booleans, and the two read
   * the same way on a screen while meaning opposite things — one is a
   * declaration, the other a fault.
   */
  readonly silent?: ViewSilenceView;
  readonly mounted: boolean;
  /**
   * Rows this chart keeps under the filters that reach it; absent when no
   * filter reaches it or it could not be read — the session's own count
   * (`ViewInfo.rowCount`, `src/session/types.ts`), carried when it is a whole
   * number at or above zero (`linkedView.ts` · `rowCountOf`), absent on an
   * older wire. No component reads it yet.
   */
  readonly rowCount?: number;
  /** The current channel→field visual-encoding map at the cursor (the `reencode` fold; UI-0). */
  readonly encoding: Readonly<Record<string, string>>;
  /*
   * No per-view `columns` list: it was a copy of `SessionViewState.columns[defaultTable]`
   * (a view has no table of its own), no component ever read it, and on the wire
   * it was the largest single item in the answer. Read the table's list, or this
   * view's own `fits` — which is the judged, per-channel answer to the same
   * question.
   */
  /** The encoding plane: per channel, every column judged as if bound there now — the picker greys with `because`. Absent when the wire predates the plane or the view has no encoding surface. */
  readonly fits?: Readonly<Record<string, readonly FitView[]>>;
  /** Encoding links: what the view shows, which channels it follows (and through which edge), and which follows its own rules refused. */
  readonly effective?: EffectiveEncodingView;
  /** The chart text layer: the view's words at the cursor — each slot with its author kind and whether it went stale. Absent on a server that predates prose. */
  readonly prose?: readonly ProseStatusView[];
  /** The chart text layer: proposals on the table for this view, one per slot, with their derived status. */
  readonly proposals?: readonly ProposalView[];
}

export interface EffectiveEncodingView {
  readonly bindings: Readonly<Record<string, string>>;
  readonly followed: Readonly<Record<string, { readonly edge: string; readonly from: string; readonly sourceChannel: string }>>;
  readonly refused: Readonly<Record<string, { readonly edge: string; readonly field: string; readonly sentence: string }>>;
}

/** One column's fitness for one channel (src/encoding `Fit`). */
export interface FitView {
  readonly field: string;
  readonly ok: boolean;
  readonly because?: string;
}

/** One encoding rule as a sentence (src/encoding `RuleLine`). */
export interface RuleLineView {
  readonly id: string;
  readonly builtIn: boolean;
  readonly sentence: string;
}

/** Per-view visual-channel → field map (UI-0's `reencode` surface). */
export type ViewEncoding = Readonly<Record<string, string>>;
