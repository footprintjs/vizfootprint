/** Coalesce synchronous mount work. A replacement can have the same visible
 * state, whereas identical rerenders should not cause a host render loop. */
export function readinessChanges(read: () => unknown) {
  const listeners = new Set<() => void>();
  let queued = false;
  let replaced = false;
  let version = 0;
  let closed = false;
  const state = () => JSON.stringify(read());
  let last: string;
  function notify(replacement = false) {
    if (!listeners.size) return;
    replaced ||= replacement;
    if (queued) return;
    queued = true;
    const ticket = version;
    queueMicrotask(() => {
      if (ticket !== version) return;
      queued = false;
      const now = state();
      if (ticket !== version || (!replaced && last === now)) return;
      last = now;
      replaced = false;
      for (const listener of [...listeners]) if (listeners.has(listener)) listener();
    });
  }
  function forget() {
    version++;
    replaced = queued = false;
  }
  return {
    notify,
    subscribe(listener: () => void) {
      if (closed) throw Error('Closed screen');
      if (!listeners.size) last = state();
      listeners.add(listener);
      return () => {
        if (listeners.delete(listener) && !listeners.size) forget();
      };
    },
    dispose() {
      closed = true;
      listeners.clear();
      forget();
    },
  };
}
