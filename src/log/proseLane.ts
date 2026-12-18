/**
 * The chart text layer: a `describe` commit lands under `prose:${viewId}` with
 * `field` = the slot and `value` = the record (or null = back to the def's
 * own words). A keyed namespace like `link:` — last-wins per (view, slot) —
 * so undo, bring-over and compare see every slot.
 */
export const PROSE_VIEW_PREFIX = 'prose:';
