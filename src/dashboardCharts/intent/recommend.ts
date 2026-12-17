import { channelsOf } from '../../encoding/requirements.js';
import { silenceOfDecl } from '../../data/silence.js';
import type { FitColumn } from '../../encoding/whatFits.js';
import { proposeCharts, PROPOSAL_BINDINGS, type ProposeChartsInput } from '../../encoding/propose.js';
import type { ChartSubject, IntentChartKind } from './plans.js';
import { plansFor } from './plans.js';
import { intentMeanings } from './tool.js';

export interface ChartRequest extends ChartSubject, Pick<ProposeChartsInput, 'rules' | 'absence'> {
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
};

const refuse = (reason: string) => ({ ok: false, reason } as const);

// Counts describe the scoped result. Missing metadata is different from known empty data.
function hasEvidence({ rows, nonMissing, cardinality }: FitColumn, minimum: number): boolean {
  if (![rows, nonMissing, cardinality].every(n => n === undefined || (Number.isSafeInteger(n) && n > 0))) return false;
  const present = nonMissing ?? rows ?? Infinity;
  return present >= minimum && present <= (rows ?? Infinity) && present >= (cardinality ?? 0);
}

/** Pure preview. No reads, calculation, rendering, approval or session writes. */
export function recommendChart(input: ChartRequest): ChartRecommendation {
  if (typeof input.intent !== 'string' || !Object.hasOwn(intentMeanings, input.intent)) return refuse('Unknown chart intent.');
  const { columns, available, prefer, rules, absence } = input;
  const names = new Set(columns.map(c => c.name));
  if (names.size !== columns.length || columns.some(c => !c.name.trim())) {
    return refuse('Use distinct, nonempty field names.');
  }
  const status = new Set(silenceOfDecl(absence ?? []).stateColumns);
  const plans = plansFor({ ...input, columns: columns.filter(c => !status.has(c.name)) });
  if (typeof plans === 'string') return refuse(plans);
  const eligible = plans.flatMap(plan => {
    if (available && !available.includes(plan.chartKind)) return [];
    if (!channelsOf(plan.chartKind, rules?.channels).every(key => Object.hasOwn(plan.channels, key))) return [];
    const fields = new Set(Object.values(plan.channels));
    const subject = columns.filter(c => fields.has(c.name));
    const minimum = input.intent === 'trend' || input.intent === 'relationship' ? 2 : 1;
    if (fields.size !== Object.keys(plan.channels).length || !subject.every(c => hasEvidence(c, minimum))) return [];
    // Scope before the enumerator's per-channel cap. Do not let another column
    // or a reversed pair silently take the requested measurement's place.
    const { proposals } = proposeCharts({
      columns: subject, rules, absence,
      kinds: [{ chartKind: plan.chartKind, channels: Object.keys(plan.channels) }],
      limit: PROPOSAL_BINDINGS,
    });
    const match = proposals.find(p => Object.entries(plan.channels).every(([k, v]) => p.channels[k] === v));
    return match ? [{ ...plan, channels: match.channels, reasons: match.reasons }] : [];
  });
  if (!eligible.length) return refuse('No available chart fits these fields and encoding rules.');
  const choices = Object.freeze(eligible.map(p => p.chartKind));
  const requested = typeof prefer === 'function' ? prefer(choices) : prefer;
  const picked = requested === undefined ? eligible[0] : eligible.find(p => p.chartKind === requested);
  if (!picked) return refuse('The preferred chart cannot show this result.');
  return {
    ok: true, ...picked, source: requested === undefined ? 'auto' : 'consumer',
    alternatives: choices.filter(k => k !== picked.chartKind),
  };
}
