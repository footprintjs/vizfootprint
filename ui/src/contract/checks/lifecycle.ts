import { bindRenderer } from '../bind.js';
import { selectionForView } from '../selection.js';
import { RENDERER_PROTOCOL_VERSION, isEmissionKind, protocolMajor } from '../types.js';
import { StepFailed, check, flag } from './assert.js';
import type { Step, Run } from './run.js';

export function lifecycleSteps(run: Run): Step[] {
  const { plan, renderer, viewId, el, view, genericAddress, originIntent, expectedActor, gaps, emissions, callbacks, layerBindings, settle, mount } = run;

  let htmlBeforeGesture = '';
  let commitsBefore = 0;
  /** How many SESSION gaps stood before the base gesture — so `commit-lands` can quote the refusal it caused, and only that one. */
  let gapsBefore = 0;

  return [
    {
      name: 'version-guard',
      run() {
        // an incompatible-major host must be REFUSED — honest, never silent.
        // RENDERER_PROTOCOL_VERSION is this module's own well-formed constant.
        const alienMajor = (protocolMajor(RENDERER_PROTOCOL_VERSION) as number) + 1;
        const probe = bindRenderer(renderer, document.createElement('div'), {
          viewId,
          callbacks,
          hostProtocolVersion: `${alienMajor}.0`,
        });
        if (probe.ok) {
          probe.view.unmount(); // never leave the stray probe behind
          throw new StepFailed(`the renderer BOUND a ${alienMajor}.0 host — an incompatible major must be refused`);
        }
        return check(
          probe.gap.code === 'protocol-version-mismatch',
          `a ${alienMajor}.0 host was refused with the typed protocol-version-mismatch gap`,
          `refused, but with the wrong gap: ${probe.gap.code}`,
        );
      },
    },
    {
      name: 'transform-ownership',
      run() {
        // read the hello directly — the host owns ALL aggregation/decimation
        const probe = renderer.mount(document.createElement('div'), {
          protocolVersion: RENDERER_PROTOCOL_VERSION,
          viewId,
          callbacks,
        });
        const declared = probe.hello.transforms ?? [];
        probe.unmount();
        return check(
          declared.length === 0,
          'the renderer declares no internal data transforms',
          `the renderer declares internal transforms (${declared.join(', ')}) — the host owns aggregation/decimation`,
        );
      },
    },
    {
      name: 'handshake',
      run() {
        const res = bindRenderer(renderer, el, { viewId, callbacks, onGap: (g) => gaps.push(g), ...layerBindings });
        if (!res.ok) throw new StepFailed(`the bind was refused: ${res.gap.detail}`);
        const bound = res.view;
        mount.bound = bound;
        const caps = bound.capabilities;
        const invalid = caps.emissionKinds.filter((k) => !isEmissionKind(k));
        const kinds = flag(
          caps.emissionKinds.length === 0,
          'none declared',
          flag(invalid.length === 0, 'valid', `undeclared kind(s): ${invalid.join(',')}`),
        );
        return check(
          kinds === 'valid',
          `bound; speaks ${bound.protocolVersion}; emits ${caps.emissionKinds.join('+')}`,
          `capabilities are not sane — emissionKinds: ${kinds}`,
        );
      },
    },
    {
      name: 'renders',
      run() {
        mount.bound!.update(plan.buildState(view.getState()));
        return check(
          el.childElementCount > 0,
          'update(RenderState) drew into the mount',
          'update(RenderState) left the mount empty',
        );
      },
    },
    {
      name: 'gesture-emits',
      async run() {
        htmlBeforeGesture = el.innerHTML;
        commitsBefore = view.getState().commits.length;
        gapsBefore = view.getState().gaps.length;
        await plan.gesture(el);
        await settle();
        const kinds = flag(
          emissions.length > 0,
          flag(
            emissions.every((e) => mount.bound!.capabilities.emissionKinds.includes(e.encoding.kind)),
            'declared',
            'undeclared',
          ),
          'none',
        );
        return check(
          kinds === 'declared',
          `the gesture emitted ${emissions.length} R3 emission(s), all of declared kinds`,
          `expected emissions of the declared kinds only — got: ${kinds}`,
        );
      },
    },
    {
      name: 'commit-lands',
      run() {
        const st = view.getState();
        if (st.commits.length <= commitsBefore) {
          // WHY IT DID NOT LAND, in the session's own words. The door refuses a gesture for reasons a
          // renderer author has to be able to read — a capability it did not declare, a column that is
          // not there, and (this packet) a clause whose values cannot address the column they name.
          // Quoting the newest gap turns "nothing happened" into the diagnosis, which is the whole
          // reason the value-level fence could move out of `declared-delivered` and into the door.
          // Folded over the LIST rather than branched on a maybe-gap: "the newest gap this gesture
          // caused, if it caused one" is one expression that way, and an emission the session neither
          // committed nor refused needs no arm of its own to say nothing about.
          const why = st.gaps.slice(gapsBefore).slice(-1).map((gap) => ` — the session refused it (${gap.code}): ${gap.detail}`).join('');
          throw new StepFailed(`the emission never landed a commit in the session log${why}`);
        }
        const landed = st.commits[st.commits.length - 1]!;
        const origin = `${landed.viewId} · ${landed.actor} · ${String(landed.intent)}`;
        return check(
          origin === `${genericAddress} · ${expectedActor} · ${originIntent}`,
          `commit #${landed.id} carries its origin in the cause (${origin})`,
          `the landed commit's origin is wrong: ${origin}`,
        );
      },
    },
    {
      name: 'crossfilter-returns',
      async run() {
        await settle(); // the gesture's own render must have landed before the DOM comparison
        const st = view.getState();
        const selection = selectionForView(st.selections, genericAddress);
        mount.bound!.update(plan.buildState(st));
        const updated = flag(
          plan.verifyUpdate ? plan.verifyUpdate(el) : el.innerHTML !== htmlBeforeGesture,
          'renderer-updated',
          'renderer-static',
        );
        const descriptor = `${flag(selection.clauses.has(genericAddress), 'self-addressable', 'self-missing')} · ${updated}`;
        return check(
          descriptor === 'self-addressable · renderer-updated',
          `the view's own clause is addressable in the derived selection (${selection.clauses.size} clause(s)) and the renderer re-rendered`,
          `the crossfilter loop did not visibly return: ${descriptor}`,
        );
      },
    },
  ];
}
