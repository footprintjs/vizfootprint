import { expect, it } from 'vitest';
import { packPartial } from './pack.js';

const bytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const envelope = { ok: true, basis: {}, overviewCoverage: 'partial' };
const cut = (part, value) => ({ part, reason: 'over-budget', bytes: bytes(value) });

it('finds the exact feasible disclosure when a small field costs less than omitting it', () => {
  const views = ['界'.repeat(30)];
  const parts = { defaultTable: 'x', views };
  const expected = { ...envelope, defaultTable: 'x', omitted: [cut('views', views)] };
  expect(bytes({ ...envelope, omitted: [cut('defaultTable', 'x'), cut('views', views)] })).toBeGreaterThan(bytes(expected));
  expect(packPartial(envelope, parts, [], bytes(expected), false)).toEqual(expected);
  expect(packPartial(envelope, parts, [], bytes(expected) - 1, false)).toBeUndefined();
  expect(packPartial(envelope, parts, [], bytes(envelope) - 1, false)).toBeUndefined();
});

it('fits an explicit subset that needs no omission array', () => {
  const expected = { ...envelope, defaultTable: 'x' };
  expect(packPartial(envelope, { defaultTable: 'x' }, [], bytes(expected), true)).toEqual(expected);
});

it('reserves exact compulsory and over-budget omission rows alongside a multibyte field', () => {
  const parts = { defaultTable: '时', links: '界'.repeat(80) };
  const unrequested = { part: 'views', reason: 'not-asked' };
  const expected = { ...envelope, defaultTable: '时', omitted: [cut('links', parts.links), unrequested] };
  expect(packPartial(envelope, parts, [unrequested], bytes(expected), true)).toEqual(expected);
});
