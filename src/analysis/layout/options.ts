import { LAYOUT_ALGORITHMS, type LayoutAlgorithm } from './contract.js';

/** The options that belong to one layout. Every other option (the tables, the columns, the id) belongs to all of them. */
export const LAYOUT_OWN_OPTIONS: Readonly<Record<LayoutAlgorithm, readonly string[]>> = {
  stress: ['seed', 'iterations'],
  layered: ['width', 'height'],
  grid: ['width', 'height', 'row', 'column'],
};

const EVERY_OWN: readonly string[] = [...new Set(Object.values(LAYOUT_OWN_OPTIONS).flat())];

/**
 * What is wrong with the options beside each other, one `[option, problem]`
 * each. An option of another layout is refused, because a layout that ignored
 * it would leave its reader waiting for something that never comes.
 */
export function layoutOptionProblems(name: string, own: readonly string[], options: Readonly<Record<string, unknown>>): (readonly [string, string])[] {
  const problems = EVERY_OWN.filter((option) => options[option] !== undefined && !own.includes(option)).map((option): readonly [string, string] => {
    const takenBy = LAYOUT_ALGORITHMS.filter((other) => LAYOUT_OWN_OPTIONS[other].includes(option)).map((other) => `"${other}"`).join(' and ');
    return [option, `is an option of the layout ${takenBy}, and the layout "${name}" takes ${own.join(', ')}`];
  });
  if (!own.includes('row')) return problems;
  for (const [given, missing] of [['row', 'column'], ['column', 'row']] as const) {
    if (options[given] !== undefined && options[missing] === undefined) problems.push([given, `needs "${missing}" beside it: name both columns, or neither to fill a block in row order`]);
  }
  return problems;
}
