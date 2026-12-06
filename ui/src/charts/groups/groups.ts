/**
 * THE GROUP CHANNEL'S RULES, one owner: which group values a chart draws and
 * in what order, how many rows name none, how many groups a chart can tell
 * apart, and the ink and dash each group wears. Read by the grouped bar
 * (`../VizBar.tsx`), the overlaid histogram (`../VizHistogram.tsx`), their
 * keys (`./GroupKey.tsx`) and their adapters' words (`../../contract/layers`).
 */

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

/** The groups a chart was handed: the bound field, its values in drawing order, and how many rows name none. */
export interface GroupRead {
  readonly field: string;
  /** In the order each value first appears in the rows, so a group keeps one place in every category. */
  readonly names: readonly string[];
  /** Rows whose group cell holds no value: counted and said, never drawn and never put in a group of their own. */
  readonly missing: number;
}

/**
 * THE FIELD A MARK'S GROUPS COME FROM: the column bound on the `group`
 * channel, or none. The bar and the histogram draw by it, and their adapters'
 * words and keys name the same groups.
 */
export function groupFieldOf(encodings: Readonly<Record<string, string>>): string | undefined {
  return encodings['group'];
}

/** A group cell as its name: a non-empty string, a finite number or a boolean. Anything else (null, an empty string, an object) names no group. */
export function groupName(cell: unknown): string | undefined {
  if (typeof cell === 'string') return cell.trim() === '' ? undefined : cell;
  if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : undefined;
  if (typeof cell === 'boolean') return String(cell);
  return undefined;
}

/** The groups of a set of cells, in first-appearance order, and how many name none. */
export function readGroups(field: string, cells: readonly unknown[]): GroupRead {
  const names: string[] = [];
  const seen = new Set<string>();
  let missing = 0;
  for (const cell of cells) {
    const name = groupName(cell);
    if (name === undefined) missing += 1;
    else if (!seen.has(name)) {
      seen.add(name);
      names.push(name);
    }
  }
  return { field, names, missing };
}

/** Names as a sentence lists them: `2023`, `2023 and 2024`, `2023, 2024 and 2025`. */
export function groupWords(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** Why the chart is not drawn, when it was handed more groups than it can tell apart; `undefined` when it can draw them. */
export function tooManyGroups(read: GroupRead, chart: string): string | undefined {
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

/** What a grouped chart adds to its accessible name: `, grouped by year: 2023 and 2024`. */
export function groupedName(read: GroupRead): string {
  return `, grouped by ${read.field}: ${read.names.length === 0 ? 'no group drawn' : groupWords(read.names)}`;
}
