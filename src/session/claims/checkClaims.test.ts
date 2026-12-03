/**
 * The reader of claims on its own, behind a port written here: the status
 * table, the position rule (./position.ts), the cache (./cache.ts) and the
 * one engine read. The real path is ./claims.session.test.ts.
 *
 * | case                                                   | check                                      |
 * |--------------------------------------------------------|--------------------------------------------|
 * | the engine answers null                                | `not-checked`, `unreadable`; asked again next read |
 * | the same position read twice                           | one engine count (cached by commit, extent, version) |
 * | two claims at one commit on two tables                 | two counts: the table is in the cache key  |
 * | the version moved between reads                        | counted again                              |
 * | more than CACHED_COUNTS positions                      | the cache keeps CACHED_COUNTS              |
 * | growing source, version moved, extent recorded         | read at the recorded extent                |
 * | growing source, no extent recorded                     | `data-replaced`                            |
 * | the commit names a version, the table now has none     | `data-replaced`                            |
 * | neither names a version                                | read                                       |
 * | a computed table                                       | `computed`                                 |
 * | a stored claim the door would refuse: not a record, an unknown measure, a value that is not a whole number, a table that is not a name | `not-checked`, `claim-not-read`; nothing counted, the limit not used |
 * | a stored ref that is not a record; a stored claim on a saved selection | `not-checked`, `claim-not-read` (a saved one not held is `not-held`) |
 * | a bookmark minted at or after the `describe` commit that cites it (or after words the def declares) | `not-held` |
 * | a bookmark minted before it, or put back by a host     | read at the bookmark's commit              |
 * | a stored claim on a table the dashboard does not hold, or with no table where there are several | `not-checked`, `table-missing` |
 */
import { describe, expect, it } from 'vitest';
import type { CommitRecord } from '../../log/index.js';
import type { PredicateClause } from '../../data/index.js';
import type { ProseRef } from '../../prose/index.js';
import { CACHED_COUNTS, CountCache } from './cache.js';
import { ClaimChecker, CLAIMS_PER_READ, claimKey } from './checkClaims.js';
import type { ClaimPort, TableNow } from './port.js';
import { standAt } from './position.js';

const commit = (id: string, extra: Partial<CommitRecord> = {}): CommitRecord => ({ id, parent: null, viewId: 'bar', kind: 'point', field: 'f', value: 1, ...extra }) as unknown as CommitRecord;
const PLAIN: TableNow = { growing: false, computed: false, derivedColumns: new Set() };
const point: PredicateClause = { kind: 'point', field: 'category', value: 'A' } as PredicateClause;

function portWith(answers: (number | null)[], now: TableNow = PLAIN): ClaimPort & { asked: number } {
  const port = {
    asked: 0,
    defaultTable: 't',
    tables: ['t'],
    commit: (id: unknown) => commit(id as string),
    bookmark: () => undefined,
    savedHeld: () => false,
    tableNow: () => now,
    clausesAt: () => [point],
    judgeable: async (_table: string, clauses: readonly PredicateClause[]) => clauses,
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
    const moved = { ...port, tableNow: () => ({ ...PLAIN, version: 'v2' }), commit: (id: unknown) => commit(id as string, { data: { t: 'v2' } }) };
    expect((await checker.check(subject([claimed(5)]), moved)).get(claimKey('note:n1', 'caption'))![0]).toEqual({ status: 'differs', recorded: 6, at: 's1' });
    expect(port.asked).toBe(2);
  });

  it('two claims at one commit on two tables are two counts: the table is part of the cache key', async () => {
    const counts: Record<string, number> = { t: 8, u: 3 };
    const port = { ...portWith([]), tables: ['t', 'u'], count: async (table: string) => counts[table]! };
    const refs = [{ span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 8, table: 't' } }, { span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 3, table: 'u' } }];
    expect((await new ClaimChecker().check([{ key: 'k', refs, lineage: new Set(['s1']) }], port)).get('k')).toEqual([{ status: 'holds', recorded: 8, at: 's1' }, { status: 'holds', recorded: 3, at: 's1' }]);
    expect(CountCache.key('rows', 't', 's1', undefined, undefined)).not.toBe(CountCache.key('rows', 'u', 's1', undefined, undefined));
  });

  it('a record with no claim is left out of the answer', async () => {
    expect((await new ClaimChecker().check(subject([{ span: [0, 1], commit: 's1' }]), portWith([]))).size).toBe(0);
  });
});

describe('the status table, one ref of each kind in one record', () => {
  it('holds, differs, cites (commit and saved), not-held (commit, bookmark, saved), off-branch, not-checked', async () => {
    const port = {
      ...portWith([4, 4]),
      commit: (id: unknown) => (id === 'gone' ? undefined : commit(id as string, id === 's9' ? { data: { t: 'v0' } } : {})),
      bookmark: (id: unknown) => (id === 'b1' ? { commitId: 's2' } : id === 'b2' ? { commitId: 's7' } : undefined),
      savedHeld: (id: unknown) => id === 'p1',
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

describe('a stored claim is never trusted: judged with the door\'s own shape rule before anything is read', () => {
  it('each shape the door refuses is not-checked with claim-not-read, counts nothing and uses none of the limit', async () => {
    const port = portWith([8]);
    const odd: unknown[] = [
      { span: [0, 1], commit: 's1', claim: 5 },
      { span: [0, 1], commit: 's1', claim: { measure: 'sum', value: 1 } },
      { span: [0, 1], commit: 's1', claim: { measure: 'rows', value: '8' } },
      { span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 8, table: 7 } },
      { span: [0, 1], commit: 's1', claim: null },
      null,
      'a ref',
    ];
    const many = Array.from({ length: CLAIMS_PER_READ }, () => odd[0]);
    const checks = (await new ClaimChecker().check([{ key: 'k', refs: [...odd, ...many, claimed(8)], lineage: new Set(['s1']) }], port)).get('k')!;
    expect(checks.slice(0, 5)).toEqual(Array.from({ length: 5 }, () => ({ status: 'not-checked', at: 's1', reason: 'claim-not-read' })));
    expect(checks.slice(5, 7)).toEqual([{ status: 'not-checked', reason: 'claim-not-read' }, { status: 'not-checked', reason: 'claim-not-read' }]);
    expect(checks.at(-1)).toEqual({ status: 'holds', recorded: 8, at: 's1' }); // past 16 malformed claims: none of them used the limit
    expect(port.asked).toBe(1);
  });

  it('a stored claim on a saved selection is not read; on one not held, not-held', async () => {
    const port = { ...portWith([]), savedHeld: (id: unknown) => id === 'p1' };
    const refs = [{ span: [0, 1], saved: 'p1', claim: { measure: 'rows', value: 8 } }, { span: [0, 1], saved: 'p0', claim: { measure: 'rows', value: 8 } }];
    expect((await new ClaimChecker().check([{ key: 'k', refs, lineage: new Set() }], port)).get('k')).toEqual([{ status: 'not-checked', reason: 'claim-not-read' }, { status: 'not-held' }]);
  });

  it('a table the dashboard does not hold — or none named where there are several — is table-missing, never computed or unreadable', async () => {
    const port = { ...portWith([]), tableNow: (table: string) => (table === 't' ? PLAIN : undefined) };
    const refs = [claimed(8), { span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 8, table: 'nope' } }];
    expect((await new ClaimChecker().check([{ key: 'k', refs: [refs[1]], lineage: new Set(['s1']) }], port)).get('k')).toEqual([{ status: 'not-checked', at: 's1', reason: 'table-missing' }]);
    const several = { ...port, tables: ['t', 'u'] };
    expect((await new ClaimChecker().check([{ key: 'k', refs: [refs[0]], lineage: new Set(['s1']) }], several)).get('k')).toEqual([{ status: 'not-checked', at: 's1', reason: 'table-missing' }]);
    expect(port.asked).toBe(0);
  });
});

describe('a bookmark ref cites the bookmark that existed when the words were written', () => {
  const port = { ...portWith([8, 8, 8]), bookmark: (id: unknown) => (id === 'b-old' ? { commitId: 's1', mintedAt: 4 } : id === 'b-new' ? { commitId: 's1', mintedAt: 5 } : id === 'b-hosted' ? { commitId: 's1' } : undefined) };
  const ref = (bookmark: string) => ({ span: [0, 1], bookmark, claim: { measure: 'rows', value: 8 } });
  it.each([
    ['minted before the describe commit s5 (at 4)', 'b-old', 's5', { status: 'holds', recorded: 8, at: 's1' }],
    ['minted when s5 already stood (at 5): another bookmark under the id', 'b-new', 's5', { status: 'not-held' }],
    ['put back by a host: its record vouches for it', 'b-hosted', 's5', { status: 'holds', recorded: 8, at: 's1' }],
    ['words the definition declares, a bookmark this store minted', 'b-old', undefined, { status: 'not-held' }],
    ['words the definition declares, a bookmark a host put back', 'b-hosted', undefined, { status: 'holds', recorded: 8, at: 's1' }],
  ] as const)('%s', async (_name, bookmark, landedBy, expected) => {
    const subject = { key: 'k', refs: [ref(bookmark)], lineage: new Set(['s1']), ...(landedBy !== undefined ? { landedBy } : {}) };
    expect((await new ClaimChecker().check([subject], port)).get('k')).toEqual([expected]);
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
