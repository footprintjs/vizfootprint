// Implementation and design notes in operations/README.md.
export { CALENDARS } from './dates.js';
export { DATE_UNITS } from './dates.js';
export type { OpCategory, ArgWant, YieldRule, Fold, Arm, LazyFold, Tally, Reduce, Op } from './operations/contract.js';
export { CAST_TARGETS, OP_NAMES, REDUCER_OPS, opOf } from './operations/catalog.js';
export type { OpName } from './operations/catalog.js';
export { wantAt, RESERVED_OPS } from './operations/arguments.js';
