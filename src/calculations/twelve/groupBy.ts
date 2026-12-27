import { groupByAnalysis } from '../../analysis/builtins.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** The mean and the count of one number column for each group, in the answer itself. */
export const groupBy = /* @__PURE__ */ recorded('groupBy', (record) => groupByAnalysis(optionsOf(record)));
