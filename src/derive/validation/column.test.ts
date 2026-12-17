import { it, expect } from 'vitest';
import { judgeExpr } from './column.js';

it('checks a reused expression against the current table’s declared types', () => {
  const expr = { op: 'mul', args: [{ col: 'size' }, { lit: 2 }] };
  expect(judgeExpr(expr, 'boxes', [{ name: 'size', type: 'number' }]).ok).toBe(true);
  expect(judgeExpr(expr, 'shirts', [{ name: 'size', type: 'string' }]).ok).toBe(false);
});
