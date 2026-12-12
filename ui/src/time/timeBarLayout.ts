/**
 * Budget space from the bar's container, never from the number of steps,
 * the current cursor or a translated label. Without measurements (e.g.
 * server rendering), keep the full controls. A standalone bar has no menu.
 */
export function timeBarLayout(width: number | null, hasMenu: boolean, hasPath: boolean) {
  const available = width ?? Infinity;
  const stack = available < 720;
  const compact = stack && hasMenu;

  return {
    stack,
    compact,
    // When a path is alongside the rail, it shares the wide Now slot.
    narrow: available < 500 || (width !== null && !stack && hasPath),
    shortHint: available < 1000,
    shortCount: available < 410,
    tight: available < 350, // Put the fraction under Now, freeing the count column.
    menuBookmark: compact && available < 260,
  };
}
