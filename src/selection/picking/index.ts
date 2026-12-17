import { bindRowKey, pickField, emitPick, outlineIds, pickOrigin, quantity } from './emission.js';
import { validateNearby } from './options.js';
import { inside, methodFor, picker } from './pick.js';

/** Keep the original grouped API. New renderers can import just the rules they use. */
export const markPicking = /* @__PURE__ */ Object.freeze({ picker, bindRowKey, pickField, inside, methodFor, emitPick, outlineIds, pickOrigin, quantity, validateNearby });
