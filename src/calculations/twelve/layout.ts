import { layoutAnalysis } from '../../analysis/layout/analysis.js';
import { endsFor } from '../../def/builtin/ties.js';
import { optionsOf } from '../../def/builtin/options.js';
import { recorded } from './recorded.js';

/** A place for every node of a network, as two columns. */
export const layout = /* @__PURE__ */ recorded('layout', (record, { relations = [] }) => layoutAnalysis({ ...optionsOf(record), ...endsFor(record, relations) }));
