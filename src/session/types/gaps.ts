import type { DispatchVerb } from '../../def/types.js';

// ── The gap ledger (D14 taxonomy) — every unmet request, typed, never dropped. ─

/**
 * The D14 gap taxonomy codes, as DATA — so the one place that has to enumerate
 * them at runtime (`GapLedger.byCode`) reads this list rather than repeating
 * it. It repeated it once, and drifted: `stale-offer` was added to the type and
 * not to the histogram, which then counted it as `undefined + 1` = `NaN`.
 *
 * The `chart-*` codes (RP-3) are the four governed `proposeChart` pipeline
 * refusals — each a stage of schema-valid → capability-check → hypothesis,
 * landed instead of a silent drop so the agent reads the reason back and
 * repairs.
 */
export const GAP_CODES = [
  'needs-column',
  'needs-analysis-kind',
  'needs-view',
  'guard-failed',
  'needs-backend-data',
  // ── layer 4 offers: an act named an offer that is not the current one for its node (or none, where one is required) ──
  'stale-offer',
  /**
   * An act a host held for someone's answer, and that someone DECLINED, as the
   * host stated it (`../approvedAct.ts`). Nothing was wrong with the act: it was
   * not done because it was not wanted. Its own code, because an agent that
   * reads `guard-failed` goes looking for a fault to repair, and here there is
   * none. The detail says who declined and, in their words, why.
   */
  'declined',
  /**
   * An OUTBOUND effect of an act that already happened failed — a mounted
   * adapter's `applyClause` threw, the live selection's listeners threw, a
   * provider THREW while writing a materialized column back (a provider that
   * refuses in the ordinary way is still `needs-backend-data`). The act STANDS: its
   * commit is on the trace and the session's own state agrees with it. This
   * code is the honest record that the world outside the session did not keep
   * up. See src/session/README.md, "an act either fully happens or does not".
   */
  'effect-failed',
  /**
   * A DECLARED COLUMN that is not a legal column at all (`../../derive/`): an op
   * the grammar does not have, an op given the wrong arguments, a column the
   * table does not hold, a column whose type nobody can name — or a name the
   * base store already holds (`cases is a source column`).
   *
   * It is its own code and not `guard-failed` because an agent has to be able
   * to branch on one: a declaration it can repair by editing the tree is a
   * different answer from one it can repair only by opening the source.
   */
  'derive-invalid',
  /**
   * A DECLARED COLUMN whose rows could not be read — the table refused, was
   * never opened, or could not say which columns are its own.
   *
   * Its sibling above is about the DECLARATION; this one is about the ground it
   * stands on, and nothing about the tree will fix it. A column is not computed
   * over rows the source refused: half a table is not a table, and a column
   * derived from half of one would look exactly like a column derived from all
   * of it.
   */
  'derive-source-refused',
  /**
   * An act was legal and its ANSWER is too big to record — a walk whose set
   * holds more nodes than a commit may carry (`NEIGHBOURHOOD_ID_CEILING`,
   * `../neighbourhood.ts`). Nothing lands.
   *
   * It is its own code and not `guard-failed` because an agent has to be able
   * to branch on one: nothing about the declaration is wrong, so re-reading
   * the capabilities will never repair it — the repair is to make the DATA
   * smaller (filter the edges first) or to ask a smaller question. The same
   * argument that gives `derive-invalid` a code of its own.
   */
  'result-too-large',
  /**
   * A SELECTION WHOSE VALUES CANNOT ADDRESS THE COLUMN THEY NAME: a point, a
   * match or an interval handed a quantity the column does not hold — string
   * spellings against a column of numbers, most often, because a band axis is
   * drawn from `String(cell)` and a clause spelled off the labels keeps no
   * row. The column exists, the view declares the kind, and the act would
   * LAND: a commit on the record claiming a question was answered that in
   * truth matched nothing. That is worse than a refusal and worse than a dead
   * gesture, so it is refused — `valueAddresses` / `unaddressableClause`
   * (`../../encoding/frame.ts`) are the judgement and the sentence, the value-level
   * tier of law 13.
   *
   * It is its own code and not `guard-failed` because an agent has to be able
   * to branch on one, and this is the sharpest case of that argument yet:
   * nothing about the view's capability, the declaration or the column is
   * wrong, so an agent reading `guard-failed` would re-read the definition and
   * find a definition that is entirely correct. The repair is in the VALUES it
   * sent — send the column's own quantity — and the sentence quotes what it
   * sent so it can see which. The same argument that gives `derive-invalid`,
   * `result-too-large` and `needs-act` codes of their own.
   *
   * REFUSED ON EVIDENCE, NEVER ON IGNORANCE: only a column folded as
   * quantitative or temporal is judged, because the categorical fold NAMES
   * every cell it meets (`frameDomains`) and a column reported as text may
   * honestly hold numbers.
   */
  'unaddressable-value',
  /**
   * A view's TABLE IS NOT HERE YET: it is one a declared act mints (an
   * aggregate's landed table), and that act has not landed on this path.
   *
   * The act named in the detail is the repair, which is the whole reason this
   * is not `guard-failed`: nothing about the view's capability is wrong and
   * re-reading it will never fix this, so an agent that could only see
   * `guard-failed` would go looking in the definition for a refusal the
   * definition does not hold. It is per CURSOR — the same probe lands after the
   * act and is refused again after a seek back past it. The same argument that
   * gives `derive-invalid` and `result-too-large` codes of their own.
   */
  'needs-act',
  // ── RP-3: agent-authored chart pipeline refusals ──
  'chart-invalid-spec',
  'chart-transforms-not-owned',
  'chart-unsupported-composition',
  'chart-hypothesis-rejected',
] as const;

export type GapCode = (typeof GAP_CODES)[number];

/** The operation a gap was filed against. */
export type GapOp =
  | DispatchVerb
  | 'declareAnalysis'
  | 'proposeChart'
  | 'mountView'
  | 'seek'
  | 'switchPath'
  | 'renamePath'
  | 'newPathAt'
  | 'compare'
  | 'bringOver'
  | 'undo'
  // ── TL-1: the trail lifecycle ──
  | 'archivePath'
  | 'restorePath'
  | 'discardFromHere'
  | 'adoptPath'
  /**
   * Replaying a whole log into a session ({@link InteractionSession.replay}).
   * A replay files gaps for the acts it could not re-perform — an analysis the
   * session does not declare, one that threw, one whose fit is degenerate on
   * this data — never for the records, which either all land or none do.
   */
  | 'replay'
  /** Refusal at the host tool-call boundary, before a domain verb is entered. */
  | 'toolCall'
  /**
   * Landing a commit itself, as opposed to any one verb: the op an
   * `effect-failed` gap carries when the live selection's own update threw
   * after the record was already on the trace. The verb is not known at that
   * depth (the log does not have one) — the gap's `target` names the COMMIT,
   * which identifies the act more exactly than a verb would.
   */
  | 'commit';

/** One unmet request, filed with a taxonomy code. `detail`/`target` are INERT data (R12). */
export interface GapRow {
  readonly code: GapCode;
  readonly op: GapOp;
  /** Human-facing detail. INERT — never parsed, never dispatched on. */
  readonly detail: string;
  /** The data-space target the request named (viewId / field / analysisId). */
  readonly target?: string;
  /** Logical arrival time (monotone within a session). */
  readonly ts: number;
}

/**
 * A refusal as the caller is ANSWERED: the filed gap row, and on a `needs-view` or `needs-column`
 * refusal the closest real names to the one asked for (`nearest`), closest first, at most 5 —
 * views (and layer addresses) for a view, the table's columns for a column, only names
 * `whats_here` lists. Absent when nothing is close; the `detail` sentence is unchanged. `nearest`
 * is part of the answer only: the ledger row (`gaps()`), a checkpoint and the log never hold it.
 * See `../nearestNames.ts` for the rule.
 */
export interface RefusalGap extends GapRow {
  readonly nearest?: readonly NearestView[] | readonly NearestColumn[];
}

/** A view (or a layer, by its address) close to the name a refusal was asked for ({@link RefusalGap.nearest}). */
export interface NearestView {
  readonly viewId: string;
  readonly label?: string;
}

/** A column of the table close to the name a refusal was asked for ({@link RefusalGap.nearest}). */
export interface NearestColumn {
  readonly field: string;
  readonly label?: string;
}
