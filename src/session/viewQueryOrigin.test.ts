import { expect, it } from 'vitest';
import { observeFacetQuery, sameFacetQueryOwner, settleViewQuery } from './viewQueryOrigin.js';
import type { ViewQuery, ViewQueryResult } from './types.js';

type Page = Extract<ViewQueryResult, { ok: true }>;
const request = { table: 't', viewId: null, limit: 10, columns: ['group'] };
function page(): Page {
  return {
    ok: true,
    rows: [{ group: 'A' }],
    rowIds: ['a'],
    columns: ['group'],
    cursor: 'cursor',
    version: 'version',
    positional: true,
    clauses: [],
    count: 1,
    start: 0,
  };
}
const owner = {};
const observe = (window: ViewQueryResult, edit?: (page: ViewQueryResult) => void) =>
  observeFacetQuery(request, 'group', async (q) => {
    const answer = await settleViewQuery(owner, q, Promise.resolve(window));
    edit?.(answer);
    return answer;
  });

it('leaves ordinary reads untouched and retires each issued request after the port returns', async () => {
  const reading = Promise.resolve(page());
  expect(settleViewQuery(owner, request, reading)).toBe(reading);
  let issued!: ViewQuery;
  const read = await observeFacetQuery(request, 'group', async (q) => {
    issued = q;
    expect(Object.isFrozen(q)).toBe(true);
    expect(Object.isFrozen(q.columns)).toBe(true);
    return settleViewQuery(owner, q, reading);
  });
  expect(sameFacetQueryOwner(read, await observe(page()))).toBe(true);
  expect(settleViewQuery(owner, issued, reading)).toBe(reading);
});

it('attests complete empty reads and keeps refusals, unknown groups and uncopyable values observable', async () => {
  const positive = await observe(page());
  const empty = await observe({ ...page(), count: 0, columns: [], rows: [], rowIds: [] });
  expect(sameFacetQueryOwner(positive, empty)).toBe(true);
  const unknown = await observe({ ...page(), rows: [{ group: null }] });
  expect(unknown.window.ok && unknown.window.rows).toEqual([{ group: null }]);
  for (const w of [
    { ok: false, reason: 'unknown-table', rejected: 'Unavailable' } as const,
    { ...page(), count: 2 },
    { ...page(), columns: ['other'] },
    { ...page(), rows: [{ group: 'A', extra: () => null }] },
  ]) {
    const read = await observe(w);
    expect(read.window).toBe(w);
    expect(sameFacetQueryOwner(positive, read)).toBe(false);
  }
});

it('compares the delivered cursor, version, length, row identity and groups before claiming the same source', async () => {
  const positive = await observe(page());
  for (const changed of [
    { cursor: 'later' },
    { version: 'later' },
    { start: 1 },
    { count: 0, rowIds: [], rows: [] },
    { rowIds: ['b'] },
    { rows: [{ group: 'B' }] },
  ]) {
    const read = await observe(page(), (w) => Object.assign(w, changed));
    expect(read.window).toMatchObject(changed);
    expect(sameFacetQueryOwner(positive, read)).toBe(false);
  }
});
