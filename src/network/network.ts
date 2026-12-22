/**
 * ROWS TO ONE NETWORK: a node table and an edge table, read once. After this
 * reader nothing compares two keys again: an edge holds the positions of its
 * two nodes. When two keys are the same node is `./ties.ts`'s rule, and this
 * file only asks it. What is left out is counted, and what cannot be read
 * honestly is refused in a sentence. The rules are in `./README.md`.
 */
import { gotWhat, isPlainDate } from '../data/plainValue.js';
import { dateTimeOf } from '../data/rangeEnd.js';
import { cellOf, hasCell } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';
import { oneNodePerDate, tiesOf } from './ties.js';

/** One node: its own key cell, and which row of the node table it is (counted from 0). */
export interface NodeEntry {
  readonly key: unknown;
  readonly row: number;
}

/** One edge: which row of the edge table it is, and its two ends as positions in `nodes`. */
export interface EdgeEntry {
  /** Its own key cell. Absent when no key column was named, or its cell is empty. */
  readonly key?: unknown;
  readonly row: number;
  readonly source: number;
  readonly target: number;
}

/** Experimental. A network as plain data. `source` and `target` point a way only when `directed` is true. */
export interface Network {
  readonly directed: boolean;
  readonly nodes: readonly NodeEntry[];
  readonly edges: readonly EdgeEntry[];
  /** The rows left out, counted by reason. */
  readonly omitted: {
    readonly nodesWithoutKey: number;
    /** An end cell is empty. */
    readonly edgesWithoutEnd: number;
    /** Both ends are filled, and one of them is not a node of the table. */
    readonly edgesWithoutNode: number;
  };
  /** Present when an edge names a node by a key of another type: the sentence that says so. */
  readonly typesDiffer?: string;
}

/** Experimental. The columns a network is read from. */
export interface NetworkColumns {
  readonly key: string;
  readonly source: string;
  readonly target: string;
  /** The edge table's own key, when it has one. */
  readonly edgeKey?: string;
}

/** The names both tables are read under: one reader for a node key and for an edge's end. */
const ENDS: readonly [string, string] = ['a', 'b'];

/** An object that is not a plain date: two equal ones are still two values, so no edge could ever reach it. */
export const isNoKey = (key: unknown): boolean => typeof key === 'object' && !isPlainDate(key);

/** A key as a sentence names it, with its type: `the text "1"`, `the number 1`. What is no key has words too. */
export function said(key: unknown): string {
  if (typeof key === 'string') return `the text ${JSON.stringify(key)}`;
  if (key === null || key === undefined) return 'an empty value';
  if (typeof key !== 'object') return `the ${typeof key} ${String(key)}`;
  if (!isPlainDate(key)) return gotWhat(key);
  return dateTimeOf(key) === null ? 'an invalid date' : `the date ${key.toISOString()}`;
}

/** What two keys share when only their type tells them apart: `1` and `"1"`, or a date and the text that names its moment. */
export const spelling = (key: unknown): unknown => dateTimeOf(key) ?? String(key);

export const refuseObject = (column: string, key: unknown, what = 'key'): string =>
  `column "${column}" holds ${gotWhat(key)}, and a ${what} is a text, a number, true or false, or a date; name a column that holds one of those`;

/** The sentence for a column no row has, or nothing. A table with no rows has nothing to say. */
export function absentColumn(rows: readonly Row[], what: string, column: string): string | undefined {
  if (rows.length === 0 || rows.some((row) => hasCell(row, column))) return undefined;
  return `no ${what} row has a column "${column}"; the first row has ${Object.keys(rows[0]!).join(', ')}`;
}

/** The keys of one column, met one by one: which entry holds a key, and the sentence for a key that cannot be one. */
function keyColumn(column: string, what: 'node' | 'edge') {
  const spelt = new Map<unknown, unknown>();
  const at = new Map<unknown, number>();
  /** The key `key` is mistaken for: one spelling, another type. */
  const lookalike = (key: unknown): unknown => {
    const other = spelt.get(spelling(key));
    return other !== undefined && typeof other !== typeof key ? other : undefined;
  };
  function add(key: unknown, entry: number): string | undefined {
    if (isNoKey(key)) return refuseObject(column, key);
    if (at.has(key)) return `two ${what} rows hold ${said(key)} in column "${column}", and a key names one ${what}; keep one row for each key`;
    const other = lookalike(key);
    if (other !== undefined) return `column "${column}" holds both ${said(other)} and ${said(key)}, two spellings of one key; make every cell of the column one type`;
    spelt.set(spelling(key), key);
    at.set(key, entry);
    return undefined;
  }
  return { at, lookalike, add };
}

/**
 * Experimental. Read a node table and an edge table as one network, or say why not.
 *
 * ```ts
 * const items = [{ id: 'flour' }, { id: 'bread' }];
 * networkOf(items, [{ from: 'flour', to: 'bread' }], { key: 'id', source: 'from', target: 'to' }, { directed: true });
 * // → { directed: true, nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }], edges: [{ row: 0, source: 0, target: 1 }], omitted: { … } }
 * ```
 */
export function networkOf(nodeRows: readonly Row[], edgeRows: readonly Row[], columns: NetworkColumns, { directed = false }: { readonly directed?: boolean } = {}): Network | { readonly rejected: string } {
  const absent = absentColumn(nodeRows, 'node', columns.key) ?? absentColumn(edgeRows, 'edge', columns.source) ?? absentColumn(edgeRows, 'edge', columns.target)
    ?? (columns.edgeKey === undefined ? undefined : absentColumn(edgeRows, 'edge', columns.edgeKey));
  if (absent !== undefined) return { rejected: absent };

  // a node row is read as an edge from its key to itself, so the reader of an end reads every key, and a date is one object in both tables
  const keyIn = (column: string) => (row: Row) => ({ a: cellOf(row, column), b: cellOf(row, column) });
  const endsOf = (row: Row) => ({ a: cellOf(row, columns.source), b: cellOf(row, columns.target) });
  const { rows } = oneNodePerDate([
    ...nodeRows.map(keyIn(columns.key)), ...edgeRows.map(endsOf), ...(columns.edgeKey === undefined ? [] : edgeRows.map(keyIn(columns.edgeKey))),
  ], ENDS);
  const read = (at: number) => rows[at] && tiesOf([rows[at]], ENDS)[0];

  const nodes: NodeEntry[] = [];
  const { at, lookalike, add } = keyColumn(columns.key, 'node');
  for (let row = 0; row < nodeRows.length; row += 1) {
    const tie = read(row);
    if (tie === undefined) continue;
    const rejected = add(tie[0], nodes.length);
    if (rejected !== undefined) return { rejected };
    nodes.push({ key: tie[0], row });
  }

  const edges: EdgeEntry[] = [];
  let [edgesWithoutEnd, edgesWithoutNode, mistaken] = [0, 0, 0];
  let example = '';
  const edgeKeys = keyColumn(String(columns.edgeKey), 'edge');
  for (let row = 0; row < edgeRows.length; row += 1) {
    const own = read(nodeRows.length + edgeRows.length + row);
    const rejected = own && edgeKeys.add(own[0], row);
    if (rejected !== undefined) return { rejected };
    const tie = read(nodeRows.length + row);
    if (tie === undefined) {
      edgesWithoutEnd += 1;
      continue;
    }
    const noKey = tie.findIndex(isNoKey);
    if (noKey >= 0) return { rejected: refuseObject(noKey === 0 ? columns.source : columns.target, tie[noKey]) };
    const [source, target] = [at.get(tie[0]), at.get(tie[1])];
    if (source !== undefined && target !== undefined) {
      edges.push({ row, source, target, ...(own && { key: own[0] }) });
      continue;
    }
    edgesWithoutNode += 1;
    const end = tie.find((key) => !at.has(key) && lookalike(key) !== undefined);
    if (end === undefined) continue;
    mistaken += 1;
    example ||= `an edge holds ${said(end)} and the node ${said(lookalike(end))}`;
  }

  return {
    directed,
    nodes,
    edges,
    omitted: { nodesWithoutKey: nodeRows.length - nodes.length, edgesWithoutEnd, edgesWithoutNode },
    ...(mistaken > 0 && { typesDiffer: `${mistaken} ${mistaken === 1 ? 'edge names' : 'edges name'} a node by a key of another type (${example}); make the columns one type` }),
  };
}
