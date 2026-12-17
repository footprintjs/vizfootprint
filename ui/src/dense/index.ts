/** Optional dense surface with shared selection overlay and a snapshot-bound pick index. */
export { VizDense, type DenseDrawWorker, type DenseRenderer, type VizDenseProps } from './VizDense.js';
// Keep the original import path compatible while headless callers skip this adapter.
export { prepareDenseData, prepareDensePlot, prepareDensePlotAsync } from 'vizfootprint/dense';
export type {
  DenseData, DenseExecution, DenseMark, DenseOptions, DensePlot,
  DenseRow, DenseSampling, DenseSnapshot, DenseSummary,
} from 'vizfootprint/dense';
