// Implementation and design notes in selection/README.md.
export { clausePredicate } from './selection/clause.js';
export { emptySelection, selectionForView } from './selection/view.js';
export { filtersHere, keepPredicate, brightPredicate, selectedElsewhere, navigateDomain } from './selection/filter.js';
export {
  selfSelectedValue,
  type SelfSelectedSet,
  selfSelectedSet,
  selfSelectedInterval,
  type SelfSelectedRange,
  selfSelectedRange,
  type SelfSelectedCell,
  selfSelectedCell,
} from './selection/self.js';
export { type SelfSelectedNeighbourhood, isWalk, selfSelectedNeighbourhood } from './selection/walk.js';
