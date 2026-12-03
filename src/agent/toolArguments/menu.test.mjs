/**
 * GENERATED over every menu: for every tool that every door serves,
 *
 *   (a) a call that carries listed arguments only is not refused for its arguments;
 *   (b) the same call with one unlisted argument is refused and changes nothing;
 *   (c) a refusal that says which names the tool takes says exactly the names
 *       its served schema lists;
 *   (d) no value a caller can hand over makes the door throw.
 *
 * The tools are read from each door's own `tools()`, so a tool added to a menu
 * is covered the day it is served. The doors themselves are listed in
 * `doors.coverage.helpers.mjs`.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { admit } from './admit.js';
import { openDoors, refused, UNLISTED } from './doors.coverage.helpers.mjs';

const EXTRA = 'notAnArgumentOfAnyTool';
/** Every refusal the agent port's admission writes ends with this sentence, and nothing else the port says does. */
const ADMISSION = 'The call was refused and nothing was changed.';

const doors = await openDoors();
afterAll(() => { for (const door of doors) door.close?.(); });

const listed = (tool) => Object.keys(tool.inputSchema.properties ?? {});
const send = (door, args) => (door.json ? JSON.stringify(args) : args);

/** A value of the kind a listed property asks for. Admission reads names only, so any value would do. */
function sample(schema) {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  return { string: 'x', integer: 1, number: 1, boolean: true, array: [], object: {} }[type] ?? 'x';
}

/** Is this the agent port's refusal of an unlisted argument? Then it must name `name` and the schema's own list. */
function expectUnlistedSentence(result, tool, name) {
  expect(result).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
  expect(Object.keys(result)).toEqual(['ok', 'reason', 'detail']);
  const said = UNLISTED.exec(result.detail);
  expect(said, result.detail).not.toBeNull();
  expect(said[1]).toBe(tool.name);
  expect(said[2]).toBe(JSON.stringify(name));
  expect(said[5] === undefined ? [] : said[5].split(', ')).toEqual(listed(tool));
}

describe.each(doors)('$door', (door) => {
  it('serves at least one tool, and each call in the table names a tool on this menu', () => {
    expect(door.tools.length).toBeGreaterThan(0);
    const names = door.tools.map((tool) => tool.name);
    for (const call of door.calls) expect(names).toContain(call.name);
  });

  describe.each(door.tools.map((tool) => ({ tool, name: tool.name })))('$name', ({ tool }) => {
    const calls = door.calls.filter((call) => call.name === tool.name);
    const ownWords = calls.some((call) => call.ownWords);

    it('(b) one unlisted argument alone is refused, and nothing is changed', async () => {
      const before = await door.state();
      const result = await door.call(tool.name, send(door, { [EXTRA]: 1 }));
      expect(refused(result), JSON.stringify(result)).toBe(true);
      // A tool with no call in the table is a tool nobody listed as refusing in its own words:
      // it must refuse in the agent port's sentence. If it does not, add its call to the table.
      if (!ownWords) expectUnlistedSentence(result, tool, EXTRA);
      expect(await door.state()).toBe(before);
    });

    it.each(calls)('(a)(b)(c) $args: with one unlisted argument it is refused and nothing is changed; without it, it is served', async (call) => {
      const before = await door.state();
      const result = await door.call(tool.name, send(door, { ...call.args, [EXTRA]: 1 }), call.context);
      if (call.ownWords) expect(refused(result), JSON.stringify(result)).toBe(true);
      else expectUnlistedSentence(result, tool, EXTRA);
      expect(await door.state()).toBe(before);

      const served = await door.call(tool.name, send(door, call.args), call.context);
      expect(refused(served), JSON.stringify(served)).toBe(false);
    });

    it('(a) no listed argument, alone or with all the others, is refused as unlisted, and the tool is handed arguments equal to the ones sent', async () => {
      const all = Object.fromEntries(listed(tool).map((name) => [name, sample(tool.inputSchema.properties[name])]));
      for (const args of [all, ...listed(tool).map((name) => ({ [name]: all[name] })), ...calls.map((call) => call.args)]) {
        // what the tool is handed is what was sent, name for name and in the same order: the tool behaves as it did before
        const admitted = admit(tool.inputSchema, args);
        expect(admitted).toEqual({ args });
        expect(Object.keys(admitted.args)).toEqual(Object.keys(args));
        const result = await door.call(tool.name, send(door, args));
        expect(String(result?.detail), JSON.stringify(args)).not.toContain(ADMISSION);
      }
    });

    it('(d) a hostile value in place of the arguments is refused in words: the door does not throw, and nothing is changed', async () => {
      const first = listed(tool)[0];
      class Arguments { constructor() { this[first ?? 'label'] = 'x'; } }
      const throws = () => { throw new Error('the caller\'s code ran'); };
      const hostile = door.wire
        // Over a wire only JSON arrives, and the protocol layer turns away arguments that are not an object.
        // It also drops an own `__proto__` key before this library sees the call, so that key is not sent here.
        ? [{ constructor: 1 }, { toString: 'x' }, { [EXTRA]: 'x'.repeat(5000) }]
        : door.json
          ? [null, 7, {}, [], { limit: 1 }, 'not json', 'null', '[]', '"x"', '7', '{"constructor":1}',
            '{"__proto__":{"verb":"select"}}', JSON.stringify({ [EXTRA]: 'x'.repeat(5000) })]
          : [null, [], 'verb', 7, true, 10n, Symbol('arguments'), () => ({}), new Map([['label', 'x']]), new Date(0), new Arguments(),
            Object.create({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party' }),
            { constructor: 1 }, { toString: 'x' }, JSON.parse('{"__proto__":{"verb":"select"}}'),
            Object.defineProperty({}, first ?? EXTRA, { get: throws, enumerable: true }),
            new Proxy({}, { ownKeys: throws, getPrototypeOf: throws, getOwnPropertyDescriptor: throws, get: throws, has: throws }),
            (() => { const { proxy, revoke } = Proxy.revocable({}, {}); revoke(); return proxy; })()];
      for (const value of hostile) {
        const before = await door.state();
        const result = await door.call(tool.name, value);
        expect(refused(result), `${typeof value} ${JSON.stringify(result)}`).toBe(true);
        expect(await door.state()).toBe(before);
      }
    });
  });
});
