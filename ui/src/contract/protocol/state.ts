import type { DeclaredEnds, NoteDecl, ResolvedChannel, TitledColumn } from 'vizfootprint/def';
import type { ViewSort, ViewWindow } from 'vizfootprint/session';
import type { NetworkInsideState } from '../../adapter/networkInside.js';
import type { RenderRow, RenderSelection } from './selection.js';

/** The channel→field fold at the cursor, as a renderer receives it (`x: 'price'`). */
export type RenderEncodings = Readonly<Record<string, string>>;

/**
 * Protocol 1.2: one layer of a frame — its own table's rows (host-prepared,
 * exactly like `RenderState.rows`) under its own encodings. The layer's
 * gesture goes through `HostHandshake.layers[layerId]`, never the view's
 * `callbacks`; its selection is its own `selection` (protocol 1.8, the fold
 * at its address) and, where the host pushed none, the frame's
 * `RenderState.selection`, whose clauses are keyed by source address, so a
 * layer finds its own under `viewId~layerId`.
 */
export interface RenderLayer {
  readonly layerId: string;
  /** The table the rows came from — what a gesture on this layer is judged against. */
  readonly table: string;
  readonly rows: readonly RenderRow[];
  readonly encodings: RenderEncodings;
  /**
   * PROTOCOL 1.8 — THE FOLD AT THIS LAYER'S ADDRESS. The host builds it with
   * `selectionForView(selections, layerAddress(viewId, layerId), resolve, links,
   * cleared)`, so `selfClauseId` IS the layer's address: the layer's own clause
   * is the one it outlines and never dims itself by, and the clauses it folds
   * are exactly the ones the link graph let REACH this address — the same
   * table the session's reach law judged each edge against. Sibling layers
   * hold no default edge between them, so a clause on one reaches another
   * only through a declared link.
   *
   * ABSENT = the layer reads `RenderState.selection`, the frame's one fold —
   * today's law, byte-identical for a 1.7 host that never pushes this key. A
   * 1.7 renderer never reads it and draws byte-identically either way
   * (`capabilities.test.tsx`).
   */
  readonly selection?: RenderSelection;
  /**
   * Protocol 2.3: what a person declared for the fields THIS layer draws,
   * against the layer's own table — the same shape and the same law as
   * {@link RenderState.fieldLabels}. Absent when nothing is declared for any of
   * them.
   */
  readonly fieldLabels?: readonly TitledColumn[];
  /**
   * Experimental. The two columns of this layer's table that the dashboard's relations declare as the source and the
   * target of an edge, as the session view serves them (`LayerView.ends`). `networkRenderer` then draws arrows from the
   * one to the other, whichever way round the layer binds its `source` and `target` channels. Absent, and in a renderer
   * that does not read it, a network has no direction.
   */
  readonly ends?: DeclaredEnds;
}

/**
 * Everything a renderer needs to draw one frame — pushed by the host via
 * `update()`. `rows` arrive already crossfiltered/decimated/aggregated by
 * the host (the transform-ownership rule); `encodings` is the channel→field
 * fold at the cursor; `selection` is clause-addressable (above); `hover` is
 * ephemeral; `theme` is a resolved `--vzf-*` token map; `size` is the
 * measured box the renderer must fill. `layers` (1.2) carries the OTHER
 * tables a node-link draws on the same frame — edges under nodes — and is
 * absent on every plain view.
 */
export interface RenderState {
  /** Layout values for this view at the current cursor. An empty object represents the initial layout. */
  readonly arrangement?: Readonly<Record<string, string>>;
  /** For a bound table: count of sort requests settled in order, including refusals.
   * Start at zero for each mount and supply it with every arrangement frame. */
  readonly settledSortRequests?: number;
  readonly rows: readonly RenderRow[];
  readonly encodings: RenderEncodings;
  /**
   * The frame's one fold. On a layered frame it is the FALLBACK: a layer
   * that carries its own `RenderLayer.selection` (protocol 1.8) reads that, and
   * a layer that carries none reads this — so a 1.7 host, which pushes only
   * this, draws exactly what it drew.
   */
  readonly selection: RenderSelection;
  /**
   * The host's coordinated hover (row ids), or null. Transient by nature: it
   * comes from a pointer, never from the trace, and it never lands a commit —
   * so a renderer must draw it as decoration and never let it change what it
   * emits. The scatter, line, bar and histogram renderers draw it: a mark any
   * of whose rows is listed wears an outline, dashed unless every one of its
   * rows is, and an aggregate mark says how many rows in its accessible name. The
   * others ignore it. See `RendererCallbacks.hover` for why it carries no
   * capability flag.
   */
  readonly hover: readonly string[] | null;
  /**
   * Protocol 2.2: the row ids hovered only IN PART, or absent — a row that
   * stands for more rows than the hover holds (an aggregate's group of which a
   * cited selection holds some). `hover` lists only the WHOLLY hovered ids, so
   * a renderer that ignores this (2.1) draws such a row unhovered, never as
   * wholly hovered. The first-party renderers read it through the hover owner
   * (`hoverPort`, `../charts/hover`) and draw the mark `some`: dashed, never
   * solid, and its words say `hovered only in part`. A host fills both from the
   * dashboard's hover with `renderHoverOn(hover, table)`.
   */
  readonly hoverPartly?: readonly string[] | null;
  readonly theme: Readonly<Record<string, string>>;
  readonly size: { readonly width: number; readonly height: number };
  /**
   * Protocol 1.2: the frame's layers, in draw order (first = bottom — a
   * node-link pushes edges then nodes). Only a `canLayer` renderer receives
   * them; `bindRenderer` refuses the frame at any other with a typed
   * `layers-unsupported` gap. Absent = a plain view, byte-identical to 1.1.
   */
  readonly layers?: readonly RenderLayer[];
  /**
   * Protocol 1.5: THE FRAME — the stack's shared scales, per channel, already
   * folded. `{ mode, guide, basis, scale, domain }` for a shared channel;
   * a temporal domain may also carry the positive `dateOrder` occurrence witness
   * (1.12), assessed over this same inspected basis, never all unseen rows;
   * `{ mode: 'independent', guide: 'per-layer' }` for one the def left to the
   * layers; NO entry for a channel nothing could be folded from (no domain is
   * more honest than an invented `[0, 1]`).
   *
   * THE NUMBERS ARE HERE BECAUSE THE HOST FOLDED THEM. The def declares only
   * words (`ViewEncodingDecl.frame`, a `ChannelResolution` per channel — no
   * number can be typed into it); the host folds them with `frameDomains`
   * (`vizfootprint/def`) at EVERY update, over rows read through one door,
   * with absence rows already dropped. So an axis drawn from this can never
   * disagree with the marks beside it.
   *
   * A renderer may decline it: ignoring the field draws each layer on its own
   * extent, which is the `independent` picture and an honest one — nothing is
   * hidden, so there is no `canLayer`-style guard for it. Honouring it is what
   * makes a stack ONE picture, and is the frame renderer's promise.
   *
   * Absent = no frame was folded (a plain view, or a host that predates 1.5).
   *
   * PROTOCOL 1.6 — THE CURVE, AND WHAT IT COULD NOT PLACE. A channel may carry
   * `transform: 'log'`, which says the axis is traversed by factors and not by
   * differences; on the chart side `scaleFor` (`../primitives/scales.ts`) is
   * the one owner of which scale builder that means. A quantitative domain may
   * carry `excluded`: how many cells the transform could not place, because a
   * logarithm has no answer for zero or a negative number. Which cells those
   * are is DATA, not declaration, so the def door cannot refuse them — the fold
   * excludes and COUNTS them instead, and the renderer is where a reader meets
   * the number (`excludedNote`). A renderer that ignores both draws the linear
   * axis it always drew, which is why 1.6 is a minor.
   */
  readonly frame?: Readonly<Record<string, ResolvedChannel>>;
  /**
   * Protocol 2.1: THE VIEW'S NOTES — words on the frame's own axes, declared
   * on the definition (`ViewEncodingDecl.notes`) and projected by the overview
   * verbatim (`ViewView.notes`). A host passes them AS THEY ARE, the way it
   * passes `layers`: it neither judges nor places them. `layeredRenderer` draws
   * them above every layer, through its notes layer, which judges them with the
   * def door's own rule (`noteListProblems`) and says, in the frame's warnings,
   * every note it refuses or cannot place.
   *
   * The same list (by reference) keeps the notes layer mounted; a new list
   * mounts it afresh. Absent or empty = no notes layer: the frame draws
   * byte-identically to a frame before notes existed.
   */
  readonly notes?: readonly NoteDecl[];
  /**
   * THE VIEW'S WINDOW: the range of x and / or y it is asked to show (`ViewInfo.window`, served by the session at
   * the cursor; the adapter's `ViewView.window`). It filters nothing: `rows` stay whole and the marks
   * outside it are clipped. The scatter draws it on x and y (number columns) and the line on x; each says
   * on screen what it shows, that nothing is filtered, when no mark falls inside, and what it could not
   * draw, with a reset control that records through `callbacks.navigate`. A person's zoom on either (`charts/window`,
   * "Gestures") records through the same callback, once per gesture. Absent = the whole range.
   */
  readonly window?: ViewWindow;
  /** Why a recorded window is not applied (`ViewInfo.windowNote`, the adapter's `ViewView.windowNote`): the chart says it. Absent otherwise. */
  readonly windowNote?: string;
  /**
   * THE VIEW'S SORT: the order it is asked to show its rows in, first key first (`ViewInfo.sort`, served by the
   * session at the cursor; the adapter's `ViewView.sort`). It filters nothing. The table draws it whole (the
   * next key breaks the ties of the one before), puts `aria-sort` on the first key's header, and says an order
   * of several keys in words. A host that supplies it owns the order: give `null` for the table's own order
   * (a view with no `sort` served), and leave it out to let the table use `arrangement` or its own header state.
   */
  readonly sort?: ViewSort | null;
  /**
   * Experimental. Where a person is in a network with boxes: the state of `networkMaps(session, view, { views })`, whole,
   * also while it loads. A host updates the renderer when that state changes. Only `networkRenderer` reads it, and only
   * with its `layout` option. Absent = the whole network on one map, as before.
   *
   * `drawing` is what `networkMaps` adds for the chart. It is not spelled out here, so a renderer that reads this contract needs no React.
   */
  readonly maps?: NetworkInsideState & { readonly drawing: object };
  /** Why a recorded sort is not applied (`ViewInfo.sortNote`, the adapter's `ViewView.sortNote`): the table says it. Absent otherwise. */
  readonly sortNote?: string;
  /**
   * Protocol 2.3: WHAT A PERSON DECLARED FOR THE FIELDS THIS VIEW DRAWS — one
   * entry per field its `encodings` name that has a declared label or unit,
   * `{ field, label?, unit? }`, each key present only when declared. Nothing
   * else about a column rides here (its type is already on `frame`).
   *
   * A LIST, NOT A MAP KEYED BY FIELD: a column may be named `constructor` or
   * `__proto__`, and a plain object answers those from its prototype; a list
   * is searched by `entry.field === field`, which no name can confuse.
   *
   * THE WORDS ARE THE DECLARATION, UNCUT: a string of any length, echoed
   * verbatim (the definition door checks only that it is a string), so it may
   * be blank or hold characters nobody can see. It is unescaped text: it may
   * hold markup characters and direction controls (U+202E), so a renderer
   * writes it as text, never as markup, and isolates its direction from what
   * it prints around it. The first-party renderers
   * title a channel through the built-in charts' one owner (`axisTitleOf` →
   * `columnTitle`): "label (unit)", words nobody can see count as none, and a
   * declared title is cut to its axis with the whole kept in a `<title>`.
   *
   * Absent = nothing declared for any drawn field: the state is what it was
   * before 2.3, and a renderer titles each axis with the field's name. A host
   * fills it with `renderFieldLabelsOn(columns, table, encodings)`.
   */
  readonly fieldLabels?: readonly TitledColumn[];
}
