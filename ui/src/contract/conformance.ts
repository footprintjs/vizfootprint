/**
 * Conformance kit v0 (RP-1) — internal CI, no badges. `runConformance` mounts
 * ANY renderer implementing the contract against a REAL scripted session (the
 * gallery-smoke discipline: a live `InteractionSession` behind a
 * `SessionView`, never a mock of the loop) and walks the FULL loop in order:
 *
 *   1. version-guard        — an incompatible-major host is REFUSED with the
 *                             typed `protocol-version-mismatch` gap
 *   2. transform-ownership  — the hello declares NO internal transforms
 *   3. handshake            — the real bind succeeds; capabilities are sane
 *   4. renders              — update(RenderState) draws into the mount
 *   5. gesture-emits        — the plan's gesture produces R3 emissions, only
 *                             of the DECLARED kinds
 *   6. commit-lands         — the emission landed a commit with its ORIGIN in
 *                             the cause (viewId · actor · intent) — or, on a
 *                             FRAME (the MAP's own `LinkNodeView.frame` says
 *                             so; the view has no voice of its own), the
 *                             FIRST layer's address the map names for it
 *   7. crossfilter-returns  — the same address's clause is now ADDRESSABLE in
 *                             the derived selection and the renderer visibly
 *                             re-rendered under the new state
 *   8. cell                 — D30 (protocol 1.1): a renderer DECLARING the
 *                             cell emission kind drives the plan's cellGesture
 *                             and must land exactly ONE compound cell commit
 *                             (both fields, addressable clause); a renderer
 *                             not declaring it skips the arm honestly
 *   9. neighbourhood        — protocol 1.3: a renderer DECLARING the
 *                             neighbourhood emission kind drives the plan's
 *                             neighbourhoodGesture and must land exactly ONE
 *                             walk commit — both endpoint columns, the seed
 *                             INSIDE the walked set, and an addressable clause
 *                             at whichever address spoke (a node-link asks on
 *                             its EDGES layer); a renderer not declaring it
 *                             skips the arm honestly
 *  10. layers               — protocol 1.2: a renderer DECLARING `canLayer`
 *                             receives the plan's two-layer frame, draws it,
 *                             and a gesture on the SECOND layer speaks through
 *                             THAT layer's callback bundle and lands exactly
 *                             ONE commit whose viewId is the layer address
 *                             (`viewId~layerId`); a renderer not declaring it
 *                             skips the arm honestly
 *  11. declared-delivered   — law 13: every emission kind the renderer DECLARED
 *                             and this state can deliver was actually
 *                             delivered by one of the gestures above. The
 *                             hello is fixed at MOUNT, before any state, so a
 *                             mark whose drag lands a different clause on a
 *                             different scale (a line: an `interval` over a
 *                             run of dates, a `match` over a band of
 *                             categories) honestly declares BOTH — and the
 *                             PLAN says which of them the state it builds can
 *                             deliver (`stateKinds`; default: all of them).
 *                             AND — the second half, added after a kind-label
 *                             check missed a capability lie one layer in — the
 *                             clause each delivered interval carries must be
 *                             able to ADDRESS the axis it names
 *                             (`intervalAddresses`, `vizfootprint/def`): a
 *                             renderer that emits date-shaped strings for a
 *                             numeric column delivered the declared KIND and
 *                             nothing that column can ever answer. What this
 *                             still cannot see is a kind NO state ever
 *                             delivers: one run is one state, so that takes a
 *                             second run over the other one
 *  12. navigate             — a renderer whose `canPanZoom` names every channel
 *                             the plan's state names records it as ONE window
 *                             commit (the view's layout note), NON-FILTERING;
 *                             otherwise (`false`, or a channel it does not name)
 *                             the typed `navigate-unsupported` gap, nothing recorded
 *  13. bring-into-view      — protocol 1.11: a renderer DECLARING
 *                             `canBringIntoView` is asked to frame the plan's
 *                             rows, asked AGAIN for the same rows, asked with
 *                             the EMPTY set and asked for a row it does not
 *                             hold — none may throw or be refused, and NONE of
 *                             them may land a commit, move the fold, file a gap
 *                             or speak an outbound verb (the law: a camera move
 *                             a clause causes records nothing). A renderer
 *                             declaring nothing is asked once and must be
 *                             refused with the typed
 *                             `bring-into-view-unsupported` gap, never silently
 *                             no-oped. WHAT THIS ARM CANNOT SEE, said plainly
 *                             rather than implied: whether the camera actually
 *                             moved. Nothing at this boundary can — a camera is
 *                             inside somebody else's scene. It sees that the
 *                             call ARRIVED, that the renderer did not throw,
 *                             that a declared capability is really wired (the
 *                             `bring-into-view-undelivered` guard catches a
 *                             hello promising a method its mount never shipped)
 *                             and that nothing was recorded
 *  14. unmount              — the mount is left clean
 *
 * Steps run in order and STOP at the first failure (later steps depend on
 * earlier ones); the report carries every step's outcome in plain words.
 * All eight first-party renderers pass this kit (`conformance.test.tsx`) —
 * the heatmap exercising the cell arm — the reference claim is proven, not
 * asserted.
 */

import type { ConformanceStep, ConformanceReport, ConformancePlan } from './checks/plan.js';
import { StepFailed, flag } from './checks/assert.js';
import { createRun } from './checks/run.js';
import { lifecycleSteps } from './checks/lifecycle.js';
import { selectionsSteps } from './checks/selections.js';
import { layersSteps } from './checks/layers.js';
import { navigationSteps } from './checks/navigation.js';

export type {
  ConformanceStepName,
  ConformanceStep,
  ConformanceReport,
  ConformanceLayersPlan,
  ConformancePlan,
} from './checks/plan.js';

export async function runConformance(plan: ConformancePlan): Promise<ConformanceReport> {
  const run = createRun(plan);
  const { gaps, emissions, reencodeRequests, hovers } = run;
  const steps = [
    ...lifecycleSteps(run),
    ...selectionsSteps(run),
    ...layersSteps(run),
    ...navigationSteps(run),
  ];

  const results: ConformanceStep[] = [];
  for (const step of steps) {
    try {
      const detail = await step.run();
      results.push({ step: step.name, ok: true, detail });
    } catch (err) {
      const detail = flag(err instanceof StepFailed, (err as Error).message, `threw: ${String(err)}`);
      results.push({ step: step.name, ok: false, detail });
      break; // later steps depend on this one — stop, report honestly
    }
  }

  return {
    ok: results.every((s) => s.ok),
    steps: results,
    gaps,
    emissions,
    reencodeRequests,
    hovers,
  };
}
