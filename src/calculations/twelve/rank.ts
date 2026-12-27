import { rankAnalysis } from '../../analysis/rank.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** The first rows by one measure, with what was left out and why. */
export const rank = /* @__PURE__ */ recorded('rank', (record) => rankAnalysis(optionsOf(record)));
