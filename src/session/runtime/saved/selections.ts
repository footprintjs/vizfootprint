import { changed } from '../../../def/changeSignal.js';
import { restoreSavedInto } from '../../../def/restore.js';
import { PICTURE_ID_PREFIX, mintRecordId } from '../../../def/recordIds.js';
import type { Actor } from '../../../cause/index.js';
import { retireSaved } from '../../noteCitation/saved.js';
import { cellFieldLabel, isPairKind, neighbourhoodFieldLabel } from '../../../data/index.js';
import { copyValue } from '../../../detach/index.js';
import type { RestorableSaved, RestoreResult, SavedClause, SavedSelection } from '../../../def/types.js';
import { addressesOf } from '../../layers.js';
import { clauseOfLive } from '../../wire.js';
import type { SaveSelectionSource, SaveSelectionResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { liveQuestionOf } from '../changes/guards.js';
import { holdsView } from '../read/views.js';
import { notesLinking, savedNames } from './references.js';

// ── saved selections: saved logic beside the log ─────────────────────────────

export function saved(session: LiveSession): readonly SavedSelection[] {
  // oldest first by the time saved; a consumer gets its own copies, never the store's objects
  return [...session.runtime.saved.list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((c) => structuredClone(c));
}

/** Replace (or, with null, remove) a saved selection by its id — the identity a rename never moves. */
export function replaceSaved(session: LiveSession, id: string, next: SavedSelection | null): void {
  const store = session.runtime.saved;
  const at = store.list.findIndex((c) => c.id === id);
  if (next === null) store.list.splice(at, 1);
  else store.list[at] = next;
  changed(store);
}

export function restoreSaved(session: LiveSession, list: readonly RestorableSaved[]): RestoreResult {
  return restoreSavedInto(session.runtime.saved, list, new Set(addressesOf(session.runtime.views.values())), session.runtime.commitIds);
}

export function saveSelection(session: LiveSession, name: string, source: SaveSelectionSource, as: Actor = 'user'): SaveSelectionResult {
  const trimmed = name.trim();
  if (trimmed.length === 0) return { ok: false, rejected: 'a saved selection needs a name' };
  if (session.saved().some((c) => c.name === trimmed)) return { ok: false, rejected: `"${trimmed}" is already saved — rename or forget it first` };
  const gathered = gatherConditions(session, source);
  if ('rejected' in gathered) return { ok: false, rejected: gathered.rejected };
  const on = { table: session.defaultTable, version: session.sourceVersion(session.defaultTable) };
  const saved: SavedSelection = { id: mintRecordId(PICTURE_ID_PREFIX, session.runtime.saved), name: trimmed, conditions: gathered.conditions, by: as, at: new Date().toISOString(), on, ...(gathered.from.length > 0 ? { from: gathered.from } : {}) };
  session.runtime.saved.list.push(saved);
  changed(session.runtime.saved);
  return { ok: true, saved };
}

/** The conditions a source names, judged: every live clause, one view's live clause, or explicit ones (each with a declared view, a field or pair, and a value). */
export function gatherConditions(session: LiveSession, source: SaveSelectionSource): { readonly conditions: readonly SavedClause[]; readonly from: readonly string[] } | { readonly rejected: string } {
  if ('live' in source) {
    if (session.activeFilters.size === 0) return { rejected: 'nothing is selected to save' };
    const conditions: SavedClause[] = [];
    const from: string[] = [];
    for (const [viewId, clause] of session.activeFilters) {
      conditions.push(clauseOfLive(viewId, clause, liveQuestionOf(session, viewId)));
      const commit = session.activeFilterCommits.get(viewId);
      /* v8 ignore next -- every live clause was landed by a door that records its commit beside it; the arm keeps the type honest */
      if (commit !== undefined) from.push(commit);
    }
    return { conditions, from };
  }
  if ('viewId' in source) {
    if (!holdsView(session, source.viewId)) return { rejected: `no declared view "${source.viewId}" — the views are ${[...session.runtime.views.keys()].join(', ')}` };
    const live = session.activeFilters.get(source.viewId);
    if (live === undefined) return { rejected: `"${source.viewId}" has nothing selected to save` };
    const commit = session.activeFilterCommits.get(source.viewId);
    /* v8 ignore next -- every live clause was landed by a door that records its commit beside it; the arm keeps the type honest */
    return { conditions: [clauseOfLive(source.viewId, live, liveQuestionOf(session, source.viewId))], from: commit !== undefined ? [commit] : [] };
  }
  if (!Array.isArray(source.conditions) || source.conditions.length === 0) return { rejected: 'a saved selection needs at least one condition' };
  const conditions: SavedClause[] = [];
  const seen = new Set<string>();
  for (const c of source.conditions) {
    if (!holdsView(session, c.viewId)) return { rejected: `no declared view "${c.viewId}" — the views are ${[...session.runtime.views.keys()].join(', ')}` };
    if (seen.has(c.viewId)) return { rejected: `the picture already has a condition on "${c.viewId}" — one condition per view` };
    seen.add(c.viewId);
    if (isPairKind(c.kind)) {
      if (c.fields === undefined) return { rejected: `a ${c.kind} condition on "${c.viewId}" needs its two fields` };
    } else if (typeof c.field !== 'string' || c.field.length === 0) {
      return { rejected: `a ${c.kind} condition on "${c.viewId}" needs a field` };
    }
    // a picture is what was SELECTED, so a condition carries a value — and `null` is the one spelling of
    // CLEARED (README, beside law 6), which is the opposite of a picture rather than a value in one
    if (c.value === undefined || c.value === null) return { rejected: `the condition on "${c.viewId}" needs a value — an interval its bounds, a match its values, a point its value; null is a CLEAR, and a picture is what was selected` };
    conditions.push({
      viewId: c.viewId,
      kind: c.kind,
      // the PAIR kinds carry their columns in `fields` and only a display label in `field` —
      // dropping the pair here would leave `applySaved`'s column gate reading the label as a column
      field: c.kind === 'cell' ? cellFieldLabel(c.fields!) : c.kind === 'neighbourhood' ? neighbourhoodFieldLabel(c.fields!) : c.field,
      ...(isPairKind(c.kind) ? { fields: [c.fields![0], c.fields![1]] as const } : {}),
      value: copyValue(c.value),
    });
  }
  return { conditions, from: [] };
}

export function renameSaved(session: LiveSession, from: string, to: string, as: Actor = 'user'): SaveSelectionResult {
  const next = to.trim();
  if (next.length === 0) return { ok: false, rejected: 'a saved selection needs a name' };
  const current = session.saved().find((c) => c.name === from);
  if (current === undefined) return { ok: false, rejected: `no saved selection "${from}" — the saved ones are ${savedNames(session)}` };
  if (next === from) return { ok: true, saved: current }; // the name it already has: nothing changed, so no edit is recorded
  if (session.saved().some((c) => c.name === next)) return { ok: false, rejected: `"${next}" is already saved — rename or forget it first` };
  // renaming is free: a note links the picture's id, so no link can break — only the words it shows may go stale
  const renamed: SavedSelection = { ...current, name: next, editedBy: as, editedAt: new Date().toISOString() };
  replaceSaved(session, current.id, renamed);
  return { ok: true, saved: renamed };
}

export function forgetSaved(session: LiveSession, name: string): SaveSelectionResult {
  const current = session.saved().find((c) => c.name === name);
  if (current === undefined) return { ok: false, rejected: `no saved selection "${name}" — the saved ones are ${savedNames(session)}` };
  // forgetting really would break a link: the words point at this id and nothing would answer
  const linked = notesLinking(session, current.id);
  if (linked.length > 0) return { ok: false, rejected: `"${name}" is linked from ${linked.join(', ')} — change the link in the words first` };
  replaceSaved(session, current.id, null);
  retireSaved(session.runtime.saved, current.id);
  return { ok: true, saved: current };
}
