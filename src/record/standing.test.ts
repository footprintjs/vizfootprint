import { describe, expect, it } from 'vitest';
import type { BuiltinAnalysisDecl } from '../def/index.js';
import type { DashboardDef } from '../def/types.js';
import { calculationOf } from './calculation.js';
import { Dashboard } from './dashboard.js';
import { logOf, picked, ran, said, type HandStep } from './logs.coverage.helpers.js';
import { Standing } from './standing.js';
import { startOf } from './start.js';

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', day: 'Mon', cups: 2 }] }, shops: { columns: { id: {} } }, busy: { columns: { id: {} }, filledBy: 'busiest' } },
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x'], initial: { x: 'day' } }],
  links: [{ source: 'bars', kind: 'point', target: 'dots', response: 'highlight' }],
  prose: [{ viewId: 'bars', slots: { title: { text: 'Cups by day', author: { kind: 'human', by: 'Kim' } } } }],
};
const twice = (name = 'twice'): BuiltinAnalysisDecl => ({ builtin: 'formula', table: 'sales', name, expression: 'cups * 2' });
const cut: BuiltinAnalysisDecl = { builtin: 'aggregate', table: 'sales', name: 'by_day', ops: 1, groupBy: ['day'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cups' }] } }] };
const onCut: BuiltinAnalysisDecl = { builtin: 'formula', table: 'by_day', name: 'half', expression: 'total / 2' };

/** What each step changes, as `key` or `-key`, and what stands after the last one. */
function after(...steps: readonly HandStep[]) {
  const dashboard = new Dashboard(DEF);
  const start = startOf(dashboard);
  const standing = new Standing(dashboard, start);
  const changes = logOf(...steps).map((commit) => standing.land(commit, calculationOf(commit, dashboard)).map(([key, entry]) => (entry === undefined ? `-${key}` : key)));
  return { standing, changes, start };
}

describe('what a step changes', () => {
  it('is the pick on its chart, and a clear takes that away. A second clear finds nothing there', () => {
    const { changes, standing } = after(picked('bars', 'day', 'Mon'), picked('bars', 'day', null), picked('bars', 'day', null));
    expect(changes).toEqual([['selection:bars'], ['-selection:bars'], []]);
    expect(standing.at('selection:bars')).toBeUndefined();
  });

  it('is every pick that a clear of all took away', () => {
    const clears = (['bars', 'dots'] as const).map((viewId) => ({ viewId, kind: 'point' as const, field: 'day' }));
    const { changes, standing } = after(picked('bars', 'day', 'Mon'), picked('dots', 'day', 'Tue'), picked('selections:clear', '*', null, { clears }));
    expect(changes[2]).toEqual(['-selection:bars', '-selection:dots']);
    expect([...standing.picks]).toEqual([]);
  });

  it('is nothing where there is nothing to take away', () => {
    expect(after(picked('bars', 'day', null), said('dots', null), said('bars', null), { viewId: 'link:bars:point→dots', field: 'response', value: null }).changes).toEqual([[], [], [], []]);
  });

  it('is what the definition declares again, where somebody takes an edit back', () => {
    const own = { text: 'Mine', author: { kind: 'human', by: 'Kim' } };
    const link = { source: 'bars', kind: 'point', target: 'dots', response: 'filter' };
    const { changes, standing, start } = after(said('bars', own), said('bars', null), { viewId: 'link:bars:point→dots', field: 'response', value: link }, { viewId: 'link:bars:point→dots', field: 'response', value: null });
    expect(changes).toEqual([['prose:bars:title'], ['prose:bars:title'], ['link:bars:point→dots'], ['link:bars:point→dots']]);
    for (const key of ['prose:bars:title', 'link:bars:point→dots']) expect(standing.at(key)).toBe(start.get(key));
  });

  it('is nothing for a note, an arrangement of the screen or an assistant’s chart', () => {
    expect(after({ viewId: 'annotation:kim', field: 's1', value: 'look' }, { viewId: 'layout:dashboard', field: 'columns', value: '2' }, { viewId: 'chart:one', field: '__chart__', value: '{}' }).changes).toEqual([[], [], []]);
  });
});

describe('the links in force', () => {
  const link = (source: string, target: string, response: string | null) => ({ viewId: `link:${source}:point→${target}`, field: 'response', value: response === null ? null : { source, kind: 'point', target, response } });
  it('are the declared ones in their places, and after them those that steps made. One that went and comes again is the last', () => {
    const held = (...steps: readonly HandStep[]) => [...after(...steps).standing.links].map(([key, { response }]) => `${key} ${response}`);
    expect(held()).toEqual(['link:bars:point→dots highlight']);
    const two = [link('dots', 'bars', 'filter'), link('bars', 'map', 'filter'), link('bars', 'dots', 'none')];
    expect(held(...two)).toEqual(['link:bars:point→dots none', 'link:dots:point→bars filter', 'link:bars:point→map filter']);
    expect(held(...two, link('bars', 'dots', null), link('dots', 'bars', null))).toEqual(['link:bars:point→dots highlight', 'link:bars:point→map filter']);
    expect(held(...two, link('dots', 'bars', null), link('dots', 'bars', 'mirror'))).toEqual(['link:bars:point→dots none', 'link:bars:point→map filter', 'link:dots:point→bars mirror']);
  });
});

describe('who wrote a key', () => {
  it('is the last step that did, also one that took it away', () => {
    const { standing } = after(picked('bars', 'day', 'Mon'), picked('dots', 'day', 'Mon'), picked('bars', 'day', null));
    expect(standing.keysOf('s1')).toEqual(['selection:bars']);
    expect(standing.wroteLast('s1', 'selection:bars')).toBe(false);
    expect(standing.wroteLast('s3', 'selection:bars')).toBe(true);
    expect(standing.wroteLast('s2', 'selection:dots')).toBe(true);
    expect(standing.keysOf('s17')).toBeUndefined();
  });
});

describe('whether something stood since a step', () => {
  it('is no where a step after it wrote that key, or took it away', () => {
    const { standing } = after(picked('bars', 'day', 'Mon'), picked('dots', 'day', 'Mon'), picked('bars', 'day', null));
    expect(['s1', 's2', 's3'].map((id) => standing.stoodSince(id, 'selection:bars'))).toEqual([false, false, true]);
    expect(['s1', 's2', 's3'].map((id) => standing.stoodSince(id, 'selection:dots'))).toEqual([false, true, true]);
    expect(standing.stoodSince('s1', 'encoding:bars:x')).toBe(true); // no step wrote that
  });
});

describe('the picks in force', () => {
  it('are the last one of every chart, in the order in which a session holds them', () => {
    const { standing } = after(picked('bars', 'day', 'Mon'), picked('dots', 'cups', [1, 5]), picked('bars', 'cups', [2, 3]));
    expect([...standing.picks]).toMatchObject([{ viewId: 'bars', fields: ['cups'], table: 'sales' }, { viewId: 'dots', fields: ['cups'], table: 'sales' }]);
  });

  it('can still be asked for as they were after an earlier step', () => {
    const { standing } = after(picked('bars', 'day', 'Mon'), picked('dots', 'cups', [1, 5]), ran('double', { def: twice() }), picked('bars', 'heat', 3), picked('dots', 'cups', null));
    const then = (id: string) => [...standing.picksAfter(id)].map(({ viewId, fields }) => `${viewId} ${fields}`);
    expect(['s1', 's2', 's3', 's4', 's5'].map(then)).toEqual([['bars day'], ['bars day', 'dots cups'], ['bars day', 'dots cups'], ['bars heat', 'dots cups'], ['bars heat']]);
  });

  it('name both columns of a pick on two', () => {
    const { standing } = after(picked('dots', 'day × cups', ['Mon', [1, 5]], { kind: 'cell', fields: ['day', 'cups'] }));
    expect([...standing.picks]).toMatchObject([{ fields: ['day', 'cups'] }]);
  });

  it('stay as they are after a pick or a clear that no session counts: on a chart that the definition lacks, or on a name that a session keeps', () => {
    const { standing, changes } = after(picked('bars', 'day', 'Mon'), ...(['x', null] as const).flatMap((value) => [picked('bars', 'pValue', value), picked('pie', 'day', value)]));
    expect(changes).toEqual([['selection:bars'], [], [], [], []]);
    expect([...standing.picks]).toMatchObject([{ viewId: 'bars', fields: ['day'] }]);
    expect(standing.at('selection:bars')).toMatchObject({ commitId: 's1' });
    expect(standing.wroteLast('s1', 'selection:bars')).toBe(true);
  });
});

describe('what a calculation leaves behind', () => {
  it('is its column, on the table that takes it', () => {
    const { standing, changes } = after(ran('double', { def: twice() }), ran('own', { table: 'shops', landsOn: 'sales', lands: ['rank'] }));
    expect(changes).toEqual([['analysis:double', 'column:sales:twice'], ['analysis:own', 'column:sales:rank']]);
    expect(standing.at('column:sales:twice')).toEqual({ kind: 'column', table: 'sales', name: 'twice', analysisId: 'double', commitId: 's1' });
    expect(standing.madeOn('sales')).toEqual(['twice', 'rank']);
    expect(standing.madeOn('shops')).toEqual([]);
  });

  it('is its table, with the columns that its record names and no others', () => {
    const { standing, changes } = after(ran('cut', { def: cut }));
    expect(changes).toEqual([['analysis:cut', 'table:by_day']]);
    expect(standing.at('table:by_day')).toEqual({ kind: 'table', name: 'by_day', analysisId: 'cut', commitId: 's1' });
    expect(standing.makerOf('by_day')).toBe('s1');
    expect(['day', 'total', 'half'].map((name) => standing.column('by_day', name))).toEqual(['own', 'own', 'absent']);
  });

  it('is the table that the definition says it fills', () => {
    const { standing, changes } = after(ran('busiest', { lands: [] }));
    expect(changes).toEqual([['analysis:busiest', 'table:busy']]);
    expect(['id', 'cups'].map((name) => standing.column('busy', name))).toEqual(['own', 'untold']);
  });

  it('is a table without the columns that steps had added to the one before', () => {
    const { standing, changes } = after(ran('cut', { def: cut }), ran('half', { table: 'by_day', def: onCut }), ran('cut', { def: cut }));
    expect(changes.slice(1)).toEqual([['analysis:half', 'column:by_day:half'], ['analysis:cut', '-column:by_day:half', 'table:by_day']]);
    expect(standing.madeOn('by_day')).toEqual([]);
    expect(standing.makerOf('by_day')).toBe('s3');
  });

  it('is no table that the definition has come to declare: a session reads that one', () => {
    const { standing, changes } = after(ran('cut', { def: { ...cut, name: 'shops' } as BuiltinAnalysisDecl }));
    expect(changes).toEqual([['analysis:cut']]);
    expect(standing.makerOf('shops')).toBeUndefined();
  });

  it('is no column that the table has of its own, none on a table that is not there, and nothing for a commit whose id cannot name a place', () => {
    const { changes } = after(ran('double', { def: twice('cups') }), ran('half', { table: 'by_day', def: onCut }), ran('double', { def: twice() }, { id: 'a@b' }));
    expect(changes).toEqual([['analysis:double'], ['analysis:half'], ['analysis:double']]);
  });
});

describe('a column of a table', () => {
  it('was made by a step, is the table’s own, is not there, or nobody can tell', () => {
    const { standing } = after(ran('double', { def: twice() }));
    expect(['twice', 'cups', 'rank'].map((name) => standing.column('sales', name))).toEqual(['made', 'own', 'absent']);
    expect(['id', 'city'].map((name) => standing.column('shops', name))).toEqual(['own', 'untold']);
    expect(standing.column('nowhere', 'id')).toBe('untold');
  });
});

describe('a step that does not say what it made', () => {
  it('leaves open what is on its table: a column there may be new, or made again', () => {
    const { standing } = after(ran('double', { def: twice() }), ran('own', { table: 'shops', landsOn: 'sales' }));
    expect(standing.column('sales', 'rank')).toBe('untold');
    expect(standing.mayBeMadeAgain('column:sales:twice')).toBe(true);
    expect(['sales', 'shops', undefined].map((table) => standing.mayHoldUnnamed(table))).toEqual([true, false, false]);
  });

  it('leaves everything open where nobody can say on which table: also which tables there are', () => {
    for (const unread of [ran('next', { def: { builtin: 'forecast' } as never }), ran('next', {}, { value: 'next' })]) {
      const { standing } = after(ran('double', { def: twice() }), ran('cut', { def: cut }), unread);
      expect(['sales', 'by_day'].map((table) => standing.column(table, 'rank'))).toEqual(['untold', 'untold']);
      expect(['column:sales:twice', 'table:by_day', 'analysis:double'].map((key) => standing.mayBeMadeAgain(key))).toEqual([true, true, false]);
      expect(standing.mayHoldUnnamed()).toBe(true);
    }
  });

  it('leaves a table alone whose rows a later step makes: they are new', () => {
    const unread = ran('next', { def: { builtin: 'forecast' } as never });
    const { standing } = after(ran('cut', { def: cut }), unread, ran('cut', { def: cut }));
    expect(['sales', 'by_day'].map((table) => standing.column(table, 'rank'))).toEqual(['untold', 'absent']);
    expect(['sales', 'by_day', undefined].map((table) => standing.mayHoldUnnamed(table))).toEqual([true, false, true]);
    expect(after(unread, ran('cut', { def: cut }), unread).standing.column('by_day', 'rank')).toBe('untold');
  });

  it('is settled for a column or a table by the next step that names it', () => {
    const { standing } = after(ran('double', { def: twice() }), ran('own'), ran('double', { def: twice() }), ran('cut', { def: cut }), ran('own', { table: 'by_day' }), ran('cut', { def: cut }));
    expect(standing.mayBeMadeAgain('column:sales:twice')).toBe(false);
    expect(standing.mayHoldUnnamed('by_day')).toBe(false);
    expect(standing.column('by_day', 'half')).toBe('absent');
  });
});
