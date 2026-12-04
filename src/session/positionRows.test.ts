/**
 * THE ONE RULE, table-driven: a commit's data stamp and extent against the
 * table now. Every reader at a position asks it (`./positionRows.ts`).
 */
import { describe, expect, it } from 'vitest';
import { rowsAt, type PositionRows, type TableData } from './positionRows.js';

type Stamp = { readonly data?: Readonly<Record<string, string>>; readonly extents?: Readonly<Record<string, number>> };
const CASES: readonly (readonly [string, Stamp, TableData, PositionRows])[] = [
  ['no version on either side (inline rows)', {}, { growing: false }, {}],
  ['the same version', { data: { t: 'v1' } }, { version: 'v1', growing: false }, {}],
  ['the same version, an extent stamped', { data: { t: 'v1' }, extents: { t: 4 } }, { version: 'v1', growing: true }, { extent: 4 }],
  ['a growing source that read more since, the extent stamped', { data: { t: 'v1' }, extents: { t: 4 } }, { version: 'v2', growing: true }, { extent: 4 }],
  ['an extent stamped, but the source does not grow now (a growing log replayed over a plain source): its rows are not an append, so another version is replaced', { data: { t: 'v1' }, extents: { t: 4 } }, { version: 'v2', growing: false }, { reason: 'data-replaced' }],
  ['a growing source, no extent stamped', { data: { t: 'v1' } }, { version: 'v2', growing: true }, { reason: 'data-replaced' }],
  ['equal 3.x names', { data: { t: 'hash:abcdef12' } }, { version: 'hash:abcdef12', growing: false }, { reason: 'version-incomparable' }],
  ['a growing extent cannot qualify a 3.x name', { data: { t: 'hash:12345678' }, extents: { t: 3 } }, { version: 'etag:"now"', growing: true }, { reason: 'version-incomparable' }],
  ['a 3.x name on the current side only', { data: { t: 'v1' } }, { version: 'hash:abcdef12', growing: false }, { reason: 'version-incomparable' }],
  ['a validator containing old-looking text', { data: { t: 'etag:"hash:abcdef12"' } }, { version: 'etag:"hash:abcdef12"', growing: false }, {}],
  ['another version now', { data: { t: 'v1' } }, { version: 'v2', growing: false }, { reason: 'data-replaced' }],
  ['a version stamped, none now', { data: { t: 'v1' } }, { growing: false }, { reason: 'data-replaced' }],
  ['no version stamped, one now', {}, { version: 'v1', growing: false }, { reason: 'version-unknown' }],
  ['another table stamped, this one versioned now', { data: { other: 'v1' } }, { version: 'v1', growing: false }, { reason: 'version-unknown' }],
  ['an extent stamped for another table only', { data: { t: 'v1' }, extents: { other: 3 } }, { version: 'v2', growing: true }, { reason: 'data-replaced' }],
];

describe('rowsAt: can this commit be read over the table now?', () => {
  it.each(CASES)('%s', (_name, stamp, now, expected) => {
    expect(rowsAt(stamp, 't', now)).toEqual(expected);
  });
});
