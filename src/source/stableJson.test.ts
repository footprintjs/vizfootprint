import { describe, it, expect } from 'vitest';
import { stableJson } from './stableJson.js';

describe('the stable text of a value', () => {
  it('sorts keys, drops undefined, reads a toJSON, and names a function it cannot digest', () => {
    expect(stableJson({ b: 1, a: 2 })).toBe(stableJson({ a: 2, b: 1 }));
    expect(stableJson({ a: 1, b: undefined })).toBe(stableJson({ a: 1 }));
    expect(stableJson(new Date('2026-01-01T00:00:00.000Z'))).toBe('"2026-01-01T00:00:00.000Z"');
    expect(stableJson([1, 'x', null, true])).toBe('[1,"x",null,true]');
    expect(stableJson(undefined)).toBe('null');
    // a function is not data: only its NAME rides, which is what the header of `../def/revision.ts` says out loud
    expect(stableJson({ run: function named() {} })).toBe('{"run":"[function named]"}');
    expect(stableJson({ run: (): void => {} })).toContain('[function');
    expect(stableJson({ run: { toString: () => 'x' }['toString'] })).toBe('{"run":"[function toString]"}');
  });

  it('an anonymous function still digests, under a name that says it had none', () => {
    const anon = Object.defineProperty(() => {}, 'name', { value: '' });
    expect(stableJson({ run: anon })).toBe('{"run":"[function anonymous]"}');
  });
});
