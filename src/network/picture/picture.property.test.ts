/** What must hold for every network, over random ones from fixed seeds. */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import { networkOfPairs, samples } from './network.fixture.js';
import { networkPicture } from './picture.js';
import type { NetworkMark, PlacedShape, Point } from './types.js';

const SAMPLES = samples(120);
const pictures = SAMPLES.flatMap((sample) => [false, true].map((around) => ({
  ...sample, name: `${sample.name}, ${around ? 'going around' : 'straight'}`, around, picture: networkPicture(sample.network, sample.places, { around }),
})));

/** How far a point is from a border, by its own arithmetic. */
function fromBorder(place: PlacedShape, p: Point): number {
  const dx = Math.abs(p.x - place.x), dy = Math.abs(p.y - place.y);
  if ('r' in place) return Math.abs(Math.hypot(dx, dy) - place.r);
  const w = place.width / 2, h = place.height / 2;
  if (dx > w || dy > h) return Math.hypot(Math.max(0, dx - w), Math.max(0, dy - h));
  return Math.min(w - dx, h - dy);
}

/** Is a point in a shape at least `deep` px from its border? */
const within = (place: PlacedShape, p: Point, deep = 0): boolean => ('r' in place
  ? Math.hypot(p.x - place.x, p.y - place.y) <= place.r - deep
  : Math.abs(p.x - place.x) <= place.width / 2 - deep && Math.abs(p.y - place.y) <= place.height / 2 - deep);

/** How far a point is from a straight piece, from the three sides of the triangle they make. */
function fromPiece(p: Point, a: Point, b: Point): number {
  const [pa, pb, ab] = [Math.hypot(p.x - a.x, p.y - a.y), Math.hypot(p.x - b.x, p.y - b.y), Math.hypot(a.x - b.x, a.y - b.y)];
  if (pa * pa > pb * pb + ab * ab || pb * pb > pa * pa + ab * ab) return Math.min(pa, pb);
  const half = (pa + pb + ab) / 2;
  return (2 * Math.sqrt(Math.max(0, half * (half - pa) * (half - pb) * (half - ab)))) / ab;
}

describe('every picture', () => {
  it('starts and ends each line on the borders of its own two nodes', () => {
    let lines = 0;
    for (const { name, network, places, picture } of pictures) for (const { edge, source, target, points } of picture.edges) {
      expect(network.edges[edge], name).toMatchObject({ source, target });
      const [s, t] = [places[source]!, places[target]!];
      // With no direction a line runs from the node that comes first, whichever end its row names first.
      const [first, last] = network.directed || source <= target ? [s, t] : [t, s];
      expect(fromBorder(first, points[0]!), `${name}, edge ${edge}`).toBeLessThan(1e-6);
      expect(fromBorder(last, points.at(-1)!), `${name}, edge ${edge}`).toBeLessThan(1e-6);
      // Neither end is drawn inside the other node, unless it is a loop.
      if (source !== target) expect(within(last, points[0]!) || within(first, points.at(-1)!), `${name}, edge ${edge}`).toBe(false);
      lines++;
    }
    expect(lines).toBeGreaterThan(2000);
  });

  it('leaves and arrives from outside, so no arrowhead lies under the node it points at', () => {
    // Two nodes, near and far, in every direction, with a third between them for the lines to go around.
    let bowed = 0;
    const shapes: [PlacedShape, PlacedShape][] = [
      [{ x: 0, y: 0, width: 120, height: 40 }, { x: 0, y: 0, width: 120, height: 40 }], [{ x: 0, y: 0, r: 20 }, { x: 0, y: 0, r: 20 }],
      [{ x: 0, y: 0, width: 30, height: 90 }, { x: 0, y: 0, r: 8 }], [{ x: 0, y: 0, r: 40 }, { x: 0, y: 0, width: 80, height: 24 }],
    ];
    for (const [s, shape] of shapes) for (const around of [false, true]) for (const count of [1, 2, 3, 4]) for (const both of [false, true]) {
      const network = networkOfPairs(3, Array.from({ length: count }, (_, i) => (both && i % 2 ? [1, 0] : [0, 1])));
      for (let x = -320; x <= 320; x += 40) for (const y of [-300, -88, -45, 0, 60, 120, 333]) {
        const places = [s, { ...shape, x, y }, { x: x / 2, y: y / 2, r: 12 }];
        for (const { edge, points, arrow, source, target } of networkPicture(network, places, { around }).edges) {
          const name = `edge ${edge} of ${count} to ${x},${y}, ${JSON.stringify([s, shape])}, around ${around}`;
          const [from, to] = [places[source]!, places[target]!];
          const outside = (place: PlacedShape, a: Point, b: Point) => Array.from({ length: 21 }, (_, k) => k / 20)
            .every((t) => !within(place, { x: a.x * (1 - t) + b.x * t, y: a.y * (1 - t) + b.y * t }, 1e-6));
          const base = { x: (arrow![1]!.x + arrow![2]!.x) / 2, y: (arrow![1]!.y + arrow![2]!.y) / 2 };
          expect(outside(to, points.at(-2)!, points.at(-1)!), `the last piece, ${name}`).toBe(true);
          expect(outside(to, base, arrow![0]!), `the arrowhead, ${name}`).toBe(true);
          expect(outside(from, points[0]!, points[1]!), `the first piece, ${name}`).toBe(true);
          if (points.length > 2) bowed++;
        }
      }
    }
    expect(bowed).toBeGreaterThan(5000);
  }, 60_000);

  it('draws all edges of a bundle wherever a single edge between the two nodes is drawn, and none elsewhere', () => {
    // Unequal nodes and near ones: a bow has little to go by there.
    const shapes: [PlacedShape, PlacedShape][] = [
      [{ x: 0, y: 0, width: 120, height: 40 }, { x: 0, y: 0, width: 120, height: 40 }], [{ x: 0, y: 0, r: 8 }, { x: 0, y: 0, width: 300, height: 200 }],
      [{ x: 0, y: 0, r: 10 }, { x: 0, y: 0, r: 60 }], [{ x: 0, y: 0, width: 400, height: 12 }, { x: 0, y: 0, width: 12, height: 300 }], [{ x: 0, y: 0, r: 3 }, { x: 0, y: 0, r: 3 }],
    ];
    const seen = { drawn: 0, noRoom: 0 }, random = mulberry32(11);
    for (const [s, shape] of shapes) for (let tries = 0; tries < 400; tries++) {
      const far = random() * 420, turn = random() * 2 * Math.PI;
      const places = [s, { ...shape, x: far * Math.cos(turn), y: far * Math.sin(turn) }];
      const count = 1 + Math.floor(random() * 9), both = random() < 0.7;
      const drawn = (pairs: [number, number][], around = false) => networkPicture(networkOfPairs(2, pairs), places, { around }).edges;
      const pairs = Array.from({ length: count }, (_, i): [number, number] => (both && i % 2 ? [1, 0] : [0, 1]));
      const name = `${count} edges, ${both ? 'both ways' : 'one way'}, ${JSON.stringify(places)}`, room = drawn([[0, 1]]).length;
      for (const around of [false, true]) {
        const edges = drawn(pairs, around);
        expect(edges.length, `${name}, around ${around}`).toBe(room * count);
        expect(new Set(edges.map(({ path }) => path)).size, name).toBe(edges.length);
        // Each line leaves its two nodes at once and never comes back into one.
        for (const { points } of edges) for (const at of points) expect(places.some((place) => within(place!, at, 1e-6)), name).toBe(false);
      }
      seen[room ? 'drawn' : 'noRoom']++;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(100);
  });

  it('gives no two edges of one bundle the same path', () => {
    for (const { name, picture } of pictures) {
      // Both ways of reading a line count as one path.
      const paths = picture.edges.map(({ points }) => [JSON.stringify(points), JSON.stringify([...points].reverse())].sort()[0]);
      expect(new Set(paths).size, name).toBe(paths.length);
      const drawn = picture.edges.map(({ path }) => path);
      expect(new Set(drawn).size, name).toBe(drawn.length);
    }
  });

  it('finds each edge at its own middle, unless a node lies on top of it', () => {
    let found = 0, covered = 0;
    for (const { name, places, picture } of pictures) for (const { edge, middle } of picture.edges) for (const reach of [1, 6, 14]) {
      const mark = picture.markAt(middle, reach)!;
      if (mark && 'node' in mark) {
        expect(within(places[mark.node]!, middle), `${name}, edge ${edge}`).toBe(true);
        covered++;
      } else {
        expect(mark, `${name}, edge ${edge}, reach ${reach}`).toEqual({ edge });
        found++;
      }
    }
    expect(Math.min(found, covered)).toBeGreaterThan(200);
  });

  it('never lets a walk with the keys leave what is drawn, and reaches every node that has a place', () => {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'];
    for (const { name, places, picture } of pictures) {
      const drawn = { nodes: new Set(picture.nodes.map(({ node }) => node)), edges: new Set(picture.edges.map(({ edge }) => edge)) };
      expect([...drawn.nodes], name).toEqual(places.flatMap((place, i) => (place ? [i] : [])));
      const steppedOn = new Set<number>();
      for (const start of picture.nodes) {
        const seen = new Map<string, NetworkMark>([[JSON.stringify({ node: start.node }), { node: start.node }]]);
        for (const mark of seen.values()) for (const key of keys) {
          const to = picture.next(mark, key);
          if (!to) continue;
          expect('node' in to ? drawn.nodes.has(to.node) : drawn.edges.has(to.edge), `${name}, ${key} from ${JSON.stringify(mark)}`).toBe(true);
          if ('edge' in to) steppedOn.add(to.edge);
          seen.set(JSON.stringify(to), to);
        }
        for (const node of drawn.nodes) expect(seen.has(JSON.stringify({ node })), `${name}: ${node} from ${start.node}`).toBe(true);
        if (start.node > 4) break; // each walk visits everything, so a few starts are enough
      }
      expect(steppedOn, name).toEqual(drawn.edges);
    }
  }, 60_000);

  it('accounts for every edge and every node', () => {
    const total = { drawn: 0, noPlace: 0, noRoom: 0 };
    for (const { name, network, places, picture: { nodes, edges, counts } } of pictures) {
      const noPlace = network.edges.filter(({ source, target }) => !places[source] || !places[target]).length;
      expect(counts.edgesWithoutPlace, name).toBe(noPlace);
      expect(edges.length + counts.edgesWithoutPlace + counts.edgesWithoutRoom, name).toBe(network.edges.length);
      expect(nodes.length + counts.nodesWithoutPlace, name).toBe(network.nodes.length);
      total.drawn += edges.length; total.noPlace += noPlace; total.noRoom += counts.edgesWithoutRoom;
    }
    expect(Math.min(...Object.values(total))).toBeGreaterThan(10);
  });

  it('counts the lines behind a node as a slow look at every point of every line does, and only when asked', () => {
    let some = 0;
    for (const { name, around, places, picture } of pictures) {
      if (!around) { expect(picture.counts.edgesBehindNodes, name).toBe('not checked'); continue; }
      const behind = picture.edges.filter(({ source, target, points }) => places.some((place, node) => {
        if (!place || node === source || node === target) return false;
        return points.slice(1).some((to, i) => Array.from({ length: 101 }, (_, k) => k / 100).some((t) => {
          const at = { x: points[i]!.x * (1 - t) + to.x * t, y: points[i]!.y * (1 - t) + to.y * t };
          return within(place, at, 0.05);
        }));
      })).length;
      // A line that cuts a corner by less than the slow look can see may be counted, never the other way round.
      const counted = picture.counts.edgesBehindNodes as number;
      expect(counted, name).toBeGreaterThanOrEqual(behind);
      expect(counted - behind, name).toBeLessThanOrEqual(1);
      some += behind;
    }
    expect(some).toBeGreaterThan(20);
  }, 60_000);

  it('leaves fewer lines behind a node when lines go around', () => {
    let straight = 0, around = 0;
    for (const { network, places } of SAMPLES) {
      around += networkPicture(network, places, { around: true }).counts.edgesBehindNodes as number;
      // A lower bound for lines that do not go around: those with a corner inside a node.
      straight += networkPicture(network, places).edges.filter(({ points, source, target, middle }) => places.some((place, node) =>
        place && node !== source && node !== target && [...points, middle].some((at) => within(place, at)))).length;
    }
    expect(around).toBeLessThan(straight / 2);
  });

  it('keeps every edge of a pair that points both ways to its own right-hand side, and lets one cross only to a clear way', () => {
    const seen = { right: 0, crossed: 0 };
    for (const { name, network, places, picture, around } of pictures) {
      if (!network.directed) continue;
      const ends = new Set(network.edges.map(({ source, target }) => `${source} ${target}`));
      for (const { source, target, middle, points } of picture.edges) {
        if (source === target || !ends.has(`${target} ${source}`)) continue;
        const s = places[source]!, t = places[target]!, at = `${name}, ${source} to ${target}`;
        const side = (at: Point) => Math.sign((t.x - s.x) * (at.y - s.y) - (t.y - s.y) * (at.x - s.x));
        expect(side(middle), at).toBe(side(points[6]!));
        // Right of a line that runs to the right is down, because y grows downward.
        if (side(middle) === 1) { seen.right++; continue; }
        expect(around, at).toBe(true);
        for (const [node, place] of places.entries()) if (place && node !== source && node !== target) expect(points.some((p) => within(place, p)), at).toBe(false);
        seen.crossed++;
      }
    }
    expect(seen.right).toBeGreaterThan(100);
    expect(seen.crossed).toBeGreaterThan(20);
  });

  it('answers what a slow look at every mark answers, whatever reach was asked before', () => {
    const random = mulberry32(7);
    const seen = { nodes: 0, lines: 0, nothing: 0 };
    for (const { name, places, picture } of pictures) for (let i = 0; i < 40 && picture.edges.length > 0; i++) {
      const { points } = picture.edges[Math.floor(random() * picture.edges.length)]!;
      const from = points[Math.floor(random() * points.length)]!;
      const at = { x: from.x + (random() - 0.5) * 50, y: from.y + (random() - 0.5) * 50 }, reach = [6, 14, 1, 30][i % 4]!;
      const mark = picture.markAt(at, reach);
      const top = places.reduce((last, place, node) => (place && within(place, at) ? node : last), -1);
      if (top >= 0) { expect(mark, name).toEqual({ node: top }); seen.nodes++; continue; }
      const away = picture.edges.map((edge) => Math.min(...edge.points.slice(1).map((to, k) => fromPiece(at, edge.points[k]!, to))));
      const nearest = Math.min(...away);
      if (mark === undefined) { expect(nearest, name).toBeGreaterThan(reach - 1e-4); seen.nothing++; continue; }
      const own = away[picture.edges.findIndex(({ edge }) => 'edge' in mark && edge === mark.edge)]!;
      expect(own, name).toBeLessThan(reach + 1e-4);
      expect(own - nearest, name).toBeLessThan(1e-4);
      seen.lines++;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(200);
  });

  it('moves no line that is clear when lines go around', () => {
    let kept = 0, moved = 0;
    for (const { name, network, places } of SAMPLES) {
      const led = new Map(networkPicture(network, places, { around: true }).edges.map(({ edge, path }) => [edge, path]));
      for (const { edge, path, points, source, target } of networkPicture(network, places).edges) {
        // 4 px is the room a line keeps. Here a line counts as clear only when a slow look finds a little more.
        const clear = places.every((place, node) => !place || node === source || node === target || points.slice(1).every((to, i) =>
          Array.from({ length: 51 }, (_, k) => k / 50).every((t) => {
            const at = { x: points[i]!.x * (1 - t) + to.x * t, y: points[i]!.y * (1 - t) + to.y * t };
            return !within(place, at) && fromBorder(place, at) > 6;
          })));
        if (clear) { expect(led.get(edge), `${name}, edge ${edge}`).toBe(path); kept++; }
        else if (led.get(edge) !== path) moved++;
      }
    }
    expect(Math.min(kept, moved)).toBeGreaterThan(200);
  }, 60_000);

  it('counts the nodes that lie over another as a slow look at every pair does', () => {
    let some = 0;
    for (const { name, places, picture } of pictures) {
      const over = (a: PlacedShape, b: PlacedShape): boolean => {
        if (!('r' in a) && !('r' in b)) return Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2;
        const [round, other] = 'r' in a ? [a, b] : [b as PlacedShape & { r: number }, a];
        return within(other, round) || fromBorder(other, round) < round.r;
      };
      const slow = places.filter((a, i) => a && places.some((b, j) => b && i !== j && over(a, b))).length;
      expect(picture.counts.nodesOverlapping, name).toBe(slow);
      some += slow;
    }
    expect(some).toBeGreaterThan(200);
  });

  it('is the same picture for the same input', () => {
    for (const { network, places, around, picture } of pictures.slice(0, 80)) {
      const again = networkPicture(structuredClone(network), structuredClone(places), { around });
      expect([again.nodes, again.edges, again.counts]).toEqual([picture.nodes, picture.edges, picture.counts]);
    }
  });

  it('draws a network with no direction the same way whichever end each row names first', () => {
    for (const { name, network, places } of SAMPLES.filter((sample) => !sample.network.directed)) for (const around of [false, true]) {
      const turned = { ...network, edges: network.edges.map((edge, i) => (i % 3 ? { ...edge, source: edge.target, target: edge.source } : edge)) };
      const paths = (of: typeof network) => networkPicture(of, places, { around }).edges.map(({ edge, path, middle }) => ({ edge, path, middle }));
      expect(paths(turned), name).toEqual(paths(network));
    }
  });
});
