/**
 * L3 — analysis (`vizfootprint/analysis`) · shared types.
 *
 * Declared analyses executed AS footprintjs flowcharts, whose outputs EXTEND the
 * data space (R11): the agent (L5) and the log (L1) treat a result as just more
 * columns / geometry / scalars / tables — filterable through the ordinary L2
 * predicate path, with ZERO new dispatch verbs. Validated by the C3 mini-spike
 * (`spikes/l3-channels/`); this promotes the four proven channels into a
 * declarative, schema-validated `defineAnalysis` surface.
 *
 * An analysis is `computedBy: 'system'` BY CONSTRUCTION — the flowchart engine
 * computes it, never a human or an agent. `defineAnalysis` never accepts a code
 * STRING (R12): the executable parts (`build`/`readOutput`/`test.pValue`) are
 * developer-authored functions; every DECLARATIVE field (`id`, `produces`,
 * input column names, `test.statistic`, honesty notes) is inert data.
 */

export * from './types/declared.js';
export * from './types/definition.js';
export * from './types/module.js';
export * from './types/output.js';
