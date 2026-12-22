/**
 * ROWS TO ONE NETWORK: a node table and an edge table, read once. After this
 * reader nothing compares two keys again: an edge holds the positions of its
 * two nodes. When two keys are the same node is `./ties.ts`'s rule, and this
 * file only asks it. What is left out is counted, and what cannot be read
 * honestly is refused in a sentence. The rules are in `./README.md`.
 */
import { cellOf, hasCell, type Row } from '../data/index.js';
import { oneNodePerDate, tiesOf } from './ties.js';

/** One node: its own key cell, and which row of the node table it is (counted from 0). */
export interface NetworkNode {
  readonly key: unknown;
  readonly row: number;
}

/** One edge: which row of the edge table it is, and its two ends as positions in `nodes`. */
export interface NetworkEdge {
  readonly row: number;
  readonly source: number;
  readonly target: number;
}

/** A network as plain data. `source` and `target` point a way only when `directed` is true. */
export interface Network {
  readonly directed: boolean;
  readonly nodes: readonly NetworkNode[];
  readonly edges: readonly NetworkEdge[];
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

/** The three columns a network is read from. */
export interface NetworkColumns {
  readonly key: string;
  readonly source: string;
  readonly target: string;
}

/** The names both tables are read under: one reader for a node key and for an edge's end. */
const ENDS: readonly [string, string] = ['a', 'b'];

/** An object that is not a date: two equal ones are still two values, so no edge could ever reach it. */
const isNoKey = (key: unknown): boolean => typeof key === 'object' && !(key instanceof Date);

/** A key as a sentence names it, with its type: `the text "1"`, `the number 1`. */
function said(key: unknown): string {
  if (typeof key === 'string') return `the text ${JSON.stringify(key)}`;
  return key instanceof Date ? `the date ${key.toISOString()}` : `the ${typeof key} ${String(key)}`;
}

const refuseObject = (column: string): string =>
  `column "${column}" holds an object, and a key is a text, a number, true or false, or a date; name a column that holds one of those`;

/** The sentence for a column no row has, or nothing. A table with no rows has nothing to say. */
function absentColumn(rows: readonly Row[], what: string, column: string): string | undefined {
  if (rows.length === 0 || rows.some((row) => hasCell(row, column))) return undefined;
  return `no ${what} row has a column "${column}"; the first row has ${Object.keys(rows[0]!).join(', ')}`;
}

/**
 * Read a node table and an edge table as one network, or say why not.
 *
 * ```ts
 * const items = [{ id: 'flour' }, { id: 'bread' }];
 * networkOf(items, [{ from: 'flour', to: 'bread' }], { key: 'id', source: 'from', target: 'to' }, true);
 * // → { directed: true, nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }], edges: [{ row: 0, source: 0, target: 1 }], omitted: { … } }
 * ```
 */
export function networkOf(nodeRows: readonly Row[], edgeRows: readonly Row[], columns: NetworkColumns, directed: boolean): Network | { readonly rejected: string } {
  const absent = absentColumn(nodeRows, 'node', columns.key) ?? absentColumn(edgeRows, 'edge', columns.source) ?? absentColumn(edgeRows, 'edge', columns.target);
  if (absent !== undefined) return { rejected: absent };

  // a node row is read as an edge from its key to itself, so the reader of an end reads every key, and a date is one object in both tables
  const keyOf = (row: Row) => ({ a: cellOf(row, columns.key), b: cellOf(row, columns.key) });
  const endsOf = (row: Row) => ({ a: cellOf(row, columns.source), b: cellOf(row, columns.target) });
  const { rows, nodeOf } = oneNodePerDate([...nodeRows.map(keyOf), ...edgeRows.map(endsOf)], ENDS);
  const read = (at: number) => tiesOf([rows[at]!], ENDS)[0];

  /** The spelling two keys share when only their type tells them apart: `1` and `"1"`, or a date and the text that names its moment. */
  const spelling = (key: unknown): unknown => {
    const node = nodeOf(key);
    return node instanceof Date ? node : String(key);
  };
  const spelt = new Map<unknown, unknown>();
  /** The node key `key` is mistaken for: one spelling, another type. */
  const lookalike = (key: unknown): unknown => {
    const other = spelt.get(spelling(key));
    return other !== undefined && typeof other !== typeof key ? other : undefined;
  };

  const nodes: NetworkNode[] = [];
  const at = new Map<unknown, number>();
  for (let row = 0; row < nodeRows.length; row += 1) {
    const tie = read(row);
    if (tie === undefined) continue;
    const key = tie[0];
    if (isNoKey(key)) return { rejected: refuseObject(columns.key) };
    if (at.has(key)) return { rejected: `two node rows hold ${said(key)} in column "${columns.key}", and a key names one node; keep one row for each key` };
    const other = lookalike(key);
    if (other !== undefined) return { rejected: `column "${columns.key}" holds both ${said(other)} and ${said(key)}, two spellings of one key; make every cell of the column one type` };
    if (!spelt.has(spelling(key))) spelt.set(spelling(key), key);
    at.set(key, nodes.length);
    nodes.push({ key, row });
  }

  const edges: NetworkEdge[] = [];
  let [edgesWithoutEnd, edgesWithoutNode, mistaken] = [0, 0, 0];
  let example = '';
  for (let row = 0; row < edgeRows.length; row += 1) {
    const tie = read(nodeRows.length + row);
    if (tie === undefined) {
      edgesWithoutEnd += 1;
      continue;
    }
    const noKey = tie.findIndex(isNoKey);
    if (noKey >= 0) return { rejected: refuseObject(noKey === 0 ? columns.source : columns.target) };
    const [source, target] = [at.get(tie[0]), at.get(tie[1])];
    if (source !== undefined && target !== undefined) {
      edges.push({ row, source, target });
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
