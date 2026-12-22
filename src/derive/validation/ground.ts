import type { DeriveType } from '../types.js';
import type { ColumnType, NamedColumn } from '../../data/types.js';

/**
 * How deep a tree may nest.
 *
 * Not a performance ceiling: a tree deeper than this is a column no person can
 * read back, and an unreadable column cannot be checked by the one who has to
 * live with its numbers. It also bounds the recursion, so the walker below can
 * be a plain recursive function over a tree the judge already accepted.
 */
export const MAX_TREE_DEPTH = 32;

/**
 * How many nodes a tree may hold — counted as the walk VISITS them.
 *
 * The depth bounds the shape and not the work: a node reused as both arguments
 * of its parent is walked once per reference, so thirty-three shared objects
 * are billions of visits. A column a person can read back is a few dozen
 * nodes; this ceiling is far above any of them and far below a hang. WHY not
 * memoise by node identity instead: a shared node judged first inside a
 * reducer (folded) and then outside it would skip its `loose` recording and
 * silently turn a row column into an aggregate.
 */
export const MAX_TREE_NODES = 4096;

/**
 * The types that can be put in an order — the ones `lt`, `between` and their
 * family may compare.
 *
 * Exported for {@link ../resultType.ts}: an `'ordered'` position's agreement is
 * only half the law `agreedOn` below keeps — the other half is THIS, and a
 * reader that skipped it would answer `min`/`max` over a declared `boolean`
 * with a type that op can never actually produce (the real judge refuses it).
 */
export const ORDERED: readonly DeriveType[] = Object.freeze(['number', 'string', 'date']);

/** The keys the three node forms are told apart by. */
export const FORMS: readonly string[] = Object.freeze(['col', 'lit', 'op']);

/** The only keys each node form may carry. `calendar` rides an {@link judgeCalendar} op and no other form. */
export const NODE_KEYS: Readonly<Record<string, readonly string[]>> = Object.freeze({ col: ['col'], lit: ['lit'], op: ['op', 'args', 'calendar'] });

/** The only four keys a declaration may carry. */
export const COLUMN_KEYS: readonly string[] = Object.freeze(['ops', 'kind', 'expr', 'over']);

/**
 * A judged node's type, or the absence a WRITTEN-DOWN `null` literal is. A
 * written-down absence has no type, so it may stand only where an op does not
 * pin one — inside `coalesce`, an `if` arm or a `case` fallback.
 *
 * `open` is a column nobody can type yet, because its table holds no rows. It
 * stands wherever some column could: what cannot be judged is not refused.
 */
export type Judged = DeriveType | 'absent' | 'open';

/** The one refusal channel. Caught at the doors below — it never escapes this module. */
export class Refusal extends Error {}

export function refuse(problem: string): never {
  throw new Refusal(problem);
}

// ── quoting the offending value ──────────────────────────────────────────────

/** A value as a refusal quotes it: short, written down, and never a stack trace. */
export function showValue(value: unknown): string {
  // A number goes through `String` and not `JSON.stringify`, which writes NaN and Infinity as "null" — the two values a reader most needs to see.
  if (typeof value === 'number') return String(value);
  const text = written(value);
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

function written(value: unknown): string {
  if (typeof value === 'function') return 'a function';
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return 'a value that cannot be written down';
  }
}

/** A node as a refusal NAMES it, once it is known to be a node — "the column "cases"" reads better than its JSON. */
export function sketchOf(node: unknown): string {
  const record = node as Record<string, unknown>;
  if (typeof record['col'] === 'string') return `the column "${record['col']}"`;
  if (typeof record['op'] === 'string') return `the op "${record['op']}"`;
  return `the value ${showValue(record['lit'])}`;
}

// ── the table the tree reads ─────────────────────────────────────────────────
export interface Ground {
  readonly table: string;
  /**
   * What a refusal about a column read CALLS the thing being judged — `this
   * column` for a derived column, and the caller's own key (`where`) for a
   * filter judged on its own, whose declaration has no column in it.
   */
  readonly subject: string;
  /** The table's columns, or `undefined` while nobody can say what they are. */
  readonly types: ReadonlyMap<string, ColumnType | undefined> | undefined;
  /** What the table has, as a refusal lists it. */
  readonly has: string;
  /**
   * Every column the DECLARATION depends on, in first-seen order: the grouping
   * columns, then the group filter's, then the tree's own. A superset of what
   * the tree names, and the right one — a materialized column has to be reloaded
   * when any of the three moves. {@link Ground.loose} is the tree-only half.
   */
  readonly reads: string[];
  /**
   * Why a reducer may not stand here, or `null` when one may.
   *
   * A sentence and not a flag, because the three places a reducer is refused
   * are refused for three different reasons — no group was declared, this is
   * the group's own filter, or we are already inside a reducer — and a person
   * who wrote `sum` needs to know WHICH.
   */
  noReduce: string | null;
  /**
   * Set where a column READ cannot make this column vary within its group: a
   * reducer's own argument (folded away) and the group's `where` (which picks
   * rows and is no part of the value). Both are also places a reducer may not
   * stand, for two different reasons — {@link Ground.noReduce} says which.
   */
  folded: boolean;
  /** How many reducer nodes the tree holds — what the kind law is judged on. */
  reducers: number;
  /** How many nodes the walk has visited — what {@link MAX_TREE_NODES} is judged on. */
  nodes: number;
  /** The columns read OUTSIDE every reducer: the ones that can change within a group. */
  readonly loose: string[];
}

/** A reducer with no group named is the ordinary case, and this is what it is told. */
export const NO_GROUP = 'a reducer needs to say which rows it runs over — declare over: { groupBy: [...] }, and an empty groupBy means the whole table';

/**
 * What a table HAS, as every refusal about a missing column ends. The one
 * owner: the derive judge refuses a read and a group with it, the derive act
 * refuses an absence column with it, and the aggregate act refuses a group
 * column with it — one sentence-ending, so a person who has read one has read
 * them all.
 */
export function columnsHave(columns: readonly NamedColumn[]): string {
  return columns.length === 0 ? 'that table has no columns' : `it has ${columns.map((column) => column.name).join(', ')}`;
}

/** What the ground says of one column: its type, `open` where nobody can say it yet, `undefined` where the table has no such column. */
export function columnOn(ground: Ground, name: string): ColumnType | 'open' | undefined {
  return ground.types === undefined || ground.types.has(name) ? (ground.types?.get(name) ?? 'open') : undefined;
}

/** `columns` is `undefined` while nobody can say what the table's columns are; every column read is then `open`. */
export function groundOf(table: string, columns: readonly NamedColumn[] | undefined, noReduce: string | null, subject = 'this column'): Ground {
  return {
    table,
    subject,
    types: columns === undefined ? undefined : new Map(columns.map((column) => [column.name, column.type] as const)),
    has: columnsHave(columns ?? []),
    reads: [],
    noReduce,
    folded: false,
    reducers: 0,
    nodes: 0,
    loose: [],
  };
}

// ── the walk ─────────────────────────────────────────────────────────────────
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The literal WORD a node holds, for the positions that take one written down.
 *
 * WHY `lit` must be the node's SOLE form: a word position skips {@link judgeNode},
 * so this is the only door that shape passes — and the walks dispatch on `col`
 * first, so a node naming both would take its unit from a cell, which is the one
 * thing {@link judgeWord} exists to refuse.
 */
export function wordOf(node: unknown): string | null {
  if (!isRecord(node) || typeof node['lit'] !== 'string') return null;
  return FORMS.filter((key) => key in node).length === 1 ? node['lit'] : null;
}
