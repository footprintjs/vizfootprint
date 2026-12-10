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

describe('planPlacement — a key is a name by its text', () => {
  const refusalOf = (result: ReturnType<typeof planPlacement>): string => ('refusal' in result ? result.refusal : 'placed');

  it('integer keys join integer keys, and the text and the bigint of one whole number are the same key', () => {
    const p = placing(planPlacement('a', side('from', [{ id: 42 }, { id: -7 }, { id: 0 }, { id: 9007199254740993n }]), side('onto', [{ id: -0 }, { id: 42n }, { id: '-7' }, { id: '9007199254740993' }])));
    expect(p.place(['42', '-7', '0', 'big'])).toEqual(['0', '42', '-7', 'big']);
    expect(p.placement).toMatchObject({ rows: 4, placed: 4, missing: 0, unplaced: 0 });
  });

  it.each([
    ['the number 1 and the text "1"', [{ id: 1 }, { id: '1' }], 'the key "1" (column "id") on 2 rows (held as the number 1 and the text "1", which read as one name: a key is named by its text)'],
    ['the text first, then the bigint', [{ id: '7' }, { id: 7n }], 'the key "7" (column "id") on 2 rows (held as the text "7" and the bigint 7, which read as one name: a key is named by its text)'],
    ['three kinds', [{ id: 3 }, { id: 3n }, { id: '3' }, { id: 3 }], 'the key "3" (column "id") on 4 rows (held as the number 3, the bigint 3 and the text "3", which read as one name: a key is named by its text)'],
    ['zero and minus zero, both numbers', [{ id: 0 }, { id: -0 }], 'the key "0" (column "id") on 2 rows; a key'],
    ['a true/false value and its text', [{ id: true }, { id: 'true' }], 'the key "true" (column "id") on 2 rows (held as the true/false value true and the text "true", which'],
    ['a date and its text', [{ id: new Date(0) }, { id: String(new Date(0)) }], `the key "${String(new Date(0))}" (column "id") on 2 rows (held as a date and the text`],
    ['an object and its text', [{ id: { a: 1 } }, { id: '[object Object]' }], 'the key "[object Object]" (column "id") on 2 rows (held as a value that is not text, a number or a bigint and the text "[object Object]"'],
  ] as const)('a key held twice as %s is refused, naming the kinds of cell that hold it', (_, rows, words) => {
    expect(refusalOf(planPlacement('a', side('from', [{ id: 'x' }]), side('onto', rows)))).toContain(`table "onto" holds ${words}`);
  });

  it('a row with an empty key cell is not counted among the rows holding a repeated key', () => {
    expect(refusalOf(planPlacement('a', side('from', [{ id: 'x' }]), side('onto', [{ id: 2 }, { id: null }, {}, { id: '2' }])))).toContain('holds the key "2" (column "id") on 2 rows (held as the number 2 and the text "2"');
  });

  it('a key held twice in rows handed in says so in the same words', () => {
    expect(refusalOf(planPlacement('a', { table: 'onto', key: 'id', rows: [{ id: 1 }, { id: '1' }], handed: true }, side('onto', [{ id: 1 }])))).toContain(
      'the rows handed to it hold the key "1" (column "id") on 2 rows (held as the number 1 and the text "1", which read as one name: a key is named by its text); a key that names two rows names neither',
    );
  });

  it('a number key past 2^53 - 1 is refused on either side: it may be two keys made one', () => {
    for (const big of [9007199254740992, -9007199254740992, 1e21]) {
      expect(refusalOf(planPlacement('a', side('from', [{ id: 1 }, { id: big }]), side('onto', [{ id: 1 }])))).toBe(
        `analysis "a" was run over table "from" and lands its columns on table "onto", so each value can be placed only on the row it was computed from, by that row's key — and table "from" holds the key ${String(big)} (column "id"), a number past 9007199254740991 from zero: a number that large cannot hold every whole number, so two keys may have become one, and no value could be said to be that row's, so nothing was written and nothing landed. Hold the keys of "id" as text.`,
      );
      expect(refusalOf(planPlacement('a', side('from', [{ id: 1 }]), side('onto', [{ id: big }])))).toContain(`table "onto" holds the key ${String(big)} (column "id"), a number past 9007199254740991 from zero`);
    }
  });

  it('the same id as a bigint or as text is placed', () => {
    const p = placing(planPlacement('a', side('from', [{ id: 9007199254740993n }, { id: Number.MAX_SAFE_INTEGER }]), side('onto', [{ id: '9007199254740991' }, { id: '9007199254740993' }])));
    expect(p.place(['big', 'safe'])).toEqual(['safe', 'big']);
  });

  it('NaN and an infinity are number keys that are no value: the row has no key', () => {
    for (const odd of [Number.NaN, Infinity, -Infinity]) {
      expect(refusalOf(planPlacement('a', side('from', [{ id: odd }]), side('onto', [{ id: 1 }])))).toContain(`holds the key ${String(odd)} (column "id"), which is not a value, so that row has no key and no value could be said to be its own; nothing was written and nothing landed. Give every row a key on "id".`);
    }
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
