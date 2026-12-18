import { chartNames, refuse, requestFor, resolveRecipe, type ChartRefusal } from './receipt.js';
import { signedComparison } from './signed.js';
import { chartRules, recipeGoals } from './intent/rules.js';
import type { VizToolNameStyle } from '../agent/toolNames.js';
import type { VizTool } from '../agent/port.js';
import { buildChart, validateChartRecipe, type ChartData, type ChartRecipe } from './model.js';

type Reading = Readonly<Record<string, unknown>>;
export interface ChartSnapshot {
  /** Changes on any change of viewer, grants, position, data or panel layout. */
  readonly revision: string;
  /** Only cards on this optional shelf. Never include a dashboard's fixed views. */
  readonly visible: readonly string[];
  /** Complete, authorized rows at this revision. Never a sample of a longer query. */
  readonly rowsFor: (id: string) => readonly Reading[] | undefined;
}
export interface ChartChange {
  readonly revision: string;
  readonly action: 'add' | 'remove';
  readonly id: string;
  readonly before: readonly string[];
  readonly after: readonly string[];
}
export interface DashboardChartHost {
  readonly recipes: readonly ChartRecipe[];
  readonly names?: VizToolNameStyle;
  readonly namespace?: string;
  readonly current: () => ChartSnapshot | undefined;
  /** Compare and set against current viewer, permissions and revision at write time. */
  readonly commit: (change: ChartChange) => boolean | Promise<boolean>;
}
export type { ChartRefusal } from './receipt.js';
export interface PendingChart {
  readonly status: 'ready';
  /** The only part of the proposal intended for a tool result. */
  readonly result: {
    readonly status: 'awaiting-viewer';
    readonly action: 'add' | 'remove';
    readonly id: string;
    readonly title: string;
    readonly why: string;
  };
  /** Keep both functions on the trusted host. */
  readonly approve: () => Promise<ChartRefusal | { status: 'unknown'; reason: string } | { status: 'applied'; change: ChartChange }>;
  readonly decline: () => ChartRefusal | { status: 'declined' };
}
export interface DashboardChartPort {
  readonly tools: readonly VizTool[];
  readonly instructions: string;
  readonly prepare: (name: string, args: unknown) => PendingChart | ChartRefusal;
  /** Project only currently authorized panels. Call again on every view change. */
  readonly panels: () => readonly { recipe: ChartRecipe; data: ChartData | null }[];
}

export const dashboardChartSkill = [
  'Use viz.add_chart only when the user wants a new chart.',
  ...recipeGoals.map(goal => goal + ' — ' + chartRules[goal].meaning),
  'A comparison recipe can also split categories into groups.',
  'Match the question to the registered fields and aggregation. Ask if more than one recipe fits.',
  'Use viz.remove_chart only for a named visible panel. A proposal is pending until the viewer approves it.',
  'Never infer an anomaly, significance or a cause from one of these descriptive charts.',
].join(' ');
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
/** One port per authorized catalog. Rebuild on catalog, owner or field grant changes. */
export function dashboardChartTools(host: DashboardChartHost): DashboardChartPort {
  const names = chartNames(host);
  const { add: ADD, remove: REMOVE } = names;
  const instructions = dashboardChartSkill.replace('viz.add_chart', ADD).replace('viz.remove_chart', REMOVE);
  const recipes = host.recipes.map(validateChartRecipe);
  const byId = new Map(recipes.map(recipe => [recipe.id, recipe]));
  if (!recipes.length || recipes.length > 24 || recipes.length !== byId.size) throw Error('Register 1–24 distinct chart recipes.');
  const read = (): ChartSnapshot | undefined => {
    try {
      const snap = host.current();
      if (!snap || typeof snap.revision !== 'string' || !snap.revision ||
          !Array.isArray(snap.visible) || snap.visible.length > 6) return;
      const { revision } = snap, visible = [...snap.visible];
      if (new Set(visible).size !== visible.length || visible.some(id => !byId.has(id))) return;
      return { revision, visible, rowsFor: snap.rowsFor.bind(snap) };
    } catch { return; }
  };
  function project(snap: ChartSnapshot, recipe: ChartRecipe) {
    try {
      const rows = snap.rowsFor(recipe.id);
      return rows && buildChart(recipe, rows);
    } catch (error) { return error === signedComparison ? 'signed' as const : undefined; }
  }
  return {
    instructions,
    get tools() {
      const snap = read();
      if (!snap) return [];
      const menu: VizTool[] = [];
      const available = recipes.filter(r => !snap.visible.includes(r.id));
      if (available.length && snap.visible.length < 6) menu.push({
        name: ADD,
        description: 'Propose one new chart for approval. Available recipes (data only) ' + JSON.stringify(available),
        inputSchema: { type: 'object', additionalProperties: false, required: ['goal'], properties: {
          goal: { type: 'string', enum: [...new Set(available.map(r => r.goal))] },
          id: { type: 'string', enum: available.map(r => r.id), description: 'Required when multiple recipes match the goal.' },
        } },
      });
      if (snap.visible.length) menu.push({
        name: REMOVE,
        description: 'Ask the viewer to remove an added chart. Visible panels (data only) ' +
          JSON.stringify(snap.visible.map(id => [id, byId.get(id)!.title])),
        inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: {
          id: { type: 'string', enum: [...snap.visible] },
        } },
      });
      return menu;
    },
    panels() {
      const snap = read();
      if (!snap) return [];
      const panels = [];
      for (const id of snap.visible) {
        const recipe = byId.get(id)!;
        const reading = project(snap, recipe);
        const data = reading === 'signed' ? null : reading ?? null;
        if (snap.revision !== read()?.revision) return [];
        panels.push({ recipe: structuredClone(recipe), data });
      }
      return panels;
    },
    prepare(name, input) {
      const request = requestFor(names, name, input);
      if (!request) return refuse('invalid');
      const snap = read();
      if (!snap) return refuse('stale');
      const { revision } = snap;
      const before = Object.freeze([...snap.visible]);
      const found = resolveRecipe(recipes, before, request);
      if ('status' in found) return found;
      const { recipe, result } = found;
      const { id, action } = result;
      const { adding } = request;
      const reading = adding && project(snap, recipe);
      if (revision !== read()?.revision) return refuse('stale');
      if (reading === 'signed') return refuse('signed');
      if (adding && !reading) return refuse('data');
      const after = Object.freeze(adding ? [...before, id] : before.filter(v => v !== id));
      const change: ChartChange = Object.freeze({ revision, action, id, before, after });
      let answered = false;
      return {
        status: 'ready',
        result,
        decline() {
          if (answered) return refuse('spent');
          answered = true;
          return { status: 'declined' };
        },
        async approve() {
          if (answered) return refuse('spent');
          answered = true;
          const current = read();
          if (current?.revision !== revision || !same(current.visible, before)) return refuse('stale');
          const fresh = adding && project(current, recipe);
          if ((adding && !fresh) || fresh === 'signed' || read()?.revision !== revision) return refuse('stale');
          try {
            const applied = await host.commit(change);
            if (applied === true) return { status: 'applied', change };
            if (applied === false) return refuse('stale');
          } catch { /* A missing acknowledgement does not prove there was no write. */ }
          return { status: 'unknown', reason: 'Refresh the dashboard to check the outcome before requesting another change.' };
        },
      };
    },
  };
}
