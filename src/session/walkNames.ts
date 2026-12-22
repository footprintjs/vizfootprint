/**
 * THE WALKS THIS BUILD KNOWS, BY NAME: the one list every reader of a walk's
 * name asks, so a new walk is added once. What each one does is
 * `./neighbourhood.ts`.
 */
import type { DirectedDerivation, NeighbourhoodDerivation } from '../data/index.js';

/** Either end joins. Every network answers these. */
const UNDIRECTED: readonly NeighbourhoodDerivation[] = ['ego', 'path', 'component'];

/** These follow the direction the edge declares (`../def/relations.ts`, law 8), and are refused where it declares none. */
const DIRECTED: readonly DirectedDerivation[] = ['upstream', 'downstream'];

/** The names to offer a reader: the directed two only on a dashboard that declares a direction, because no other can run them. */
export function walksOffered(directed: boolean): readonly string[] {
  return directed ? [...UNDIRECTED, ...DIRECTED] : UNDIRECTED;
}

/** Does this walk follow the declared direction? */
export function isDirectedWalk(derivation: unknown): derivation is DirectedDerivation {
  return (DIRECTED as readonly unknown[]).includes(derivation);
}

/** Can this build run a walk of this name, on some network? */
export function isKnownWalk(derivation: unknown): derivation is NeighbourhoodDerivation | DirectedDerivation {
  return isDirectedWalk(derivation) || (UNDIRECTED as readonly unknown[]).includes(derivation);
}
