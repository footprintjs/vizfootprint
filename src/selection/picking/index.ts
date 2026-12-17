import { bindRowKey, pickField, emitPick, outlineIds, pickOrigin, quantity } from './emission.js';
import { validateNearby } from './options.js';
import { inside, methodFor, picker } from './pick.js';

/** Plain JavaScript selection rules. Renderers supply projected marks and a session emitter. */
export const markPicking = Object.freeze({ picker, bindRowKey, pickField, inside, methodFor, emitPick, outlineIds, pickOrigin, quantity, validateNearby });
