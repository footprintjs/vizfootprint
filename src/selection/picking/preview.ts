import type { Point } from '../../interaction/search/bounds.js';

export type Preview = { readonly path: readonly Point[]; readonly message: string };
/** Draft pointer moves update the outline alone. They never change session or description state. */
export function createPickPreview() {
  const listeners = new Set<() => void>();
  let current: Preview = { path: [], message: '' };
  return {
    read: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show(path: readonly Point[] = [], message = '') {
      current = { path, message };
      for (const notify of listeners) notify();
    },
  };
}
