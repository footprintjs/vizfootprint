/**
 * markLayers/ — a chart's marks as three drawings: all the marks (memoised,
 * sliced past a stated count), the selection laid on them, and the hover laid
 * on them from an index of row ids. See README.md.
 */
export { evenSlices, sliceOf, marksIn, drawnOf, runSlices, nextBatch, WHOLE_DRAW_MARKS, BATCH_MARKS, MOST_BATCHES } from './slices.js';
export type { SliceRule, SlicePlan, MarkSlice, RunSlices, EvenSlicesOptions } from './slices.js';
export { MarkSlices, PLAIN, SLICE_CLASS } from './MarkSlices.js';
export type { MarkBuilder, MarkLook, MarkSlicesProps, SliceSelections } from './MarkSlices.js';
export { rowIndex, hoveredMarks, sliceHovers } from './rowIndex.js';
export type { RowIndex, RowIdsOf, SliceHovers } from './rowIndex.js';
export { useSliceSelections, useSliceHovers } from './useSliceLooks.js';
export { PathSlices } from './PathSlices.js';
export type { PathBuilder, PathSlicesProps } from './PathSlices.js';
export { pathPieces } from './pathPieces.js';
export type { PathPiece } from './pathPieces.js';
export type { SliceHover } from './useSliceLooks.js';
export { useMarkDraw, useDrawEnd } from './useMarkDraw.js';
export type { MarkDraw, MarkDrawOptions, MarkDrawSetting, DrawEnd, DrawStatus } from './useMarkDraw.js';
export { sharedScheduler, schedulerAsked } from './drawScheduler.js';
export type { DrawScheduler, DrawJobEnd } from './drawScheduler.js';
export { drawingWords, stoppedWords, startedWords, finishedWords, counted, POINTS } from './words.js';
export type { MarkNoun, DrawStop } from './words.js';
export { DrawingNote, drawingName, DRAWING_NOTE_CLASS } from './DrawingNote.js';
