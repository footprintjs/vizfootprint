/**
 * THE GROUP CHANNEL'S RULES, one owner: what a group IS (its value, with its
 * type), which groups a chart draws and in what order, how many rows name
 * none, how many groups a chart can tell apart, and the ink and dash each
 * group wears. Read by the grouped bar (`../VizBar.tsx`), the overlaid
 * histogram (`../VizHistogram.tsx`), their keys (`./GroupKey.tsx`), their
 * adapters' words (`../../contract/layers`) and the frame that hands every
 * layer one order (`../../contract/renderers.tsx`).
 */
import { cellString } from 'vizfootprint/data';
import { GROUP_CHANNEL, groupList, groupValueOf } from 'vizfootprint/def';
import { numberText } from '../../primitives/amount.js';
import { TOKEN_VARS, type CompleteThemeTokens } from '../../theme/tokens.js';

/** The channel a mark's groups are bound on (the library's one name for it). */
export { GROUP_CHANNEL };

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
const groupTokens = [
  'groupBlue', 'groupOrange', 'groupAqua', 'groupYellow',
  'groupMagenta', 'groupGreen', 'groupViolet', 'groupRed',
] as const;
export const GROUP_INKS: readonly string[] = Object.freeze(groupTokens.map(key => `var(${TOKEN_VARS.colors[key]})`));

/**
 * THE DASHES AN OUTLINE TAKES, in order, so overlapping outlines are told
 * apart by more than colour: solid, dashed, dotted, dash-dot. Four is as many
 * as stay distinct at a 1.5px stroke; a group past the fourth is drawn solid,
 * and the chart says so (`dashNote`).
 */
export const GROUP_DASHES: readonly string[] = Object.freeze(['', '6 3', '2 3', '8 3 2 3']);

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
  /** Rows whose group cell holds no value (null or undefined): counted and said, never drawn. */
  readonly missing: number;
  /** Rows whose group cell is empty or blank text: a value, but none a key could show — counted and said as such, never drawn. */
  readonly empty: number;
  /** Rows whose group cell is a value no group stands for (NaN, an infinity, an invalid date): counted, and named as they are. */
  readonly unplaceable: { readonly rows: number; readonly names: readonly string[] };
  /** The first cell that is no category at all (an object, an array), as written: the chart is refused. */
  readonly refused?: string;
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
 * THE ORDER GROUPS ARE DRAWN IN, one owner — which sub-slot and which hue each
 * group takes. A FULL ORDER GIVEN (`ChartDomain.groups`: the frame's fold of
 * the `group` channel over the unfiltered table, a list whatever the column's
 * type) comes first, as given, so a group keeps its sub-slot and its hue
 * across filters, updates and every layer on the frame; then any group the
 * cells hold that it does not name, in the library's one sorted order
 * (`groupList`). With no order given — a host that passes rows by hand with no
 * domain — the groups sorted: reversing the rows moves nothing, but a group a
 * filter removed gives up its place, which is why the host hands a list.
 */
export function groupOrder(given: readonly string[] | undefined, cells: readonly unknown[]): readonly string[] {
  const order = [...new Set((given ?? []).filter((name) => name.trim() !== ''))];
  return [...order, ...groupList(cells).filter((name) => !order.includes(name))];
}

/** The groups of a set of cells, in drawing order (`groupOrder`), with what cannot be drawn and why. */
export function readGroups(field: string, cells: readonly unknown[], given?: readonly string[]): GroupRead {
  const ids = new Map<string, string>();
  const byName = new Map<string, unknown>();
  let missing = 0;
  let empty = 0;
  let unplaceable = 0;
  const unplaced: string[] = [];
  let refused: string | undefined;
  let alike: readonly [unknown, unknown] | undefined;
  for (const cell of cells) {
    const group = groupValueOf(cell);
    if (group.kind === 'absent') missing += 1;
    else if (group.kind === 'empty') empty += 1;
    else if (group.kind === 'unplaceable') {
      unplaceable += 1;
      if (!unplaced.includes(group.name)) unplaced.push(group.name);
    } else if (group.kind === 'refused') refused ??= group.name;
    else if (!ids.has(group.id)) {
      if (alike === undefined && byName.has(group.name)) alike = [byName.get(group.name), group.value];
      ids.set(group.id, group.name);
      byName.set(group.name, group.value);
    }
  }
  const names = groupOrder(given, cells);
  return {
    field,
    names,
    absent: names.filter((name) => !byName.has(name)),
    missing,
    empty,
    unplaceable: { rows: unplaceable, names: unplaced },
    ...(refused === undefined ? {} : { refused }),
    ...(alike === undefined ? {} : { alike }),
    ids,
  };
}

/** The group a cell is in, by its identity — `undefined` for a cell naming no group, or one this read does not hold. */
export function groupOf(read: GroupRead, cell: unknown): string | undefined {
  const group = groupValueOf(cell);
  return group.kind === 'group' ? read.ids.get(group.id) : undefined;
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
  if (typeof value === 'bigint') return `${String(value)} (a big integer)`;
  return `${cellString(value)} (a date)`;
}

/** The most characters of a refused value a sentence shows. */
const SHOWN = 40;

/**
 * Why the chart is not drawn, or `undefined` when it can draw its groups.
 * Three reasons, each in words: a value that is NO CATEGORY (an object or an
 * array: there is no group it could name), two different values that PRINT
 * ALIKE (a reader could not tell their bars, colours or key entries apart, so
 * the chart will not draw them as two groups nor merge them into one), and
 * more groups than the palette can tell apart.
 */
export function groupRefusal(read: GroupRead, chart: string): string | undefined {
  if (read.refused !== undefined) {
    const shown = read.refused.length > SHOWN ? `${read.refused.slice(0, SHOWN)}…` : read.refused;
    return `"${read.field}" holds ${shown}, which is not a category — a group value must be text, a number, a boolean or a date.`;
  }
  const alike = alikeRefusal(read, chart);
  if (alike !== undefined) return alike;
  if (read.names.length <= MAX_GROUPS) return undefined;
  return `${numberText(read.names.length)} groups in "${read.field}" — a ${chart} draws at most ${MAX_GROUPS} groups, one colour each. Bind group to a column with at most ${MAX_GROUPS} values, or show at most ${MAX_GROUPS} of its values: narrowing the rows does that only when the group channel is not folded or is folded over the rows (basis 'rows'), since a fold over the table counts every value it holds.`;
}

/**
 * THE SENTENCES FOR THE ROWS NO GROUP STANDS FOR, which are not drawn — each
 * in its own true words, so a present value is never called missing: no value
 * (null), empty text, and a value no group can stand for, named as it is
 * (`NaN`, `Infinity`, `Invalid Date`). Empty when every row names a group.
 */
export function unplacedNotes(read: GroupRead, noun: readonly [one: string, many: string]): string[] {
  const rows = (count: number, what: string): string => `${count === 1 ? `1 ${noun[0]} has` : `${numberText(count)} ${noun[1]} have`} ${what} and ${count === 1 ? 'is' : 'are'} not drawn.`;
  return [
    read.missing === 0 ? undefined : rows(read.missing, `no value in "${read.field}"`),
    read.empty === 0 ? undefined : rows(read.empty, `empty text in "${read.field}"`),
    read.unplaceable.rows === 0 ? undefined : rows(read.unplaceable.rows, `a value in "${read.field}" that no group can stand for (${groupWords(read.unplaceable.names)})`),
  ].filter((note): note is string => note !== undefined);
}

/** Why two values that print alike cannot be drawn as groups, or `undefined` when no two do. Asked per chart, and by a frame across its layers. */
export function alikeRefusal(read: GroupRead, chart: string): string | undefined {
  if (read.alike === undefined) return undefined;
  const [a, b] = read.alike;
  return `"${read.field}" holds ${typedWords(a)} and ${typedWords(b)}, which print alike — a ${chart} names each group by how it prints, so the two would read as one. Give the column one type.`;
}

/** The sentence for the groups past the last dash, which are drawn solid; `undefined` when every group has a dash of its own. */
export function dashNote(read: GroupRead): string | undefined {
  const past = read.names.slice(GROUP_DASHES.length);
  if (past.length === 0) return undefined;
  return `${groupWords(past)} ${past.length === 1 ? 'is' : 'are'} drawn with a solid outline like ${read.names[0]!} — only ${GROUP_DASHES.length} dashes stay distinct; colour and the key tell them apart.`;
}

/** CSS colour in drawing order. A standalone table may supply fallback colours for use without a stylesheet. */
export function groupColor(
  names: readonly string[], name: string, colorOf?: (name: string) => string, fallback?: CompleteThemeTokens['colors'],
): string | undefined {
  const index = names.indexOf(name);
  const key = groupTokens[index];
  if (!key) return undefined;
  if (colorOf) return colorOf(name);
  return fallback ? `var(${TOKEN_VARS.colors[key]}, ${fallback[key]})` : GROUP_INKS[index];
}

/** A chart has already checked the group limit and resolved this name. */
export function groupInk(read: GroupRead, name: string, colorOf?: (name: string) => string): string {
  return groupColor(read.names, name, colorOf)!;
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
  const list = more === 0 ? groupWords(shown) : `${shown.join(', ')} and ${numberText(more)} more`;
  return `${one ? `1 ${noun[0]} repeats` : `${numberText(repeated.length)} ${noun[1]} repeat`} a ${place} already drawn and ${one ? 'is' : 'are'} not drawn (the first is): ${list}.`;
}
