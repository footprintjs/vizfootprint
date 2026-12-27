/**
 * WHICH ROW OF MINE A ROW OVER THERE IS TIED TO. When two keys are the same
 * key is `../../../network/ties.ts`'s rule, and this file only asks it. What
 * cannot be joined honestly is refused in a sentence.
 */
import { isNoKey, refuseObject, said, spelling } from '../../../network/network.js';
import { oneNodePerDate } from '../../../network/ties.js';

/** The two tables and the relation between them, as the sentences name them. */
export interface TieNames {
  readonly id: string;
  readonly table: string;
  readonly key: string;
  readonly from: string;
  readonly column: string;
}

const isBlank = (cell: unknown): cell is null | undefined => cell === null || cell === undefined;

/**
 * For each of `ends` (the pointing cells over there) the position in `keys`
 * (my key cells) of the row it names, or `null` when it names none.
 *
 * ```ts
 * tiedRows(['a', 'b'], ['b', 'x', null], names); // [1, null, null]
 * ```
 *
 * Refused: a key that names two of my rows, a cell that is no key at all, and
 * an end that names a row of mine by a key of another type. That last one would
 * be a row of mine standing at 0 beside the very rows that name it.
 */
export function tiedRows(keys: readonly unknown[], ends: readonly unknown[], names: TieNames): (number | null)[] {
  const refuse = (problem: string): never => {
    throw new Error(`analysis "${names.id}" rolls "${names.from}" up onto "${names.table}", but ${problem}`);
  };
  // both columns through one reader, so a date is one object in both tables
  const cells = oneNodePerDate([...keys, ...ends].map((cell) => ({ cell })), ['cell', 'cell']).rows.map((row) => row['cell']);

  const at = new Map<unknown, number>();
  const spelt = new Map<unknown, unknown[]>();
  for (let row = 0; row < keys.length; row += 1) {
    const key = cells[row];
    if (isBlank(key)) continue;
    if (isNoKey(key)) refuse(refuseObject(names.key, key));
    if (at.has(key)) {
      const rows = cells.slice(0, keys.length).filter((other) => other === key || Object.is(other, key)).length;
      refuse(`its key "${names.key}" is not unique: ${said(key)} names ${String(rows)} rows there; a key that names two rows names neither, so keep one row per "${names.key}"`);
    }
    at.set(key, row);
    const alike = spelt.get(spelling(key));
    if (alike === undefined) spelt.set(spelling(key), [key]);
    else alike.push(key);
  }

  return cells.slice(keys.length).map((end) => {
    if (isBlank(end)) return null;
    const row = at.get(end);
    if (row !== undefined) return row;
    if (isNoKey(end)) refuse(refuseObject(names.column, end));
    // sorted, so the sentence does not hang on the order of my rows
    const [mine] = (spelt.get(spelling(end)) ?? []).filter((key) => typeof key !== typeof end).map(said).sort();
    if (mine !== undefined) {
      refuse(`the two sides hold one key as two types: "${names.from}.${names.column}" holds ${said(end)}, and "${names.table}.${names.key}" holds ${mine}; make the two columns one type`);
    }
    return null;
  });
}
