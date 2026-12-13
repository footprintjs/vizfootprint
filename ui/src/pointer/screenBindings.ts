import { MAX_SCREEN_ROWS } from '../contract/locate.js';
import { available, invalidRows, type Binding } from './screenProjection.js';

/** Mounts belong to a specific binding. A retired cleanup cannot clear a newer picture. */
export function mountBindings(
  bindings: Map<string, Binding>, viewId: string, pages: boolean, reset: () => void, changed: () => void,
) {
  const readers: Binding['readers'] = new Set();
  const current = () => bindings.get(viewId)?.readers === readers;
  const screen: Binding['screen'] = {
    pages,
    changed() { if (current()) changed(); },
    attach(read) {
      if (!current()) throw new Error('Retired chart binding');
      reset();
      const reader = () => read();
      readers.add(reader);
      return () => {
        if (readers.delete(reader) && current()) reset();
      };
    },
  };
  return { readers, screen };
}

export type ScreenReadiness = 'unmounted' | 'duplicate' | 'unavailable' | 'hidden' | 'empty' | 'drawn';

/** Local mount health. A point still needs a fresh read and a hit test at the actual target. */
export function inspect({ readers, viewId, field }: Binding): ScreenReadiness {
  if (!readers.size) return 'unmounted';
  if (readers.size > 1) return 'duplicate';
  try {
    const frame = readers.values().next().value!();
    if (!frame) return 'unavailable';
    if (!available(frame.element)) return 'hidden';
    if ('bars' in frame) {
      const { bars } = frame;
      if (viewId !== frame.viewId || field !== frame.field || typeof bars === 'string' || bars.length > MAX_SCREEN_ROWS || invalidRows(bars))
        return 'unavailable';
      return bars.some(({ label }) => {
        const place = frame.locate({ kind: 'mark', mark: { by: 'category', field, category: label } });
        return place.found && place.kind === 'box' && place.box.width > 0 && place.box.height > 0;
      }) ? 'drawn' : 'empty';
    }
    const { marks } = frame;
    if (typeof marks === 'string' || marks.length > MAX_SCREEN_ROWS || invalidRows(marks)) return 'unavailable';
    return marks.some(({ element }) => frame.element.contains(element) && available(element)) ? 'drawn' : 'empty';
  } catch {
    return 'unavailable';
  }
}
