import type { ChartEmission } from 'vizfootprint/selection';
import type { RendererCapabilities } from './capabilities.js';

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
  /**
   * A selection gesture, as the unchanged R3 emission (DATA space, no clause).
   *
   * An answer returned here is heard. `{ ok: true }` or `{ ok: false, sentence }`, or a promise of either, as
   * `SessionView.emit` gives it: a renderer that says what became of a step waits for it and says the refusal. The map
   * of a network with boxes does. A host that returns nothing is asked for nothing: the step is sent and nothing is claimed.
   */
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
