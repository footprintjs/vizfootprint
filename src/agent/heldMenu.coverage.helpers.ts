/**
 * EVERY TOOL ON THE MENU, IN ONE OF TWO COLUMNS: the rows `heldAnswer.test.ts` runs against the port, shared with
 * a host that asks a person before a call lands (`ui/src/pointer/onScreen.menu.test.ts`), so both read one list.
 * A test helper: no package door hands it out.
 */
import type { InteractionSession } from '../session/index.js';
import { vizAsTools } from './index.js';
import type { VizGestureTool } from './gestures/menu.js';

export const GESTURES: VizGestureTool[] = ['step', 'clear_all', 'rows', 'open', 'hover'];
export const portOf = (session: InteractionSession) => vizAsTools(session, { gestures: GESTURES, chartKinds: true, notes: true });
export const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' };
export const MID = { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] };
export const person = (s: InteractionSession, value = 'Work') => s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause: { requestedBy: 'user', computedBy: 'user' } }, { as: 'user' });
export const CHART = { id: 'p1', spec: { mark: 'point', encoding: { x: { field: 'price' }, y: { field: 'rating' } } } };
/** One act on `main`, then a path `side` of `steps` more, and the session back on `main`: an adopt of `side` replays them. */
export async function aside(s: InteractionSession, steps = 1): Promise<void> {
  const first = await person(s, 'Formal');
  s.newPathAt((first as { commit: { id: string } }).commit.id, 'side', 'user');
  const acts = [MID, { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' }];
  for (const act of acts.slice(0, steps)) await s.dispatch({ ...act, cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });
  s.switchPath('main', 'user');
}
export const twoInForce = async (s: InteractionSession): Promise<void> => {
  await person(s, 'Formal');
  await s.dispatch({ ...MID, cause: { requestedBy: 'user', computedBy: 'user' } } as never, { as: 'user' });
};

/**
 * EVERY TOOL ON THE MENU, IN ONE OF TWO COLUMNS. A row is one call. `lands` is how many commits a plain `land()` of
 * it lands, and the test below reads that number from a run. A tool whose calls differ has a row for each kind.
 *
 * | lands a commit (a yes on every commit, a no as one gap and one act) | lands none (`NOTHING_TO_APPROVE`)                       |
 * |---------------------------------------------------------------------|---------------------------------------------------------|
 * | `dispatch` of an act that changes the picture                       | `dispatch` of a navigate to a view                      |
 * | `declare_analysis`                                                  | `fork`, `bookmark`                                      |
 * | `propose_chart` (two commits)                                       | `whats_here`, `why`, `compare`, `chart_kinds`           |
 * | `paths` adopt (one commit a replayed step)                          | `paths` list, switch, rename, new, archive, restore, discard |
 * | `clear_all` with something in force                                 | `clear_all` with nothing in force                       |
 * | `open` of a view not in front                                       | `open` of the view in front; `step`, `rows`, `hover`    |
 * | `note` (one commit, the note's words)                               |                                                         |
 */
export interface MenuCase {
  readonly what: string;
  readonly tool: string;
  readonly args: unknown;
  /** Commits a plain `land()` lands. */
  readonly lands: number;
  /** For a call that lands a commit: what a decline of it is filed under, and the gap's sentence after "declined by user". */
  readonly declined?: { readonly op: string; readonly target?: string; readonly what?: string };
  /** For a call that lands none: why, in the answer's words. */
  readonly why?: string;
  readonly setup?: (s: InteractionSession) => Promise<unknown>;
}
export const MENU: readonly MenuCase[] = [
  { what: 'a dispatch of a selection', tool: 'viz.dispatch', args: FORMAL, lands: 1, declined: { op: 'select', target: 'bar' } },
  { what: 'a declared analysis', tool: 'viz.declare_analysis', args: { analysisId: 'correlation' }, lands: 1, declined: { op: 'analyze', target: 'correlation' } },
  { what: 'a chart proposal', tool: 'viz.propose_chart', args: CHART, lands: 2, declined: { op: 'proposeChart', target: 'p1' } },
  { what: 'an adopt of a path of one step', tool: 'viz.paths', args: { action: 'adopt', name: 'side' }, lands: 1, declined: { op: 'adoptPath', target: 'side' }, setup: (s) => aside(s) },
  { what: 'an adopt of a path of two steps', tool: 'viz.paths', args: { action: 'adopt', name: 'side' }, lands: 2, declined: { op: 'adoptPath', target: 'side' }, setup: (s) => aside(s, 2) },
  { what: 'clear_all with two selections in force', tool: 'viz.clear_all', args: {}, lands: 1, declined: { op: 'select', target: 'selections:clear', what: 'clear_all, 1 step' }, setup: twoInForce },
  { what: 'clear_all with one selection in force', tool: 'viz.clear_all', args: {}, lands: 1, declined: { op: 'select', target: 'bar', what: 'clear_all, 1 step' }, setup: (s) => person(s, 'Formal') },
  { what: 'a note', tool: 'viz.note', args: { text: 'Prices fell.' }, lands: 1, declined: { op: 'describe', target: 'note:n1' } },
  { what: 'open of a view not in front', tool: 'viz.open', args: { viewId: 'scatter' }, lands: 2, declined: { op: 'navigate', target: 'layout:dashboard', what: 'open, 2 steps' } },

  { what: 'a read', tool: 'viz.whats_here', args: {}, lands: 0 },
  { what: 'why', tool: 'viz.why', args: { target: 'price' }, lands: 0 },
  { what: 'compare', tool: 'viz.compare', args: { a: 'main', b: 'main' }, lands: 0 },
  { what: 'a listing of chart kinds', tool: 'viz.chart_kinds', args: {}, lands: 0 },
  { what: 'a list of paths', tool: 'viz.paths', args: { action: 'list' }, lands: 0 },
  { what: 'a switch of path', tool: 'viz.paths', args: { action: 'switch', name: 'side' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a rename of a path', tool: 'viz.paths', args: { action: 'rename', name: 'side', newName: 'other' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a new path', tool: 'viz.paths', args: { action: 'new', commitId: 's1', name: 'third' }, lands: 0, setup: (s) => aside(s) },
  { what: 'an archive of a path', tool: 'viz.paths', args: { action: 'archive', name: 'side' }, lands: 0, setup: (s) => aside(s) },
  { what: 'a restore of a path', tool: 'viz.paths', args: { action: 'restore', name: 'side' }, lands: 0, setup: async (s) => { await aside(s); s.archivePath('side', { as: 'user' }); } },
  { what: 'a discard from a commit', tool: 'viz.paths', args: { action: 'discard', commitId: 's1' }, lands: 0, setup: twoInForce },
  { what: 'an adopt that names no path', tool: 'viz.paths', args: { action: 'adopt' }, lands: 0 },
  { what: 'a fork', tool: 'viz.fork', args: { fromCommitId: 's1' }, lands: 0, why: 'a fork lands no commit', setup: (s) => person(s) },
  { what: 'a bookmark', tool: 'viz.bookmark', args: { label: 'here' }, lands: 0, why: 'a bookmark lands no commit', setup: (s) => person(s) },
  { what: 'a dispatch of a navigate to a view', tool: 'viz.dispatch', args: { verb: 'navigate', viewId: 'bar' }, lands: 0, why: 'a navigate to a view lands no commit' },
  { what: 'a step', tool: 'viz.step', args: { to: 'back' }, lands: 0, setup: async (s) => { await person(s); await person(s, 'Party'); } },
  { what: 'rows', tool: 'viz.rows', args: { viewId: 'bar' }, lands: 0 },
  { what: 'a hover', tool: 'viz.hover', args: { viewId: null }, lands: 0 },
  { what: 'clear_all with nothing in force', tool: 'viz.clear_all', args: {}, lands: 0 },
  { what: 'open of the view in front', tool: 'viz.open', args: { viewId: 'scatter' }, lands: 0, setup: (s) => portOf(s).call('viz.open', { viewId: 'scatter' }) },
];

