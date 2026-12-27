import { aggregateAnalysis } from '../../derive/aggregate.js';
import { absenceRead } from '../../def/builtin/context.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** Rows grouped and measured, as a table of their own. */
export const aggregate = /* @__PURE__ */ recorded('aggregate', (record, context) => {
  const absence = absenceRead(record, context);
  return aggregateAnalysis({ ...optionsOf(record), ...(absence !== undefined ? { absence } : {}) });
});
