/**
 * hover/ — the contract's `hover`, both ways, for every chart: which marks the
 * host's hover reaches (`markHover.ts`), the row ids a mark stands for
 * (`rowIds.ts`) and what a mark says on pointer and focus (`handlers.ts`).
 * See README.md.
 */
export { hoverPort, markHover, hoverClass, hoverAttrs, hoverWords } from './markHover.js';
export type { HoverPort, HoverRows, MarkHover } from './markHover.js';
export { rowIdOf, rowIdsOf, distinctIds } from './rowIds.js';
export { pointerHover, focusHover, hoverHandlers } from './handlers.js';
export type { PointerHover, FocusHover } from './handlers.js';
