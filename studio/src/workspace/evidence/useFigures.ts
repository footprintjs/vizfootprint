import { useSyncExternalStore } from 'react';
import { verifyFigure, type ResolveFigure, type WorkspaceCitation } from './citation.js';

export function useFigures(citations: readonly WorkspaceCitation[], resolve: ResolveFigure) {
  // Preserve sparse slots as unavailable figures in a partially restored host array.
  const held = Array.from(citations, pin => verifyFigure(pin, resolve));
  // An earlier figure can retire during a later lookup or before subscription.
  const grants = new Set(held.map(figure => figure?.signal));
  // Include refused slots too. Once a signal has aborted, a fresh lookup may
  // omit it entirely. In both cases that position must stay unavailable.
  const snapshot = () => held.map(figure => figure && !figure.signal?.aborted ? '1' : '0').join('');
  const visible = useSyncExternalStore(notify => {
    for (const signal of grants) signal?.addEventListener('abort', notify);
    return () => { for (const signal of grants) signal?.removeEventListener('abort', notify); };
  }, snapshot, snapshot);
  return held.map((figure, i) => visible[i] === '1' ? figure : undefined);
}
