// Implementation and design notes in rangeEnd/README.md.
export { type ReadEnd, isExclusiveEnd, readEnd, holdsExclusiveEnd, endIssue, endFault, sameRange } from './rangeEnd/markers.js';
export {
  type ComparedEnd, type EndNames, CELL_SIDE, instantOfValue, momentOf, dateTimeOf, asSaved, momentOrder,
  textOrder, type StoredRange, readStoredRange, lowAboveHigh, storedRangeIssue,
  newRangeIssue,
} from './rangeEnd/comparison.js';
export { type RangeCopy, copyRange, judgeNewRange, type CellCopy, copyCellValues } from './rangeEnd/copy.js';
export { DAY_START, saysItsMoment } from './rangeEnd/time.js';
