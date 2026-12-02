import { expect, it } from 'vitest';
import { projectValue } from './value.js';

const match = { kind: 'match' };
const tooLarge = { issue: 'too-large' };
const unsupported = { issue: 'unsupported' };

it('keeps copied matches and their optional exclude flag within the supported wire shape', () => {
  expect(projectValue(match, { values: [null, false, 3, 'A'] }, 'select', 4))
    .toEqual({ value: { values: [null, false, 3, 'A'] } });
  expect(projectValue(match, { values: ['A'], exclude: false }, 'select', 1))
    .toEqual({ value: { values: ['A'], exclude: false } });
  expect(projectValue(match, { values: ['A'], exclude: true }, 'select', 1))
    .toEqual({ value: { values: ['A'], exclude: true } });
});

it('refuses excess string units and array lengths before copying the value', () => {
  expect(projectValue(match, 'abc', 'select', 2)).toEqual(tooLarge);
  expect(projectValue(match, { values: [1, 2, 3] }, 'select', 2)).toEqual(tooLarge);
  expect(projectValue(match, { values: ['ab', 'cd'] }, 'select', 3)).toEqual(tooLarge);
});

it('refuses unsupported value slots without invoking accessors', () => {
  const unread = () => { throw Error('accessor must not run'); };
  const accessor = key => Object.defineProperty({}, key, { get: unread });
  const slots = Object.defineProperty([0], '0', { get: unread });
  const strangeLength = length => new Proxy([], {
    getOwnPropertyDescriptor(target, key) {
      const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
      return key === 'length' ? { ...descriptor, value: length } : descriptor;
    },
  });
  for (const input of [
    {}, accessor('values'), { values: 'A' },
    Object.assign(accessor('exclude'), { values: ['A'] }),
    { values: ['A'], exclude: 'false' },
    { values: slots }, { values: Array(1) }, { values: [{}] },
    { values: strangeLength(-1) }, { values: strangeLength('1') }, { values: strangeLength(0.5) },
  ]) expect(projectValue(match, input, 'select', 8)).toEqual(unsupported);
});
