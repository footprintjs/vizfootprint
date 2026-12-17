/** Optional dense surface with shared selection overlay and a snapshot-bound pick index. */
export { VizDense, type DenseDrawWorker, type DenseRenderer, type VizDenseProps } from './VizDense.js';
export { prepareDenseData, prepareDensePlot, type DenseData, type DenseMark, type DensePlot, type DenseOptions,
  type DenseRow, type DenseSampling, type DenseSummary } from './plot.js';
export type { DenseSnapshot } from './data.js';
export { prepareDensePlotAsync, type DenseExecution } from './async.js';
