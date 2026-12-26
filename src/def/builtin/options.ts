import { LAYOUT_ALGORITHMS } from '../../analysis/layout/contract.js';
import { isNodeSide } from '../../analysis/layout/sizes.js';
import { isJsonData } from './jsonData.js';
import type { OptionType, OptionsTaken } from './spec.js';
import { isObject } from '../record.js';
import { judgeKeyedValues } from '../../derive/keyedValues.js';
import type { Measure } from '../../derive/types.js';
import { judgeReceipt, type Receipt } from '../receipt.js';

/** The values a `columnType` option may take — the columns channel's own vocabulary, narrowed to what arithmetic produces. */
const COLUMN_TYPES = new Set(['int', 'float']);

/** The values an `algorithm` option may take — read from the layout itself, so there is one list. */
const ALGORITHMS = new Set<string>(LAYOUT_ALGORITHMS);

function holds(value: unknown, type: OptionType): boolean {
  switch (type) {
    case 'string':
      return typeof value === 'string' && value.length > 0;
    case 'count':
      return typeof value === 'number' && Number.isFinite(value) && value >= 0;
    case 'whole':
      return typeof value === 'number' && Number.isInteger(value) && value >= 1;
    case 'side':
      return isNodeSide(value);
    case 'columnType':
      return typeof value === 'string' && COLUMN_TYPES.has(value);
    case 'algorithm':
      return typeof value === 'string' && ALGORITHMS.has(value);
    case 'tree':
      // The DECLARATION's shape, and only its shape: an op the grammar does not
      // have, or one given the wrong arguments, is refused with the table in
      // hand (`../../derive/judge.ts`) — a sentence naming the column it could not
      // read is worth more than one naming a node.
      return isObject(value) && typeof value['ops'] === 'number' && typeof value['kind'] === 'string' && isObject(value['expr']);
    case 'names':
      // A LIST of column names: non-empty (an empty one asks for nothing and
      // would land nothing), every entry a real name, and no repeat — a repeated
      // name would produce the same column twice and say nothing new.
      return Array.isArray(value) && value.length > 0 && holdsNames(value);
    case 'node':
      // One node of a tree — its shape only; the judge reads it against the table.
      return isObject(value);
    case 'groupBy':
      // The group columns: distinct real names, and the EMPTY list is legal — it
      // is how a declaration says the whole table, out loud.
      return Array.isArray(value) && holdsNames(value);
    case 'measures':
      // Measures: at least one (a table of group columns alone would be the
      // different values themselves — the set-valued op held for later), each
      // `{ as, expr }` with a name and a node, and no two under one name — the
      // derived table holds one column per name.
      return Array.isArray(value) && value.length > 0 && value.every(isMeasure) && new Set(value.map((m) => (m as Measure).as)).size === value.length;
    case 'pairs':
      // The SHAPE only; the pairs are judged one by one, with the sentence naming the first problem, by {@link DEEP}.
      return Array.isArray(value) && value.length > 0;
    case 'receipt':
      // The SHAPE only; what it holds and how big it is are judged by {@link DEEP}.
      return isObject(value);
    case 'json':
      return isJsonData(value);
  }
}

/**
 * The option kinds whose value is judged past its shape, with a sentence that
 * names the first problem — run only once the shape holds, so one problem is
 * never two sentences.
 */
const DEEP: Partial<Record<OptionType, (value: unknown, where: string, problems: string[]) => void>> = {
  pairs: (value, where, problems) => {
    // run once the shape holds (a non-empty list), so the problem is always a pair's, spelled from its index
    const problem = judgeKeyedValues(value);
    if (problem !== undefined) problems.push(`${where}${problem}`);
  },
  receipt: judgeReceipt,
};

/** Distinct, non-empty column names — the shape `names` and `groupBy` share. */
function holdsNames(value: readonly unknown[]): boolean {
  return value.every((v) => typeof v === 'string' && v.length > 0) && new Set(value).size === value.length;
}

/** The shape of one measure: a non-empty name and a node. Its tree is judged at the session's door. */
function isMeasure(value: unknown): boolean {
  return isObject(value) && typeof value['as'] === 'string' && value['as'].length > 0 && isObject(value['expr']);
}

function mustBe(type: OptionType): string {
  switch (type) {
    case 'string':
      return 'must be a non-empty string';
    case 'count':
      return 'must be a non-negative finite number';
    case 'whole':
      return 'must be a whole number of at least 1';
    case 'side':
      return 'must be a number above 0';
    case 'columnType':
      return 'must be "int" or "float"';
    case 'algorithm':
      return `must name a layout algorithm — ${[...ALGORITHMS].map((a) => `"${a}"`).join(' | ')}`;
    case 'names':
      return 'must be a non-empty array of distinct, non-empty column names';
    case 'tree':
      return 'must be a derived-column declaration — { ops, kind, expr }';
    case 'node':
      return 'must be a tree — a { col }, { lit } or { op, args } node';
    case 'groupBy':
      return 'must be an array of distinct, non-empty column names — [] means the whole table';
    case 'measures':
      return 'must be a non-empty array of measures — { as, expr }, each under its own name';
    case 'pairs':
      return 'must be a non-empty list of [key, value] pairs';
    case 'receipt':
      return 'must be a record of named values (formula, parameters, digests)';
    case 'json':
      return 'must be JSON data';
  }
}

/** The options a builtin takes, listed for its refusal sentence. */
function optionNamesOf(spec: OptionsTaken): string {
  return [...Object.keys(spec.required), ...Object.keys(spec.optional)].join(', ');
}

/**
 * Every key but `builtin` and `receipt` — which is exactly the factory's own
 * options. A receipt is a fact about the RECORD (it rides the commit with it),
 * never an option of the thing the record builds.
 */
export function optionsOf<T extends { readonly builtin: string; readonly receipt?: Receipt }>(decl: T): Omit<T, 'builtin' | 'receipt'> {
  const { builtin, receipt, ...options } = decl;
  void builtin;
  void receipt;
  return options;
}

/** What a record is judged against: a kind's name, and the options that it takes. */
type Takes = { readonly builtin: string; readonly takes: OptionsTaken };

/** Judge a record against a kind of the library: the types of its options, and then what the kind says itself. One that a page brought is judged by `./brought/judgeRecord.ts`. */
export function judgeOptions(kind: Takes, decl: Record<string, unknown>, where: string, problems: string[]): void {
  judgeTypes(kind, decl, where, problems);
  kind.takes.judge?.(decl, where, problems);
}

/** Judge the options of a record by the types that its kind gives them. Total over what the record holds: it collects every problem and never throws. */
export function judgeTypes({ builtin: name, takes }: Takes, decl: Record<string, unknown>, where: string, problems: string[]): void {
  const spec: OptionsTaken = { ...takes, optional: { ...takes.optional, id: 'string' } };
  for (const key of Object.keys(decl)) {
    if (key !== 'builtin' && !Object.hasOwn(spec.required, key) && !Object.hasOwn(spec.optional, key)) {
      problems.push(`${where}.${key} is not an option of the "${name}" analysis — it takes ${optionNamesOf(spec)}`);
    }
  }
  for (const [key, type] of Object.entries(spec.required)) {
    if (!holds(decl[key], type)) problems.push(`${where}.${key} ${mustBe(type)} (the "${name}" analysis needs it)`);
    else DEEP[type]?.(decl[key], `${where}.${key}`, problems);
  }
  for (const [key, type] of Object.entries(spec.optional)) {
    if (decl[key] === undefined) continue;
    if (!holds(decl[key], type)) problems.push(`${where}.${key}, if present, ${mustBe(type)}`);
    else DEEP[type]?.(decl[key], `${where}.${key}`, problems);
  }
}
