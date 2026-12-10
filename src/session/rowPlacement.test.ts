import { describe, expect, it } from 'vitest';
import { keyRefusal, planPlacement } from './rowPlacement.js';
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
