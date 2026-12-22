// PLACES FOR ONE MAP OF A NETWORK WITH BOXES. What stands inside is placed by
// a layout, in the middle. What stands beside it goes in rows along the top
// and the bottom edge, which are measured first. Same input, same places. The
// rules are in `./README.md`.
import type { LayoutInput, NetworkLayout, NodePlace, NodeSize } from '../slot.js';
import { MAP_SIDE_LIMIT, networkMap, oddSize, type PlacedMap } from './map.js';

/** Experimental. What the places need of a map: `mapAt` answers it, and so does a network without boxes. */
export interface MapShape {
  readonly directed: boolean;
  readonly nodes: readonly { readonly beside?: true }[];
  readonly edges: readonly {
    readonly source: number;
    readonly target: number;
    /** The edge rows a lifted line stands for. One line when absent. */
    readonly rows?: readonly number[];
  }[];
}

/** Experimental. */
export interface MapPlacing {
  /** The room there is, in pixels. A side may be 0. The answer is larger when the map needs more. */
  readonly size: NodeSize;
  /** The size of each of the map's `nodes`, in their order. */
  readonly sizes: readonly NodeSize[];
  /** Places what stands inside: `layered`, `grid`, `stress`, or a layout of your own. */
  readonly layout: NetworkLayout;
}

// Between two marks of a row, between two rows, and around the whole map.
const GAP = 24;
// Between the rows at an edge and what stands inside, so a line between them can be seen.
const APART = 64;

// Every size is judged here, before a layout sees the ones inside, so a sentence names a mark by its place on the map.
function wrongSize(count: number, { size, sizes }: MapPlacing): { readonly rejected: string } | undefined {
  const came = (sizes as MapPlacing['sizes'] | undefined)?.length;
  if (came !== count) return { rejected: `a map of ${count} nodes and boxes needs ${count} sizes, and ${came ?? 'none'} came` };
  const { width, height } = Object(size) as NodeSize;
  if (![width, height].every((side) => Number.isFinite(side) && side >= 0 && side <= MAP_SIDE_LIMIT)) return { rejected: `the room for a map is ${String(width)} by ${String(height)} pixels, and each side must be from 0 to ${MAP_SIDE_LIMIT}` };
  return oddSize(sizes);
}

// The marks of one edge of the map, in rows no wider than `width`.
function rowsOf(marks: readonly number[], sizes: readonly NodeSize[], width: number) {
  const rows: { marks: number[]; width: number; height: number }[] = [];
  for (const mark of marks) {
    const size = sizes[mark]!;
    const row = rows.at(-1);
    if (row === undefined || row.width + GAP + size.width > width) rows.push({ marks: [mark], width: size.width, height: size.height });
    else {
      row.marks.push(mark);
      row.width += GAP + size.width;
      row.height = Math.max(row.height, size.height);
    }
  }
  return { rows, height: rows.reduce((sum, row) => sum + row.height, 0) + GAP * Math.max(0, rows.length - 1) };
}

/**
 * Experimental. A place for every node and box of one map, in pixels from the top left corner, or one sentence that says why not.
 */
export function placesOnMap({ directed, nodes, edges }: MapShape, placing: MapPlacing): PlacedMap | { readonly rejected: string } {
  const wrong = wrongSize(nodes.length, placing);
  if (wrong) return wrong;
  const { size, sizes, layout } = placing;
  const inside = nodes.flatMap(({ beside }, at) => (beside ? [] : [at]));
  const turn = new Map(inside.map((node, at) => [node, at]));
  const within: LayoutInput['edges'][number][] = [];
  // of each mark beside: the lines that come from it less those that go to it, and what it is joined to
  const beside = new Map(nodes.flatMap(({ beside: is }, at) => (is ? [[at, { from: 0, joined: [] as number[] }] as [number, { from: number; readonly joined: number[] }]] : [])));
  for (const { source, target, rows } of edges) {
    const [a, b] = [turn.get(source), turn.get(target)];
    if (a !== undefined && b !== undefined) {
      within.push({ source: a, target: b });
      continue;
    }
    const [mark, other, way] = a === undefined ? [source, target, 1] : [target, source, -1];
    const seen = beside.get(mark)!;
    seen.from += way * (rows?.length ?? 1);
    seen.joined.push(turn.get(other)!);
  }

  const middle = networkMap(layout, { nodes: inside.map((node) => sizes[node]!), edges: within, directed });
  if ('rejected' in middle) return middle;

  // over what it is joined to, so its lines cross the fewest others
  const over = ([, { joined }]: readonly [number, { readonly joined: readonly number[] }]): number =>
    joined.reduce((sum, at) => sum + (middle.places[at]?.x ?? middle.width / 2), 0) / joined.length;
  const ordered = [...beside].sort((a, b) => over(a) - over(b));
  const edge = (top: boolean) => ordered.flatMap(([mark, { from }]) => ((directed && from >= 0) === top ? [mark] : []));

  const width = [...beside.keys()].reduce((most, mark) => Math.max(most, sizes[mark]!.width + 2 * GAP), Math.max(size.width, middle.width + 2 * GAP));
  const [above, below] = [rowsOf(edge(true), sizes, width - 2 * GAP), rowsOf(edge(false), sizes, width - 2 * GAP)];
  const taken = ({ height: rows }: { readonly height: number }): number => GAP + (rows > 0 ? rows + APART : 0);
  const height = Math.max(size.height, taken(above) + middle.height + taken(below));
  if (Math.max(width, height) > MAP_SIDE_LIMIT) {
    return { rejected: `this map needs ${Math.round(width)} by ${Math.round(height)} pixels, and the longest side one may have is ${MAP_SIDE_LIMIT}; give it more room to the side, or make its nodes and boxes smaller` };
  }

  const places: NodePlace[] = nodes.map(() => null);
  const room = height - taken(above) - taken(below);
  const [left, top] = [(width - middle.width) / 2, taken(above) + (room - middle.height) / 2];
  middle.places.forEach((place, at) => { places[inside[at]!] = place && { x: left + place.x, y: top + place.y }; });
  for (const [{ rows }, from] of [[above, GAP], [below, height - GAP - below.height]] as const) {
    let y = from;
    for (const row of rows) {
      let x = (width - row.width) / 2;
      for (const mark of row.marks) {
        places[mark] = { x: x + sizes[mark]!.width / 2, y: y + row.height / 2 };
        x += sizes[mark]!.width + GAP;
      }
      y += row.height + GAP;
    }
  }
  return { width, height, places };
}
