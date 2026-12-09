/**
 * `heldCopy` — the containers a call's data is made of are copied from their own data; everything else is passed
 * on by reference; it never throws.
 *
 * | given                                                   | answered                                            |
 * |---------------------------------------------------------|-----------------------------------------------------|
 * | a primitive, a function, a symbol                        | itself                                              |
 * | a plain object or array (any realm, or a null prototype) | a new one, same prototype, keys in order, holes kept |
 * | a `Date`                                                 | a new `Date` at the same time                       |
 * | a class instance, a `Map`                                | itself                                              |
 * | a getter, a symbol key, a trap that throws               | the container itself                                |
 * | a non-enumerable key                                     | copied, still non-enumerable                        |
 * | a Proxy                                                  | the data it holds, never what `get` answers         |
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

  it('passes on by reference a container it cannot read as plain data: a getter, a symbol key, a trap that throws', () => {
    const getter = { get a() { return 1; } };
    const keyed = { [Symbol('k')]: 1 };
    const broken = new Proxy({}, { ownKeys: () => { throw new Error('no keys'); } });
    for (const value of [getter, keyed, broken]) expect(heldCopy(value)).toBe(value);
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
    const lyingArray = new Proxy([1, 2], { get: () => 'not the data' });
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
