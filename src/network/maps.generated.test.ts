/**
 * EVERY ANSWER ABOUT BOXES AGAINST A SLOWER ONE, on random tables: keys and
 * box values of every type, blanks of every kind, holes, names used twice,
 * and picks of every kind.
 */
import { describe, expect, it } from 'vitest';
import { clauseMatcher } from '../data/predicate/matcher.js';
import type { PredicateClause, Row } from '../data/types.js';
import { makeRng, type Rng } from '../fdr/rng.js';
import { pickOfMap, pickOfMark, pickToGoUp, type MapPick } from './gestures.js';
import { mapAt, type NetworkMap } from './map.js';
import { nameOf, namesOf, pickOne, randomWorld, slowly, type World } from './maps.fixture.js';
import { networkOf } from './network.js';
import { mapOfPick } from './pick.js';
import { treeOf, type NodeTree } from './tree.js';

function real<T extends object>(answer: T | { readonly rejected: string }): T {
  if ('rejected' in answer) throw new Error(answer.rejected as string);
  return answer as T;
}
const treeFrom = ({ rows, edges, directed, ...columns }: World): NodeTree =>
  real(treeOf(real(networkOf(rows, edges, { key: columns.key, source: 'from', target: 'to' }, { directed })), rows, columns));
const markName = ({ key, box }: NetworkMap['nodes'][number]) => (box === undefined ? `row ${nameOf(key)}` : `box ${namesOf(box.path)}`);
const point = ({ field, value }: MapPick): PredicateClause => ({ kind: 'point', field, value: value === null ? undefined : value });

const WORLDS = 400;
const worlds = (seed: number): { world: World; rng: Rng }[] => {
  const rng = makeRng(seed);
  return Array.from({ length: WORLDS }, () => ({ world: randomWorld(rng), rng }));
};

describe('boxes on random tables', () => {
  it('gives every map its places, its lines and one fate for each edge row', () => {
    const met: Record<string, number> = {};
    for (const { world } of worlds(20261221)) {
      const tree = treeFrom(world);
      const slow = slowly(world);
      expect(tree.nodesWithHole).toBe(slow.holes);
      expect(tree.boxes.map(({ box }) => namesOf(box!.path)).sort()).toEqual(slow.paths.map((path) => JSON.stringify(path)).sort());
      for (const box of [undefined, ...tree.boxes]) {
        const map = real(mapAt(tree, box?.box!.path));
        const want = slow.mapAt(JSON.parse(namesOf(map.path)) as string[]);
        const names = map.nodes.map(markName);
        const inside = map.nodes.filter((node) => !node.beside).map(markName);
        expect(inside).toEqual(want.inside);
        if (box !== undefined) expect(box.box!.inside).toBe(inside.length);
        expect(names.slice(0, inside.length)).toEqual(inside);
        expect(new Set(names.slice(inside.length))).toEqual(want.beside);
        expect(new Set(names).size).toBe(names.length);
        expect(map.fates).toEqual(want.fates);
        expect(Object.values(map.fates).reduce((sum, n) => sum + n)).toBe(world.edges.length);
        expect(map.edges.map(({ row, source, target, rows }) => ({ source: names[source], target: names[target], rows: rows ?? [row], lifted: rows !== undefined }))).toEqual(want.lines);
        expect(map.edges.every(({ row, rows }) => rows === undefined || rows[0] === row)).toBe(true);
        for (const { key, row, box: at } of map.nodes) {
          if (row >= 0) expect(nameOf(world.rows[row]!['key'])).toBe(nameOf(key));
          else expect(nameOf(at!.path.at(-1))).toBe(nameOf(key));
        }
        for (const [at, node] of map.nodes.entries()) expect(map.within(node).map((held) => map.whole.nodes[held]!.row)).toEqual(slow.within(names[at]!));
        for (const [fate, n] of Object.entries(map.fates)) met[fate] = (met[fate] ?? 0) + n;
      }
    }
    expect(Object.values(met).every((n) => n > 200)).toBe(true);
  });

  it('shows the map of every pick', () => {
    const met = { gone: 0, 'no-place': 0, first: 0, deeper: 0 };
    let gone = 0;
    for (const { world, rng } of worlds(7)) {
      const tree = treeFrom(world);
      const slow = slowly(world);
      const { rows, levels } = world;
      const cell = (field: string) => pickOne(rng, rows)[field] ?? 'nowhere';
      const list = (field: string) => Array.from({ length: 1 + Math.floor(rng.next() * 3) }, () => cell(field)).filter((value) => nameOf(value) !== undefined);
      const field = () => pickOne(rng, ['key', 'mate', ...levels, ...levels]);
      const one = (): PredicateClause => {
        const at = field();
        const kind = Math.floor(rng.next() * 6);
        const values = list(at);
        if (kind === 0 && values.length > 0) return { kind: 'match', field: at, values };
        if (kind === 1 && values.length > 0) return { kind: 'match', field: at, values, exclude: true };
        if (kind === 2) return { kind: 'interval', field: pickOne(rng, ['size', ...levels]), value: [Math.floor(rng.next() * 4), 3 + Math.floor(rng.next() * 9)] };
        if (kind === 3) return { kind: 'neighbourhood', fields: ['key', 'mate'], ids: Array.from({ length: 8 }, () => cell('key')).filter((id) => nameOf(id) !== undefined) };
        if (kind === 4 && values.length > 0) return { kind: 'cell', fields: [at, 'size'], value: [values[0] as string, Math.floor(rng.next() * 6)] };
        return { kind: 'point', field: at, value: values[0] ?? 'nowhere' };
      };
      for (let n = 0; n < 25; n += 1) {
        const clause = one();
        const { path, ...rest } = mapOfPick(tree, clause);
        expect({ path: JSON.parse(namesOf(path)) as unknown, ...rest, clause }).toEqual({ ...slow.mapOfPick(clause), clause });
        met[rest.reason ?? (path.length === 0 ? 'first' : 'deeper')] += 1;
        // what each mark of that map has to do with the pick, counted from the kept rows one by one
        const map = real(mapAt(tree, path));
        const keeps = clauseMatcher(clause), byLevel = 'field' in clause && !(clause.kind === 'match' && clause.exclude === true) ? levels.indexOf(clause.field) : -1;
        const named = new Set(tree.places.flatMap((place, node) => (place !== undefined && rest.reason === undefined && keeps(rows[tree.network.nodes[node]!.row]!) ? [place.chain[byLevel] ?? place] : [])));
        const { nodes: marks, boxesGone, ...why } = map.chosen(clause);
        expect(why).toEqual(rest);
        // each value of a list on a level column, asked of every row by itself
        const missing = clause.kind === 'match' && byLevel >= 0 && rest.reason === undefined ? clause.values.filter((value) => !rows.some(clauseMatcher({ kind: 'point', field: clause.field, value }))) : [];
        const different = new Set(missing.map((value) => (value instanceof Date ? value.toISOString() : value))).size;
        expect(boxesGone).toBe(different || undefined);
        gone += different;
        map.nodes.forEach((node, at) => {
          const here = [...named].filter(({ chain }) => chain.some((on) => (node.box ? on.box === node.box : on.node !== undefined && on.box === undefined && tree.network.nodes[on.node]!.row === node.row)));
          const itself = here.some((place) => (node.box ? place.box === node.box : place.box === undefined));
          expect(marks[at]).toEqual({ itself, inside: here.length - Number(itself) });
        });
      }
    }
    expect(Object.values(met).every((n) => n > 100)).toBe(true);
    expect(gone).toBeGreaterThan(50);
  });

  it('gives each gesture one pick, and the pick shows the map the gesture leads to', () => {
    let refused = 0;
    for (const { world } of worlds(3)) {
      const tree = treeFrom(world);
      const shown = (pick: MapPick) => mapOfPick(tree, point(pick));
      for (const box of [undefined, ...tree.boxes]) {
        const map = real(mapAt(tree, box?.box!.path));
        for (const node of map.nodes) {
          const pick = pickOfMark(tree, node);
          if ('refused' in pick) {
            refused += 1;
            expect(node.box!.opens).toBe(false);
          } else if (node.box !== undefined && node.box.inside > 0) expect(shown(pick)).toEqual({ path: node.box.path });
          else {
            const home = shown(pick);
            expect(home.reason).toBeUndefined();
            if (!node.beside) expect(home.path).toEqual(map.path);
            expect(real(mapAt(tree, home.path)).nodes.some((other) => !other.beside && other.row === node.row)).toBe(true);
          }
        }
        // letting go stays here, or goes to the nearest map around it that a pick can open
        const stays = [...(box?.chain ?? [])].reverse().find((around) => around.box!.opens)?.box!.path ?? [];
        expect(shown(pickOfMap(tree, map.path))).toEqual({ path: stays });
        const up = pickToGoUp(tree, map.path);
        if (box === undefined) expect(up).toBeUndefined();
        else expect(shown(up!).path.length).toBeLessThan(map.path.length);
      }
    }
    expect(refused).toBeGreaterThan(30);
  });

  it('says a box opens exactly when the saved pick of its value shows its map, with dates and texts of dates in one column', () => {
    const rng = makeRng(11);
    const [a, b] = [Date.UTC(2026, 4, 1), Date.UTC(2026, 4, 2)];
    const cells = [new Date(a), new Date(a), new Date(b), new Date(a).toISOString(), '2026-05-01', '2026-05-02', '2026-05-01T02:00:00+02:00', '2026-05-01 00:00:00', a, 'May 1', '2026', new Date('0000-01-01T00:00:00.000Z'), 'x', 1, '1', null];
    const met = { open: 0, closed: 0, 'an open date beside its text': 0 };
    for (let n = 0; n < WORLDS; n += 1) {
      const levels = ['level0', 'level1'];
      const rows: Row[] = Array.from({ length: 1 + Math.floor(rng.next() * 7) }, (_, key) => ({ key, level0: pickOne(rng, cells), level1: pickOne(rng, cells) }));
      const tree = treeFrom({ rows, edges: [], key: 'key', levels, boxRows: false, directed: true });
      for (const { box } of tree.boxes) {
        const at = levels.indexOf(box!.column);
        const value = JSON.parse(JSON.stringify(box!.path[at])) as unknown;
        const pick: PredicateClause = { kind: 'point', field: box!.column, value };
        // the boxes the library's own filter reaches with that pick, read from the rows and not from the tree
        const kept = rows.filter(clauseMatcher(pick)).map((row) => levels.slice(0, at + 1).map((level) => row[level]));
        const reached = new Set(kept.filter((path) => path.every((part) => part !== null)).map(namesOf));
        expect({ rows, pick, opens: box!.opens }).toEqual({ rows, pick, opens: reached.size === 1 });
        const shows = namesOf(mapOfPick(tree, pick).path) === namesOf(box!.path);
        expect({ rows, pick, shows }).toEqual({ rows, pick, shows: box!.opens });
        expect('refused' in pickOfMark(tree, { key: null, box: box! })).toBe(!box!.opens);
        met[box!.opens ? 'open' : 'closed'] += 1;
        if (box!.opens && box!.path[at] instanceof Date && rows.some((row) => row[box!.column] === '2026-05-01')) met['an open date beside its text'] += 1;
      }
    }
    expect(Object.values(met).every((count) => count > 50)).toBe(true);
  });
});
