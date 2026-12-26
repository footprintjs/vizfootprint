import { parseFormula } from '../../../analysis/formula/parser.js';
import type { FormulaDecl } from '../analyses.js';
import type { KindFacts } from '../kind.js';
import { onItsTable } from './shared.js';

/** A column written as text: `cases / population * 1000`. */
export const formula: KindFacts<FormulaDecl> = {
  builtin: 'formula',
  lands: 'columns',
  takes: {
    required: { expression: 'string', name: 'string' },
    optional: { table: 'string', type: 'columnType', id: 'string' },
    judge: (decl, where, problems) => {
      // Only when it IS a string: a missing or empty `expression` is already a
      // sentence from the table above, and a second one about the same field
      // would be noise.
      if (typeof decl['expression'] !== 'string' || decl['expression'].length === 0) return;
      const parsed = parseFormula(decl['expression']);
      if (!parsed.ok) problems.push(`${where}.expression is not a formula: ${parsed.problem}`);
    },
  },
  reads({ expression }) {
    const parsed = parseFormula(expression);
    return { own: parsed.ok ? parsed.columns : [] };
  },
  names: ({ name }) => ({ columns: [name], all: true }),
  settled: onItsTable,
  madeOf: ({ expression }, say) => (typeof expression === 'string' && expression !== '' ? ` = ${say.text(expression)}` : ''),
};
