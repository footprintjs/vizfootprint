import { cellOrderFromLayoutValue, cellOrderToLayoutValue, pathToRoot, type SessionView } from 'vizfootprint-ui';
import { contentName } from 'vizfootprint/def';
import { validateChartRecipe, type ChartChange, type ChartRecipe } from 'vizfootprint/dashboard-charts';

const scope = 'dashboard-charts';
const writing = new WeakSet<SessionView>();

/**
 * The session owns the order, the data owner owns access. Each entry names
 * the complete approved recipe, so a different measure under a reused id
 * cannot inherit an earlier approval. Six names fit the layout value limit.
 */
export function createDashboardChartHistory(view: SessionView, recipes: readonly ChartRecipe[]) {
  const byId = new Map<string, { title: string; name: string }>();
  const ids = new Map<string, string>();
  for (const input of recipes) {
    const recipe = validateChartRecipe(input);
    if (byId.has(recipe.id)) throw Error('Chart ids must be unique.');
    const name = contentName('revision', recipe);
    byId.set(recipe.id, { title: recipe.title, name });
    ids.set(name, recipe.id);
  }

  function decode(value: string | undefined): readonly string[] | undefined {
    if (value === undefined) return [];
    const names = cellOrderFromLayoutValue(value);
    if (names.length > 6 || cellOrderToLayoutValue(names) !== value ||
        new Set(names).size !== names.length || names.some(name => !ids.has(name))) return undefined;
    return names.map(name => ids.get(name)!);
  }

  const visible = () => decode(view.getState().layouts?.[scope]?.order);

  /** Chart identities only, never measurements. Resolve the note's point
   * with readNoteCitation before reading the layout at its commit. */
  function visibleAt(commitId: string): readonly string[] | undefined {
    const { commits, head } = view.getState();
    let order: string | undefined;
    for (const step of pathToRoot(commits, head)) {
      if (step.viewId === 'layout:' + scope && step.field === 'order') {
        if (typeof step.value !== 'string') return undefined;
        order = step.value;
      }
      if (step.id === commitId) return decode(order);
    }
    return undefined;
  }

  // Only use this callback from the host side of dashboardChartTools,
  // immediately after checking the live revision, permissions and source.
  async function commit(change: ChartChange): Promise<boolean> {
    const prior = visible();
    const recipe = byId.get(change.id);
    if (!prior || !recipe || writing.has(view) || !same(prior, change.before)) return false;
    const add = change.action === 'add';
    if (add === prior.includes(change.id)) return false;
    const next = add ? [...prior, change.id] : prior.filter(id => id !== change.id);
    if (next.length > 6 || !same(next, change.after)) return false;
    const value = cellOrderToLayoutValue(next.map(id => byId.get(id)!.name));
    const at = view.getState();
    const parent = at.cursor;
    writing.add(view);
    try {
      const result = await view.setLayoutNote({
        scope, prop: 'order', value,
        words: (add ? 'Added chart “' : 'Removed chart “') + recipe.title + '”',
      }, { at, as: 'user' });
      if (!result.ok) return false;
      const state = view.getState();
      const landed = state.commits.find(c => c.id === state.cursor);
      if (landed?.parent !== parent || landed.viewId !== 'layout:' + scope ||
          landed.field !== 'order' || landed.value !== value || state.layouts?.[scope]?.order !== value) {
        // A concurrent move or missing acknowledgement is not proof of no write.
        throw Error('Refresh the dashboard to verify the chart change.');
      }
      return true;
    } finally { writing.delete(view); }
  }
  return { visible, visibleAt, commit };
}

function same(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
