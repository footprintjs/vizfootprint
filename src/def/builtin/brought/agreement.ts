import type { AnalysisModule, AnalysisOutput, RelatedRows } from '../../../analysis/types.js';
import { withColumns } from '../../../data/rowRecord.js';
import type { Row } from '../../../data/types.js';
import type { BuiltinAnalysisContext } from '../context.js';
import type { ColumnsRead } from '../kind.js';
import { answeredOtherwise, declaredOtherwise, type Said } from './compare.js';
import type { CalculationKind, CalculationRecord } from './contract.js';

type Made = AnalysisModule<any, AnalysisOutput>; // eslint-disable-line @typescript-eslint/no-explicit-any -- each kind has rows of its own type

/**
 * WHAT A KIND SAYS AND WHAT IT MAKES MUST AGREE. The library goes by what a kind says wherever nothing runs: it holds a column's
 * name for a record, reads a saved session, knows what is missing after a replay. If the calculation then did something else,
 * those answers would be wrong and nobody would see it. The kinds of the library are held together by a test (`../columns.test.ts`).
 * One that a page brought is held here:
 *
 * - its declaration is compared when it is made, and its answer after each run (`./compare.ts`);
 * - it is handed copies of its rows with the columns that it says it reads and no others, so it cannot go by one that it did not name.
 */

/** The calculation that a kind makes of a record, or the sentence that says where the two differ. */
export function madeBy(kind: CalculationKind, record: CalculationRecord, context: BuiltinAnalysisContext): Made | { readonly problem: string } {
  const made = kind.make(record, context) as Partial<Made> | undefined;
  if (typeof made?.run !== 'function' || made.def === undefined) return { problem: `the kind "${kind.builtin}" made no calculation: \`make\` must hand out what \`defineAnalysis\` returns` };
  const said: Said = { kind, record, relations: context.relations ?? [], reads: kind.reads(record, context) };
  const problem = declaredOtherwise(said, made.def);
  if (problem !== undefined) return { problem: `the kind "${kind.builtin}" and the calculation it made do not agree: ${problem}` };
  return held(made as Made, said);
}

/** The same calculation, over what it says it reads. An answer that is another than its kind says is refused before anything of it lands. */
function held(made: Made, said: Said): Made {
  const { own, beside } = said.reads;
  return {
    id: made.id,
    kind: made.kind,
    def: made.def,
    async run(input: readonly Row[], { related = {}, ...options } = {}) {
      const run = await made.run(withColumns(input, own), { ...options, related: onlyThose(related, beside) });
      const problem = run.result.ok ? answeredOtherwise(said, run.result.output) : undefined;
      if (problem !== undefined) throw new Error(`vizfootprint: the calculation "${made.id}" and its kind do not agree: ${problem}. Nothing landed`);
      return run;
    },
  };
}

/** The rows of the table beside its own, where it was handed them. */
function onlyThose(related: RelatedRows, beside: ColumnsRead['beside']): RelatedRows {
  const rows = beside === undefined ? undefined : related[beside.table];
  return rows === undefined ? related : { ...related, [beside!.table]: withColumns(rows, beside!.columns) };
}
