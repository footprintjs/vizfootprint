import { describe, expect, it } from 'vitest';
import { handedRowsRefusal, keyRefusal, placementDisagreement, planPlacement, rewrittenPlacement, sameRows } from './rowPlacement.js';
import type { Placing } from './rowPlacement.js';

const side = (table: string, rows: readonly Record<string, unknown>[], key = 'id') => ({ table, key, rows });

function placing(result: ReturnType<typeof planPlacement>): Placing {
  if (!('place' in result)) throw new Error(result.refusal);
  return result;
}

describe('planPlacement — the join by row key', () => {
  it('reads a key the way a row id is spelled: text, so the number 1 and the text "1" are one row', () => {
    const p = placing(planPlacement('a', side('from', [{ id: 1 }, { id: 2 }]), side('onto', [{ id: '2' }, { id: '1' }])));
    expect(p.place(['one', 'two'])).toEqual(['two', 'one']);
  });

  it('an empty key cell names no row: on the target it gets nothing, on the source its value is not written', () => {
    const p = placing(planPlacement('a', side('from', [{ id: null }, { id: 'x' }, {}]), side('onto', [{ id: 'x' }, { id: undefined }, { id: null }])));
    expect(p.place([1, 2, 3])).toEqual([2, null, null]);
    expect(p.placement).toEqual({ computedOver: 'from', landsOn: 'onto', keys: { computedOver: 'id', landsOn: 'id' }, rows: 3, placed: 1, missing: 2, unplaced: 2 });
  });

  it('two empty key cells are not a repeated key', () => {
    expect('place' in planPlacement('a', side('from', [{ id: null }, { id: null }]), side('onto', [{}, {}]))).toBe(true);
  });

  it('a value the run did not produce for its row lands as nothing, never as undefined', () => {
    const p = placing(planPlacement('a', side('from', [{ id: 'x' }, { id: 'y' }]), side('onto', [{ id: 'y' }, { id: 'x' }])));
    expect(p.place([7])).toEqual([null, 7]);
  });

  it('reads a key named like an Object.prototype member as a cell only when the row owns it', () => {
    const p = placing(planPlacement('a', side('from', [{ constructor: 'c' }], 'constructor'), side('onto', [{ constructor: 'c' }, {}], 'constructor')));
    expect(p.place([5])).toEqual([5, null]);
  });

  it('names the key a repeat is about, and how many rows hold it', () => {
    const result = planPlacement('a', side('from', [{ k: 'x' }], 'k'), side('onto', [{ k: 'x' }, { k: 'y' }, { k: 'x' }, { k: 'x' }], 'k'));
    expect(result).toEqual({ refusal: expect.stringContaining('table "onto" holds the key "x" (column "k") on 3 rows') as unknown });
  });
});

describe('keyRefusal — judged from the declarations alone', () => {
  it('says nothing when both sides declare a key', () => {
    expect(keyRefusal('a', { table: 'from', key: 'id' }, { table: 'onto', key: 'id' })).toBeUndefined();
  });

  it('names what was asked, why it cannot be placed, and what would make it work', () => {
    expect(keyRefusal('a', { table: 'from', key: undefined }, { table: 'onto', key: 'id' })).toBe(
      'analysis "a" was run over table "from" and lands its columns on table "onto", so each value can be placed only on the row it was computed from, by that row\'s key — and table "from" declares no key, so nothing was written by position and nothing landed. Declare data.from.key, or run "a" over "onto".',
    );
  });
});

describe('sameRows — a keyless table\'s own rows, in its order, or not', () => {
  const at = new Date('2020-01-05T00:00:00Z');
  it.each([
    ['the same row objects', (t: Record<string, unknown>[]) => t, true],
    ['copies with equal cells, a date by its moment', (t: Record<string, unknown>[]) => t.map((r) => ({ ...r, at: new Date(at.getTime()) })), true],
    ['another order', (t: Record<string, unknown>[]) => [t[1]!, t[0]!], false],
    ['one row fewer', (t: Record<string, unknown>[]) => [t[0]!], false],
    ['a cell changed', (t: Record<string, unknown>[]) => [t[0]!, { ...t[1]!, n: 3 }], false],
    ['a date a moment later', (t: Record<string, unknown>[]) => [t[0]!, { ...t[1]!, at: new Date(at.getTime() + 1) }], false],
    ['a cell missing', (t: Record<string, unknown>[]) => [t[0]!, { n: t[1]!['n'] }], false],
    ['a cell renamed', (t: Record<string, unknown>[]) => [t[0]!, { n: t[1]!['n'], when: at }], false],
    ['NaN where NaN was', (t: Record<string, unknown>[]) => [t[0]!, { ...t[1]!, n: Number.NaN }], false],
  ] as const)('%s', (_, handed, same) => {
    const table: Record<string, unknown>[] = [{ n: 1, at }, { n: 2, at }];
    expect(sameRows(handed(table), table)).toBe(same);
  });

  it('NaN is the same cell as NaN', () => {
    expect(sameRows([{ n: Number.NaN }], [{ n: Number.NaN }])).toBe(true);
  });

  it('says one row in the singular', () => {
    expect(handedRowsRefusal('a', 't', 1)).toContain('was handed 1 row to run over');
  });
});

describe('what a replay says about a recorded placement', () => {
  const placement = { computedOver: 'from', landsOn: 'onto', keys: { computedOver: 'id', landsOn: 'id' }, rows: 2, placed: 1, missing: 1, unplaced: 1 } as const;

  it('nothing, when the record names no table or the table the replay lands on', () => {
    expect(placementDisagreement('s1', 'a', 'from', undefined, 'onto')).toBeUndefined();
    expect(placementDisagreement('s1', 'a', 'from', {}, undefined)).toBeUndefined();
    expect(placementDisagreement('s1', 'a', 'from', { landsOn: 'onto' }, 'onto')).toBeUndefined();
    expect(rewrittenPlacement('s1', 'a', 'from', { landsOn: 'onto', missing: 1, unplaced: 1 }, placement)).toBeUndefined();
  });

  it('counts in the singular', () => {
    expect(rewrittenPlacement('s1', 'a', 'from', undefined, placement)?.words).toContain('1 row got no value and 1 computed value was not written');
  });
});

describe('rows handed in are said as handed', () => {
  it('the placement says `handed` and names no table they were read from', () => {
    const p = placing(planPlacement('a', { ...side('onto', [{ id: 'x' }]), handed: true }, side('onto', [{ id: 'x' }])));
    expect(p.placement).toEqual({ handed: true, landsOn: 'onto', keys: { computedOver: 'id', landsOn: 'id' }, rows: 1, placed: 1, missing: 0, unplaced: 0 });
  });

  it('a repeated key on the target is still said of its table', () => {
    const result = planPlacement('a', { ...side('onto', [{ id: 'x' }]), handed: true }, side('onto', [{ id: 'x' }, { id: 'x' }]));
    expect(result).toEqual({ refusal: expect.stringContaining('was handed 1 row for table "onto" and lands its columns on table "onto"') as unknown });
    expect(result).toEqual({ refusal: expect.stringContaining('table "onto" holds the key "x" (column "id") on 2 rows') as unknown });
  });
});
