import { rollupAnalysis } from '../../derive/rollup/analysis.js';
import { absenceOf } from '../../def/builtin/context.js';
import { tiesFor } from '../../def/builtin/ties.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** Measures over the rows of another table that point at each row. */
export const rollup = /* @__PURE__ */ recorded('rollup', (record, context) => {
  const absence = absenceOf(context, record.from); // the measures are over the other table, so its silences count
  return rollupAnalysis({ ...optionsOf(record), joins: tiesFor(record, context.relations), ...(absence !== undefined ? { absence } : {}) });
});
