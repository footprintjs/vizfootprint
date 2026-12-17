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
