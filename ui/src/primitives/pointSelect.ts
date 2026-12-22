/**
 * The POINT-SELECT primitive — the click→point-emission semantics VizBar,
 * VizMap, and VizTable share, extracted so a consumer-built chart speaks the
 * same point language the engine evaluates (src/data/types.ts):
 *
 *   - `pointEmission` — the plain R3 point shape `{ rawValue, encoding }`; the
 *     chart never builds a clause;
 *   - `togglePointEmission` — click-again-clears: selecting the already
 *     selected value emits the CLEARED point (`rawValue: null` — the one
 *     spelling of cleared, shared with the interval, the cell and the match,
 *     and the only one that survives JSON: src/session/README.md, beside law
 *     6), releasing it;
 *   - `matchEmission` / `toggleInSetEmission` (SET-1) — the many-values
 *     language: shift-click toggles a value in the view's own SET (a point
 *     promotes to a one-value set; removing the last value emits the CLEARED
 *     match, never an empty list — an empty keep-list would match nothing);
 *   - `walkEmission` / `toggleWalkEmission` (protocol 1.3) — the graph
 *     language: a SEED on an endpoint column, which the SESSION answers by
 *     walking the edges once at the cursor. Same click-again-clears rule as
 *     the point, and the same one spelling of cleared;
 *   - `keyActivates` — the shared Enter/Space keyboard affordance for
 *     clickable marks (`role="button"` + `tabIndex` stay the chart's job).
 */
import type { KeyboardEvent } from 'react';
import { clickEmission, matchEmission, pointEmission, sameValue, toggleInSetEmission, type ChartEmission } from 'vizfootprint/selection';
import type { WalkAsk } from 'vizfootprint/data';

// the rule of a press on one value of a set has one owner, `src/selection/picking/pressed.ts`
export { clickEmission, matchEmission, pointEmission, toggleInSetEmission };

/**
 * Click-again-clears: emitting the currently selected value yields the
 * CLEARED point (`rawValue: null`); anything else selects it.
 *
 * THE VALUE IS TYPED AND THE COMPARISON IS BY NAME, which is not a widening
 * for convenience — it is the two tiers this library already has. A clause
 * carries the COLUMN's own value (a band over a boolean column selects `true`,
 * `../primitives/slotValues.ts` · `slotValues`), while what a chart knows
 * about the live selection is its SPELLING: `selfSelectedValue` answers
 * `String(own.value)` and `markClass`/`inSet` compare by `String(v)`, because
 * a set an agent landed keeps its own types. So the emitted value stays typed
 * and the click-again test reads the name — byte-identical for every string
 * value, which is every caller this function had before. A `Date` is compared
 * by its moment (`vizfootprint/selection` · `sameValue`, which every emission here asks).
 */
export function togglePointEmission(field: string, value: unknown, selected: string | null): ChartEmission {
  return selected !== null && sameValue(selected, value)
    ? { rawValue: null, encoding: { kind: 'point', field } }
    : { rawValue: value, encoding: { kind: 'point', field } };
}

/**
 * The R3 neighbourhood emission (protocol 1.3): one SEED on one endpoint
 * column of the edges table — or `null` to clear the walk.
 *
 * It is a QUESTION and not an answer: the ids are the session's to walk (a
 * chart owns no rows), which is why nothing here takes a set.
 *
 * `walk` (protocol 1.4) says WHICH walk to run from that seed — two hops of
 * ego, a path to a named node, a whole component. Omit it for the one-hop ego
 * walk: the key is then absent from the encoding, so the emission is
 * byte-identical to the one every 1.3 renderer sends.
 */
export function walkEmission(field: string, seed: unknown, walk?: WalkAsk): ChartEmission {
  return { rawValue: seed, encoding: { kind: 'neighbourhood', field, ...(walk === undefined ? {} : { walk }) } };
}

/**
 * Walk-again-clears: asking for the neighbourhood already in force emits the
 * CLEARED walk (`rawValue: null`), releasing it — the point's own rule, read
 * against the live SEED rather than a selected value. The seed is sent as given and
 * compared as {@link togglePointEmission} compares a value: by its text, a `Date` by its moment.
 *
 * A cleared walk asks NO walk: `null` names no seed, so there is nothing to
 * run from and the `walk` is dropped rather than carried along for nothing.
 */
export function toggleWalkEmission(field: string, seed: unknown, current: unknown, walk?: WalkAsk): ChartEmission {
  return current != null && sameValue(current, seed) ? walkEmission(field, null) : walkEmission(field, seed, walk);
}

/** Enter/Space activates — the shared keyboard handler for clickable marks. */
export function keyActivates<E extends Element>(activate: () => void): (e: KeyboardEvent<E>) => void {
  return (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate();
    }
  };
}
