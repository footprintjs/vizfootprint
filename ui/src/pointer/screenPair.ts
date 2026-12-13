import { fail } from './screenProjection.js';

/** Two ordered slots, never a queue of model-provided operations. A refused
 * argument cannot be reflected into the tool response as a mark ID. */
export function pointReceipt(mark: string, secondMark?: string) {
  const ids = secondMark === undefined ? [mark] : [mark, secondMark];
  const points = ids.map(() => ({ display: 'not_attempted' }));
  const pair = secondMark !== undefined;
  return {
    ids, points, pair,
    refuse: (reason: string) => pair ? { ...fail(reason), points } : fail(reason),
    success: () => ({
      ok: true, mark, display: 'shown', action: 'point_only',
      ...(pair && { secondMark, points }),
    }),
  };
}

/** Keep two immediate rings distinct even when the viewer uses reduced motion.
 * A stopped or superseded gesture must never start the second point. */
export async function dwell(active: () => boolean) {
  for (let tick = 0; tick < 7; tick++) {
    if (!active()) return;
    await new Promise<void>(resolve => setTimeout(resolve, 100));
  }
}
