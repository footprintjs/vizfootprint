import type { SessionLike } from './sources.js';

/** One in-flight native projection and, when invalidated, one read of the latest position. */
export function sessionUpdates(session: SessionLike, refresh: () => Promise<void>, invalidate: () => void) {
  if (!session.onSessionChange) return;
  let pending: Promise<void> | undefined;
  let dirty = false;

  async function drain() {
    try {
      do {
        dirty = false;
        // Replay schedules another read when it restores the final cursor,
        // including on failure. Never wait on the replaying analysis itself.
        if (stop.ready?.() === false) return;
        try {
          await refresh();
        } catch (error) {
          if (!dirty) throw error;
        }
      } while (dirty);
    } finally {
      pending = undefined;
    }
  }

  const read = () => pending ??= Promise.resolve().then(drain);
  const stop = session.onSessionChange(() => {
    invalidate();
    dirty = true;
    // An autonomous read has no caller to receive its rejection. Keep the previous
    // snapshot and allow the next change or explicit refresh to retry.
    void read().catch(() => {});
  });

  return {
    read,
    // Native history is append-only, including when the active path changes.
    historySize: () => session.commits('anywhere').length,
    async afterAction() {
      // A synchronous seek can return just before its queued change notification.
      await Promise.resolve();
      await pending;
    },
    dispose() {
      stop();
      dirty = false;
    },
  };
}
