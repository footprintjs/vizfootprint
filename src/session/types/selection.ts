import type { Actor } from '../../cause/index.js';
import type { EmissionKind } from '../../links/types.js';
import type { ReachRelation } from '../../links/reach.js';
import type { MatchClause } from '../../data/index.js';
import type { DataReason } from '../positionRows.js';

/**
 * WHERE ONE CLAUSE FILTERED NOTHING, at one consumer: `ReachingClause.narrowed`'s
 * own two words — the column that consumer's table lacks and the sentence
 * saying so (`unjudgeableWords`, quoted, never re-worded) — plus the consumer's
 * declared name. `label` follows {@link ReachingClause.fromLabel}'s rule and
 * order, resolved by the same owner (`../layers.ts` · `labelAt`): ABSENT when
 * nothing on the map declares one — omit, never invent. A consumer without a
 * name is known by its address, which is the key this value sits under.
 */
export interface NarrowedAt {
  readonly column: string;
  readonly reason: string;
  readonly label?: string;
}

/**
 * HOW A CLAUSE REACHED A CONSUMER WHOSE TABLE LACKS ITS COLUMN: it travelled a
 * declared relation, by the strategy its KIND has (`../../session/README.md`,
 * "A clause travels a relation"). A point, interval, match or cell clause
 * travels by SEMI-JOIN: the engine that holds the source's rows folded it to
 * the distinct values of the relation's NEAR column (the end on the source's
 * table). A neighbourhood clause travels by IDENTITY: its walked `ids` are
 * already keys of the far table, so nothing was asked. Either way the clause
 * arrives at the consumer as a `match` on the relation's FAR column (the end
 * on the consumer's table) — the shape every tier already judges.
 */
export interface ClauseVia {
  /**
   * The relations travelled, in declaration order. ONE for a semi-join — the
   * first of the edge's `LinkEdge.via` whose far column the consumer's table
   * has; TWO for a walk — the pair the walk was taken over, one per endpoint
   * column, both landing on the consumer's key. A path through a third table
   * would be the same shape, and is its own packet.
   */
  readonly path: readonly ReachRelation[];
  /**
   * The declared words for the path (`RelationDecl.label`): the one
   * relation's label, or for a walk's pair both labels in path order joined
   * as the path is spelled (`, `) — present only when EVERY relation on the
   * path declares one. Never invented, never half-said: absent otherwise.
   */
  readonly label?: string;
  /**
   * For a semi-join, how many SOURCE rows the original clause matched — what
   * the far values were folded from (the engine's own `count`, from the same
   * ask). For a walk, the recorded set's size: nothing was asked, so there is
   * no count but that.
   */
  readonly rows: number;
}

/**
 * A clause AS IT ARRIVED at one consumer through a relation: the `match` on
 * the far column the consumer judges, and how it got there. Held by the
 * session per (landing commit, consumer address) and served on the overview
 * ({@link SelectionInfo.travelled}), in `clausesFor` ({@link ReachingClause.via})
 * and in `why()`.
 */
export interface TravelledClause {
  readonly clause: MatchClause;
  readonly via: ClauseVia;
}

/**
 * One consumer's entry of {@link SelectionInfo.travelled}: the travelled
 * clause, plus the CONSUMER's declared name — {@link NarrowedAt.label}'s twin,
 * resolved by the same owner (`../layers.ts` · `labelAt`) and absent when
 * nothing on the map declares one (omit, never invent). Two names may ride
 * one entry and they name two things: `label` is the consumer's, `via.label`
 * the relation's.
 */
export interface TravelledAt extends TravelledClause {
  readonly label?: string;
}

/** An active DATA-space selection (never pixels; R5). */
export interface SelectionInfo {
  readonly viewId: string;
  /** For the two-column kinds — 'cell' and 'neighbourhood' — this is the display-only joint label; the pair rides `fields`. */
  readonly field: string;
  readonly kind: EmissionKind;
  /**
   * For kind:'cell': the two-sided pair `[x side, y side]`; for kind:'match':
   * the `MatchValue` (values + polarity); for kind:'neighbourhood': the walked
   * ids — the ANSWER a live clause carries. The QUESTION that produced them
   * (seed, derivation, hops, and a path's `to`) rides the COMMIT, which
   * `commitId` names.
   */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x side then y side, a neighbourhood's two endpoint columns. */
  readonly fields?: readonly [string, string];
  /** The commit that landed this selection (a live selection only) — what a note, a bring-over or a saved selection names. */
  readonly commitId?: string;
  /** Recorded requester and computer from the live selection's landing commit, if opted in. */
  readonly requestedBy?: Actor;
  readonly computedBy?: Actor;
  /** Who approved that commit, as the host stated it, if opted in: there only when the commit holds an approval. */
  readonly approvedBy?: Actor;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED AND COULD NOT BE JUDGED ON — keyed by the
   * consumer's ADDRESS (a viewId, or `view~layer`), one {@link NarrowedAt} each.
   * The session states it, once per overview and per consumer, with the SAME
   * judgement `why({ kind: 'chart' })` makes (`narrowedByDef`, read from the
   * definition at the cursor): where a live clause filtered nothing, said where
   * it was sent. The wire carries it whole; a renderer's fold picks its own
   * consumer's entry (`SelectionClauseView.narrowed`) and the chip says it.
   *
   * WHY per consumer and not one word per selection: this is one entry per
   * SOURCE, and "could not be judged" is a fact about the clause AT ONE TABLE —
   * the same brush is narrowed on a histogram over a minted table and judged
   * on the scatter beside it. A per-source flag could not hold that, which is
   * why nothing ever filled the renderer's field before this key existed.
   *
   * ABSENT when the clause was judged everywhere it reached — every dashboard
   * whose clauses are judgeable everywhere gets a byte-identical overview.
   * Where the definition is silent about a table's columns (a bare `rows` or
   * `csv` source with no `columns` key), the answer falls back to the SAME
   * columns reading the read door already narrows a window against — the one
   * `overview()` already awaited for its own Sources projection, never a
   * second engine call and never a tier guessing from rows it happens to hold
   * (that fallback is exempted for an author's aimed `mapping` miss, which the
   * read door refuses by name instead — see `../README.md`). Resolved ONLY by
   * the session, and never a second time by any other tier.
   */
  readonly narrowedFor?: Readonly<Record<string, NarrowedAt>>;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED THROUGH A RELATION — keyed by the
   * consumer's ADDRESS like {@link narrowedFor}, one {@link TravelledAt}
   * each: the `match` on the far column that consumer judges, the relation
   * it travelled, and the consumer's declared name. Stated by the session in the SAME walk that states
   * `narrowedFor` (`session.ts` · `reachedBySource`), from `clausesFor`
   * (which answers the travelled clause with `ReachingClause.via`); the wire
   * carries it whole; a renderer's fold takes its own consumer's entry
   * (`SelectionClauseView.via`) and judges the far column with no join of its
   * own; the chip says it (omit, never deny: the pick became a set of far
   * values, and the reader is told how).
   *
   * A consumer is under `travelled` OR under `narrowedFor`, never both: a
   * travelled clause was judged. ABSENT when nothing travelled — a dashboard
   * with no relation, or none whose consumers lack a column — so every
   * overview before this key is byte-identical.
   */
  readonly travelled?: Readonly<Record<string, TravelledAt>>;
  /**
   * THE CHARTS THIS SELECTION'S LINKS REACH, in the order the definition
   * lists the views (the views `encodings` lists, in its order, then any view
   * only `actors` names, in its key order; each view, then its layers — not
   * the integer-first key order of the `actors` object): one {@link ReachedView} per chart an edge
   * sends the selection to, with the response the edge sends. Sent by the
   * link; whether a chart draws it is not recorded. One hop: a response is
   * never passed on, so with links A→B and B→C a selection on A reaches B
   * only.
   *
   * Derived on every read from the record at the cursor: the link graph and
   * the selections there (`../reaches.ts`, the same edge `clausesReaching`
   * re-phrases the clause for, the same law the screen's `selectionForView`
   * applies). Nothing is stored on a commit, so a seek, an undo or a link edit
   * moves it, and the answer at a position is the same whoever acted. It is
   * the same after export, import and a seek to that position, with one
   * known exception: after a selection and then a link across a declared
   * relation, a live session says `how: 'narrowed'` and a replayed one
   * `'travelled'` (a fault of the relation-travel cache, older than this key,
   * to be fixed separately). ABSENT when no link reaches another chart.
   */
  readonly reaches?: readonly ReachedView[];
  /**
   * HOW MANY ROWS THIS SELECTION KEEPS ON ITS OWN, of how many: over the table
   * its view draws (a layer's own table, the default table for a view), the
   * rows that match this one clause with every other selection ignored, and
   * the rows of that table, both counted by the session's one count (the
   * count `selectedRowCount` is, at the rows this position saw). A missing
   * value is counted as the engine's clause reader counts it: a pick, a match
   * and a range keep no row whose value is missing, and an `exclude` keeps
   * none either (SQL's `NOT IN`). Live selections only, and only when the
   * caller asks (`overview({ selectionCounts: true })`; `viz.whats_here`
   * always asks). Absent where the count could not be read, and then
   * {@link keepsNotJudged} says why. See `../README.md`, "How many rows each
   * selection keeps".
   */
  readonly keeps?: SelectionKeeps;
  /**
   * Present exactly when {@link keeps} was asked for and could not be read:
   * `data-replaced` / `version-unknown` / `version-incomparable` (the table's
   * rows here are not the rows this position's commit saw,
   * `TimeState.notJudged`) or `count-refused` (the engine could not count) —
   * the words `AnalysisReadiness.guardNotJudged` uses — or
   * `changed-while-counted` (this selection was made, changed or replaced
   * while the counts were out, so no count is for the clause in force).
   */
  readonly keepsNotJudged?: KeepsNotJudged;
}

/** What one selection keeps on its own ({@link SelectionInfo.keeps}): `rows` of the `of` rows of `table`. */
export interface SelectionKeeps {
  readonly table: string;
  readonly rows: number;
  readonly of: number;
}

/** Why a selection carries no {@link SelectionKeeps} ({@link SelectionInfo.keepsNotJudged}). */
export type KeepsNotJudged = DataReason | 'count-refused' | 'changed-while-counted';

/**
 * One chart a selection reaches ({@link SelectionInfo.reaches}): what the
 * link SENDS there. It does not say the chart drew it: no built-in chart
 * draws `navigate` or a `mirror` of a range, and a bar draws `highlight` only
 * when its host supplies a count.
 */
export interface ReachedView {
  /** The chart's address: a viewId, or `viewId~layerId` for a layer. */
  readonly view: string;
  /** The response the edge sends. */
  readonly response: 'filter' | 'highlight' | 'navigate' | 'mirror';
  /**
   * How the selection arrives: `direct` as the source made it (field mappings
   * applied), `travelled` across a declared relation ({@link SelectionInfo.travelled}
   * says how), or `narrowed` — the chart's table cannot judge it, so it
   * filters nothing there ({@link SelectionInfo.narrowedFor} says why).
   */
  readonly how: 'direct' | 'travelled' | 'narrowed';
  /**
   * Cleared selections only: the edge's `onClear` that keeps something in
   * force after the clear — `leave` keeps the last selection, `excludeAll`
   * keeps nothing passing.
   */
  readonly held?: 'leave' | 'excludeAll';
  /** The chart's declared label, when the definition gives one; never invented. */
  readonly label?: string;
}

/**
 * Layer 4, the OFFER: one (view, emission kind) an act can reach. A voice is
 * DECLARED, so this list does not move with the cursor — the position it is
 * good at rides once, on `Overview.asOf`, and that is the id the act door
 * checks.
 */
export interface Offer {
  readonly viewId: string;
  readonly kind: EmissionKind;
}

/**
 * A view whose last selection was CLEARED, and what it was — read by a target
 * edge's `onClear` policy (layer 4). Inherits `narrowedFor`: a cleared source
 * an edge still keeps in force (`onClear: 'leave'`) still reaches, and where
 * the remembered clause filters nothing the same key says so, by consumer.
 */
export interface ClearedSelectionInfo extends SelectionInfo {
  /** The commit that cleared it. */
  readonly clearedBy: string;
  /** Recorded requester from the clearing commit, if opted in. */
  readonly clearedByActor?: Actor;
  /**
   * The views that a link in force AT THE CURSOR connects to this cleared
   * selection and that, under that link's `onClear: 'showAll'` (the default),
   * show all their rows again. Derived at the cursor like
   * {@link SelectionInfo.reaches}, so it is not a history of the clear: a link
   * edited after the clear changes it (an edge that was `none` when the
   * selection was cleared and is `filter` now lists its view). In the same
   * order as `reaches` (which lists the views a `leave` or `excludeAll` link
   * still holds). ABSENT when no such view.
   */
  readonly released?: readonly string[];
}
