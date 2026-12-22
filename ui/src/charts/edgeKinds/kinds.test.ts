/**
 * THE LOOK OF A KIND.
 *
 * | what changes                                  | the look of a kind that was there            |
 * |-----------------------------------------------|----------------------------------------------|
 * | the rows come in another order                | stays, for every kind                        |
 * | rows go away, and the table names every kind  | stays, for every kind                        |
 * | rows go away, and only the rows are known     | stays, for every kind `looks` names          |
 * | a new row, of a known kind                    | stays, for every kind                        |
 * | a new row, of a new kind that sorts last      | stays, for every kind                        |
 * | a new row, of any new kind                    | stays, for every kind `looks` names          |
 */
import { describe, expect, it } from 'vitest';
import { groupList } from 'vizfootprint/def';
import { GROUP_DASHES } from '../groups/groups.js';
import { heldCells, kindName, kindsTogether, kindWords, NO_KIND, readKinds, SEVERAL_KINDS, sharedLines } from './kinds.js';
import type { EdgeKindLook, EdgeLine, NetworkEdgeKind } from './types.js';

function chance(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number): number => Math.floor(next() * n);
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5): boolean => next() < share };
}
const LINES: readonly EdgeLine[] = ['solid', 'dashed', 'dotted', 'dash-dot'];
const CELLS: readonly unknown[] = ['call', 'config', 'constructor', 7, 30, true, new Date(0), Number.NaN, { a: 1 }, '10', 'guess', null, undefined, '', '  ', '\u200b'];

describe('the look of a kind, over 2,000 tables', () => {
  it('does not move with a filter, an order or a new row, and is what the legend shows', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const c = chance(seed), why = `seed ${seed}`;
      const table = Array.from({ length: c.upTo(14) }, () => c.pick(CELLS));
      const looks: Record<string, EdgeKindLook> = {};
      for (const name of ['call', 'config', '7', 'constructor', 'unused']) {
        if (c.maybe(0.35)) looks[name] = { ...(c.maybe() && { label: `the ${name}` }), ...(c.maybe() && { line: c.pick(LINES) }), ...(c.maybe() && { light: c.maybe() }) };
      }
      const names = groupList(table), whole = readKinds(looks, names, table);
      const same = (other: ReturnType<typeof readKinds>, cells: readonly unknown[]) => { for (const cell of cells) { const { line, light } = whole.of(cell); expect(other.of(cell), why).toMatchObject({ line, light }); } };

      const shown = table.filter(() => c.maybe()), named = (cell: unknown) => Object.hasOwn(looks, String(kindName(cell)));
      const shuffled = table.map((cell) => ({ cell, at: c.upTo(1000) })).sort((a, b) => a.at - b.at).map(({ cell }) => cell);
      expect(readKinds(looks, [], shuffled), why).toMatchObject({ kinds: whole.kinds }); // another order of the same rows
      expect(readKinds(looks, groupList(shuffled), shuffled), why).toMatchObject({ kinds: whole.kinds });
      same(readKinds(looks, names, shown), table); // a filter: the table still names every kind
      same(readKinds(looks, names, [...shown].reverse()), table);
      const added = c.pick(CELLS);
      const after = [added, ...table], known = groupList(after), last = known.at(-1) === kindName(added) || names.length === known.length;
      same(readKinds(looks, known, after), last ? table : table.filter(named)); // a new row, at the top
      same(readKinds(looks, [], shown), shown.filter(named)); // nothing known but the rows
      same(readKinds(looks, [], table), table);

      // every edge's look is an entry of the legend, each kind once, and blank last
      for (const cell of table) expect(whole.kinds, why).toContain(whole.of(cell));
      expect(new Set(whole.kinds.map(({ name }) => name)).size, why).toBe(whole.kinds.length);
      expect(new Set(whole.kinds.map(({ name }) => name)), why).toEqual(new Set(table.map(kindName)));
      const blank = whole.kinds.findIndex(({ name }) => name === undefined);
      expect([-1, whole.kinds.length - 1], why).toContain(blank);
      // what the host stated holds, and what it left open is given once
      const free = whole.kinds.filter(({ name }) => name !== undefined && looks[name]?.line === undefined);
      for (const [name, look] of Object.entries(looks)) for (const kind of whole.kinds.filter((k) => k.name === name)) {
        expect(kind, why).toMatchObject({ label: look.label ?? name, line: look.line ?? kind.line, light: look.light ?? false });
      }
      const given = free.map(({ line }) => line).filter((line) => line !== 'solid');
      expect(new Set(given).size, why).toBe(given.length);
      for (const kind of whole.kinds) expect(kind.dash, why).toBe(GROUP_DASHES[LINES.indexOf(kind.line as EdgeLine)]);
    }
  });
});

describe('by hand', () => {
  const lines = (kinds: readonly NetworkEdgeKind[]) => kinds.map(({ label, line, light }) => `${label}: ${light ? 'light ' : ''}${line}`);

  it('gives solid, dashed, dotted and dash-dot in the order of the table, and solid past the fourth', () => {
    expect(lines(readKinds({}, ['e', 'd', 'c', 'b', 'a'], ['a', null]).kinds)).toEqual(['e: solid', 'd: dashed', 'c: dotted', 'b: dash-dot', 'a: solid', 'no kind given: solid']);
  });

  it('takes the groups\' order, and no line for what is no value', () => {
    expect(lines(readKinds({}, [], ['oven', 10, Number.NaN, 'hand', 9]).kinds)).toEqual(['9: solid', '10: dashed', 'hand: dotted', 'oven: dash-dot', 'NaN: solid']);
  });

  it('gives a kind nobody can see no entry, no line and no name', () => {
    for (const unseen of ['\u200b', '\u00ad ', '\ufeff']) {
      expect(readKinds({ [unseen]: {} }, [unseen], [unseen, 'hand']).kinds).toMatchObject([{ name: 'hand', line: 'solid' }, NO_KIND]);
      expect(readKinds({ hand: { label: unseen } }, [], ['hand']).kinds).toMatchObject([{ label: 'hand' }]);
      expect(heldCells([unseen])).toEqual([]);
    }
  });

  it('calls a date by its day, as a caption does, and by its moment where it has one', () => {
    expect(readKinds({}, [], [new Date(Date.UTC(2026, 2, 1)), new Date(Date.UTC(2026, 2, 1, 6))]).kinds.map(({ label }) => label)).toEqual(['2026-03-01', '2026-03-01T06:00:00.000Z']);
  });

  it('keeps what the host named, and hands the lines it did not state to the others', () => {
    const { kinds, of } = readKinds({ call: { label: 'Measured' }, config: { label: ' ', line: 'dashed', light: true }, odd: { line: 'wavy' as never } }, [], ['guess', 'config', 'call', 'odd']);
    expect(lines(kinds)).toEqual(['Measured: solid', 'config: light dashed', 'odd: dotted', 'guess: dash-dot']);
    expect(of('unheard of')).toBe(NO_KIND);
  });

  it('says a kind, and that there is none', () => {
    expect([kindWords(readKinds({ call: { label: 'Measured' } }, [], ['call']).of('call')), kindWords(NO_KIND)]).toEqual(['Kind: Measured', 'No kind given']);
  });
});

describe('a line that several kinds share', () => {
  const said = (looks: Readonly<Record<string, EdgeKindLook>>, cells: readonly unknown[]) => sharedLines(readKinds(looks, [], cells).kinds);
  const many = (n: number) => Array.from({ length: n }, (_, i) => i);

  it.each([
    ['nothing where each has its own', {}, many(4), []],
    ['the count, and which line', {}, many(8), ['5 kinds share the solid line']],
    ['a large count as the charts write one', {}, many(1203), ['1,200 kinds share the solid line']],
    ['one sentence for each line', { 0: { line: 'dotted' }, 1: { line: 'dotted' }, 2: { line: 'solid' }, 3: { line: 'solid' } }, many(4), ['2 kinds share the dotted line', '2 kinds share the solid line']],
    ['a thin line as thin, and apart from the normal one', { 0: { line: 'dashed', light: true }, 1: { line: 'dashed', light: true }, 2: { line: 'dashed' } }, many(3), ['2 kinds share the thin dashed line']],
    ['the edges with no kind, which are not a kind', {}, [0, null], ['1 kind and the edges with no kind share the solid line']],
    ['them beside several', { 0: { line: 'solid' }, 1: { line: 'solid' } }, [0, 1, ''], ['2 kinds and the edges with no kind share the solid line']],
  ] as const)('says %s', (_what, looks, cells, words) => { expect(said(looks, cells)).toEqual(words); });
});

describe('one line for several rows', () => {
  const { of } = readKinds({ call: { label: 'Measured', line: 'dotted' }, config: { label: 'In settings only', line: 'dashed', light: true } }, [], []);

  it.each([
    [['call', 'call', 'call'], of('call'), 'Kind: Measured'],
    [['config'], of('config'), 'Kind: In settings only'],
    [[null, ''], NO_KIND, 'No kind given'],
    [['call', 'config', 'call', 'call'], SEVERAL_KINDS, 'Several kinds: 3 Measured, 1 In settings only'],
    [['config', null, ''], SEVERAL_KINDS, 'Several kinds: 1 In settings only, 2 with no kind'],
    [[...Array.from({ length: 1200 }, () => 'call'), 'config'], SEVERAL_KINDS, 'Several kinds: 1,200 Measured, 1 In settings only'],
  ])('%j', (cells, kind, words) => { expect(kindsTogether(cells.map(of))).toEqual({ kind, words }); });

  it('of several kinds has a line that no kind can have, whatever a host asks for', () => {
    const { kinds } = readKinds({ call: { line: 'double' as never } }, ['a', 'b', 'c', 'd', 'e', 'f'], ['call', null, Number.NaN]);
    expect(kinds.map(({ line }) => line)).not.toContain(SEVERAL_KINDS.line);
    expect(kinds).toHaveLength(9);
  });

  it('says nothing where no row is under the line', () => {
    expect(kindsTogether([])).toEqual({ words: '' });
  });

  it('tells two kinds apart that a host calls the same', () => {
    const same = readKinds({ a: { label: 'Call', line: 'dashed' }, b: { label: 'Call', line: 'dashed' } }, [], []);
    expect(kindsTogether(['a', 'b'].map(same.of))).toEqual({ kind: SEVERAL_KINDS, words: 'Several kinds: 1 Call, 1 Call' });
  });
});

it('hands a selection only the cells it can hold, as the rows hold them, each once', () => {
  expect(heldCells(['hand', 7, 7, 'hand', true, null, undefined, ' ', Number.NaN, []])).toEqual([{ name: 'hand', cell: 'hand' }, { name: '7', cell: 7 }, { name: 'true', cell: true }]);
});
