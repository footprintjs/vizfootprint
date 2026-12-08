import type { FrameSource } from '../types.js';
import { defaultClock, hostFunction, missing, once, type ClockOption } from './host.js';

/**
 * A slice per animation frame (`requestAnimationFrame`): the browser's own
 * paint rhythm, and the default where the host has it. The frame sets no
 * deadline of its own (`Infinity`), so the budget decides how much of the
 * frame a slice takes.
 */
export function animationFrame(options: ClockOption = {}): FrameSource {
  const request = hostFunction<(callback: () => void) => number>('requestAnimationFrame');
  const cancel = hostFunction<(handle: number) => void>('cancelAnimationFrame');
  if (request === undefined || cancel === undefined) throw missing('animationFrame', 'requestAnimationFrame and cancelAnimationFrame', 'timer()');
  return Object.freeze({
    name: 'animationFrame',
    now: options.now ?? defaultClock(),
    request(run: (deadline: number) => void) {
      let handle = 0;
      const turn = once(() => cancel(handle));
      handle = request(() => {
        if (turn.ran()) run(Infinity);
      });
      return turn.cancel;
    },
  });
}
