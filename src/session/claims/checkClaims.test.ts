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
 * | a stored ref that is not a record                      | `not-checked`, `claim-not-read`            |
 * | a stored claim on a saved selection or a BOOKMARK, held or not | `not-checked`, `claim-not-read`; the store is not asked |
 * | a stored claim whose span's digits disagree with its value (`8` claimed 3, Arabic-Indic `٣` claimed 8, `1.204` claimed 1204) | `not-checked`, `claim-not-read`, never `holds` or `differs` |
 * | a stored claim whose span is outside the text, or that names no target, or two | `not-checked`, `claim-not-read` |
 * | a bookmark ref with NO claim, in a record that carries one | `cites` at its commit when held, `not-held` when not |
 * | a record with NO claim whose every target is held (on any path) | left out: served as stored; no lineage asked |
 * | a record with NO claim holding a ref the session no longer holds | every ref served: `cites` or `not-held`, never `off-branch`; nothing counted |
 * | a commit cited from a record with a claim that descends from the words' tip | on the path: judged (`holds`/`differs`, `cites`), never `off-branch` |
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
    relationFilterAt: async () => false,
    count: async () => {
      port.asked++;
      return answers.shift() ?? null;
    },
  };
  return port;
}
const claimed = (value: number, commitId = 's1'): ProseRef => ({ span: [0, 1], commit: commitId, claim: { measure: 'rows', value } });
/** No digit in the text: the digit rule agrees with any value, so these cases test the rest. */
const TEXT = 'x';
const subject = (refs: readonly ProseRef[]) => [{ key: claimKey('note:n1', 'caption'), refs, text: TEXT, lineage: new Set(['s1', 's2']), tip: 's2' }];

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
    expect((await new ClaimChecker().check([{ key: 'k', refs, text: TEXT, lineage: new Set(['s1']), tip: 's1' }], port)).get('k')).toEqual([{ status: 'holds', recorded: 8, at: 's1' }, { status: 'holds', recorded: 3, at: 's1' }]);
    expect(CountCache.key('rows', 't', 's1', undefined, undefined)).not.toBe(CountCache.key('rows', 'u', 's1', undefined, undefined));
  });

  it('a record with no claim whose every ref reaches its target is left out of the answer', async () => {
    expect((await new ClaimChecker().check(subject([{ span: [0, 1], commit: 's1' }]), portWith([]))).size).toBe(0);
  });
});

/**
 * A record with NO claim is asked one question: does the session still hold what each ref cites? Served as stored
 * while every target is held; when one is not, every ref is served — `cites` or `not-held`, never `off-branch` (such
 * words say nothing about a path). Each row: the refs, and what is served (`undefined` = left out). `s9` is a commit
 * held on another path; `gone` is not held; bookmark `b1` marks s2, `b9` marks s9, `bx` is let go; saved `p1` is held,
 * `px` is let go. No lineage is asked, and nothing counted.
 */
describe('a record with no claim, judged only for a target no longer held', () => {
  const port = {
    ...portWith([]),
    commit: (id: unknown) => (id === 'gone' ? undefined : commit(id as string)),
    bookmark: (id: unknown) => (id === 'b1' ? 's2' : id === 'b9' ? 's9' : undefined),
    savedHeld: (id: unknown) => id === 'p1',
  };
  const HELD = [{ span: [0, 1], commit: 's1' }, { span: [0, 1], bookmark: 'b1' }, { span: [0, 1], saved: 'p1' }] as const;
  const CITES = [{ status: 'cites', at: 's1' }, { status: 'cites', at: 's2' }, { status: 'cites' }];
  it.each([
    ['every ref held', [...HELD], undefined],
    ['a commit held on another path', [...HELD, { span: [0, 1], commit: 's9' }], undefined],
    ['a bookmark marking a commit on another path', [...HELD, { span: [0, 1], bookmark: 'b9' }], undefined],
    ['a bookmark let go', [...HELD, { span: [0, 1], bookmark: 'bx' }], [...CITES, { status: 'not-held' }]],
    ['a saved selection let go', [...HELD, { span: [0, 1], saved: 'px' }], [...CITES, { status: 'not-held' }]],
    ['a commit not held, beside one on another path', [...HELD, { span: [0, 1], commit: 's9' }, { span: [0, 1], commit: 'gone' }], [...CITES, { status: 'cites', at: 's9' }, { status: 'not-held' }]],
    ['a stored ref that is not a record, beside a broken one', ['x', { span: [0, 1], saved: 'px' }], [{ status: 'not-checked', reason: 'claim-not-read' }, { status: 'not-held' }]],
    ['a stored ref that is not a record, alone', ['x'], undefined],
  ] as const)('%s', (_name, refs, served) => {
    expect(new ClaimChecker().held([{ key: 'k', refs }], port).get('k')).toEqual(served);
    expect(port.asked).toBe(0); // a lookup, never a count
  });

  it('a record with no claim handed to the claim check is left out of the answer', async () => {
    expect((await new ClaimChecker().check(subject([{ span: [0, 1], commit: 'gone' }]), port)).size).toBe(0);
  });
});

/**
 * A commit is on the words' path when it is on their lineage or descends from its tip — the words were written (or
 * declared) before the session went there. The log here: s1 → s2 (the tip), s2 → s3 → s4, s1 → s9; `loop` is its own
 * parent, `orphan`'s parent is not held. The empty lineage (a cursor before any act) has no tip: every held commit
 * descends from the root.
 */
describe('on the path: the lineage, and what descends from its tip', () => {
  const PARENTS: Record<string, string | null> = { s1: null, s2: 's1', s3: 's2', s4: 's3', s9: 's1', loop: 'loop', orphan: 'missing' };
  const port = { ...portWith([8, 8, 8, 8, 8]), commit: (id: unknown) => (typeof id === 'string' && id in PARENTS ? commit(id, { parent: PARENTS[id] }) : undefined) };
  const at = (lineage: string[], tip: string | null, target: string) =>
    new ClaimChecker().check([{ key: 'k', refs: [claimed(8, target), { span: [0, 1], commit: target }], text: TEXT, lineage: new Set(lineage), tip }], port).then((m) => m.get('k')!.map((c) => c.status));
  it.each([
    ['on the lineage', ['s1', 's2'], 's2', 's1', ['holds', 'cites']],
    ['the tip itself', ['s1', 's2'], 's2', 's2', ['holds', 'cites']],
    ['a child of the tip', ['s1', 's2'], 's2', 's3', ['holds', 'cites']],
    ['a grandchild of the tip', ['s1', 's2'], 's2', 's4', ['holds', 'cites']],
    ['a sibling branch off the lineage below the tip', ['s1', 's2'], 's2', 's9', ['off-branch', 'off-branch']],
    ['a cycle never on the lineage', ['s1', 's2'], 's2', 'loop', ['off-branch', 'off-branch']],
    ['a parent the log does not hold', ['s1', 's2'], 's2', 'orphan', ['off-branch', 'off-branch']],
    ['no lineage yet: every held commit descends from the root', [], null, 's9', ['holds', 'cites']],
  ] as const)('%s', async (_name, lineage, tip, target, statuses) => {
    expect(await at([...lineage], tip, target)).toEqual(statuses);
  });
});

describe('the status table, one ref of each kind in one record', () => {
  it('holds, differs, cites (commit, bookmark and saved), not-held (commit, bookmark, saved), off-branch (bookmark, claimed commit), not-checked', async () => {
    const port = {
      ...portWith([4, 5]),
      commit: (id: unknown) => (id === 'gone' ? undefined : commit(id as string, id === 's9' ? { data: { t: 'v0' } } : {})),
      bookmark: (id: unknown) => (id === 'b1' ? 's2' : id === 'b2' ? 's7' : undefined),
      savedHeld: (id: unknown) => id === 'p1',
      tableNow: (): TableNow => ({ ...PLAIN, version: undefined }),
    };
    const refs: ProseRef[] = [
      claimed(4, 's1'),
      claimed(4, 's2'),
      { span: [0, 1], commit: 's2' },
      { span: [0, 1], bookmark: 'b1' },
      { span: [0, 1], saved: 'p1' },
      claimed(4, 'gone'),
      { span: [0, 1], bookmark: 'b0' },
      { span: [0, 1], saved: 'p0' },
      { span: [0, 1], bookmark: 'b2' },
      claimed(4, 's7'), // a stored claim on a commit off the words' lineage (the door refuses one when written)
      claimed(4, 's9'),
    ];
    const lineage = new Set(['s1', 's2', 's9']);
    expect((await new ClaimChecker().check([{ key: 'k', refs, text: TEXT, lineage, tip: 's9' }], port)).get('k')).toEqual([
      { status: 'holds', recorded: 4, at: 's1' },
      { status: 'differs', recorded: 5, at: 's2' },
      { status: 'cites', at: 's2' },
      { status: 'cites', at: 's2' },
      { status: 'cites' },
      { status: 'not-held' },
      { status: 'not-held' },
      { status: 'not-held' },
      { status: 'off-branch', at: 's7' },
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
    const checks = (await new ClaimChecker().check([{ key: 'k', refs: [...odd, ...many, claimed(8)], text: TEXT, lineage: new Set(['s1']), tip: 's1' }], port)).get('k')!;
    expect(checks.slice(0, 7)).toEqual(Array.from({ length: 7 }, () => ({ status: 'not-checked', reason: 'claim-not-read' })));
    expect(checks.at(-1)).toEqual({ status: 'holds', recorded: 8, at: 's1' }); // past 16 malformed claims: none of them used the limit
    expect(port.asked).toBe(1);
  });

  it('a stored claim on a saved selection or a bookmark is not read, held or not: the store is never asked', async () => {
    const asked: unknown[] = [];
    const port = { ...portWith([8]), savedHeld: (id: unknown) => (asked.push(id), id === 'p1'), bookmark: (id: unknown) => (asked.push(id), id === 'b1' ? 's1' : undefined) };
    const claim = { measure: 'rows', value: 8 };
    const refs = [{ span: [0, 1], saved: 'p1', claim }, { span: [0, 1], saved: 'p0', claim }, { span: [0, 1], bookmark: 'b1', claim }, { span: [0, 1], bookmark: 'b0', claim }];
    expect((await new ClaimChecker().check([{ key: 'k', refs, text: TEXT, lineage: new Set(['s1']), tip: 's1' }], port)).get('k')).toEqual(Array.from({ length: 4 }, () => ({ status: 'not-checked', reason: 'claim-not-read' })));
    expect([asked, port.asked]).toEqual([[], 0]);
  });

  it('the digit rule, whole: a stored span whose digits disagree with its value is not read, never holds or differs', async () => {
    // span text | value | read
    const CASES: readonly (readonly [string, number, boolean])[] = [
      ['8 dresses', 3, false], // the review's log: "8" with value 3 was served differs, recorded 8
      ['8 dresses', 8, true],
      ['\u0663 formal', 8, false], // Arabic-Indic 3
      ['1.204 rows', 1204, false], // a period does not group: 1 and 204
      ['1,204 rows', 1204, true],
      ['three orders', 3, true], // no digit: the library does not read words
    ];
    for (const [text, value, read] of CASES) {
      const port = portWith([value]);
      const end = text.indexOf(' ');
      const checks = (await new ClaimChecker().check([{ key: 'k', refs: [{ span: [0, end], commit: 's1', claim: { measure: 'rows', value } }], text, lineage: new Set(['s1']), tip: 's1' }], port)).get('k');
      expect(checks).toEqual([read ? { status: 'holds', recorded: value, at: 's1' } : { status: 'not-checked', reason: 'claim-not-read' }]);
      expect(port.asked).toBe(read ? 1 : 0);
    }
  });

  it('the rest of the door\'s rule: a span outside the text, no target, two targets, a label that is not words', async () => {
    const claim = { measure: 'rows', value: 8 };
    const refs = [
      { span: [0, 9], commit: 's1', claim },
      { span: [1, 1], commit: 's1', claim },
      { span: [0, 1], claim },
      { span: [0, 1], commit: 's1', bookmark: 'b1', claim },
      { span: [0, 1], commit: 's1', claim, label: 7 },
      { span: [-1, 1], commit: 's1', claim },
      { commit: 's1', claim },
    ];
    expect((await new ClaimChecker().check([{ key: 'k', refs, text: TEXT, lineage: new Set(['s1']), tip: 's1' }], portWith([8]))).get('k')).toEqual(Array.from({ length: refs.length }, () => ({ status: 'not-checked', reason: 'claim-not-read' })));
    // no text stored at all: no span is inside it
    expect((await new ClaimChecker().check([{ key: 'k', refs: [claimed(8)], text: undefined, lineage: new Set(['s1']), tip: 's1' }], portWith([8]))).get('k')).toEqual([{ status: 'not-checked', reason: 'claim-not-read' }]);
  });

  it('a table the dashboard does not hold — or none named where there are several — is table-missing, never computed or unreadable', async () => {
    const port = { ...portWith([]), tableNow: (table: string) => (table === 't' ? PLAIN : undefined) };
    const refs = [claimed(8), { span: [0, 1], commit: 's1', claim: { measure: 'rows', value: 8, table: 'nope' } }];
    expect((await new ClaimChecker().check([{ key: 'k', refs: [refs[1]], text: TEXT, lineage: new Set(['s1']), tip: 's1' }], port)).get('k')).toEqual([{ status: 'not-checked', at: 's1', reason: 'table-missing' }]);
    const several = { ...port, tables: ['t', 'u'] };
    expect((await new ClaimChecker().check([{ key: 'k', refs: [refs[0]], text: TEXT, lineage: new Set(['s1']), tip: 's1' }], several)).get('k')).toEqual([{ status: 'not-checked', at: 's1', reason: 'table-missing' }]);
    expect(port.asked).toBe(0);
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
