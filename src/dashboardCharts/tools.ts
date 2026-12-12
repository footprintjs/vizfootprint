import { createToolNameMap, type VizToolNameStyle } from '../agent/toolNames.js';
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
export type ChartRefusal = { readonly status: 'refused'; readonly reason: string };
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

const why = {
  compare: 'Bars compare the same measure across categories. Grouped bars split each category using a common scale.',
  distribution: 'A histogram shows how many observations fall in each range. All groups use the same boundaries.',
  correlation: 'A signed heatmap compares pairs of numeric fields on the same rows. Correlation does not establish cause.',
};
export const dashboardChartSkill = [
  'Use viz.add_chart only when the user wants a new chart. Choose compare for category or grouped comparisons,',
  'distribution for bins or spread, and correlation for linear relationships between numeric measurements.',
  'Match the question to the registered fields and aggregation. Ask if more than one recipe fits.',
  'Use viz.remove_chart only for a named visible panel. A proposal is pending until the viewer approves it.',
  'Never infer an anomaly, significance or a cause from one of these descriptive charts.',
].join(' ');
const refuse = (reason: string): ChartRefusal => ({ status: 'refused', reason });
const stale = () => refuse('The dashboard changed or access expired. Request a new preview.');
const spent = () => refuse('This proposal has already been answered.');

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
function argsOf(input: unknown): { id?: string; goal?: string } | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const args: { id?: string; goal?: string } = {};
  for (const key of Reflect.ownKeys(input)) {
    if (key !== 'id' && key !== 'goal') return;
    const value = Object.getOwnPropertyDescriptor(input, key)?.value;
    if (typeof value !== 'string' || !value) return;
    args[key] = value;
  }
  return args;
}

/** One port per authorized catalog. Rebuild on catalog, owner or field grant changes. */
export function dashboardChartTools(host: DashboardChartHost): DashboardChartPort {
  const namespace = host.namespace ?? 'viz';
  const map = createToolNameMap(namespace, host.names ?? 'dotted', [{name:'add_chart'}, {name:'remove_chart'}]);
  const ADD = map.encode(namespace + '.add_chart'), REMOVE = map.encode(namespace + '.remove_chart');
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
    } catch { return undefined; }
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
        const data = project(snap, recipe) ?? null;
        if (snap.revision !== read()?.revision) return [];
        panels.push({ recipe: structuredClone(recipe), data });
      }
      return panels;
    },
    prepare(name, input) {
      const args = argsOf(input);
      const adding = name === ADD;
      if (!args || !(adding ? args.goal : name === REMOVE && args.id && !args.goal)) return refuse('Invalid chart request.');
      const snap = read();
      if (!snap) return stale();
      const { revision } = snap;
      const before = Object.freeze([...snap.visible]);
      if (adding && before.length >= 6) return refuse('Remove a panel before adding another.');
      const matches = recipes.filter(r => (args.id === undefined || args.id === r.id) &&
        (adding ? r.goal === args.goal && !before.includes(r.id) : before.includes(r.id)));
      if (matches.length !== 1) return refuse(matches.length ? 'Choose one matching recipe by id.' : 'That chart is not available for this action.');
      const recipe = matches[0]!, { id, title } = recipe;
      if (adding && !project(snap, recipe)) return refuse('No complete usable data for this chart.');
      if (revision !== read()?.revision) return stale();
      const after = Object.freeze(adding ? [...before, id] : before.filter(v => v !== id));
      const action = adding ? 'add' : 'remove';
      const change: ChartChange = Object.freeze({ revision, action, id, before, after });
      let answered = false;
      return {
        status: 'ready',
        result: Object.freeze({ status: 'awaiting-viewer', action, id, title,
          why: adding ? why[recipe.goal] : 'Remove only this panel. The underlying data and filters stay in place.' }),
        decline() {
          if (answered) return spent();
          answered = true;
          return { status: 'declined' };
        },
        async approve() {
          if (answered) return spent();
          answered = true;
          const current = read();
          if (current?.revision !== revision || !same(current.visible, before) ||
              (adding && !project(current, recipe)) || read()?.revision !== revision) return stale();
          try {
            const applied = await host.commit(change);
            if (applied === true) return { status: 'applied', change };
            if (applied === false) return stale();
          } catch { /* A missing acknowledgement does not prove there was no write. */ }
          return { status: 'unknown', reason: 'Refresh the dashboard to check the outcome before requesting another change.' };
        },
      };
    },
  };
}
