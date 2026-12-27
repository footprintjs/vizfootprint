import { regressionAnalysis } from '../../analysis/builtins.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** A straight line fitted through two number columns. */
export const regression = /* @__PURE__ */ recorded('regression', (record) => regressionAnalysis(optionsOf(record)));
