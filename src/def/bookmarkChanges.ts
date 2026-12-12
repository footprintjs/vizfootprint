import type { BookmarkStore } from './types.js';

// Bookmarks belong to the dashboard. Another session can forget and restore a
// target without changing the viewing session's head, cursor or commit log.
type Listener = (bookmarkId: string) => void;
const listeners = new WeakMap<BookmarkStore, Set<Listener>>();

export function onBookmarkChange(store: BookmarkStore, listener: Listener): () => void {
  const watchers = listeners.get(store) ?? new Set<Listener>();
  listeners.set(store, watchers);
  watchers.add(listener);
  return () => {
    if (watchers.delete(listener) && !watchers.size) listeners.delete(store);
  };
}

export function bookmarkChanged(store: BookmarkStore, id: string): void {
  const watchers = listeners.get(store);
  if (!watchers) return;
  for (const notify of [...watchers]) {
    try { notify(id); } catch { /* A reader cannot fail a completed edit or block another reader. */ }
  }
}
