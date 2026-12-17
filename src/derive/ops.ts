/**
 * THE OP TABLE — every op this grammar has, as one row each.
 *
 * A row carries six things, and it carries them as DATA so that no two readers
 * of an op can ever disagree about it:
 *
 *   1. **the arity in numbers** (`least`, `most`, `odd`) — what the judge checks
 *   2. **the arity in words** (`takes`) — what a refusal says, so neither has to
 *      be derived from the other (the shipped formula table's own law, and the
 *      reason its sentences read like sentences)
 *   3. **what kind of argument goes where** (`wants`, `repeat`) — read by the
 *      judge at declaration AND by the walker at every row, for every STRICT
 *      position and for the conditions of `if`/`case`, so the check a person
 *      was refused by is the check the data is held to. A lazy row's value
 *      arms are the exception, and {@link LazyFold} says why.
 *   4. **the result-type rule** (`yields`) — which is what makes a derived
 *      column's type COMPUTED at declaration rather than tallied from values
 *      afterwards, so a column of nothing but absences still knows what it is
 *   5. **the fold owner** (`of`) — the per-row step, and the only code in the
 *      library that knows what `mod` means
 *   6. **the words owner** (`words`) — the why-sentence fragment, so the
 *      sentence cannot drift from what ran
 *
 * The law: **the table is the vocabulary, and there is nothing beside it.** No
 * expression string, no function, no raw SQL or JS. Every tool that admits an
 * escape hatch admits that provenance dies at the escape hatch; this one has
 * none, and a name that is not a row here is refused with a sentence.
 *
 * ## Pinned semantics — the answers, not the engine's answers
 *
 * Named beside their rows below, because an op whose answer moves with the
 * engine is not one answer:
 *
 *   - `round` goes half AWAY FROM ZERO (`0.5` → `1`, `-0.5` → `-1`). DuckDB's
 *     half-to-even is a different answer and must be wrapped, never inherited.
 *   - `mod`'s sign follows the DIVIDEND (`-7 mod 3` → `-1`) — SQL's and
 *     JavaScript's `%`. Excel and Sheets `MOD` follow the DIVISOR and answer
 *     `2` there.
 *   - `div` is always float — `7 / 2` is `3.5`, never `3`. (Postgres's own
 *     `div(y, x)` and MySQL's `DIV` are integer division; this is `/`.)
 *   - strings compare by CODE UNIT. No collation, no locale; `lower`/`upper`
 *     are the Unicode default case mappings (never the locale-sensitive ones).
 *   - a date is an ISO string and non-ISO date text is absent ({@link ./dates.ts}).
 *   - a REDUCER skips the rows it cannot read, and an EMPTY tally answers `0`
 *     for `count` and `countDistinct` and ABSENT for the other four — the total of
 *     nothing is not zero, and neither is the average of nothing.
 *   - `min`/`max` over a group that held two KINDS answer absent: a group
 *     nobody can put in one order has no smallest, and the answer must not
 *     depend on which kind arrived first.
 *
 * Where an engine cannot match a pinned answer the op is REFUSED on that
 * engine, never approximated — a wrong number that looks right is worse than a
 * refusal that says which op and which engine.
 *
 * The first customers are {@link ./judge.ts}, {@link ./walk.ts} and
 * {@link ./words.ts} — three walks over one table.
 */

export { CALENDARS } from './dates.js';
export { DATE_UNITS } from './dates.js';
export type { OpCategory, ArgWant, YieldRule, Fold, Arm, LazyFold, Tally, Reduce, Op } from './operations/contract.js';
export { CAST_TARGETS, OP_NAMES, REDUCER_OPS, opOf } from './operations/catalog.js';
export type { OpName } from './operations/catalog.js';
export { wantAt, RESERVED_OPS } from './operations/arguments.js';
