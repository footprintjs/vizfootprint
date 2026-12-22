// @vitest-environment jsdom
/**
 * RANDOM TABLES WITH LEVELS AND RANDOM GESTURES ON THE REAL CHART. After every one the map that is drawn is what the slow
 * way (`src/network/maps.fixture.ts`) reads from the pick in force, what is dimmed is what the slow way says is filtered
 * out, and a chart mounted that moment draws the same bytes.
 */
import { act, cleanup, fireEvent } from '@testing-library/react';
import { clauseFromWire } from 'vizfootprint/data';
import type { MapNode } from 'vizfootprint/interaction';
import { afterEach, expect, it, vi } from 'vitest';
import { makeRng } from '../../../../src/fdr/rng.js';
import { nameOf, namesOf, pickOne, randomWorld, slowly } from '../../../../src/network/maps.fixture.js';
import { shopDef, VIEWS } from '../../adapter/shop.fixture.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { drawShop } from './inside.fixture.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

/** The page without what was answered to the person who pressed. */
const bytes = (el: HTMLElement) => el.innerHTML.replace(/<p role="status">.*?<\/p>/, '');
const markName = ({ key, box }: MapNode) => (box ? `box ${namesOf(box.path)}` : `row ${nameOf(key)}`);

it('draws the map of the pick after every press, key, step of the path, step in time and undo', async () => {
  const rng = makeRng(20261223);
  const met: Record<string, number> = {};
  const count = (what: string) => { met[what] = (met[what] ?? 0) + 1; };
  for (let made = 0; made < 40;) {
    const world = randomWorld(rng);
    const { levels, boxRows, edges } = world;
    if (!edges.length) continue; // a table with no rows has no columns to read
    made += 1;
    const rows = [{ ...Object.fromEntries(levels.map((level) => [level, null])), ...world.rows[0]! }, ...world.rows.slice(1)];
    const def = shopDef({ places: { rows, key: 'key', levels, boxRows }, asks: { rows: edges } } as never);
    const directed = { ...def, relations: def.relations!.slice(0, 2).map(({ from, to, end }) => ({ from, to: { ...to, column: 'key' }, ...(world.directed && { end }) })) };
    const others = { ...directed, data: { places: directed.data['places']!, asks: directed.data['asks']! }, actors: { map: { actor: 'user' } }, encodings: directed.encodings!.slice(0, 1) };
    // what another chart left of the two tables, as the host passes it on
    const [keptNodes, keptEdges] = [rows, edges].map((all) => new Set(all.filter(() => rng.next() < 0.7)));
    const options = { def: others as never, nodeChannels: { key: 'key' }, request: { columns: { source: 'from', target: 'to' }, directed: world.directed }, rows: (table: string, all: readonly object[]) => all.filter((row) => (table === 'places' ? keptNodes! : keptEdges!).has(row as never)) as never };
    const shop = await drawShop(options);
    const slow = slowly(world);
    const byKey = new Map(rows.map((row) => [nameOf(row.key), row]));

    const check = async () => {
      const own = shop.view.getState().selections.find(({ viewId }) => viewId === VIEWS.nodes);
      const { path } = own ? slow.mapOfPick(clauseFromWire(own.kind, own.field, own.value, own.fields)!) : { path: [] };
      const map = shop.map(), want = slow.mapAt(path), names = map.nodes.map(markName);
      expect([JSON.parse(namesOf(map.path)), map.fates, Object.values(map.fates).reduce((sum, n) => sum + n)]).toEqual([path, want.fates, edges.length]);
      expect(new Set(names)).toEqual(new Set([...want.inside, ...want.beside]));
      // each of them is drawn, once, and the drawing says no other
      expect([new Set(shop.marks()).size, shop.lines()]).toEqual([names.length, want.lines.length]);
      expect(shop.path().filter((step) => step !== 'Let go')).toHaveLength(path.length > 3 ? 4 : path.length + 1);
      const kept = (row: number) => keptNodes!.has(rows[row]! as never);
      expect(shop.dim()).toEqual(shop.marks().filter((_, at) => !slow.within(names[at]!).some(kept)));
      const bright = (row: number) => keptEdges!.has(edges[row]! as never) && (['from', 'to'] as const).every((end) => keptNodes!.has(byKey.get(nameOf(edges[row]![end]))! as never));
      // edges here have no key: of those with the same ends nobody can say which one is left
      const alike = (row: number) => edges.filter((edge) => String(edge['from']) === String(edges[row]!['from']) && String(edge['to']) === String(edges[row]!['to'])).length;
      if (edges.every((_, row) => alike(row) === 1)) {
        const dimmed = [...shop.el.querySelectorAll('[data-edge]')].map((line) => line.querySelector('.vzf-dim') !== null);
        expect(dimmed).toEqual(map.edges.map(({ row, rows: under = [row] }) => !under.some(bright)));
        count('lines judged');
      }
      const fresh = await drawShop({ ...options, on: shop });
      expect(bytes(fresh.el)).toBe(bytes(shop.el));
      act(() => fresh.unmount());
      fresh.el.remove();
      count(path.length ? `depth ${path.length}` : 'first map');
    };

    await check();
    for (let step = 0; step < 10; step += 1) {
      const { records } = shop.session.log, sent = shop.sent.length;
      const node = pickOne(rng, shop.marks()), line = Math.floor(rng.next() * shop.lines());
      const nowhere = { clientX: -500, clientY: -500 };
      const [what, go] = pickOne<readonly [string, () => Promise<void>]>(rng, [
        ...Array.from({ length: 6 }, () => ['press', () => shop.press(node)] as const),
        ['add', () => shop.press(node, { shiftKey: true })], ['nothing', () => shop.pressAt(nowhere)],
        ['up', () => shop.key('ArrowUp', { altKey: true })], ['clear', () => shop.key('Delete')], ['first', () => shop.pressStep('All')],
        ...(shop.lines() ? [['line', () => shop.pressLine(line)] as const] : []),
        ...(records.length ? [['seek', () => shop.settle(() => shop.view.seek(pickOne(rng, records).id))] as const] : []),
        ...(records.length && shop.view.getState().cursor === records.at(-1)!.id ? [['undo', () => shop.settle(() => shop.view.undo(records.at(-1)!.id))] as const] : []),
      ]);
      await go();
      count(what);
      // a gesture sends one emission or none, and each one is one act at the most
      if (!['seek', 'undo'].includes(what)) {
        expect(shop.sent.length - sent).toBeLessThanOrEqual(1);
        expect(shop.session.log.records.length - records.length).toBeLessThanOrEqual(shop.sent.length - sent);
      }
      // the pointer and the ring of the keyboard are nobody's record, and a fresh chart has neither
      await shop.settle(() => fireEvent.blur(shop.svg()));
      await check();
    }
    act(() => shop.unmount());
    shop.el.remove();
  }
  for (const [what, least] of Object.entries({ 'first map': 100, 'depth 1': 60, 'depth 2': 25, 'lines judged': 40, press: 100, up: 10, undo: 10, seek: 10, line: 10 })) expect([what, met[what]! >= least]).toEqual([what, true]);
}, 120_000);
