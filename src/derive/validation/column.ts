import { Refusal, columnOn, groundOf, NO_GROUP, refuse, type Ground, type Judged, isRecord, showValue, COLUMN_KEYS } from './ground.js';
import type { ColumnInfo, NamedColumn } from '../../data/types.js';
import { type ExprJudgement, type Expr, type Over, type DeriveJudgement, type DeriveType, OPS_VERSION, type DerivedColumnDecl } from '../types.js';
import { judgeNode } from './node.js';

// ── the doors ────────────────────────────────────────────────────────────────

/** The one place a {@link Refusal} becomes an answer. Every door below is this function. */
function caught<T extends object>(work: () => T): ({ readonly ok: true } & T) | { readonly ok: false; readonly problem: string } {
  try {
    return { ok: true, ...work() };
  } catch (error) {
    /* v8 ignore next 2 -- `Refusal` is this module's only throw; the rethrow exists so a genuine bug never reads as a declaration problem */
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, problem: error.message };
  }
}

/**
 * Judge one tree against the table it will read.
 *
 * Total over any value: it answers with the tree, the type it computes and the
 * columns it reads, or with the ONE sentence saying what is wrong — never a
 * throw, and never a half-judged tree. The types are the ENGINE'S own
 * ({@link ColumnInfo}), so a column this refuses is a column the dashboard also
 * calls text: there is no second sniffer here.
 *
 * A BARE tree has no group beside it, so a reducer in one is refused with the
 * sentence that says how to give it one.
 */
export function judgeExpr(value: unknown, table: string, columns: readonly ColumnInfo[]): ExprJudgement {
  return caught(() => {
    const ground = groundOf(table, columns, NO_GROUP);
    const type = judgeNode(value, ground, 1);
    // WHY refused: a tree that is `null` on every row of every table is a column with no answers in it at all.
    if (type === 'absent') refuse('this column is an absence on every row, so nothing in it says what type it would be');
    return { expr: value as Expr, type: type as DeriveType, reads: [...ground.reads] };
  });
}

// ── the group ────────────────────────────────────────────────────────────────

/** The only two keys an `over` may carry. */
const OVER_KEYS: readonly string[] = Object.freeze(['groupBy', 'where']);

/**
 * Judge the group a reducer runs over, and answer it back as data.
 *
 * The grouping columns are judged HERE and not by the tree walk, because they
 * are not read by the expression — they name the rows that go together — and a
 * refusal that said "this column reads x" about a group would send a person to
 * the wrong part of their own declaration.
 *
 * `where` IS a tree, judged against the same table, and it must come to a
 * boolean: a filter that answered a number would be picking rows by a rule
 * nobody wrote down. A reducer may not stand in it — the filter chooses the
 * rows a group is made of, so it cannot ask what that group came to.
 */
function judgeOver(value: unknown, ground: Ground): Over {
  if (!isRecord(value)) refuse(`a column's group is { groupBy, where? }, and this one is ${showValue(value)}`);
  for (const key of Object.keys(value)) {
    if (!OVER_KEYS.includes(key)) refuse(`a column's group names groupBy and where, and this one also names "${key}"`);
  }
  const groupBy: unknown = value['groupBy'];
  if (!Array.isArray(groupBy) || groupBy.some((name) => typeof name !== 'string')) {
    refuse(`over.groupBy is the list of columns whose values make the groups — [] means the whole table — and this one is ${showValue(groupBy)}`);
  }
  const named: string[] = [];
  for (const name of groupBy as readonly string[]) {
    if (named.includes(name)) refuse(`over.groupBy names "${name}" twice, and a column can only group by it once`);
    // The read's two refusals, reworded here in the group's own words — both of them.
    const type = columnOn(ground, name);
    if (type === undefined) refuse(`this column groups by "${name}", which table "${ground.table}" does not have — ${ground.has}`);
    if (type === 'unknown') refuse(`this column groups by "${name}", which table "${ground.table}" holds as unknown — a column groups by columns whose type is known`);
    named.push(name);
    // The group is judged before the tree, so `reads` holds only the earlier grouping columns — and a repeat was refused above.
    ground.reads.push(name);
  }
  const raw: unknown = value['where'];
  if (raw === undefined) return { groupBy: named };
  judgeFilter(raw, ground, 'over.where');
  return { groupBy: named, where: raw as Expr };
}

/**
 * The `where` half of a group, judged — the ONE implementation, so a derived
 * column's filter and an aggregate's are held to one rule and refused in one
 * pair of sentences.
 *
 * Nothing `where` reads is part of the VALUE, so its columns are not what tells
 * a row column from an aggregate — hence `folded`, beside the refusal that
 * keeps a reducer out of it. It must come to a boolean: a filter that answered
 * a number would be picking rows by a rule nobody wrote down.
 *
 * `spelledAs` is the key the CALLER'S record spells the filter under —
 * `over.where` on a derived column, `where` on an aggregate — because a refusal
 * sends a person to a key in their own declaration, and one that named a key
 * they never wrote would send them looking for it.
 */
function judgeFilter(raw: unknown, ground: Ground, spelledAs: string): void {
  ground.noReduce = `${spelledAs} picks the rows a group is made of, so it cannot itself ask what a group came to`;
  ground.folded = true;
  const type = judgeNode(raw, ground, 1);
  ground.noReduce = null;
  ground.folded = false;
  if (type !== 'boolean' && type !== 'open') {
    refuse(`${spelledAs} says which rows the reducer runs over, so it must come to a boolean, and this one comes to ${type === 'absent' ? 'an absence' : `a ${type}`}`);
  }
}

/**
 * Judge a group's FILTER on its own, against the table it picks rows from.
 *
 * The aggregate act's door ({@link ../../calculations/derived/aggregate.ts}): its `where` is the whole
 * act's, not any one measure's, so it is judged ONCE and refused in one sentence
 * — never once per measure, each blaming a measure for a filter it does not own.
 * The rule is {@link judgeFilter}'s, which is `judgeOver`'s, so the two acts
 * cannot come to hold two opinions about what a filter may say.
 *
 * This ground is the FILTER'S own, so it carries the caller's key as its
 * subject: a column read inside an aggregate's `where` is refused as `where
 * reads "ghost"`, never as "this column" — that act declares no column.
 *
 * `columns` is `undefined` for a table nobody can say the columns of: the
 * filter's shape is judged all the same, and no column name in it.
 */
export function judgeGroupFilter(value: unknown, table: string, columns: readonly NamedColumn[] | undefined, spelledAs: string): { readonly ok: true } | { readonly ok: false; readonly problem: string } {
  return caught(() => {
    judgeFilter(value, groundOf(table, columns, null, spelledAs), spelledAs);
    return {};
  });
}

/**
 * THE KIND LAW — the word a declaration says about itself, held to the tree.
 *
 * A column is an AGGREGATE when it is the same on every row of its group, and
 * that is checkable rather than a matter of taste: it holds a reducer, and
 * every column it reads outside one is a grouping column (which cannot vary
 * within the group by definition). Malloy makes the same split between a
 * dimension and a measure; here the judge enforces it in both directions, so a
 * caption that says "an aggregate" is quoting a fact.
 */
function judgeKind(kind: string, over: Over | undefined, ground: Ground): void {
  // WHY nothing here about a reducer with no group: the tree walk already
  // refused every one of them, in the sentence that says how to give it a group.
  if (over === undefined) {
    if (kind === 'aggregate') refuse(`an aggregate column is one a reducer folds, and this one holds none — ${NO_GROUP}`);
    return;
  }
  if (ground.reducers === 0) {
    refuse('this column names a group and holds no reducer, so the group would fold nothing — a group is the rows a reducer runs over');
  }
  const varying = ground.loose.filter((name) => !over.groupBy.includes(name));
  if (kind === 'aggregate' && varying.length > 0) {
    refuse(`this column says it is an aggregate, and it reads "${varying[0]!}" outside its reducers — a column that changes within its own group is a row column`);
  }
  if (kind === 'row' && varying.length === 0) {
    refuse('this column says it is a row column, and every part of it is the same on every row of its group — that is an aggregate');
  }
}

/**
 * Judge a whole declaration: the op-vocabulary version, the kind, the group and
 * the tree.
 *
 * `window` is refused BY NAME rather than as an unknown word — a person who
 * declares one has understood the model correctly and is early, and the
 * sentence should say what is missing rather than that the word is unknown.
 */
export function judgeDerivedColumn(value: unknown, table: string, columns: readonly ColumnInfo[]): DeriveJudgement {
  return caught(() => {
    const { type, ...judged } = settle(value, table, columns);
    // every column told of here has a type, so nothing in the tree is open
    return { ...judged, type: type as DeriveType };
  });
}

/**
 * {@link judgeDerivedColumn} for a table that may hold no rows yet. What needs
 * no row is judged as ever: the ops, their arguments, the reducers, and every
 * column name `columns` can answer for. A column told without a type is judged
 * by its name alone, and with `columns` left `undefined` no name is judged.
 * `type` is absent when what the tree comes to waits on such a column.
 *
 * ```ts
 * judgeColumnBeforeRows({ ops: 1, kind: 'aggregate', expr: { op: 'sum', args: [] }, over: { groupBy: [] } }, 'cases', undefined);
 * // { ok: false, problem: 'the op "sum" takes one argument, and it was given 0' }
 * ```
 */
export function judgeColumnBeforeRows(value: unknown, table: string, columns: readonly NamedColumn[] | undefined): { readonly ok: true; readonly type?: DeriveType } | { readonly ok: false; readonly problem: string } {
  return caught(() => {
    const { type } = settle(value, table, columns);
    return type === 'open' ? {} : { type };
  });
}

/** The one judgement of a declaration, behind both doors above. */
function settle(value: unknown, table: string, columns: readonly NamedColumn[] | undefined): { readonly column: DerivedColumnDecl; readonly type: Exclude<Judged, 'absent'>; readonly reads: readonly string[] } {
  if (!isRecord(value)) refuse(`a derived column is a declaration — { ops, kind, expr, over? } — and this one is ${showValue(value)}`);
  // WHY refused and not dropped: a typo'd `over` would otherwise turn a refusal into a silent success, and the column minted below carries only the four keys.
  for (const key of Object.keys(value)) {
    if (!COLUMN_KEYS.includes(key)) refuse(`a derived column names ops, kind, expr and over, and this one also names "${key}"`);
  }
  if (value['ops'] !== OPS_VERSION) {
    refuse(`this column is written against ops ${showValue(value['ops'])}, and this build knows ops ${String(OPS_VERSION)}`);
  }
  const kind = value['kind'];
  if (kind === 'window') refuse('a window column needs an ordering as well as a group, and an ordering is not in this version');
  if (kind !== 'row' && kind !== 'aggregate') refuse(`a derived column's kind is row or aggregate, and this one says ${showValue(kind)}`);
  // A GROUP FIRST: the tree is judged knowing whether a reducer may stand in
  // it, so `sum` with no group is told how to get one rather than told the
  // op is unknown.
  const ground = groundOf(table, columns, value['over'] === undefined ? NO_GROUP : null);
  const over = value['over'] === undefined ? undefined : judgeOver(value['over'], ground);
  const type = judgeNode(value['expr'], ground, 1);
  if (type === 'absent') refuse('this column is an absence on every row, so nothing in it says what type it would be');
  judgeKind(kind, over, ground);
  const column: DerivedColumnDecl = { ops: OPS_VERSION, kind, expr: value['expr'] as Expr, ...(over === undefined ? {} : { over }) };
  return { column, type, reads: [...ground.reads] };
}
