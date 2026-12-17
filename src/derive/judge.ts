/**
 * THE JUDGE — is this declaration a column, and what type is it?
 *
 * A derived column is judged ONCE, at declaration, against the table it will
 * read, with nothing moved: an op the grammar does not have, an op given the
 * wrong number of arguments, an op given the wrong KIND of argument, a column
 * the table does not hold — each of them a sentence that quotes the offending
 * value and says what is known, and none of them a column of silences somebody
 * has to explain later.
 *
 * The law it follows is the session's own first law: **judge before anything
 * moves.** The formula door already keeps it (`../analysis/formula.ts`), and
 * this is the same door widened to a tree — one sentence, never a throw, never
 * a half-judged answer.
 *
 * The second thing it answers is the type, and that is not a by-product. The
 * type of a derived column is COMPUTED from the op table at declaration; it is
 * never tallied from the values afterwards. So a column that is absent on every
 * row still knows it is a number, and a column whose bytes are ISO strings
 * still knows it is a date.
 *
 * ```ts
 * judgeExpr({ op: 'div', args: [{ col: 'cases' }, { col: 'population' }] }, 'cells', columns);
 * // { ok: true, type: 'number', reads: ['cases', 'population'], expr: … }
 *
 * judgeExpr({ op: 'div', args: [{ col: 'cases' }, { col: 'region' }] }, 'cells', columns);
 * // { ok: false, problem: 'argument 2 of the op "div" must be a number, and the column "region" is a string' }
 * ```
 *
 * The first customers are the column verb's declaration door, the sheet's
 * add-a-column panel and the aggregate act (`./aggregate.ts`), which judges its
 * measures and its filter through the same door; the walker never re-checks
 * what the judge settled.
 */

export { MAX_TREE_DEPTH, MAX_TREE_NODES, ORDERED, columnsHave } from './validation/ground.js';
export { yieldOf } from './validation/operation.js';
export { judgeExpr, judgeGroupFilter, judgeDerivedColumn } from './validation/column.js';
