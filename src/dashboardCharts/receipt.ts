import { createToolNameMap, type VizToolNameStyle } from '../agent/toolNames.js';
import type { ChartGoal, ChartRecipe } from './model.js';

/** Shared wire vocabulary. Keys are for host logic; values are safe public text. */
export const CHART_REFUSALS = Object.freeze({
  invalid: 'Invalid chart request.',
  stale: 'The dashboard changed or access expired. Request a new preview.',
  spent: 'This proposal has already been answered.',
  full: 'Remove a panel before adding another.',
  ambiguous: 'Choose one matching recipe by id.',
  unavailable: 'That chart is not available for this action.',
  data: 'No complete usable data for this chart.',
  signed: 'Comparison bars start at zero and need nonnegative measurements. Choose a measure without negative values.',
  refresh: 'Refresh the dashboard before requesting another change.',
} as const);
export type ChartRefusalCode = keyof typeof CHART_REFUSALS;
export type ChartRefusal = { readonly status: 'refused'; readonly reason: string };
export function refuse(code: ChartRefusalCode): ChartRefusal {
  return { status: 'refused', reason: CHART_REFUSALS[code] };
}

const reasons = {
  compare: 'Bars compare the same measure across categories. Grouped bars split each category using a common scale.',
  distribution: 'A histogram shows how many observations fall in each range. All groups use the same boundaries.',
  correlation: 'A signed heatmap compares pairs of numeric fields on the same rows. Correlation does not establish cause.',
  remove: 'Remove only this panel. The underlying data and filters stay in place.',
};
export function chartWhy(goal: ChartGoal | 'remove'): string {
  return reasons[goal];
}

interface Names { readonly names?: VizToolNameStyle; readonly namespace?: string }
export function chartNames({ names, namespace = 'viz' }: Names) {
  const map = createToolNameMap(namespace, names ?? 'dotted', [{ name: 'add_chart' }, { name: 'remove_chart' }]);
  return { add: map.encode(namespace + '.add_chart'), remove: map.encode(namespace + '.remove_chart') };
}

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

export function requestFor(names: ReturnType<typeof chartNames>, name: string, input: unknown) {
  const args = argsOf(input);
  if (!args) return;
  const adding = name === names.add;
  if (adding ? args.goal : name === names.remove && args.id && !args.goal) return { args, adding };
}

export function resolveRecipe(recipes: readonly ChartRecipe[], visible: readonly string[], request: NonNullable<ReturnType<typeof requestFor>>) {
  const { args, adding } = request;
  if (adding && visible.length >= 6) return refuse('full');
  const matches = recipes.filter(r => (args.id === undefined || args.id === r.id) &&
    (adding ? r.goal === args.goal && !visible.includes(r.id) : visible.includes(r.id)));
  if (matches.length !== 1) return refuse(matches.length ? 'ambiguous' : 'unavailable');
  const recipe = matches[0]!;
  const action = adding ? 'add' : 'remove';
  const result = Object.freeze({ status: 'awaiting-viewer', action, id: recipe.id, title: recipe.title,
    why: chartWhy(adding ? recipe.goal : 'remove') } as const);
  return { recipe, result };
}

/** Trusted registration and visible ids held by the server when it issued this turn. */
export interface ChartReceiptMenu extends Names {
  readonly recipes: readonly ChartRecipe[];
  readonly visible: readonly string[];
}

/** Check the exact proposal or a known refusal. Never evidence of approval or a write. */
export function checkChartReceipt(menu: ChartReceiptMenu, call: { name: string; args: unknown }, receipt: unknown): boolean {
  try {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return false;
    const prototype = Object.getPrototypeOf(receipt);
    if (prototype !== null && prototype !== Object.prototype) return false;
    const request = requestFor(chartNames(menu), call.name, call.args);
    if (!request) return false;
    const fields = new Map<string, string>();
    for (const key of Reflect.ownKeys(receipt)) {
      const descriptor = Object.getOwnPropertyDescriptor(receipt, key);
      if (typeof key !== 'string' || !descriptor?.enumerable || typeof descriptor.value !== 'string') return false;
      fields.set(key, descriptor.value);
    }
    if (fields.size === 2 && fields.get('status') === 'refused') {
      return Object.values(CHART_REFUSALS).some(reason => reason === fields.get('reason'));
    }
    const found = resolveRecipe(menu.recipes, menu.visible, request);
    return 'result' in found && fields.size === 5 && Object.entries(found.result).every(([key, text]) => text === fields.get(key));
  } catch {
    return false;
  }
}
