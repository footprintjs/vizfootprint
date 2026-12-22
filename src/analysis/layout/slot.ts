import { LayoutError } from './contract.js';

/** Experimental. The box a node takes, in the unit the places are in. */
export interface NodeSize {
  readonly width: number;
  readonly height: number;
}

/** Experimental. The middle of one node, `[x, y]`, with y growing DOWNWARD. `null`: the layout has no place for it. */
export type NodePlace = readonly [number, number] | null;

/** Experimental. What a layout is handed: plain data. An edge is two positions in `nodes`, and points from the first to the second when `directed`. */
export interface LayoutInput<Options = Readonly<Record<string, unknown>>> {
  readonly nodes: readonly NodeSize[];
  readonly edges: readonly (readonly [number, number])[];
  readonly directed: boolean;
  readonly options: Options;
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

/** Each number is asked for by its position, because `every` passes over one that was never set. */
const isPlace = (place: unknown): place is readonly [number, number] => Array.isArray(place) && place.length === 2 && Number.isFinite(place[0]) && Number.isFinite(place[1]);

/** An answer as the refusal names it, short enough for one sentence. */
function shown(value: unknown): string {
  if (Array.isArray(value)) return value.length > 4 ? `a list of ${value.length}` : `[${Array.from(value, shown).join(', ')}]`;
  if (typeof value === 'string') return `the text ${JSON.stringify(value.slice(0, 40))}`;
  return typeof value === 'object' && value !== null ? 'an object' : String(value);
}

/**
 * THE ONE CALLER OF A LAYOUT: run it, and judge its answer. One place per node,
 * each two finite numbers or `null`, else it is refused by the layout's name.
 * The places come back as the slot says them, y growing downward.
 */
export function placesOf<Options>(layout: NetworkLayout<Options>, input: LayoutInput<Options>): NodePlace[] {
  const refuse = (problem: string): never => {
    throw new LayoutError(`the layout "${layout.name}" ${problem}`);
  };
  let answer: unknown;
  try {
    answer = layout.place(input);
  } catch (error) {
    if (error instanceof LayoutError) throw error;
    return refuse(`stopped: ${error instanceof Error ? error.message : String(error)}`);
  }
  const { length } = input.nodes;
  if (!Array.isArray(answer)) return refuse(`must answer a list with one place per node, and answered ${shown(answer)}`);
  if (answer.length !== length) return refuse(`must answer one place per node; nodes: ${length}, places answered: ${answer.length}`);
  return Array.from(answer as readonly unknown[], (place, i) => {
    if (place === null) return null;
    return isPlace(place) ? [place[0], place[1]] : refuse(`must place a node at [x, y], two finite numbers, or answer null; it answered ${shown(place)} for node ${i}`);
  });
}
