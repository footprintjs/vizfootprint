/**
 * The walker reads `properties` only. This test reads every schema every door
 * serves, finds each place that states `additionalProperties: false`, and
 * fails when one is in a place the walker does not reach and that is not
 * named below with the check that holds it instead. So a schema cannot start
 * making a promise at a depth nothing keeps.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { walked } from './admit.js';
import { openDoors, toolOf } from './doors.coverage.helpers.mjs';

const doors = await openDoors();
afterAll(() => { for (const door of doors) door.close?.(); });

/** Closed objects the walker does not reach, and what holds a caller to them instead. */
const HELD_ELSEWHERE = {
  'walk selection reader · selection_value · oneOf/0': 'parseWalkRequest: exactly two own names, and both must be the pair of one branch',
  'walk selection reader · selection_value · oneOf/1': 'parseWalkRequest: exactly two own names, and both must be the pair of one branch',
};

/** Every place in a schema that states `additionalProperties: false`, whatever keyword leads to it. */
function statedClosed(schema, path = []) {
  if (schema === null || typeof schema !== 'object') return [];
  const here = !Array.isArray(schema) && schema.additionalProperties === false ? [path.join('/')] : [];
  return [...here, ...Object.entries(schema).flatMap(([key, value]) => statedClosed(value, [...path, key]))];
}

/** Every closed place the walker holds a caller to. */
function heldClosed(schema, path = []) {
  const node = walked(schema);
  if (!node) return [];
  return [...(node.closed ? [path.join('/')] : []),
    ...Object.entries(node.properties).flatMap(([name, below]) => heldClosed(below, [...path, 'properties', name]))];
}

describe.each(doors)('$door', (door) => {
  it.each(door.tools.map((tool) => ({ tool, name: tool.name })))('$name: every closed object its schema states is held', ({ tool }) => {
    const held = heldClosed(tool.inputSchema);
    const elsewhere = statedClosed(tool.inputSchema).filter((place) => !held.includes(place));
    expect(elsewhere.filter((place) => !(`${door.door} · ${toolOf(tool.name)} · ${place}` in HELD_ELSEWHERE))).toEqual([]);
    expect(statedClosed(tool.inputSchema).length).toBeGreaterThan(0);
  });
});

it('every exception named above is still a real place', () => {
  const real = doors.flatMap((door) => door.tools.flatMap((tool) => statedClosed(tool.inputSchema).map((place) => `${door.door} · ${toolOf(tool.name)} · ${place}`)));
  for (const place of Object.keys(HELD_ELSEWHERE)) expect(real).toContain(place);
});

it('every tool of the agent port is closed at its top level, so its arguments are held', () => {
  const agentPort = doors.filter((door) => door.port);
  expect(agentPort.length).toBeGreaterThan(0);
  for (const door of agentPort) for (const tool of door.tools) expect(walked(tool.inputSchema)?.closed, tool.name).toBe(true);
});
