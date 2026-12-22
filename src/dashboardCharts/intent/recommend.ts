import { channelsOf } from '../../encoding/requirements.js';
import { whatFits, type FitColumn } from '../../encoding/whatFits.js';
import { proposeCharts, PROPOSAL_BINDINGS, type ProposeChartsInput } from '../../encoding/propose.js';
import { plansFor, type ChartSubject, type IntentChartKind, type Plan } from './plans.js';
import { evidenceIssue, openQuestions } from './evidence.js';
import { chartRules } from './rules.js';
import { GROUP_LIMIT } from '../limits.js';

export interface ChartRequest extends ChartSubject, Pick<ProposeChartsInput, 'rules'> {
  /** Omit to allow every supported family. An empty list offers nothing. */
  readonly available?: readonly IntentChartKind[];
  /** A trusted host may choose among verified kinds or return undefined to defer. */
  readonly prefer?: IntentChartKind | ((eligible: readonly IntentChartKind[]) => IntentChartKind | undefined);
}

export type ChartRecommendation = { readonly ok: false; readonly reason: string } | {
  readonly ok: true;
  readonly chartKind: IntentChartKind;
  readonly channels: Readonly<Record<string, string>>;
  readonly reasons: Readonly<Record<string, string>>;
  readonly reason: string;
  readonly source: 'auto' | 'consumer';
  readonly alternatives: readonly IntentChartKind[];
  readonly unused: readonly { readonly field: string; readonly reason: string }[];
  /** What the supplied counts could not settle, as sentences. Absent when no missing count could change the answer. */
  readonly unchecked?: readonly string[];
};

const refuse = (reason: string) => ({ ok: false, reason } as const);

function checkPlan(input: ChartRequest, plan: Plan) {
  const { available, rules, absence, geometry } = input;
  const { chartKind, channels } = plan;
  if (available && !available.includes(chartKind)) return `No ${chartKind} renderer is available for this result.`;
  const missing = channelsOf(chartKind, rules?.channels).find(key => !Object.hasOwn(channels, key));
  if (missing) return `The ${chartKind} renderer requires the ${missing} channel.`;
  const fields = Object.values(channels);
  const columns = input.columns.filter(c => fields.includes(c.name));
  const kind = { chartKind, channels: Object.keys(channels) };
  const { proposals, notEnumerated } = proposeCharts({
    columns, fields, rules, absence, geometry, kinds: [kind], limit: PROPOSAL_BINDINGS,
  });
  const match = proposals.find(p => Object.entries(channels).every(([k, v]) => p.channels[k] === v));
  if (!match) {
    // Business constraints are evaluated against the complete binding. A
    // sentence about another candidate must never explain this one.
    const fits = whatFits({ columns, rules, absence, ...kind, bindings: channels });
    for (const key of kind.channels) {
      const why = fits[key]!.find(f => f.field === channels[key])!.because;
      if (why?.trim()) return why;
    }
    return notEnumerated[0] ?? `The ${chartKind} chart cannot bind ${fields.join(' and ')}. Check the channel requirements and chart rules.`;
  }
  const issue = evidenceIssue(input, plan, columns);
  if (issue) return issue;
  const unchecked = [...uncountedBars(input, plan, columns), ...openQuestions(input, plan, columns)];
  return { ...plan, channels: match.channels, reasons: match.reasons, ...(unchecked.length > 0 && { unchecked }) };
}

/**
 * Were side-by-side bars left out only because nobody counted the groups? They are tried with the most groups the bars
 * and the other counts allow, by the same check as every plan, so the host's rules and renderers answer here too.
 */
function uncountedBars(input: ChartRequest, plan: Plan, bound: readonly FitColumn[]): string[] {
  if (input.intent !== 'grouped' || plan.chartKind !== 'heatmap') return [];
  const group = bound.find(c => c.name === plan.channels.y)!;
  if (group.cardinality !== undefined) return [];
  const cardinality = Math.min(GROUP_LIMIT, ...bound.flatMap(c => [c.rows ?? GROUP_LIMIT, c.nonMissing ?? GROUP_LIMIT]));
  const counted = { ...input, columns: input.columns.map(c => c === group ? { ...c, cardinality } : c) };
  const bars = (plansFor(counted) as readonly Plan[]).find(p => p.chartKind === 'bar')!;
  if (typeof checkPlan(counted, bars) === 'string') return [];
  return [`Side-by-side bars were left out. They take at most ${GROUP_LIMIT} groups, and nobody counted the groups of "${group.name}". Supply its distinct count.`];
}

/** Pure preview. No reads, calculation, rendering, approval or session writes. */
export function recommendChart(input: ChartRequest): ChartRecommendation {
  if (typeof input?.intent !== 'string' || !Object.hasOwn(chartRules, input.intent)) return refuse('Unknown chart intent.');
  const { columns, prefer } = input;
  if (!Array.isArray(columns) || columns.some(c => typeof c?.name !== 'string' || !c.name.trim())
    || new Set(columns.map(c => c.name)).size !== columns.length) return refuse('Use distinct, nonempty field names.');
  const plans = plansFor(input);
  if (typeof plans === 'string') return refuse(plans);
  const results = plans.map(plan => checkPlan(input, plan));
  const eligible = results.filter(result => typeof result !== 'string');
  if (!eligible.length) return refuse([...new Set(results)].join(' '));
  const choices = Object.freeze(eligible.map(p => p.chartKind));
  let requested;
  try {
    requested = typeof prefer === 'function' ? prefer(choices) : prefer;
  } catch {
    return refuse('The chart preference failed. Retry without a preference.');
  }
  const picked = requested === undefined ? eligible[0] : eligible.find(p => p.chartKind === requested);
  if (!picked) return refuse('The preferred chart cannot show this result. Choose ' + choices.join(' or ') + '.');
  const bound = new Set(Object.values(picked.channels));
  const unused = columns.filter(c => !bound.has(c.name)).map(c => ({
    field: c.name, reason: `The ${input.intent} chart does not bind this field.`,
  }));
  return {
    ok: true, ...picked, source: requested === undefined ? 'auto' : 'consumer', unused,
    alternatives: choices.filter(k => k !== picked.chartKind),
  };
}
