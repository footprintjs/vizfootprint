/** The reader of each measure (`../../prose/claim.ts` · `CLAIM_MEASURES`) — one entry per measure, each in its own file. */
import type { ClaimMeasure } from '../../prose/index.js';
import type { MeasureReader } from './port.js';
import { rowsReader } from './rows.js';

export const MEASURE_READERS: Readonly<Record<ClaimMeasure, MeasureReader>> = Object.freeze({ rows: rowsReader });
