/**
 * DERIVE — the closed grammar of a derived column.
 *
 * A declaration ({@link ./types.ts}), an op table ({@link ./ops.ts}) over a
 * calendar ({@link ./dates.ts}), a judge ({@link ./judge.ts}), a walker over
 * one row ({@link ./walk.ts}). Read {@link ./README.md} first: it carries the
 * laws with an example each. The acts that land a column or a table with it
 * bring the engine, so they are with the calculations
 * ({@link ../calculations/derived/README.md}).
 *
 * This barrel gathers the folder for its tests. A file that ships takes what it
 * needs from the file that has it: `../def/index.ts` hands out `OPS_VERSION` and
 * the declaration types at `vizfootprint/def`. Those names are PUBLIC, and
 * renaming one is a breaking change. The grammar RUNS as one act, never op by
 * op; what leaves as names is only what a def author must be able to write down.
 */

export type { Calendar, Cell, CellReader, ColExpr, DeriveJudgement, DeriveKind, DeriveType, DerivedColumnDecl, Expr, ExprJudgement, LitExpr, Literal, Measure, OpExpr, Over } from './types.js';
export { OPS_VERSION } from './types.js';

export type { ArgWant, Arm, Fold, LazyFold, Op, OpCategory, OpName, Reduce, Tally, YieldRule } from './ops.js';
export { CALENDARS, CAST_TARGETS, DATE_UNITS, OP_NAMES, opOf, REDUCER_OPS, RESERVED_OPS, wantAt } from './ops.js';

export type { DateUnit } from './dates.js';
export { addOf, daysInMonth, dayOf, diffOf, epochDayOf, isoOf, isoOfMoment, partsOf, truncOf, weekdayOf, weekOf, weekStartOf } from './dates.js';

export { judgeDerivedColumn, judgeExpr, MAX_TREE_DEPTH, MAX_TREE_NODES } from './judge.js';
export { resultTypeOf } from './resultType.js';

export type { Compiled, GroupAnswer } from './walk.js';
// `evaluateRow` and `readerFor` keep the absence law's SECOND half — the state column GOVERNING each
// column, read through the port (`../data/silence.ts` · `TableSilence`, since silence belongs to a
// column); `evaluate` keeps only the law the reader it was handed already keeps. `compile` is the
// plan both doors are thin over: one closure tree per tree, made before the first row.
export { compile, evaluate, evaluateRow, PRESENT, readerFor } from './walk.js';

// Values a host computed, one for each key: what a pair may hold, and the pairs' judge.
export type { KeyedKey, KeyedPair, KeyedValue } from './keyedValues.js';
export { judgeKeyedValues } from './keyedValues.js';
