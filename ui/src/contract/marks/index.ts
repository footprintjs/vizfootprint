/**
 * marks/ — ONE DOOR PER CHART KIND: a view's rows and the selection that
 * reaches it in, the kind's prepared marks out, each mark listing the rows it
 * stands for, and every row that draws nothing counted under its reason.
 * Pure, with no React: usable in a worker or a test. See README.md.
 */
export { barMarks, barRows } from './bar.js';
export type { BarMarksInput } from './bar.js';
export { histogramMarks, histogramRows } from './histogram.js';
export type { HistogramMarksInput } from './histogram.js';
export { pointMarks } from './point.js';
export { lineMarks } from './line.js';
export type { LineMarksInput } from './line.js';
export { tableMarks } from './table.js';
export type { TableMark } from './table.js';
export { undrawnWords } from './words.js';
export type { AxisTakes, UndrawnWordsOptions } from './words.js';
export type { MarksInput, PreparedMarks, UndrawnReason, UndrawnRows } from './types.js';
