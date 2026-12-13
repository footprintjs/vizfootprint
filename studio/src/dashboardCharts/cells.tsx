import type { ChartRecipe, DashboardChartPort } from 'vizfootprint/dashboard-charts';
import type { DeskChart } from '../desk/types.js';
import { DashboardChart } from './DashboardChart.js';
import type { DashboardPlotOptions } from './DashboardPlot.js';

type CellOptions = Pick<DeskChart, 'clauseId' | 'caption' | 'weight'> &
  Omit<DashboardPlotOptions, 'layout' | 'width' | 'height' | 'viewId'>;
export type ChartCellOptions = (recipe: ChartRecipe) => CellOptions;

/** Append the result to the Desk's existing cells. No separate gallery, CSS, or fixed pixel sizes. */
export function dashboardChartCells(
  panels: ReturnType<DashboardChartPort['panels']>,
  options?: ChartCellOptions,
): DeskChart[] {
  return panels.map(({ recipe, data }) => {
    const { caption, clauseId, weight, ...plot } = options?.(recipe) ?? {};
    const unit = recipe.goal === 'compare' && recipe.measure.unit;
    return {
      id: recipe.id, label: recipe.title, clauseId, weight,
      caption: caption ?? (unit ? recipe.title + ' (' + unit + ')' : recipe.title),
      render: ({ width, height }) => data
        ? <DashboardChart {...plot} recipe={recipe} data={data} layout="plot" width={width} height={height} />
        : <p role="status">No current measurements for this chart.</p>,
    };
  });
}
