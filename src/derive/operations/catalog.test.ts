import { it, expect } from 'vitest';
import { OP_NAMES, REDUCER_OPS, opOf } from './catalog.js';

it('recognizes exactly the declared reducers and rejects inherited object names', () => {
  expect(OP_NAMES.filter(name => opOf(name)?.reduces)).toEqual(REDUCER_OPS);
  expect(opOf('constructor')).toBeUndefined();
  expect(opOf('__proto__')).toBeUndefined();
});
