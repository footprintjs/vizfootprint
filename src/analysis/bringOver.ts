/**
 * L3 — BRING A RELATED TABLE'S COLUMNS OVER, ACROSS A DECLARED RELATION.
 *
 * An edge row says `source: 'flu'` and `target: 'cold'`. A mark that draws it
 * needs four numbers — where `flu` is and where `cold` is — and those numbers
 * live on the OTHER table. Until this file, the only way to get them was a
 * lookup at read time, inside a renderer, off the trace: exactly the thing the
 * layout was written to stop.
 *
 * So bringing them over is an ACT. `{ builtin: 'bringOver', table: 'edges',
 * from: 'nodes', columns: ['x', 'y'] }` writes `source_x`, `source_y`,
 * `target_x`, `target_y` onto the edges table at the act's own slot, through
 * the ordinary derived-column path. They are then plain columns: filterable,
 * visible at the cursor, carrying the act that made them, and rebuilt by a
 * replay from the record's bytes.
 *
 * THE LAW IT FOLLOWS: the relation is the permission AND the join
 * (`../def/README.md`, law 6). Which columns this writes is not typed in by a
 * person — it is read off the DECLARED relations whose from-end is on the
 * written table and whose to-end is on the related one. `edges.source →
 * nodes.id` is what makes `source_x` exist; declare no relation and the act
 * does not happen, in a sentence naming what to declare.
 *
 * THIS IS A GENERAL DOOR, not a network special case: any column, across any
 * declared relation. A sales table can bring its customer's `region` over the
 * same way, and nothing here knows what a node is.
 *
 * HONESTY: a row whose endpoint names nothing in the related table gets `null`
 * — and is COUNTED. The counters ride the analysis's own committed state under
 * {@link COUNTS_SUFFIX}, in `../data/fold.ts`'s shape (`{ total, counted,
 * skipped }`), one entry per join column. A silent null is a lie about how many
 * rows the answer really covers. And a key that names TWO rows over there is
 * refused outright ({@link refuseNotUnique}): the value carried back would be
 * whichever row an engine returned first, which is a number that is right by
 * accident.
 *
 * THIS IS THE LOOKUP DOOR. `../derive/` deliberately has no `lookup` op — a
 * node carrying its own `{ table, key, value }` would name a join nobody
 * declared — so a derived column reaches a second table in TWO acts: bring the
 * column over here, then read it by name in the tree. `../derive/README.md`
 * law 9 carries the ruling and the worked example.
 *
 * First customers: `../def/builtinAnalyses.ts` (the `bringOver` record, which
 * resolves the joins from the def's relations) and the edge marks that will
 * read `source_x`/`source_y` without a lookup.
 */

export { BringOverError, broughtColumnName, broughtColumnNames, bringOverColumns } from './bringOver/columns.js';
export type { BringOverJoin, BringOverCounts, BroughtColumns, BringOverWork } from './bringOver/columns.js';
export { bringOverProblems } from './bringOver/validate.js';
export { COUNTS_SUFFIX, bringOverAnalysis } from './bringOver/analysis.js';
export type { BringOverOptions } from './bringOver/analysis.js';
