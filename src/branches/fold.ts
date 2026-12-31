/**
 * BR-1 — the state fold + `foldDiff`, computed from the log ALONE.
 *
 * The key-space codifies the session's synthetic-viewId wire convention
 * (the same bytes `src/session/session.ts` lands — the session imports THESE
 * constants so the two layers cannot drift):
 *   - a real view probe        → key `selection:${viewId}`          (last-wins per view)
 *   - `encoding:${viewId}`     → key `encoding:${viewId}:${channel}` (field = channel, value = bound field);
 *                                a binding SET has field `*` and value = the channel→field map, and
 *                                folds into one such key PER CHANNEL (see ENCODING_SET_FIELD)
 *   - `analysis:${analysisId}` → key `analysis:${analysisId}`        (last declared run)
 *   - `annotation:${actor}`    → INERT (a note is never state)
 *   - `chart:${chartId}`       → INERT (an agent-authored chart registration
 *                                and its ledgered hypothesis are not crossfilter
 *                                state — the chart renders as its own view)
 *   - `layout:${scope}`        → INERT here (a cockpit arrangement is VIEW-state,
 *                                never a data claim — LY-1; the session's OWN fold
 *                                carries it so seek/switchPath restore it)
 * A cleared interval (`kind:'interval', value:null`) — or a cleared CELL
 * (`kind:'cell', value:null`, D30) — DELETES the selection key, exactly as
 * the session's live fold does.
 *
 * `foldDiff` deliberately reports NO row counts — that needs an engine; the
 * session layer enriches per-side row counts on top (`compare()`).
 */

import type { LinkValue, ProseValue } from './types.js';
import { CLEAR_ALL_FIELD, CLEAR_ALL_VIEW_ID, type ClearedSelection } from '../log/clears.js';
import type { CommitRecord } from '../log/index.js';
import { PROSE_VIEW_PREFIX } from '../log/proseLane.js';
export { PROSE_VIEW_PREFIX } from '../log/proseLane.js';
import { analysisKey, encodingKey, linkKey, proseKey, selectionKey } from './keys.js';
import type { DiffChange, DiffOnly, FoldDiffResult, FoldEntry, FoldState } from './types.js';
import { chainToRoot, indexById, lcaOf } from './walk.js';

/** The synthetic-viewId prefixes of the log wire (single source; the session imports these). */
export const ENCODING_VIEW_PREFIX = 'encoding:';
/**
 * A binding SET (encoding plane): several channels rebound in ONE act — a
 * swap — lands as one commit under `encoding:${viewId}` whose `field` is this
 * marker and whose `value` is the channel→field map. It folds into one
 * per-channel key each, so undo, conflicts and compare see every channel.
 */
export const ENCODING_SET_FIELD = '*';
export function isEncodingSet(record: Pick<CommitRecord, 'viewId' | 'field' | 'value'>): boolean {
  return record.viewId.startsWith(ENCODING_VIEW_PREFIX) && record.field === ENCODING_SET_FIELD && typeof record.value === 'object' && record.value !== null && !Array.isArray(record.value);
}
/** The channel→field map a binding-set commit carries (anything else reads as empty — never invented). */
export function encodingSetOf(record: Pick<CommitRecord, 'value'>): Readonly<Record<string, string>> {
  const v = record.value;
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as Record<string, string>;
}
export const ANALYSIS_VIEW_PREFIX = 'analysis:';
export const ANNOTATION_VIEW_PREFIX = 'annotation:';
/** an agent-proposed chart's registration + ledgered-hypothesis commits. */
export const CHART_VIEW_PREFIX = 'chart:';
/**
 * LY-1: a cockpit-layout note (`navigate` verb, `layout:${scope}` synthetic
 * identity — e.g. `layout:dashboard`). Recorded and fold-carried by the
 * SESSION (seek/switchPath restore the arrangement), but INERT here: layout is
 * VIEW-state, not a data claim (the same honesty ruling as pan/zoom), so it
 * must never enter crossfilter row counts, foldDiff, or conflict detection.
 */
export const LAYOUT_VIEW_PREFIX = 'layout:';
/**
 * A LAYOUT NOTE'S IDENTITY, as a TYPE — `layout:${scope}`.
 *
 * Inertness is real at run time (`keyOf` returns null for this namespace, so a
 * layout note never enters `activeFilters` and never reaches `foldDiff`), but
 * until now it was a property of the fold that a host had to KNOW about. This
 * makes it CHECKABLE: a shape a filter door cannot accept.
 */
export type LayoutViewId = `${typeof LAYOUT_VIEW_PREFIX}${string}`;
/**
 * AN IDENTITY A FILTER DOOR MAY TAKE — every view id except a layout note's,
 * which resolves to `never` and is a compile error at the call.
 *
 * WHY IT LIVES HERE and not beside the doors that spend it: the runtime law is
 * `keyOf`'s, six lines down, and one owner is the only way the two cannot
 * drift — a namespace added to the inert list there is a namespace this type
 * must learn about, and a reader who changes one sees the other.
 *
 * WHAT IT DOES NOT CLAIM: a viewId that is only known to be `string` still
 * passes (`string` does not extend `layout:${string}`), because refusing every
 * runtime-built id would be a false refusal and would make honest hosts cast.
 * The type catches what it can see — a literal, a template literal type, a
 * union holding one — and the RUN-TIME refusal (the `layout:` namespace is
 * reserved, so no view can be declared under it and a probe there is a typed
 * `needs-view` gap) is what catches the rest. Both are asserted together in
 * `fold.test.ts`.
 *
 * Spend it as `Id & DataViewId<Id>` on a generic parameter, so `Id` still
 * infers from the argument.
 */
export type DataViewId<Id extends string> = Id extends LayoutViewId ? never : Id;
/**
 * A bookmark commit (`bookmark:${n}` synthetic identity). The session lands NO
 * such commits any more — a bookmark is a name on a moment, kept BESIDE the log
 * (see `src/session/README.md`, "Bookmarks are names on moments") — so nothing
 * this library writes carries this namespace. It stays declared, reserved and
 * INERT for two reasons: a NAME is never crossfilter state, and the UI still
 * reads the shape (`ui/src/story` orders bookmarks, `ui/src/adapter` labels
 * them). The reservation is what keeps it safe: `src/def/validate`
 * single-sources its reserved-view list from HERE, so a host-declared view can
 * never squat the namespace and be read as a bookmark by the readers above.
 */
export const BOOKMARK_VIEW_PREFIX = 'bookmark:';
/**
 * Layer 4: a `link` commit (`link:${edgeId}` synthetic identity). Its value is
 * the edge as a LinkDecl (self-describing — never parsed out of the id), or
 * null to un-declare the edit. It IS state (it changes what filters what), so
 * it folds last-wins per edge id and takes part in foldDiff and conflicts.
 */
export const LINK_VIEW_PREFIX = 'link:';
/**
 * A clear of SEVERAL selections as one act ("clear all"): ONE commit under the
 * reserved identity {@link CLEAR_ALL_VIEW_ID}, its `value` null, its `field`
 * the marker `*`, and the selections it cleared on `clears`
 * (`../log/clears.ts`, which owns the shape and the two names). It folds as one
 * clear per entry: each view's `selection:${viewId}` key drops, so undo,
 * conflicts and compare see every view it cleared. Only the exact id is
 * reserved, and a reader keys on {@link isClearAll} (the id AND `clears`),
 * never on a prefix: an older record on a host view of that name, which has no
 * `clears`, is an ordinary selection.
 */
export { CLEAR_ALL_FIELD, CLEAR_ALL_VIEW_ID };
/** Is this the one commit of a clear of several selections? The id AND the list it names (the log admits `clears` on no other shape). */
export function isClearAll(record: Pick<CommitRecord, 'viewId' | 'clears'>): boolean {
  return record.viewId === CLEAR_ALL_VIEW_ID && record.clears !== undefined;
}
/** The selections a commit cleared as one act, in order; none for any other commit. */
export function clearsOf(record: Pick<CommitRecord, 'viewId' | 'clears'>): readonly ClearedSelection[] {
  return isClearAll(record) ? record.clears! : [];
}

/** The state key a commit touches, or null for an inert (annotation / chart / layout) commit. */
export function keyOf(record: CommitRecord): string | null {
  if (record.viewId.startsWith(ANNOTATION_VIEW_PREFIX)) return null;
  // A bookmark names a position; it never filters (see BOOKMARK_VIEW_PREFIX).
  if (record.viewId.startsWith(BOOKMARK_VIEW_PREFIX)) return null;
  // RP-3: a chart proposal (its spec-registration + p=1 hypothesis commits) is
  // NOT crossfilter state — it is inert in the fold, exactly like an annotation.
  // The chart renders as its own view; its ledger row lives in the FDR ledger.
  if (record.viewId.startsWith(CHART_VIEW_PREFIX)) return null;
  // LY-1: a layout note is view-state, never data state (see LAYOUT_VIEW_PREFIX).
  if (record.viewId.startsWith(LAYOUT_VIEW_PREFIX)) return null;
  // a clear of several selections touches one key PER VIEW, never one of its own: see `keysOf`
  if (isClearAll(record)) return null;
  if (record.viewId.startsWith(ENCODING_VIEW_PREFIX)) {
    return encodingKey(record.viewId.slice(ENCODING_VIEW_PREFIX.length), record.field);
  }
  if (record.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) {
    return analysisKey(record.viewId.slice(ANALYSIS_VIEW_PREFIX.length));
  }
  if (record.viewId.startsWith(LINK_VIEW_PREFIX)) return linkKey(record.viewId.slice(LINK_VIEW_PREFIX.length));
  if (record.viewId.startsWith(PROSE_VIEW_PREFIX)) return proseKey(record.viewId.slice(PROSE_VIEW_PREFIX.length), record.field);
  return selectionKey(record.viewId);
}

/**
 * The FAMILY a commit belongs to, derived from its namespace (no new field on
 * the record — the viewId prefix is the one owner):
 *   - `interaction` — a selection, a filter, a navigation: what the person or the agent asked of the DATA
 *   - `design`      — an encoding, a link, a view's words, a layout: what the dashboard IS
 *   - `analysis`    — a declared analysis or an agent-authored chart
 *   - `story`       — a bookmark or an annotation
 * The log can be filtered by family, so design edits can be hidden while
 * reading an analysis, or tidied before a story is told.
 */
export type CommitFamily = 'interaction' | 'design' | 'analysis' | 'story';
export const COMMIT_FAMILIES: readonly CommitFamily[] = ['interaction', 'design', 'analysis', 'story'];
export function familyOf(record: Pick<CommitRecord, 'viewId'>): CommitFamily {
  const id = record.viewId;
  if (id.startsWith(ENCODING_VIEW_PREFIX) || id.startsWith(LINK_VIEW_PREFIX) || id.startsWith(PROSE_VIEW_PREFIX) || id.startsWith(LAYOUT_VIEW_PREFIX)) return 'design';
  if (id.startsWith(ANALYSIS_VIEW_PREFIX) || id.startsWith(CHART_VIEW_PREFIX)) return 'analysis';
  if (id.startsWith(BOOKMARK_VIEW_PREFIX) || id.startsWith(ANNOTATION_VIEW_PREFIX)) return 'story';
  return 'interaction';
}

/** EVERY state key a commit touches: one per channel for a binding set, one per view for a clear of several selections, else `keyOf` (none when inert). */
export function keysOf(record: CommitRecord): string[] {
  return changesOf(record).map(([key]) => key);
}

/**
 * Is this selection commit a CLEAR? ONE spelling, for every kind: `null`.
 *
 * It used to be two — a point cleared with `undefined`, everything else with
 * `null` — and the second spelling is the only one that survives JSON. A
 * replayed log must mean what the walk meant (`../session/README.md`, law 6),
 * so the wire says cleared exactly one way. `null` INSIDE a compound is
 * untouched and still means IS NULL: a cell side, a value in a match list.
 * The rule is about the TOP of a commit's value slot, where a `null` is the
 * whole clause and there is nothing left for it to be a value of.
 */
export function isClearedSelection(rec: Pick<CommitRecord, 'kind' | 'value'>): boolean {
  return rec.value === null;
}

/** What stands under one state key after a commit; `undefined` where the key drops. */
export type StateChange = readonly [key: string, entry: FoldEntry | undefined];

/**
 * WHAT ONE COMMIT CHANGES, and nothing else of the state: every key it touches, in its own order. Empty for an inert one
 * (a note, a chart registration, a layout act). The fold of a path is these, one commit after the other, last one wins.
 */
export function changesOf(rec: CommitRecord): readonly StateChange[] {
  // one act, several selections: every view it cleared drops its selection (one clear rule, per view)
  if (isClearAll(rec)) return clearsOf(rec).map(({ viewId }) => [selectionKey(viewId), undefined]);
  const key = keyOf(rec);
  if (key === null) return []; // annotations are inert — never state
  const commitId = rec.id;
  if (rec.viewId.startsWith(ENCODING_VIEW_PREFIX)) {
    const viewId = rec.viewId.slice(ENCODING_VIEW_PREFIX.length);
    // one act, several channels: every channel gets its own entry, all pointing at the one commit
    const bound = isEncodingSet(rec) ? Object.entries(encodingSetOf(rec)) : [[rec.field, String(rec.value)] as const];
    return bound.map(([channel, field]) => [encodingKey(viewId, channel), { kind: 'encoding', viewId, channel, field, commitId }]);
  }
  if (rec.viewId.startsWith(PROSE_VIEW_PREFIX)) {
    // null = back to the def's own words: the key drops and the declaration shows through
    if (rec.value === null) return [[key, undefined]];
    return [[key, { kind: 'prose', viewId: rec.viewId.slice(PROSE_VIEW_PREFIX.length), slot: rec.field, record: rec.value as ProseValue, commitId }]];
  }
  if (rec.viewId.startsWith(LINK_VIEW_PREFIX)) {
    // a null value un-declares the edit: the key drops and the def's rule shows through
    if (rec.value === null) return [[key, undefined]];
    return [[key, { kind: 'link', edgeId: rec.viewId.slice(LINK_VIEW_PREFIX.length), link: rec.value as LinkValue, commitId }]];
  }
  if (rec.viewId.startsWith(ANALYSIS_VIEW_PREFIX)) {
    return [[key, { kind: 'analysis', analysisId: rec.viewId.slice(ANALYSIS_VIEW_PREFIX.length), field: rec.field, value: rec.value, commitId }]];
  }
  if (isClearedSelection(rec)) return [[key, undefined]]; // a cleared interval, cell, match — or point — drops the view's selection (one rule)
  // D30: a cell record's authoritative field pair rides the fold too (the log's commit() guarantees it on every cell record).
  const clause = { kind: rec.kind, field: rec.field, value: rec.value, ...(rec.fields !== undefined ? { fields: rec.fields } : {}) };
  return [[key, { kind: 'selection', viewId: rec.viewId, clause, commitId }]];
}

/**
 * The folded state at `tipId`: the pure last-wins fold of the root→tip path.
 * `null` (or an id the records don't contain) folds the empty path — validate
 * ids upstream where absence must be an honest miss (`foldDiff` does).
 */
export function foldStateAt(records: readonly CommitRecord[], tipId: string | null): FoldState {
  const path = chainToRoot(indexById(records), tipId).reverse(); // root→tip
  const state = new Map<string, FoldEntry>();
  for (const rec of path) {
    for (const [key, entry] of changesOf(rec)) {
      if (entry === undefined) state.delete(key);
      else state.set(key, entry);
    }
  }
  return state;
}

/** JSON-encode a commit value for comparison. A cleared point (`undefined`) never enters the fold (SET-1: one clearing rule), so every folded value is JSON-representable. */
function enc(v: unknown): string {
  return JSON.stringify(v);
}

/**
 * An analysis entry's value WITHOUT the ledger row a test commit carries beside
 * its act. The row is where the test stood in the error budget (position,
 * clock, budget) — a fact about the order tests were made in, held by the FDR
 * ledger, not a fact about the state. The same test with the same p-value on
 * two paths is the same state, and must not be reported as a change. Nor must a
 * step beside the same step carried here. Its commit adds how it stands to what else
 * was declared and landed on this path, and the state is the same.
 * The columns that it landed count only where both sides say them (`bothLand`): a commit
 * says them where its record does not, one of 14.0.0 or earlier for code alone, and one of
 * 11.7.0 or earlier never. It is no other step for that.
 */
function actOnly(value: unknown, bothLand: boolean): unknown {
  if (!isRecord(value)) return value;
  const { ledgerRow: _row, declares: _declares, declaredBy: _declaredBy, adopts: _adopts, supersedes: _supersedes, lands, ...act } = value;
  return bothLand ? { ...act, lands } : act;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** What the commit of an analysis says under one name of its act; nothing for any other entry. */
function saidOf(e: FoldEntry, name: 'rows' | 'lands'): unknown {
  return e.kind === 'analysis' && isRecord(e.value) ? e.value[name] : undefined;
}

/**
 * Do two entries of one key hold the same? By their VALUES: identical state via
 * different commits is not a change. One case has to go by the commit. No log carries
 * the rows that an app hands in, so two acts over such rows are known to be the same
 * only where they are one act.
 */
function same(a: FoldEntry, b: FoldEntry): boolean {
  if (saidOf(a, 'rows') === 'given' && saidOf(b, 'rows') === 'given') return a.commitId === b.commitId;
  const bothLand = saidOf(a, 'lands') !== undefined && saidOf(b, 'lands') !== undefined;
  return fingerprint(a, bothLand) === fingerprint(b, bothLand);
}

/** A VALUE fingerprint (excludes `commitId`: see {@link same}). */
function fingerprint(e: FoldEntry, bothLand: boolean): string {
  switch (e.kind) {
    case 'link':
      return `link:${enc(e.link)}`;
    case 'prose':
      return `prose|${e.viewId}|${e.slot}|${enc(e.record)}`;
    case 'selection':
      // The `fields` segment keeps a cell honest even against a real column
      // whose NAME happens to equal the joint label; `null` for plain kinds.
      return `selection|${e.viewId}|${e.clause.kind}|${e.clause.field}|${enc(e.clause.fields ?? null)}|${enc(e.clause.value)}`;
    case 'encoding':
      return `encoding|${e.viewId}|${e.channel}|${e.field}`;
    case 'analysis':
      return `analysis|${e.analysisId}|${e.field}|${enc(actOnly(e.value, bothLand))}`;
  }
}

/**
 * The structured state diff between two tips: `{ancestor, changed, onlyA,
 * onlyB}` — deterministic (entries sorted by key), missing-id honest.
 */
export function foldDiff(records: readonly CommitRecord[], tipA: string, tipB: string): FoldDiffResult {
  const byId = indexById(records);
  const missing = [tipA, tipB].filter((id) => !byId.has(id));
  if (missing.length > 0) return { ok: false, reason: 'unknown-commit', missing };

  const a = foldStateAt(records, tipA);
  const b = foldStateAt(records, tipB);
  const keys = [...new Set([...a.keys(), ...b.keys()])].sort();

  const changed: DiffChange[] = [];
  const onlyA: DiffOnly[] = [];
  const onlyB: DiffOnly[] = [];
  for (const key of keys) {
    const ea = a.get(key);
    const eb = b.get(key);
    if (ea !== undefined && eb !== undefined) {
      if (!same(ea, eb)) changed.push({ key, a: ea, b: eb });
    } else if (ea !== undefined) {
      onlyA.push({ key, value: ea });
    } else {
      // `key` came from the union of both key sets, so absent-from-A means present-in-B.
      onlyB.push({ key, value: eb as FoldEntry });
    }
  }
  return { ok: true, ancestor: lcaOf(byId, tipA, tipB), changed, onlyA, onlyB };
}
