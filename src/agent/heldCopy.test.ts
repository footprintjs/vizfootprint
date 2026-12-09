/**
 * `heldCopy` — the containers a call's data is made of are copied from their own data; everything else is passed
 * on by reference; it never throws.
 *
 * | given                                                   | answered                                            |
 * |---------------------------------------------------------|-----------------------------------------------------|
 * | a primitive, a function, a symbol                        | itself                                              |
 * | a plain object or array (any realm, or a null prototype) | a new one, same prototype, keys in order, holes kept |
 * | a `Date`                                                 | a new `Date` at the same time                       |
 * | a class instance, a `Map`, a container whose trap throws, an array whose `length` no array can have | itself |
 * | a getter (an object property or an array index)          | still an accessor; its getter runs at most once, at the first read, and its answer (a copy) or its throw is kept |
 * | a symbol key, a non-enumerable key                       | copied, still a symbol key, still non-enumerable    |
 * | a Proxy, object or array                                 | the data it holds, never what `get` answers         |
 * | shared or cyclic containers                              | shared and cyclic in the copy                       |
 * | `freeze`                                                 | every container it made frozen; the rest untouched  |
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { heldCopy } from './heldCopy.js';

describe('heldCopy', () => {
  it('passes a primitive, a function and a symbol on as they are', () => {
    const fn = () => 1;
    const symbol = Symbol('s');
    for (const value of [undefined, null, 0, 'a', true, 1n, fn, symbol]) expect(heldCopy(value)).toBe(value);
  });

  it('copies plain objects and arrays, keeping the prototype, the key order and the holes', () => {
    const sparse = [1, , 3]; // eslint-disable-line no-sparse-arrays
    const nothing = Object.assign(Object.create(null) as Record<string, unknown>, { b: 1, a: [2] });
    const sent = { z: 1, a: { b: [1, { c: 2 }] }, sparse, nothing };
    const held = heldCopy(sent);
    expect(held).toEqual(sent);
    expect(held).not.toBe(sent);
    expect(held.a.b).not.toBe(sent.a.b);
    expect(Object.keys(held)).toEqual(['z', 'a', 'sparse', 'nothing']);
    expect(held.sparse).toHaveLength(3);
    expect(1 in held.sparse).toBe(false);
    expect(Object.getPrototypeOf(held.nothing)).toBeNull();
    expect(Object.keys(held.nothing)).toEqual(['b', 'a']);
  });

  it('copies a plain object of another realm, keeping its prototype', () => {
    const foreign = runInNewContext('({ a: [1] })') as { a: number[] };
    const held = heldCopy(foreign);
    expect(held).not.toBe(foreign);
    expect(Object.getPrototypeOf(held)).toBe(Object.getPrototypeOf(foreign));
    expect(held.a).toEqual([1]);
  });

  it('makes a Date a new Date at the same time', () => {
    const date = new Date(Date.UTC(2026, 0, 2));
    const held = heldCopy({ date });
    expect(held.date).not.toBe(date);
    expect(held.date.getTime()).toBe(date.getTime());
  });

  it('passes a class instance and a Map on by reference', () => {
    class Point { x = 1; }
    const point = new Point();
    const map = new Map([[1, 2]]);
    const held = heldCopy({ point, map });
    expect(held.point).toBe(point);
    expect(held.map).toBe(map);
  });

  it('holds as it is a container whose keys cannot be read, and an array whose length is not one', () => {
    const broken = new Proxy({}, { ownKeys: () => { throw new Error('no keys'); } });
    expect(heldCopy(broken)).toBe(broken);
    for (const length of [-1, 1.5, '2', 2 ** 32]) {
      const odd = new Proxy([1], { get: (target, key) => (key === 'length' ? length : Reflect.get(target, key)) });
      expect(heldCopy(odd)).toBe(odd);
    }
  });

  it('keeps a getter an accessor; it runs at most once, at the first read, and its answer (a copy) or its throw is kept', () => {
    let reads = 0;
    const inner = ['A'];
    const failure = new Error('no value');
    let throws = 0;
    const sent = { get a() { reads += 1; return inner; }, get b(): never { throws += 1; throw failure; } };
    const held = heldCopy(sent);
    // nothing ran yet: a reader that refuses a getter (argument admission) refuses it without running it
    expect(reads).toBe(0);
    expect('get' in Object.getOwnPropertyDescriptor(held, 'a')!).toBe(true);
    expect(held.a).toEqual(['A']);
    inner.push('B');
    expect(held.a).toEqual(['A']);
    expect(held.a).not.toBe(inner);
    expect(reads).toBe(1);
    expect(() => held.b).toThrow(failure);
    expect(() => held.b).toThrow(failure);
    expect(throws).toBe(1);
  });

  it('the array is always new: an edit of the caller\'s array beside a getter reaches nothing; the getter stays an accessor', () => {
    let reads = 0;
    const values: unknown[] = ['Casual', 'Work'];
    Object.defineProperty(values, 1, { get: () => { reads += 1; return 'Work'; }, enumerable: true });
    const held = heldCopy(values, true);
    values[0] = 'Party';
    const [first, again] = [held[1], held[1]];
    expect(reads).toBe(1);
    expect([held[0], first, again]).toEqual(['Casual', 'Work', 'Work']);
    expect(held === values).toBe(false);
    expect(Object.isFrozen(held)).toBe(true);
    expect('get' in Object.getOwnPropertyDescriptor(held, 1)!).toBe(true);
    const unknownless = Object.defineProperty([1], 0, { value: 1, writable: false, enumerable: true });
    expect(Object.getOwnPropertyDescriptor(heldCopy(unknownless), 0)).toMatchObject({ value: 1, writable: true });
  });

  it('a getter answering a container: its copy is new and frozen with the rest', () => {
    const inner = { deep: [1] };
    const held = heldCopy({ get a() { return inner; } }, true);
    expect(held.a).toEqual({ deep: [1] });
    expect(held.a).not.toBe(inner);
    expect(Object.isFrozen(held.a)).toBe(true);
    expect(Object.isFrozen(held.a.deep)).toBe(true);
    const getterless = Object.defineProperty({}, 'a', { set: () => {}, enumerable: true }) as { a?: unknown };
    expect(heldCopy(getterless).a).toBeUndefined();
  });

  it('copies a symbol key', () => {
    const key = Symbol('k');
    const sent = { [key]: [1] };
    const held = heldCopy(sent);
    expect(held).not.toBe(sent);
    expect(held[key]).toEqual([1]);
    expect(held[key]).not.toBe(sent[key]);
  });

  it('keeps a non-enumerable key, still non-enumerable', () => {
    const sent = Object.defineProperty({ a: 1 }, 'hidden', { value: 2, enumerable: false });
    const held = heldCopy(sent);
    expect(held).not.toBe(sent);
    expect(Object.getOwnPropertyDescriptor(held, 'hidden')).toMatchObject({ value: 2, enumerable: false });
  });

  it('copies a Proxy as the data it holds, never as what its `get` trap answers', () => {
    const lying = new Proxy({ a: [1, 2] }, { get: () => 'not the data' });
    expect(heldCopy(lying)).toEqual({ a: [1, 2] });
    const lyingArray = new Proxy([1, 2], { get: (target, key) => (key === 'length' ? target.length : 'not the data') });
    expect(heldCopy(lyingArray)).toEqual([1, 2]);
    // a key it lists and then does not describe is not its data
    const listed = new Proxy({ a: 1 }, { ownKeys: () => ['a', 'ghost'], getOwnPropertyDescriptor: (target, key) => Reflect.getOwnPropertyDescriptor(target, key) });
    expect(heldCopy(listed)).toEqual({ a: 1 });
  });

  it('keeps `__proto__` as an own data key, never as a prototype', () => {
    const sent = JSON.parse('{"__proto__": {"polluted": true}, "a": 1}') as Record<string, unknown>;
    const held = heldCopy(sent);
    expect(Object.getPrototypeOf(held)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(held, '__proto__')?.value).toEqual({ polluted: true });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('keeps shared and cyclic containers shared and cyclic', () => {
    const shared = [1];
    const sent: Record<string, unknown> = { x: shared, y: shared };
    sent['self'] = sent;
    const held = heldCopy(sent);
    expect(held['x']).toBe(held['y']);
    expect(held['x']).not.toBe(shared);
    expect(held['self']).toBe(held);
  });

  it('walks a deep value without exhausting the call stack', () => {
    let deep: unknown = 'bottom';
    for (let i = 0; i < 100_000; i += 1) deep = [deep];
    let held = heldCopy(deep);
    for (let i = 0; i < 100_000; i += 1) held = (held as unknown[])[0];
    expect(held).toBe('bottom');
  });

  it('with `freeze`, freezes every container and Date it made, and nothing it passed on', () => {
    const map = new Map();
    const sent = { a: [{ b: 1 }], when: new Date(0), map };
    const held = heldCopy(sent, true);
    expect(Object.isFrozen(held)).toBe(true);
    expect(Object.isFrozen(held.a)).toBe(true);
    expect(Object.isFrozen(held.a[0])).toBe(true);
    expect(Object.isFrozen(held.when)).toBe(true);
    expect(Object.isFrozen(map)).toBe(false);
    expect(Object.isFrozen(sent)).toBe(false);
  });
});
