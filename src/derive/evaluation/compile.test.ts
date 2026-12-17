import { it, expect } from 'vitest';
import { plannedOf } from './compile.js';
import type { Expr } from '../types.js';

it('reuses the compiled plan without retaining the previous row', () => {
  const expr: Expr = { op: 'div', args: [{ col: 'quantity' }, { lit: 2 }] };
  const plan = plannedOf(expr);
  expect(plan(() => 8)).toBe(4);
  expect(plannedOf(expr)).toBe(plan);
  expect(plan(() => 12)).toBe(6);
});
