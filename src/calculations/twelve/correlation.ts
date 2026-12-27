import { correlationAnalysis } from '../../analysis/builtins.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** Pearson's r of two number columns, with its p-value. */
export const correlation = /* @__PURE__ */ recorded('correlation', (record) => correlationAnalysis(optionsOf(record)));
