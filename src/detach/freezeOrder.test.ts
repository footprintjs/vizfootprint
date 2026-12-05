/**
 * Input or operation            | Before                         | After
 * Deep finished link graph       | recursion exhausts the stack   | every plain level frozen in place
 * Later throwing getter          | earlier child's subtree frozen | same error, reads and partial freeze
 * Two throwing definition fields | last collected child first     | same refusal path and frozen prefix
 * Two invalid host fields        | last child first, no getters   | same descriptor refusal and no writes in validation
 */
import { expect, it } from 'vitest';
import { buildDashboard, materializeLinks, validateDashboardDef } from '../def/index.js';
import { deepFreeze } from './deepFreeze.js';

it('finishes a link graph with 20,000 nested plain containers without consuming the call stack', () => {
  const leaf = {};
  let value: unknown = leaf;
  for (let i = 0; i < 20_000; i++) value = [value];
  const view = { viewId: 'overview', voice: [], detail: value };
  expect(materializeLinks([view]).views[0]).toBe(view);
  let levels = 0;
  while (Array.isArray(value) && Object.isFrozen(value)) {
    levels++;
    value = value[0];
  }
  expect(levels).toBe(20_000);
  expect(value).toBe(leaf);
  expect(Object.isFrozen(leaf)).toBe(true);
});

it('finishes an earlier child before reading a later own key and propagates the original throw', () => {
  const earlier = { leaf: {} };
  const calls: boolean[] = [];
  const failure = new Error('later field');
  const value = { earlier, get later() { calls.push(Object.isFrozen(earlier.leaf)); throw failure; } };
  let caught: unknown;
  try { deepFreeze(value); } catch (error) { caught = error; }
  expect(caught).toBe(failure);
  expect(calls).toEqual([true]);
  expect(Object.isFrozen(value)).toBe(true);
});

it('reports the last collected definition child first, including an array index', () => {
  const refuses = () => new Proxy({}, { preventExtensions() { throw new Error('cannot freeze'); } });
  const first = { blocked: refuses() };
  const meta = { first, last: [refuses()] };
  expect(() => buildDashboard({ actors: {}, data: { items: { rows: [] } }, meta })).toThrow(
    'the value at $.meta.last[0] could not be read: freezing it threw "cannot freeze"',
  );
  expect(Object.isFrozen(meta.last)).toBe(true);
  expect(Object.isFrozen(first)).toBe(false);
});

it('reports the last invalid host child first and leaves the checked input writable', () => {
  let calls = 0;
  const rejected = () => ({ get field() { calls++; return 1; } });
  const locator = { first: rejected(), last: [rejected()] };
  const problems = validateDashboardDef({ actors: {}, data: { items: { source: { via: 'host', format: 'rows', at: locator } } } });
  expect(problems).toEqual(['data["items"].source.at: the locator at $["last"]["0"]["field"] must be an enumerable data field']);
  expect(calls).toBe(0);
  expect(Object.isFrozen(locator)).toBe(false);
});
