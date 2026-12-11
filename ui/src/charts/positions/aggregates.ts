import type { BarDatum } from '../barProps.js';
import type { HistogramBinDatum } from '../histogramBins.js';
import { missingPosition, missingSlot } from './missing.js';

export const completeBar = (d: BarDatum) => !missingSlot(d.category, d) && !missingPosition(d.count);
export const completeBin = (d: HistogramBinDatum) => !missingPosition(d.x0) && !missingPosition(d.x1) && !missingPosition(d.count);
