/**
 * While a resource is awaited  | Before                         | After
 * Visible edit before landing  | New body under the first name  | Build refused
 * Visible edit after landing   | Body changes under its version | Build refused
 * Outside the slice / no edit  | Original bytes and version     | Same public result
 */
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import type { ResourceDecl, SourceAdapter } from '../source/index.js';
import { buildDashboard, buildDashboardAsync } from './index.js';
import { defRevision } from './revision.js';

function begin(at: Uint8Array, order: 'before' | 'after', readAt = () => at) {
  let start!: () => void;
  let resume!: () => void;
  const started = new Promise<void>(resolve => { start = resolve; });
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const tile = { format: 'bytes', via: 'inline', get at() { return readAt(); } } as const;
  const caption = { format: 'text', via: 'http', at: 'https://example.invalid/caption' } as const;
  const resources: Record<string, ResourceDecl> = order === 'before' ? { caption, tile } : { tile, caption };
  const def = { meta: { other: Uint8Array.of(9) }, data: { input: { rows: [{ n: 1 }] } }, actors: {}, resources };
  const adapter: SourceAdapter = {
    via: 'http',
    async open() { throw new Error('unexpected table read'); },
    async openResource() {
      start();
      await gate;
      return {
        capabilities: { live: false, pushdown: false },
        async snapshot() { return { format: 'text', body: 'caption', version: 'v1', retrievedAt: '2026-01-01T00:00:00Z' }; },
        async close() {},
      };
    },
  };
  return { revision: defRevision(def), build: buildDashboardAsync(def, { sources: [adapter] }), started, resume };
}

const foreignSlice = () => runInNewContext('new Uint8Array([5, 7, 8, 6]).subarray(1, 3)') as Uint8Array;
const refused = /resources\["tile"\].*bytes changed or became unavailable during the build/;

it.each(['before', 'after'] as const)('refuses a visible edit while waiting %s the inline resource', async order => {
  for (const at of [foreignSlice(), Uint8Array.of(7, 8), Buffer.from([7, 8])]) {
    const run = begin(at, order);
    await run.started;
    at[1] = 9;
    run.resume();
    await expect(run.build).rejects.toThrow(refused);
  }
});

it.each(['unchanged', 'outside'])('lands the named slice and version when the input is %s', async edit => {
  const at = foreignSlice();
  const expected = buildDashboard({ data: { input: { rows: [{ n: 1 }] } }, actors: {}, resources: { tile: { format: 'bytes', via: 'inline', at: Uint8Array.of(7, 8) } } });
  const run = begin(at, 'before');
  await run.started;
  if (edit === 'outside') new Uint8Array(at.buffer)[0] = 90;
  run.resume();
  const result = await run.build;
  expect(result.revision).toBe(run.revision);
  expect(result.resources.tile!.version).toBe(expected.resources.tile!.version);
  expect(result.resource('tile')).toMatchObject({ format: 'bytes', body: Uint8Array.of(7, 8) });
});

it('refuses transfer after an empty inline view has landed', async () => {
  const at = new Uint8Array(0);
  const run = begin(at, 'after');
  await run.started;
  structuredClone(at.buffer, { transfer: [at.buffer] });
  run.resume();
  await expect(run.build).rejects.toThrow(refused);
});

it.each(['declaration', 'landed body'])('checks the %s when its view changes independently', async target => {
  const original = foreignSlice();
  let current = original;
  const run = begin(original, 'after', () => current);
  await run.started;
  current = Uint8Array.from(original);
  if (target === 'declaration') current[1] = 9;
  else original[1] = 9;
  run.resume();
  await expect(run.build).rejects.toThrow(refused);
});

it('checks the version stamped at landing even if the bytes change back', async () => {
  const at = foreignSlice();
  let current = at;
  const tile = { format: 'bytes', via: 'inline', get at() { return current; } } as const;
  const caption = { format: 'text', via: 'http', at: 'https://example.invalid/caption' } as const;
  const def = { data: { input: { rows: [{ n: 1 }] } }, actors: {}, resources: { first: caption, tile, last: caption } };
  const sources: SourceAdapter[] = [{
    via: 'http',
    async open() { throw new Error('unexpected table read'); },
    async openResource(_, { resource }) {
      if (resource === 'first') current[1] = 9;
      else { current[1] = 8; current = Uint8Array.of(7, 8); }
      return {
        capabilities: { live: false, pushdown: false },
        async snapshot() { return { format: 'text', body: 'caption', version: 'v1', retrievedAt: '2026-01-01T00:00:00Z' }; },
        async close() {},
      };
    },
  }];
  await expect(buildDashboardAsync(def, { sources })).rejects.toThrow(refused);
});

it('refuses an inline byte range omitted by the declaration’s serialized form', async () => {
  const tile = { format: 'bytes', via: 'inline', at: Uint8Array.of(7, 8) } as const;
  Object.defineProperty(tile, 'toJSON', { value: () => ({ format: 'bytes', via: 'inline' }) });
  await expect(buildDashboardAsync({ data: { input: { rows: [] } }, actors: {}, resources: { tile } }))
    .rejects.toThrow(/resources\["tile"\].*revision did not name the inline bytes/);
});
