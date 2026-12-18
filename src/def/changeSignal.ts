/** Invalidation only. Readers always obtain the current facts through their own session. */
type Listener = () => void;
const observers = new WeakMap<object, Set<Listener>>();

/** One reader can depend on the session itself and several dashboard-owned stores. */
export function watchChanges(targets: readonly object[], listener: Listener): () => void {
  let queued = false;
  let active = true;
  function schedule(): void {
    if (queued) return;
    queued = true;
    // Finish all synchronous folds, journal edits and publication effects before a reader can run.
    queueMicrotask(() => {
      queued = false;
      if (!active) return;
      try { listener(); } catch { /* A broken reader cannot block another or undo an act. */ }
    });
  }
  for (const target of targets) {
    const readers = observers.get(target) ?? new Set<Listener>();
    readers.add(schedule);
    observers.set(target, readers);
  }
  return () => {
    active = false;
    for (const target of targets) observers.get(target)!.delete(schedule);
  };
}

export function changed(target: object): void {
  observers.get(target)?.forEach(schedule => schedule());
}
