import type { SavedSelection, SavedStore } from '../../def/types.js';
import { contentName } from '../../name/index.js';
import type { ProseRecord } from '../../prose/index.js';
import type { InteractionSession } from '../contract.js';

type Owner = Pick<InteractionSession, 'revision' | 'defaultTable'>;

/** The wording and latest editor can change without changing the saved logic. */
export function savedDigest(owner: Owner, saved: SavedSelection): string {
  const { id, by, at, on, conditions, from } = saved;
  return contentName('data', {
    kind: 'note-selection', version: 1, revision: owner.revision, table: owner.defaultTable,
    id, by, at, on, conditions, from,
  });
}

/** Bind just the named pictures. A later replay must never stamp a new digest. */
export function savedSources(owner: Owner, store: SavedStore, words: ProseRecord | null) {
  const ids = new Set(words?.refs?.flatMap(ref => ref.saved ?? []));
  if (!ids.size) return {};
  return { savedSources: Object.fromEntries(store.list.filter(item => ids.has(item.id))
    .map(item => [item.id, savedDigest(owner, item)])) };
}

// Like bookmarks, a saved picture can disappear in a different session
// sharing the same dashboard, without moving the reader's head.
type Watch = (id: string) => void;
const listeners = new WeakMap<SavedStore, Set<Watch>>();

// Content equality proves what the selection means. A separate lifetime
// prevents a withdrawn read from reviving after an identical restore.
const generations = new WeakMap<SavedStore, Map<string, symbol>>();

export function savedLifetime(store: SavedStore, id: string): () => boolean {
  const active = generations.get(store) ?? new Map<string, symbol>();
  generations.set(store, active);
  const generation = active.get(id) ?? Symbol();
  active.set(id, generation);
  return () => active.get(id) === generation;
}

export function watchSaved(store: SavedStore, listener: Watch) {
  const set = listeners.get(store) ?? new Set<Watch>();
  listeners.set(store, set);
  set.add(listener);
  return () => { if (set.delete(listener) && !set.size) listeners.delete(store); };
}

export function retireSaved(store: SavedStore, id: string) {
  generations.get(store)?.delete(id);
  for (const notify of [...listeners.get(store) ?? []]) {
    try { notify(id); } catch { /* A failed reader cannot block another one. */ }
  }
}
