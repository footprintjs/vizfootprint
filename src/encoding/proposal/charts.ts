import {
  type ProposeChartsInput,
  type ChartProposals,
  PROPOSAL_LIMIT,
  type ChartProposal,
  OFFER_SENTENCES,
  type ProposalKind,
  PROPOSAL_CANDIDATES,
  PROPOSAL_BINDINGS,
} from './contract.js';
import type { EncodingPorts, RankContext, Fit, Bindings, ChannelRequirements } from '../types.js';
import { policyRecommender, rowNameGroupsNothing } from '../recommend.js';
import { fill } from '../sentences.js';
import { graphReadingFor } from '../graphReading.js';
import { readFirst, type Combination, takes } from './candidates.js';
import { type FitColumn, whatFits } from '../whatFits.js';
import { scaleOfType } from '../facets.js';
import { nameRecord } from '../../data/rowRecord.js';
import { requirementFor, chartKindsOf, KINDS_NOT_PROPOSED, channelsOf } from '../requirements.js';

/** Match actual region keys before a map can join the candidate pool. */
export function geometryIssue({ geometry, columns }: ProposeChartsInput): string | undefined {
  const field = columns.find(c => c.name === geometry?.field);
  if (!geometry || field?.type !== 'string' || !Array.isArray(geometry.values) ||
    !Array.isArray(geometry.featureKeys) || !geometry.values.length) {
    return 'Register the region field, its distinct values and the keys of the map geometry.';
  }
  const names = new Set(geometry.featureKeys);
  const values = new Set(geometry.values);
  if (names.size !== geometry.featureKeys.length || values.size !== geometry.values.length
    || (field.cardinality !== undefined && field.cardinality !== values.size)
    || geometry.values.some(key => typeof key !== 'string' || !key.trim() || !names.has(key))) {
    return 'Match every distinct region value to one unique geometry key.';
  }
}

export function proposeCharts(request: ProposeChartsInput): ChartProposals {
  const { fields } = request;
  const input = fields ? { ...request, columns: request.columns.filter(c => fields.includes(c.name)) } : request;
  const limit = input.limit ?? PROPOSAL_LIMIT;
  const overrides = input.rules?.channels;
  const ports: EncodingPorts = { ...input.ports, recommender: input.ports?.recommender ?? policyRecommender() };
  const kinds = input.kinds ?? proposableKinds(overrides, !!input.geometry);
  const notEnumerated: string[] = [];
  if (fields) {
    for (const field of fields) {
      if (!input.columns.some(c => c.name === field)) notEnumerated.push(`No column named "${field}" was supplied.`);
    }
  }
  const unoffered = new Set<string>();
  for (const column of input.columns) {
    const why = unofferedBecause(column);
    if (why === undefined) continue;
    unoffered.add(column.name);
    notEnumerated.push(fill(why, { column: column.name }));
  }
  const found: ChartProposal[] = [];
  for (const kind of kinds) {
    // a kind that binds nothing has nothing to propose — `table` is the one built-in
    if (fields && (kind.channels.length !== fields.length || fields.length !== input.columns.length)) continue;
    if (kind.chartKind === 'map') {
      const issue = kind.channels.includes('region') ? geometryIssue(input) : 'A map requires the region channel.';
      if (issue) {
        notEnumerated.push(issue);
        continue;
      }
    }
    if (kind.channels.length > 0) found.push(...proposeKind(input, kind, ports, limit, notEnumerated, unoffered));
  }
  // Among equally ranked bindings prefer a chart covering the entire subject.
  // Otherwise retain declaration order, including the host's order of kinds.
  const complete = (p: ChartProposal) => Number(Object.keys(p.channels).length === input.columns.length);
  const byCost = found.sort((a, b) => a.cost - b.cost || complete(b) - complete(a));
  // the ruling is made on the FACTS, before anything is cut: a caller that
  // asked with a graph fact is told which picture reads better even when only
  // one of the two was proposable here
  const reading = input.graph === undefined ? undefined : graphReadingFor(input.graph);
  const best = reading === undefined ? byCost : readFirst(byCost, reading);
  if (best.length > limit) notEnumerated.push(fill(OFFER_SENTENCES.limited, { n: String(best.length), limit: String(limit) }));
  return { proposals: best.slice(0, limit), notEnumerated, ...(reading === undefined ? {} : { reading }) };
}

/**
 * Why a column is never proposed, or undefined when it may be: no value in any
 * row (a COUNT the host gave — an absent count is not zero), or a declared
 * note. A declared absence column is the absence law's, and the law already
 * keeps it off a magnitude; this asks only the two questions above.
 */
function unofferedBecause(column: FitColumn): string | undefined {
  if (column.nonMissing === 0) return OFFER_SENTENCES.empty;
  if (column.role === 'note') return OFFER_SENTENCES.note;
  return undefined;
}

/** True when the host's counts say the column holds one value in two cells or more — `one-value-last`'s own test. An absent count says nothing. */
function holdsOneValue(column: FitColumn): boolean {
  return column.cardinality === 1 && (column.nonMissing ?? 0) >= 2;
}

/** True when `rowNameGroupsNothing` — the ranking's own answer — names this column on this channel, read over the host's declarations and counts. */
function groupsNothing(column: FitColumn, channel: string, context: RankContext): boolean {
  const type = column.type ?? 'unknown';
  const scale = column.scale ?? scaleOfType(type);
  const facet = { type, ...(scale === undefined ? {} : { scale }), ...(column.cardinality === undefined ? {} : { cardinality: column.cardinality }), ...(column.nonMissing === undefined ? {} : { nonMissing: column.nonMissing }) };
  return rowNameGroupsNothing(facet, channel, context);
}

/** Every proposal of ONE chart kind, best first, capped — and each of them verified by `whatFits`. */
function proposeKind(input: ProposeChartsInput, kind: ProposalKind, ports: EncodingPorts, limit: number, notEnumerated: string[], unoffered: ReadonlySet<string>): ChartProposal[] {
  const { chartKind, channels } = kind;
  const overrides = input.rules?.channels;
  const asked = {
    columns: input.columns,
    ...(input.absence !== undefined ? { absence: input.absence } : {}),
    ...(input.rules !== undefined ? { rules: input.rules } : {}),
    chartKind,
    channels,
    ports,
  };
  const oneValue = new Set(input.columns.filter(holdsOneValue).map((column) => column.name));
  // A required companion can only be present once we bind multiple channels.
  // Keep every other constraint in force while ranking the individual fields.
  const rules = input.rules?.rules?.filter(rule => rule.rule !== 'only-with');
  const open = whatFits(rules ? { ...asked, rules: { ...input.rules, rules } } : asked);
  const possible = nameRecord<readonly Fit[]>();
  for (const channel of channels) {
    const requirement = requirementFor(chartKind, channel, overrides);
    const context: RankContext = { chartKind, ...(requirement === undefined ? {} : { requirement }) };
    const rowNames = new Map(input.columns.filter((column) => groupsNothing(column, channel, context)).map((column) => [column.name, column] as const));
    for (const fit of open[channel]!) {
      const column = rowNames.get(fit.field);
      if (fit.ok && column !== undefined && !unoffered.has(fit.field)) {
        notEnumerated.push(fill(OFFER_SENTENCES.rowName, { chart: chartKind, column: column.name, channel, cardinality: String(column.cardinality), nonMissing: String(column.nonMissing) }));
      }
    }
    possible[channel] = open[channel]!.filter(fit => fit.ok && !unoffered.has(fit.field) && !rowNames.has(fit.field)
      && (chartKind !== 'map' || channel !== 'region' || fit.field === input.geometry!.field));
  }
  // An impossible companion must not take one of the four places. The full
  // binding is still checked below, including conflicts between companions.
  const candidates = nameRecord<readonly Fit[]>();
  for (const channel of channels) {
    const fitting = possible[channel]!.filter(fit => input.rules?.rules?.every(rule =>
      rule.rule !== 'only-with' || rule.column !== fit.field || rule.companion === fit.field ||
      channels.some(other => other !== channel && possible[other]!.some(f => f.field === rule.companion))) ?? true);
    if (fitting.length > PROPOSAL_CANDIDATES) {
      notEnumerated.push(fill(OFFER_SENTENCES.channelCapped, { channel, chart: chartKind, n: String(fitting.length), cap: String(PROPOSAL_CANDIDATES) }));
    }
    candidates[channel] = fitting.slice(0, PROPOSAL_CANDIDATES);
  }
  if (channels.some((channel) => candidates[channel]!.length === 0)) return [];

  let combinations: Combination[] = [{ bindings: {}, cost: 0 }];
  let capped = false;
  for (const channel of channels) {
    const next: Combination[] = [];
    for (const combination of combinations) {
      candidates[channel]!.forEach((fit, offer) => {
        // one column, one channel — the plane would allow the repeat, and it is
        // still not a chart anybody meant to be offered
        if (!Object.values(combination.bindings).includes(fit.field)) {
          next.push({ bindings: { ...combination.bindings, [channel]: fit.field }, cost: combination.cost + offer });
        }
      });
    }
    if (next.length > PROPOSAL_BINDINGS) capped = true;
    combinations = next.slice(0, PROPOSAL_BINDINGS);
  }
  if (capped) notEnumerated.push(fill(OFFER_SENTENCES.bindingsCapped, { chart: chartKind, cap: String(PROPOSAL_BINDINGS) }));

  // Rank only the candidates. A cached order must never decide whether a pair
  // is legal. Recheck with the original rules, coercers and explainer.
  const { recommender: _ranker, ...validationPorts } = ports;
  const kept: ChartProposal[] = [];
  for (const combination of combinations.sort((a, b) => a.cost - b.cost)) {
    // more than the caller asked for, from one kind, is work nobody reads
    if (kept.length === limit) break;
    // A PICTURE THAT SHOWS NOTHING is not offered: every column it binds holds one value (the default
    // ranking's own `one-value-last` test, so the two agree), under any recommender. Said once per binding.
    const fields = Object.values(combination.bindings);
    if (fields.every((field) => oneValue.has(field))) {
      const said = fill(OFFER_SENTENCES.oneValue, { chart: chartKind, columns: fields.map((field) => `"${field}"`).join(', ') });
      if (!notEnumerated.includes(said)) notEnumerated.push(said);
      continue;
    }
    const judged = whatFits({ ...asked, ports: validationPorts, bindings: combination.bindings });
    if (channels.every((channel) => judged[channel]!.some((fit) => fit.field === combination.bindings[channel] && fit.ok))) {
      kept.push({ chartKind, channels: combination.bindings, reasons: reasonsOf(chartKind, channels, combination.bindings, open, overrides), cost: combination.cost });
    }
  }
  return kept;
}

/** Per channel: what it takes, and why this column was offered for it. */
function reasonsOf(chartKind: string, channels: readonly string[], bindings: Bindings, open: Readonly<Record<string, readonly Fit[]>>, overrides?: ChannelRequirements): Record<string, string> {
  const out = nameRecord<string>();
  for (const channel of channels) {
    const field = bindings[channel]!;
    const fit = open[channel]!.find((f) => f.field === field)!;
    // A recommender is a port: a host's own may rank without saying why, and
    // the honest thing is to report that rather than to invent a reason for it.
    const why = fit.reason ?? fill(OFFER_SENTENCES.unranked, { column: field, channel });
    out[channel] = `${takes(chartKind, channel, overrides)}; ${why}`;
  }
  return out;
}

/** The built-in kinds a proposal can be made of, with the channels each binds — what `proposeCharts` enumerates by default. */
export function proposableKinds(overrides?: ChannelRequirements, hasGeometry = false): readonly ProposalKind[] {
  return chartKindsOf(overrides)
    .filter((chartKind) => !KINDS_NOT_PROPOSED.includes(chartKind) || (chartKind === 'map' && hasGeometry))
    .map((chartKind) => ({ chartKind, channels: channelsOf(chartKind, overrides) }))
    .filter((kind) => kind.channels.length > 0);
}
