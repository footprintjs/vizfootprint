/**
 * COLUMN FAMILIES — names that differ only by a number (`q1_score`,
 * `q2_score`, `q3_score`; `2019`, `2020`, `2021`) or only by one short last
 * part (`temp_min`, `temp_max`, `temp_avg`). Such a family is often one
 * variable spread over column names. This only NAMES the family: it reshapes
 * nothing, and it reads names only, never a cell.
 *
 * The rule, in order, so every name lands in at most one family:
 *
 *  1. Number families. Each run of digits in a name is, in turn, the part
 *     that may differ: `y2020_q1` belongs to `y…_q1` and to `y2020_q…`. The
 *     largest such group of at least {@link FAMILY_AT_LEAST} names is taken
 *     first (ties: the one whose first name stands first in the table, then
 *     the one found first), its names leave the pool, and the next is taken.
 *  2. Last-part families, from the names left: the part after the last `_`,
 *     `-`, `.` or space is the part that may differ, when it is 1 to
 *     {@link FAMILY_LAST_PART_AT_MOST} characters long and the part before it
 *     is not empty. Same taking order.
 *
 * `family` writes the shared name with `…` where the names differ.
 */
import { FAMILY_AT_LEAST, FAMILY_LAST_PART_AT_MOST } from './types.js';

/** One family: the shared name with `…` where its names differ, and its names in the table's order. */
export interface ColumnFamily {
  readonly family: string;
  readonly columns: readonly string[];
  /** What differs: a number, or a short last part. */
  readonly by: 'number' | 'last-part';
}

/** The places in a name a family may differ at, each as the shared name with `…` there. */
type Templates = (name: string) => readonly string[];

const numberTemplates: Templates = (name) =>
  [...name.matchAll(/\d+/g)].map((run) => `${name.slice(0, run.index)}…${name.slice(run.index + run[0].length)}`);

const lastPartTemplates: Templates = (name) => {
  const match = /^(.+[_\-. ])([^_\-. ]+)$/.exec(name);
  return match === null || match[2]!.length > FAMILY_LAST_PART_AT_MOST ? [] : [`${match[1]!}…`];
};

/** Take families from `pool` by one template rule, largest first; what is taken leaves the pool. */
function take(pool: Set<string>, order: ReadonlyMap<string, number>, templatesOf: Templates, by: ColumnFamily['by']): ColumnFamily[] {
  const groups = new Map<string, string[]>();
  for (const name of pool) {
    for (const template of new Set(templatesOf(name))) {
      const group = groups.get(template);
      if (group === undefined) groups.set(template, [name]);
      else group.push(name);
    }
  }
  const taken: ColumnFamily[] = [];
  for (;;) {
    let best: { family: string; columns: string[] } | undefined;
    for (const [family, names] of groups) {
      const columns = names.filter((name) => pool.has(name));
      if (columns.length < FAMILY_AT_LEAST) continue;
      if (best === undefined || columns.length > best.columns.length || (columns.length === best.columns.length && order.get(columns[0]!)! < order.get(best.columns[0]!)!)) {
        best = { family, columns };
      }
    }
    if (best === undefined) return taken;
    for (const name of best.columns) pool.delete(name);
    groups.delete(best.family);
    taken.push({ family: best.family, columns: best.columns, by });
  }
}

/** The families among a table's column names, ordered by where each family's first name stands. */
export function columnFamilies(names: readonly string[]): readonly ColumnFamily[] {
  const order = new Map(names.map((name, i) => [name, i]));
  const pool = new Set(names);
  const families = [...take(pool, order, numberTemplates, 'number'), ...take(pool, order, lastPartTemplates, 'last-part')];
  return families.sort((a, b) => order.get(a.columns[0]!)! - order.get(b.columns[0]!)!);
}
