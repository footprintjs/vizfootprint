/**
 * WHERE A VALUE COMPUTED ON ONE TABLE'S ROW MAY LAND ON ANOTHER'S — by the
 * row's identity, never by its position.
 *
 * A columns-channel analysis computes one value per row of the table it READ,
 * in that table's row order. When it lands on the table it read, the order is
 * the identity: row 3's value is row 3's. When it lands on ANOTHER table, row 3
 * of the answer is not row 3 of the target — they may be different things
 * entirely — so position says nothing, and a value written there would sit
 * beside a row it was never computed from.
 *
 * So the two tables are joined by their KEYS, read the way every other door
 * reads a row's identity (`./rowIdentity.ts` · `keyedRowId`, the spelling a
 * window's row ids and a hover use): a target row gets the value computed for
 * the row with its key, or none (missing, and counted); a computed value whose
 * key no target row holds is not written, and is counted. A table with no key,
 * or a key that names two rows on either side, cannot place anything — the act
 * is refused in a sentence before it lands, never written by position.
 *
 * A key is a name by its text, so the number `1`, the bigint `1n` and the text
 * `'1'` are one key: two rows of one table holding them are a key held twice,
 * and the refusal says which kinds of cell hold it. A key cell that is a number
 * the one reading of a row id names no row by (`../data/rowId.ts` ·
 * `rowIdText`: past 2^53 - 1 from zero, `NaN`, an infinity) is refused too:
 * past 2^53 - 1 a number cannot hold every whole number, so two keys may have
 * become one on the way in, and a value placed by it could sit on a row it was
 * never computed from.
 */

import { rowIdText } from '../data/rowId.js';
import { cellOf } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';
import { keyedRowId } from './rowIdentity.js';

/**
 * How a run's per-row values met the rows of the table they landed on — tables,
 * keys and counts only. Where the values were computed is said as it was: over
 * a table the act READ (`computedOver`, its name), or over rows a caller HANDED
 * it (`handed: true`), which no table vouches for — never both.
 */
export type RowPlacement = RowPlacementCounts & ({ readonly computedOver: string; readonly handed?: never } | { readonly handed: true; readonly computedOver?: never });

/** What every {@link RowPlacement} says, wherever its values were computed. */
export interface RowPlacementCounts {
  /** The table the values landed on. */
  readonly landsOn: string;
  /** The key column each side's rows were identified by: the rows the values were computed on, and the rows they landed on. */
  readonly keys: { readonly computedOver: string; readonly landsOn: string };
  /** Rows of the table landed on. */
  readonly rows: number;
  /** Rows that got the value computed for their own key. */
  readonly placed: number;
  /** Rows that got no value: no computed row holds their key, or their key cell is empty. `placed + missing === rows`. */
  readonly missing: number;
  /** Computed values that were not written: their row's key is held by no row landed on, or their key cell is empty. */
  readonly unplaced: number;
}

/** One side of the join: a table, the key it declares (if any), its rows in order, and whether a caller handed them in rather than the act reading them. */
export interface PlacementSide {
  readonly table: string;
  readonly key: string | undefined;
  readonly rows: readonly Row[];
  readonly handed?: boolean;
}

/** A placement that can be made: the counts, and how to lay a column of computed values onto the target's rows. */
export interface Placing {
  readonly placement: RowPlacement;
  /** One value per target row, in the target's order: the value computed for its key, or `null`. */
  readonly place: (values: readonly unknown[]) => unknown[];
  /** The target's rows, as they were read to place the values. */
  readonly onto: readonly Row[];
}

/** Where the values were computed, as it was: rows handed in for a table, or a table the act read. */
function overWhat(side: { readonly table: string; readonly rows?: readonly Row[]; readonly handed?: boolean }): string {
  if (side.handed !== true) return `was run over table "${side.table}"`;
  // rows handed in always come with the rows (`placementFor` hands both)
  const n = side.rows!.length;
  return `was handed ${String(n)} row${n === 1 ? '' : 's'} for table "${side.table}"`;
}

/** The opening every refusal shares: what was asked, and why identity is the only way across. */
function asked(analysisId: string, computedOver: { readonly table: string; readonly rows?: readonly Row[]; readonly handed?: boolean }, landsOn: string): string {
  return `analysis "${analysisId}" ${overWhat(computedOver)} and lands its columns on table "${landsOn}", so each value can be placed only on the row it was computed from, by that row's key`;
}

/**
 * The refusal for a side with no key — or `undefined` when both declare one.
 * Judged from the declarations alone, before a row of the target is read.
 */
export function keyRefusal(analysisId: string, computedOver: { readonly table: string; readonly key: string | undefined; readonly rows?: readonly Row[]; readonly handed?: boolean }, landsOn: { readonly table: string; readonly key: string | undefined }): string | undefined {
  const keyless = [computedOver, landsOn].filter((side) => side.key === undefined).map((side) => side.table);
  if (keyless.length === 0) return undefined;
  const which = keyless.length === 1 ? `table "${keyless[0]!}" declares no key` : `neither "${keyless[0]!}" nor "${keyless[1]!}" declares a key`;
  const declare = keyless.map((table) => `data.${table}.key`).join(' and ');
  return `${asked(analysisId, computedOver, landsOn.table)} — and ${which}, so nothing was written by position and nothing landed. Declare ${declare}, or run "${analysisId}" over "${landsOn.table}".`;
}

/** A row's identity, or `undefined` when its key cell is empty (a row with no key names no row). */
function identityOf(row: Row, key: string): string | undefined {
  const cell = cellOf(row, key);
  return cell === null || cell === undefined ? undefined : keyedRowId(cell);
}

/** Why one side's keys cannot place a value: a key two rows hold (with the cells that hold it), or a number key that names no row. */
type Unplaceable = { readonly repeated: string; readonly cells: readonly unknown[] } | { readonly inexact: number };

/** Each identity → the one row holding it, or why the side's keys cannot place a value (the first such key). */
function indexOf(side: PlacementSide, key: string): { readonly at: Map<string, number> } | Unplaceable {
  const at = new Map<string, number>();
  for (let row = 0; row < side.rows.length; row += 1) {
    const cell = cellOf(side.rows[row]!, key);
    // a number the one reading of a row id refuses names no row here either
    if (typeof cell === 'number' && rowIdText(cell) === undefined) return { inexact: cell };
    if (cell === null || cell === undefined) continue;
    const id = keyedRowId(cell);
    if (at.has(id)) return { repeated: id, cells: side.rows.filter((r) => identityOf(r, key) === id).map((r) => cellOf(r, key)) };
    at.set(id, row);
  }
  return { at };
}

/** One key cell's kind, in words: `the number 1`, `the text "1"`. */
function cellWords(cell: unknown): string {
  if (typeof cell === 'string') return `the text "${cell}"`;
  if (typeof cell === 'number') return `the number ${String(cell)}`;
  if (typeof cell === 'bigint') return `the bigint ${String(cell)}`;
  if (typeof cell === 'boolean') return `the true/false value ${String(cell)}`;
  return cell instanceof Date ? 'a date' : 'a value that is not text, a number or a bigint';
}

/** ` (held as the number 1 and the text "1", …)` when the rows hold one key as cells of different kinds; nothing when they hold it alike. */
function kindsWords(cells: readonly unknown[]): string {
  const kinds = new Map<string, string>();
  for (const cell of cells) {
    const kind = cell instanceof Date ? 'date' : typeof cell;
    if (!kinds.has(kind)) kinds.set(kind, cellWords(cell));
  }
  if (kinds.size < 2) return '';
  const said = [...kinds.values()];
  return ` (held as ${said.slice(0, -1).join(', ')} and ${said[said.length - 1]!}, which read as one name: a key is named by its text)`;
}

/**
 * Why a number key names no row, and the way out, in words. Past 2^53 - 1 the key may be two keys made one: hold
 * them as text (the one exact spelling inline data can hold — a definition refuses a bigint). `NaN` or an
 * infinity is no value at all, so the row has no key to name it by.
 */
function inexactWords(cell: number, column: string): string {
  return Number.isFinite(cell)
    ? `a number past ${String(Number.MAX_SAFE_INTEGER)} from zero: a number that large cannot hold every whole number, so two keys may have become one, and no value could be said to be that row's, so nothing was written and nothing landed. Hold the keys of "${column}" as text.`
    : `which is not a value, so that row has no key and no value could be said to be its own; nothing was written and nothing landed. Give every row a key on "${column}".`;
}

/**
 * THE JOIN — both sides keyed, one walk each. Answers the placement, or the
 * sentence a key that cannot place a value is refused in: a key that names two
 * rows names neither, and a number key past 2^53 - 1 may be two keys made one,
 * so no value could be said to be that row's.
 */
export function planPlacement(analysisId: string, computedOver: PlacementSide & { readonly key: string }, landsOn: PlacementSide & { readonly key: string }): Placing | { readonly refusal: string } {
  const source = indexOf(computedOver, computedOver.key);
  const target = indexOf(landsOn, landsOn.key);
  for (const [side, index] of [[computedOver, source], [landsOn, target]] as const) {
    if ('at' in index) continue;
    // rows handed in are not a table's: say which rows hold the key, and the plain ways out
    const holder = side.handed === true ? 'the rows handed to it hold' : `table "${side.table}" holds`;
    const opening = asked(analysisId, computedOver, landsOn.table);
    if ('inexact' in index) {
      return {
        refusal: `${opening} — and ${holder} the key ${String(index.inexact)} (column "${side.key}"), ${inexactWords(index.inexact, side.key)}`,
      };
    }
    const remedy = side.handed === true ? `Make "${side.key}" unique in the rows handed in, or hand no rows so it reads table "${side.table}" itself.` : `Make "${side.key}" unique on "${side.table}", or run "${analysisId}" over "${landsOn.table}".`;
    return {
      refusal: `${opening} — and ${holder} the key "${index.repeated}" (column "${side.key}") on ${String(index.cells.length)} rows${kindsWords(index.cells)}; a key that names two rows names neither, so nothing was written and nothing landed. ${remedy}`,
    };
  }
  const sourceAt = (source as { readonly at: Map<string, number> }).at;
  const targetAt = (target as { readonly at: Map<string, number> }).at;
  /** target row → the computed row whose value it takes, or -1 */
  const from = new Int32Array(landsOn.rows.length).fill(-1);
  let placed = 0;
  for (const [id, row] of targetAt) {
    const computed = sourceAt.get(id);
    if (computed === undefined) continue;
    from[row] = computed;
    placed += 1;
  }
  const placement: RowPlacement = {
    ...(computedOver.handed === true ? { handed: true as const } : { computedOver: computedOver.table }),
    landsOn: landsOn.table,
    keys: { computedOver: computedOver.key, landsOn: landsOn.key },
    rows: landsOn.rows.length,
    placed,
    missing: landsOn.rows.length - placed,
    unplaced: computedOver.rows.length - placed,
  };
  const place = (values: readonly unknown[]): unknown[] => Array.from(from, (row) => (row < 0 ? null : (values[row] ?? null)));
  return { placement, place, onto: landsOn.rows };
}

/** One cell the same as another: the same value, or two dates naming the same moment. */
function sameCell(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
}

/**
 * Are the rows an act was HANDED exactly a keyless table's own rows, in its
 * order — the same row objects, or rows with the same cells, row by row? Only
 * then can a value computed on handed row 3 be said to be table row 3's, for a
 * table that has no key to say it by.
 *
 * `mayLack` names columns that the handed rows need not hold.
 */
export function sameRows(handed: readonly Row[], table: readonly Row[], mayLack: ReadonlySet<string> = new Set()): boolean {
  if (handed.length !== table.length) return false;
  return handed.every((row, at) => {
    const own = table[at]!;
    if (row === own) return true;
    const names = Object.keys(own).filter((name) => !mayLack.has(name) || Object.hasOwn(row, name));
    return Object.keys(row).length === names.length && names.every((name) => Object.hasOwn(row, name) && sameCell(cellOf(row, name), cellOf(own, name)));
  });
}

/** The refusal for handed rows that are not a keyless table's own rows in its order. */
export function handedRowsRefusal(analysisId: string, table: string, handed: number): string {
  return `analysis "${analysisId}" was handed ${String(handed)} row${handed === 1 ? '' : 's'} to run over and lands its columns on table "${table}", so each value can be placed only on the row it was computed from — and table "${table}" declares no key, and the rows handed over are not its own rows in its order, so nothing was written by position and nothing landed. Declare data.${table}.key, or hand it the table's own rows in their order.`;
}

/** What a commit records of a placement (`AnalysisAct`, `./namespaces.ts`): absent on an act that landed on the table it read. */
export interface RecordedPlacement {
  readonly landsOn?: string;
  readonly missing?: number;
  readonly unplaced?: number;
}

/**
 * Does the record's `landsOn` disagree with where a replay would land the
 * values (`landsNow`: the table, or `undefined` for the table the act read)?
 * The sentence when it does — the replay writes nothing for that act — or
 * `undefined`. A record that names no table is a log written before records
 * named one, and is reported by {@link rewrittenPlacement} instead.
 */
export function placementDisagreement(commitId: string, analysisId: string, readTable: string, recorded: RecordedPlacement | undefined, landsNow: string | undefined): string | undefined {
  const said = recorded?.landsOn;
  if (said === undefined || said === landsNow) return undefined;
  // no act writes `landsOn` for the table it read: a record that does was not written by this library as it stands
  if (said === readTable) return `commit ${commitId} ran analysis "${analysisId}" over table "${readTable}", and its record says its values landed on "${readTable}", the table it read — no act records \`landsOn\` for the table it read, so this record was not written by this library as it stands, and nothing was written for this act`;
  const now = landsNow === undefined ? `on the table it read, "${readTable}"` : `on table "${landsNow}"`;
  return `commit ${commitId} ran analysis "${analysisId}" over table "${readTable}", and its record says its values landed on table "${said}"; re-running it lands them ${now} — the record and the replay disagree, so nothing was written for this act`;
}

function counted(p: { readonly missing: number; readonly unplaced: number }): string {
  return `${String(p.missing)} row${p.missing === 1 ? '' : 's'} got no value and ${String(p.unplaced)} computed value${p.unplaced === 1 ? ' was' : 's were'} not written`;
}

/**
 * A placement a replay MADE — the values landed — that is not the one its
 * record says: why, what the record says, how this replay placed them, and the
 * sentence. Reported beside the replay's answer (`ReplayResult.placements`),
 * never as a gap: a gap is a refusal, and here something was written.
 */
export interface RewrittenPlacement {
  /** The analysis commit that was re-performed. */
  readonly commitId: string;
  readonly analysisId: string;
  /**
   * Why its values may not be the recorded run's:
   * - `recorded-by-position` — a log written before records named the table its
   *   values landed on: that act wrote them by row POSITION, and this replay
   *   placed them by row key;
   * - `counts-differ` — the record's counts are not the ones this replay met,
   *   so the rows it was placed on have changed since the act.
   */
  readonly reason: 'recorded-by-position' | 'counts-differ';
  /** What the record says it met. Absent for `recorded-by-position`: that record says nothing of it. */
  readonly recorded?: { readonly missing: number; readonly unplaced: number };
  /** How this replay placed the values. */
  readonly placement: RowPlacement;
  /** The same, in one sentence. */
  readonly words: string;
}

/**
 * What a replay reports about a placement it made over another table, when the
 * record does not already say the same — a log written before records named
 * the table, or counts that moved since the act — or `undefined` when the
 * record and the replay agree, or the record carries no counts to compare.
 */
export function rewrittenPlacement(commitId: string, analysisId: string, readTable: string, recorded: RecordedPlacement | undefined, placement: RowPlacement): RewrittenPlacement | undefined {
  const act = `commit ${commitId} ran analysis "${analysisId}" over table "${readTable}"`;
  if (recorded?.landsOn === undefined) {
    const words = `${act} and wrote its values onto table "${placement.landsOn}" by row position when it was recorded (its record names no table they landed on); they are placed by row key now, so they may differ from the recorded run — ${counted(placement)}`;
    return { commitId, analysisId, reason: 'recorded-by-position', placement, words };
  }
  if (recorded.missing === undefined || recorded.unplaced === undefined) return undefined;
  if (recorded.missing === placement.missing && recorded.unplaced === placement.unplaced) return undefined;
  const said = { missing: recorded.missing, unplaced: recorded.unplaced };
  const words = `${act} and its record says that on table "${placement.landsOn}" ${counted(said)}; re-running it, ${counted(placement)} — the rows it was placed on are not the ones it met`;
  return { commitId, analysisId, reason: 'counts-differ', recorded: said, placement, words };
}
