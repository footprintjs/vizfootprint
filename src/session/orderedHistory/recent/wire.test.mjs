import { expect, it } from 'vitest';
import { recentWork } from './limits.js';
import { encodeMetadata, RecentFragment } from './wire.js';

it('sizes ordinary three-byte code points and escapes isolated low surrogates', () => {
  const value = '漢\udc00';
  const expected = JSON.stringify(value);
  const bytes = Buffer.byteLength(expected);
  const exact = new RecentFragment(bytes, recentWork());
  expect(exact.scalar(value)).toBe(true);
  expect(exact.finish()).toBe(expected);
  expect(exact.bytes).toBe(bytes);
  const short = new RecentFragment(bytes - 1, recentWork());
  expect(short.scalar(value)).toBe(false);
  expect(short.finish()).toBe('');
});

it('refuses an oversized primitive without retaining a partial token', () => {
  const fragment = new RecentFragment(4, recentWork());
  expect(fragment.scalar(false)).toBe(false);
  expect(fragment.bytes).toBe(0);
  expect(fragment.scalar(true)).toBe(true);
  expect(fragment.finish()).toBe('true');
});

it('requires room for metadata punctuation, field names and scalar tokens', () => {
  expect(encodeMetadata([], 0, recentWork())).toBeUndefined();
  const fields = [['a', 0], ['b', 1]];
  expect(encodeMetadata(fields, 1, recentWork())).toBeUndefined();
  expect(encodeMetadata(fields, 5, recentWork())).toBeUndefined();
  expect(encodeMetadata(fields, 6, recentWork())).toBeUndefined();
  expect(encodeMetadata(fields, 12, recentWork())).toEqual({ text: '{"a":0,"b":1', bytes: 12 });
});
