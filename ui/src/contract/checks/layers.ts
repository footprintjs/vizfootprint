import { layerAddress } from 'vizfootprint/def';
import { StepFailed, check, flag } from './assert.js';
import type { Step, Run } from './run.js';

export function layersSteps(run: Run): Step[] {
  const { plan, viewId, el, view, emissions, layerEmissions, settle, skipReason, mount } = run;

  return [
    {
      name: 'layers',
      async run() {
        // protocol 1.2: the one-frame-many-tables arm — exercised only by
        // renderers that DECLARE canLayer; everyone else skips honestly
        if (mount.bound!.capabilities.canLayer !== true) {
          return 'the renderer declares no canLayer — the layers arm is honestly skipped';
        }
        const layersPlan = plan.layers;
        if (!layersPlan) {
          throw new StepFailed('the renderer declares canLayer but the plan provides no layers to push');
        }
        const frame = plan.buildState(view.getState());
        const pushed = frame.layers ?? [];
        if (pushed.length < 2 || layersPlan.layerIds.length < 2) {
          throw new StepFailed(`the layers arm needs TWO layers on the frame and in the plan — got ${pushed.length} on the frame, ${layersPlan.layerIds.length} in the plan`);
        }
        mount.bound!.update(frame); // never refused here: the arm runs only under canLayer, the guard's own condition
        const drawn = layersPlan.verify ? layersPlan.verify(el) : el.childElementCount > 0;
        if (!drawn) throw new StepFailed('the layered frame left nothing of both layers on screen');
        // the SECOND layer: a commit under its address proves the gesture went
        // through ITS bundle and not the first's, nor the view's
        const second = layerAddress(viewId, layersPlan.layerIds[1]!);
        const emissionsBefore = layerEmissions.length;
        const commitsBeforeLayers = view.getState().commits.length;
        await layersPlan.gesture(el);
        await settle();
        const spoke = layerEmissions.slice(emissionsBefore);
        if (spoke.length === 0) {
          throw new StepFailed('the layer gesture spoke through no layer bundle (a layer gesture through the view\'s own callbacks lands under the view)');
        }
        const st = view.getState();
        const landedCount = st.commits.length - commitsBeforeLayers;
        if (landedCount !== 1) {
          throw new StepFailed(`the layer gesture landed ${landedCount} commit(s) — one gesture on one layer is exactly ONE`);
        }
        const landed = st.commits[st.commits.length - 1]!;
        const descriptor = [
          flag(spoke.every((e) => e.address === second), 'second-bundle', `bundle:${spoke.map((e) => e.address).join(',')}`),
          flag(landed.viewId === second, 'layer-address', `viewId:${landed.viewId}`),
        ].join(' · ');
        return check(
          descriptor === 'second-bundle · layer-address',
          `both layers drawn; the gesture on "${layersPlan.layerIds[1]}" spoke through its bundle and landed ONE commit under ${second}`,
          `the layers arm misbehaved: ${descriptor}`,
        );
      },
    },
    {
      name: 'declared-delivered',
      run() {
        // LAW 13: the reverse of `gesture-emits`. That step holds every
        // emission to the DECLARED kinds; this one holds every declared kind
        // to a gesture that delivered it — a renderer that declares an
        // encoding it will not deliver for the state it was handed is a
        // dashboard promising a drag that does nothing (capability law 1,
        // broken at the hello instead of at the def).
        const declared = mount.bound!.capabilities.emissionKinds;
        // the kinds THIS state can deliver: the plan's list narrowed to what the renderer
        // DECLARED (the declaration is the renderer's), or every declared kind where the plan named none
        const narrowing = plan.stateKinds;
        // ONE narrowing, asked through the ONE function the three state-sensitive arms ask (`skipReason`):
        // a kind those arms would honestly skip is a kind this state does not deliver, and holding the
        // renderer to it here would contradict the arm that just let it go
        const expected = declared.filter((kind) => skipReason(kind, 'declared-delivered') === null);
        const delivered = new Set(emissions.map((e) => e.encoding.kind));
        const missing = expected.filter((kind) => !delivered.has(kind));
        // THIS STEP IS ABOUT KIND LABELS, and it stays about kind labels — which is the honest limit of
        // what a kind check can know. A kind label cannot lie about a VALUE: the defect that bought
        // the previous packet declared an interval, drew a brush, fired a gesture and delivered an
        // interval, every word true, while handing over `["107","241"]` for a numeric column; the
        // second defect wore a match and did the same with `["63","64"]`. That packet put a
        // value-level arm HERE, reading the session's schema through `intervalAddresses`, because the
        // SESSION took such a clause silently and there was nowhere better.
        //
        // IT MOVED TO THE DOOR (this packet), and the arm is gone rather than doubled: the session's
        // probe door now refuses an unaddressable point, match or interval by name
        // (`unaddressableClause` / `unaddressableValueRefusal`, `vizfootprint/def`), and the door runs
        // BEFORE this step — so such a gesture lands no commit and fails `commit-lands`, quoting the
        // door's own sentence. Two fences for one law could only drift, and a check that can no longer
        // fail is a check nobody is running. The door's is also the stronger one: it fires for every
        // clause anybody dispatches, not only for one inside a conformance run.
        //
        // AND THE PLAN IS STILL THE HALF THAT MATTERS: the kit only sees the states a PLAN builds, so
        // `lineRenderer` runs FOUR times in the first-party suite now — over dates, over numbers, over
        // a band of strings and over a BAND DRAWN ON A NUMBER COLUMN, the state no plan had ever built
        // and the one this defect lived in. That plan is what turns "the fence exists" into "the fence
        // ran" — it fails at `commit-lands` the moment a band goes back to emitting its labels.
        const narrowed = narrowing === undefined ? '' : ` (of ${declared.join('+')}, this state delivers ${expected.join('+') || 'none'})`;
        return check(
          missing.length === 0,
          `every declared kind this state can deliver was delivered: ${expected.join('+') || 'none'}${narrowed}`,
          `the renderer declares ${missing.join('+')} and no gesture delivered ${missing.length === 1 ? 'it' : 'them'} for this state${narrowed} — declare only what this mount delivers, or name this state's kinds in the plan`,
        );
      },
    },
  ];
}
