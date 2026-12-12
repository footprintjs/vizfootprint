import { afterAll, beforeAll, expect, it } from 'vitest';
import { institutions } from '../geo/institutions.mjs';
import { records } from '../geo/records.mjs';
import { openDirectory } from './directory.mjs';

const totals = {
  Dubai: 51, 'Abu Dhabi': 22, Sharjah: 11, 'Ras Al Khaimah': 4,
  Ajman: 3, 'Umm Al Quwain': 1, Fujairah: 1, 'Not specified': 3,
};
const entries = Object.entries(institutions);
let sql, memory;
beforeAll(async () => {
  sql = await openDirectory();
  memory = await openDirectory('memory');
});
afterAll(async () => {
  await Promise.all([sql?.close(), memory?.close()]);
});

it('uses the actual requested engines and returns the full directory in published order', async () => {
  expect(sql.engine).toBe('wasm');
  expect(memory.engine).toBe('memory');
  const expected = entries.flatMap(([area, names]) => names.map(name => ({ name, area })));
  const all = await sql.list();
  expect(all).toHaveLength(96);
  expect(all).toStrictEqual(expected);
  expect(await memory.list()).toStrictEqual(all);
  expect(Object.fromEntries(Object.entries(Object.groupBy(all, row => row.area))
    .map(([area, group]) => [area, group.length]))).toEqual(totals);
  expect(all.filter(row => row.area !== 'Not specified')).toHaveLength(93);
});

it.each(entries)('filters %s in both engines and preserves exact names, punctuation and order', async (area, names) => {
  const expected = names.map(name => ({ name, area }));
  const [wasmRows, memoryRows] = await Promise.all([sql.list(area), memory.list(area)]);
  expect(wasmRows).toHaveLength(totals[area]);
  expect(wasmRows).toStrictEqual(expected);
  expect(memoryRows).toStrictEqual(expected);
});

it('matches every popup record to the independent list and preserves nullable text on both engines', async () => {
  const listed = entries.flatMap(([area, names]) => names.map(name => ({ name, area })));
  expect(records).toHaveLength(96);
  expect(new Set(records.map(record => record.name)).size).toBe(96);
  const ordered = listed.map(({ name, area }) => records.find(row => row.name === name && row.area === area));
  expect(ordered).not.toContain(undefined);
  const [wasmRows, memoryRows] = await Promise.all([sql.details(), memory.details()]);
  expect(wasmRows).toStrictEqual(ordered);
  expect(memoryRows).toStrictEqual(ordered);
  for (const [field, missing] of Object.entries({ region: 95, arabic: 7, address: 7, branches: 86 })) {
    expect(wasmRows.filter(row => row[field] === null)).toHaveLength(missing);
  }
  expect(wasmRows.find(row => row.region !== null)).toEqual({
    name: 'United Arab Emirates University', area: 'Abu Dhabi', region: 'Al Ain',
    arabic: 'جامعة الإمارات العربية المتحدة',
    address: "Sheik Khalifa Bin Zayed St - 'Asharij - Shiebat Al Oud - Abu Dhabi", branches: null,
  });
});

it('keeps simultaneous detail and list filters isolated, including listings with no popup fields', async () => {
  for (const directory of [sql, memory]) {
    const [filtered, dubai] = await Promise.all([
      Promise.all(entries.map(([area]) => directory.details(area))),
      directory.list('Dubai'),
    ]);
    expect(filtered.flat()).toStrictEqual(await directory.details());
    for (const [i, [area, names]] of entries.entries()) {
      expect(filtered[i]).toHaveLength(totals[area]);
      expect(filtered[i].map(row => row.name)).toEqual(names);
      expect(filtered[i].every(row => row.area === area)).toBe(true);
    }
    expect(dubai).toStrictEqual(institutions.Dubai.map(name => ({ name, area: 'Dubai' })));
    expect(filtered.at(-1)).toStrictEqual(institutions['Not specified'].map(name => ({
      name, area: 'Not specified', region: null, arabic: null, address: null, branches: null,
    })));
    filtered[0][0].address = 'Caller changed the previous result';
    expect((await directory.details('Dubai'))[0].address).not.toBe(filtered[0][0].address);
  }
});

it('isolates concurrent lookups, including a name containing Dubai outside that filter', async () => {
  const [unlocated, dubai, all, sharjah] = await Promise.all([
    sql.list('Not specified'), sql.list('Dubai'), sql.list(), sql.list('Sharjah'),
  ]);
  expect(unlocated.map(row => row.name)).toEqual([
    'Batterjee Medical College - Dubai', 'Hamdan Bin Zayed College', 'Russian University',
  ]);
  expect(dubai.map(row => row.name)).not.toContain(unlocated[0].name);
  expect([dubai.length, all.length, sharjah.length]).toEqual([51, 96, 11]);
  unlocated[0].name = 'Edited response';
  expect((await sql.list('Not specified'))[0].name).toBe('Batterjee Medical College - Dubai');
});

it('refuses unknown, abbreviated and empty filters instead of widening to all areas', async () => {
  for (const area of [null, '', ' ', 'Other', 'RAK', 'Unlisted', 'constructor', ['Dubai']]) {
    for (const directory of [sql, memory]) {
      await expect(directory.list(area)).rejects.toThrow(RangeError);
      await expect(directory.details(area)).rejects.toThrow(RangeError);
    }
  }
  await expect(openDirectory('server')).rejects.toThrow(RangeError);
});

it.each(['wasm', 'memory'])('closes %s idempotently and refuses late reads', async engine => {
  const directory = await openDirectory(engine);
  const pending = directory.list();
  const closed = directory.close();
  await expect(pending).rejects.toThrow('closed');
  await closed;
  await directory.close();
  await expect(directory.list()).rejects.toThrow('closed');
  await expect(directory.details()).rejects.toThrow('closed');
});
