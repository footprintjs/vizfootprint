/**
 * A DIRECTED WALK FROM THE ACT TO EVERY READER OF ITS RECORD, on one small
 * bakery: the commit, the rows it keeps, a saved selection, an undo, a path
 * brought over, a replay, and the words a person reads. The name `downstream`
 * must arrive at each of them, and never as `component` or as nothing.
 */
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { Cause } from '../cause/index.js';
import { buildDashboard } from '../def/index.js';
import type { DashboardDef, RelationDecl } from '../def/index.js';
import type { WalkAsk } from '../data/index.js';
import { logFeatures } from '../branches/index.js';
import { actSentence, type ActToSay } from './orderedHistory/sentence/actSentence.js';
import { commitWords } from './orderedHistory/sentence/commitWords.js';

const STEPS = [
  { uses: 'flour', makes: 'dough', minutes: 15 },
  { uses: 'water', makes: 'dough', minutes: 5 },
  { uses: 'dough', makes: 'bread', minutes: 40 },
  { uses: 'dough', makes: 'pizza', minutes: 12 },
  { uses: 'bread', makes: 'toast', minutes: 3 },
];
const ITEMS = ['flour', 'water', 'dough', 'bread', 'pizza', 'toast', 'jam'].map((item) => ({ item }));
const by: Cause = { requestedBy: 'user', computedBy: 'user' };
const relation = (column: string, end?: 'source' | 'target'): RelationDecl => ({ from: { table: 'steps', column }, to: { table: 'items', column: 'item' }, ...(end && { end }) });
const POINTED = [relation('uses', 'source'), relation('makes', 'target')];
const PLAIN = [relation('uses'), relation('makes')];

const bakery = (relations: readonly RelationDecl[] = POINTED, extra: Partial<DashboardDef> = {}) =>
  buildDashboard({
    data: { items: { rows: ITEMS, key: 'item' }, steps: { rows: STEPS } },
    actors: { recipe: { actor: 'user' }, times: { actor: 'user' } },
    encodings: [
      { viewId: 'recipe', chartKind: 'table', channels: ['x'] },
      { viewId: 'times', chartKind: 'table', channels: ['x'] },
    ],
    capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'neighbourhood'] }],
    defaultTable: 'steps',
    relations,
    ...extra,
  }).createSession();
type Session = ReturnType<typeof bakery>;
const walk = (s: Session, derivation: WalkAsk['derivation'], seed: unknown = 'dough', field = 'uses') =>
  s.dispatch({ verb: 'select', viewId: 'recipe', field, seed, walk: { derivation }, cause: by });
const DOWN = { seed: 'dough', derivation: 'downstream', hops: 2, ids: ['dough', 'bread', 'pizza', 'toast'] };
const UP = { seed: 'dough', derivation: 'upstream', hops: 1, ids: ['dough', 'flour', 'water'] };

describe('one act, one commit, the edges it walked', () => {
  it('downstream keeps everything the seed leads to, upstream everything that leads to it', async () => {
    const s = bakery();
    const down = await walk(s, 'downstream');
    expect(down.ok && down.commit).toMatchObject({ kind: 'neighbourhood', field: 'uses ↔ makes', fields: ['uses', 'makes'], value: DOWN });
    expect(await s.selectedRows('steps')).toEqual(STEPS.slice(2));
    const up = await walk(s, 'upstream');
    expect(up.ok && up.commit?.value).toEqual(UP);
    expect(await s.selectedRows('steps')).toEqual(STEPS.slice(0, 2));
    expect((await s.overview()).activeSelections).toMatchObject([{ kind: 'neighbourhood', value: UP }]);
  });

  it('a gesture on either column, over relations declared in either order, walks the same way', async () => {
    for (const relations of [POINTED, [...POINTED].reverse()]) {
      for (const field of ['uses', 'makes']) {
        const res = await walk(bakery(relations), 'downstream', 'dough', field);
        expect(res.ok && res.commit?.value).toEqual(DOWN);
      }
    }
  });

  it('walks the rows the other selections left', async () => {
    const s = bakery();
    await s.dispatch({ verb: 'filter', viewId: 'times', field: 'minutes', range: [10, null], cause: by });
    const res = await walk(s, 'downstream');
    expect(res.ok && res.commit?.value).toEqual({ ...DOWN, hops: 1, ids: ['dough', 'bread', 'pizza'] });
  });

  it('one step needs no walk: a point on the target column is what leads straight to it, on the source column what it leads straight to', async () => {
    const s = bakery();
    await s.dispatch({ verb: 'select', viewId: 'recipe', field: 'makes', value: 'dough', cause: by });
    expect(await s.selectedRows('steps')).toEqual(STEPS.slice(0, 2));
    await s.dispatch({ verb: 'select', viewId: 'recipe', field: 'uses', value: 'dough', cause: by });
    expect(await s.selectedRows('steps')).toEqual(STEPS.slice(2, 4)); // not the toast, which is two steps away
  });
});

describe('a walk that needs a direction the edges do not declare', () => {
  it('is refused before a row is read, lands nothing, and both fixes it names work', async () => {
    const s = bakery(PLAIN);
    const refused = await walk(s, 'downstream');
    expect(refused).toMatchObject({
      ok: false,
      rejection: {
        code: 'guard-failed',
        detail: 'select.walk.derivation "downstream" follows each edge from its source to its target, and the relations of "uses" and "makes" do not say which is which; declare end: "source" on the relation the edges start from and end: "target" on the other, or ask for the "component", which follows an edge either way',
      },
    });
    expect(s.log.records).toHaveLength(0);
    // the first fix: declare the two ends
    expect((await walk(bakery(POINTED), 'downstream')).ok).toBe(true);
    // the second: ask for the component, on the same dashboard
    const whole = await walk(s, 'component');
    expect(whole.ok && whole.commit?.value).toMatchObject({ derivation: 'component', ids: ['dough', 'flour', 'water', 'bread', 'pizza', 'toast'] });
  });

  it('is refused on the one edge with no direction, where another edge of the dashboard has one', async () => {
    const data = { items: { rows: ITEMS, key: 'item' }, steps: { rows: STEPS }, pairs: { rows: [{ a: 'bread', b: 'jam' }] } };
    const pair = (column: string): RelationDecl => ({ from: { table: 'pairs', column }, to: { table: 'items', column: 'item' } });
    const s = bakery([...POINTED, pair('a'), pair('b')], { data, defaultTable: 'pairs' });
    const refused = await walk(s, 'upstream', 'bread', 'a');
    expect(refused).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: expect.stringContaining('the relations of "a" and "b" do not say which is which') } });
    // a name nobody knows is refused with the names this dashboard can run somewhere
    const unknown = await walk(s, 'lasso' as 'ego', 'bread', 'a');
    expect(unknown).toMatchObject({ rejection: { detail: expect.stringContaining('"ego", "path", "component", "upstream", "downstream"') } });
  });
});

describe('the name survives every copy of the record', () => {
  it('a saved selection asks the same walk again', async () => {
    const s = bakery();
    await walk(s, 'downstream');
    expect(s.saveSelection('made from dough', { live: 'all' }, 'user')).toMatchObject({ ok: true, saved: { conditions: [{ value: DOWN }] } });
    await s.dispatch({ verb: 'select', viewId: 'recipe', field: 'uses', seed: null, cause: by });
    const applied = await s.applySaved('made from dough', by);
    expect(applied.ok && applied.applied.map((c) => c.value)).toEqual([DOWN]);
  });

  it('a saved selection from a dashboard with a direction is refused on one without, before anything is touched', async () => {
    const s = bakery(PLAIN);
    await s.dispatch({ verb: 'select', viewId: 'times', field: 'uses', value: 'bread', cause: by });
    const conditions = [{ viewId: 'recipe', kind: 'neighbourhood' as const, field: 'uses ↔ makes', fields: ['uses', 'makes'] as [string, string], value: DOWN }];
    expect(s.saveSelection('made from dough', { conditions }, 'user').ok).toBe(true);
    const applied = await s.applySaved('made from dough', by);
    expect(applied).toMatchObject({ ok: false, rejected: expect.stringContaining('declare end: "source" on the relation the edges start from') });
    expect(s.log.records).toHaveLength(1); // the selection that was live is still the only act
  });

  it('a saved walk nobody knows is refused with the names this dashboard offers', async () => {
    for (const [relations, names] of [[POINTED, '"ego", "path", "component", "upstream", "downstream" —'], [PLAIN, '"ego", "path", "component" —']] as const) {
      const s = bakery(relations);
      const conditions = [{ viewId: 'recipe', kind: 'neighbourhood' as const, field: 'uses ↔ makes', fields: ['uses', 'makes'] as [string, string], value: { ...DOWN, derivation: 'lasso' } }];
      expect(s.saveSelection('odd walk', { conditions }, 'user').ok).toBe(true);
      expect(await s.applySaved('odd walk', by)).toMatchObject({ ok: false, rejected: expect.stringContaining(names) });
    }
  });

  it('a saved walk whose columns are no edge here is refused by the act itself', async () => {
    const s = bakery(POINTED);
    const conditions = [{ viewId: 'recipe', kind: 'neighbourhood' as const, field: 'minutes ↔ makes', fields: ['minutes', 'makes'] as [string, string], value: DOWN }];
    expect(s.saveSelection('odd pair', { conditions }, 'user').ok).toBe(true);
    expect(await s.applySaved('odd pair', by)).toMatchObject({ ok: false, rejected: expect.stringContaining('"steps.minutes" is not an endpoint') });
  });

  it('an undo of the clear, a path brought over and a replay each land the same walk', async () => {
    const s = bakery();
    const landed = await walk(s, 'downstream');
    const cleared = await s.dispatch({ verb: 'select', viewId: 'recipe', field: 'uses', seed: null, cause: by });
    if (!landed.ok || !cleared.ok) throw new Error('the acts did not land');
    const undone = await s.undo(cleared.commit!.id);
    expect(undone.ok && undone.commit?.value).toEqual(DOWN);

    s.seek(landed.commit!.id);
    s.newPathAt(landed.commit!.id, 'other');
    await s.dispatch({ verb: 'select', viewId: 'recipe', field: 'uses', seed: null, cause: by });
    const brought = await s.bringOver(landed.commit!.id);
    expect(brought.ok && brought.commit?.value).toEqual(DOWN);

    const other = bakery();
    expect((await other.replay(s.log.records)).ok).toBe(true);
    expect(other.log.records.map((r) => [r.value, r.predicateSQL])).toEqual(s.log.records.map((r) => [r.value, r.predicateSQL]));
  });

  it('a record is shown where no direction is declared: its rows are its recorded nodes', async () => {
    const s = bakery();
    await walk(s, 'downstream');
    const plain = bakery(PLAIN);
    expect((await plain.replay(s.log.records)).ok).toBe(true);
    expect(await plain.selectedRows('steps')).toEqual(STEPS.slice(2));
  });

  it('is named in the words of the step and in what a trace is made of', async () => {
    const s = bakery();
    await walk(s, 'downstream');
    await walk(s, 'upstream');
    await walk(s, 'component');
    expect(s.log.records.map((r) => commitWords(r))).toEqual([
      'dough and 3 more nodes (downstream, 2 hops)',
      'dough and 2 more nodes (upstream, 1 hop)',
      'dough and 5 more nodes (component, 2 hops)',
    ]);
    const [first] = s.log.records;
    const act: ActToSay = { kind: 'select', by: 'user', computedBy: 'user', viewId: 'recipe', field: first!.field, fields: first!.fields, value: first!.value };
    expect(actSentence(act)).toBe('user: dough and 3 more nodes (downstream, 2 hops)');
    expect(logFeatures(s.log.records).walkDerivations).toEqual(['component', 'downstream', 'upstream']);
  });
});

it('the runnable example in the guide answers what the guide says', async () => {
  const said = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const program = fileURLToPath(new URL('../../examples/directed-network.mjs', import.meta.url));
  try {
    await import(/* @vite-ignore */ program); // it checks its own four answers, and throws on a wrong one
    expect(JSON.parse(String(said.mock.calls.at(-1)?.[0]))['dough leads to']).toEqual(['dough > bread', 'dough > pizza', 'bread > toast']);
  } finally {
    said.mockRestore();
  }
});
