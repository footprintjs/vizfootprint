import { frozenCopy } from '../../../detach/index.js';
import type { BuiltinAnalysisContext } from '../context.js';
import { ask } from './ask.js';
import type { CalculationKind } from './contract.js';
import { settledBy } from './settledBy.js';

type PartName = keyof CalculationKind;
/** Every part of a kind, each of them asked for: one that is added to a kind later does not compile until it is here too. */
type Parts = { readonly [P in PartName]: CalculationKind[P] | undefined };

/**
 * A KIND THAT A PAGE BROUGHT, AS THE LIBRARY ASKS IT. What its questions are handed is not theirs: the record goes on the log as it
 * is, and the relations are the definition's. So each of them gets a copy that is frozen to the bottom, and one that would change
 * it is told so. The kinds of a dashboard are put together with this (`../kinds/registry.ts`), and nobody asks the page's own object.
 *
 * Its judge is asked apart, because it has a list to write in (`./judgeRecord.ts`).
 */
export function readOnly(kind: CalculationKind): CalculationKind {
  const { builtin, lands, takes, ownTable, keepsAbsence } = kind;
  const parts: Parts = {
    builtin,
    lands,
    takes,
    ownTable,
    keepsAbsence,
    make: (record, context) => ask(builtin, 'make', () => kind.make(frozenCopy(record), known(context))),
    reads: (record, context) => ask(builtin, 'reads', () => kind.reads(frozenCopy(record), known(context))),
    names: kind.names && ((record) => ask(builtin, 'names', () => kind.names!(frozenCopy(record)))),
    columns: kind.columns && ((record, relations) => ask(builtin, 'columns', () => kind.columns!(frozenCopy(record), frozenCopy(relations)))),
    cuts: kind.cuts && ((record) => ask(builtin, 'cuts', () => kind.cuts!(frozenCopy(record)))),
    settled: kind.settled && ((record, context) => settledBy(kind, frozenCopy(record), known(context))),
    tooLarge: kind.tooLarge && ((record, rows) => ask(builtin, 'tooLarge', () => kind.tooLarge!(frozenCopy(record), rows))),
    madeOf: kind.madeOf && ((record, say) => ask(builtin, 'madeOf', () => kind.madeOf!(frozenCopy(record), say))),
  };
  return parts as unknown as CalculationKind;
}

/** What the dashboard knows, to read only. All that is in it is frozen where it is made (`../context.ts` · `contextOf`). */
const known = (context: BuiltinAnalysisContext): BuiltinAnalysisContext => Object.freeze({ ...context });
