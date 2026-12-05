/**
 * Case                              | Before                          | After
 * Foreign Uint8Array, full or sliced | Revision names it; build refuses | Both builders land exactly the named range
 * Live empty foreign view            | Build refuses                   | Same revision and version as local empty bytes
 * Local Uint8Array or Node Buffer    | Original body                   | Original body
 * Other views or raw buffers         | Unsupported inline bytes        | Same refusal
 * Transferred view at inlineResource | Empty body for a local view     | Refused as unavailable bytes
 */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, contentNameOfBytes } from './index.js';
import { defRevision } from './revision.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { inlineResource, openResource } from '../source/index.js';

const bytesDecl = (at: unknown) => ({ format: 'bytes', via: 'inline', at } as const);
const definition = (at: unknown) => ({ ...makeDashboardDef(), resources: { tile: bytesDecl(at) } });

describe.each([
  ['synchronous', buildDashboard],
  ['asynchronous', buildDashboardAsync],
] as const)('%s inline bytes', (_, build) => {
  it.each([
    ['whole', 'new Uint8Array([7, 8])', [7, 8]],
    ['slice', 'new Uint8Array([90, 7, 8, 91]).subarray(1, 3)', [7, 8]],
    ['empty slice', 'new Uint8Array([90, 91]).subarray(1, 1)', []],
  ] as const)('lands a foreign %s with the same revision, version and bytes as local content', async (_, expression, contents) => {
    const foreign = runInNewContext(expression) as Uint8Array;
    expect(foreign).not.toBeInstanceOf(Uint8Array);
    const local = new Uint8Array(contents);
    const expected = await build(definition(local));
    expect(expected.resources.tile!.version).toBe(contentNameOfBytes('resource', local));
    const def = definition(foreign);
    expect(defRevision(def)).toBe(expected.revision);

    const dashboard = await build(def);
    expect(dashboard.revision).toBe(expected.revision);
    expect(dashboard.resources.tile).toMatchObject({ bytes: contents.length, version: expected.resources.tile!.version });
    const snapshot = dashboard.resource('tile');
    expect(snapshot).toMatchObject({ format: 'bytes', body: local });
    if (snapshot?.format !== 'bytes') throw new Error('expected a byte snapshot');
    expect(snapshot.body.buffer).toBe(foreign.buffer);
    expect(snapshot.body.byteOffset).toBe(foreign.byteOffset);
    expect(snapshot.body.byteLength).toBe(foreign.byteLength);
  });
});

describe('inline byte resource contract', () => {
  it.each([
    ['Uint8Array', new Uint8Array([7, 8])],
    ['Buffer', Buffer.from([7, 8])],
  ] as const)('retains the local %s input view', (_, at) => {
    const landed = inlineResource(bytesDecl(at));
    if ('rejected' in landed) throw new Error(landed.rejected);
    expect(landed.body).toBe(at);
  });

  it.each(['new Uint8ClampedArray([7, 8])', 'new Uint16Array([7, 8])', 'new DataView(new ArrayBuffer(2))', 'new ArrayBuffer(2)'])('keeps the inline refusal for %s', async expression => {
    const decl = bytesDecl(runInNewContext(expression));
    const reason = '`at` must carry a Uint8Array when format is bytes — the definition is frozen once it is named, so pass a corrected definition as a new object';
    expect(inlineResource(decl)).toEqual({ rejected: reason });
    await expect(openResource(decl, 'tile')).rejects.toMatchObject({ reason: 'malformed', message: expect.stringContaining(reason) });
    expect(() => defRevision(definition(decl.at))).toThrow(/a definition holds bytes only as a Uint8Array/);
  });

  it('refuses a transferred view instead of publishing it as an empty body', () => {
    const at = new Uint8Array([7, 8]);
    structuredClone(at.buffer, { transfer: [at.buffer] });
    expect(() => defRevision(definition(at))).toThrow(/bytes are gone/);
    expect(inlineResource(bytesDecl(at))).toEqual({ rejected: '`at` holds a Uint8Array whose bytes are gone — pass a view whose bytes are still available' });
  });
});
