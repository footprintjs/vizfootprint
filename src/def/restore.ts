import { changed } from './changeSignal.js';
/** Restore persisted selections and bookmarks for either a dashboard or a live session. */
import { isPairKind } from '../data/index.js';
import type { RestorableSaved, RestorableBookmark, RestoreResult, SavedClause, SavedStore, BookmarkStore, CommitIdStore } from './types.js';
import { COMMIT_ID_PREFIX, PICTURE_ID_PREFIX, BOOKMARK_ID_PREFIX, raiseMinted, restoredRecordId } from './recordIds.js';
import { bookmarkChanged } from './bookmarkChanges.js';
import { EMISSION_KINDS } from '../links/index.js';

/** The kinds a saved condition may name — the emission kinds themselves, projected (`../links/types.ts`), never a second list to keep in step. */
const SAVED_CONDITION_KINDS: readonly string[] = EMISSION_KINDS;

/** Restore saved selections into the store: a whole record each, judged (a name, at least one condition on a declared view with a field or pair and a value, an author, a time), never re-stamped, refused in words. A record keeps the id it arrives with when no other record holds it; otherwise the store names it and says so in `reidentified`. */
export function restoreSavedInto(store: SavedStore, list: readonly RestorableSaved[], views: ReadonlySet<string>, commitIds: CommitIdStore): RestoreResult {
  const restored: string[] = [];
  const refused: { name: string; rejected: string }[] = [];
  const reidentified: { name: string; id: string; was?: string }[] = [];
  for (const r of list) {
    const name = typeof r?.name === 'string' ? r.name.trim() : '';
    const say = (rejected: string): void => { refused.push({ name: name.length > 0 ? name : '(unnamed)', rejected }); };
    if (name.length === 0) { say('a saved selection needs a name'); continue; }
    if (store.list.some((c) => c.name === name)) { say(`"${name}" is already saved — rename or forget it first`); continue; }
    if (!Array.isArray(r.conditions) || r.conditions.length === 0) { say('a saved selection needs at least one condition'); continue; }
    if (typeof r.by !== 'string' || typeof r.at !== 'string') { say('a saved selection carries who saved it and when'); continue; }
    if (r.id !== undefined && (typeof r.id !== 'string' || r.id.trim().length === 0)) { say('a saved selection\'s id, when it carries one, is a short name'); continue; }
    if ((r.editedBy !== undefined && typeof r.editedBy !== 'string') || (r.editedAt !== undefined && typeof r.editedAt !== 'string')) { say('a saved selection that was edited carries who edited it and when'); continue; }
    const seen = new Set<string>();
    let bad: string | undefined;
    for (const c of r.conditions) {
      if (typeof c?.viewId !== 'string' || !views.has(c.viewId)) { bad = `no declared view "${String(c?.viewId)}"`; break; }
      if (seen.has(c.viewId)) { bad = `the picture already has a condition on "${c.viewId}" — one condition per view`; break; }
      seen.add(c.viewId);
      if (!SAVED_CONDITION_KINDS.includes(c.kind as string)) { bad = `"${String(c.kind)}" is not a condition kind`; break; }
      // the two-column kinds are judged on their PAIR (their `field` is a joint label); every other kind on its field
      const pair = isPairKind(c.kind as string);
      if (pair ? !Array.isArray(c.fields) || c.fields.length !== 2 : typeof c.field !== 'string' || c.field.length === 0) { bad = pair ? `a ${c.kind} condition on "${c.viewId}" needs its two fields` : `a ${c.kind} condition on "${c.viewId}" needs a field`; break; }
      // `null` is the one spelling of CLEARED (src/session/README.md, beside law 6) — never a value a picture holds
      if (c.value === undefined || c.value === null) { bad = `the condition on "${c.viewId}" needs a value`; break; }
    }
    if (bad !== undefined) { say(bad); continue; }
    const named = restoredRecordId(PICTURE_ID_PREFIX, r.id, store);
    if (named.assigned) reidentified.push({ name, id: named.id, ...(r.id !== undefined ? { was: r.id } : {}) });
    // field by field, like the bookmark restore: a host's extra properties stay out of the store (and out of every `saved()` a consumer reads)
    store.list.push({
      id: named.id,
      name,
      conditions: structuredClone(r.conditions) as SavedClause[],
      by: r.by,
      at: r.at,
      ...(r.on !== undefined ? { on: structuredClone(r.on) } : {}),
      ...(r.from !== undefined ? { from: [...r.from] } : {}),
      ...(r.editedBy !== undefined ? { editedBy: r.editedBy } : {}),
      ...(r.editedAt !== undefined ? { editedAt: r.editedAt } : {}),
    });
    // the commits this picture was saved from are now pointed at: their numbers are spent
    raiseMinted(COMMIT_ID_PREFIX, r.from ?? [], commitIds);
    restored.push(name);
  }
  if (restored.length) changed(store);
  return { restored, refused, reidentified };
}

/** Restore bookmarks into the store: a whole record each, judged (a name, a commit id, who, when), never re-stamped, refused in words. `hasCommit` lets a session refuse a commit its log does not hold. A record keeps the id it arrives with when no other record holds it; otherwise the store names it and says so in `reidentified`. */
export function restoreBookmarksInto(store: BookmarkStore, list: readonly RestorableBookmark[], commitIds: CommitIdStore, hasCommit?: (id: string) => boolean): RestoreResult {
  const restored: string[] = [];
  const added: string[] = [];
  const refused: { name: string; rejected: string }[] = [];
  const reidentified: { name: string; id: string; was?: string }[] = [];
  for (const t of list) {
    const name = typeof t?.name === 'string' ? t.name.trim() : '';
    const say = (rejected: string): void => { refused.push({ name: name.length > 0 ? name : '(unnamed)', rejected }); };
    if (name.length === 0) { say('a bookmark needs a name'); continue; }
    if (name.length > 200) { say('a bookmark name is at most 200 characters'); continue; }
    if (store.list.some((c) => c.name === name)) { say(`"${name}" is already a bookmark — rename or forget it first`); continue; }
    if (typeof t.commitId !== 'string' || t.commitId.length === 0) { say('a bookmark names a commit'); continue; }
    if (hasCommit !== undefined && !hasCommit(t.commitId)) { say(`no commit "${t.commitId}" in the log`); continue; }
    if (typeof t.by !== 'string' || typeof t.at !== 'string') { say('a bookmark carries who made it and when'); continue; }
    if (t.description !== undefined && typeof t.description !== 'string') { say('a bookmark\'s description is words'); continue; }
    if (t.id !== undefined && (typeof t.id !== 'string' || t.id.trim().length === 0)) { say('a bookmark\'s id, when it carries one, is a short name'); continue; }
    if ((t.editedBy !== undefined && typeof t.editedBy !== 'string') || (t.editedAt !== undefined && typeof t.editedAt !== 'string')) { say('a bookmark that was edited carries who edited it and when'); continue; }
    const named = restoredRecordId(BOOKMARK_ID_PREFIX, t.id, store);
    if (named.assigned) reidentified.push({ name, id: named.id, ...(t.id !== undefined ? { was: t.id } : {}) });
    store.list.push({
      id: named.id,
      name,
      commitId: t.commitId,
      ...(t.description !== undefined ? { description: t.description } : {}),
      by: t.by,
      at: t.at,
      ...(t.editedBy !== undefined ? { editedBy: t.editedBy } : {}),
      ...(t.editedAt !== undefined ? { editedAt: t.editedAt } : {}),
    });
    // the moment this bookmark names is now pointed at: its number is spent
    raiseMinted(COMMIT_ID_PREFIX, [t.commitId], commitIds);
    restored.push(name);
    added.push(named.id);
  }
  // Observers see the complete batch, even when a saved finding cites several of its targets.
  for (const id of added) bookmarkChanged(store, id);
  if (restored.length) changed(store);
  return { restored, refused, reidentified };
}
