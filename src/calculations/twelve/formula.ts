import { formulaAnalysis } from '../../analysis/formula.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** One new number column from an expression that a person typed, such as `price * units`. */
export const formula = /* @__PURE__ */ recorded('formula', (record) => formulaAnalysis(optionsOf(record)));
