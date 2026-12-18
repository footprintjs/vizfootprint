import { fitFacets, type FitColumn } from '../../encoding/whatFits.js';
import { declaredDiscrete } from '../../encoding/validate.js';
import { geometryIssue } from '../../encoding/proposal/charts.js';
import type { ProposeChartsInput } from '../../encoding/propose.js';
import type { ColumnFacet } from '../../data/types.js';
import { GROUP_LIMIT } from '../limits.js';
import { chartRules, type ChartIntent, type IntentChartKind } from './rules.js';

export type { IntentChartKind } from './rules.js';
export interface ChartSubject extends Pick<ProposeChartsInput, 'columns' | 'absence' | 'geometry'> {
  readonly intent: ChartIntent;
  /** Region key selected by the host. Must match the registered geometry. */
  readonly region?: string;
  /** @deprecated Use the signed correlation recipe on paired observations. */
  readonly coefficient?: string;
  /** The host has verified one reported value per key (or pair), after any explicit upstream reduction. */
  readonly grain?: { readonly keys: readonly string[]; readonly unit: string };
}

export interface Plan {
  readonly chartKind: IntentChartKind;
  readonly channels: Readonly<Record<string, string>>;
  readonly reason: string;
}

function role(c: ColumnFacet) {
  if (c.role === 'note' || c.role === 'absence' || c.role === 'identifier') return;
  if (c.scale === 'discrete' || declaredDiscrete(c)) return c.role === 'measure' ? undefined : 'category';
  if (c.type === 'date') return 'time';
  if (c.type === 'number') return 'measure';
}

/** Order within one role fixes the axes. Each binding must still pass the encoding rules. */
export function plansFor(input: ChartSubject): readonly Plan[] | string {
  const { intent, columns, region, geometry } = input;
  const rule = chartRules[intent];
  if (intent === 'correlation') {
    return 'For signed Pearson correlations use the correlation recipe with paired measurements. A column name cannot verify a coefficient.';
  }
  const facets = fitFacets(input);
  const ordered: FitColumn[] = [];
  if (intent === 'geography') {
    const extra = columns.find((_, i) => role(facets[i]!) === 'measure');
    if (extra) return `"${extra.name}" needs a measured map. Configure the map renderer with its value field and unit.`;
    const key = columns.find(c => c.name === region);
    const facet = facets.find(c => c.field === region);
    if (!key || geometry?.field !== region || facet!.role === 'absence' || facet!.role === 'note') {
      return 'Choose a region field matched to the registered map geometry.';
    }
    const issue = geometryIssue(input);
    if (issue) return issue;
    ordered.push(key);
  } else {
    const roles = new Set<string>(rule.roles);
    for (const kind of roles) {
      const matches = columns.filter((_, i) => role(facets[i]!) === kind);
      if (matches.length !== rule.roles.filter(r => r === kind).length) return `${rule.needs} required.`;
      ordered.push(...matches);
    }
  }
  return rule.kinds.flatMap(({ kind, channels, reason }) => {
    if (kind === 'bar' && intent === 'grouped' && (ordered[1]!.cardinality ?? Infinity) > GROUP_LIMIT) return [];
    return [{ chartKind: kind, reason, channels: Object.fromEntries(channels.map((channel, i) => [channel, ordered[i]!.name])) }];
  });
}
