import type { RenderSelection } from '../../contract/types.js';
import { brightPredicate, selfSelectedSet } from '../../contract/selection.js';
import { pointEmission } from '../../primitives/pointSelect.js';
import type { SeriesValue } from './identity.js';

/** The session has already applied edge policy and mapped the field into this view. */
export function forField(selection: RenderSelection | undefined, field: string) {
  if (!selection) return undefined;
  const matching = [...selection.clauses].filter(([, clause]) =>
    clause.field === field && !clause.narrowed && clause.fields === undefined);
  return { ...selection, clauses: new Map(matching) };
}

export function seriesSelection(field: string, selection?: RenderSelection) {
  const qualified = forField(selection, field);
  const set = qualified && selfSelectedSet(qualified);
  const own = qualified?.selfClauseId == null ? undefined : qualified.clauses.get(qualified.selfClauseId);
  const bright = qualified && brightPredicate(qualified);
  return {
    appearance(value: SeriesValue) {
      const member = set?.values.includes(value) === true;
      const kept = !(own && set?.values.length) || (set.exclude ? !member : member);
      return {
        selected: member && !set?.exclude, excluded: member && set?.exclude === true,
        dim: !kept || bright?.({ [field]: value }) === false
      };
    },
    pick(value: SeriesValue) {
      return pointEmission(field, own?.kind === 'point' && own.value === value ? null : value);
    },
  };
}
