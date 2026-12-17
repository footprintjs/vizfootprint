/**
 * The Renderer Contract — vizfootprint/ui's framework-agnostic renderer
 * protocol (RP-1). ANY charting stack (the first-party SVG charts, a canvas
 * renderer, a wrapped external library) can join the coordinated,
 * cause-tagged dashboard by implementing ONE small surface:
 *
 *   host                                renderer
 *   ──────────────────────────────────  ─────────────────────────────────────
 *   renderer.mount(el, handshake)  ───▶ returns { hello, update, unmount }
 *                                        hello = the protocol version it
 *                                        speaks + honest capabilities +
 *                                        declared internal transforms
 *   bindRenderer() guards the hello ──▶ version mismatch / declared
 *                                        transforms → typed gap, NO bind
 *   update(RenderState)            ───▶ rows + encodings + clause-addressable
 *                                        selection + hover + theme + size
 *   bringIntoView(keys) (1.11)     ───▶ an EVENT, not a state: bring these rows
 *                                        where the reader can see them. Records
 *                                        NOTHING — the clause that caused it is
 *                                        already on the record
 *   (outbound, five verbs) ◀─── emit · hover · reencodeRequest ·
 *                                        navigate · onArrange
 *   handshake.layers (1.2)          ───▶ one callback BUNDLE per layer, each
 *                                        bound to the layer ADDRESS — the same
 *                                        verbs bound to that layer
 *   handshake.resources (1.10)      ───▶ the declared RESOURCES' bytes, with
 *                                        the version each was vouched for —
 *                                        geometry the plane cannot see, never
 *                                        rows and never a computed value
 *
 * The outbound callbacks are the ONLY way a renderer talks back. A
 * renderer never builds a clause (R3 — `emit` carries a plain DATA-space
 * emission), never aggregates its own data (the host owns every
 * bin/aggregate/decimate — see `transforms` on {@link RendererHello}), and
 * never files state changes for gestures it did not declare (a
 * `canPanZoom: false` renderer that receives a zoom gesture files nothing;
 * a HOST asking to navigate a non-capable view lands a typed gap instead).
 *
 * CAPABILITY HONESTY — the law this file is reviewed against (written up
 * with its worked example in `README.md`, beside this file): a flag is
 * `true` only when the BOUND renderer actually delivers that behaviour
 * THROUGH the contract. Not what the wrapped chart could do if a host wired
 * it by hand — what `update()` on this mount visibly does. A flag nothing
 * honours is worse than a missing one, because it invites a host (or a
 * user) to believe an act was carried, or recorded, when it was not.
 *
 * VERSIONING POLICY: `RENDERER_PROTOCOL_VERSION` is `major.minor`. Two sides
 * bind iff they speak the SAME MAJOR; a minor difference is compatible (minor
 * revisions only ADD optional fields). A major mismatch refuses to bind with
 * a `protocol-version-mismatch` gap — honest, never silent.
 */

import type { ChartEmission } from 'vizfootprint/selection';
// The frame's resolved channels come from the LIBRARY, not a twin declared here:
// the host folds them with `frameDomains` and pushes exactly what it folded, so
// there is one shape and it cannot drift (the `ChartEmission` precedent above).
// Through `/def` — the door that re-exports the encoding plane (PACKAGING.md, Law 1).
import type { NoteDecl, ResolvedChannel, TitledColumn } from 'vizfootprint/def';
import type { ViewSort, ViewWindow } from 'vizfootprint/session';

/**
 * The protocol version this build of vizfootprint/ui speaks. 1.1 ADDED the
 * optional `'cell'` emission kind (D30 — a compound two-field selection, one
 * gesture = one commit) and the conformance kit's optional cell arm; a 1.0
 * renderer never declares or emits cells, so the minor stays compatible
 * (same-major binds; minors only add). 1.2 ADDED layers: `RenderState.layers`
 * (one frame over more than one table), the `canLayer` capability, and the
 * per-layer callback bundles on the handshake — every one optional, so a 1.1
 * renderer binds byte-identically and a host that pushes no layers changes
 * nothing. 1.3 ADDED the optional `'neighbourhood'` emission kind (one gesture
 * on a node selects that node AND what it touches) and the conformance kit's
 * optional neighbourhood arm; a 1.2 renderer never declares or emits one, so
 * the minor stays compatible (same-major binds; minors only add). 1.4 ADDED the
 * optional `walk` on a neighbourhood emission — WHICH walk the gesture asks for
 * (`{ derivation, hops?, to? }`: two hops of ego, a path between two nodes, or
 * a whole component). It is optional and absent means the one-hop ego walk
 * every 1.3 renderer emits, so a 1.3 renderer binds and emits byte-identically.
 * 1.5 ADDED `RenderState.frame` — the layers' SHARED SCALES, already folded:
 * per channel the resolution the def declared and, for a shared one, the actual
 * domain over the layers' values. It is one optional field a renderer may read
 * or decline (a 1.4 renderer ignores it and draws each layer on its own scale,
 * exactly as it did before the field existed), so the minor stays compatible.
 * 1.6 ADDED THE LOGARITHMIC AXIS to that same field: a resolved channel may now
 * carry `transform: 'linear' | 'log'` (which CURVE the axis is drawn on) and a
 * quantitative domain may carry `excluded` (how many cells the transform could
 * not place — a zero or a negative number has no logarithm). No new field and
 * no new type: `ResolvedChannel` is the LIBRARY's own shape, imported here, so
 * the two keys arrived on this contract for free the moment `vizfootprint/def`
 * declared them — which is exactly why the axis has one owner. Both are
 * optional and absent unless a def declared a transform, so a 1.5 renderer
 * ignores them and draws the linear axis it always drew; the minor stays
 * compatible. 1.7 ADDED `SelectionClauseView.narrowed` — the contract's half of
 * omit-never-deny: a clause that REACHED this view and said nothing, because
 * the table it reads has no such column, carries the session's own reason
 * (`ReachingClause.narrowed`, quoted, never re-worded) so a renderer can say so
 * where the Sheet already does (`narrowedSaid`). It rides beside the law that
 * makes it true at the fold: a row that does not carry a clause's column is
 * never dropped by it (`selection.ts` · `judgeable`). Optional, and absent
 * whenever the session did not say, so a 1.6 renderer ignores it and draws
 * byte-identically (pinned in `capabilities.test.tsx`); the minor stays
 * compatible. 1.8 ADDED `RenderLayer.selection` — THE FRAME FOLDS PER LAYER:
 * a layer reads the clauses that reached ITS address, folded with ITS clause
 * as self (`selectionForView(selections, layerAddress(viewId, layerId), …)`),
 * and the frame's one `RenderState.selection` is the fallback a 1.7 host still
 * gets, byte-identical. A self-exclusion fold names one address, so a host
 * with several interactive layers used to choose whose clause was "self" and
 * every other layer's own brush read as foreign to itself; now each layer
 * carries the fold at its own address and the session's reach law (which
 * judges each edge against the LAYER's table) and the render tier agree kind
 * by kind. Optional, and absent on every 1.7 frame, so a 1.7 renderer never
 * reads it and draws byte-identically (pinned in `capabilities.test.tsx`);
 * the minor stays compatible. 1.9 ADDED `SelectionClauseView.via` — A CLAUSE
 * TRAVELS A RELATION: a clause that reached this view through a declared
 * relation, because the table it reads lacks the clause's column, arrives at
 * the fold as the session's own `match` on the relation's far column
 * (`SelectionView.travelled`, picked by this view's address — `selection.ts`
 * · `travelledAt`), and `via` says how — the relation, its declared label, the
 * source rows it was folded from, and `from`, the source's own clause as the
 * fold saw it (amended into 1.9 in the same unreleased train, so no consumer
 * ever spoke a 1.9 without it: a walk that travelled by its ids is still the
 * walk on the nodes). The `predicate` beside it judges the far column with no
 * join at this tier (project, never re-derive). Optional, and absent whenever
 * the session did not say, so a 1.8 renderer ignores it and draws
 * byte-identically (pinned in `capabilities.test.tsx`); the minor stays
 * compatible. 1.10 ADDED `HostHandshake.resources` — THE BYTES A PLANE CANNOT
 * SEE: a declared RESOURCE (a protein structure file, a map's geometry — a
 * declared source that is NOT a table, `vizfootprint/source`) offered to the
 * renderer at MOUNT, with the version the carrier vouched for, so a
 * third-party chart receives its geometry through the protocol instead of a
 * factory option no commit can name. It is on the HANDSHAKE and deliberately
 * NOT on {@link RenderState}: state is pushed on every update and bytes are
 * fetched once. Optional, absent when the host bound none, so a 1.9 renderer
 * never reads it and a host that declares no resource hands over a
 * byte-identical handshake; the minor stays compatible. 1.11 ADDED THE SECOND
 * INBOUND CALL — {@link MountedRenderer.bringIntoView}, the `canBringIntoView`
 * capability that guards it, and the two typed gaps it can land. Until it, the
 * protocol had NO inbound direction beyond the frame: a host could recolour a
 * residue a reader had selected and had no way to bring it where the reader
 * could see it, so on a 185-residue structure the marked residue was routinely
 * behind the molecule. Both the method and the flag are optional and a renderer
 * that declares neither is never asked, so a 1.10 renderer binds, draws and is
 * asked byte-identically; the minor stays compatible. 1.12 ADDED ONE SHAPE A
 * SHARED CHANNEL OF {@link RenderState.frame} MAY BE: a channel whose
 * definition declared a curve, a zero line or bounds and for which the fold
 * could read no cell (`UnfoldedDomain`, `vizfootprint/def`). It carries the
 * declaration, `unfolded: true` and `scaleKind`, and NO `scale` and NO
 * `domain`. Until it, such a channel was simply absent, and what was declared
 * on it reached no picture. A renderer that reads `domain` only after matching
 * `scale` to a kind never sees it as a span and draws byte-identically. A
 * renderer that treats "not quantitative and not categorical" as temporal and
 * then reads `domain` (a fall-through) must add the check: such a frame was
 * never handed to it before. The minor stays compatible for the first kind.
 * AMENDED IN THE SAME UNRELEASED TRAIN: a shared channel folded as a category
 * or a date may carry `zero`, the definition's own word echoed where the fold
 * could not apply it, so a renderer can refuse it in words. Optional, and
 * absent on every number axis, so a renderer that never reads it is unchanged.
 * ALSO IN 1.12: a folded temporal domain may carry optional positive dateOrder
 * { compared, conflicted }, counting original string occurrences in its basis.
 * It is not an unreadable/excluded-row count or a safety claim. Old hosts may
 * omit it; old renderers may ignore it. No recorded clause or event changes.
 * 2.0 ADDED the outbound arrangement request (`onArrange`, `canArrange`) and
 * required both sides to speak the new major. 2.1 ADDED `RenderState.notes` —
 * the view's declared notes (`ViewEncodingDecl.notes`), which the overview
 * projects (`ViewView.notes`) and a host passes on as they are, the way it
 * passes the layers. Optional, and absent on a view that declares none, so a
 * 2.0 renderer never reads it and a host that pushes none draws byte-identically;
 * the minor stays compatible. A host can tell a renderer that draws notes by
 * the minor it speaks. 2.2 ADDED `RenderState.hoverPartly` — the hovered row
 * ids that are hovered only IN PART (a row standing for more rows than the
 * hover holds: an aggregate's group of which a cited selection holds some).
 * Optional; a 2.1 renderer ignores it and draws those rows unhovered (never as
 * wholly hovered, because `hover` lists only the whole ids), and a host that
 * pushes none draws byte-identically. The minor stays compatible. 2.3 ADDED
 * `RenderState.fieldLabels` and `RenderLayer.fieldLabels` — what a person
 * declared (a label, a unit) for the fields the view or the layer draws, so a
 * renderer can title an axis "label (unit)" the way a built-in chart mounted
 * directly does. Optional, and absent when nothing is declared for a drawn
 * field; a 2.2 renderer ignores it and prints the field's name, as it always
 * did. A host fills it with `renderFieldLabelsOn(columns, table, encodings)`.
 */
export const RENDERER_PROTOCOL_VERSION = '2.3';

export type { ChartEmission };
export type { ResolvedChannel };
// What a person declared for one drawn field — the library's own shape (the one its
// title rule, `columnTitle`, reads), not a twin declared here: the `ResolvedChannel` precedent.
export type { TitledColumn };

/**
 * The emission kinds the R3 rail carries. `'cell'` (D30, protocol 1.1) is the
 * compound two-field selection — a heatmap cell ("price 100–150 AND category
 * Formal") emitted as ONE emission and landed as ONE commit.
 *
 * `'neighbourhood'` (protocol 1.3) is the graph walk: one gesture on a node
 * emits that node as the SEED, the host walks the edges ONCE at the cursor,
 * and one commit lands carrying the question (seed, derivation, hops, and `to`
 * for a path) beside the answer (the materialized ids). A renderer emits the
 * seed and nothing else — it never walks, exactly as it never bins (the
 * transform-ownership rule, `transforms` on {@link RendererHello}). A renderer
 * that draws the walked set reads it back off its own clause with
 * `selfSelectedNeighbourhood`.
 *
 * Protocol 1.4 lets that emission also say WHICH walk (`encoding.walk` —
 * `NeighbourhoodEncoding`): ego at one or two hops, a path to a named node, or
 * the whole component. Still a QUESTION and still not an answer: the host owns
 * the rows, so the host runs whichever walk was asked for.
 */
export type EmissionKind = 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';

/**
 * The declared kinds as DATA — a TOTAL Record over {@link EmissionKind}, so a
 * kind added to the union cannot slip past a guard that reads it: the compiler
 * refuses the missing key. (An array could not; that is the whole reason this
 * is a Record.)
 */
const EMISSION_KIND_TABLE: Readonly<Record<EmissionKind, true>> = {
  point: true,
  interval: true,
  cell: true,
  match: true,
  neighbourhood: true,
};

/**
 * Is this string one of the emission kinds the protocol declares?
 *
 * A renderer's `hello` is JavaScript that crossed a boundary, so its
 * `emissionKinds` can carry anything at runtime whatever the types say. The
 * conformance kit judges a hello with this, and a host validating one by hand
 * uses the same answer — a list with two spellings would let a renderer be
 * conformant to one of them.
 */
export function isEmissionKind(kind: string): kind is EmissionKind {
  return EMISSION_KIND_TABLE[kind as EmissionKind] === true;
}

/**
 * What a renderer can honestly do — declared once at mount, never guessed.
 * The host consults these before driving an interaction; asking for an
 * undeclared one lands a typed gap instead of a silent no-op.
 */
export interface RendererCapabilities {
  /** Can drag out an interval selection (a brush). */
  readonly canBrush: boolean;
  /** Can click-select a point value. */
  readonly canPointSelect: boolean;
  /**
   * Can visually mark the rows under the crossfilter selection: a ROW chart
   * DIMS the rows a non-self clause excludes (scatter, table); an AGGREGATE
   * chart draws the HIGHLIGHTED PART of each mark (bar, histogram bin),
   * since it has no rows on screen to dim. True only when THIS bound
   * renderer does it — an aggregate chart needs the part as a second
   * host-computed number on the row, so its factory derives the flag from
   * the option that names that field (see `barRenderer`).
   */
  readonly canHighlight: boolean;
  /** Can surface a re-encode affordance (asks the host via `reencodeRequest`). */
  readonly canReencode: boolean;
  /**
   * Which position channels this renderer can draw a window on (records via `navigate` — never a data
   * claim; `./panZoom.ts`): `true` for x and y, `{ x?, y? }` for the channels named true, `false` for
   * none. A host's `navigate` naming a channel the renderer does not declare is refused at `bindRenderer`
   * with the typed `navigate-unsupported` gap. The session does not read this: a window it accepts is the
   * range the view was ASKED to show, and a chart that cannot draw it says so on screen.
   */
  readonly canPanZoom: boolean | { readonly x?: boolean; readonly y?: boolean };
  /** Can request a recorded layout change for this view through onArrange. */
  readonly canArrange?: boolean;
  /** Which R3 emission kinds this renderer produces. */
  readonly emissionKinds: readonly EmissionKind[];
  /**
   * Protocol 1.2: can draw `RenderState.layers` — several tables on ONE frame,
   * each layer's gesture spoken through ITS callback bundle
   * (`HostHandshake.layers[layerId]`) so the commit lands under the layer
   * address. Optional so a 1.1 hello stays valid; absent reads as `false`.
   * Guarded at `bindRenderer`'s `update`: a host pushing layers at a renderer
   * without this flag files a typed `layers-unsupported` gap and the frame is
   * not drawn — the one place Law 2 applies to an inbound push, because a
   * renderer that draws only `rows` from a layered frame would show ONE
   * table and let the viewer believe it was two.
   */
  readonly canLayer?: boolean;
  /**
   * PROTOCOL 1.11: can bring a NAMED SET OF ROWS where the reader can see them
   * — {@link MountedRenderer.bringIntoView}. A 3D structure hides most of
   * itself: a host recolours the residue a reader selected in a chart beside
   * it, and on a 185-residue molecule that residue is routinely BEHIND the
   * rest, so the mark is drawn and nobody sees it. This is the call that asks.
   *
   * THE LAW THIS FLAG IS READ UNDER — and it is the part to get right:
   *
   *   A camera move a READER makes is an ACT. A camera move a CLAUSE causes is
   *   a CONSEQUENCE. Only the first reaches the record.
   *
   * A reader orbiting the molecule is a visible act and records through
   * `navigate` exactly as it always did ({@link RendererCallbacks.navigate}).
   * A framing caused by a selection is DERIVED from a clause that is already on
   * the record — recording it again would be TWO OWNERS OF ONE FACT, and
   * stepping the cursor back would replay a camera move nobody ever decided.
   * So `bringIntoView` lands NO commit, ever: it touches none of the
   * outbound verbs, and there is structurally nothing for it to call.
   *
   * Optional so a 1.10 hello stays valid; absent reads as `false`. GUARDED at
   * `bindRenderer`: a host asking a view that does not declare it lands the
   * typed `bring-into-view-unsupported` gap, and one that declares it while
   * shipping no `bringIntoView` method lands `bring-into-view-undelivered` —
   * the capability lie, named (Law 1). Neither is a bind refusal: a
   * mis-declared camera nicety makes ONE act wrong, where a version mismatch or
   * an unowned transform makes every frame wrong.
   */
  readonly canBringIntoView?: boolean;
}

/**
 * A pan/zoom view state, per channel: the visible DATA-space domain (numeric
 * or ISO-date-string bounds — never pixels). Recorded through the `navigate`
 * dispatch verb as INERT intent data; deliberately non-filtering.
 */
export type NavigateViewState = Readonly<
  Record<string, readonly [number, number] | readonly [string, string]>
>;

/** One layout property and its serialized value, interpreted by the view that owns it. */
export interface RendererArrangement {
  readonly property: string;
  readonly value: string;
}

/** Outgoing renderer gestures. A host supplying onArrange owns the layout write. */
export interface RendererCallbacks {
  onArrange?(change: RendererArrangement): void;
  /** A selection gesture, as the unchanged R3 emission (DATA space, no clause). */
  emit(emission: ChartEmission): void;
  /**
   * Ephemeral hover keys (row ids), or null when the pointer leaves. NEVER
   * committed — this is the one verb on the rail that records nothing, and
   * that is exactly why there is deliberately no `canHover` capability. A
   * capability earns its place when the HOST must refuse an act honestly:
   * a `navigate` on a non-capable view files a typed gap because otherwise
   * a visible act would go unrecorded. Nothing goes unrecorded when a
   * renderer simply never hovers, so there is nothing to guard and nothing
   * for a host to branch on — a host pushes `RenderState.hover` to everyone
   * and a renderer without a hover concept ignores it.
   *
   * The scatter, line, bar and histogram renderers speak it: a mark's row
   * ids when the pointer enters it or keyboard focus lands on it; on leave and
   * blur what still has the pointer or focus, else `null` — and `null` once
   * when a hovered mark disappears or the renderer unmounts; nothing for a
   * touch pointer or the focus its tap lands (the tap is the selection) —
   * `ui/src/charts/hover`, the one owner. The other first-party renderers are
   * silent. The conformance kit collects whatever a renderer says on it,
   * proving the hover reaches the host and never reaches the trace.
   */
  hover(keys: readonly string[] | null): void;
  /** Ask the host to re-encode a visual channel — the HOST owns the picker + the verb. */
  reencodeRequest(channel: string): void;
  /**
   * Record a pan/zoom view state (the `navigate` verb — non-filtering by design). A first-party scatter or
   * line calls it ONCE per gesture, when the gesture ends, with the whole window to show next. A host may
   * answer a promise that settles once the record has the act (or has refused it): the chart holds the
   * picture of the gesture until then, and draws what `RenderState.window` says after. A host that answers
   * nothing gets the recorded window drawn at once.
   */
  navigate(viewState: NavigateViewState): unknown;
}

/**
 * PROTOCOL 1.10 — one declared RESOURCE as a renderer receives it: the bytes as
 * the declaration asked for them, and what the carrier vouched for.
 *
 * DISCRIMINATED on `format` so a renderer narrows `body` rather than testing
 * it. `version` is not decoration: it is the id of the exact bytes this mount
 * drew, the same string a commit standing on them carries
 * (`CommitRecord.resources`), which is what lets a receipt say WHICH structure
 * file a number was true of.
 *
 * WHAT A RENDERER MAY DO WITH IT IS NARROW, and the narrowness is the contract:
 * bytes are for GEOMETRY THE PLANE CANNOT SEE — a mesh, an outline, a
 * structure. A renderer still paints what the ROWS say; computing a value out
 * of a resource and drawing it as data would be an aggregation the host does
 * not own and no commit records (the same law `transforms` is refused under).
 *
 * The host maps the library's own `ResourceSnapshot` onto this shape — the
 * protocol keeps its own, because it is versioned on its own.
 */
export type RenderResource =
  | { readonly format: 'bytes'; readonly body: Uint8Array; readonly version: string; readonly retrievedAt: string }
  | { readonly format: 'text'; readonly body: string; readonly version: string; readonly retrievedAt: string };

/** What the host says at mount: the version it speaks, the view identity, the callbacks. */
export interface HostHandshake {
  readonly protocolVersion: string;
  readonly viewId: string;
  readonly callbacks: RendererCallbacks;
  /**
   * Protocol 1.2: one callback BUNDLE per layer, keyed by `layerId`, each the
   * same verbs bound to the layer ADDRESS (`viewId~layerId`) — so a
   * gesture on the edges layer is `handshake.layers['edges'].emit(...)` and
   * lands ONE commit whose viewId is that address. Absent when the host bound
   * no layers (a plain view's handshake is byte-identical to 1.1).
   *
   * WHY bundles and not a third emission key: the renderer's voice stays
   * the same gestures; which layer spoke is carried by WHICH
   * bundle spoke, and the address is minted by `bindRenderer`, never spelled
   * by a renderer — the marker has one owner (`vizfootprint/def`'s `layerAddress`).
   */
  readonly layers?: Readonly<Record<string, RendererCallbacks>>;
  /**
   * Protocol 1.10: the declared RESOURCES this host OFFERS this view, keyed by
   * the name the def declared — each {@link RenderResource} the bytes plus the
   * version they were vouched for at.
   *
   * WHY AT MOUNT AND NOT ON THE FRAME: a resource is fetched once and a frame
   * is pushed on every update, so carrying megabytes of geometry on the state
   * would pay for them again on every hover. A resource that MOVES (a refresh
   * re-fetched it) is a new mount, which is honest: the renderer that drew the
   * old bytes never silently starts drawing the new ones under the same
   * version.
   *
   * Absent when the host bound none — a 1.9 handshake, byte for byte. A
   * renderer that declares nothing about resources is unaffected: there is no
   * capability to guard, because nothing goes unrecorded when a renderer
   * ignores an offer (the `hover` reasoning, `RendererCallbacks.hover`).
   */
  readonly resources?: Readonly<Record<string, RenderResource>>;
}

/**
 * What the renderer answers at mount (the LSP-style hello): the protocol
 * version IT speaks, its honest capabilities, and any internal data
 * transforms it declares. `transforms` MUST be empty/absent — the host owns
 * all aggregation/decimation; a renderer declaring `['bin']` or
 * `['aggregate']` is rejected at bind with a `transforms-not-owned` gap.
 */
export interface RendererHello {
  readonly protocolVersion: string;
  readonly capabilities: RendererCapabilities;
  readonly transforms?: readonly string[];
}

/** One row as the contract sees it — a plain record; values are borrowed, never mutated. */
export type RenderRow = Readonly<Record<string, unknown>>;

/**
 * One view's live clause in the crossfilter, addressable by its source view:
 * what kind, which field, the DATA-space value, and a ready predicate that
 * evaluates a row under it (mirrors `src/data`'s `matchesClause` semantics on
 * every row that carries the column — pinned by a parity test; a row that does
 * not carry it is kept, see `predicate`).
 */
export interface SelectionClauseView {
  readonly kind: EmissionKind;
  /**
   * Layer 4: what THIS consumer does with the clause, read off the link graph's
   * edge from the clause's source view into the consumer — `filter` drops rows,
   * `highlight` dims them, `mirror` outlines the value, `navigate` moves the
   * viewport. Absent = the legacy rule (every clause filters) or the consumer's
   * own clause. A `none` edge or an absent edge never yields a clause at all.
   */
  readonly response?: 'filter' | 'highlight' | 'navigate' | 'mirror';
  /** For the two-column kinds ('cell', 'neighbourhood') this is the display-only joint label; the pair rides `fields`. */
  readonly field: string;
  /** For kind:'cell': the two-sided pair `[x side, y side]` (each side a value or [lo, hi]); for kind:'match': `{ values, exclude? }` or null; for kind:'neighbourhood': `{ seed, derivation, hops, to?, ids }` or null (`hops` is `null` for a path that found none, and `to` rides only on a path — protocol 1.4). */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields, or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /**
   * A row test under this clause. A row that does not CARRY the clause's
   * column (the key is absent — `field in row` is false) is never dropped by it:
   * a sentence about a column these rows do not have is not a claim about these
   * rows (`selection.ts` · `judgeable`, the read door's `unjudgeableColumn` one
   * tier down). A row that carries the column holding `null` is judgeable and
   * answers as it always did.
   */
  readonly predicate: (row: RenderRow) => boolean;
  /**
   * PROTOCOL 1.7 — THE CLAUSE REACHED THIS VIEW AND SAID NOTHING. FILLED by
   * the fold (`selection.ts` · `narrowedAt`) from the SESSION's own word: the
   * overview's `activeSelections[i].narrowedFor`, one entry per consumer the
   * clause reached and could not be judged on, keyed by the consumer's address
   * — the fold picks THIS view's entry, and no other. It is the column the
   * table this view reads does not have, and the sentence saying so — the
   * library's `unjudgeableWords`, quoted and never re-worded, so the receipt,
   * `why()`, the Sheet, the chip and a renderer all read one fact one way. The
   * `predicate` beside it already keeps every row lacking that column, so this
   * is the FACT and not the behaviour: what a renderer needs to say "the
   * selection from X filtered nothing here" the way the Sheet does
   * (`narrowedSaid`). Absent = the session did not say — every clause judged
   * on this view's table, a whole-dashboard fold (which names no consumer),
   * and a view's own clause. Never invented at this tier from the rows: the
   * session holds the table's columns at the cursor, a render tier holds a
   * window of them. The consumer's declared `label` rides the adapter's entry
   * and stops there — this shape is unchanged, so a 1.6 renderer never reads
   * it and draws byte-identically (pinned in `capabilities.test.tsx`).
   */
  readonly narrowed?: { readonly column: string; readonly reason: string };
  /**
   * PROTOCOL 1.9 — THE CLAUSE REACHED THIS VIEW THROUGH A DECLARED RELATION.
   * FILLED by the fold (`selection.ts` · `travelledAt`) from the SESSION's own
   * word: the overview's `activeSelections[i].travelled`, one entry per
   * consumer the clause travelled to, keyed by the consumer's address — the
   * fold picks THIS view's entry and no other. When it is present, `kind`,
   * `field` and `value` on this row are the TRAVELLED clause's — a `match` on
   * the relation's far column, the set of far values the source's pick became
   * (`{ values }`) — and `predicate` judges that column, so a renderer folds
   * the rows it holds and never joins. `via` is the relation travelled
   * (`path`, one hop today), the def's own `label` for it when it declares
   * one (never invented), and how many source rows the original clause
   * matched (`rows`) — what a renderer needs to say "the pick on X reached
   * these rows through planets.radius_ref → references.ref · N values" the
   * way the Sheet does (`travelledSaid`). `narrowed` and `via` never ride one
   * row: a travelled clause was judged. Absent = the clause arrived as its
   * source made it. Never invented at this tier: which tables a relation
   * joins, and what the source's rows held, are facts only the session's
   * engines hold. A 1.8 renderer never reads it and draws byte-identically
   * (pinned in `capabilities.test.tsx`).
   *
   * `from` is the SOURCE's own clause as the fold saw it — the `SelectionView`
   * row's `kind`, `field`, `value` and `fields`, which the wire already
   * carries (1.9, amended in the same unreleased train; nothing new crosses
   * the adapter). It is what tells a walk from a pick once both have become a
   * `match`: a `via.from.kind` of `'neighbourhood'` IS the walk, and its
   * `value` the recorded body — how `selfSelectedNeighbourhood` still answers
   * seed, derivation, hops and ids on the nodes after the walk travelled by
   * its ids (`selection.ts` · `walkClause`).
   */
  readonly via?: {
    readonly path: readonly { readonly from: { readonly table: string; readonly column: string }; readonly to: { readonly table: string; readonly column: string } }[];
    readonly label?: string;
    readonly rows: number;
    readonly from: { readonly kind: EmissionKind; readonly field: string; readonly value: unknown; readonly fields?: readonly [string, string] };
  };
}

/**
 * The clause-addressable selection (RP-1) — REPLACES the old flat
 * keep-predicate. Keyed by source viewId so a renderer can implement "dim
 * under everyone's brush but my own" without side channels: skip the
 * `selfClauseId` entry, fold the rest under `resolve`.
 *
 * `selfClauseId` is SINGULAR on purpose, and stays so under protocol 1.8. The
 * layering design named a plural (`selfClauseIds`) for a frame whose several
 * layers all read ONE fold; a fold per layer (`RenderLayer.selection`) makes
 * the plural unnecessary — each layer's fold has exactly one self, its own
 * address, and the frame's own fold has the view's.
 */
export interface RenderSelection {
  /** Verified row IDs for an inactive chart. An empty list withholds ambiguous outlines. */
  readonly rowOutline?: readonly string[];
  /** Method named by this selection's recorded intent. Values come only from the live clause. */
  readonly pickOrigin?: { readonly method: 'nearest' | 'radius' | 'box' | 'lasso'; readonly marks: number; readonly tied: boolean };
  /** sourceViewId → its live clause. One clause per view (the session's own rule). */
  readonly clauses: ReadonlyMap<string, SelectionClauseView>;
  /** How multiple clauses combine. Crossfilter is 'intersect' (AND). */
  readonly resolve: 'union' | 'intersect';
  /** The consuming view's viewId (its own `clauses` key), or null for a whole-dashboard fold with nothing to exclude. */
  readonly selfClauseId: string | null;
}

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
   * The frame's one fold (RP-1). On a layered frame it is the FALLBACK: a layer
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

/** The mounted half a renderer returns: its hello plus the two lifecycle verbs. */
export interface MountedRenderer {
  readonly hello: RendererHello;
  /** Draw (or redraw) under the given state. Must be safe to call repeatedly. */
  update(state: RenderState): void;
  /**
   * PROTOCOL 1.11 — BRING THESE ROWS WHERE THE READER CAN SEE THEM. The
   * protocol's SECOND inbound call, and the first since `update`.
   *
   * FRAMING IS AN EVENT, NOT A STATE, and that is the whole shape argument. A
   * field on {@link RenderState} was the obvious place and is the wrong one:
   * state is pushed on every frame, so the camera would jump on every
   * re-render — a hover in a chart beside this one would yank a reader back
   * mid-orbit, and the only cure would be per-renderer bookkeeping comparing
   * this frame's field to the last. A ONE-SHOT field (a nonce the renderer
   * consumes) buys that bookkeeping back and adds a worse problem: the host
   * cannot tell whether the ask ARRIVED, so a renderer that silently never
   * consumed it looks exactly like one that framed. A call arrives, answers,
   * and needs no memory on either side.
   *
   * ASKED TWICE FOR THE SAME ROWS, A RENDERER FRAMES AGAIN. It must NOT
   * suppress the repeat as a no-op: a reader who has orbited away and asks
   * again for the residue they still have selected is asking to be brought
   * back, and the rows being the same is exactly why. (This is also the second
   * count against the one-shot field: a consumed token makes the second ask
   * do nothing, which is the one case that matters most.)
   *
   * WHICH ROWS. `keys` are row ids, the same vocabulary
   * {@link RendererCallbacks.hover} and {@link RenderState.hover} already speak
   * — a second spelling for "which rows" is a second thing to keep in sync.
   * Two cases are DECISIONS, not defaults, and they are deliberately different:
   *
   *   - `[]` — EMPTY MEANS RETURN TO THE WHOLE. A cleared selection leaves the
   *     camera parked on a row nobody selected any more, which is the picture
   *     asserting a selection that no longer exists; the honest answer is the
   *     same one `update` gives when it repaints every row as kept. A host that
   *     means "do not move" simply does not call — not calling and calling with
   *     nothing are different sentences, and the protocol keeps them apart.
   *   - KEYS THIS RENDERER DOES NOT HOLD — frame the ones it does; if it holds
   *     NONE of them, DO NOT MOVE THE CAMERA. It is emphatically not the empty
   *     ask: a camera parked on nothing is worse than a camera that stayed put,
   *     and collapsing the two would let one mistyped id silently reset a
   *     reader's view. The host owns the rows (the transform-ownership rule), so
   *     it already knows which keys this view holds — asking with keys it does
   *     not is the host's error, and the renderer's duty is only to not make it
   *     visible.
   *
   * IT RECORDS NOTHING, EVER — see `canBringIntoView` for the law. A renderer
   * implementing this must not reach for `callbacks.navigate` inside it: a
   * reader's orbit is an act and records, a clause's framing is a consequence
   * and does not, and a renderer that records both puts a camera move on the
   * trace that nobody decided.
   *
   * Optional: a renderer that declares no `canBringIntoView` is never asked
   * (`bindRenderer` refuses first), so 1.10 renderers are untouched.
   */
  bringIntoView?(keys: readonly string[]): void;
  /** Tear down everything mount created. */
  unmount(): void;
}

/** The whole renderer contract: one factory method. */
export interface Renderer {
  mount(el: Element, handshake: HostHandshake): MountedRenderer;
}

// ── typed gaps at the contract boundary (the D14 discipline, host-side) ───────

/** The contract's gap taxonomy — every refused bind/drive is filed, never dropped. */
export type ContractGapKind =
  | 'protocol-version-mismatch'
  | 'transforms-not-owned'
  | 'arrange-unsupported'
  | 'arrange-unavailable'
  | 'navigate-unsupported'
  /** 1.2: a host pushed `RenderState.layers` at a renderer that declares no `canLayer` — the frame was not drawn. */
  | 'layers-unsupported'
  /** 1.11: a host asked a renderer that declares no `canBringIntoView` to frame rows — the camera was not moved. */
  | 'bring-into-view-unsupported'
  /**
   * 1.11: a renderer DECLARED `canBringIntoView` and its mount ships no
   * `bringIntoView` method — the capability lie, named rather than swallowed
   * (Law 1). Distinct from `bring-into-view-unsupported` because the diagnosis
   * is the opposite: there the host asked something the renderer never promised,
   * here the renderer promised something it never wired.
   */
  | 'bring-into-view-undelivered';

/**
 * One unmet contract request. Shape-compatible with the adapter's `GapView`
 * (code/op/detail/target), so a consumer can pipe contract gaps straight into
 * `<GapsPanel>` beside the session's own.
 */
export interface ContractGap {
  readonly code: ContractGapKind;
  readonly op: 'bind' | 'arrange' | 'navigate' | 'update' | 'bringIntoView';
  /** Human-facing detail. INERT — never parsed, never dispatched on. */
  readonly detail: string;
  /** The viewId the request named. */
  readonly target?: string;
}

/** The major component of a `major.minor` protocol version, or null when unparseable. */
export function protocolMajor(version: string): number | null {
  const m = /^(\d+)\.\d+$/.exec(version);
  return m ? Number(m[1]) : null;
}

/** Same-major = compatible (see the versioning policy in the file header). */
export function speaksSameMajor(a: string, b: string): boolean {
  const ma = protocolMajor(a);
  const mb = protocolMajor(b);
  return ma !== null && mb !== null && ma === mb;
}
