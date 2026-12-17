import type { BoundRenderer } from '../bind.js';
import type { EmissionKind, ChartEmission, ContractGap, NavigateViewState, RendererCallbacks } from '../types.js';
import type { ConformanceStepName, ConformancePlan } from './plan.js';

export interface Step {
  readonly name: ConformanceStepName;
  run(): Promise<string> | string;
}

/** One isolated run. The handshake fills mount.bound before the checks that need it. */
export function createRun(plan: ConformancePlan) {
  const { renderer, viewId, el, view } = plan;
  // THE FRAME IS ITS LAYERS: the generic arm's own address, read off the MAP —
  // `LinkNodeView.frame` on `view.getState().links.views` is the ONE owner of
  // "does this address read rows of its own" (`vizfootprint/def` "Layers" law
  // 6a); the kit never asks the host, because a host could set a hint wrong
  // and it would become public API nobody could remove. A frame's own address
  // has no voice, so the arm drives the FIRST reader the map names for it —
  // the same address a host's first layer bundle answers to, and the same
  // address the session itself would accept (the session's `probeGuard`
  // refuses `viewId` under this SAME map fact, never a second derivation).
  const frame = view.getState().links?.views.find((v) => v.viewId === viewId)?.frame;
  const genericAddress = frame !== undefined && frame.length > 0 ? frame[0]! : viewId;
  const originIntent = `conformance: ${genericAddress} gesture`;
  const expectedActor = plan.expectedActor ?? 'user';

  const gaps: ContractGap[] = [];
  const emissions: ChartEmission[] = [];
  const reencodeRequests: string[] = [];
  const hovers: (readonly string[] | null)[] = [];
  const navigations: NavigateViewState[] = [];
  // a bucket of gestures to SETTLE — what each answers is the caller's to read
  // (the doors hand back `DescribeOutcome` now), never this harness's to judge.
  const pending: Promise<unknown>[] = [];
  /** 1.2: which ADDRESS each layer emission was spoken through — the bundle that spoke is the proof of which layer gestured. */
  const layerEmissions: { readonly address: string; readonly emission: ChartEmission }[] = [];

  /** The four verbs wired to ONE address — the view's, or a layer's (the same wiring, so a layer is a view to the session). */
  const callbacksFor = (address: string): RendererCallbacks => ({
    emit: (emission) => {
      emissions.push(emission);
      if (address !== viewId) layerEmissions.push({ address, emission });
      pending.push(view.emit(address, emission, `conformance: ${address} gesture`));
    },
    hover: (keys) => {
      hovers.push(keys);
    },
    reencodeRequest: (channel) => {
      reencodeRequests.push(channel);
    },
    navigate: (viewState) => {
      navigations.push(viewState);
      pending.push(view.navigate(address, viewState));
    },
  });
  const callbacks = callbacksFor(genericAddress);
  // bound at the handshake whenever the plan names layers — a renderer that
  // declares canLayer must be handed its bundles at mount, not after
  const layerBindings = plan.layers === undefined ? {} : { layers: { layerIds: plan.layers.layerIds, callbacksFor } };
  const settle = async (): Promise<void> => {
    await Promise.all(pending);
    // drain the renderer's own scheduler too: a framework may flush gesture
    // state on a macrotask (React's scheduler does), not a microtask — two
    // timer turns let that work land before the kit inspects the DOM
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  const mount: { bound?: BoundRenderer } = {};

  /**
   * LAW 13 — WHETHER A STATE-SENSITIVE ARM RUNS, and the honest sentence when
   * it does not. Two reasons not to run one, and a reader has to be able to
   * tell them apart: the renderer never DECLARED the kind (the sentence every
   * one of these arms has always said), or it declared it and the PLAN says
   * this state does not deliver it — a mark whose x may be a run or a band
   * declares the kinds of both and one state is one of them. With no
   * `stateKinds` the second arm cannot fire, so every skip reads exactly as
   * it always did.
   */
  const skipReason = (kind: EmissionKind, arm: string): string | null => {
    if (!mount.bound!.capabilities.emissionKinds.includes(kind)) return `the renderer declares no ${kind} emissions — the ${arm} arm is honestly skipped`;
    if (plan.stateKinds !== undefined && !plan.stateKinds.includes(kind)) return `the renderer declares ${kind}, and this state does not deliver it — the ${arm} arm is honestly skipped`;
    return null;
  };
  return {
    plan, renderer, viewId, el, view, genericAddress, originIntent, expectedActor,
    gaps, emissions, reencodeRequests, hovers, navigations, layerEmissions,
    callbacks, layerBindings, settle, skipReason, mount,
  };
}

export type Run = ReturnType<typeof createRun>;
