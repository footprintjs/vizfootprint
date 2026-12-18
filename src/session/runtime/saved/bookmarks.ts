import { changed } from '../../../def/changeSignal.js';
import { bookmarkChanged } from '../../../def/bookmarkChanges.js';
import { restoreBookmarksInto } from '../../../def/restore.js';
import { BOOKMARK_ID_PREFIX, mintRecordId } from '../../../def/recordIds.js';
import type { Actor } from '../../../cause/index.js';
import { side } from '../../orderedHistory/recording.js';
import type { RestorableBookmark, RestoreResult, Bookmark } from '../../../def/types.js';
import type { BookmarkResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { wordsLinking } from './references.js';

// ── bookmarks: names on moments beside the log ────────────────────────────────────

export function bookmarks(session: LiveSession): readonly Bookmark[] {
  return [...session.runtime.bookmarks.list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).map((t) => ({ ...t }));
}

/** Replace (or, with null, remove) a bookmark by its id — the identity a rename never moves. */
export function replaceBookmark(session: LiveSession, id: string, next: Bookmark | null): void {
  const store = session.runtime.bookmarks;
  const at = store.list.findIndex((t) => t.id === id);
  if (next === null) store.list.splice(at, 1);
  else store.list[at] = next;
  changed(store);
}

export function bookmark(session: LiveSession, name: string, commitId?: string, as: Actor = 'user', description?: string): BookmarkResult {
  const trimmed = name.trim();
  if (trimmed.length === 0) return { ok: false, rejected: 'a bookmark needs a name' };
  if (trimmed.length > 200) return { ok: false, rejected: 'a bookmark name is at most 200 characters' };
  const target = commitId ?? session._cursor;
  if (target === null) return { ok: false, rejected: 'nothing to bookmark yet — act first' };
  if (!session.log.records.some((r) => r.id === target)) return { ok: false, rejected: `no commit "${target}" in the log` };
  const taken = session.bookmarks().find((t) => t.name === trimmed);
  if (taken !== undefined) return { ok: false, rejected: taken.commitId === target ? `"${trimmed}" already names this moment` : `"${trimmed}" already names #${taken.commitId} — a bookmark is one moment; rename or forget it first` };
  const words = description?.trim();
  if (words !== undefined && words.length > 2000) return { ok: false, rejected: 'a bookmark description is at most 2000 characters' };
  const bookmark: Bookmark = { id: mintRecordId(BOOKMARK_ID_PREFIX, session.runtime.bookmarks), name: trimmed, commitId: target, ...(words !== undefined && words.length > 0 ? { description: words } : {}), by: as, at: new Date().toISOString() };
  session.runtime.bookmarks.list.push(bookmark);
  changed(session.runtime.bookmarks);
  side(session, as, { kind: 'bookmark', op: 'create', bookmark: bookmark.id, name: bookmark.name });
  bookmarkChanged(session.runtime.bookmarks, bookmark.id);
  return { ok: true, bookmark };
}

export function renameBookmark(session: LiveSession, from: string, to: string, as: Actor = 'user'): BookmarkResult {
  const next = to.trim();
  if (next.length === 0) return { ok: false, rejected: 'a bookmark needs a name' };
  if (next.length > 200) return { ok: false, rejected: 'a bookmark name is at most 200 characters' };
  const current = session.bookmarks().find((t) => t.name === from);
  if (current === undefined) return { ok: false, rejected: `no bookmark "${from}" — the bookmarks are ${bookmarkNames(session)}` };
  if (next === from) return { ok: true, bookmark: current }; // the name it already has: nothing changed, so no edit is recorded
  if (session.bookmarks().some((t) => t.name === next)) return { ok: false, rejected: `"${next}" is already a bookmark — rename or forget it first` };
  // renaming is free: a note links the bookmark's id, so no link can break — only the words it shows may go stale
  const renamed: Bookmark = { ...current, name: next, editedBy: as, editedAt: new Date().toISOString() };
  replaceBookmark(session, current.id, renamed);
  side(session, as, { kind: 'bookmark', op: 'rename', bookmark: current.id, name: renamed.name });
  return { ok: true, bookmark: renamed };
}

export function describeBookmark(session: LiveSession, name: string, description: string | null, as: Actor = 'user'): BookmarkResult {
  const current = session.bookmarks().find((t) => t.name === name);
  if (current === undefined) return { ok: false, rejected: `no bookmark "${name}" — the bookmarks are ${bookmarkNames(session)}` };
  const words = description?.trim();
  if (words !== undefined && words.length > 2000) return { ok: false, rejected: 'a bookmark description is at most 2000 characters' };
  const { description: _old, ...rest } = current;
  const next: Bookmark = { ...rest, ...(words !== undefined && words.length > 0 ? { description: words } : {}), editedBy: as, editedAt: new Date().toISOString() };
  replaceBookmark(session, current.id, next);
  side(session, as, { kind: 'bookmark', op: 'describe', bookmark: current.id, name: next.name });
  return { ok: true, bookmark: next };
}

export function forgetBookmark(session: LiveSession, name: string, as?: Actor): BookmarkResult {
  const current = session.bookmarks().find((t) => t.name === name);
  if (current === undefined) return { ok: false, rejected: `no bookmark "${name}" — the bookmarks are ${bookmarkNames(session)}` };
  // forgetting really would break a link: the words point at this id and nothing would answer
  const linked = wordsLinking(session, 'bookmark', current.id);
  if (linked.length > 0) return { ok: false, rejected: `"${name}" is linked from ${linked.join(', ')} — change the link in the words first` };
  replaceBookmark(session, current.id, null);
  side(session, as, { kind: 'bookmark', op: 'forget', bookmark: current.id, name: current.name });
  bookmarkChanged(session.runtime.bookmarks, current.id);
  return { ok: true, bookmark: current };
}

export function restoreBookmarks(session: LiveSession, list: readonly RestorableBookmark[]): RestoreResult {
  const ids = new Set(session.log.records.map((r) => r.id));
  return restoreBookmarksInto(session.runtime.bookmarks, list, session.runtime.commitIds, (id) => ids.has(id));
}

export function bookmarkNames(session: LiveSession): string {
  return session.bookmarks().map(b => `"${b.name}"`).join(', ') || 'none';
}
