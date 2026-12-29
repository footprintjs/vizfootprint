/**
 * THE KNOWN LIMIT OF THIS FOLDER, pinned as it behaves today.
 *
 * This folder holds a call to the NAMES its tool lists. A value UNDER a listed
 * name is handed on as it was received wherever the schema lists no names for
 * it, and the tool that reads that value can still throw. The first call below
 * makes `call` reject. It is here so the task that makes the doors refuse a
 * bad value and say why finds it: when it lands, that test fails and is
 * rewritten to expect the refusal, as the others were.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { openDoors } from './doors.coverage.helpers.mjs';

const doors = await openDoors();
afterAll(() => { for (const door of doors) door.close?.(); });
const door = (name) => doors.find((entry) => entry.door === name);

describe('a value under a listed name is handed on as received', () => {
  it('known limit: `viz.why` with a getter that throws inside `target` rejects with the getter\'s own error, and nothing is changed', async () => {
    const { call, state } = door('agent port');
    const before = await state();
    const target = { get column() { throw new Error('the caller\'s getter ran'); } };
    await expect(call('viz.why', { target })).rejects.toThrow('the caller\'s getter ran');
    expect(await state()).toBe(before);
  });

  it.each(['agent port', 'MCP server'])('`viz.dispatch` `describe` with `record: {}` is refused in words that a model can read, through the %s', async (name) => {
    const refused = await door(name).call('viz.dispatch', { verb: 'describe', viewId: 'bar', slot: 'caption', record: {} });
    expect(refused).toMatchObject({ ok: false, gap: { op: 'describe', detail: expect.stringContaining('author') } });
  });
});
