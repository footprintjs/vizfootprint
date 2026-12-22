import { dateTimeOf } from 'vizfootprint/data';
import { selectionForView, selfSelectedNeighbourhood } from '../selection.js';
import { StepFailed, check, flag } from './assert.js';
import type { Step, Run } from './run.js';

export function selectionsSteps(run: Run): Step[] {
  const { plan, viewId, el, view, emissions, layerEmissions, settle, skipReason } = run;

  return [
    {
      name: 'cell',
      async run() {
        // D30 (protocol 1.1): the compound-cell arm — exercised only by
        // renderers that DECLARE the cell emission kind; everyone else skips
        // honestly (the declared-capability rule, not a silent pass).
        const skipped = skipReason('cell', 'cell');
        if (skipped !== null) return skipped;
        if (!plan.cellGesture) {
          throw new StepFailed('the renderer declares the cell emission kind but the plan provides no cellGesture to drive');
        }
        const emissionsBefore = emissions.length;
        const commitsBeforeCell = view.getState().commits.length;
        await plan.cellGesture(el);
        await settle();
        const cellEmissions = emissions.slice(emissionsBefore).filter((e) => e.encoding.kind === 'cell');
        if (cellEmissions.length === 0) {
          throw new StepFailed('the cell gesture produced no cell emission');
        }
        const st = view.getState();
        const landedCount = st.commits.length - commitsBeforeCell;
        if (landedCount !== 1) {
          // the D30 ruling is exactly ONE commit per cell gesture — zero means
          // the session refused it (e.g. a ghost field), two means it split
          throw new StepFailed(`the cell gesture landed ${landedCount} commit(s) — the D30 ruling is exactly ONE`);
        }
        const landed = st.commits[st.commits.length - 1]!; // landedCount === 1 ⇒ a last commit exists
        const selection = selectionForView(st.selections, viewId);
        const own = selection.clauses.get(viewId);
        const descriptor = [
          flag(landed.kind === 'cell', 'cell-kind', `kind:${landed.kind}`),
          flag((landed.fields?.length ?? 0) === 2, 'both-fields', 'fields-missing'),
          flag(own?.kind === 'cell', 'self-addressable', 'self-missing'),
        ].join(' · ');
        return check(
          descriptor === 'cell-kind · both-fields · self-addressable',
          // `?? []`: check() builds BOTH detail strings before deciding, and on
          // the failure path a non-cell commit carries no pair to name
          `the cell gesture landed ONE compound cell commit (${(landed.fields ?? []).join(' AND ')}) and its clause is addressable`,
          `the cell arm misbehaved: ${descriptor}`,
        );
      },
    },
    {
      name: 'match',
      async run() {
        // SET-1: the many-values arm — exercised only by renderers that DECLARE
        // the match emission kind; everyone else skips honestly (the
        // declared-capability rule, not a silent pass).
        const skipped = skipReason('match', 'match');
        if (skipped !== null) return skipped;
        if (!plan.matchGesture) {
          throw new StepFailed('the renderer declares the match emission kind but the plan provides no matchGesture to drive');
        }
        const emissionsBefore = emissions.length;
        const commitsBefore = view.getState().commits.length;
        await plan.matchGesture(el);
        await settle();
        const matchEmissions = emissions.slice(emissionsBefore).filter((e) => e.encoding.kind === 'match');
        if (matchEmissions.length === 0) {
          throw new StepFailed('the match gesture produced no match emission');
        }
        const st = view.getState();
        const landedCount = st.commits.length - commitsBefore;
        if (landedCount !== 1) {
          throw new StepFailed(`the match gesture landed ${landedCount} commit(s) — one gesture is exactly ONE`);
        }
        const landed = st.commits[st.commits.length - 1]!;
        const own = selectionForView(st.selections, viewId).clauses.get(viewId);
        const body = landed.value as { readonly values?: readonly unknown[] } | null;
        const descriptor = [
          flag(landed.kind === 'match', 'match-kind', `kind:${landed.kind}`),
          flag((body?.values?.length ?? 0) >= 2, 'many-values', 'not-many'),
          flag(own?.kind === 'match', 'self-addressable', 'self-missing'),
        ].join(' · ');
        return check(
          descriptor === 'match-kind · many-values · self-addressable',
          `the match gesture landed ONE match commit over ${String(body?.values?.length ?? 0)} values and its clause is addressable`,
          `the match arm misbehaved: ${descriptor}`,
        );
      },
    },
    {
      name: 'neighbourhood',
      async run() {
        // protocol 1.3: the WALK arm — exercised only by renderers that DECLARE
        // the neighbourhood emission kind; everyone else skips honestly (the
        // declared-capability rule, not a silent pass).
        const skipped = skipReason('neighbourhood', 'walk');
        if (skipped !== null) return skipped;
        if (!plan.neighbourhoodGesture) {
          throw new StepFailed('the renderer declares the neighbourhood emission kind but the plan provides no neighbourhoodGesture to drive');
        }
        const emissionsBefore = emissions.length;
        const spokenBefore = layerEmissions.length;
        const commitsBeforeWalk = view.getState().commits.length;
        await plan.neighbourhoodGesture(el);
        await settle();
        const walks = emissions.slice(emissionsBefore).filter((e) => e.encoding.kind === 'neighbourhood');
        if (walks.length === 0) {
          throw new StepFailed('the walk gesture produced no neighbourhood emission');
        }
        const st = view.getState();
        const landedCount = st.commits.length - commitsBeforeWalk;
        if (landedCount !== 1) {
          throw new StepFailed(`the walk gesture landed ${landedCount} commit(s) — one gesture on one node is exactly ONE`);
        }
        const landed = st.commits[st.commits.length - 1]!;
        // WHICH ADDRESS asked: a node-link's walk is a clause over the EDGES
        // table, so it is spoken through that layer's bundle and lands under
        // that layer's address — a plain view speaks through its own.
        const spoke = layerEmissions.slice(spokenBefore).filter((e) => e.emission.encoding.kind === 'neighbourhood');
        const address = spoke.length === 0 ? viewId : spoke[spoke.length - 1]!.address;
        const sel = selectionForView(st.selections, address);
        const own = sel.clauses.get(address);
        // read back through the contract's OWN reader, so the arm proves the
        // door a renderer draws the ego net with — not a second reading of the
        // same bytes that could agree with the commit while the door does not
        const walked = selfSelectedNeighbourhood(sel);
        const found = walked === null ? 0 : walked.ids.length - 1; // the recorded set includes the seed
        const seedAt = dateTimeOf(walked?.seed);
        const descriptor = [
          flag(landed.kind === 'neighbourhood', 'walk-kind', `kind:${landed.kind}`),
          flag((landed.fields?.length ?? 0) === 2, 'both-endpoints', 'endpoints-missing'),
          // the ids are the edges' own keys, so a date asked as a `Date` may stand there as ISO text
          flag(walked !== null && (walked.ids.includes(walked.seed) || (seedAt !== null && walked.ids.some((id) => dateTimeOf(id) === seedAt))), 'seed-in-set', 'seed-not-in-set'),
          flag(landed.viewId === address, 'asked-address', `viewId:${landed.viewId}`),
          flag(own?.kind === 'neighbourhood', 'self-addressable', 'self-missing'),
        ].join(' · ');
        return check(
          descriptor === 'walk-kind · both-endpoints · seed-in-set · asked-address · self-addressable',
          `the walk gesture landed ONE commit under ${address}: the seed and the ${found} node(s) it touches, and its clause is addressable`,
          `the walk arm misbehaved: ${descriptor}`,
        );
      },
    },
  ];
}
