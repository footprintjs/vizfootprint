/**
 * WHICH COLUMNS A DECLARATION READS, without a table and without a run: of a tree, of a derived column, of an aggregate.
 *
 * The acts fold these columns out of the rows (`../calculations/derived/analysis.ts`, `../calculations/derived/aggregate.ts`). Whoever asks what a saved record reads
 * (`../def/builtin/kinds/`) gets the same list here, and does not load what runs an act for it.
 */
import type { DerivedColumnDecl, Expr, Measure } from './types.js';

/**
 * Every column the tree names, first-seen order.
 *
 * The judge collects the same list WHILE judging, and only the names it could
 * check against a real table. This one needs no table, which is exactly why it
 * exists: a replay re-performs an act that already happened without re-judging
 * it, and still has to know which columns to fold out of the rows.
 *
 * It ACCUMULATES into `into` and hands the same array back — one list across
 * several trees, which is how the aggregate act folds its group columns, its
 * measures and its filter into a single fold list ({@link readsOfAggregate}).
 *
 * WHY total over any value: it runs at construction, before `judgeTable` has
 * seen the declaration, and the judge owns the sentence for a node that is not
 * one — a reader that threw ahead of it would turn that sentence into a stack.
 * It answers "the names I can see"; what those names mean is judged later. WHY
 * a worklist and a seen-set rather than recursion: this is the FIRST walker
 * over unjudged bytes, so it meets the trees the judge's own two ceilings
 * (`./judge.ts`) exist to refuse — a node shared by both arms of its parent is
 * a billion visits at depth thirty, and a chain deeper than the JS stack is a
 * RangeError. Neither may happen before the judge has said its sentence, and a
 * node walked twice can only repeat names it has already pushed.
 */
export function readsOf(node: unknown, into: string[]): string[] {
  const seen = new Set<object>();
  const stack: unknown[] = [node];
  while (stack.length > 0) {
    const at: unknown = stack.pop();
    if (typeof at !== 'object' || at === null || seen.has(at)) continue;
    seen.add(at);
    const { col, args } = at as { readonly col?: unknown; readonly args?: unknown };
    if (typeof col === 'string') {
      if (!into.includes(col)) into.push(col);
    } else if (Array.isArray(args)) {
      // Pushed back to front so the pops come out front to back — the first-seen order a caller reads.
      for (let which = args.length - 1; which >= 0; which -= 1) stack.push(args[which]);
    }
  }
  return into;
}

/** What a whole declaration needs loaded, and which of those names are its groups. */
export interface DeclaredReads {
  readonly reads: readonly string[];
  readonly grouping: ReadonlySet<string>;
}

/**
 * Every column a derived COLUMN needs loaded: the tree's, the grouping columns, and the group filter's.
 *
 * The last two are read by the fold and never by the expression, which is
 * exactly why they have to be listed here — a walk that folded out only what
 * the tree names would group every row into the same silent group. Total over
 * an unjudged `over` for {@link readsOf}'s reason.
 */
export function readsOfColumn(column: DerivedColumnDecl): DeclaredReads {
  const reads = readsOf(column.expr, []);
  const grouping = new Set<string>();
  const over: unknown = column.over;
  if (typeof over !== 'object' || over === null) return { reads, grouping };
  const { groupBy, where } = over as { readonly groupBy?: unknown; readonly where?: unknown };
  if (Array.isArray(groupBy)) {
    for (const name of groupBy) {
      if (typeof name !== 'string') continue;
      grouping.add(name);
      if (!reads.includes(name)) reads.push(name);
    }
  }
  return { reads: readsOf(where, reads), grouping };
}

/**
 * Every column an AGGREGATE needs loaded: the group columns first, then what the measures and the filter read. Total over
 * unjudged bytes for the derive act's reason — a replay re-performs without judging.
 */
export function readsOfAggregate({ groupBy, measures, where }: { readonly groupBy: readonly string[]; readonly measures: readonly Measure[]; readonly where?: Expr }): DeclaredReads {
  const reads: string[] = [];
  const grouping = new Set<string>();
  for (const name of groupBy) {
    grouping.add(name);
    if (!reads.includes(name)) reads.push(name);
  }
  for (const measure of measures) readsOf(measure.expr, reads);
  return { reads: readsOf(where, reads), grouping };
}
