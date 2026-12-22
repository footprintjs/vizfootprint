/** The kitchen of the network examples, asked without the library. */
import { steps } from '../../src/gallery/kitchen.ts';

/** Every thing the steps lead to from this one. Or back, to everything it is made from. */
export function follow(seed, way = 'on') {
  const [here, there] = way === 'on' ? ['from', 'to'] : ['to', 'from'];
  const found = new Set([seed]);
  for (const name of found) for (const step of steps) if (step[here] === name) found.add(step[there]);
  found.delete(seed);
  return [...found].sort();
}
