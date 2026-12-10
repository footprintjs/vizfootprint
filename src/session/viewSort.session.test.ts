/**
 * A VIEW'S SORT AT THE SESSION: `navigate` with `sort` (`./viewSort.ts`,
 * `./sortAsk.ts`, `session.ts · doSort`).
 *
 * | law | case                                                                        |
 * |-----|-----------------------------------------------------------------------------|
 * | S1  | a sort lands ONE layout note under `layout:sort:<viewId>`, bytes pinned, every key whole |
 * | S2  | its words: "sorted Items by price, highest first, missing last"              |
 * | S3  | undo re-lands the order before it; a step back and a branch restore their own |
 * | S4  | a replay restores the order; a bring-over re-lands it through the sort door  |
 * | S5  | every refusal is a sentence; nothing lands                                  |
 * | S6  | one door: the plain layout door refuses a `sort:` scope's `sort` prop; a stored sort the judge refuses is never served; any other prop under the scope is the plain note it always was |
 * | S7  | a sort filters nothing                                                      |
 * | S8  | a sort is recorded only on a view that orders rows (`ROW_ORDERING_KINDS`, or no declared encoding) |
 * | S9  | the order the view already has lands nothing, on every door (act, undo, bring-over) |
 * | S10 | a sort is no selection: a clear of every selection keeps it, and a sort commit is never read as that clear |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeNetworkDef } from '../def/network.fixture.js';
import type { CommitRecord } from '../log/index.js';
import { isClearAll } from '../branches/index.js';
import { CLEAR_ALL_VIEW_ID, clearAllAction, commitWords, sortAskWords, sortOrderWords, sortWords, type DispatchResult, type InteractionSession } from './index.js';
import { sortDef, sortSession, userCause } from './viewSort.fixture.js';

const cause = userCause();
const viewOf = async (s: InteractionSession, viewId: string) => (await s.overview()).views.find((v) => v.viewId === viewId)!;
const sortOf = async (s: InteractionSession, viewId: string) => (await viewOf(s, viewId)).sort;
const byPrice = [{ field: 'price', dir: 'desc' }] as const;
/** The commit an act landed (the test fails loudly when it landed none). */
const landed = (res: DispatchResult): CommitRecord => {
  if (!res.ok || res.commit === undefined) throw new Error('expected a commit');
  return res.commit;
};

describe('S1 — the record is the view’s layout note', () => {
  it('lands ONE commit with the whole order, absent written out', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause: userCause('most expensive first') });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.navigatedTo).toBe('table');
    const { ts: _ts, ...commit } = res.commit!;
    expect(commit).toEqual({
      id: 's1',
      parent: null,
      viewId: 'layout:sort:table',
      actorMeta: { actor: 'system', label: 'layout' },
      kind: 'point',
      field: 'sort',
      value: '[{"field":"price","dir":"desc","absent":"last"}]',
      clientViewIds: ['layout:sort:table'],
      predicateSQL: commit.predicateSQL,
      cause: { requestedBy: 'user', computedBy: 'user', intent: 'most expensive first' },
    });
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
    expect((await s.overview()).currentView).toBe('table');
  });

  it('a sort replaces the whole order before it; [] shows the table’s own order again', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'category', dir: 'asc', absent: 'first' }, { field: 'name', dir: 'desc' }], cause });
    expect(await sortOf(s, 'table')).toEqual([
      { field: 'category', dir: 'asc', absent: 'first' },
      { field: 'name', dir: 'desc', absent: 'last' },
    ]);
    const cleared = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    expect(cleared.ok && cleared.commit!.value).toBe('[]');
    const view = await viewOf(s, 'table');
    expect('sort' in view || 'sortNote' in view).toBe(false);
  });

  it('clearing a view with no sort lands nothing', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    expect(res).toEqual({ ok: true, verb: 'navigate', intent: res.intent, navigatedTo: 'table' });
    expect(s.log.records).toHaveLength(0);
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    // cleared already: a second clear lands nothing either
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    expect(s.log.records).toHaveLength(2);
  });

  it('clearing a sort that is not set has no commit to approve', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause }, { approval: { by: 'user', approver: 'reviewer-7' } });
    expect(!res.ok && res.rejection.detail).toContain('clearing a sort that is not set lands none');
  });

  it('the layouts never carry the sort scope: the sort is served typed on its view', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect((await s.overview()).layouts).toEqual({});
  });
});

describe('S2 — one sentence in the record’s words', () => {
  it('says the column, the direction and where missing values go', async () => {
    const s = sortSession();
    const one = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect(commitWords(landed(one))).toBe('sorted table by price, highest first, missing last');
    // a labelled view is named as a chart is
    expect(commitWords(landed(one), undefined, { labels: { table: 'Items' } })).toBe('sorted "Items" by price, highest first, missing last');
    const two = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'category', dir: 'asc' }, { field: 'name', dir: 'asc', absent: 'first' }], cause });
    expect(sortWords(landed(two))).toBe('sorted table by category, lowest first, missing last, then by name, lowest first, missing first');
    const none = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    expect(commitWords(landed(none))).toBe("cleared the sort on table: its rows in the table's own order");
  });

  it('a right-to-left label and column name are each isolated ONCE, on every door the words have', () => {
    const LABEL = '\u05de\u05d7\u05d9\u05e8\u05d9\u05dd'; // a Hebrew label
    const FIELD = '\u05de\u05d7\u05d9\u05e8'; // a Hebrew column name
    const once = (text: string) => `\u2068${text}\u2069`;
    const commit = { viewId: 'layout:sort:table', kind: 'point', field: 'sort', value: JSON.stringify([{ field: FIELD, dir: 'asc', absent: 'last' }]) } as const;
    const order = `by ${once(FIELD)}, lowest first, missing last`;
    // the commit log, the view named by its label (`nameOf` → `words.name`)
    expect(commitWords(commit, undefined, { labels: { table: LABEL } })).toBe(`sorted "${once(LABEL)}" ${order}`);
    // the commit's own words, the view by its id
    expect(sortWords({ ...commit, viewId: `layout:sort:${LABEL}` })).toBe(`sorted ${once(LABEL)} ${order}`);
    // the words a host's sort is asked with, the order alone, and a clear
    expect(sortAskWords({ viewId: 'table', label: LABEL }, [{ field: FIELD, dir: 'asc' }])).toBe(`sorted "${once(LABEL)}" ${order}`);
    expect(sortAskWords({ viewId: LABEL }, [])).toBe(`cleared the sort on ${once(LABEL)}: its rows in the table's own order`);
    expect(sortOrderWords([{ field: FIELD, dir: 'asc', absent: 'last' }])).toBe(order);
  });

  it('a value the words cannot read is said so; another commit has no sort words', async () => {
    expect(commitWords(await craftedSort('table', 'by price'))).toBe('a sort on table (a value these words cannot say)');
    expect(sortWords({ viewId: 'layout:sort:', field: 'sort', value: '[]' })).toBeUndefined();
    expect(sortWords({ viewId: 'layout:sort:table', field: 'preset', value: '[]' })).toBeUndefined();
    expect(sortWords({ viewId: 7, field: 'sort' })).toBeUndefined();
    expect(sortWords({ viewId: 'layout:sort:table', field: 'sort', value: 7 })).toBe('a sort on table (a value these words cannot say)');
  });
});

describe('S3 — undo, a step back and a branch', () => {
  it('undo re-lands the order the view had before the act, and says it is a revert', async () => {
    const s = sortSession();
    const first = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    const second = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'name', dir: 'asc' }], cause });
    const undone = await s.undo(second.ok ? second.commit!.id : '');
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.conflicts).toEqual([]);
    expect(undone.commit!.cause.revertOf).toBe(second.ok ? second.commit!.id : '');
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
    // the undo of the first sort shows the table's own order again
    const back = await s.undo(first.ok ? first.commit!.id : '');
    expect(back.ok && back.commit!.value).toBe('[]');
    expect(back.ok && back.conflicts).toEqual([second.ok ? second.commit!.id : '', undone.commit!.id]);
    expect(await sortOf(s, 'table')).toBeUndefined();
  });

  it('undo of a sort whose order is already gone lands nothing and says so by its absent commit', async () => {
    const s = sortSession();
    const first = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [], cause });
    const undone = await s.undo(first.ok ? first.commit!.id : '');
    expect(undone.ok).toBe(true);
    expect(undone.ok && undone.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(2);
  });

  it('an undo of any other commit is planned as before', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
    const res = await s.undo(s.log.records[0]!.id);
    expect(!res.ok && res.gap.detail).toContain('this commit is inert');
    expect((await s.undo('nope')).ok).toBe(false);
  });

  it('a step back restores the earlier order, and a branch keeps its own', async () => {
    const s = sortSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Home', cause });
    const first = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'name', dir: 'asc' }], cause });
    const head = s.head!;
    expect(s.seek(first.ok ? first.commit!.id : '').ok).toBe(true);
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
    expect(s.seek(base.ok ? base.commit!.id : '').ok).toBe(true);
    expect(await sortOf(s, 'table')).toBeUndefined();
    const main = s.paths()[0]!.name;
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'category', dir: 'desc' }], cause });
    const fork = s.paths().find((p) => p.active)!.name;
    expect(s.switchPath(main).ok).toBe(true);
    expect(s.head).toBe(head);
    expect(await sortOf(s, 'table')).toEqual([{ field: 'name', dir: 'asc', absent: 'last' }]);
    expect(s.switchPath(fork).ok).toBe(true);
    expect(await sortOf(s, 'table')).toEqual([{ field: 'category', dir: 'desc', absent: 'last' }]);
  });
});

describe('S4 — a replay restores the order; a bring-over re-lands it', () => {
  it('a replay of the log serves the same sort', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'asc', absent: 'first' }], cause });
    const t = sortSession();
    expect((await t.replay(s.log.records)).ok).toBe(true);
    expect(await sortOf(t, 'table')).toEqual([{ field: 'price', dir: 'asc', absent: 'first' }]);
  });

  it('a bring-over re-lands the recorded order through the sort door', async () => {
    const s = sortSession();
    const base = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Home', cause });
    const sorted = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    s.seek(base.ok ? base.commit!.id : '');
    await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Office', cause });
    expect(await sortOf(s, 'table')).toBeUndefined();
    const brought = await s.bringOver(sorted.ok ? sorted.commit!.id : '');
    expect(brought.ok && brought.commit!.viewId).toBe('layout:sort:table');
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
  });

  it('a recorded sort this version cannot read is not brought over', async () => {
    const t = sortSession();
    expect((await t.replay([await craftedSort('table', 'by price')])).ok).toBe(true);
    const res = await t.bringOver(t.log.records[0]!.id);
    expect(!res.ok && res.gap.detail).toBe('the sort in this step is not one this version can read, so it cannot be landed again');
  });
});

describe('S5 — every refusal is a sentence, and nothing lands', () => {
  const cases: [string, unknown, string][] = [
    ['not a list', { field: 'price', dir: 'desc' }, 'the sort is not a list (it is an object)'],
    ['too many keys', Array.from({ length: 9 }, (_, i) => ({ field: `c${i}`, dir: 'asc' })), 'the sort holds 9 keys — at most 8'],
    ['a key with another part', [{ field: 'price', dir: 'desc', desc: true }], 'sort[0] holds a key a sort key does not have: "desc"'],
    ['a key that is not an object', ['price'], 'sort[0] is not a plain object (it is text)'],
    ['no field', [{ dir: 'asc' }], 'sort[0].field names the column to sort by, as a non-empty string'],
    ['an empty field', [{ field: '', dir: 'asc' }], 'sort[0].field names the column to sort by'],
    ['no direction', [{ field: 'price' }], 'sort[0].dir is "asc" or "desc"'],
    ['a boolean direction', [{ field: 'price', dir: true }], 'sort[0].dir is "asc" or "desc"'],
    ['a wrong absent', [{ field: 'price', dir: 'asc', absent: 'middle' }], 'sort[0].absent, when given, is "first" or "last"'],
    ['a column the table lacks', [{ field: 'weight', dir: 'asc' }], 'view "table" has no column "weight" to sort by'],
    ['a column twice', [{ field: 'price', dir: 'asc' }, { field: 'price', dir: 'desc' }], 'the sort names "price" twice; each column is one key'],
  ];
  it.each(cases)('%s', async (_name, sort, sentence) => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: sort as never, cause });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.rejection.detail).toContain(sentence);
    expect(s.log.records).toHaveLength(0);
  });

  it('a getter in a key is refused without being run', async () => {
    const s = sortSession();
    let ran = false;
    const key = { field: 'price', get dir() { ran = true; return 'asc'; } };
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [key] as never, cause });
    expect(!res.ok && res.rejection.detail).toContain('sort[0].dir is a getter, not a value');
    expect(ran).toBe(false);
  });

  it('a window and a sort in one navigate are two acts', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, window: { x: null }, cause });
    expect(!res.ok && res.rejection.detail).toBe('one navigate asks for a window or a sort, not both: send them as two acts');
    expect(s.log.records).toHaveLength(0);
  });

  it('a sort belongs to a declared view: not a layout scope, an unknown view or a layer', async () => {
    const s = sortSession();
    const scope = await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', sort: byPrice, cause });
    expect(!scope.ok && scope.rejection.detail).toBe('a sort belongs to a declared view; "layout:dashboard" is a layout scope');
    const unknown = await s.dispatch({ verb: 'navigate', viewId: 'nowhere', sort: byPrice, cause });
    expect(!unknown.ok && unknown.rejection.code).toBe('needs-view');
    const n = buildDashboard(makeNetworkDef()).createSession();
    const layer = await n.dispatch({ verb: 'navigate', viewId: 'net~nodes', sort: [], cause });
    expect(!layer.ok && layer.rejection.detail).toBe('a sort belongs to a view, not to the layer "net~nodes"');
    const layered = await n.dispatch({ verb: 'navigate', viewId: 'net', sort: [], cause });
    expect(!layered.ok && layered.rejection.detail).toBe('view "net" is drawn in layers; a sort on a layered view is not in this version');
    expect(s.log.records).toHaveLength(0);
    expect(n.log.records).toHaveLength(0);
  });

  it('a sort too long to record is refused', async () => {
    const long = 'p'.repeat(120);
    const rows = (sortDef().data['data'] as { rows: Record<string, unknown>[] }).rows.map((r) => ({ ...r, [`${long}1`]: 1, [`${long}2`]: 2, [`${long}3`]: 3, [`${long}4`]: 4 }));
    const s = buildDashboard({ ...sortDef(), data: { data: { rows } } }).createSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [1, 2, 3, 4].map((n) => ({ field: `${long}${n}`, dir: 'asc' as const })), cause });
    expect(!res.ok && res.rejection.detail).toBe('this sort is too long to record (more than 500 characters with its column names)');
  });

  it('a table the engine cannot read refuses the sort in the engine’s words', async () => {
    const s = buildDashboard(sortDef()).createSession({ defaultTable: 'ghost-table' });
    const res = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.rejection.code).toBe('needs-backend-data');
  });
});

describe('S6 — one door and one judge, on the write side and the read side', () => {
  it('the plain layout door refuses the sort scope, naming the sort door', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'layout:sort:table', field: 'sort', value: '[]', cause });
    expect(!res.ok && res.rejection.detail).toBe('the "sort" prop of a "sort:" layout scope is reserved for a view\'s sort: set it with navigate on the view ("table") with sort: [{ field, dir }]');
    expect(s.log.records).toHaveLength(0);
  });

  it('any other prop under a sort scope is the plain layout note it always was, served in the layouts beside a typed sort', async () => {
    const s = sortSession();
    expect((await s.dispatch({ verb: 'navigate', viewId: 'layout:sort:table', field: 'preset', value: 'grid', cause })).ok).toBe(true);
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect((await s.overview()).layouts).toEqual({ 'sort:table': { preset: 'grid' } });
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
  });

  it('an old log’s free-form note under a sort scope replays, is served, is no sort, and is brought over as the note it is', async () => {
    const t = sortSession();
    expect((await t.replay([await craftedNote('table', 'preset', 'grid')])).ok).toBe(true);
    expect((await t.overview()).layouts).toEqual({ 'sort:table': { preset: 'grid' } });
    const view = await viewOf(t, 'table');
    expect('sort' in view || 'sortNote' in view).toBe(false);
    expect(sortWords(t.log.records[0]!)).toBeUndefined();
    // inert, as every plain layout note is to undo
    expect((await t.undo(t.log.records[0]!.id)).ok).toBe(false);
    await t.dispatch({ verb: 'navigate', viewId: 'layout:sort:table', field: 'preset', value: 'flow', cause });
    const brought = await t.bringOver(t.log.records[0]!.id);
    expect(brought.ok && brought.commit!.viewId).toBe('layout:sort:table');
    expect((await t.overview()).layouts).toEqual({ 'sort:table': { preset: 'grid' } });
  });

  it('a stored sort this version cannot read is served as no sort and a sentence; a new sort replaces it', async () => {
    const t = sortSession();
    expect((await t.replay([await craftedSort('table', '{"price":"desc"}')])).ok).toBe(true);
    const view = await viewOf(t, 'table');
    expect('sort' in view).toBe(false);
    expect(view.sortNote).toBe("a sort is recorded for this view that this version cannot read, so its rows are shown in the table's own order");
    await t.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect('sortNote' in (await viewOf(t, 'table'))).toBe(false);
  });

  it('a stored sort naming a column the table lacks is not applied, and the note names it', async () => {
    const t = sortSession();
    expect((await t.replay([await craftedSort('table', '[{"field":"weight","dir":"asc","absent":"last"}]')])).ok).toBe(true);
    const view = await viewOf(t, 'table');
    expect('sort' in view).toBe(false);
    expect(view.sortNote).toBe('the sort recorded for this view is not one it can take (view "table" has no column "weight" to sort by), so its rows are shown in the table\'s own order');
  });

  it('a stored sort on a layered view is not applied', async () => {
    const source = buildDashboard(makeNetworkDef()).createSession();
    await source.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
    const [real] = source.log.records;
    const t = buildDashboard(makeNetworkDef()).createSession();
    expect((await t.replay([{ ...real!, viewId: 'layout:sort:net', field: 'sort', value: '[{"field":"id","dir":"asc","absent":"last"}]', clientViewIds: ['layout:sort:net'] }])).ok).toBe(true);
    const view = (await t.overview()).views.find((v) => v.viewId === 'net')!;
    expect('sort' in view).toBe(false);
    expect(view.sortNote).toContain('a sort on a layered view is not in this version');
  });

  it.each([
    ['not JSON', 'by price'],
    ['not a list', '{}'],
    ['a key that is a list', '[["price"]]'],
    ['a key with a fourth part', '[{"field":"price","dir":"asc","absent":"last","x":1}]'],
    ['a key with no absent', '[{"field":"price","dir":"asc","x":1}]'],
    ['an empty field', '[{"field":"","dir":"asc","absent":"last"}]'],
    ['a wrong direction', '[{"field":"price","dir":"up","absent":"last"}]'],
    ['a wrong absent', '[{"field":"price","dir":"asc","absent":"never"}]'],
    ['a column twice', '[{"field":"price","dir":"asc","absent":"last"},{"field":"price","dir":"desc","absent":"last"}]'],
    ['too many keys', JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ field: `c${i}`, dir: 'asc', absent: 'last' })))],
    ['a null key', '[null]'],
  ])('a stored value that is %s is never served as a sort', async (_name, value) => {
    const t = sortSession();
    expect((await t.replay([await craftedSort('table', value)])).ok).toBe(true);
    const view = await viewOf(t, 'table');
    expect('sort' in view).toBe(false);
    expect(view.sortNote).toContain('cannot read');
  });
});

describe('S8 — a sort is recorded only on a view that orders its rows', () => {
  const BAR = 'view "bar" is drawn as a "bar" chart, which does not order its rows; a sort is recorded on a view of a kind that does ("table") or on one that declares no encoding';

  it('a sort on a bar chart is refused in words and lands nothing', async () => {
    const s = sortSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'bar', sort: byPrice, cause });
    expect(!res.ok && res.rejection.detail).toBe(BAR);
    expect(s.log.records).toHaveLength(0);
    expect('sort' in (await viewOf(s, 'bar'))).toBe(false);
  });

  it('clearing a bar chart that has no sort lands nothing and is not refused', async () => {
    const s = sortSession();
    expect((await s.dispatch({ verb: 'navigate', viewId: 'bar', sort: [], cause })).ok).toBe(true);
    expect(s.log.records).toHaveLength(0);
  });

  it('an older record’s sort on a bar chart is not applied, says why, and can be cleared', async () => {
    const t = sortSession();
    expect((await t.replay([await craftedSort('bar', '[{"field":"price","dir":"desc","absent":"last"}]')])).ok).toBe(true);
    const view = await viewOf(t, 'bar');
    expect('sort' in view).toBe(false);
    expect(view.sortNote).toBe(`the sort recorded for this view is not one it can take (${BAR}), so it is not applied`);
    expect(landed(await t.dispatch({ verb: 'navigate', viewId: 'bar', sort: [], cause })).value).toBe('[]');
    expect('sortNote' in (await viewOf(t, 'bar'))).toBe(false);
  });

  it('a view declared as a table takes a sort', async () => {
    const def = sortDef();
    const s = buildDashboard({ ...def, encodings: [...def.encodings!, { viewId: 'table', chartKind: 'table', channels: ['x'], initial: { x: 'name' } }] }).createSession();
    expect(landed(await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause })).field).toBe('sort');
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
  });
});

describe('S9 — the order the view already has lands nothing', () => {
  it('sort A, sort B, step back to A, undo B: nothing lands, and the answer carries no commit', async () => {
    const s = sortSession();
    const a = landed(await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause }));
    const b = landed(await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'name', dir: 'asc' }], cause }));
    expect(s.seek(a.id).ok).toBe(true);
    const undone = await s.undo(b.id);
    expect(undone.ok).toBe(true);
    expect(undone.ok && undone.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(2);
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
  });

  it('a bring-over of the sort in force lands nothing', async () => {
    const s = sortSession();
    const a = landed(await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause }));
    const brought = await s.bringOver(a.id);
    expect(brought.ok && brought.commit).toBeUndefined();
    expect(s.log.records).toHaveLength(1);
  });

  it('asking again for the order in force lands nothing; with an approval it has no commit to approve', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    const again = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: [{ field: 'price', dir: 'desc', absent: 'last' }], cause });
    expect(again.ok && again.commit).toBeUndefined();
    const approved = await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause }, { approval: { by: 'user', approver: 'reviewer-7' } });
    expect(!approved.ok && approved.rejection.detail).toContain('a sort the view already has lands none');
    expect(s.log.records).toHaveLength(1);
  });
});

describe('S10 — a sort is no selection, and never the clear of several', () => {
  it('a clear of every selection lands its one commit and keeps the sort, whose words stay its own', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Home', cause });
    await s.dispatch({ verb: 'select', viewId: 'table', field: 'name', value: 'Lamp', cause });
    const sorted = landed(await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause }));
    const cleared = landed(await s.dispatch(clearAllAction(cause)));
    expect(cleared.viewId).toBe(CLEAR_ALL_VIEW_ID);
    expect(isClearAll(cleared)).toBe(true);
    expect(sortWords(cleared)).toBeUndefined();
    expect(isClearAll(sorted)).toBe(false);
    expect('clears' in sorted).toBe(false);
    expect((await s.overview()).activeSelections).toEqual([]);
    expect(await sortOf(s, 'table')).toEqual([{ field: 'price', dir: 'desc', absent: 'last' }]);
    expect(commitWords(sorted)).toBe('sorted table by price, highest first, missing last');
  });

  it('a sort record carrying `clears` is refused on the way in; the reserved id has no sort', async () => {
    const forged = { ...(await craftedSort('table', '[]')), clears: [{ viewId: 'bar', kind: 'point', field: 'category' }, { viewId: 'table', kind: 'point', field: 'name' }] } as CommitRecord;
    const t = sortSession();
    expect((await t.replay([forged])).ok).toBe(false);
    expect(t.log.records).toHaveLength(0);
    const res = await t.dispatch({ verb: 'navigate', viewId: CLEAR_ALL_VIEW_ID, sort: byPrice, cause });
    expect(res.ok).toBe(false);
    expect(t.log.records).toHaveLength(0);
  });
});

describe('S7 — a sort filters nothing', () => {
  it('every count and every selected row is what it was', async () => {
    const s = sortSession();
    await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Home', cause });
    const read = async () => ({
      rows: (await s.selectedRows()).map((r) => r['id']),
      counts: (await s.overview({ rowCounts: true })).views.map((v) => [v.viewId, v.rowCount]),
    });
    const before = await read();
    await s.dispatch({ verb: 'navigate', viewId: 'table', sort: byPrice, cause });
    expect(await read()).toEqual(before);
  });
});

/** A sort commit holding `value`, made by hand: the layout note's bytes with the sort's identity. */
async function craftedSort(viewId: string, value: string): Promise<CommitRecord> {
  return craftedNote(viewId, 'sort', value);
}

/** A layout note under `sort:<viewId>` with any prop, made by hand — as an older writer could have landed it. */
async function craftedNote(viewId: string, field: string, value: string): Promise<CommitRecord> {
  const s = sortSession();
  await s.dispatch({ verb: 'navigate', viewId: 'layout:dashboard', field: 'preset', value: 'grid', cause });
  const [real] = s.log.records;
  const id = `layout:sort:${viewId}`;
  return { ...real!, viewId: id, field, value, clientViewIds: [id] };
}
