/**
 * The names a SESSION-AUTHORED commit lands under — the ones no caller supplies
 * and no data column may take.
 *
 * A commit's `viewId` and `field` are, most of the time, a person's: the view
 * they gestured on, the column they picked. But the session also lands commits
 * that are not gestures on data — a re-encode, a link edit, a chart
 * registration, a note, an arrangement — and each of those needs an identity
 * on the same wire. It gets one by RESERVING a name: a synthetic `viewId` in a
 * namespace `runtime.views` will never hold, or a `field` a probe is refused
 * for.
 *
 * They live here rather than in `session.ts` because they are the one part of
 * the wire the session owns outright, and because a reader asking "can a column
 * be called this?" should find the whole answer in one place. The prefixes
 * themselves are NOT minted here — they are single-sourced from
 * `src/branches/fold`, which folds the same wire from the log alone, so the two
 * layers share the literal bytes and cannot drift. This module composes them
 * into the exact strings the session writes.
 *
 * **Before you add one**: a new reserved field must go into
 * {@link RESERVED_PROBE_FIELDS} in the same edit, or a data column of that name
 * will land as a session commit and be read back as one. That is the whole
 * hazard this file exists to keep in one place.
 */
import { TEST_ANALOG_FIELD } from '../fdr/fromLog.js';
import type { Actor } from '../cause/index.js';
// TYPE only: the act's declaration is the def layer's shape, and naming it here
// adds no value edge between the two layers (see `../def/register.ts`).
import type { BuiltinAnalysisDecl } from '../def/builtinAnalyses.js';
import { isDeclaredBy } from './names/declarer.js';
import type { SupersededName } from './names/rule.js';
import { CHART_VIEW_PREFIX, ENCODING_VIEW_PREFIX, LINK_VIEW_PREFIX } from '../branches/fold.js';

/** Reserved log fields the session lands non-filter commits under (never real data columns). */
export const ANALYSIS_FIELD = '__analysis__';
export const ANNOTATION_FIELD = '__annotation__';
/**
 * The field a bookmark commit carried its label under. The session lands NO
 * bookmark commits any more (a bookmark lives beside the log, not in it), but
 * the field stays reserved from probes: the UI's log reader still labels a
 * `__bookmark__` commit "bookmark", so a data column of that name would read as
 * a bookmark that never was.
 */
export const BOOKMARK_FIELD = '__bookmark__';
/** the field an agent-authored chart's spec-registration commit lands under. */
export const CHART_FIELD = '__chart__';

/**
 * WHAT AN `__analysis__` COMMIT'S VALUE CARRIES — the act, in enough detail to
 * perform it again.
 *
 * It used to carry the analysis id alone, which was redundant: the id is
 * already in the `viewId` (`analysis:<id>`), so the slot said nothing the
 * record did not already say. What the record did NOT say was the TABLE the
 * analysis read — `declareAnalysis(id, { table })` takes one and the commit
 * forgot it. That is a record of an act that cannot be performed again, and a
 * replay reading it had to assume the default table: on a multi-table
 * dashboard it re-ran the act over the wrong rows and landed wrong numbers
 * under the right provenance, silently. The table lives here now, beside the
 * identity, because the identity is what the slot was already for.
 *
 * The `pValue` lane (a `kind:'test'` analysis, `TEST_ANALOG_FIELD`) carries the
 * SAME two fields, plus the p-value: `TestAct` (`src/fdr/fromLog.ts`) is this
 * shape widened by one number. It used to carry the bare p-value and nothing
 * else, which made a test analysis that ALSO writes columns a capability the
 * library permitted and could not replay — refused at judge time for saying so
 * honestly. One reader ({@link analysisActOf}) now answers "which analysis,
 * over which table?" for both lanes, which is why the refusal is gone rather
 * than special-cased. See `./README.md`, law 6.
 */
export interface AnalysisAct {
  /** The declared analysis this commit ran. Also in the `viewId`; kept here so the value is the whole act. */
  readonly id: string;
  /** The table it READ. Not the table its output landed in — that is the analysis's own declared data. */
  readonly table: string;
  /**
   * The table its columns LANDED ON, when that is not the table it read — present
   * only then, so every act that landed on the table it read is the bytes it
   * always was. Its values were placed there by row key, never by position
   * (`./rowPlacement.ts`): the record says which table they were computed over
   * (`table`) and which they sit beside (this).
   */
  readonly landsOn?: string;
  /** Rows of `landsOn` that got no value — no row it was computed over has their key. Present exactly with `landsOn`. */
  readonly missing?: number;
  /** Computed values that were not written — no row of `landsOn` has their key. Present exactly with `landsOn`. */
  readonly unplaced?: number;
  /**
   * What a replay has to know of the rows, when the app handed them in
   * (`DeclareAnalysisOptions.input`). No log carries rows (`./runtime/analysis/givenRows.ts`).
   *
   * - `{ columns }`: the table's own rows with no other columns than these, in this order.
   *   A replay hands over the same. A step that is carried to another path keeps the list,
   *   also where a column of it is not on that path.
   * - `'given'`: other rows, as far as anybody knows. Such an act cannot be made again: a
   *   replay lands none of its columns and says so (`ReplayResult.notMade`), and it is
   *   not carried to another path.
   *
   * Absent for an act that read the table itself, and where the table gives the same rows
   * or the same answer.
   */
  readonly rows?: 'given' | { readonly columns: readonly string[] };
  /**
   * The columns that the act computed for its table to take, where its record alone does not
   * say them: a replay makes these and no others, and knows which are missing where it cannot.
   * A column without values is not among them, nor one whose name the table is known to hold
   * itself. They are named before they are written, so one that the engine then refuses is
   * among them, and the act's `gap` says so.
   *
   * - On every act of CODE, which has no record, and empty where it computed no such column
   *   (a number, a table). One without it was recorded by a version before 11.8.0.
   * - On an act of a `bringOver`, which calls its columns after the relations of the dashboard,
   *   and of a record that landed only some of the columns it names. One of 14.0.0 or before does
   *   not have it.
   */
  readonly lands?: readonly string[];
  /**
   * The analysis's OWN DECLARATION, when it has one that is data: the builtin
   * record it was built from.
   *
   * Present for a record-declared analysis and absent for a module or a raw
   * def, and the asymmetry is not a policy — a record is data and a function is
   * not, so only the first can ride on a commit. What it buys is the whole of
   * law 6 for an analysis nobody wrote in TypeScript: a formula somebody typed
   * into the desk, or a dashboard a person made in the wizard, replays from the
   * log alone, with nothing registered on the replaying session first.
   *
   * Inert (R12): stored and echoed verbatim, judged by the same validator that
   * judged it at declaration, never interpreted here.
   */
  readonly def?: BuiltinAnalysisDecl;
  /**
   * `false` when what the act ran is not the declaration in force under the id, and leaves
   * that one in force: a step brought over from another path runs what it ran
   * there (`./runtime/analysis/carriedStep.ts`). Present only then.
   */
  readonly declares?: false;
  /**
   * WHOSE DECLARATION THE ACT RAN: the definition's, the host's, or that of an act of this
   * actor. A name answers for who declared it and never for who ran it (`./names/rule.ts`),
   * and a log cannot show who that was by itself: a host's registration is not in it, nor is
   * an act that was refused though its declaration stayed in force.
   *
   * Present on every act of an agent, on every act that ran what an agent declared, and on
   * every step that was brought over, as the path it came from need not be in the log. Up to
   * 14.0.0 no act said it (`./names/standing.ts` says how those are read), and an act that runs
   * what such a log left open does not say it either. Where any other act lacks it, no agent is
   * involved.
   */
  readonly declaredBy?: 'definition' | 'host' | Actor;
  /**
   * The names this act took from an analysis an agent declared — present only
   * when it took one, so every act that took none is the bytes it always was.
   * A declaration that is not an agent's may take a name an agent's holds
   * (`./names/rule.ts`); the record says which analysis held it
   * before, so the swap under every chart that reads the name is never silent.
   */
  readonly supersedes?: readonly SupersededName[];
  /**
   * `true` when a person's, the system's or the host's act declared again the
   * very record an agent's act declared: from this act on the declaration is
   * its actor's (`./names/rule.ts`). Present only then — a re-run, or
   * a re-declaration that changes nobody's declaration, carries the record
   * alone, and every act written before it is the bytes it always was.
   */
  readonly adopts?: true;
}

/**
 * The act an analysis commit records — on EITHER lane — or `undefined` when its
 * value does not carry one: a foreign log, or a hand-built record. Total: it
 * never throws and never guesses. A `TestAct` reads as an act here (its extra
 * `pValue` is simply not this reader's business), which is what lets a replay
 * ask one question of both lanes.
 */
export function analysisActOf(value: unknown): AnalysisAct | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const { id, table, landsOn, missing, unplaced, rows, lands, def, declares, declaredBy, supersedes, adopts } = value as { readonly [K in keyof AnalysisAct]?: unknown };
  if (typeof id !== 'string' || id.length === 0) return undefined;
  if (typeof table !== 'string' || table.length === 0) return undefined;
  // The declaration is read back as SHAPE only — an object, or nothing. What it
  // declares is judged where it is used, by the validator that judged it when
  // it was written; a reader that guessed here would be a second judge.
  const declared = def !== null && typeof def === 'object' && !Array.isArray(def);
  const placed = typeof landsOn === 'string' && landsOn.length > 0;
  return {
    id,
    table,
    ...(placed ? { landsOn } : {}),
    ...(placed && isCount(missing) ? { missing } : {}),
    ...(placed && isCount(unplaced) ? { unplaced } : {}),
    ...(rows === undefined ? {} : { rows: rowsSaid(rows) }),
    ...(Array.isArray(lands) ? { lands: lands.filter((name) => typeof name === 'string') } : {}),
    ...(declared ? { def: def as BuiltinAnalysisDecl } : {}),
    ...(declares === false ? { declares } : {}),
    ...(isDeclaredBy(declaredBy) ? { declaredBy } : {}),
    ...(Array.isArray(supersedes) ? { supersedes: supersedes as readonly SupersededName[] } : {}),
    ...(adopts === true ? { adopts } : {}),
  };
}

/** The columns that the rows of an act had, where the app handed in the table's own rows with these columns only. */
export function columnsOfRows(act: AnalysisAct | undefined): readonly string[] | undefined {
  return act?.rows === undefined || act.rows === 'given' ? undefined : act.rows.columns;
}

/** What a record says of the rows that its act was handed. A word this version does not know says that they were not simply the table's: nobody makes that act again by guessing. */
function rowsSaid(rows: unknown): NonNullable<AnalysisAct['rows']> {
  const columns = rows !== null && typeof rows === 'object' ? (rows as { readonly columns?: unknown }).columns : undefined;
  return Array.isArray(columns) && columns.every((name) => typeof name === 'string') ? { columns } : 'given';
}

/** A count a record may carry: a whole number, zero or more. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Fields a `select`/`filter` may NOT target — a clause on one of these would
 * collide with a session-authored commit. `pValue` (`TEST_ANALOG_FIELD`) is the
 * load-bearing one: an unguarded point select on a data column literally named
 * `pValue` carrying a value in [0,1] would be miscounted as a declared test by
 * `hypothesisRecordsFromLog` on log replay (R6). Reject it as a typed gap.
 */
export const RESERVED_PROBE_FIELDS = new Set<string>([TEST_ANALOG_FIELD, ANALYSIS_FIELD, ANNOTATION_FIELD, CHART_FIELD, BOOKMARK_FIELD]);

/**
 * The `reencode` verb's commit-landing namespace (mirrors the `annotation:`/
 * `analysis:` synthetic-viewId pattern doAnnotate/declareAnalysis use): a
 * reencode commit's `viewId` is `encoding:${targetViewId}`, so it is
 * structurally distinct from a real probe on that view (`runtime.views.has()`
 * is false for it) and `rebuildFold` can recognize + fold it without touching
 * `src/log`'s wire union (CommitRecord stays `kind:'point'|'interval'`; `field`
 * carries the CHANNEL, `value` carries the target field — both plain strings,
 * same shape every other commit already uses).
 *
 * The prefix constants themselves are SINGLE-SOURCED from `src/branches/fold`
 * (BR-1): the branches layer folds the same wire from the log alone, so the
 * two layers share the literal bytes and cannot drift.
 */
export const encodingViewId = (viewId: string): string => `${ENCODING_VIEW_PREFIX}${viewId}`;
export const linkViewId = (id: string): string => `${LINK_VIEW_PREFIX}${id}`;

/**
 * The `chart:${id}` synthetic identity an agent-authored chart's commits land
 * under. Single-sourced from `src/branches/fold` like the other
 * prefixes, so the branches fold and the session cannot drift on the wire.
 * A chart commit is INERT in the fold (`keyOf` returns null for it) — a chart
 * registration is not crossfilter state; it renders as its own view.
 */
export const chartViewId = (id: string): string => `${CHART_VIEW_PREFIX}${id}`;

/** The dashboard subject's registry meta: its words are the system's, its label the cockpit's. */
export const DASHBOARD_ACTOR_META = { actor: 'system', label: 'the dashboard' } as const;
/**
 * A note lane's registry meta: the LABEL of the lane `prose:note:<id>`, the same on every note commit — NOT who wrote
 * the commit. The log keeps one meta per lane, ever (`SourceRegistry`), so it cannot name a writer per commit. Who
 * wrote each commit is its `cause.requestedBy`; whose words they are is the record's `author` (`human` or `agent`).
 */
export const NOTE_ACTOR_META = { actor: 'user', label: 'a note' } as const;

/**
 * LY-1: the cockpit-layout commit-landing namespace — a layout note lands under
 * `layout:${scope}` (e.g. `layout:dashboard`), following the `encoding:` /
 * `annotation:` / `chart:` synthetic-viewId precedent above. `field` carries
 * the arrangement PROP (`preset` / `order` / `focus`), `value` its plain-string
 * value. Recorded through the `navigate` verb (deliberately NON-filtering —
 * the same honesty ruling as pan/zoom: an arrangement is never a data claim)
 * and folded by `rebuildFold` like `activeEncodings`, so seek / switchPath /
 * fork each restore their own arrangement. Prefix single-sourced from
 * `src/branches/fold` (where it is INERT — layout never enters row counts,
 * foldDiff, or conflicts).
 *
 * The registry meta for a layout source is CONSTANT (`{ actor: 'system',
 * label: 'layout' }`): `layout:${scope}` is ONE shared source across actors,
 * and the registry rejects a meta that varies (the doReencode BR-1 lesson) —
 * WHO acted lives in the cause (`requestedBy`).
 */
export const LAYOUT_SOURCE_META = { actor: 'system', label: 'layout' } as const;
/** A layout value is inert display state — cap it like a bookmark label (order lists fit easily). */
export const LAYOUT_VALUE_MAX = 500;
