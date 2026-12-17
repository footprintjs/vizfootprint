import { panZoomChannels, undeclaredChannels } from '../panZoom.js';
import { StepFailed, check, flag } from './assert.js';
import type { Step, Run } from './run.js';

export function navigationSteps(run: Run): Step[] {
  const { plan, el, view, gaps, emissions, reencodeRequests, hovers, navigations, settle, mount } = run;

  return [
    {
      name: 'navigate',
      async run() {
        const navState = plan.navigateState ?? { x: [0, 1] };
        // a renderer that can draw a window on every channel the state names records it; one that cannot is refused at bind
        if (panZoomChannels(mount.bound!.capabilities.canPanZoom).length > 0 && undeclaredChannels(mount.bound!.capabilities.canPanZoom, navState).length === 0) {
          const selectionsBefore = JSON.stringify(view.getState().selections);
          const commitsBeforeNav = view.getState().commits.length;
          const sessionGapsBefore = view.getState().gaps.length;
          const outcome = mount.bound!.navigate(navState);
          await settle();
          const st = view.getState();
          const descriptor = [
            flag(outcome.ok, 'accepted', 'refused'),
            flag(navigations.length > 0, 'recorded', 'unrecorded'),
            flag(JSON.stringify(st.selections) === selectionsBefore, 'non-filtering', 'FILTERED'),
            flag(st.commits.length === commitsBeforeNav + 1, 'one-commit', `${st.commits.length - commitsBeforeNav} commits`),
            flag(st.gaps.length === sessionGapsBefore, 'no-gap', 'gap-filed'),
          ].join(' · ');
          return check(
            descriptor === 'accepted · recorded · non-filtering · one-commit · no-gap',
            'navigate was recorded as one window commit and is deliberately non-filtering (no selection change, no gap)',
            `navigate on a canPanZoom view misbehaved: ${descriptor}`,
          );
        }
        const contractGapsBefore = gaps.length;
        const outcome = mount.bound!.navigate(navState);
        const newCodes = gaps.slice(contractGapsBefore).map((g) => g.code);
        const descriptor = [
          flag(!outcome.ok, 'refused', 'accepted'),
          flag(newCodes.includes('navigate-unsupported'), 'typed-gap-filed', `gaps: ${newCodes.join(',')}`),
          flag(navigations.length === 0, 'nothing-recorded', 'recorded'),
        ].join(' · ');
        return check(
          descriptor === 'refused · typed-gap-filed · nothing-recorded',
          'a host-driven navigate naming a channel this renderer cannot draw a window on landed the typed navigate-unsupported gap and recorded nothing',
          `navigate on a view that cannot draw this window misbehaved: ${descriptor}`,
        );
      },
    },
    {
      name: 'bring-into-view',
      async run() {
        // PROTOCOL 1.11 — the framing arm. WHAT IT CAN SEE, and the admission
        // that goes with it: this harness has no camera. It cannot verify that
        // a residue came to the front, and nothing at this boundary can — a
        // camera lives inside somebody else's WebGL scene. What it CAN falsify
        // is everything on this side of the call: that a declared capability is
        // actually wired (the `bring-into-view-undelivered` guard turns "the
        // renderer promised and shipped nothing" into a typed refusal), that
        // the ask REACHED the renderer without throwing, that the empty ask and
        // an ask for rows nothing holds are both survivable, that a
        // non-declaring renderer is refused BY NAME rather than silently
        // no-oped — and THE LAW: that none of it lands a commit, moves the
        // fold, files a session gap, or speaks one of the four outbound verbs.
        // A reader of the report should take "ok" to mean exactly that list and
        // not one word more.
        const spokenBefore = [emissions.length, hovers.length, reencodeRequests.length, navigations.length].join('/');
        const st0 = view.getState();
        const selectionsBefore = JSON.stringify(st0.selections);
        const commitsBefore = st0.commits.length;
        const sessionGapsBefore = st0.gaps.length;
        const contractGapsBefore = gaps.length;

        if (mount.bound!.capabilities.canBringIntoView !== true) {
          const outcome = mount.bound!.bringIntoView(plan.bringIntoViewKeys ?? []);
          const newCodes = gaps.slice(contractGapsBefore).map((g) => g.code);
          const descriptor = [
            flag(!outcome.ok, 'refused', 'accepted'),
            flag(newCodes.includes('bring-into-view-unsupported'), 'typed-gap-filed', `gaps: ${newCodes.join(',')}`),
          ].join(' · ');
          return check(
            descriptor === 'refused · typed-gap-filed',
            'the renderer declares no canBringIntoView — a host ask landed the typed bring-into-view-unsupported gap and never reached the renderer',
            `bringIntoView on a canBringIntoView:false view misbehaved: ${descriptor}`,
          );
        }

        const keys = plan.bringIntoViewKeys;
        if (keys === undefined) {
          throw new StepFailed('the renderer declares canBringIntoView but the plan names no bringIntoViewKeys to ask for');
        }
        // FOUR asks, and the last two are the DECISIONS this protocol made
        // rather than defaults: `[]` is "return to the whole", and a key nothing
        // holds must leave the camera where it is. Neither may throw, and the
        // renderer that frames the named rows must also frame them AGAIN when
        // asked again — so the named ask is driven twice, which is the one
        // behaviour a one-shot field could not have delivered.
        const asks: readonly (readonly [string, readonly string[]])[] = [
          ['named', keys],
          ['asked-again', keys],
          ['empty', []],
          ['unheld', ['__vzf-conformance-no-such-row__']],
        ];
        // STOPS AT THE FIRST REFUSAL, the way the kit's own step loop does: a
        // guard that turned the named ask down turns the other three down for
        // the same reason, and four copies of one gap in the report is noise a
        // reader has to see past to find the diagnosis
        const refused: string[] = [];
        for (const [label, k] of asks) {
          if (mount.bound!.bringIntoView(k).ok) continue;
          refused.push(label);
          break;
        }
        await settle();
        const st = view.getState();
        const descriptor = [
          flag(refused.length === 0, 'all-carried', `refused: ${refused.join(',')}`),
          flag(st.commits.length === commitsBefore, 'no-commit', `committed ${String(st.commits.length - commitsBefore)}`),
          flag(JSON.stringify(st.selections) === selectionsBefore, 'no-fold-change', 'FOLD MOVED'),
          flag(st.gaps.length === sessionGapsBefore, 'no-session-gap', 'session-gap-filed'),
          flag(gaps.length === contractGapsBefore, 'no-contract-gap', `gaps: ${gaps.slice(contractGapsBefore).map((g) => g.code).join(',')}`),
          flag([emissions.length, hovers.length, reencodeRequests.length, navigations.length].join('/') === spokenBefore, 'silent-rail', 'AN OUTBOUND VERB SPOKE'),
        ].join(' · ');
        return check(
          descriptor === 'all-carried · no-commit · no-fold-change · no-session-gap · no-contract-gap · silent-rail',
          `the framing ask reached the renderer for ${String(keys.length)} named row(s), again for the same rows, for the empty set and for a row it does not hold — and recorded NOTHING (the harness cannot see a camera; it can see that no commit, no fold change and no outbound verb followed)`,
          `the bring-into-view arm misbehaved: ${descriptor}`,
        );
      },
    },
    {
      name: 'unmount',
      run() {
        mount.bound!.unmount();
        return check(
          el.childElementCount === 0,
          'unmount left the mount clean',
          `unmount left ${el.childElementCount} child(ren) behind`,
        );
      },
    },
  ];
}
