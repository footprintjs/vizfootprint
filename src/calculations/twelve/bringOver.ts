import { bringOverAnalysis } from '../../analysis/bringOver.js';
import { joinsFor } from '../../def/builtin/ties.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** Columns of the table that a relation points at, written beside the pointer. */
export const bringOver = /* @__PURE__ */ recorded('bringOver', (record, { relations = [] }) => bringOverAnalysis({ ...optionsOf(record), joins: joinsFor(record, relations) }));
