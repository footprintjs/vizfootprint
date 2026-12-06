import type { FrameSeriesKey } from '../../charts/lineLegend/frameKey.js';
import { groupDash, groupFieldOf, groupInk, groupedName, missingGroupNote, readGroups, tooManyGroups, type GroupRead } from '../../charts/groups/groups.js';
import type { RenderRow } from '../types.js';
import { countWords } from './laws.js';

/** The groups a layer's rows hold under its `group` binding, or none where it binds no group. */
function groupsOf(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>): GroupRead | undefined {
  const field = groupFieldOf(encodings);
  return field === undefined ? undefined : readGroups(field, rows.map((row) => row[field]));
}

/**
 * A BAR OR HISTOGRAM LAYER IN WORDS (its `describe`): its marks counted, and,
 * where it binds `group`, the groups it draws them in, the rows it does not
 * draw for naming none, or the sentence it is refused in for holding too many.
 */
export function markWords(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, noun: readonly [one: string, many: string], chart: string): string {
  const read = groupsOf(rows, encodings);
  if (read === undefined) return countWords(rows.length, `one ${noun[0]}`, noun[1]);
  const refused = tooManyGroups(read, chart);
  if (refused !== undefined) return `no ${noun[1]} drawn: ${refused}`;
  const missing = missingGroupNote(read, noun);
  return `${countWords(rows.length - read.missing, `one ${noun[0]}`, noun[1])}${groupedName(read)}${missing === undefined ? '' : `; ${missing}`}`;
}

/**
 * THE KEY A FRAME DRAWS BESIDE THE PLOT for a grouped layer (its `seriesKey`):
 * each group's name and ink, and its dash for an outline. None where the
 * layer binds no group, or holds more groups than it draws.
 */
export function groupSeriesKey(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>, colorOf: ((name: string) => string) | undefined, outline: boolean): FrameSeriesKey | undefined {
  const read = groupsOf(rows, encodings);
  if (read === undefined || read.names.length === 0 || tooManyGroups(read, '') !== undefined) return undefined;
  const ink = (name: string | undefined): string => groupInk(read, name!, colorOf);
  return outline ? { names: read.names, colorOf: ink, dashOf: (name) => groupDash(read, name) } : { names: read.names, colorOf: ink };
}
