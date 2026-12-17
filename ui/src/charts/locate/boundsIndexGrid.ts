import { createBoundsCandidates } from 'vizfootprint/interaction';
import type { SvgBox } from './answer.js';

export interface Bounded<T> {
  readonly mark: T;
  readonly bounds: SvgBox;
}

// The chart owns its shape predicate and paint order. Core owns the cells.
export function gridFor<T>(entries: readonly Bounded<T>[]) {
  return createBoundsCandidates(entries);
}
