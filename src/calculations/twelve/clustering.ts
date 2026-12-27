import { clusteringAnalysis } from '../../analysis/builtins.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** The rows split into groups of about equal size by one number column: the number of its group, for each row. */
export const clustering = /* @__PURE__ */ recorded('clustering', (record) => clusteringAnalysis(optionsOf(record)));
