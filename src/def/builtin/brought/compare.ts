import type { AnalysisDef, AnalysisOutput, TableOutput } from '../../../analysis/types.js';
import type { RelationEdge } from '../../types.js';
import { columnsLandedAs, columnsOfCut, tableFixedBy } from '../columns.js';
import type { ColumnsRead } from '../kind.js';
import type { CalculationKind, CalculationRecord } from './contract.js';

/** WHERE A KIND AND ITS CALCULATION DIFFER, as a sentence that says both sides, or `undefined` where they agree. When it is asked: `./agreement.ts`. */

/** What a kind says of one record on one dashboard. */
export interface Said {
  readonly kind: CalculationKind;
  readonly record: CalculationRecord;
  readonly relations: readonly RelationEdge[];
  readonly reads: ColumnsRead;
}

/** Before anything runs: the channel, what the calculation declares that it reads, and the names that are held for the record. */
export function declaredOtherwise(said: Said, def: Pick<AnalysisDef<never, AnalysisOutput>, 'produces' | 'inputs' | 'reads'>): string | undefined {
  const { kind: { lands }, reads: { own, beside } } = said;
  if (def.produces !== lands) return `it says that it lands ${lands}, and the calculation produces ${def.produces}`;
  return namesOtherwise('reads', own, 'the calculation declares', def.inputs.map(({ column }) => column))
    ?? namesOtherwise('reads beside its own table', beside === undefined ? [] : [beside.table], 'the calculation reads', def.reads ?? [])
    ?? heldOtherwise(said);
}

/** The names that are held for a record have to land, and be all that lands where the kind says so: another name could go to somebody else meanwhile. */
function heldOtherwise({ kind, record, relations }: Said): string | undefined {
  if (kind.lands !== 'columns') return undefined;
  const { columns: named, all } = kind.names(record);
  const lands = columnsLandedAs(kind, record, relations);
  const agrees = all ? sameNames(named, lands) : named.every((name) => lands.includes(name));
  return agrees ? undefined : `it says that a record names ${all ? 'all of its columns, ' : ''}${listed(named)}, and that it lands ${listed(lands)}`;
}

/** After a run: the channel, and the columns or the table that came out. */
export function answeredOtherwise(said: Said, output: AnalysisOutput): string | undefined {
  const { kind, record, relations } = said;
  if (output.as !== kind.lands) return `it says that it lands ${kind.lands}, and the answer is ${output.as}`;
  if (output.as === 'table') return cutOtherwise(said, output);
  if (output.as !== 'columns') return undefined;
  return namesOtherwise('lands columns on', [tableFixedBy(record, kind) ?? 'data'], 'the answer has them for', [output.table])
    ?? namesOtherwise('lands', columnsLandedAs(kind, record, relations), 'the answer has', Object.keys(output.columns));
}

/** A table has the columns of its rows, so each row is asked for them, and the schema for a table without rows. */
function cutOtherwise({ kind, record }: Said, { name, schema, rows }: TableOutput): string | undefined {
  const cut = kind.cuts?.(record);
  if (cut === undefined) return undefined;
  const columns = columnsOfCut(cut);
  const odd = rows.find((row) => !sameNames(columns, Object.keys(row)));
  return namesOtherwise('cuts the table', [cut.name], 'the answer has', [name])
    ?? namesOtherwise('cuts a table of', columns, 'the schema of the answer has', Object.keys(schema))
    ?? (odd === undefined ? undefined : namesOtherwise('cuts a table of', columns, 'a row of the answer has', Object.keys(odd)));
}

function namesOtherwise(does: string, says: readonly string[], other: string, found: readonly string[]): string | undefined {
  return sameNames(says, found) ? undefined : `it says that it ${does} ${listed(says)}, and ${other} ${listed(found)}`;
}

function sameNames(one: readonly string[], other: readonly string[]): boolean {
  const [some, others] = [new Set(one), new Set(other)];
  return some.size === others.size && [...some].every((name) => others.has(name));
}

const listed = (names: readonly string[]): string => (names.length === 0 ? 'nothing' : names.map((name) => `"${name}"`).join(', '));
