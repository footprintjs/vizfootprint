/** WHICH TOOLS OF VIZ ARE ACTIONS: those that do something, be it a commit, another place in the log or a bookmark. The others only look. */
import type { VizTool } from '../agent/index.js';
import { withoutFork } from '../agent/toolMenu/withoutFork.js';

/** What each does, in one line. A list keeps it with every step, so it is short. An assistant that has only the list reads this first. */
export const ACTIONS: ReadonlyMap<string, string> = new Map([
  ['dispatch', 'Does one thing on the dashboard: picks values or a range on a chart (that filters the others), clears a pick, puts a column on an axis, changes words or links.'],
  ['declare_analysis', 'Runs a calculation over the rows picked now: a declared one by its id, or your own formula for a new column.'],
  ['fork', 'Goes back to an earlier step. What you do next starts a new path there, and the old one stays.'],
  ['bookmark', 'Marks this moment with a name, to come back to it.'],
  ['step', 'Goes one step back or forward in the history, or to any step. Nothing is deleted.'],
  ['paths', 'Lists, switches, names, hides or brings over the paths of the history. Nothing is ever deleted.'],
  ['propose_chart', 'Proposes a new chart. It costs a little of the test budget.'],
  ['note', 'Writes a finding into the notes of the dashboard, or writes one again.'],
  ['clear_all', 'Clears every pick on all charts at once.'],
  ['open', 'Brings one chart to the front.'],
]);

/** These take away what others have picked, and do not name it. So an assistant has to know first how the dashboard stands now. */
export const SWEEPING: ReadonlySet<string> = new Set(['clear_all', 'step', 'fork', 'paths']);

/** The same for those that only look something up. */
export const LOOKS: ReadonlyMap<string, string> = new Map([
  ['whats_here', 'Says what the dashboard shows now: charts (views), columns, picks (activeSelections), calculations (analyses), notes, paths. Before you act, look with this name and the input {}.'],
  ['why', 'Says why a column, a pick or a chart is as it is, and which steps made it so.'],
  ['compare', 'Compares two paths or steps: what differs, and how many rows each keeps.'],
  ['chart_kinds', 'Lists the kinds of charts, and what each takes.'],
  ['rows', 'Reads the rows of a chart or a table under the picks of now, in the order you say.'],
  ['selection_changes', 'Reads the picks of single values that came after the marker of an earlier answer, or all of them without one.'],
  ['hover', 'Counts the rows of a mark, a column or a chart in one call, and points at it. It picks nothing.'],
]);

/** The form of `dispatch` is so long that a list shows it only to one who looks for it by name. So the long text for a model goes with it. */
export function takesOf(tool: string, its: VizTool): unknown {
  if (tool !== 'dispatch') return its.inputSchema;
  const { description, inputSchema } = withoutFork(its);
  return { description, ...inputSchema };
}
