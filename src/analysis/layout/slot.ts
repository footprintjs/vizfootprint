import { LayoutError } from './contract.js';

/** Experimental. The box a node takes, in the unit the places are in. */
export interface NodeSize {
  readonly width: number;
  readonly height: number;
}

/** Experimental. The middle of one node, with y growing DOWNWARD. `null`: the layout has no place for it. */
export type NodePlace = { readonly x: number; readonly y: number } | null;

/** Experimental. What a layout is handed: plain data. The two ends of an edge are positions in `nodes`, as in the network `networkOf` answers. They point a way only when `directed`. */
export interface LayoutInput<Options = Readonly<Record<string, unknown>>> {
  readonly nodes: readonly NodeSize[];
  readonly edges: readonly { readonly source: number; readonly target: number }[];
  readonly directed: boolean;
  readonly options?: Options;
}

/** Experimental. A layout: a name, and one place per node. `./README.md` shows a small one. */
export interface NetworkLayout<Options = Readonly<Record<string, unknown>>> {
  readonly name: string;
  place(input: LayoutInput<Options>): readonly NodePlace[];
}

/**
 * Turn a y over: a layout counts y downward, and a recorded y grows upward.
 * Doing it twice gives the number back, and a zero stays the zero it was, so
 * no `-0` is ever made.
 */
export const turnOver = (y: number): number => (y === 0 ? y : -y);

/** One value as a refusal names it, short enough for one sentence. */
function shown(value: unknown): string {
  if (typeof value === 'string') return `the text ${JSON.stringify(value.slice(0, 40))}`;
  if (Array.isArray(value)) return `a list of ${value.length}`;
  return typeof value === 'object' && value !== null ? 'an object' : String(value);
}

/**
 * THE ONE CALLER OF A LAYOUT: run it, and judge its answer. One place per node,
 * each with two finite numbers or `null`, else it is refused by the layout's name.
 * The places come back as the slot says them, y growing downward.
 */
export function placesOf<Options>(layout: NetworkLayout<Options>, input: LayoutInput<Options>): NodePlace[] {
  const refuse = (problem: string): never => {
    throw new LayoutError(`the layout "${layout.name}" ${problem}`);
  };
  const { length } = input.nodes; // first: a layout may use up the list it is handed
  try {
    const answer: unknown = layout.place(input);
    if (!Array.isArray(answer)) return refuse(`must answer a list with one place per node, and answered ${shown(answer)}`);
    if (answer.length !== length) return refuse(`must answer one place per node; nodes: ${length}, places answered: ${answer.length}`);
    return Array.from(answer as readonly unknown[], (place, i) => {
      if (place === null) return null;
      const { x, y } = Object(place) as { readonly x?: unknown; readonly y?: unknown };
      if (Number.isFinite(x) && Number.isFinite(y)) return { x: x as number, y: y as number };
      const said = x === undefined && y === undefined ? shown(place) : `{ x: ${shown(x)}, y: ${shown(y)} }`;
      return refuse(`must place a node at { x, y }, two finite numbers, or answer null; it answered ${said} for node ${i}`);
    });
  } catch (error) {
    if (error instanceof LayoutError) throw error;
    return refuse(`stopped: ${error instanceof Error ? error.message : String(error)}`); // also when the answer cannot be read
  }
}
