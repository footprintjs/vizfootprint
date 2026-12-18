/** The goal describes the question. Only a recipe may calculate a statistic. */
const grid = {
  kind: 'heatmap', channels: ['x', 'y', 'color'],
  reason: 'A categorical matrix compares a measured value across pairs of categories.',
} as const;

export const chartRules = {
  compare: {
    recipe: true, meaning: 'Compare categories by one measurement, including the highest or lowest.',
    roles: ['category', 'measure'], needs: 'One category and one measurement per category',
    kinds: [{ kind: 'bar', channels: ['x', 'y'], reason: 'Bars compare measurements in the order supplied by the host.' }],
  },
  grouped: {
    recipe: false, meaning: 'Compare categories within groups.',
    roles: ['category', 'category', 'measure'], needs: 'One measurement per category and group',
    kinds: [{ kind: 'bar', channels: ['x', 'group', 'y'], reason: 'Side-by-side bars compare up to eight groups.' }, grid],
  },
  trend: {
    recipe: false, meaning: 'Follow one measurement over time.',
    roles: ['time', 'measure'], needs: 'One measurement per time across at least two dates',
    kinds: [
      { kind: 'line', channels: ['x', 'y'], reason: 'A line shows how the measurement changes over time.' },
      { kind: 'scatter', channels: ['x', 'y'], reason: 'Points show the observations without joining different times.' },
    ],
  },
  distribution: {
    recipe: true, meaning: 'See the spread or frequency of observed values.',
    roles: ['measure'], needs: 'One measurement on individual observations',
    kinds: [{ kind: 'histogram', channels: ['x'], reason: 'Each bin counts observations in a range of values.' }],
  },
  relationship: {
    recipe: false, meaning: 'Look at how two numeric measurements vary together.',
    roles: ['measure', 'measure'], needs: 'Two measurements on the same observations',
    kinds: [{ kind: 'scatter', channels: ['x', 'y'], reason: 'Each point compares two measurements from the same observation.' }],
  },
  matrix: {
    recipe: false, meaning: 'Compare a measured value across pairs of categories.',
    roles: ['category', 'category', 'measure'], needs: 'One measurement per category pair',
    kinds: [grid],
  },
  correlation: {
    recipe: true, meaning: 'Compute and display signed Pearson correlations between paired numeric measurements.',
    roles: [], needs: 'Paired observations for the signed Pearson recipe', kinds: [],
  },
  geography: {
    recipe: false, meaning: 'Locate matched regions on a map.',
    roles: ['region'], needs: 'A region field matched to registered geometry',
    kinds: [{ kind: 'map', channels: ['region'], reason: 'Show locations matched to the registered geometry.' }],
  },
} as const;

export type ChartIntent = keyof typeof chartRules;
export type IntentChartKind = (typeof chartRules)[ChartIntent]['kinds'][number]['kind'];
export type RecipeGoal = { [K in ChartIntent]: (typeof chartRules)[K]['recipe'] extends true ? K : never }[ChartIntent];
export const recipeGoals = (Object.keys(chartRules) as ChartIntent[]).filter(key => chartRules[key].recipe);
