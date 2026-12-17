import {
  type FitColumn, type Fit, whatFits, type ProposalKind, type ChartProposals, proposeCharts,
  type ChartProposal,
} from 'vizfootprint/def';
import { describeTable } from 'vizfootprint/data';
import type { MakeDraft, MakeView, MakeChartKind } from '../types.js';
import { MAKE_ENCODING_RULES, MAKE_CHART_KINDS, MAKE_CHART_KIND_NAMES } from './options.js';
import { newView } from './draft.js';

// ── what fits, per channel ──────────────────────────────────────────────────

/** What the table COUNTED for each column, by name: the cells holding a value, the distinct values, and the table's rows. */
type ColumnCounts = ReadonlyMap<string, Pick<FitColumn, 'nonMissing' | 'cardinality' | 'rows'>>;

/** The last CSV counted, and its counts: every picker and offer asks for the same table many times between edits. */
let counted: { readonly csv: string; readonly counts: ColumnCounts } | null = null;

/** The counts `describeTable` takes of the draft's CSV, once per text. */
function countsOf(csv: string): ColumnCounts {
  if (counted?.csv === csv) return counted.counts;
  const described = describeTable(csv);
  const counts: ColumnCounts = new Map(
    described.columns.map((c) => [c.name, { nonMissing: c.nonMissing, rows: described.rows, ...(c.cardinality === undefined ? {} : { cardinality: c.cardinality }) }] as const),
  );
  counted = { csv, counts };
  return counts;
}

/**
 * The columns as the encoding plane holds them: the name, what the table
 * counted for it (`nonMissing`, `cardinality` and the table's `rows`, read off
 * the draft's own CSV), and whatever the person has declared on it.
 *
 * WHY the counts ride along: the plane's default ranking reads them — a column
 * with a value in few rows is offered after the columns that cover them, and a
 * picture of nothing is not offered — and this wizard has read the whole table.
 * A fact it holds and does not hand over is a fact the offer cannot use.
 */
export function fitColumns(draft: MakeDraft): readonly FitColumn[] {
  const counts = countsOf(draft.csv);
  return draft.columns.map((c) => ({ ...counts.get(c.name), ...c }));
}

/**
 * What may sit on each of a view's channels, and the sentence refusing what may
 * not — `whatFits`, before anything is built, with the person's declarations on
 * top of the sniff.
 */
export function fitsForView(draft: MakeDraft, view: MakeView): Readonly<Record<string, readonly Fit[]>> {
  const others = Object.fromEntries(draft.views.filter((v) => v.id !== view.id).map((v) => [v.id, { ...v.bindings }]));
  return whatFits({
    columns: fitColumns(draft),
    ...(draft.absence === null ? {} : { absence: { field: draft.absence.field, states: [...draft.absence.states] } }),
    rules: MAKE_ENCODING_RULES,
    chartKind: view.chartKind,
    channels: MAKE_CHART_KINDS[view.chartKind].channels,
    bindings: { ...view.bindings },
    others,
    viewId: view.id,
  });
}

/** The one sentence refusing this binding, or null when it fits. Never a rule of this file's own — `whatFits` says it. */
export function misfit(draft: MakeDraft, view: MakeView, channel: string, field: string): string | null {
  const fits = fitsForView(draft, view)[channel];
  if (fits === undefined) return `a ${view.chartKind} has no ${channel} channel, so nothing can sit on it`;
  const found = fits.find((f) => f.field === field);
  if (found === undefined) return `"${field}" is not a column of this table, so nothing can be put on the ${channel} channel from it`;
  if (found.ok) return null;
  // `Fit.because` is the plane's own contract for a refusal ("the sentence when
  // `ok` is false"), so there is no second sentence to write here — a fallback
  // would be this file inventing one the plane never needed.
  return found.because!;
}

// ── what to offer, before anything is asked ─────────────────────────────────

/** How many charts the wizard offers before it asks a person to build one. */
export const MAKE_PROPOSALS = 6;

/**
 * The kinds this wizard can DRAW, in the shape the library's proposal door
 * wants them.
 *
 * It is passed rather than defaulted for one reason: the library proposes over
 * the requirement tables, where a `bar` binds `x` and `y`, and a made bar binds
 * `category` and counts the rows in view. A proposal this wizard cannot draw is
 * a proposal it must not offer, so it says which kinds it has and what each of
 * them binds. `table` binds nothing and drops out here — there is nothing to
 * propose about the rows themselves.
 */
export const MAKE_PROPOSAL_KINDS: readonly ProposalKind[] = MAKE_CHART_KIND_NAMES.map((chartKind) => ({ chartKind, channels: MAKE_CHART_KINDS[chartKind].channels })).filter(
  (kind) => kind.channels.length > 0,
);

/**
 * THE OFFER — charts this table can carry, worked out from what the person has
 * declared, best first, each carrying the reason it is offered.
 *
 * It states no preference of its own: the ordering is the encoding plane's
 * shipped policy and the sentences are its, exactly as the refusals under the
 * picker are. What this file contributes is the two facts only the wizard knows
 * — which kinds it can draw, and how many offers are worth reading.
 */
export function proposalsFor(draft: MakeDraft): ChartProposals {
  return proposeCharts({
    columns: fitColumns(draft),
    ...(draft.absence === null ? {} : { absence: { field: draft.absence.field, states: [...draft.absence.states] } }),
    rules: MAKE_ENCODING_RULES,
    kinds: MAKE_PROPOSAL_KINDS,
    limit: MAKE_PROPOSALS,
  });
}

/**
 * A taken proposal as a chart in the draft — the SAME shape the ＋ buttons
 * produce, so there is one path through `judgeStep` and not two.
 *
 * The cast is safe by construction: the only kinds asked for are
 * {@link MAKE_PROPOSAL_KINDS}, which are this wizard's own.
 */
export function viewFromProposal(proposal: ChartProposal, index: number): MakeView {
  return { ...newView(proposal.chartKind as MakeChartKind, index), bindings: { ...proposal.channels } };
}
