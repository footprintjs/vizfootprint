import type { SessionLike } from './sessionView.js';
import type { SessionViewState } from './types.js';

/**
 * A position belongs to one refreshed native view. The session checks the
 * cursor stamp at write time. That stamp can be identical on two paths, so
 * also compare the live path synchronously, just before native dispatch.
 */
export function nativePosition() {
  let generation: number | undefined = 0;
  let published: { asOf: string; state: SessionViewState; path: string | null } | undefined;
  return {
    invalidate() {
      if (generation !== undefined) generation++;
    },
    async refresh(
      project: () => Promise<{ state: SessionViewState; asOf: string }>,
      publish: (state: SessionViewState) => void,
      historySize?: () => number,
    ) {
      if (generation === undefined) return;
      const read = ++generation;
      const size = historySize?.();
      const next = await project();
      // A commit can land after overview() answered but before its publication
      // queues our notification. Leave that read to the pending notification.
      if (read !== generation || size !== historySize?.()) return;
      published = { ...next, path: next.state.paths.current };
      publish(next.state);
    },
    stamp(session: SessionLike, displayed: SessionViewState) {
      if (!published || displayed !== published.state) return;
      const paths = session.paths();
      // Before the first act the overview already names the initial path,
      // but the session cannot list a path until it has a tip.
      if (paths.length === 0 && !displayed.paths.list.length) return published.asOf;
      const path = paths.find(row => row.active)?.name ?? null;
      return path === published.path ? published.asOf : undefined;
    },
    dispose() {
      generation = undefined;
      published = undefined;
    },
  };
}
