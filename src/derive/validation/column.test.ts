import { describe, it, expect } from 'vitest';
import type { NamedColumn } from '../../data/types.js';
import { judgeColumnBeforeRows, judgeExpr, judgeGroupFilter } from './column.js';

it('checks a reused expression against the current table’s declared types', () => {
  const expr = { op: 'mul', args: [{ col: 'size' }, { lit: 2 }] };
  expect(judgeExpr(expr, 'boxes', [{ name: 'size', type: 'number' }]).ok).toBe(true);
  expect(judgeExpr(expr, 'shirts', [{ name: 'size', type: 'string' }]).ok).toBe(false);
});

describe('a table without rows', () => {
  const col = (name: string) => ({ col: name });
  const op = (name: string, ...args: unknown[]) => ({ op: name, args });
  const judged = (expr: unknown, columns?: readonly NamedColumn[], groupBy: string[] = []) => judgeColumnBeforeRows({ ops: 1, kind: 'aggregate', expr, over: { groupBy } }, 'boxes', columns);

  it('says the type where the ops alone say it, and leaves it out where it waits on a column', () => {
    expect(judged(op('count', col('size')))).toEqual({ ok: true, type: 'number' });
    expect(judged(op('max', col('size')))).toEqual({ ok: true });
    expect(judged(op('max', col('size')), [{ name: 'size' }])).toEqual({ ok: true });
    expect(judged(op('max', col('size')), [{ name: 'size', type: 'date' }])).toEqual({ ok: true, type: 'date' });
    expect(judged(op('max', op('coalesce', { lit: null }, col('size'), { lit: 'none' })))).toEqual({ ok: true, type: 'string' });
    expect(judged(op('max', op('coalesce', { lit: null }, col('size'))))).toEqual({ ok: true });
  });

  it('refuses what no column could make right', () => {
    expect(judged(op('max', op('coalesce', col('size'), { lit: true })))).toMatchObject({ ok: false, problem: expect.stringContaining('puts its arguments in an order, and a boolean has none') });
    expect(judged(op('max', op('coalesce', col('size'), { lit: 1 }, { lit: 'none' })))).toMatchObject({ ok: false, problem: expect.stringContaining('ONE type') });
    expect(judged(op('add', op('count', col('size')), col('size')))).toMatchObject({ ok: false, problem: expect.stringContaining('reads "size" outside its reducers') });
    expect(judged(op('add', op('count', col('size')), col('size')), undefined, ['size'])).toEqual({ ok: true, type: 'number' });
  });

  it('judges a name wherever the columns are told, with a type or without', () => {
    expect(judged(op('sum', col('width')), [{ name: 'size' }])).toEqual({ ok: false, problem: 'this column reads "width", which table "boxes" does not have — it has size' });
    expect(judgeGroupFilter(op('eq', col('width'), { lit: 1 }), 'boxes', [{ name: 'size' }], 'where')).toMatchObject({ ok: false, problem: expect.stringContaining('where reads "width"') });
    expect(judgeGroupFilter(col('open'), 'boxes', undefined, 'where')).toEqual({ ok: true });
  });
});
