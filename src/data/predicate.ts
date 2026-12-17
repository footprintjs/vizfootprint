/**
 * predicate — pure, engine-independent clause resolution. TWO renderers with
 * two jobs, and neither may drift toward the other:
 *   - `mosaicDescriptorSQL` (the last section) is the ENGINE's byte — the
 *     exact text the real Mosaic factories produce, oddities kept (a half-open
 *     pair as `BETWEEN 150 AND NULL`, a string bound as a double-quoted column
 *     reference). It is what a selection port mints and what
 *     `CommitRecord.predicateSQL` persists.
 *   - `resolvePredicateSQL` is the HONEST, executable SQL the data engines
 *     run, and deliberately diverges on exactly those two shapes (the comment
 *     on `resolveIntervalSQL`).
 * Both replicate Mosaic's literal formatting, verified empirically against
 * the installed package (`@uwdata/mosaic-core@0.28.1`, which re-exports
 * `@uwdata/mosaic-sql`'s literal/operator AST toString()):
 *
 *   node -e "const c=require('@uwdata/mosaic-core');
 *     console.log(String(c.clausePoint('category','Data',{source:{}}).predicate))"
 *   → ("category" IN ('Data'))
 *   node -e "...clausePoint('x', null, {source:{}})..."  → ("x" IS NULL)
 *   node -e "...clauseInterval('amount',[10,20],{source:{}})..." → ("amount" BETWEEN 10 AND 20)
 *
 * Source of the exact literal-formatting rules being replicated:
 *   `node_modules/@uwdata/mosaic-sql/dist/src/ast/literal.js` `literalToSQL`
 *   (number/NaN→NULL, string-quote-doubling, boolean TRUE/FALSE, null→NULL,
 *   Date→`DATE '…'`/`epoch_ms(…)`, RegExp→its `.source`, else string coercion).
 * Source of the point null-safety split being replicated (single-value case
 * only — L1/L2 only ever carry ONE value per point clause):
 *   `node_modules/@uwdata/mosaic-sql/dist/src/functions/operators.js:245-251`
 *   `isInDistinct` — filters null literals out of the IN-list; when that
 *   leaves zero nodes but the caller supplied one value, it falls back to
 *   `isNull(field)` instead of `field IN ()`.
 * Source of the point/interval "no predicate" (clause cleared) split:
 *   `node_modules/@uwdata/mosaic-core/dist/src/SelectionClause.js:14-24,70-82`
 *   `clausePoint`/`clauseInterval` — `value === undefined` (point) /
 *   `value == null` (interval) produce a `null` predicate node, not a SQL
 *   fragment; `CommitRecord.predicateSQL` then literally reads `String(null)`
 *   (`"null"`) at the L1 boundary (`src/log/log.ts`, `commit()`'s
 *   `String(clause.predicateSQL)`). This module mirrors
 *   that exact string so a `DataProvider`'s `sql` field stays byte-identical
 *   to what L1 already recorded for the same commit.
 *
 * This module is deliberately dependency-free (no `@uwdata/mosaic-sql`
 * import) — the memory engine (D24: "the always-on, zero-heavy-dep engine")
 * must not need it installed. The two full engines (wasm/server) may reuse
 * the real library later; this replica exists so engine choice never changes
 * the resolved SQL text (the D24 invariant), even before those engines ship.
 */

export { isSQLNull, literalToSQL, exactLiteralSQL, notOnePlainValue, quoteIdent } from './predicate/literals.js';
export { resolvePredicateSQL, executablePredicateSQL, isClearedSQL } from './predicate/executable.js';
export { mosaicDescriptorSQL } from './predicate/descriptor.js';
export { type Membership, membershipOf, matchesClause, clauseMatcher } from './predicate/matcher.js';
