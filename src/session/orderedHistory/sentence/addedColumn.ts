/**
 * AN ADDED COLUMN, IN PLAIN WORDS — the act that lands a computed column, said
 * by the column it adds and by what its record holds about how it was made.
 *
 * An `__analysis__` commit carries the act (`{ id, table, def? }`, `../../namespaces.ts`
 * · `AnalysisAct`). When `def` is the declaration of ONE named column, the
 * words say it:
 *
 * | declaration | words |
 * |---|---|
 * | `formula` | `added column per1000 = cases / population * 1000` (its text) |
 * | `derive` | `added column rate from cases, population` (the columns its tree reads) |
 * | `keyedColumn` | `added column score` (its values came from the host) |
 *
 * and a `receipt` on a `derive` or `keyedColumn` declaration follows as
 * ` (its receipt: formula = zscore, parameters = {window = 7})`. A receipt is
 * inert to the library (`../../../def/receipt.ts`): its names and values are
 * said as they are, never interpreted. The caller hands the bounded strategy
 * (`./text.ts` · `bounded`), so every piece of text here is cut at 60
 * characters on the chip and in the sentence alike. Every list in it is cut by the one list
 * rule, and a part nested past {@link OPENED} levels says only how much it holds.
 *
 * A declaration that lands other names says them by the names ledger's own
 * rule (`../../names/rule.ts` · `namesDeclaredBy`, the names a declaration
 * says its act will land): a clustering's `outColumn` reads `added column
 * cluster`, a layout's `xColumn`/`yColumn` `added columns px, py`, a rollup's
 * measures `added column loans`, an aggregate's table `added table counts`
 * ({@link declaredNamesWords}).
 *
 * A record that holds no such declaration (a module, a raw def, a group-by,
 * a declaration that names nothing it lands) is `undefined`: the caller says
 * which analysis, by its id, as before. A record that holds less says less,
 * never more.
 */
import { readsOf } from '../../../derive/analysis.js';
import type { BuiltinAnalysisDecl } from '../../../def/builtinAnalyses.js';
import { namesDeclaredBy } from '../../names/rule.js';
import { listed } from '../../../prose/listed.js';
import type { Text } from './commitWords.js';
import { scalarWords, textWords } from './scalar.js';

/** How many levels of a receipt are opened; a list or record nested deeper says how much it holds. */
const OPENED = 2;

const NOT_SAID = 'a value these words cannot say';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => value !== null && typeof value === 'object' && !Array.isArray(value);
const counted = (n: number, one: string): string => `${String(n)} ${one}${n === 1 ? '' : 's'}`;

/** One value of a receipt, at `depth` (a top-level value is at depth 1). */
function receiptValue(value: unknown, depth: number, text: Text, shown: unknown): string {
  if (Array.isArray(value)) {
    if (depth > OPENED) return `a list of ${counted(value.length, 'value')}`;
    return `[${listed(value.map((item) => receiptValue(item, depth + 1, text, shown)), ', ', shown)}]`;
  }
  if (isRecord(value)) {
    if (depth > OPENED) return `a record of ${counted(Object.keys(value).length, 'name')}`;
    return `{${entries(value, depth + 1, text, shown)}}`;
  }
  return scalarWords(value, text) ?? NOT_SAID;
}

function entries(record: Readonly<Record<string, unknown>>, depth: number, text: Text, shown: unknown): string {
  return listed(Object.entries(record).map(([name, value]) => `${textWords(name, text)} = ${receiptValue(value, depth, text, shown)}`), ', ', shown);
}

/** ` (its receipt: …)` for a declaration that carries one, or `''`. */
function receiptWords(def: Readonly<Record<string, unknown>>, text: Text, shown: unknown): string {
  if (!Object.hasOwn(def, 'receipt')) return '';
  const receipt = def.receipt;
  if (!isRecord(receipt)) return ` (its receipt: ${NOT_SAID})`;
  return Object.keys(receipt).length === 0 ? ' (its receipt is empty)' : ` (its receipt: ${entries(receipt, 1, text, shown)})`;
}

/** The words of an analysis act that lands one named column, or `undefined` when its record does not say one. */
export function addedColumnWords(value: unknown, text: Text, shown: unknown): string | undefined {
  const def = isRecord(value) ? value.def : undefined;
  if (!isRecord(def) || typeof def.name !== 'string') return undefined;
  const added = `added column ${textWords(def.name, text)}`;
  switch (def.builtin) {
    case 'formula':
      return typeof def.expression === 'string' && def.expression !== '' ? `${added} = ${textWords(def.expression, text)}` : added;
    case 'derive': {
      const reads = readsOf(isRecord(def.column) ? def.column.expr : undefined, []);
      return `${added}${reads.length === 0 ? '' : ` from ${listed(reads.map((read) => textWords(read, text)), ', ', shown)}`}${receiptWords(def, text, shown)}`;
    }
    case 'keyedColumn':
      return `${added}${receiptWords(def, text, shown)}`;
    default:
      return undefined;
  }
}

/**
 * The words of an analysis act by the names its declaration says it lands
 * (`namesDeclaredBy`, the rule the names ledger holds a name by): its columns
 * (`added column cluster`, `added columns px, py`, cut by the one list rule)
 * and its table (`added table counts`). `undefined` when the record carries no
 * builtin declaration or one that names nothing it lands as text.
 */
export function declaredNamesWords(value: unknown, text: Text, shown: unknown): string | undefined {
  const def = isRecord(value) ? value.def : undefined;
  if (!isRecord(def) || typeof def.builtin !== 'string') return undefined;
  // a record read as JSON: a rollup's names stand in its measures, so a record without a list of them names nothing
  if (def.builtin === 'rollup' && !(Array.isArray(def.measures) && def.measures.every(isRecord))) return undefined;
  // a record read as JSON: only a name that is text, and not empty, is said
  const names = namesDeclaredBy(def as unknown as BuiltinAnalysisDecl).filter((declared) => typeof declared.name === 'string' && declared.name !== '');
  const said = (kind: 'column' | 'table'): string | undefined => {
    // a name the record gives twice (a layout whose two columns are one) is one name it lands, said once
    const of = [...new Set(names.filter((declared) => declared.kind === kind).map((declared) => declared.name))].map((name) => textWords(name, text));
    return of.length === 0 ? undefined : `added ${kind}${of.length === 1 ? '' : 's'} ${listed(of, ', ', shown)}`;
  };
  const parts = [said('column'), said('table')].filter((part) => part !== undefined);
  return parts.length === 0 ? undefined : parts.join(' and ');
}
