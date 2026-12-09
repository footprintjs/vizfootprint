/**
 * `admit`: the walker on its own. The default menu states no closed object
 * below its top level (the optional `rows` tool's `sort` is one), so the
 * nested cases here use schemas written for the test. `places.test.mjs` fails the day a served schema states
 * one where this walker does not reach.
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { admit, walked } from './admit.js';

const closed = (properties: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ type: 'object', properties, additionalProperties: false, ...more });
const TOP = closed({ label: { type: 'string' }, intent: { type: 'string' }, spec: { type: 'object' } });
/** A closed object under a closed top, and one under an OPEN object (`outer` lists a name and takes any other). */
const NESTED = closed({
  walk: closed({ derivation: { type: 'string' }, hops: { type: 'integer' } }),
  outer: { type: 'object', properties: { inner: closed({ a: {} }) } },
  note: { type: 'string' },
});
const throws = (): never => { throw new Error('the caller\'s code ran'); };

describe('listed names only', () => {
  it('hands on a new plain object equal to what was sent: same names, same order, same values, `undefined` kept', () => {
    const spec = { mark: 'point' };
    const sent = { intent: undefined, spec, label: 'x' };
    const admitted = admit(TOP, sent);
    expect(admitted).toEqual({ args: sent });
    if (!('args' in admitted)) throw new Error('refused');
    expect(admitted.args).not.toBe(sent);
    expect(Object.keys(admitted.args)).toEqual(['intent', 'spec', 'label']);
    expect(Object.getPrototypeOf(admitted.args)).toBe(Object.prototype);
    // a value under a listed name is handed on as it is, where the schema lists no names for it
    expect(admitted.args['spec']).toBe(spec);
  });

  it('reads `undefined` as a call with no arguments, and an object with no prototype as a plain object', () => {
    expect(admit(TOP, undefined)).toEqual({ args: {} });
    expect(admit(TOP, Object.assign(Object.create(null), { label: 'x' }))).toEqual({ args: { label: 'x' } });
  });

  it('refuses every name the schema does not list, and says the names it does', () => {
    expect(admit(TOP, { verb: 'select', label: 'x', viewId: 'bar' })).toEqual({
      refused: { why: 'unlisted', at: [], names: ['verb', 'viewId'], takes: ['label', 'intent', 'spec'] },
    });
  });

  it('a name every object inherits is not a listed name', () => {
    for (const name of ['constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(admit(TOP, { [name]: 1 })).toEqual({ refused: { why: 'unlisted', at: [], names: [name], takes: ['label', 'intent', 'spec'] } });
    }
    expect(admit(TOP, JSON.parse('{"__proto__":{"label":"x"}}'))).toMatchObject({ refused: { why: 'unlisted', names: ['__proto__'] } });
  });

  it('a schema that lists `__proto__` gets it as an own value, never as the prototype', () => {
    const schema = closed(JSON.parse('{"__proto__":{"type":"object"}}') as Record<string, unknown>);
    const admitted = admit(schema, JSON.parse('{"__proto__":{"polluted":true}}'));
    if (!('args' in admitted)) throw new Error('refused');
    expect(Object.getPrototypeOf(admitted.args)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(admitted.args, '__proto__')?.value).toEqual({ polluted: true });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('a closed schema with no `properties` takes no argument at all', () => {
    const none = { type: 'object', additionalProperties: false };
    expect(admit(none, {})).toEqual({ args: {} });
    expect(admit(none, { a: 1 })).toEqual({ refused: { why: 'unlisted', at: [], names: ['a'], takes: [] } });
  });
});

describe('what stands in place of the arguments', () => {
  it.each([
    [null, 'null'], [[], 'an array'], ['verb', 'a string'], [7, 'a number'], [true, 'a boolean'], [10n, 'a bigint'],
    [Symbol('s'), 'a symbol'], [() => ({}), 'a function'],
    [new Map([['label', 'x']]), 'an object that is not a plain object'], [new Date(0), 'an object that is not a plain object'],
    [new (class Arguments { label = 'x'; })(), 'an object that is not a plain object'],
    [Object.create({ label: 'x' }), 'an object that is not a plain object'],
  ])('%s is refused as %s', (value, received) => {
    expect(admit(TOP, value)).toEqual({ refused: { why: 'not-plain', at: [], received } });
  });

  it('a plain object of another realm is a plain object; a class instance or a Map of another realm is not', () => {
    const foreign = runInNewContext('JSON.parse(\'{"label":"x"}\')') as object;
    expect(Object.getPrototypeOf(foreign)).not.toBe(Object.prototype);
    const admitted = admit(TOP, foreign);
    expect(admitted).toEqual({ args: { label: 'x' } });
    expect('args' in admitted && Object.getPrototypeOf(admitted.args)).toBe(Object.prototype);
    for (const source of ['new Map([["label", "x"]])', 'new (class Arguments { label = "x"; })()', 'Object.create({ label: "x" })', '[]']) {
      expect(admit(TOP, runInNewContext(source)), source).toMatchObject({ refused: { why: 'not-plain', at: [] } });
    }
  });

  it('a name on a prototype that has no prototype is inherited all the same: not an argument, not read, not handed on', () => {
    const root = Object.assign(Object.create(null) as object, { verb: 'select' });
    const value = Object.assign(Object.create(root) as object, { label: 'x' });
    expect(admit(TOP, value)).toEqual({ args: { label: 'x' } });
  });

  it('never runs a getter: a property that holds no plain value is refused by name', () => {
    let ran = false;
    const value = Object.defineProperty({}, 'label', { get() { ran = true; return 'x'; }, enumerable: true });
    expect(admit(TOP, value)).toEqual({ refused: { why: 'unreadable', at: [], name: 'label' } });
    expect(ran).toBe(false);
  });

  it('an unlisted name is refused before any property is read', () => {
    const value = Object.defineProperty({ verb: 'select' }, 'label', { get: throws, enumerable: true });
    expect(admit(TOP, value)).toMatchObject({ refused: { why: 'unlisted', names: ['verb'] } });
  });

  it('a non-enumerable property and a symbol key are not arguments: not read, not handed on', () => {
    const value = Object.defineProperty({ label: 'x', [Symbol('verb')]: 'select' }, 'verb', { value: 'select', enumerable: false });
    Object.defineProperty(value, 'intent', { get: throws, enumerable: false });
    const admitted = admit(TOP, value);
    expect(admitted).toEqual({ args: { label: 'x' } });
    expect(Reflect.ownKeys((admitted as { args: object }).args)).toEqual(['label']);
  });

  it('a Proxy whose traps throw, and a revoked Proxy, are refused and nothing escapes', () => {
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    for (const value of [proxy, new Proxy({}, { ownKeys: throws }), new Proxy({}, { getPrototypeOf: throws }),
      new Proxy({ label: 'x' }, { getOwnPropertyDescriptor: throws })]) {
      expect(admit(TOP, value)).toEqual({ refused: { why: 'unreadable', at: [] } });
    }
  });

  it('a Proxy that reports a name and then has no such property is refused by that name', () => {
    let asked = 0;
    const value = new Proxy({}, {
      ownKeys: () => ['label'],
      // `Object.keys` asks once to see whether the name is enumerable; the read asks again
      getOwnPropertyDescriptor: () => (asked++ === 0 ? { value: 'x', enumerable: true, configurable: true } : undefined),
    });
    expect(admit(TOP, value)).toEqual({ refused: { why: 'unreadable', at: [], name: 'label' } });
  });

  it('a Proxy that answers honestly is read as its data, and its `get` trap never runs', () => {
    expect(admit(TOP, new Proxy({ label: 'x' }, { get: throws }))).toEqual({ args: { label: 'x' } });
  });
});

describe('a host\'s own answer: every own string key is read (`names: \'own\'`)', () => {
  const hidden = (): Record<string, unknown> => Object.defineProperty({ label: 'x', [Symbol('verb')]: 'select' }, 'intent', { value: 'why', enumerable: false });

  it('a property that is not enumerable is read as the data it is, and handed on as plain data', () => {
    const admitted = admit(TOP, hidden(), 'own');
    expect(admitted).toEqual({ args: { label: 'x', intent: 'why' } });
    expect(Object.keys((admitted as { args: object }).args)).toEqual(['label', 'intent']);
    // the same value as a call's arguments: the hidden name is passed by
    expect(admit(TOP, hidden())).toEqual({ args: { label: 'x' } });
    expect(admit(TOP, hidden(), 'enumerable')).toEqual({ args: { label: 'x' } });
  });

  it('a hidden name the schema does not list is refused, and a hidden getter is refused without being run', () => {
    expect(admit(TOP, Object.defineProperty({ label: 'x' }, 'verb', { value: 'select', enumerable: false }), 'own')).toEqual({
      refused: { why: 'unlisted', at: [], names: ['verb'], takes: ['label', 'intent', 'spec'] },
    });
    expect(admit(TOP, Object.defineProperty({}, 'intent', { get: throws, enumerable: false }), 'own')).toEqual({ refused: { why: 'unreadable', at: [], name: 'intent' } });
  });

  it('reads every depth the same way, and still passes by an inherited name and a symbol key', () => {
    const walk = Object.defineProperty({ derivation: 'ego' }, 'hops', { value: 2, enumerable: false });
    expect(admit(NESTED, { walk }, 'own')).toEqual({ args: { walk: { derivation: 'ego', hops: 2 } } });
    expect(admit(NESTED, { walk })).toEqual({ args: { walk: { derivation: 'ego' } } });
    const inherited = Object.assign(Object.create(Object.assign(Object.create(null), { intent: 'why' })), { label: 'x' }) as unknown;
    expect(admit(TOP, inherited, 'own')).toEqual({ args: { label: 'x' } });
  });

  it('a Proxy is asked for its keys once and for each descriptor once', () => {
    const asked: string[] = [];
    const value = new Proxy({ label: 'x', intent: 'why' }, {
      getPrototypeOf: (held) => { asked.push('getPrototypeOf'); return Reflect.getPrototypeOf(held); },
      ownKeys: (held) => { asked.push('ownKeys'); return Reflect.ownKeys(held); },
      getOwnPropertyDescriptor: (held, name) => { asked.push(`descriptor:${String(name)}`); return Reflect.getOwnPropertyDescriptor(held, name); },
      get: throws, has: throws,
    });
    expect(admit(TOP, value, 'own')).toEqual({ args: { label: 'x', intent: 'why' } });
    expect(asked).toEqual(['getPrototypeOf', 'ownKeys', 'descriptor:label', 'descriptor:intent']);
  });
});

describe('every depth the schema states it', () => {
  it('holds a closed object under a listed name to its own names, and rebuilds it', () => {
    const walk = { derivation: 'ego', hops: 1 };
    const admitted = admit(NESTED, { walk, note: 'n' });
    expect(admitted).toEqual({ args: { walk, note: 'n' } });
    expect((admitted as { args: Record<string, unknown> }).args['walk']).not.toBe(walk);
    expect(admit(NESTED, { walk: { derivation: 'ego', to: 'x', depth: 2 } })).toEqual({
      refused: { why: 'unlisted', at: ['walk'], names: ['to', 'depth'], takes: ['derivation', 'hops'] },
    });
  });

  it('reaches a closed object through an open one, which keeps taking names it does not list', () => {
    expect(admit(NESTED, { outer: { anything: 1, inner: { a: 1 } } })).toEqual({ args: { outer: { anything: 1, inner: { a: 1 } } } });
    expect(admit(NESTED, { outer: { anything: 1, inner: { a: 1, b: 2 } } })).toEqual({
      refused: { why: 'unlisted', at: ['outer', 'inner'], names: ['b'], takes: ['a'] },
    });
    // the open object is read as data too: a getter under a name it does not list is refused by that name
    const outer = Object.defineProperty({}, 'anything', { get: throws, enumerable: true });
    expect(admit(NESTED, { outer })).toEqual({ refused: { why: 'unreadable', at: ['outer'], name: 'anything' } });
  });

  it('reports the top level first, then one place at a time', () => {
    expect(admit(NESTED, { bogus: 1, walk: { to: 'x' } })).toMatchObject({ refused: { at: [], names: ['bogus'] } });
  });

  it('below the top, `null` is no place for a closed object, unless its type lists null', () => {
    expect(admit(NESTED, { walk: null })).toEqual({ refused: { why: 'not-plain', at: ['walk'], received: 'null' } });
    expect(admit(NESTED, { outer: { inner: null } })).toEqual({ refused: { why: 'not-plain', at: ['outer', 'inner'], received: 'null' } });
    // an open node between is no closed object: null there is the tool's own type check
    expect(admit(NESTED, { outer: null })).toEqual({ args: { outer: null } });
    const nullable = closed({ walk: { ...closed({ hops: {} }), type: ['object', 'null'] } });
    expect(admit(nullable, { walk: null })).toEqual({ args: { walk: null } });
    expect(admit(closed({ walk: { ...closed({ hops: {} }), type: 'null' } }), { walk: null })).toEqual({ args: { walk: null } });
  });

  it('below the top, a value that is not an object is left to the tool\'s own type check', () => {
    for (const value of [undefined, 'ego', 3, true, ['ego']]) {
      const admitted = admit(NESTED, { walk: value });
      expect(admitted).toEqual({ args: { walk: value } });
      expect((admitted as { args: Record<string, unknown> }).args['walk']).toBe(value);
    }
  });

  it('below the top, an object that is not a plain object is refused where it stands', () => {
    class Walk { derivation = 'ego'; verb = 'select'; }
    expect(admit(NESTED, { walk: new Walk() })).toEqual({ refused: { why: 'not-plain', at: ['walk'], received: 'an object that is not a plain object' } });
    expect(admit(NESTED, { walk: new Proxy({}, { getPrototypeOf: throws }) })).toEqual({ refused: { why: 'unreadable', at: [] } });
    const walk = Object.defineProperty({}, 'hops', { get: throws, enumerable: true });
    expect(admit(NESTED, { walk })).toEqual({ refused: { why: 'unreadable', at: ['walk'], name: 'hops' } });
  });
});

describe('where "listed" is not one plain answer, the walker does not guess', () => {
  const inner = closed({ a: {} });
  it.each([
    ['no schema', undefined],
    ['a schema that is not an object', 'object'],
    ['an open object', { type: 'object', properties: { a: {} } }],
    ['additionalProperties: true', { type: 'object', properties: { a: {} }, additionalProperties: true }],
    ['additionalProperties as a schema', { type: 'object', properties: { a: {} }, additionalProperties: { type: 'string' } }],
    ['patternProperties beside additionalProperties: false', closed({ a: {} }, { patternProperties: { '^x-': {} } })],
    ['closed objects under oneOf', { type: 'object', oneOf: [inner, closed({ b: {} })] }],
    ['closed objects under anyOf, allOf and not', { anyOf: [inner], allOf: [inner], not: inner }],
    ['a closed object under items', { type: 'object', properties: { list: { type: 'array', items: inner } } }],
  ])('%s: every name is handed on, as plain data', (_title, schema) => {
    expect(walked(schema)).toBeUndefined();
    expect(admit(schema, { a: 1, other: 2, list: [{ a: 1, b: 2 }] })).toEqual({ args: { a: 1, other: 2, list: [{ a: 1, b: 2 }] } });
    expect(admit(schema, null)).toMatchObject({ refused: { why: 'not-plain' } });
  });

  it('`properties` that is not an object lists nothing', () => {
    expect(walked({ additionalProperties: false, properties: ['a'] })).toEqual({ properties: {}, closed: true, nullable: false });
  });
});
