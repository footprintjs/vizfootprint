/**
 * The reader of claims on its own, behind a port written here: the status
 * table, the position rule (./position.ts), the cache (./cache.ts) and the
 * one engine read. The real path is ./claims.session.test.ts.
 *
 * | case                                                   | check                                      |
 * |--------------------------------------------------------|--------------------------------------------|
 * | the engine answers null                                | `not-checked`, `unreadable`; asked again next read |
 * | the same position read twice                           | one engine count (cached by commit, extent, version) |
 * | the version moved between reads                        | counted again                              |
 * | more than CACHED_COUNTS positions                      | the cache keeps CACHED_COUNTS              |
 * | growing source, version moved, extent recorded         | read at the recorded extent                |
 * | growing source, no extent recorded                     | `data-replaced`                            |
 * | the commit names a version, the table now has none     | `data-replaced`                            |
 * | neither names a version                                | read                                       |
 * | a computed table                                       | `computed`                                 |
 */
import { describe, expect, it } from 'vitest';
import type { CommitRecord } from '../../log/index.js';
import type { PredicateClause } from '../../data/index.js';
import type { ProseRef } from '../../prose/index.js';
import { CACHED_COUNTS, CountCache } from './cache.js';
import { ClaimChecker, claimKey } from './checkClaims.js';
import type { ClaimPort, TableNow } from './port.js';
import { standAt } from './position.js';

const commit = (id: string, extra: Partial<CommitRecord> = {}): CommitRecord => ({ id, parent: null, viewId: 'bar', kind: 'point', field: 'f', value: 1, ...extra }) as unknown as CommitRecord;
const PLAIN: TableNow = { growing: false, computed: false, derivedColumns: new Set() };
const point: PredicateClause = { kind: 'point', field: 'category', value: 'A' } as PredicateClause;

function portWith(answers: (number | null)[], now: TableNow = PLAIN): ClaimPort & { asked: number } {
  const port = {
    asked: 0,
    defaultTable: 't',
    commit: (id: string) => commit(id),
    bookmarkCommit: () => undefined,
    savedHeld: () => false,
    tableNow: () => now,
    clausesAt: () => [point],
    count: async () => {
      port.asked++;
      return answers.shift() ?? null;
    },
  };
  return port;
}
const claimed = (value: number, commitId = 's1'): ProseRef => ({ span: [0, 1], commit: commitId, claim: { measure: 'rows', value } });
const subject = (refs: readonly ProseRef[]) => [{ key: claimKey('note:n1', 'caption'), refs, lineage: new Set(['s1', 's2']) }];

describe('the one engine read', () => {
  it('an engine that gives no count is unreadable — and is asked again on the next read, never cached', async () => {
    const checker = new ClaimChecker();
    const port = portWith([null, 3]);
    expect((await checker.check(subject([claimed(3)]), port)).get(claimKey('note:n1', 'caption'))).toEqual([{ status: 'not-checked', at: 's1', reason: 'unreadable' }]);
    expect((await checker.check(subject([claimed(3)]), port)).get(claimKey('note:n1', 'caption'))).toEqual([{ status: 'holds', recorded: 3, at: 's1' }]);
    expect(port.asked).toBe(2);
  });

  it('the same position is counted once; a moved version is counted again', async () => {
    const checker = new ClaimChecker();
    const port = portWith([5, 6]);
    await checker.check(subject([claimed(5), claimed(5)]), port);
    expect(port.asked).toBe(1);
    const moved = { ...port, tableNow: () => ({ ...PLAIN, version: 'v2' }), commit: (id: string) => commit(id, { data: { t: 'v2' } }) };
    expect((await checker.check(subject([claimed(5)]), moved)).get(claimKey('note:n1', 'caption'))![0]).toEqual({ status: 'differs', recorded: 6, at: 's1' });
    expect(port.asked).toBe(2);
  });

  it('a record with no claim is left out of the answer', async () => {
    expect((await new ClaimChecker().check(subject([{ span: [0, 1], commit: 's1' }]), portWith([]))).size).toBe(0);
  });
});

describe('the status table, one ref of each kind in one record', () => {
  it('holds, differs, cites (commit and saved), not-held (commit, bookmark, saved), off-branch, not-checked', async () => {
    const port = {
      ...portWith([4, 4]),
      commit: (id: string) => (id === 'gone' ? undefined : commit(id, id === 's9' ? { data: { t: 'v0' } } : {})),
      bookmarkCommit: (id: string) => (id === 'b1' ? 's2' : id === 'b2' ? 's7' : undefined),
      savedHeld: (id: string) => id === 'p1',
      tableNow: (): TableNow => ({ ...PLAIN, version: undefined }),
    };
    const refs: ProseRef[] = [
      claimed(4, 's1'),
      { span: [0, 1], bookmark: 'b1', claim: { measure: 'rows', value: 5 } },
      { span: [0, 1], commit: 's2' },
      { span: [0, 1], saved: 'p1' },
      claimed(4, 'gone'),
      { span: [0, 1], bookmark: 'b0', claim: { measure: 'rows', value: 4 } },
      { span: [0, 1], saved: 'p0' },
      { span: [0, 1], bookmark: 'b2' },
      claimed(4, 's9'),
    ];
    const lineage = new Set(['s1', 's2', 's9']);
    expect((await new ClaimChecker().check([{ key: 'k', refs, lineage }], port)).get('k')).toEqual([
      { status: 'holds', recorded: 4, at: 's1' },
      { status: 'differs', recorded: 4, at: 's2' },
      { status: 'cites', at: 's2' },
      { status: 'cites' },
      { status: 'not-held' },
      { status: 'not-held' },
      { status: 'not-held' },
      { status: 'off-branch', at: 's7' },
      { status: 'not-checked', at: 's9', reason: 'data-replaced' },
    ]);
  });
});

describe('the cache is bounded', () => {
  it(`keeps at most ${CACHED_COUNTS} counts, dropping the one read longest ago`, () => {
    const cache = new CountCache();
    for (let i = 0; i <= CACHED_COUNTS; i++) cache.set(CountCache.key('rows', 't', `s${i}`, undefined, undefined), i);
    expect(cache.size).toBe(CACHED_COUNTS);
    expect(cache.get(CountCache.key('rows', 't', 's0', undefined, undefined))).toBeUndefined();
    expect(cache.get(CountCache.key('rows', 't', 's1', undefined, undefined))).toBe(1); // read again: the newest now
    cache.set(CountCache.key('rows', 't', 'next', undefined, undefined), 0);
    expect(cache.get(CountCache.key('rows', 't', 's1', undefined, undefined))).toBe(1);
    expect(cache.get(CountCache.key('rows', 't', 's2', undefined, undefined))).toBeUndefined();
  });
});

describe('can this position be read again (standAt)', () => {
  const GROWING: TableNow = { ...PLAIN, growing: true, version: 'v3' };
  it.each([
    ['neither names a version: the rows never move', commit('s1'), PLAIN, { table: 't', clauses: [point] }],
    ['the same version', commit('s1', { data: { t: 'v1' } }), { ...PLAIN, version: 'v1' }, { table: 't', clauses: [point] }],
    ['the version moved', commit('s1', { data: { t: 'v1' } }), { ...PLAIN, version: 'v2' }, { reason: 'data-replaced' }],
    ['the commit names a version, the table now has none', commit('s1', { data: { t: 'v1' } }), PLAIN, { reason: 'data-replaced' }],
    ['the table is versioned and the commit names none', commit('s1'), { ...PLAIN, version: 'v1' }, { reason: 'version-unknown' }],
    ['growing, the version moved, the extent recorded', commit('s1', { data: { t: 'v1' }, extents: { t: 20 } }), GROWING, { table: 't', clauses: [point], extent: 20 }],
    ['growing, no extent recorded', commit('s1', { data: { t: 'v1' } }), GROWING, { reason: 'data-replaced' }],
    ['a computed table', commit('s1'), { ...PLAIN, computed: true }, { reason: 'computed' }],
    ['a clause on a computed column', commit('s1'), { ...PLAIN, derivedColumns: new Set(['category']) }, { reason: 'computed' }],
  ] as const)('%s', (_name, rec, now, expected) => {
    expect(standAt(rec, 't', now, [point])).toEqual(expected);
  });
});
