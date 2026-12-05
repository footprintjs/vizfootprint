/**
 * Case                         | Before                         | After
 * Table text from either build | Size and string check          | Full inline name of the original text
 * Structured rows               | Key order affects the name     | Canonical values, preserving row order
 * Text and binary resources     | Two checks for Unicode text    | One resource name over the same bytes
 * Foreign byte slice            | Old name over the visible view | Resource name over precisely that view
 * Conditional read              | Matches the 3.x name           | Only the matching current name is unchanged
 * 3.x recording                 | Old inline versions compared   | Stamps replay and comparisons are not judged
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, inlineVersion } from '../def/index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { compareSourceVersions, inlineSource, openResource } from './index.js';

function expected(kind: 'inline' | 'resource', body: string | Uint8Array): string {
  const hex = createHash('sha256').update('vizfootprint:' + kind + '\0').update(body).digest('hex');
  return kind + '-sha256:' + hex;
}

describe('inline content names through the source and definition entries', () => {
  const csv = 'name\n雪🌊';
  const json = '[{"name":"雪🌊"}]';
  const rows = [{ name: '雪🌊' }];

  it.each([
    ['csv', csv, csv], ['json', json, json], ['json', ' ' + json, ' ' + json],
    ['json', { rows }, '{"rows":' + json + '}'], ['rows', rows, json],
  ] as const)('both builders stamp the %s payload presented to them', async (format, at, text) => {
    const wanted = expected('inline', text);
    expect(inlineVersion(at)).toBe(wanted);
    const source = { format, via: 'inline' as const, at };
    for (const options of [{}, { columns: { name: { role: 'dimension' as const } } }]) {
      const def = { ...makeDashboardDef(), data: { data: { source, ...options } } };
      expect(buildDashboard(def).sources.data).toMatchObject({ version: wanted, rows: 1 });
      expect((await buildDashboardAsync(def)).sources.data).toMatchObject({ version: wanted, rows: 1 });
    }
  });

  it('names typed cell values canonically and respects the order of rows', () => {
    const a = { b: 2, a: 1 };
    expect(inlineVersion([a])).toBe(expected('inline', '[{"a":1,"b":2}]'));
    expect(inlineVersion([a])).toBe(inlineVersion([{ a: 1, b: 2 }]));
    expect(inlineVersion([a, { b: 3 }])).not.toBe(inlineVersion([{ b: 3 }, a]));
    for (const [n, text] of [[null, 'null'], [NaN, 'NaN'], ['NaN', '"NaN"'], [Infinity, 'Infinity'], [-Infinity, '-Infinity']] as const) {
      expect(inlineVersion([{ n }])).toBe(expected('inline', '[{"n":' + text + '}]'));
    }
  });

  it.each(['', csv])('resources name text and its UTF-8 bytes under the resource kind', async body => {
    const wanted = expected('resource', body);
    for (const decl of [{ format: 'text', at: body }, { format: 'bytes', at: new TextEncoder().encode(body) }] as const) {
      const handle = await openResource({ ...decl, via: 'inline' }, 'doc');
      expect(await handle.snapshot({ sinceVersion: 'inline:0-811c9dc5' })).toMatchObject({ version: wanted, body: decl.at });
      expect(await handle.snapshot({ sinceVersion: wanted })).toEqual({ unchanged: true, version: wanted });
      await handle.close();
    }
    expect(inlineVersion(body)).toBe(expected('inline', body));
    expect(inlineVersion(body)).not.toBe(wanted);
  });

  it('checks the complete table name before returning unchanged', async () => {
    const wanted = expected('inline', csv);
    const handle = await inlineSource.open({ format: 'csv', via: 'inline', at: csv }, { table: 'data' });
    expect(await handle.snapshot({ sinceVersion: 'inline:8-f7a93e78' })).toMatchObject({ version: wanted, rows });
    expect(await handle.snapshot({ sinceVersion: wanted })).toEqual({ unchanged: true, version: wanted });
    await handle.close();
  });

  it('recognizes only complete legacy stamps when comparing recorded versions', () => {
    const current = expected('resource', csv);
    for (const legacy of ['inline:0-811c9dc5', 'inline:12-f7a93e78']) {
      expect(compareSourceVersions(legacy, legacy)).toBe('not-judged');
      expect(compareSourceVersions(legacy, current)).toBe('not-judged');
      expect(compareSourceVersions(current, legacy)).toBe('not-judged');
    }
    for (const opaque of ['inline:01-811c9dc5', 'etag:"inline:12-f7a93e78"', 'inline:0-811c9dc5\n', 'inline:1-short', current]) {
      expect(compareSourceVersions(opaque, opaque)).toBe('same');
    }
  });
});
