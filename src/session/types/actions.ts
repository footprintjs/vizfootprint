import type { Cause } from '../../cause/index.js';
import type { FieldMapping, LinkOnClear, LinkResponse, LinkKind, ChannelPair } from '../../links/types.js';
import type { CellClause, IntervalClause, WalkAsk } from '../../data/index.js';
import type { ProseRecord, ProseSlot } from '../../prose/index.js';
import type { WindowAsk } from '../viewWindow.js';
import type { SortAsk } from '../viewSort.js';

// ── The dispatch action vocabulary (SPEC §9). ──────────────────────────────────

/**
 * The `filter` verb's interval shape — single-sourced from `src/data`'s
 * `IntervalClause` (the seam that actually EVALUATES it), so this type and
 * the data layer's own can never drift: `[lo, hi]`, a half-open pair with one
 * bound `null` (e.g. `[150, null]` — "150 or more"), numeric or ISO-8601
 * date-string bounds (never mixed), or `null` to clear the filter entirely.
 */
export type FilterRange = IntervalClause['value'];

/**
 * The cell-select value pair — single-sourced from `src/data`'s `CellClause`
 * (the seam that actually EVALUATES it), the `FilterRange` precedent exactly:
 * `[x side, y side]` where each side is an interval `[lo, hi]` (half-open
 * allowed, numeric or ISO-date-string bounds) or a point value; or `null` to
 * clear the whole cell.
 *
 * A side's own `null` is NOT a clear — it is IS NULL, the blanks in that column
 * (`CellSide`, `src/data/types.ts`): `values: [null, 'Formal']` selects the rows
 * whose x is blank AND whose category is Formal, and on ordinary data that is
 * zero rows with a live clause. A cell has no per-side clearing; only
 * `values: null` clears the whole cell.
 */
export type CellValues = CellClause['value'];

export type DispatchAction =
  /**
   * The POINT form of `select`: one value on one field. `value: null` CLEARS
   * it — the one spelling of cleared, shared with `range: null`,
   * `values: null` and a cell's `values: null`, because it is the only one
   * that survives JSON (`../README.md`, beside law 6). Every other kind says so
   * in its type; a point's slot is `unknown`, so the door says it instead — a
   * MISSING value is refused (`guard-failed`), never read as a clear.
   */
  | { readonly verb: 'select'; readonly viewId: string; readonly field: string; readonly value: unknown; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  /**
   * The MATCH form of `select` (SET-1): one field, MANY values — the plural of
   * a point (shift-click adds one, a drag crosses a run). `exclude: true`
   * keeps everything BUT them. Same verb, same intent class, same fold key
   * (`selection:${viewId}`, last-wins per view); `values: null` clears (the
   * cleared-interval rule).
   */
  | { readonly verb: 'select'; readonly viewId: string; readonly field: string; readonly values: readonly unknown[] | null; readonly exclude?: boolean; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  /**
   * The CELL form of `select` (D30): one heatmap-cell gesture selects on TWO
   * fields at once ("price 100–150 AND category Formal") and lands ONE
   * commit whose predicate is the AND of both sides — never two
   * correlationId-linked commits. Same verb, same intent class, same fold key
   * (`selection:${viewId}`, last-wins per view) — the vocabulary stays at 8
   * verbs. `values: null` clears the cell (the cleared-interval rule); a
   * `null` INSIDE the pair is IS NULL on that side, never a clear
   * ({@link CellValues}).
   */
  | { readonly verb: 'select'; readonly viewId: string; readonly fields: readonly [string, string]; readonly values: CellValues; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  /**
   * The CLEAR form of `select`: every selection in force (`clear: 'all'`), or those on the views named, cleared as
   * ONE act that lands ONE commit (`CommitRecord.clears`, `../clearAll.ts` · `clearAllAction`) — or nothing, when it
   * is refused. It names the identity its commit lands under, `selections:clear` (as a layout note names
   * `layout:<scope>`), so every select form still names a `viewId`. Same verb and intent class; the vocabulary stays
   * at 8 verbs. A view named that holds no selection is passed over; nothing in force is refused in a sentence. One
   * selection in force is cleared by the ordinary clear of that one, stored as a single clear always was.
   */
  | { readonly verb: 'select'; readonly viewId: 'selections:clear'; readonly clear: 'all' | readonly string[]; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  /**
   * The NEIGHBOURHOOD form of `select` (packet 5): ONE gesture on a node
   * selects the ties INSIDE the walked set. `field` names one ENDPOINT column
   * of the act's own table (the edges table — `source`), `seed` is the node
   * the walk starts from; the session reads the declared relations to find
   * the other endpoint, walks the edges ONCE at the cursor, and lands ONE
   * commit carrying the question (seed, derivation, hops, `to` for a path)
   * with its answer (the walked ids). `seed: null` clears it (the
   * cleared-interval rule); `seed` missing is refused, exactly as a point's
   * missing value is.
   *
   * WHY the act names an endpoint and not the node table: a clause names
   * columns of the table it is judged against, and this clause's predicate is
   * "both ends are in the set" over the EDGES table. The node table is
   * reached from there, through the relation the endpoint declares.
   */
  | {
      readonly verb: 'select';
      readonly viewId: string;
      readonly field: string;
      readonly seed: unknown;
      /** WHICH WALK to run from the seed ({@link WalkAsk}) — absent = one hop of ego, the walk that existed before the other two. */
      readonly walk?: WalkAsk;
      readonly cause: Cause;
      readonly correlationId?: string;
      readonly asOf?: string;
    }
  /** Layer 4: `asOf` names the offer (from whats_here.offers) an act answers; a stale one is refused by naming the current one. */
  | { readonly verb: 'filter'; readonly viewId: string; readonly field: string; readonly range: FilterRange; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  | { readonly verb: 'annotate'; readonly target: string; readonly note: string; readonly cause: Cause; readonly correlationId?: string }
  /**
   * Layer 4 `link`: edit ONE edge of the link graph — what `target` does with
   * `source`'s `kind` emission. Validated like a declared edge (a refusal in a
   * sentence); folds last-wins per edge id; `response: null` un-declares the
   * edit so the def's rule shows through again.
   */
  | {
      readonly verb: 'link';
      readonly source: string;
      readonly kind: LinkKind;
      readonly target: string;
      readonly response: LinkResponse | null;
      readonly mapping?: readonly FieldMapping[];
      /** Encoding edges only: which channels follow (absent = every channel both ends share, written out at materialization). */
      readonly channels?: readonly ChannelPair[];
      readonly onClear?: LinkOnClear;
      /** How the emission folds down to the target's rows — required when the edge crosses grains. */
      readonly fold?: string;
      readonly cause: Cause;
      readonly correlationId?: string;
    }
  /**
   * The prose plane, in three modes told apart by the key each mode REQUIRES —
   * never by a sibling key's presence. WHY three members and not one with
   * optional `accept`/`decline`: `record: null` is the live spelling of "back
   * to the def's own words", so one shape would let an accept whose key was
   * dropped type-check as a clear and LAND one.
   *
   * Set one of a view's words — title, caption, altShort, altLong, howToRead —
   * as a record with an author; `null` = back to the def's own words.
   * `proposal: true` lands the record in the slot's proposal lane for a person
   * to accept, never as the live words.
   */
  | { readonly verb: 'describe'; readonly viewId: string; readonly slot: ProseSlot; readonly record: ProseRecord | null; readonly proposal?: boolean; readonly cause: Cause; readonly correlationId?: string }
  /** Accept the open proposal with this commit id: its record lands on the slot with `author.acceptedFrom`. */
  | { readonly verb: 'describe'; readonly viewId: string; readonly slot: ProseSlot; readonly accept: string; readonly cause: Cause; readonly correlationId?: string }
  /** Decline the open proposal with this commit id, with a reason that stays on the record. */
  | { readonly verb: 'describe'; readonly viewId: string; readonly slot: ProseSlot; readonly decline: { readonly proposal: string; readonly reason: string }; readonly cause: Cause; readonly correlationId?: string }
  /**
   * `navigate` — record a VIEW-state move; deliberately NON-filtering (a
   * viewport or an arrangement is not a data claim). Two shapes share the verb:
   *   • a declared view (pan/zoom): the verb itself is the record — no commit
   *     lands; the view state rides `cause.intent` as inert data (RP-1).
   *   • the `layout:${scope}` synthetic identity (LY-1 — e.g.
   *     `layout:dashboard`): `field` names the arrangement prop (`preset` /
   *     `order` / `focus`), `value` its plain-string value, and ONE
   *     cause-tagged commit LANDS so the session fold carries the arrangement
   *     through seek / switchPath / fork (time-travel restores the layout).
   *   • a declared view WITH `window` (what range of x / y it is asked to show;
   *     `null` on a channel asks for its whole range again): ONE commit lands as the view's
   *     layout note (`../viewWindow.ts`), filters nothing, and is served back
   *     on `ViewInfo.window`; a reset of channels that hold no window lands
   *     nothing. Without `window` the act is the first shape. The plain
   *     layout door refuses the `window:` scope: a window has one door.
   *   • a declared view WITH `sort` (the order it is asked to show its rows
   *     in, first key first; `[]` is the table's own order again): ONE commit
   *     lands as the view's layout note (`../viewSort.ts`), filters nothing,
   *     and is served back on `ViewInfo.sort`; clearing a view with no sort
   *     lands nothing. The plain layout door refuses the `sort:` scope, and
   *     one navigate asks for a window or a sort, never both.
   */
  /** `asOf`, when named, is judged as a select's is: the navigate lands only at that position (never required). */
  | { readonly verb: 'navigate'; readonly viewId: string; readonly field?: string; readonly value?: string; readonly window?: WindowAsk; readonly sort?: SortAsk; readonly cause: Cause; readonly correlationId?: string; readonly asOf?: string }
  | {
      readonly verb: 'analyze';
      readonly analysisId: string;
      readonly input?: readonly Record<string, unknown>[];
      /**
       * Declare the analysis as part of the act, under `analysisId` — the
       * `declareAnalysis(id, def)` door as a dispatch. A record naming a
       * builtin is DATA, which is what lets a person add a formula column from
       * a screen without anybody writing TypeScript; a malformed one is
       * refused in the library's own sentence and lands nothing.
       */
      readonly def?: import('../../def/types.js').AnalysisSlot;
      /** Which table to read / write into. Default: the session default table. */
      readonly table?: string;
      readonly cause: Cause;
      readonly correlationId?: string;
    }
  | { readonly verb: 'fork'; readonly fromCommitId: string; readonly cause: Cause }
  | { readonly verb: 'bookmark'; readonly label: string; readonly cause: Cause }
  /**
   * The 8th verb (Q6 completeness gap, orchestrator-adjudicated): rebind a
   * view's visual CHANNEL (e.g. `x`) to a different data `field` — a
   * state-changing transition (R1: lands a cause-tagged commit; R2: replays;
   * time-travel: the fold carries the encoding, so `seek` restores the old one).
   */
  | { readonly verb: 'reencode'; readonly viewId: string; readonly channel: string; readonly field: string; readonly cause: Cause; readonly correlationId?: string }
  /** Encoding plane: several channels in ONE act — a swap is `{ x: <the y field>, y: <the x field> }` — judged as a whole, landed as one commit. */
  | { readonly verb: 'reencode'; readonly viewId: string; readonly bindings: Readonly<Record<string, string>>; readonly cause: Cause; readonly correlationId?: string };
