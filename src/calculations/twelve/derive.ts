import { deriveAnalysis } from '../../derive/analysis.js';
import { absenceRead } from '../../def/builtin/context.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** One new column from an expression as data, row by row or over a window of rows. */
export const derive = /* @__PURE__ */ recorded('derive', (record, context) => {
  const absence = absenceRead(record, context);
  return deriveAnalysis({ ...optionsOf(record), ...(absence !== undefined ? { absence } : {}) });
});
