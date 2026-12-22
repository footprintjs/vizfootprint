/**
 * RANDOM TABLES WITH BOXES, AND A SECOND, SLOWER WAY TO EVERY ANSWER. The slow
 * way knows a box as the list of the rows that are in it, reads the cells for
 * itself, and imports nothing it is there to check.
 */
import type { Rng } from '../fdr/rng.js';
import type { PredicateClause, Row } from '../data/types.js';

export interface World {
  readonly rows: readonly Row[];
  readonly edges: readonly Row[];
  readonly key: 'key';
  readonly levels: readonly string[];
  readonly boxRows: boolean;
  readonly directed: boolean;
}

/** One value as text that tells its type: `1`, `"1"` and a date never meet. Undefined for a cell that says nothing. */
export const nameOf = (value: unknown): string | undefined => {
  if (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))) return undefined;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : `date ${value.getTime()}`;
  return `${typeof value} ${String(value === 0 ? 0 : value)}`;
};
export const namesOf = (path: readonly unknown[]): string => JSON.stringify(path.map(nameOf));

export const pickOne = <T>(rng: Rng, from: readonly T[]): T => from[Math.floor(rng.next() * from.length)]!;

/** A key or a box value: a text, a number, true or false, a date, or empty text for the one key that may be it. A new `Date` object each time. */
const valueOf = (n: number, kind: number): unknown => {
  if (kind === 0) return n;
  if (kind === 1 && n < 2) return n === 1;
  if (kind === 2) return new Date(Date.UTC(2026, 0, 1 + n));
  return `n${n}`;
};
const again = (value: unknown): unknown => (value instanceof Date ? new Date(value.getTime()) : value);

/** Every way a cell says nothing. `undefined` here means the row has no such cell. */
export const BLANKS: readonly unknown[] = [null, undefined, '', NaN, Infinity, new Date(NaN)];

export function randomWorld(rng: Rng): World {
  const whole = (below: number) => Math.floor(rng.next() * below);
  const levels = Array.from({ length: 1 + whole(4) }, (_, at) => `level${at}`);
  const boxRows = rng.next() < 0.5;
  const rows: Row[] = [];
  let made = 0;
  const fresh = () => valueOf(made++, whole(4));
  const add = (key: unknown, path: readonly unknown[]) => {
    const row: Row = { key, size: whole(6) };
    levels.forEach((level, at) => {
      const cell = at < path.length ? again(path[at]) : pickOne(rng, BLANKS);
      if (cell !== undefined) row[level] = cell;
    });
    rows.push(row);
  };
  const open: (readonly unknown[])[] = [[]];
  for (let path = open.pop(); path !== undefined; path = open.pop()) {
    for (let n = 1 + whole(3); n > 0; n -= 1) {
      if (path.length === levels.length || rng.next() < 0.45) {
        add(fresh(), path);
        continue;
      }
      // without a row of its own a box may share its name with another box, or with one of another type
      const own = boxRows ? fresh() : pickOne(rng, ['support', 1, '1', 0, true, 'true', 7 + made]);
      if (boxRows) add(own, [...path, own]);
      open.push([...path, own]);
    }
  }
  for (let n = levels.length > 1 ? whole(3) : 0; n > 0; n -= 1) rows.push({ key: fresh(), size: whole(6), level0: pickOne(rng, BLANKS), level1: again(rows[0]!['level0']) ?? 'support' });
  if (rng.next() < 0.3) rows.push({ key: pickOne(rng, [null, undefined, new Date(NaN)]), size: 1, level0: 'nobody' });
  for (const level of levels) if (!rows.some((row) => level in row)) rows[0]![level] = null;
  for (let at = rows.length - 1; at > 0; at -= 1) {
    const other = whole(at + 1);
    [rows[at], rows[other]] = [rows[other]!, rows[at]!];
  }
  for (const row of rows) row['mate'] = again(pickOne(rng, rows)['key']);
  const end = () => (rng.next() < 0.04 ? pickOne(rng, [null, 'nowhere', undefined]) : again(pickOne(rng, rows)['key']));
  const edges = Array.from({ length: whole(40) }, () => ({ from: end(), to: end() }));
  if (edges.length > 0) edges.push({ from: 'nowhere', to: 'nowhere' });
  return { rows, edges, key: 'key', levels, boxRows, directed: rng.next() < 0.6 };
}

const isBlankName = (name: string | undefined): boolean => name === undefined || name === 'string ';
const startsWith = (path: readonly unknown[], start: readonly unknown[]): boolean => start.every((part, at) => part === path[at]);

interface SlowRow {
  readonly row: number;
  readonly key: string;
  readonly path: readonly string[];
  /** It describes the box at `path`. */
  readonly isBox: boolean;
}
/** Something drawn on a map: a box by its path, or a row by its key, and every row it stands for. */
interface SlowMark {
  readonly name: string;
  readonly rows: ReadonlySet<SlowRow>;
}

/** The slow way. Paths are lists of the names {@link nameOf} gives. */
export function slowly({ rows, edges, levels, boxRows, directed }: World) {
  const placed: SlowRow[] = [];
  let holes = 0;
  rows.forEach((cells, row) => {
    const key = nameOf(cells['key']);
    if (key === undefined) return;
    const names = levels.map((level) => nameOf(cells[level]));
    const filled = names.filter((name) => !isBlankName(name)) as string[];
    if (!startsWith(names, filled)) holes += 1;
    else placed.push({ row, key, path: filled, isBox: boxRows && filled.length > 0 && filled[filled.length - 1] === key });
  });
  const paths = [...new Set(placed.flatMap(({ path }) => path.map((_, at) => JSON.stringify(path.slice(0, at + 1)))))].map((path) => JSON.parse(path) as string[]);
  const describes = (it: SlowRow, path: readonly string[]) => it.isBox && it.path.length === path.length && startsWith(it.path, path);
  const strictlyIn = (path: readonly string[]) => placed.filter((it) => startsWith(it.path, path) && !describes(it, path));
  const boxMark = (path: readonly string[]): SlowMark => ({ name: `box ${JSON.stringify(path)}`, rows: new Set(placed.filter((it) => startsWith(it.path, path))) });
  const rowMark = (it: SlowRow): SlowMark => ({ name: `row ${it.key}`, rows: new Set([it]) });
  const marksIn = (path: readonly string[]): SlowMark[] => [
    ...paths.filter((box) => box.length === path.length + 1 && startsWith(box, path)).map(boxMark),
    ...placed.filter((it) => !it.isBox && it.path.length === path.length && startsWith(it.path, path)).map(rowMark),
  ];
  const byKey = new Map(placed.map((it) => [it.key, it]));

  const mapAt = (path: readonly string[]) => {
    const inside = new Set(strictlyIn(path));
    const marks = marksIn(path);
    const own = placed.find((it) => path.length > 0 && describes(it, path));
    const holders = new Set(paths.filter((box) => box.length < path.length && startsWith(path, box)).flatMap((box) => placed.filter((it) => describes(it, box))));
    // the widest box that holds the row and not the open map, or the row itself
    const markBeside = (it: SlowRow) => {
      const [widest] = paths.filter((box) => boxMark(box).rows.has(it) && !startsWith(path, box)).sort((a, b) => a.length - b.length);
      return widest === undefined ? rowMark(it) : boxMark(widest);
    };
    const fates = { line: 0, beside: 0, within: 0, own: 0, around: 0, elsewhere: 0, unknown: 0 };
    const beside = new Set<string>();
    const lines = new Map<string, { source: string; target: string; rows: number[]; lifted: boolean }>();
    edges.forEach((edge, row) => {
      const ends = [byKey.get(nameOf(edge['from']) ?? ''), byKey.get(nameOf(edge['to']) ?? '')];
      const [s, t] = ends;
      if (s === undefined || t === undefined) return void (fates.unknown += 1);
      const isIn = [inside.has(s), inside.has(t)];
      if (!isIn[0] && !isIn[1]) return void (fates[s === own || t === own ? 'own' : 'elsewhere'] += 1);
      const holds = (it: SlowRow) => it === own || holders.has(it);
      if (holds(s) || holds(t)) return void (fates.around += 1);
      const [a, b] = [s, t].map((it, at) => (isIn[at] ? marks.find((mark) => mark.rows.has(it))! : markBeside(it))) as [SlowMark, SlowMark];
      const names = (mark: SlowMark, it: SlowRow) => mark.name === `row ${it.key}` || (it.isBox && mark.name === `box ${JSON.stringify(it.path)}`);
      const itself = names(a, s) && names(b, t);
      if (a.name === b.name && !itself) return void (fates.within += 1);
      fates[isIn[0] && isIn[1] ? 'line' : 'beside'] += 1;
      if (!isIn[0]) beside.add(a.name);
      if (!isIn[1]) beside.add(b.name);
      const pair = directed ? [a.name, b.name] : [a.name, b.name].sort();
      const id = itself ? `row ${row}` : JSON.stringify(pair);
      const line = lines.get(id) ?? { source: a.name, target: b.name, rows: [], lifted: !itself };
      line.rows.push(row);
      lines.set(id, line);
    });
    const firstRow = (mark: SlowMark) => Math.min(...[...mark.rows].map((it) => it.row));
    return { inside: [...marks].sort((x, y) => firstRow(x) - firstRow(y)).map(({ name }) => name), beside, lines: [...lines.values()], fates };
  };

  /** The deepest map on which all of `things` can be seen, themselves or inside a box. A thing is a box or a row. */
  const deepest = (things: readonly (readonly string[] | SlowRow)[]): string[] =>
    [[] as string[], ...paths]
      .filter((path) => things.every((thing) => ('key' in thing ? strictlyIn(path).includes(thing) : thing.length > path.length && startsWith(thing, path))))
      .sort((a, b) => b.length - a.length)[0]!;

  /** Which rows of the table a pick keeps, said again in this file's own words. */
  const keeps = (clause: PredicateClause, row: Row): boolean => {
    const has = (list: readonly unknown[], cell: unknown) => nameOf(cell) !== undefined && list.some((value) => nameOf(value) === nameOf(cell));
    if (clause.kind === 'point') return has([clause.value], row[clause.field]);
    if (clause.kind === 'match') return clause.exclude ? nameOf(row[clause.field]) !== undefined && !has(clause.values, row[clause.field]) : has(clause.values, row[clause.field]);
    if (clause.kind === 'neighbourhood') return clause.fields.every((field) => has(clause.ids, row[field]));
    if (clause.kind === 'cell') return clause.fields.every((field, at) => has([clause.value![at]], row[field]));
    const [low, high] = clause.value as readonly [number, number];
    const cell = row[clause.field];
    return typeof cell === 'number' && cell >= low && cell <= high;
  };

  const mapOfPick = (clause: PredicateClause): { path: string[]; reason?: string } => {
    // first the rows, every one of them, and only then which of those stand somewhere
    const kept = new Set([...rows.keys()].filter((row) => keeps(clause, rows[row]!)));
    if (kept.size === 0) return { path: [], reason: 'gone' };
    const things = placed.filter(({ row }) => kept.has(row));
    if (things.length === 0) return { path: [], reason: 'no-place' };
    const level = 'field' in clause && !(clause.kind === 'match' && clause.exclude) ? levels.indexOf(clause.field) : -1;
    if (level < 0) return { path: deepest(things) };
    // a row that says nothing on this level is in no box of it, so it stands for itself
    const loose = things.filter(({ path }) => path.length <= level);
    const boxes = [...new Set(things.filter((it) => !loose.includes(it)).map(({ path }) => JSON.stringify(path.slice(0, level + 1))))].map((path) => JSON.parse(path) as string[]);
    const named = clause.kind === 'point' ? 1 : clause.kind === 'match' ? new Set(clause.values.map(nameOf)).size : 2;
    return { path: named === 1 && loose.length === 0 && boxes.length === 1 ? boxes[0]! : deepest([...boxes, ...loose]) };
  };

  /** The rows a mark stands for, by the name `mapAt` gives it, in the order of the table. */
  const within = (name: string): number[] =>
    placed.filter((it) => (name.startsWith('box ') ? startsWith(it.path, JSON.parse(name.slice(4)) as string[]) : name === `row ${it.key}`)).map(({ row }) => row).sort((a, b) => a - b);

  return { paths, holes, placed, mapAt, mapOfPick, within };
}
