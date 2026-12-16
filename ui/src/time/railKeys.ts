/**
 * THE RAIL'S KEYS — where a key press moves the rail's value.
 *
 * The rail is a slider over the steps (the WAI-ARIA slider pattern): ONE stop in
 * the tab order, whose value is the step in view. Left and Down go one step
 * back, Right and Up one step forward, Page Down and Page Up a bigger jump
 * ({@link RAIL_PAGE} steps), Home the first step and End the last.
 *
 * A key pressed with Alt, Ctrl or Meta is the browser's or the system's (Alt+Left
 * is Back), never the rail's: the caller does not ask about those.
 *
 * Data logic only: an index in, an index out. The component seeks.
 */

/** The keys a rail answers. Anything else is not the rail's. */
export type RailKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'PageUp' | 'PageDown' | 'Home' | 'End';

const RAIL_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'] satisfies readonly RailKey[];

const isRailKey = (key: string): key is RailKey => RAIL_KEYS.includes(key);

/** How many steps Page Up and Page Down move. */
export const RAIL_PAGE = 10;

/**
 * The step a key moves to, by index, or `null` when the key is not the rail's,
 * the rail is empty, or `at` names no step. The ends do not wrap: a rail is a
 * line with a first step and a last one, and stopping at an end says so.
 */
export function railKeyTarget(count: number, at: number, key: string): number | null {
  if (!isRailKey(key) || !Number.isInteger(count) || count <= 0 || !Number.isInteger(at) || at < 0 || at >= count) return null;
  const clamp = (i: number): number => Math.min(count - 1, Math.max(0, i));
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clamp(at - 1);
    case 'ArrowRight':
    case 'ArrowUp':
      return clamp(at + 1);
    case 'PageDown':
      return clamp(at - RAIL_PAGE);
    case 'PageUp':
      return clamp(at + RAIL_PAGE);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
  }
}

/** Whether a key goes forward. At the last step a forward key still has the words written at that step to go to, when they are ahead. */
export const goesForward = (key: string): boolean => key === 'ArrowRight' || key === 'ArrowUp' || key === 'PageUp' || key === 'End';

/**
 * The bar that holds a rail's ONE place in the tab order, for a host that
 * draws its own rail as a row of buttons instead of a slider.
 *
 * It is the bar the keyboard is on while the keyboard is inside the rail, and
 * the model's stop otherwise. It has to follow the focus: a browser's Tab moves
 * on from where the focus IS, so a tab stop left behind on another bar is a
 * second stop on the way out. A focused bar that is no longer drawn (the rail
 * changed lane) gives the place back to the model's stop, so the rail never has
 * no stop at all.
 */
export function railTabStop(ids: readonly string[], focused: string | null, stop: string | null): string | null {
  return focused !== null && ids.includes(focused) ? focused : stop;
}

/** The hidden cursor sits between two bars. One arrow reaches the nearest visible bar. */
export function keyFromGap(count: number, gap: number, key: string): number | null {
  if (key === 'Home' || key === 'End') return railKeyTarget(count, 0, key);
  const to = railKeyTarget(count + 1, gap, key);
  if (to === null || to === gap) return null;
  return to < gap ? to : to - 1;
}
