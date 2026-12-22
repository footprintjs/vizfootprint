// @vitest-environment jsdom
/**
 * RANDOM TABLES WITH LEVELS AND RANDOM GESTURES, ON A REAL SESSION. After every one the map is what the slow way
 * (`src/network/maps.fixture.ts`) reads from the pick that is in force, and a reader made that moment says the same.
 */
import { clauseFromWire } from 'vizfootprint/data';
import { buildDashboard } from 'vizfootprint/def';
import type { MapNode, NetworkMap } from 'vizfootprint/interaction';
import type { NetworkGesture } from 'vizfootprint/session';
import { expect, it } from 'vitest';
import { makeRng } from '../../../../src/fdr/rng.js';
import { nameOf, namesOf, pickOne, randomWorld, slowly } from '../../../../src/network/maps.fixture.js';
import { networkInside } from '../../adapter/networkInside.js';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { mapIn, VIEWS } from '../../adapter/shop.fixture.js';
import { drawingOver, MARK } from './drawing.fixture.js';

const markName = ({ key, box }: MapNode) => (box ? `box ${namesOf(box.path)}` : `row ${nameOf(key)}`);

it('answers the map of the pick after every gesture, step in time and undo', async () => {
  const rng = makeRng(20261222);
  const met: Record<string, number> = {};
  const count = (what: string) => { met[what] = (met[what] ?? 0) + 1; };
  for (let made = 0; made < 60;) {
    const world = randomWorld(rng);
    const { edges, levels, boxRows, directed } = world;
    // the columns of a table given as rows are those of its first row
    const rows = [{ ...Object.fromEntries(levels.map((level) => [level, null])), ...world.rows[0]! }, ...world.rows.slice(1)];
    if (!edges.length) continue; // a table with no rows has no columns to read
    made += 1;
    const session = buildDashboard({
      data: { places: { rows, key: 'key', levels, boxRows }, asks: { rows: edges } },
      actors: { map: { actor: 'user' } },
      capabilities: [{ viewId: 'map', canProbe: true, encodings: ['point', 'match', 'cell'] }],
      encodings: [{ viewId: 'map', chartKind: 'network', channels: ['x', 'y'], layers: [
        { layerId: 'places', table: 'places', chartKind: 'point', channels: ['x', 'y'] },
        { layerId: 'asks', table: 'asks', chartKind: 'line', channels: ['x', 'y'] },
      ] }],
      defaultTable: 'places',
    }).createSession({ as: 'user' });
    const view = createSessionView(sessionSource(session), { as: 'user' });
    const request = { views: VIEWS, columns: { source: 'from', target: 'to' }, directed };
    const drawing = drawingOver(session, view, request);
    const slow = slowly(world);

    const check = async () => {
      const { network: map } = await drawing.draw();
      const own = view.getState().selections.find(({ viewId }) => viewId === VIEWS.nodes);
      const { path } = own ? slow.mapOfPick(clauseFromWire(own.kind, own.field, own.value, own.fields)!) : { path: [] };
      expect(JSON.parse(namesOf(map.path))).toEqual(path);
      const want = slow.mapAt(path);
      const names = map.nodes.map(markName);
      const inside = map.nodes.filter(({ beside }) => !beside).length;
      expect(names.slice(0, inside)).toEqual(want.inside);
      expect(new Set(names.slice(inside))).toEqual(want.beside);
      expect(map.edges.map(({ row, source, target, rows: under }) => ({ source: names[source], target: names[target], rows: under ?? [row], lifted: under !== undefined }))).toEqual(want.lines);
      expect(map.fates).toEqual(want.fates);
      expect(Object.values(map.fates).reduce((sum, n) => sum + n)).toBe(edges.length);
      // every mark is inside the frame, and none lies over another
      const { width, height, places } = drawing.placed();
      const { nodes: drawn } = drawing.frame().picture;
      expect([drawn.length, places.length]).toEqual([map.nodes.length, map.nodes.length]);
      drawn.forEach((a, at) => {
        expect(a.x - MARK.width / 2 >= 0 && a.y - MARK.height / 2 >= 0 && a.x + MARK.width / 2 <= width && a.y + MARK.height / 2 <= height).toBe(true);
        for (const b of drawn.slice(at + 1)) expect(Math.abs(a.x - b.x) < MARK.width && Math.abs(a.y - b.y) < MARK.height).toBe(false);
      });
      // a reader that saw none of the walk
      const other = createSessionView(sessionSource(session), { as: 'user' });
      await other.refresh();
      const fresh = networkInside(session, other, request);
      const facts = ({ path, nodes, edges: lines, fates, omitted }: NetworkMap) => ({ path, nodes, lines, fates, omitted });
      expect(facts((await mapIn(fresh)).map)).toEqual(facts(map));
      fresh.dispose();
      count(path.length ? `depth ${path.length}` : 'first map');
    };

    await check();
    for (let step = 0; step < 14; step += 1) {
      const { network: map, picture } = drawing.frame();
      const { records } = session.log;
      const chance = rng.next();
      if (chance < 0.1 && records.length) {
        session.seek(pickOne(rng, records).id);
        count('seek');
      } else if (chance < 0.2 && records.length && view.getState().cursor === records.at(-1)!.id) {
        await session.undo(records.at(-1)!.id);
        count('undo');
      } else {
        const node = { node: pickOne(rng, map.nodes.map((_, at) => at)) }, edge = { edge: pickOne(rng, map.edges.map((_, at) => at)) };
        const gesture = pickOne<NetworkGesture>(rng, [
          ...Array.from({ length: 6 }, (): NetworkGesture => ({ kind: 'press', mark: node })),
          { kind: 'press', mark: node, add: true }, { kind: 'press', mark: edge }, { kind: 'walk', mark: node }, { kind: 'press' }, { kind: 'clear' },
          { kind: 'open', path: map.path.slice(0, -1) },
        ]);
        const answer = await drawing.act(gesture, picture);
        count(answer.kind);
        // one act, or none
        expect(session.log.records.length - records.length).toBe(answer.kind === 'dispatched' && answer.result.ok ? 1 : 0);
      }
      await check();
    }
    drawing.end();
  }
  // the walk went everywhere it can go
  for (const [what, least] of Object.entries({ 'first map': 100, 'depth 1': 100, 'depth 2': 50, 'depth 3': 10, dispatched: 300, miss: 50, refused: 30, seek: 30, undo: 30 })) expect([what, met[what]! >= least]).toEqual([what, true]);
}, 120_000);
