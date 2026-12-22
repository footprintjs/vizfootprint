// THE WAY INTO A MAP AS STEPS A PERSON CAN PRESS, and what is picked and cannot be seen. For a path in any tool.
import type { NetworkGesture } from 'vizfootprint/session';
import { mapIn, type NetworkFrame } from './frame.js';
import { pathNames, reasonWords, stillSelected } from './mapWords.js';
import { saidName } from './words.js';

/** Experimental. One step of the path. */
export interface NetworkStep {
  readonly name: string;
  /** What a press on it is, for the `act` that the surface has too. */
  readonly gesture: Extract<NetworkGesture, { kind: 'open' }>;
}
/** Experimental. Something that is picked and not on this map, and the gesture that lets it go. */
export interface NetworkNotice {
  readonly words: string;
  readonly gesture: NetworkGesture;
}
/** Experimental. */
export interface NetworkSteps {
  /** From the first map to the one that is open, which is the last. */
  readonly steps: readonly NetworkStep[];
  readonly notices: readonly NetworkNotice[];
}

/** Experimental. The path of the map that is drawn. A network without boxes has the first step alone. `first` names it. */
export function networkSteps(frame: NetworkFrame, first = 'All'): NetworkSteps {
  const map = mapIn(frame), nameOf = saidName(frame.nameOf);
  const start: NetworkStep = { name: first, gesture: { kind: 'open', path: [] } };
  if (map === undefined) return { steps: [start], notices: [] };
  const reason = reasonWords(frame, map, nameOf), still = stillSelected(frame, map, nameOf);
  return {
    steps: [start, ...pathNames(map, nameOf).map((name, at): NetworkStep => ({ name, gesture: { kind: 'open', path: map.path.slice(0, at + 1) } }))],
    notices: [
      ...(reason === undefined ? [] : [{ words: reason, gesture: start.gesture }]),
      // on a map of boxes a selected line is let go first
      ...(still === undefined ? [] : [{ words: still, gesture: { kind: 'clear' } as const }]),
    ],
  };
}
