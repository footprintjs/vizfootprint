// Implementation and design notes in VizLine/README.md.
import { LINE_PAD as PAD } from './chartPads.js';
export type { DatedLinePoint, BandLinePoint, NumericLinePoint, LinePoint, VizLineProps } from './VizLine/types.js';
export { VizLine } from './VizLine/chart.js';

export { runPositionOf } from './line/geometry.js';
export { lineCompat } from './lineCompat.js';

export { PAD };
