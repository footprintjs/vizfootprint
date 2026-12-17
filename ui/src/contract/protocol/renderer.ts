import type { HostHandshake, RendererHello } from './handshake.js';
import type { RenderState } from './state.js';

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
