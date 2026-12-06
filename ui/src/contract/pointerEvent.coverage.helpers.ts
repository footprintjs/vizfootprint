/**
 * jsdom ships no PointerEvent. A MouseEvent subclass carries `clientX` and
 * `pointerId` to the brush, and `pointerType` (default `'mouse'`) to the
 * hover handlers, which is all the charts read from one. Test-only,
 * and it imports nothing but the test runner: a file that calls it keeps the
 * React environment it chose.
 */
import { beforeAll } from 'vitest';

/** Install the stand-in before the calling file's tests, unless the environment has a PointerEvent. */
export function polyfillPointerEvent(): void {
  beforeAll(() => {
    if (typeof window.PointerEvent !== 'undefined') return;
    class PE extends MouseEvent {
      pointerId: number;
      pointerType: string;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
        this.pointerType = params.pointerType ?? 'mouse';
      }
    }
    (window as unknown as { PointerEvent: typeof PE }).PointerEvent = PE;
  });
}
