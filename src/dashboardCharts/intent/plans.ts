import type { FitColumn } from '../../encoding/whatFits.js';
import type { ChartIntent } from './tool.js';
import { GROUP_LIMIT } from '../limits.js';

export type IntentChartKind = 'line' | 'scatter' | 'bar' | 'histogram' | 'heatmap' | 'map';
export interface ChartSubject {
  readonly intent: ChartIntent;
  /** Scope to the requested result and fields. For two measures or two dimensions, order sets the axes. */
  readonly columns: readonly FitColumn[];
  /** A host-verified match to available map regions. */
  readonly region?: string;
  /** A computed coefficient in a long-format table of measure pairs. */
  readonly coefficient?: string;
}

interface Plan {
  readonly chartKind: IntentChartKind;
  readonly channels: Readonly<Record<string, string>>;
  readonly reason: string;
}

const plan = (chartKind: IntentChartKind, channels: Plan['channels'], reason: string): Plan =>
  ({ chartKind, channels, reason });

/** Only decide the subject and eligible families. The encoding plane judges the bindings. */
export function plansFor({ intent, columns, region, coefficient }: ChartSubject): readonly Plan[] | string {
  const usable = columns.filter(c => c.role !== 'note' && c.role !== 'absence' && c.role !== 'identifier');
  const measures = usable.filter(c => c.type === 'number' && c.role !== 'dimension' && c.scale !== 'discrete');
  const dimensions = usable.filter(c => c.role !== 'measure' &&
    (c.type === 'string' || c.type === 'boolean' || c.scale === 'discrete'));
  const dates = usable.filter(c => c.type === 'date' && c.scale !== 'discrete');
  if (intent === 'geography') {
    if (!region || !columns.some(c => c.name === region && c.type === 'string' && c.role !== 'absence' && c.role !== 'note')) {
      return 'Choose a region field matched to the map geometry.';
    }
    return [plan('map', { region }, 'Show the locations matched to the region field.')];
  }
  if (intent === 'relationship') {
    if (measures.length !== 2) return 'Choose two numeric measurements from the same observations.';
    return [plan('scatter', { x: measures[0]!.name, y: measures[1]!.name },
      'Each point compares two measurements from the same observation.')];
  }
  const selected = intent === 'correlation' ? measures.filter(c => c.name === coefficient) : measures;
  if (selected.length !== 1) return intent === 'correlation'
    ? 'Identify the computed correlation coefficient for each pair of measurements.'
    : 'Choose one numeric measurement for this chart.';
  const y = selected[0]!.name;
  if (intent === 'trend') {
    if (dates.length !== 1 || dates[0]!.cardinality === 1 || dates[0]!.nonMissing === 1) {
      return 'A trend needs one time field covering at least two dates.';
    }
    const x = dates[0]!.name;
    return [
      plan('line', { x, y }, 'A line shows how the measurement changes over time.'),
      plan('scatter', { x, y }, 'Points show the observations without joining different times.'),
    ];
  }
  if (intent === 'distribution') {
    return [plan('histogram', { x: y }, 'Each bin counts observations in a range of values.')];
  }
  if (intent === 'compare') {
    if (dimensions.length !== 1) return 'Choose one category for the comparison.';
    return [plan('bar', { x: dimensions[0]!.name, y }, 'Bars compare one measurement across categories.')];
  }
  if (dimensions.length !== 2) return 'Choose two categories and one measured value per pair.';
  const [x, group] = [dimensions[0]!.name, dimensions[1]!.name];
  const grid = plan('heatmap', { x, y: group, color: y }, intent === 'correlation'
    ? 'Color shows the computed correlation for each pair of measurements.'
    : 'Color compares a measurement across pairs of categories.');
  const groups = dimensions[1]!.cardinality;
  if (intent !== 'grouped' || groups === undefined || groups > GROUP_LIMIT) return [grid];
  return [plan('bar', { x, y, group }, 'Side-by-side bars compare groups on the same scale.'), grid];
}
