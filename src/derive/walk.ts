/**
 * THE WALKER — one row through one tree, and the absence law it keeps.
 *
 * ## The absence law, stated once
 *
 * **A cell is ABSENT when it is `null`, or when the state column GOVERNING
 * that column says the row is not `present`.** Two sources, not one — and the
 * second is the whole reason this law needed writing down. A row whose
 * `report_state` says `unavailable` carries `cases = 0`, and that zero is a
 * REPORTED NOTHING, not a measured zero: `cases / population` must be absent on
 * that row, never `0`. A dashboard that draws the zero is not drawing the data.
 *
 * *Governing* is the whole of the second source: silence belongs to a COLUMN,
 * not to the row (`../data/silence.ts` · `TableSilence`). A `measurements` table
 * declares one state column per measured quantity, and a row whose radius was
 * never taken still reports its mass and its period. The walker asks the port
 * per column and never per row.
 *
 * **Every op is strict: any absent input makes the result absent.** Division by
 * zero is absent, never `Infinity`. Text where a number was declared is absent.
 * Date text that is not ISO is absent. The ONLY ops that see absence are the
 * ones whose subject is absence — `isAbsent`, `coalesce`, and `if`/`case`,
 * whose absent CONDITION makes the whole thing absent because nobody knows
 * which arm this row belongs in. That is four rows of the op table, every one
 * of them saying `strict: false` in the table itself, so the exceptions are
 * data and a test can count them.
 *
 * This departs from SQL's three-valued `and`/`or` deliberately: `and(absent,
 * false)` is absent here, not `false`. One law, no exceptions per engine — an
 * engine that cannot answer this way wraps its own operator rather than lending
 * us its opinion.
 *
 * The absence law is **not a dial.** Nothing about it is configurable, and no
 * engine may hold a second opinion. The ONE thing a definition may choose is
 * per column and is not this law: `arithmetic: 'carried'` on an absence entry
 * says the states that entry declared as carrying a number are read as that
 * number. The default is `'present-only'` — exactly `present` — because a
 * global switch would silently move every total ever computed here, and a
 * dashboard that wants published estimates inside its sums must SAY so where a
 * reader can see it (`./README.md`, "A carried number is not a default").
 *
 * ## Judge first
 *
 * The walker walks a tree the judge has already accepted, and it never
 * re-checks what the judge settled — the same division of labour the shipped
 * formula keeps between `parseFormula` and `evaluateWith`. What it DOES check
 * every row is the KIND of each value it actually finds, against the same
 * `wants` data the judge read: a column declared `number` that holds text on
 * one row makes that row absent rather than a fabricated answer. Declarations
 * describe; rows are what they are.
 *
 * That check is the STRICT path's, per position ({@link compileStrict}). The four
 * that see absence get their arms unevaluated, and an arm wanting `same` has
 * nothing to be compared against — `coalesce(cases, 0)` on a row where `cases`
 * holds text answers with the text, not the fallback, and `if`/`case` check
 * only their CONDITION (in the op table, where the fold is). What one row
 * cannot be told is which type its declaration agreed on; only the judge knows
 * that, and it is not threaded here. A caller that must have the judged type
 * hold in the bytes checks at the column door, where the values are written
 * with it.
 *
 * ## The one thing a row cannot answer
 *
 * A REDUCER node asks what a whole group came to, and no row knows that. It is
 * answered from beside the walk ({@link GroupAnswer}, filled in by
 * {@link ./groups.ts}) — which is what lets `cases / sum(cases)` be ONE tree
 * with one meaning, walked here, rather than two computations that agree until
 * somebody edits one of them. A reducer's SKIP rule lives there too, because it
 * is about rows and this file is about one row.
 *
 * ## Planned once per tree
 *
 * The tree is COMPILED before the first row ({@link compile}): the op behind
 * each name, what each strict position wants, which positions must agree, and
 * the thunks a lazy op hands its fold are all properties of the tree, and are
 * decided once. A row pays the reads and the ops. `bench/derive` is the
 * measurement that earned this — the six-op tree at 1,000,000 rows went from
 * 284 ms to 115 ms — and `../derive/README.md` quotes it.
 *
 * The first customers are the column verb's per-row evaluation and the
 * conformance fixture; a columnar engine walks the same tree through the same
 * {@link CellReader}, which is why the reader is a parameter and not a row.
 */

export { PRESENT, holderOf } from './evaluation/guards.js';
export type { GroupAnswer, Holds } from './evaluation/guards.js';
export { compile, evaluate } from './evaluation/compile.js';
export type { Compiled } from './evaluation/compile.js';
export { readerOver, readerFor, evaluateRow } from './evaluation/reader.js';
