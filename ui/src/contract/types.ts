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

export type { ChartEmission } from 'vizfootprint/selection';
export type { ResolvedChannel } from 'vizfootprint/def';
export type { TitledColumn } from 'vizfootprint/def';

export { RENDERER_PROTOCOL_VERSION, protocolMajor, speaksSameMajor } from './protocol/version.js';
export { type EmissionKind, isEmissionKind, type RendererCapabilities } from './protocol/capabilities.js';
export type {
  NavigateViewState,
  RendererArrangement,
  RendererCallbacks,
  RenderResource,
  HostHandshake,
  RendererHello,
} from './protocol/handshake.js';
export type { RenderRow, SelectionClauseView, RenderSelection } from './protocol/selection.js';
export type { RenderEncodings, RenderLayer, RenderState } from './protocol/state.js';
export type { MountedRenderer, Renderer, ContractGapKind, ContractGap } from './protocol/renderer.js';
