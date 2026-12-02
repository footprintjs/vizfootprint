import { expect, it, vi } from 'vitest';
import type { CommitRecord } from '../../log/index.js';
import { walkSummary, walkPage, walkWireLimit } from './projection.js';

const address = { viewId: 'net~edges', commitId: 's2' };
const read = 'w-00000000-0000-0000-0000-000000000000';
const settled = (ids: unknown[], question = { seed: false, derivation: 'path', hops: null, to: 'end' } as {
  seed: unknown; derivation: unknown; hops: unknown; to?: unknown;
}) => ({
  record: {} as CommitRecord, count: ids.length, question, readId: vi.fn((index: number) => ids[index]),
});

it('uses exact JSON scalar identities and preserves the no-path question', () => {
  const input = settled([false, '', 0, '0', '\ud800', true]);
  const reply = walkPage(input, address, read, 0);
  expect(reply).toMatchObject({ ids: [false, '', 0, '0', '\ud800', true], question: input.question, next: null });
  expect(walkSummary(input, address, 8192)).toMatchObject({ activeSelections: [{ value: {
    count: 6, sample: [false, '', 0], commitId: address.commitId,
  } }] });
});

it.each([new Date(0), -0, NaN, Infinity, { id: 'coercion' }, 'x'.repeat(1025)])(
  'ends at the first unrepresentable or overlong ID %s', (invalid) => {
    const input = settled(['first', invalid, 'later']);
    expect(walkSummary(input, address, 8192)).toBeUndefined();
    input.readId.mockClear();
    expect(walkPage(input, address, read, 0)).toMatchObject({ ids: ['first'], next: 1 });
    expect(input.readId.mock.calls).toEqual([[0], [1]]);
    input.readId.mockClear();
    expect(walkPage(input, address, read, 1)).toBeUndefined();
    expect(input.readId.mock.calls).toEqual([[1]]);
  },
);

it('fits escaped and multibyte IDs without passing the complete reply budget', () => {
  const first = '\u0000'.repeat(1024);
  const second = '聲'.repeat(809);
  const input = settled([first, second, 'later']);
  const reply = walkPage(input, address, read, 0);
  expect(reply).toMatchObject({ ids: [first], next: 1 });
  expect(input.readId.mock.calls).toEqual([[0], [1]]);
  expect(Buffer.byteLength(JSON.stringify(reply))).toBeLessThanOrEqual(walkWireLimit);
  expect(walkPage(input, address, read, 1)).toMatchObject({ ids: [second, 'later'], next: null });
});

it('accepts an exact 8,192-byte page and stops before a one-byte-over candidate', () => {
  const first = '\u0000'.repeat(1024);
  const second = 'a'.repeat(1024);
  const prototype = settled([first, second, '']);
  const remaining = walkWireLimit - Buffer.byteLength(JSON.stringify(walkPage(prototype, address, read, 0)));
  const exact = 'x'.repeat(remaining);
  const fits = walkPage(settled([first, second, exact]), address, read, 0);
  expect(Buffer.byteLength(JSON.stringify(fits))).toBe(walkWireLimit);
  expect(fits).toMatchObject({ ids: [first, second, exact], next: null });
  const long = settled([first, second, exact + 'x']);
  expect(walkPage(long, address, read, 0)).toMatchObject({ ids: [first, second], next: 2 });
  expect(long.readId.mock.calls).toEqual([[0], [1], [2]]);
});

it('observes the exact-fit and one-byte-over summary envelope', () => {
  const input = settled(['é', '\u0000', 'a']);
  const required = Buffer.byteLength(JSON.stringify(walkSummary(input, address, 8192)));
  expect(Buffer.byteLength(JSON.stringify(walkSummary(input, address, required)))).toBe(required);
  expect(walkSummary(input, address, required - 1)).toBeUndefined();
});

it('refuses an unrepresentable header before inspecting IDs', () => {
  for (const header of [
    { seed: new Date(0), derivation: 'ego', hops: 1 },
    { seed: 'a', derivation: 'future', hops: 1 },
    { seed: 'a', derivation: 'ego', hops: null },
    { seed: 'a', derivation: 'ego', hops: -1 },
    { seed: 'a', derivation: 'component', hops: 0, to: false },
    { seed: 'a', derivation: 'path', hops: 0 },
    { seed: '\u0000'.repeat(1024), derivation: 'path', hops: null, to: '\u0000'.repeat(1024) },
  ]) {
    const input = settled(['a'], header);
    expect(walkPage(input, address, read, 0)).toBeUndefined();
    expect(input.readId).not.toHaveBeenCalled();
  }
});
