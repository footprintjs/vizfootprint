/**
 * hover/ — the contract's `hover`, both ways, for every chart: which marks the
 * host's hover reaches (`markHover.ts`), the rows a mark stands for
 * (`rowIds.ts`) and what a chart says on pointer and focus (`voice.ts`).
 * See README.md.
 */
export { hoverPort, markHover, joinedHover, wholeHover, hoverClass, hoverAttrs, hoverWords, namedWithHover } from './markHover.js';
export type { HoverPort, HoverRows, MarkHover } from './markHover.js';
export { rowIdOf, rowIdsOf, distinctIds } from './rowIds.js';
export { useHoverVoice } from './voice.js';
export type { HoverVoice, PointerHover, FocusHover, DrawnMarks } from './voice.js';
export { hoverOn, hoverPortOn, partlyOn, renderHoverOn, rowsOn } from './tableHover.js';
export type { HoverState, TableHover } from './tableHover.js';
