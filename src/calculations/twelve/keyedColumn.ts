import { keyedColumnAnalysis } from '../../derive/keyed.js';
import { keyOf } from '../../def/builtin/context.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** Values that the page computed itself, joined to the rows by their key. */
export const keyedColumn = /* @__PURE__ */ recorded('keyedColumn', (record, context) => {
  const key = keyOf(context, record.table);
  return keyedColumnAnalysis({ ...optionsOf(record), ...(key !== undefined ? { key } : {}) });
});
