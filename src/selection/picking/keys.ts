import type { Point } from '../../interaction/search/bounds.js';
import type { NearbyMark, PickMode, PickRegion } from './types.js';
import { pickRegion, tracePick } from './region.js';

export interface PickKeyState {
  readonly mode: PickMode;
  readonly marks: readonly NearbyMark[];
  readonly index: number;
  readonly path: readonly Point[];
  readonly radius?: number;
  readonly canClear?: boolean;
}

export interface PickKey {
  readonly key: string;
  readonly shiftKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly repeat?: boolean;
}

export type PickKeyAction =
  | { kind: 'move'; index: number }
  | { kind: 'pick'; target: string | PickRegion }
  | { kind: 'preview'; path?: readonly Point[]; message?: string }
  | { kind: 'clear' | 'consume' };

/** A missing action leaves the key to the host. Consume repeated activations
 * without emitting a second selection. Navigation can repeat normally. */
export function pickKeys(state: PickKeyState, input: PickKey): PickKeyAction | undefined {
  const { mode, marks, index, path, radius, canClear } = state;
  if (input.altKey || input.ctrlKey || input.metaKey) return;
  if (input.key === 'Escape') return { kind: 'preview' };
  if (!marks.length) return;
  const last = marks.length - 1;
  // A redraw can retire the previously highlighted position. Clamp the
  // destination of a move, but never activate a replacement on Enter.
  const move = (delta: number): PickKeyAction => ({
    kind: 'move', index: Number.isInteger(index) ? Math.max(0, Math.min(last, index + delta)) : 0,
  });
  switch (input.key) {
    case 'ArrowLeft':
    case 'ArrowUp': return move(-1);
    case 'ArrowRight':
    case 'ArrowDown': return move(1);
    case 'Home': return { kind: 'move', index: 0 };
    case 'End': return { kind: 'move', index: last };
    case 'Delete':
    case 'Backspace':
      if (!canClear || input.shiftKey) return;
      return { kind: input.repeat ? 'consume' : 'clear' };
    case 'Enter':
    case ' ': {
      const mark = marks[index];
      if (!mark) return;
      if (input.repeat) return { kind: 'consume' };
      if (mode === 'nearest') return { kind: 'pick', target: mark.id };
      const next = tracePick(mode, path, mark);
      if (input.key === ' ' && (mode === 'box' || mode === 'lasso')) {
        return { kind: 'preview', path: next, message: 'Vertex ' + next.length };
      }
      const target = pickRegion(mode, next, radius);
      return target ? { kind: 'pick', target } : { kind: 'preview', path: next, message: 'Choose another vertex' };
    }
  }
}
