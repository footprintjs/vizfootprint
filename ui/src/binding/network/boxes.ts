// WHAT KNOWS BOXES. A frame of a map brings it along, so a page that draws a network without boxes does not load it.
import { chosenHere } from './mapChosen.js';
import { mapDetails } from './mapDetails.js';
import { mapMark, mapNotes } from './mapWords.js';
import { sameOnMap, trail } from './trail.js';

/** Experimental. Pass it on in the frame as it is. What it holds is between the parts of this folder, and may change. */
export const networkBoxes = { chosen: chosenHere, notes: mapNotes, mark: mapMark, describe: mapDetails, trail, same: sameOnMap } as const;
/** Experimental. The type of `networkBoxes`. */
export type NetworkBoxes = typeof networkBoxes;
