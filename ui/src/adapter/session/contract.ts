import type { SaveSelectionSource, SortAsk } from 'vizfootprint/session';
import type { ChartEmission } from 'vizfootprint/selection';
import type { AdoptSummaryView, SessionViewState } from '../model/state.js';
import type { CompareView } from '../model/paths.js';
import type { LayoutChange, LayoutNote } from '../model/layout.js';
import type { ProseStatusView } from '../model/prose.js';
import type { AggregatePick } from '../model/tables.js';
import type { DataViewId } from 'vizfootprint/branches';
import type { NavigateViewState } from '../../contract/types.js';
import type { SheetArrangementProp, SheetArrangementValues } from '../../sheet/arrangement.js';
import type { SortSpec } from 'vizfootprint/data';
import type { LinkEdit, DescribeOutcome, ApplySavedOutcome } from './outcomes.js';

/**
 * A DOOR HANDS BACK WHAT THE SESSION SAID.
 *
 * Every door that LANDS AN ACT answers with {@link DescribeOutcome} — the one
 * shape for "did it land, and what did it say" — so a host reads a refusal the
 * same way at every one of them and never re-reads the fold to find out
 * (`../README.md`, law 3: a door that discards its own answer is a door
 * that has not been finished). `applySaved` is the single exception and the
 * type says why: an apply is honest PER CONDITION, so its true arm carries the
 * half that did not land. An answer that was lost on the way says so
 * (`status: 'unknown'`): it is neither a landing nor a refusal.
 *
 * The doors that still answer `void` are the ones the session gives no answer
 * for, and each says so beside itself: `refresh` is a read, and `bookmark` and
 * the path / trail actions are fire-and-reconcile over their own endpoints,
 * which answer nothing at all on a polled source (a refusal arrives as a typed
 * gap in the next snapshot). Widening those is a WIRE change, not a return
 * type, and inventing an answer for them would be a claim the session never
 * made.
 */
export interface SessionView {
  /** The last published snapshot, initially empty. A direct session write can finish before the view reads it. */
  getState(): SessionViewState;
  /** Runs when a new snapshot is ready. Read it with `getState()` inside the listener. */
  subscribe(listener: () => void): () => void;
  /** Re-read the source. A READ, not an act — there is no gesture here for the session to refuse. */
  refresh(): Promise<void>;
  /**
   * Turn a chart's R3 emission into a filter/select commit (charts never build clauses). `intent` is the reason the
   * person gave, recorded as `cause.intent`; with none, none is recorded. The same holds for `clear`, `clearAll` and
   * `setPolarity`.
   *
   * A LAYOUT NOTE CANNOT REACH THIS DOOR, and now it cannot be written either:
   * `DataViewId` resolves a `layout:${scope}` identity to `never`, so
   * `view.emit('layout:dashboard', …)` is a COMPILE error and not only a typed
   * gap at run time. The type is `src/branches/fold.ts`'s, beside the `keyOf`
   * law that makes inertness true, so the two cannot drift. A viewId known only
   * as `string` still passes — see the type's own note.
   */
  emit<Id extends string>(viewId: Id & DataViewId<Id>, emission: ChartEmission, intent?: string): Promise<DescribeOutcome>;
  /**
   * SET-1: clear one view's live selection KIND-FAITHFULLY — a cleared point /
   * interval / cell / match commit of that view, a real act with a cause,
   * never a silent reset. No-op when the view holds no live clause.
   */
  clear<Id extends string>(viewId: Id & DataViewId<Id>, intent?: string): Promise<DescribeOutcome>;
  /**
   * Clear every selection the screen shows as ONE act and one commit that
   * names each selection it cleared — or nothing, when the session refuses it
   * (the refusal's sentence is the answer). One step back undoes it whole.
   * No-op when nothing is shown.
   */
  clearAll(intent?: string): Promise<DescribeOutcome>;
  /**
   * Layer 4: edit ONE edge of the link graph as a commit — what `target` does
   * with `source`'s `kind` emission; `response: null` un-declares the edit so
   * the def's rule shows through. The matrix editor's one door.
   */
  link(edge: LinkEdit, intent?: string): Promise<DescribeOutcome>;
  /**
   * SET-1: flip a view's live point/match between KEEP and EXCLUDE (a point
   * becomes a one-value set). An interval or a cell has no polarity — no-op.
   */
  setPolarity(viewId: string, exclude: boolean, intent?: string): Promise<DescribeOutcome>;
  /** UI-0: rebind a view's visual channel to a field. */
  reencode(viewId: string, channel: string, field: string, intent?: string): Promise<DescribeOutcome>;
  /** Encoding plane: rebind SEVERAL channels in one act — a swap is `{ x: <the y field>, y: <the x field> }` and lands as ONE commit. */
  reencodeSet(viewId: string, bindings: Readonly<Record<string, string>>, intent?: string): Promise<DescribeOutcome>;
  /** The chart text layer: set one of a view's words as a record (the person as author unless the record says otherwise); null = back to the def's own words. */
  /** Land a prose record (null = back to the declaration). The answer says whether it landed — a refusal carries the session's sentence, so the words are never lost to a silent no. */
  describe(viewId: string, slot: ProseStatusView['slot'], record: Readonly<Record<string, unknown>> | null, intent?: string): Promise<DescribeOutcome>;
  /** The chart text layer: PROPOSE words for a slot — they land in its proposal lane for a person to accept, never as the live words. */
  propose(viewId: string, slot: ProseStatusView['slot'], record: Readonly<Record<string, unknown>>, intent?: string): Promise<DescribeOutcome>;
  /** Accept the open proposal (by its commit id): its words land on the slot, marked as accepted from it. */
  acceptProposal(viewId: string, slot: ProseStatusView['slot'], proposal: string, intent?: string): Promise<DescribeOutcome>;
  /** Decline the open proposal with a reason that stays on the record. */
  declineProposal(viewId: string, slot: ProseStatusView['slot'], proposal: string, reason: string, intent?: string): Promise<DescribeOutcome>;
  /**
   * record a pan/zoom view state through the `navigate` dispatch verb.
   * Deliberately NON-filtering — a viewport is not a data claim. With a view
   * state it is the whole window the view is asked to show next, landed as the view's
   * window (`views[].window`; a position channel it does not name shows its
   * whole range, and the session says in words why it refuses one); without
   * one it lands nothing. A navigate against an undeclared view files a typed
   * `needs-view` gap at the session tier.
   */
  navigate(viewId: string, viewState?: NavigateViewState): Promise<DescribeOutcome>;
  /**
   * Ask a view to show its rows in this order, first key first (`[]` = the table's own order again) — one
   * recorded act through `navigate` with `sort`, served back on `views[].sort`. It filters nothing; undo, a
   * step back and a replay restore the order before it. The words default to the session's words for the order.
   */
  setSort(viewId: string, sort: SortAsk, intent?: string): Promise<DescribeOutcome>;
  /**
   * LY-1: set the cockpit arrangement — preset (Flow / Grid / Focus), cell
   * order, or the focused chart. Wraps the SAME `navigate` dispatch verb under
   * the `layout:dashboard` identity (recorded, deliberately non-filtering; the
   * session fold carries it, so time-travel and path switches restore it).
   * Each provided prop lands ONE commit with a plain-words intent
   * ("layout = focus on scatter"). Works over both sources.
   *
   * Every provided prop is still landed whatever any of them answers; the
   * answer is the FIRST refusal, as `clearAll`'s is.
   */
  setLayout(change: LayoutChange): Promise<DescribeOutcome>;
  /**
   * LY-1, THE GENERIC DOOR: one layout note — a (scope, prop, value) triple
   * with the HOST'S OWN WORDS — under `layout:${scope}`.
   *
   * `setLayout` serves the cockpit's three props and `setSheetArrangement` a
   * sheet's four; a third-party scope had neither, which is why a worked
   * consumer rode the cockpit's `order` for a desk of its own. This is the door
   * that scope needed, and the other two are wrappers over it rather than
   * rivals to it.
   *
   * Three things it gets right that `setLayout` does not:
   *
   * - **The host owns the words.** `LayoutNote.words` is what the commit rail
   *   shows. Nothing composes a machine sentence for a vocabulary it does not
   *   know.
   * - **It hands back its refusal.** `Promise<DescribeOutcome>`, so a host
   *   learns that its arrangement did not land WITHOUT re-reading the fold.
   *   The sentence is the session's own (a bare scope, a blank prop, a value it
   *   will not carry) — this door re-words none of them, and judges only the
   *   one thing the session cannot see: that the act has words at all.
   * - **The note is INERT by construction**, exactly as the other two are: a
   *   `layout:` commit never enters `activeFilters` and never reaches
   *   `foldDiff` (`src/branches/fold.ts` · `LAYOUT_VIEW_PREFIX`), so no row's
   *   standing can change because a reader rearranged a desk.
   *
   * For a viewer-confirmed proposal supply { at: stateShown, as: 'user' }.
   * This requires a refreshed native user view with action refresh enabled.
   * The session checks the original position again at the actual write.
   *
   * A host with a LIST value should spend `cellOrderToLayoutValue` /
   * `cellOrderFromLayoutValue` rather than joining its own — one grammar per prop
   * is the whole reason this door exists in this shape.
   */
  setLayoutNote(note: LayoutNote, confirmation?: { readonly at: SessionViewState; readonly as: 'user' }): Promise<DescribeOutcome>;
  /**
   * LY-1, in a SHEET's own scope: land the order a grid is in, under
   * `layout:sheet:<viewId>`.
   *
   * A sort is an ACT, not a read — it replaces the order every later window is
   * answered in — so it belongs on the trace, and the verb it lands through is
   * one of the ten this library already has. The commit is inert exactly as the
   * cockpit's arrangement is: recorded, folded, restored at a cursor, and never
   * a data claim. `undefined` clears the sort, which is itself an act and says
   * so in its own words.
   *
   * Read it back with `sheetSortOf(state.layouts, viewId)` and hand it to
   * `<Sheet sort=…>`; nothing here is judged, and a value the session refuses
   * (too long, say) files its own typed gap in the session's words.
   */
  setSheetSort(viewId: string, sort: readonly SortSpec[] | undefined): Promise<DescribeOutcome>;
  /**
   * LY-1, THE WHOLE SHEET ARRANGEMENT: one act, one prop — `sort`, `hidden`,
   * `order` or `frozen` — under `layout:sheet:<viewId>`.
   *
   * The generalisation of `setSheetSort`, and the same road: each prop is one
   * (scope, prop) pair, last-wins, inert, restored at a cursor, and no verb was
   * added for any of them. `undefined` CLEARS a prop, which is itself an act and
   * says so in its own words.
   *
   * The words are not the caller's: `arrangementWords` writes them from the value
   * this view already holds at the cursor and the one being landed, so a rail
   * sentence can never disagree with the value beside it on the same commit.
   *
   * Read them back with `sheetSortOf` / `sheetHiddenOf` / `sheetOrderOf` /
   * `sheetFrozenOf` over `state.layouts` and hand them to `<Sheet>`; nothing here
   * is judged, and a value the session refuses files its own typed gap.
   */
  setSheetArrangement<P extends SheetArrangementProp>(viewId: string, prop: P, value: SheetArrangementValues[P]): Promise<DescribeOutcome>;
  analyze(analysisId: string, intent?: string): Promise<DescribeOutcome>;
  /**
   * ADD A DERIVED COLUMN: a formula over the columns this table already has,
   * landed as an ACT — never an edit of the rows.
   *
   * It rides the `analyze` verb with its own declaration attached (the library's
   * `declareAnalysis(id, def)` door): the record is a builtin `formula`, which
   * is DATA, so it crosses the wire to a polled session exactly as it reaches an
   * in-process one, and the same library judges it either way. Nothing is judged
   * here — the grammar, the columns and the name are the session's to answer,
   * and its own sentence comes back on the refused arm.
   *
   * The analysis is registered under the COLUMN'S NAME, which is the name a
   * person will look for in `why` and in the log. Adding the same name again
   * supersedes the rule, exactly as re-running an analysis does; the columns
   * earlier acts landed keep their own numbers, because a derived column
   * belongs to the act that made it.
   */
  addColumn(name: string, expression: string, opts?: { readonly table?: string }): Promise<DescribeOutcome>;
  /**
   * ADD AN AGGREGATE: a derived TABLE of one row per group, cut from the rows
   * of `table` visible at the cursor — the column door's twin, one level out.
   *
   * It rides the same `analyze` verb with a builtin `aggregate` declaration
   * attached, so it crosses a wire to a polled session exactly as it reaches an
   * in-process one and the same library judges it either way. The one thing
   * owned here is the MEASURE TREE: a picked measure is a one-argument reducer
   * over one column (`sum` of `cases`), and this is where that shape is written
   * down, so a screen never has to know the grammar. Everything else — the
   * name, the group columns, whether a reducer may read that column — is the
   * session's to answer, in its own words.
   *
   * The analysis is registered under the TABLE'S NAME, the name a person will
   * look for in `why` and in the log; cutting it again supersedes the record,
   * as re-running any analysis does.
   */
  addAggregate(name: string, pick: AggregatePick, opts?: { readonly table?: string }): Promise<DescribeOutcome>;
  /**
   * Move the read-only cursor to a commit, and say what the SESSION said: it
   * landed, or it was refused — judged before anything moved — with the
   * session's own sentence, never one written here. The answer is the shared
   * gesture shape ({@link DescribeOutcome}); the cursor itself is not on it,
   * because the next snapshot already serves it and a second copy is a second
   * thing to keep in step (README, law 1).
   */
  seek(commitId: string): Promise<DescribeOutcome>;
  /** One step back over `seek`, and it hands back what `seek` said. No earlier step to stand on = nothing asked, nothing refused. */
  stepBack(): Promise<DescribeOutcome>;
  /** One step forward over `seek`, and it hands back what `seek` said. No later step = nothing asked, nothing refused. */
  stepForward(): Promise<DescribeOutcome>;
  /**
   * Name this moment. Answers NOTHING, deliberately: this is the one act with
   * its own endpoint on a polled source (`endpoints.bookmark`), and that
   * endpoint's contract is fire-and-reconcile — no body comes back to read, so
   * there is no session sentence to hand on. Giving it one would mean changing
   * the wire, which is a different packet.
   */
  bookmark(label: string): Promise<void>;
  /** For a native session or an opted-in polling endpoint. */
  tryBookmark?(label: string): Promise<DescribeOutcome>;
  // ── saved selections: saved LOGIC in the library's store (never a commit somebody named) ──
  /**
   * Name a picture: the whole live selection (the default), one view's, or
   * explicit conditions. Lands NO commit — naming is not an act on the data.
   * It then rides `state.saved` with its own id, and applies with `applySaved`.
   */
  saveSelection(name: string, what?: SaveSelectionSource): Promise<DescribeOutcome>;
  /** Rename a picture BY ITS ID. Free, even while notes link it: they link the id, so only the words an anchor shows may go stale. */
  renameSaved(savedId: string, to: string): Promise<DescribeOutcome>;
  /**
   * Apply a picture BY ITS ID — the identity a note's words carry and the row's
   * key, so a rename never breaks either. `replace` (the default) clears the
   * other live filters first so the picture comes back; `layer` adds to what is
   * selected now. Judged first: an apply that could land nothing clears
   * nothing, and says why.
   */
  applySaved(savedId: string, opts?: { readonly mode?: 'replace' | 'layer' }): Promise<ApplySavedOutcome>;
  /** Back to the tip over `seek`, and it hands back what `seek` said. Already at the tip = nothing asked, nothing refused. */
  returnToNow(): Promise<DescribeOutcome>;
  // ── named paths (BR-2 over BR-1) — state rides `state.paths` ──
  // These SIX and the three trail actions below answer `void` on purpose. None
  // of them rides the `dispatch` helper: in-process they call the session's own
  // BR-1/TL-1 methods, and on a polled source they POST to `endpoints.paths` /
  // `endpoints.bringOver` / `endpoints.undo`, whose contract is
  // fire-and-reconcile — nothing is read back off the wire, so a refusal is
  // served as a typed gap in the next snapshot instead. Handing back an outcome
  // here would have to invent one for the polled half, which is a claim the
  // session never made; the honest fix is the endpoint, in its own packet.
  /** Switch to a named path: jump to its tip and make it the active line of work. */
  switchPath(name: string): Promise<void>;
  /** Rename a path (a rejected rename files a typed gap; the next refresh shows it). */
  renamePath(from: string, to: string): Promise<void>;
  /** Start a NEW named path at a commit (auto-named from that step when `name` is omitted). */
  newPathAt(commitId: string, name?: string): Promise<void>;
  /** Compare two positions (path names or commit ids) — a plain-language diff, read-only. */
  compare(aRef: string, bRef: string): Promise<CompareView>;
  /** Bring one step from another path over to where you are (lands a `replayedFrom` commit). */
  bringOver(commitId: string): Promise<void>;
  /** Undo one step: restore the value from just before it (lands a `revertOf` commit). */
  undo(commitId: string): Promise<void>;
  // ── the trail lifecycle (TL-1) — hidden, not erased ──
  /** Hide a dead-end path. Its steps stay in the log and the statistics still count them. */
  archivePath(name: string): Promise<void>;
  /** Un-hide an archived path, exactly as it was. */
  restorePath(name: string): Promise<void>;
  /**
   * Drop everything after a step on your own path. The abandoned part is KEPT as
   * an archived path (findable, restorable); `commitId` omitted means "from the
   * cursor". A refusal lands as a typed gap in the next snapshot.
   */
  discardFromHere(commitId?: string): Promise<void>;
  /** Replay another path's steps onto yours, one ordinary commit each. Answers with a summary to show. */
  adoptPath(name: string): Promise<AdoptSummaryView>;
  dispose(): void;
}
