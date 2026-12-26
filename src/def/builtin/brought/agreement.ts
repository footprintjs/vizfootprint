import type { AnalysisModule, AnalysisOutput, RelatedRows } from '../../../analysis/types.js';
import { withColumns } from '../../../data/rowRecord.js';
import type { Row } from '../../../data/types.js';
import { tableFixedBy } from '../columns.js';
import type { BuiltinAnalysisContext } from '../context.js';
import type { ColumnsRead } from '../kind.js';
import type { CalculationKind, CalculationRecord } from './contract.js';

type Made = AnalysisModule<any, AnalysisOutput>; // eslint-disable-line @typescript-eslint/no-explicit-any -- each kind has rows of its own type

/**
 * WHAT A KIND SAYS AND WHAT IT MAKES MUST AGREE. The library goes by what a kind says wherever nothing runs: it holds a column's
 * name for a record, reads a saved session, knows what is missing after a replay. If the calculation then did something else,
 * those answers would be wrong and nobody would see it. The kinds of the library are held together by a test (`../columns.test.ts`).
 * One that a page brought is held here:
 *
 * - its declaration is compared when it is made, and its answer after each run;
 * - it is handed copies of its rows with the columns that it says it reads and no others, so it cannot go by one that it did not name.
 */

/** The calculation that a kind makes of a record, or the sentence that says where the two differ. */
export function madeBy(kind: CalculationKind, record: CalculationRecord, context: BuiltinAnalysisContext): Made | { readonly problem: string } {
  const made = kind.make(record, context) as Partial<Made> | undefined;
  if (typeof made?.run !== 'function' || made.def === undefined) return { problem: `the kind "${kind.builtin}" made no calculation: \`make\` must hand out what \`defineAnalysis\` returns` };
  const reads = kind.reads(record, context);
  const problem = declaredOtherwise(kind, reads, made as Made);
  if (problem !== undefined) return { problem: `the kind "${kind.builtin}" and the calculation it made do not agree: ${problem}` };
  return held(made as Made, reads, (output) => answeredOtherwise(kind, record, context, output));
}

function declaredOtherwise({ lands }: CalculationKind, { own, beside }: ColumnsRead, { def }: Made): string | undefined {
  if (def.produces !== lands) return `it says that it lands ${lands}, and the calculation produces ${def.produces}`;
  return namesOtherwise('reads', own, 'the calculation declares', def.inputs.map(({ column }) => column))
    ?? namesOtherwise('reads beside its own table', beside === undefined ? [] : [beside.table], 'the calculation reads', def.reads ?? []);
}

/** The same calculation, over what it says it reads. An answer that is another than its kind says is refused before anything of it lands. */
function held(made: Made, { own, beside }: ColumnsRead, otherwise: (output: AnalysisOutput) => string | undefined): Made {
  return {
    id: made.id,
    kind: made.kind,
    def: made.def,
    async run(input: readonly Row[], { related = {}, ...options } = {}) {
      const run = await made.run(withColumns(input, own), { ...options, related: onlyThose(related, beside) });
      const problem = run.result.ok ? otherwise(run.result.output) : undefined;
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

function answeredOtherwise(kind: CalculationKind, record: CalculationRecord, { relations = [] }: BuiltinAnalysisContext, output: AnalysisOutput): string | undefined {
  if (output.as !== kind.lands) return `it says that it lands ${kind.lands}, and the answer is ${output.as}`;
  if (output.as === 'columns' && kind.lands === 'columns') {
    return namesOtherwise('lands columns on', [tableFixedBy(record, kind) ?? 'data'], 'the answer has them for', [output.table])
      ?? namesOtherwise('lands', kind.columns?.(record, relations) ?? kind.names(record).columns, 'the answer has', Object.keys(output.columns));
  }
  if (output.as === 'table' && kind.cuts !== undefined) return namesOtherwise('cuts the table', [kind.cuts(record).name], 'the answer has', [output.name]);
  return undefined;
}

function namesOtherwise(does: string, says: readonly string[], other: string, found: readonly string[]): string | undefined {
  return sameNames(says, found) ? undefined : `it says that it ${does} ${said(says)}, and ${other} ${said(found)}`;
}

function sameNames(one: readonly string[], other: readonly string[]): boolean {
  const [some, others] = [new Set(one), new Set(other)];
  return some.size === others.size && [...some].every((name) => others.has(name));
}

const said = (names: readonly string[]): string => (names.length === 0 ? 'nothing' : names.map((name) => `"${name}"`).join(', '));
