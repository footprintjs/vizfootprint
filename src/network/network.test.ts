import { describe, expect, it } from 'vitest';
import { makeRng } from '../fdr/rng.js';
import { networkOf, type Network } from './network.js';
import { sameKey } from './ties.js';

const COLUMNS = { key: 'id', source: 'from', target: 'to' };
const read = (keys: readonly unknown[], ends: readonly (readonly [unknown, unknown])[], directed = true) =>
  networkOf(keys.map((id) => ({ id })), ends.map(([from, to]) => ({ from, to })), COLUMNS, { directed });
const network = (...args: Parameters<typeof read>): Network => {
  const found = read(...args);
  if ('rejected' in found) throw new Error(found.rejected);
  return found;
};
const refusal = (...args: Parameters<typeof read>): string => (read(...args) as { rejected: string }).rejected;
const day = (n: number) => new Date(Date.UTC(2026, 2, n));

describe('networkOf', () => {
  it('reads two tables into nodes, and edges that hold the positions of their ends', () => {
    expect(read(['flour', 'bread', 'toast'], [['flour', 'bread'], ['bread', 'toast'], ['bread', 'toast'], ['toast', 'toast']])).toEqual({
      directed: true,
      nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }, { key: 'toast', row: 2 }],
      edges: [{ row: 0, source: 0, target: 1 }, { row: 1, source: 1, target: 2 }, { row: 2, source: 1, target: 2 }, { row: 3, source: 2, target: 2 }],
      omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 0 },
    });
    expect(network([], [], false)).toEqual({ directed: false, nodes: [], edges: [], omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 0 } });
  });

  it('counts what it leaves out by its reason, and a row keeps the number it had', () => {
    const found = network([null, 'a', undefined, 'b', new Date(NaN)], [['a', null], ['a', 'gone'], [undefined, 'gone'], ['gone', 'gone'], ['b', 'a']]);
    expect(found.nodes).toEqual([{ key: 'a', row: 1 }, { key: 'b', row: 3 }]);
    expect(found.edges).toEqual([{ row: 4, source: 1, target: 0 }]);
    expect(found.omitted).toEqual({ nodesWithoutKey: 3, edgesWithoutEnd: 2, edgesWithoutNode: 2 });
    expect(found).not.toHaveProperty('typesDiffer');
  });

  it('takes 0, empty text, false and NaN as ordinary keys', () => {
    expect(network([0, '', false, NaN], [[-0, ''], [false, NaN]]).edges).toEqual([{ row: 0, source: 0, target: 1 }, { row: 1, source: 2, target: 3 }]);
  });

  it('reads one node per moment, whichever Date object holds it', () => {
    expect(network([day(1), day(2)], [[day(1), day(2)], [day(2), day(1)]]).edges).toEqual([{ row: 0, source: 0, target: 1 }, { row: 1, source: 1, target: 0 }]);
    expect(network([day(1), day(2)], [[day(1), new Date(NaN)]]).omitted.edgesWithoutEnd).toBe(1);
  });

  it('refuses two node rows with one key', () => {
    expect(refusal(['a', 'b', 'a'], [])).toBe('two node rows hold the text "a" in column "id", and a key names one node; keep one row for each key');
    expect(refusal([0, -0], [])).toContain('two node rows hold the number 0');
    expect(refusal([day(1), day(1)], [])).toContain('two node rows hold the date 2026-03-01T00:00:00.000Z');
  });

  it('refuses two spellings of one key in the key column, whichever comes first', () => {
    const pairs: readonly (readonly [unknown, unknown, string, string])[] = [
      [1, '1', 'the number 1', 'the text "1"'],
      [true, 'true', 'the boolean true', 'the text "true"'],
      [false, 'false', 'the boolean false', 'the text "false"'],
      [day(1), '2026-03-01', 'the date 2026-03-01T00:00:00.000Z', 'the text "2026-03-01"'],
      [1n, 1, 'the bigint 1', 'the number 1'],
    ];
    for (const [a, b, saidA, saidB] of pairs) {
      expect(refusal([a, 'x', b], [])).toBe(`column "id" holds both ${saidA} and ${saidB}, two spellings of one key; make every cell of the column one type`);
      expect(refusal([b, 'x', a], [])).toContain(`both ${saidB} and ${saidA}`);
    }
    // two texts for one moment are two texts: only a date makes them its spellings
    expect(network(['2026-03-01', '2026-03-01T00:00:00.000Z'], []).nodes).toHaveLength(2);
    expect(network(['2026-03-01', '2026-03-01T00:00:00.000Z'], [[day(2), day(2)]]).nodes).toHaveLength(2);
  });

  it('finds the text that names a date behind another text of that moment, in every row order', () => {
    const [short, long, date] = ['2026-03-01', '2026-03-01T00:00:00.000Z', day(1)];
    for (const keys of [[short, long, date], [short, date, long], [date, short, long], [long, date, short], [date, long, short], [long, short, date]]) {
      expect(refusal(keys, [])).toContain('the date 2026-03-01T00:00:00.000Z');
      expect(refusal(keys, [])).toContain('two spellings of one key');
    }
  });

  it('reads thousands of keys that are ISO text in one pass over them', () => {
    // each key looked up among all the others would be 400 million looks, which takes far longer than this
    const n = 20_000;
    const keys = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString());
    const started = performance.now();
    const found = network(keys, keys.map((key, i) => [key, keys[(i + 1) % n]] as const));
    expect(performance.now() - started).toBeLessThan(4_000);
    expect([found.nodes.length, found.edges.length]).toEqual([n, n]);
  });

  it('refuses an object that is not a plain date, in any of the three columns', () => {
    const sentence = (column: string, what: string) => `column "${column}" holds ${what}, and a key is a text, a number, true or false, or a date; name a column that holds one of those`;
    expect(refusal(['a', { b: 1 }], [])).toBe(sentence('id', 'a record'));
    expect(refusal([['a']], [])).toBe(sentence('id', 'an array'));
    expect(refusal(['a'], [['a', 'a'], [{}, 'a']])).toBe(sentence('from', 'a record'));
    expect(refusal(['a'], [['a', []]])).toBe(sentence('to', 'an array'));
  });

  it('refuses a date of a class of its own, which no edge could reach and no row could double', () => {
    class ZonedDate extends Date {}
    const zoned = (d: number) => new ZonedDate(day(d));
    const what = 'holds a date that is not a plain Date (one from another realm, a subclass, ';
    expect(refusal([zoned(1), zoned(2)], [[zoned(1), zoned(2)]])).toContain(`column "id" ${what}`);
    expect(refusal([zoned(1), zoned(1)], [])).toContain(`column "id" ${what}`);
    expect(refusal([day(1)], [[zoned(1), day(1)]])).toContain(`column "from" ${what}`);
    expect(refusal([day(1)], [[day(1), zoned(1)]])).toContain(`column "to" ${what}`);
  });

  it('says that the types differ when an edge names a node by another type', () => {
    expect(network([1, 2, 'a'], [['1', '2'], [1, '2'], [1, 2], ['gone', 'a']])).toMatchObject({
      edges: [{ row: 2, source: 0, target: 1 }],
      omitted: { edgesWithoutNode: 3 },
      typesDiffer: '2 edges name a node by a key of another type (an edge holds the text "1" and the node the number 1); make the columns one type',
    });
    expect(network(['1'], [['1', 1]]).typesDiffer).toBe('1 edge names a node by a key of another type (an edge holds the number 1 and the node the text "1"); make the columns one type');
    expect(network([day(1)], [[day(1), '2026-03-01']]).typesDiffer).toContain('the text "2026-03-01" and the node the date 2026-03-01T00:00:00.000Z');
    expect(network(['2026-03-01'], [['2026-03-01', day(1)]]).typesDiffer).toContain('the date 2026-03-01T00:00:00.000Z and the node the text "2026-03-01"');
    expect(network([false], [[false, 'false']]).typesDiffer).toContain('the node the boolean false');
    // the same moment as another text is another text key, not another type
    expect(network(['2026-03-01'], [['2026-03-01T00:00:00.000Z', day(2)]])).not.toHaveProperty('typesDiffer');
    expect(network(['2026-03-01'], [['2026-03-01T00:00:00.000Z', day(1)]]).typesDiffer).toContain('an edge holds the date');
  });

  it('reads the key of an edge where the table has one', () => {
    const items = [{ id: 'a' }, { id: 'b' }];
    const at = (keys: readonly unknown[]) => networkOf(items, keys.map((step) => ({ from: 'a', to: 'b', step })), { ...COLUMNS, edgeKey: 'step' }, { directed: true });
    expect(at([7, null, 0])).toMatchObject({ edges: [{ row: 0, source: 0, target: 1, key: 7 }, { row: 1, source: 0, target: 1 }, { row: 2, key: 0 }] });
    expect((at([7, null]) as Network).edges[1]).not.toHaveProperty('key');
    expect((at([day(1), day(2)]) as Network).edges.map(({ key }) => key)).toEqual([day(1), day(2)]);
    expect(at([7, 8, 7])).toEqual({ rejected: 'two edge rows hold the number 7 in column "step", and a key names one edge; keep one row for each key' });
    expect(at([day(1), day(1)])).toEqual({ rejected: expect.stringContaining('two edge rows hold the date') });
    expect(at([1, '1'])).toEqual({ rejected: 'column "step" holds both the number 1 and the text "1", two spellings of one key; make every cell of the column one type' });
    expect(at([{}])).toEqual({ rejected: expect.stringContaining('column "step" holds a record') });
    expect(at([new (class ZonedDate extends Date {})(day(1))])).toEqual({ rejected: expect.stringContaining('column "step" holds a date that is not a plain Date') });
    expect(networkOf(items, [{ from: 'a', to: 'b' }], { ...COLUMNS, edgeKey: 'step' }, { directed: true })).toEqual({ rejected: 'no edge row has a column "step"; the first row has from, to' });
    // a repeated key is refused on an edge that is left out too: a selection on it would find both rows
    expect(networkOf(items, [{ from: 'a', to: 'b', step: 1 }, { from: 'a', to: 'gone', step: 1 }], { ...COLUMNS, edgeKey: 'step' }, { directed: true })).toHaveProperty('rejected');
  });

  it('refuses a column that no row has, and leaves an empty table alone', () => {
    const items = [{ id: 'a' }];
    const at = (columns: Partial<typeof COLUMNS>, edges: readonly object[] = [{ from: 'a', to: 'a' }]) => networkOf(items, edges as never, { ...COLUMNS, ...columns });
    expect(at({ key: 'name' })).toEqual({ rejected: 'no node row has a column "name"; the first row has id' });
    expect(at({ source: 'source' })).toEqual({ rejected: 'no edge row has a column "source"; the first row has from, to' });
    expect(at({ target: 'constructor' })).toEqual({ rejected: 'no edge row has a column "constructor"; the first row has from, to' });
    expect(at({ source: 'source' }, [])).toMatchObject({ nodes: [{ key: 'a', row: 0 }], edges: [] });
    expect(at({}, [{ to: 'a' }, { from: 'a', to: 'a' }])).toMatchObject({ omitted: { edgesWithoutEnd: 1 } });
  });

  it('for every kind of key: each edge joins the rows that hold its two keys, and every row is read or counted', () => {
    const rng = makeRng(20261222);
    const whole = (below: number) => Math.floor(rng.next() * below);
    const kinds: Readonly<Record<string, (i: number) => unknown>> = { text: (i) => `item ${i}`, digits: String, numbers: (i) => i - 3, fractions: (i) => i / 8, dates: (i) => day(i + 1), booleans: (i) => i % 2 === 0 };
    for (const [kind, make] of Object.entries(kinds)) {
      for (let round = 0; round < 40; round += 1) {
        const n = kind === 'booleans' ? 2 : 1 + whole(12);
        const cell = (i: number) => (whole(8) === 0 ? null : make(i));
        const keys = Array.from({ length: n }, (_, i) => cell(i));
        const ends = Array.from({ length: whole(30) }, () => [cell(whole(n)), cell(whole(n + (kind === 'booleans' ? 0 : 3)))] as const);
        const found = network(keys, ends);
        const held = (value: unknown) => (value instanceof Date ? value.getTime() : value);
        for (const { row, key } of found.nodes) expect(sameKey(key, keys[row]), kind).toBe(true);
        for (const { row, source, target } of found.edges) {
          expect([source, target].map((at) => held(found.nodes[at]!.key)), kind).toEqual(ends[row]!.map(held));
        }
        const known = new Set(keys.filter((key) => key !== null).map(held));
        expect(found.edges.map((edge) => edge.row), kind).toEqual(ends.flatMap((pair, row) => (pair.every((end) => known.has(held(end))) ? [row] : [])));
        expect(found.nodes.length + found.omitted.nodesWithoutKey).toBe(n);
        expect(found.edges.length + found.omitted.edgesWithoutEnd + found.omitted.edgesWithoutNode).toBe(ends.length);
        expect(found).not.toHaveProperty('typesDiffer');
      }
    }
  });
});
