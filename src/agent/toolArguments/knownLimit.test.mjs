/**
 * THE KNOWN LIMIT OF THIS FOLDER, pinned as it behaves today.
 *
 * This folder holds a call to the NAMES its tool lists. A value UNDER a listed
 * name is handed on as it was received wherever the schema lists no names for
 * it, and the tool that reads that value can still throw. The two calls below
 * make `call` reject. They are here so the task that makes the doors refuse a
 * bad value and say why finds them: when it lands, these tests fail and are
 * rewritten to expect the refusal.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { openDoors } from './doors.coverage.helpers.mjs';

const doors = await openDoors();
afterAll(() => { for (const door of doors) door.close?.(); });
const door = (name) => doors.find((entry) => entry.door === name);

describe('known limit: a value under a listed name is handed on as received, and its tool can still throw', () => {
  it('known limit: `viz.why` with a getter that throws inside `target` rejects with the getter\'s own error, and nothing is changed', async () => {
    const { call, state } = door('agent port');
    const before = await state();
    const target = { get column() { throw new Error('the caller\'s getter ran'); } };
    await expect(call('viz.why', { target })).rejects.toThrow('the caller\'s getter ran');
    expect(await state()).toBe(before);
  });

  it('known limit: `viz.dispatch` `describe` with `record: {}` (plain JSON, the same on main) rejects with a TypeError, and nothing is changed', async () => {
    const { call, state } = door('agent port');
    const before = await state();
    await expect(call('viz.dispatch', { verb: 'describe', viewId: 'bar', slot: 'caption', record: {} })).rejects.toThrow(TypeError);
    expect(await state()).toBe(before);
  });

  it('known limit: over MCP the same `describe` comes back as an error text, not as a refusal the model can read as JSON', async () => {
    const { call, state } = door('MCP server');
    const before = await state();
    await expect(call('viz.dispatch', { verb: 'describe', viewId: 'bar', slot: 'caption', record: {} })).rejects.toThrow(SyntaxError);
    expect(await state()).toBe(before);
  });
});
