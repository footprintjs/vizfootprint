import { LAYOUT_ALGORITHMS, noLayoutNamed, type LayoutAlgorithm } from '../contract.js';
import { grid } from '../grid.js';
import { layered } from '../layered.js';
import type { LayoutInput, NetworkLayout } from '../slot.js';
import { mapOf, type PlacedMap } from './map.js';
import { stressInPixels } from './stressInPixels.js';

/** The layouts a drawing may name. The only module of this folder that carries all of them. */
const NAMED: Readonly<Record<LayoutAlgorithm, NetworkLayout>> = { stress: stressInPixels, layered, grid };

/** The layout a drawing asks for, by its name or brought along, or why it is none. */
export function layoutOf(layout: LayoutAlgorithm | NetworkLayout): NetworkLayout | { readonly rejected: string } {
  if (typeof layout === 'string') return Object.hasOwn(NAMED, layout) ? NAMED[layout] : { rejected: noLayoutNamed(layout) };
  // JavaScript hands in anything
  try {
    const { name, place } = Object(layout) as Partial<NetworkLayout>;
    if (typeof name === 'string' && typeof place === 'function') return layout;
  } catch { /* what cannot be read is no layout */ }
  return { rejected: `a layout is one of the names ${LAYOUT_ALGORITHMS.join(', ')}, or an object with a "name" and a function "place"` };
}

/** {@link mapOf} for a name or a layout of the host's own. */
export function drawnMap(layout: LayoutAlgorithm | NetworkLayout, input: Omit<LayoutInput, 'options'>): PlacedMap | { readonly rejected: string } {
  const found = layoutOf(layout);
  return 'rejected' in found ? found : mapOf(found, input);
}
