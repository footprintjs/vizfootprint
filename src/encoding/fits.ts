/**
 * "What fits here, and why not" — per channel, every column judged as if it
 * were bound there now, with the sentence for each refusal. The picker greys
 * options with it; `whats_here` tells the agent what it may ask for before
 * it asks. A recommender port, when passed at build, ranks the columns that
 * fit; it never sees the refused ones.
 */
import { nameRecord } from '../data/rowRecord.js';
import type { ColumnFacet, ColumnOrigin } from '../data/types.js';
import { requirementFor } from './requirements.js';
import { refuses, validateBindings } from './validate.js';
import type { Bindings, EncodingPorts, EncodingRules, EncodingSurface, Fit } from './types.js';

export interface FitsInput {
  readonly view: EncodingSurface;
  /** The view's current bindings. */
  readonly bindings: Bindings;
  readonly facets: readonly ColumnFacet[];
  readonly others?: Readonly<Record<string, Bindings>>;
  readonly rules?: EncodingRules;
  readonly ports?: EncodingPorts;
}

/** channel → the fit of every column, fitting ones first (ranked when a recommender is present), refused ones after with their sentence. */
export function fitsFor(input: FitsInput): Readonly<Record<string, readonly Fit[]>> {
  const out = nameRecord<readonly Fit[]>();
  for (const channel of input.view.channels) {
    const judged: Fit[] = input.facets.map((facet) => {
      const problems = validateBindings({
        view: input.view,
        bindings: { ...input.bindings, [channel]: facet.field },
        facets: input.facets,
        ...(input.others !== undefined ? { others: input.others } : {}),
        ...(input.rules !== undefined ? { rules: input.rules } : {}),
        ...(input.ports !== undefined ? { ports: input.ports } : {}),
        changed: [channel],
      });
      const first = problems.find((p) => p.severity === 'refused');
      return refuses(problems) ? { field: facet.field, ok: false, because: first!.explained ?? first!.sentence } : { field: facet.field, ok: true };
    });
    const ok = judged.filter((f) => f.ok);
    const requirement = requirementFor(input.view.chartKind, channel, input.rules?.channels);
    const origins = originsOf(ok, input.facets);
    const context = { chartKind: input.view.chartKind, ...(requirement === undefined ? {} : { requirement }), ...(origins.length === 0 ? {} : { origins }) };
    // Snapshot accepted names before calling the port. A stale ranking can
    // order or trim the current fits, never invent one or use two slots.
    const eligible = new Set(ok.map(f => f.field));
    const ranked = input.ports?.recommender !== undefined
      ? input.ports.recommender.rank(channel, ok, input.facets, context)
        .filter(f => f.ok && eligible.delete(f.field))
      : ok;
    out[channel] = [...ranked, ...judged.filter((f) => !f.ok)];
  }
  return out;
}

/** The origins declared by the fitting columns that could be drawn (a value in some row, not a note), each once, in table order. */
function originsOf(ok: readonly Fit[], facets: readonly ColumnFacet[]): ColumnOrigin[] {
  const fitting = new Set(ok.map((fit) => fit.field));
  const out: ColumnOrigin[] = [];
  for (const facet of facets) {
    if (facet.origin === undefined || !fitting.has(facet.field) || facet.nonMissing === 0 || facet.role === 'note') continue;
    if (!out.includes(facet.origin)) out.push(facet.origin);
  }
  return out;
}

/** The names that fit, per channel — the token-lean projection `whats_here` serves. */
export function acceptsOf(fits: Readonly<Record<string, readonly Fit[]>>): Readonly<Record<string, readonly string[]>> {
  const out = nameRecord<readonly string[]>();
  for (const [channel, list] of Object.entries(fits)) out[channel] = list.filter((f) => f.ok).map((f) => f.field);
  return out;
}
