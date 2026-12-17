import type {
  EmissionKind,
  ChartEmission,
  ContractGap,
  NavigateViewState,
  Renderer,
  RenderState,
} from '../types.js';
import type { SessionView } from '../../adapter/sessionView.js';
import type { SessionViewState } from '../../adapter/types.js';

export type ConformanceStepName =
  | 'version-guard'
  | 'transform-ownership'
  | 'handshake'
  | 'renders'
  | 'gesture-emits'
  | 'commit-lands'
  | 'crossfilter-returns'
  | 'cell'
  | 'match'
  | 'neighbourhood'
  | 'layers'
  | 'declared-delivered'
  | 'navigate'
  | 'bring-into-view'
  | 'unmount';

export interface ConformanceStep {
  readonly step: ConformanceStepName;
  readonly ok: boolean;
  readonly detail: string;
}

export interface ConformanceReport {
  /** True iff every step passed. */
  readonly ok: boolean;
  readonly steps: readonly ConformanceStep[];
  /** Every contract gap filed during the run (typed, never dropped). */
  readonly gaps: readonly ContractGap[];
  /** Every R3 emission the renderer produced. */
  readonly emissions: readonly ChartEmission[];
  /** Every reencodeRequest channel the renderer asked for. */
  readonly reencodeRequests: readonly string[];
  /** Every hover the renderer surfaced (ephemeral — never committed). */
  readonly hovers: readonly (readonly string[] | null)[];
}

/**
 * Protocol 1.2: what the layers arm needs from the host. REQUIRED when the
 * renderer declares `canLayer`; ignored otherwise. `buildState` must then
 * carry `layers` — at least TWO, so the arm can prove a gesture on the second
 * lands under the second's address and not the first's, or the view's.
 */
export interface ConformanceLayersPlan {
  /** The layer ids, in the order `buildState` lays them; the kit gestures on the SECOND. */
  readonly layerIds: readonly string[];
  /** Drive a SELECTING gesture on the second layer's marks. */
  gesture(el: HTMLElement): void | Promise<void>;
  /** Prove both layers are on screen. Default: the mount is not empty after the layered frame. */
  verify?(el: HTMLElement): boolean;
}

export interface ConformancePlan {
  readonly renderer: Renderer;
  /** The session view id this renderer is bound as (must be declared for commits to land). */
  readonly viewId: string;
  /** The mount container. */
  readonly el: HTMLElement;
  /** The host store over a REAL scripted session. */
  readonly view: SessionView;
  /** HOST-owned state shaping for this view: rows (crossfiltered/aggregated), encodings, selection, size. */
  buildState(state: SessionViewState): RenderState;
  /** Drive the renderer-specific SELECTING gesture on the mounted DOM (a clearing gesture fails step 7 by design). */
  gesture(el: HTMLElement): void | Promise<void>;
  /**
   * D30: drive a CELL-selecting gesture on a DIFFERENT cell than `gesture`
   * touched (clicking the same cell again would CLEAR it). REQUIRED when the
   * renderer declares the 'cell' emission kind; ignored otherwise.
   */
  cellGesture?(el: HTMLElement): void | Promise<void>;
  /**
   * SET-1: drive a MANY-values gesture (a shift-click on a second mark, a drag
   * across a run) after `gesture` selected one. REQUIRED when the renderer
   * declares the 'match' emission kind; ignored otherwise.
   */
  matchGesture?(el: HTMLElement): void | Promise<void>;
  /**
   * Protocol 1.3: drive a WALK gesture (a node's alt-click). REQUIRED when the
   * renderer declares the 'neighbourhood' emission kind; ignored otherwise.
   * Drive it on a node no earlier step walked — asking for the walk already in
   * force CLEARS it, and a cleared walk lands no set to check.
   *
   * The arm judges the COMMIT, whichever walk it was: a 1.4 renderer may say
   * which one (`encoding.walk` — two hops of ego, a path, a component) and a
   * 1.3 one says nothing and gets the one-hop ego walk. Both land one commit
   * whose recorded set contains its seed, which is what is checked.
   */
  neighbourhoodGesture?(el: HTMLElement): void | Promise<void>;
  /** Prove the post-crossfilter re-render is visible. Default: the mount's DOM changed since before the gesture. */
  verifyUpdate?(el: HTMLElement): boolean;
  /** Protocol 1.2: the layers arm. REQUIRED when the renderer declares `canLayer`; ignored otherwise. */
  readonly layers?: ConformanceLayersPlan;
  /** The view state for the navigate step: a window the view's x / y can take (the session judges it). Default `{ x: [0, 1] }`. */
  readonly navigateState?: NavigateViewState;
  /** The actor expected on the landed commit's cause. Default `'user'` (the store's default principal). */
  readonly expectedActor?: string;
  /**
   * LAW 13: which of the renderer's DECLARED emission kinds the state this
   * plan builds can deliver. A renderer's hello is fixed at mount, before any
   * state, so a mark whose x may be a run or a band declares the kinds of
   * BOTH (`lineRenderer`: `interval` + `match`) and a single state delivers
   * one of them. Naming them here is the HOST saying which picture this run
   * is; `declared-delivered` then holds the renderer to exactly those, and to
   * every one of them.
   *
   * Default: every kind the renderer declared — the strict reading, which is
   * what a mark with one gesture should be held to. A kind named here that the
   * renderer never declared is ignored: the declaration is the renderer's.
   */
  readonly stateKinds?: readonly EmissionKind[];
  /**
   * PROTOCOL 1.11: the rows the `bring-into-view` arm asks for. REQUIRED when
   * the renderer declares `canBringIntoView`; ignored otherwise — the
   * `cellGesture` precedent, and for the same reason: the kit holds rows it
   * cannot name a key column in, so only the host knows which ids THIS view
   * holds. Name ids this view really holds; the arm then adds the empty ask and
   * an ask for an id nothing holds, both of which every renderer must survive.
   */
  readonly bringIntoViewKeys?: readonly string[];
}
