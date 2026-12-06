/**
 * THE GROUP CHANNEL'S RULES, one owner: what a group IS (its value, with its
 * type), which groups a chart draws and in what order, how many rows name
 * none, how many groups a chart can tell apart, and the ink and dash each
 * group wears. Read by the grouped bar (`../VizBar.tsx`), the overlaid
 * histogram (`../VizHistogram.tsx`), their keys (`./GroupKey.tsx`), their
 * adapters' words (`../../contract/layers`) and the frame that hands every
 * layer one order (`../../contract/renderers.tsx`).
 */
import { cellString, compareSortValues } from 'vizfootprint/data';

/** The channel a mark's groups are bound on. */
export const GROUP_CHANNEL = 'group';

/**
 * THE MOST GROUPS A CHART DRAWS. One hue per group, and the group palette
 * holds eight hues validated together (the dataviz six checks, both grounds):
 * a ninth group would repeat a colour, and two groups in one colour would read
 * as one. More are refused in words with the count, never truncated.
 */
export const MAX_GROUPS = 8;

/**
 * THE GROUP PALETTE, in its fixed order: group n wears hue n, never cycled.
 * The tokens are declared in the stylesheet and the theme presets with their
 * own dark values (`colors.groupBlue` … `colors.groupRed`).
 */
export const GROUP_INKS: readonly string[] = Object.freeze([
  'var(--vzf-group-blue)',
  'var(--vzf-group-orange)',
  'var(--vzf-group-aqua)',
  'var(--vzf-group-yellow)',
  'var(--vzf-group-magenta)',
  'var(--vzf-group-green)',
  'var(--vzf-group-violet)',
  'var(--vzf-group-red)',
]);

/**
 * THE DASHES AN OUTLINE TAKES, in order, so overlapping outlines are told
 * apart by more than colour: solid, dashed, dotted, dash-dot. Four is as many
 * as stay distinct at a 1.5px stroke; a group past the fourth is drawn solid,
 * and the chart says so (`dashNote`).
 */
export const GROUP_DASHES: readonly string[] = Object.freeze(['', '6 3', '2 3', '8 3 2 3']);

/** One group value as the chart holds it: its identity (the value with its type), the name it is drawn and said with, and the value itself. */
interface GroupCell {
  readonly id: string;
  readonly name: string;
  readonly value: unknown;
}

/** The groups a chart was handed: the bound field, its groups in drawing order, and what it cannot draw. */
export interface GroupRead {
  readonly field: string;
  /**
   * The groups' names in drawing order (`groupOrder`): group n takes sub-slot n
   * and hue n. With a full order given (the frame's fold over the table) a group
   * keeps its place whatever rows a filter leaves.
   */
  readonly names: readonly string[];
  /** Names in that order that no row here holds: their sub-slots and outlines stay empty, and the chart's name says so. */
  readonly absent: readonly string[];
  /** Rows whose group cell holds no value: counted and said, never drawn and never put in a group of their own. */
  readonly missing: number;
  /** The first two DIFFERENT values that print alike (`1` and `"1"`), or none: the chart is refused rather than draw them as one group. */
  readonly alike?: readonly [unknown, unknown];
  /** Each group's identity → its name. */
  readonly ids: ReadonlyMap<string, string>;
}

/**
 * The field a mark's groups come from: the column bound on the `group`
 * channel, or none. The bar and the histogram draw by it, and their adapters'
 * words and keys name the same groups.
 */
export function groupFieldOf(encodings: Readonly<Record<string, string>>): string | undefined {
  return encodings[GROUP_CHANNEL];
}

/**
 * A GROUP CELL AS A GROUP, or none. A group is its VALUE WITH ITS TYPE —
 * SameValueZero, as a selection compares a row's key (`vizfootprint/data` ·
 * `membershipOf`), and a date by its instant — so `1` and `"1"` are two groups,
 * never one: the id carries the type. Named as the library writes a cell
 * (`cellString`). A non-empty string, a finite number, a boolean or a valid
 * date is a group; anything else (null, an empty string, NaN, an object) names
 * none.
 */
function groupCell(cell: unknown): GroupCell | undefined {
  if (typeof cell === 'string') return cell.trim() === '' ? undefined : { id: `s:${cell}`, name: cell, value: cell };
  // `String(-0)` is "0": SameValueZero holds 0 and -0 as one value, and so does the id
  if (typeof cell === 'number') return Number.isFinite(cell) ? { id: `n:${String(cell)}`, name: String(cell), value: cell } : undefined;
  if (typeof cell === 'boolean') return { id: `b:${String(cell)}`, name: String(cell), value: cell };
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) return { id: `d:${String(cell.getTime())}`, name: cellString(cell), value: cell };
  return undefined;
}

/** The distinct groups of a set of cells, by identity, in the order they first appear. */
function distinctGroups(cells: readonly unknown[]): GroupCell[] {
  const found = new Map<string, GroupCell>();
  for (const cell of cells) {
    const group = groupCell(cell);
    if (group !== undefined && !found.has(group.id)) found.set(group.id, group);
  }
  return [...found.values()];
}

/** The library's one total order over cells (`compareSortValues`): numbers ascending, then dates ascending, then booleans, then text by code unit. */
const ASCENDING = { dir: 'asc', absent: 'last' } as const;

/**
 * THE ORDER GROUPS ARE DRAWN IN, one owner — which sub-slot and which hue each
 * group takes. A FULL ORDER GIVEN (the frame's fold of the `group` channel over
 * the unfiltered table, `ChartDomain.groups`) comes first, as given, so a group
 * keeps its sub-slot and its hue across filters, updates and every layer on
 * the frame; then any group the cells hold that it does not name, SORTED by the
 * library's one total order. With no order given, the groups sorted — never
 * the order rows arrive in, so reversing the rows moves nothing. (A sorted
 * order is stable under reordering, not under a filter: a group filtered away
 * gives up its place. Only a given order keeps it, which is why the frame
 * hands one.)
 */
export function groupOrder(given: readonly string[] | undefined, cells: readonly unknown[]): readonly string[] {
  const named = (given ?? []).filter((name) => name.trim() !== '');
  const order = [...new Set(named)];
  const rest = distinctGroups(cells).filter((group) => !order.includes(group.name));
  rest.sort((a, b) => compareSortValues(a.value, b.value, ASCENDING));
  for (const group of rest) if (!order.includes(group.name)) order.push(group.name);
  return order;
}

/** The groups of a set of cells, in drawing order (`groupOrder`), with what cannot be drawn: rows naming none, and values that print alike. */
export function readGroups(field: string, cells: readonly unknown[], given?: readonly string[]): GroupRead {
  const ids = new Map<string, string>();
  const byName = new Map<string, unknown>();
  let missing = 0;
  let alike: readonly [unknown, unknown] | undefined;
  for (const cell of cells) {
    const group = groupCell(cell);
    if (group === undefined) missing += 1;
    else if (!ids.has(group.id)) {
      if (alike === undefined && byName.has(group.name)) alike = [byName.get(group.name), group.value];
      ids.set(group.id, group.name);
      byName.set(group.name, group.value);
    }
  }
  const names = groupOrder(given, cells);
  return { field, names, absent: names.filter((name) => !byName.has(name)), missing, ...(alike === undefined ? {} : { alike }), ids };
}

/** The group a cell is in, by its identity — `undefined` for a cell naming no group, or one this read does not hold. */
export function groupOf(read: GroupRead, cell: unknown): string | undefined {
  const group = groupCell(cell);
  return group === undefined ? undefined : read.ids.get(group.id);
}

/** Names as a sentence lists them: `2023`, `2023 and 2024`, `2023, 2024 and 2025`. */
export function groupWords(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** A value with its type, as a refusal tells two alike values apart: `1 (a number)`, `"1" (text)`. */
function typedWords(value: unknown): string {
  if (typeof value === 'string') return `"${value}" (text)`;
  if (typeof value === 'number') return `${String(value)} (a number)`;
  if (typeof value === 'boolean') return `${String(value)} (true or false)`;
  return `${cellString(value)} (a date)`;
}

/**
 * Why the chart is not drawn, or `undefined` when it can draw its groups. Two
 * reasons, both in words: two different values that PRINT ALIKE (a reader could
 * not tell their bars, colours or key entries apart, so the chart will not
 * draw them as two groups nor merge them into one), and more groups than the
 * palette can tell apart.
 */
export function groupRefusal(read: GroupRead, chart: string): string | undefined {
  if (read.alike !== undefined) {
    const [a, b] = read.alike;
    return `"${read.field}" holds ${typedWords(a)} and ${typedWords(b)}, which print alike — a ${chart} names each group by how it prints, so the two would read as one. Give the column one type.`;
  }
  if (read.names.length <= MAX_GROUPS) return undefined;
  return `${read.names.length} groups in "${read.field}" — a ${chart} draws at most ${MAX_GROUPS} groups, one colour each. Bind group to a column with at most ${MAX_GROUPS} values, or narrow the rows to ${MAX_GROUPS} of its values.`;
}

/** The sentence for the rows that name no group, which are not drawn; `undefined` when every row names one. */
export function missingGroupNote(read: GroupRead, noun: readonly [one: string, many: string]): string | undefined {
  if (read.missing === 0) return undefined;
  const subject = read.missing === 1 ? `1 ${noun[0]} has` : `${read.missing} ${noun[1]} have`;
  return `${subject} no value in "${read.field}" and ${read.missing === 1 ? 'is' : 'are'} not drawn.`;
}

/** The sentence for the groups past the last dash, which are drawn solid; `undefined` when every group has a dash of its own. */
export function dashNote(read: GroupRead): string | undefined {
  const past = read.names.slice(GROUP_DASHES.length);
  if (past.length === 0) return undefined;
  return `${groupWords(past)} ${past.length === 1 ? 'is' : 'are'} drawn with a solid outline like ${read.names[0]!} — only ${GROUP_DASHES.length} dashes stay distinct; colour and the key tell them apart.`;
}

/** The ink a group wears: the host's `colorOf` where it gave one, the group palette's hue for its place otherwise. */
export function groupInk(read: GroupRead, name: string, colorOf?: (name: string) => string): string {
  return colorOf ? colorOf(name) : GROUP_INKS[read.names.indexOf(name)]!;
}

/** The dash a group's outline takes: its place's dash, solid past the last. */
export function groupDash(read: GroupRead, name: string): string {
  return GROUP_DASHES[read.names.indexOf(name)] ?? '';
}

/** What a grouped chart adds to its accessible name: `, grouped by year: 2023 and 2024`, and the groups it holds no row for. */
export function groupedName(read: GroupRead): string {
  if (read.names.length === 0) return `, grouped by ${read.field}: no group drawn`;
  const absent = read.absent.length === 0 ? '' : ` (no rows for ${groupWords(read.absent)})`;
  return `, grouped by ${read.field}: ${groupWords(read.names)}${absent}`;
}

/** The most repeated marks a note names one by one; the rest are counted. */
const REPEATS_NAMED = 5;

/**
 * ONE MARK PER PLACE: the first item for each place in the order given, and
 * every later one for a place already taken. A chart that never aggregates
 * (the transform-ownership rule) cannot sum two rows into one bar, so it draws
 * the first — what an ungrouped bar shows for a repeated category — and the
 * rest are said (`repeatNote`), never dropped in silence.
 */
export function firstOfEach<T>(items: readonly T[], placeOf: (item: T) => string): { readonly kept: readonly T[]; readonly repeated: readonly T[] } {
  const seen = new Set<string>();
  const kept: T[] = [];
  const repeated: T[] = [];
  for (const item of items) {
    const place = placeOf(item);
    if (seen.has(place)) repeated.push(item);
    else {
      seen.add(place);
      kept.push(item);
    }
  }
  return { kept, repeated };
}

/** The sentence for marks that repeat a place already drawn, naming them (`East · 2024: 9`); `undefined` when none repeats. */
export function repeatNote(repeated: readonly string[], noun: readonly [one: string, many: string], place: string): string | undefined {
  if (repeated.length === 0) return undefined;
  const one = repeated.length === 1;
  const shown = repeated.slice(0, REPEATS_NAMED);
  const more = repeated.length - shown.length;
  const list = more === 0 ? groupWords(shown) : `${shown.join(', ')} and ${more} more`;
  return `${one ? `1 ${noun[0]} repeats` : `${repeated.length} ${noun[1]} repeat`} a ${place} already drawn and ${one ? 'is' : 'are'} not drawn (the first is): ${list}.`;
}
