/**
 * Every route is handed the ADMITTED COPY of a call's arguments, never the
 * caller's own object.
 *
 * The copy is a new plain object holding the own enumerable data the caller's
 * object showed when it was read. So an object that would answer a tool
 * differently from that data must make no difference at all: the call must
 * behave exactly as a call with the plain copy of its own data.
 *
 * GENERATED over every menu. Two sets of the same doors are opened. For every
 * tool of every door that takes an object, and for every call below, one set
 * gets the plain copy and the other gets the shaped object; the two answers
 * and the two session states must be equal (times and random ids aside). The
 * tools are read from each door's `tools()`, so a route added to a menu is
 * covered the day it is served.
 *
 * | the caller's object                                         | its own data                 |
 * |-------------------------------------------------------------|------------------------------|
 * | a Proxy whose `get` trap throws                             | everything it holds          |
 * | a Proxy whose `get` trap answers something else every read  | everything it holds          |
 * | a Proxy that hides a listed name from `ownKeys` and serves it from `get` | everything but that name |
 * | a listed name held as a non-enumerable property             | everything but that name     |
 *
 * The last row is left out for a tool that keeps its own older check (an
 * `ownWords` call in the doors table): those checks count a non-enumerable
 * property as sent, which `README.md` names as a decision still to take.
 *
 * NOT here: an object whose `getOwnPropertyDescriptor` trap changes its answer
 * between two reads. A port with `acts` or `pathEventPaging` reads the
 * arguments twice (its older page check, then admission), so such an object
 * can show each a different listed value. `README.md` says so.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { listed, openDoors, sample } from './doors.coverage.helpers.mjs';

const [plainDoors, shapedDoors] = [await openDoors(), await openDoors()];
afterAll(() => { for (const door of [...plainDoors, ...shapedDoors]) door.close?.(); });

/** Times and random ids differ between two sessions that are otherwise the same. */
const VARIES = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const same = (value) => String(typeof value === 'string' ? value : JSON.stringify(value)).replace(VARIES, '<varies>');

const throws = () => { throw new Error('the `get` trap ran'); };
const without = (data, name) => Object.fromEntries(Object.entries(data).filter(([key]) => key !== name));

/** Each shape: the object the caller sends, and the plain copy of its own data. `hidden` is the name and value it may hide. */
const SHAPES = [
  { shape: 'a Proxy whose `get` trap throws', make: (data) => ({ sent: new Proxy({ ...data }, { get: throws }), own: data }) },
  { shape: 'a Proxy whose `get` trap answers something else on every read', make: (data) => {
    let reads = 0;
    return { sent: new Proxy({ ...data }, { get: () => `not the data, read ${++reads}` }), own: data };
  } },
  { shape: 'a Proxy that hides a listed name from `ownKeys` and serves it from `get`', hides: true, make: (data, [name, value]) => ({
    sent: new Proxy(without(data, name), { get: (target, key, receiver) => (key === name ? value : Reflect.get(target, key, receiver)) }),
    own: without(data, name),
  }) },
  { shape: 'a listed name held as a non-enumerable property', hides: true, admittedOnly: true, make: (data, [name, value]) => ({
    sent: Object.defineProperty(without(data, name), name, { value, enumerable: false }),
    own: without(data, name),
  }) },
];

const objectDoors = plainDoors.map((plain, index) => ({ door: plain.door, plain, shaped: shapedDoors[index] })).filter(({ plain }) => !plain.wire && !plain.json);

it('opens the same doors twice, and at least the agent port, point approval and the browser tools take an object', () => {
  expect(shapedDoors.map((door) => door.door)).toEqual(plainDoors.map((door) => door.door));
  expect(objectDoors.map(({ door }) => door)).toEqual(expect.arrayContaining(['agent port', 'point approval port', 'browser tools']));
  for (const { plain, shaped } of objectDoors) expect(shaped.tools.map((tool) => tool.name)).toEqual(plain.tools.map((tool) => tool.name));
});

describe.each(objectDoors)('$door', ({ plain, shaped }) => {
  describe.each(plain.tools.map((tool) => ({ tool, name: tool.name })))('$name', ({ tool }) => {
    const callsOf = (door) => door.calls.filter((call) => call.name === tool.name);
    const ownWords = callsOf(plain).some((call) => call.ownWords);
    const all = Object.fromEntries(listed(tool).map((name) => [name, sample(tool.inputSchema.properties[name])]));
    /** The table's calls (each set its own: they can carry an id of their own session), every listed name at once, and no argument. */
    const cases = (door) => [...callsOf(door), { args: all }, { args: {} }];

    it.each(SHAPES.filter((entry) => !(entry.admittedOnly && ownWords)))('$shape: the call behaves as the plain copy of its own data', async ({ make, hides }) => {
      const forPlain = cases(plain);
      const forShaped = cases(shaped);
      let compared = 0;
      for (const [index, call] of forShaped.entries()) {
        // the name to hide: the call's first, or the tool's first listed name with a value of its kind
        const hidden = Object.entries(call.args)[0] ?? Object.entries(all)[0];
        if (hides && hidden === undefined) continue;
        const expected = await plain.call(tool.name, make(forPlain[index].args, hides ? [hidden[0], Object.entries(forPlain[index].args)[0]?.[1] ?? hidden[1]] : []).own, forPlain[index].context);
        const { sent } = make(call.args, hidden);
        const answered = await shaped.call(tool.name, sent, call.context);
        expect(same(answered), `${tool.name} ${same(call.args)}`).toBe(same(expected));
        expect(same(await shaped.state()), `${tool.name} ${same(call.args)}`).toBe(same(await plain.state()));
        compared += 1;
      }
      expect(compared > 0 || (hides && listed(tool).length === 0)).toBe(true);
    });
  });
});
