/**
 * WHAT THE ENGINE SAID ABOUT ONE CLAUSE'S ROWS, AND HOW A POSITION READS IT.
 *
 * A clause that travels a relation is folded once by the source's engine
 * (`session.ts` · `nearValues`): the distinct near-column values of the rows
 * under it, and how many rows there were. On a table whose commits are
 * stamped with an extent (a `growing` source, `../log/log.ts` ·
 * `CommitRecord.extents`), the fold also keeps each matching row's position
 * in source order and its value, over every row that had landed.
 *
 * THE LAW: a travel at a position is folded over the rows THAT POSITION names
 * — its commit's extent behind the head, every landed row at the head — the
 * same rows every other read there is answered over. `nearAt` is that read:
 * the rows before the position's extent, in source order. So a row that
 * arrives after a selection landed travels for it from the first position
 * whose extent holds it, and a position before the arrival never gains it.
 * A position that names no extent (the head, or a commit of an older log
 * stamped with none) reads the whole fold.
 */
export interface NearFold {
  /** The distinct near values of the rows under the clause (`null`/`undefined` dropped: a null key joins nothing), in source order. */
  readonly values: readonly unknown[];
  /** How many rows were under the clause — the engine's own count. */
  readonly rows: number;
  /** On a stamped table only: each row under the clause, its source position and its near value, in the order the engine answered. */
  readonly byRow?: { readonly at: readonly number[]; readonly values: readonly unknown[] };
}

/** The fold as a position naming `extent` reads it: the rows before `extent` in source order, or the whole fold when it names none. */
export function nearAt(fold: NearFold, extent: number | undefined): NearFold {
  if (extent === undefined || fold.byRow === undefined) return fold;
  const { at, values } = fold.byRow;
  const distinct = new Set<unknown>();
  let rows = 0;
  for (let i = 0; i < at.length; i++) {
    if (at[i]! >= extent) continue; // judged by position, never by order: an engine may hand rows back in any order
    rows++;
    const v = values[i];
    if (v !== null && v !== undefined) distinct.add(v);
  }
  return { values: [...distinct], rows };
}
