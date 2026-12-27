import { it, expect } from 'vitest';
import { parseFormula } from '../../analysis/formula/parser.js';
import { evaluateFormula } from './evaluate.js';

it('keeps an undefined ratio local to its row when reusing a parsed formula', () => {
  const result = parseFormula('count / total');
  if (!result.ok) throw new Error(result.problem);
  expect([2, 0, 4].map(total => evaluateFormula(result.node, { count: 1, total }))).toEqual([0.5, null, 0.25]);
});
