import type { FrameSeriesKey } from '../../charts/lineLegend/frameKey.js';
import { groupDash, groupInk, groupedName, type GroupRead } from '../../charts/groups/groups.js';
import type { GroupPlan } from '../../charts/groups/plan.js';
import { countWords } from './laws.js';

/**
 * A BAR OR HISTOGRAM LAYER IN WORDS (its `describe`): its marks counted, and,
 * where it binds `group`, what its plan draws (`../../charts/groups/plan.ts`,
 * the one the chart draws by): the marks drawn, the groups they are in, what
 * is not drawn and why — or the sentence it is refused in.
 */
export function markWords(total: number, plan: GroupPlan<unknown> | undefined, noun: readonly [one: string, many: string]): string {
  if (plan === undefined) return countWords(total, `one ${noun[0]}`, noun[1]);
  if (plan.refused !== undefined) return `no ${noun[1]} drawn: ${plan.refused}`;
  return `${countWords(plan.marks.length, `one ${noun[0]}`, noun[1])}${groupedName(plan.read)}${plan.notes.map((note) => `; ${note}`).join('')}`;
}

/**
 * THE KEY A FRAME DRAWS BESIDE THE PLOT for a grouped layer (its `seriesKey`):
 * each group's name and ink, and its dash for an outline, in the order the
 * chart draws them. None where the layer binds no group, draws none, or is
 * refused.
 */
export function groupSeriesKey(plan: GroupPlan<unknown> | undefined, colorOf: ((name: string) => string) | undefined, outline: boolean): FrameSeriesKey | undefined {
  if (plan === undefined || plan.read.names.length === 0 || plan.refused !== undefined) return undefined;
  const read: GroupRead = plan.read;
  const ink = (name: string | undefined): string => groupInk(read, name!, colorOf);
  // one key for the frame, headed by the grouped column: every grouped layer draws its groups in the frame's one order
  const shared = { names: read.names, colorOf: ink, heading: read.field };
  return outline ? { ...shared, dashOf: (name: string) => groupDash(read, name) } : shared;
}
