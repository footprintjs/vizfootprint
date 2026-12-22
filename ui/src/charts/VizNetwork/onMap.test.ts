/**
 * WHICH MARK OF THE HOST STANDS FOR WHICH EDGE. Over 4,000 random tables a host leaves nodes and edges out, hands over rows
 * without the key or without the ends, or no row at all, and names its nodes as it likes. A mark is lost only when nothing
 * says its ends, and none stands for an edge with other ends, with another key, or with a key where its row says that it
 * has none.
 */
import { expect, it } from 'vitest';
import type { Row } from 'vizfootprint/data';
import { mapAt, networkOf, treeOf, type Network, type NetworkMap, type NodeTree } from 'vizfootprint/interaction';
import { makeRng } from '../../../../src/fdr/rng.js';
import { marksOn } from './onMap.js';
import type { NetworkEdge, NetworkNode } from './types.js';

const COLUMNS = { key: 'place', source: 'from', target: 'to', edgeKey: 'ask' };
const KEYS = ['oven', 'mixer', 'a "b", c', 7, 8, new Date(0), new Date(500)]; // two dates with one text
const NO_KEY = [null, new Date(NaN)];
const NOWHERE = { sx: NaN, sy: NaN, tx: NaN, ty: NaN };

function mapOf(places: readonly Row[], asks: readonly Row[]): NetworkMap {
  const network = networkOf(places, asks, COLUMNS, { directed: true }) as Network;
  return mapAt(treeOf(network, places, { key: 'place', levels: ['area'] }) as NodeTree) as NetworkMap;
}
const cut = (row: Row, ...columns: readonly string[]): Row => Object.fromEntries(Object.entries(row).filter(([column]) => !columns.includes(column)));

it('finds every mark by its key, or else by its two ends, and never one that was left out', () => {
  const rng = makeRng(20261224), chance = (share: number) => rng.next() < share;
  const met = { 'says its key': 0, 'says it has none': 0, 'does not say': 0, 'left out': 0, 'same ends': 0, 'no key first': 0, 'in their order': 0, 'a name of the host': 0, 'no end known': 0 };
  for (let made = 0; made < 4000; made += 1) {
    const keys = KEYS.filter((_, at) => at < 2 || chance(0.2)), some = () => keys[Math.floor(rng.next() * keys.length)]!;
    const places: Row[] = keys.map((place) => ({ place, area: null }));
    const asks: Row[] = Array.from({ length: 1 + Math.floor(rng.next() * 7) }, (_, at) => ({ ask: chance(0.3) ? NO_KEY[at % 2]! : [0, '', false][at] ?? `ask${at}`, from: some(), to: some() }));
    const ownNames = chance(0.5), idOf = (key: unknown) => (ownNames ? `node ${keys.indexOf(key as never)}` : key instanceof Date ? key.toISOString() : String(key));
    const nodes: NetworkNode[] = places.filter(() => !chance(0.1)).map((row) => ({ id: idOf(row['place']), x: 0, y: 0, ...(chance(0.5) ? { row } : { cell: row['place'] as never }) }));
    const [cutsKey, cutsEnds, noRows] = [0.5, 0.5, 0.3].map((share) => (chance(0.5) ? share : chance(0.5) ? 1 : 0)) as [number, number, number];
    const from = new Map<NetworkEdge, number>(); // each mark with the row of the table it was made from
    asks.forEach((row, at) => {
      if (chance(0.25)) return;
      const gone = [...(chance(cutsKey) ? ['ask'] : []), ...(chance(cutsEnds) ? ['from', 'to'] : [])];
      from.set({ source: idOf(row['from']), target: idOf(row['to']), ...NOWHERE, ...(!chance(noRows) && { row: cut(row, ...gone) }) }, at);
    });

    const { edgeOf } = marksOn(mapOf(places, asks), COLUMNS, { nodes, edges: [...from.keys()] });
    const why = JSON.stringify({ asks, nodes, edges: [...from.keys()] });
    const ends = (at: number) => JSON.stringify([asks[at]!['from'], asks[at]!['to']]); // a date with its milliseconds
    const alike = (at: number) => asks.flatMap((_, other) => (ends(other) === ends(at) ? [other] : []));
    const hasNoKey = (at: number) => NO_KEY.includes(asks[at]!['ask'] as never);
    const says = ({ row }: NetworkEdge) => (!row || !('ask' in row) ? 'does not say' : NO_KEY.includes(row['ask'] as never) ? 'says it has none' : 'says its key');
    const allSilent = [...from.keys()].every((mark) => says(mark) === 'does not say');
    const standsAt = new Map([...from.keys()].map((mark) => [mark, asks.flatMap((_, at) => (edgeOf(at) === mark ? [at] : []))]));
    for (const [mark, own] of from) {
      const at = standsAt.get(mark)!;
      const named = ['from', 'to'].every((column) => { const end = asks[own]![column]; return nodes.some(({ id }) => id === idOf(end)) || !(ownNames || end instanceof Date); });
      if (says(mark) !== 'says its key' && !named && !(mark.row && 'from' in mark.row)) { met['no end known'] += 1; expect(at, why).toEqual([]); continue; }
      expect([at.length, ends(at[0]!)], why).toEqual([1, ends(own)]);
      if (says(mark) === 'says its key' || alike(own).length === 1) expect(at, why).toEqual([own]);
      if (says(mark) === 'says it has none') expect(hasNoKey(at[0]!), why).toBe(true);
      met[says(mark)] += 1;
      if (ownNames && !mark.row) met['a name of the host'] += 1;
    }
    asks.forEach((_, at) => {
      const same = alike(at), mark = edgeOf(at);
      if (same.length > 1) met['same ends'] += 1;
      if (same.length === 1 && ![...from.values()].includes(at)) { met['left out'] += 1; expect(mark, why).toBeUndefined(); }
      // beside rows that say it, an edge without a key goes before the others with its ends
      if (!allSilent && hasNoKey(at)) {
        const others = same.filter((other) => !hasNoKey(other)).map(edgeOf);
        if (!mark) expect(others.filter((other) => other && says(other) === 'does not say'), why).toEqual([]);
        else if (says(mark) === 'does not say' && others.includes(undefined)) met['no key first'] += 1;
      }
    });
    // where no row says it the marks come in the order of the rows
    if (allSilent) {
      const order = [...standsAt.values()].flat();
      for (const at of order) {
        const same = order.filter((other) => ends(other) === ends(at));
        expect(same, why).toEqual([...same].sort((a, b) => a - b));
        if (same.length > 1) met['in their order'] += 1;
      }
    }
  }
  for (const [what, count] of Object.entries(met)) expect([what, count > 100], String(count)).toEqual([what, true]);
});

it('takes a row that lost its empty key for the edge without one, and a date for the same moment', () => {
  const places: Row[] = [{ place: 'oven', area: null }, { place: new Date(0), area: null }];
  const asks: Row[] = [{ ask: 1, from: 'oven', to: new Date(0) }, { ask: null, from: 'oven', to: new Date(0) }, { ask: 2, from: new Date(0), to: 'oven' }];
  const nodes: NetworkNode[] = [{ id: 'oven', x: 0, y: 0 }, { id: new Date(0).toISOString(), cell: new Date(0) as never, x: 0, y: 0 }];
  const mark = (at: number, row: Row): NetworkEdge => ({ source: at === 2 ? nodes[1]!.id : 'oven', target: at === 2 ? 'oven' : nodes[1]!.id, ...NOWHERE, row });
  const [blank, second] = [mark(1, {}), mark(2, asks[2]!)];
  const { edgeOf } = marksOn(mapOf(places, asks), COLUMNS, { nodes, edges: [blank, second] });
  expect([0, 1, 2].map(edgeOf)).toEqual([undefined, blank, second]);
});
