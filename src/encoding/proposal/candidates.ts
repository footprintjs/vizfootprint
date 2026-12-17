import type { ChannelRequirements, Bindings } from '../types.js';
import { requirementFor } from '../requirements.js';
import { fill, listOf } from '../sentences.js';
import { OFFER_SENTENCES, type ChartProposal } from './contract.js';
import { type GraphReadingKind, CHART_KIND_FOR_READING, type GraphReading } from '../graphReading.js';

/** What the channel TAKES, in the positive — read off the requirement in force, never re-derived. */
export function takes(chartKind: string, channel: string, overrides?: ChannelRequirements): string {
  const req = requirementFor(chartKind, channel, overrides);
  const slots = { channel, chart: chartKind };
  if (req === undefined) return fill(OFFER_SENTENCES.any, slots);
  if (req.accepts !== undefined) return fill(OFFER_SENTENCES.accepts, { ...slots, accepts: listOf(req.accepts) });
  if (req.scale !== undefined) return fill(OFFER_SENTENCES.scale, { ...slots, needScale: req.scale });
  if (req.roles !== undefined) return fill(OFFER_SENTENCES.roles, { ...slots, roles: listOf(req.roles) });
  // Only a negative left (`notRoles` refuses an identifier on an axis): a
  // refusal is not an offer, so the honest positive is that anything else goes.
  return fill(OFFER_SENTENCES.any, slots);
}

/** One binding under construction: what it binds, and the ranks it has spent getting there. */
export interface Combination {
  readonly bindings: Bindings;
  readonly cost: number;
}

/**
 * Propose whole charts over a described table.
 *
 * ```ts
 * const { proposals } = proposeCharts({ columns, absence: { field: 'report_state', states } });
 * proposals[0];
 * // { chartKind: 'line', channels: { x: 't', y: 'cases' }, cost: 0,
 * //   reasons: { x: 'the x of a line takes a number, a date, a string or a boolean; "t" is a date and x is an ordered axis — …',
 * //              y: 'the y of a line takes a number; "cases" is a declared measure, and y carries a magnitude' } }
 * ```
 *
 * Best first, by {@link ChartProposal.cost}, and kinds that tie keep the order
 * the requirement tables list them in.
 */
/** Which picture of a graph this chart kind IS, or null for a chart that is not one. */
function readingOf(chartKind: string): GraphReadingKind | null {
  const found = Object.entries(CHART_KIND_FOR_READING).find(([, kind]) => kind === chartKind);
  return found === undefined ? null : (found[0] as GraphReadingKind);
}

/**
 * The reading's ONE effect on the offer: between the two pictures of a graph,
 * the preferred one comes first.
 *
 * WHY as a re-fill of the positions the graph proposals already occupy, and not
 * as a comparator: cost orders everything else, and a comparator that mixed the
 * two rules would not be transitive (a bar could sit between two pictures that
 * the reading orders the other way round), which is a sort with no defined
 * answer. A reading is a judgement about which PICTURE of a graph reads better;
 * it has no opinion about a bar chart, and this keeps it that way.
 */
export function readFirst(proposals: readonly ChartProposal[], reading: GraphReading): ChartProposal[] {
  const out = [...proposals];
  const slots: number[] = [];
  const pictures: ChartProposal[] = [];
  out.forEach((proposal, at) => {
    if (readingOf(proposal.chartKind) !== null) {
      slots.push(at);
      pictures.push(proposal);
    }
  });
  const first = pictures.filter((p) => readingOf(p.chartKind) === reading.prefer);
  const rest = pictures.filter((p) => readingOf(p.chartKind) !== reading.prefer);
  [...first, ...rest].forEach((proposal, i) => {
    out[slots[i]!] = proposal;
  });
  return out;
}
