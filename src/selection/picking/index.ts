import { bindRowKey, pickField, emitPick, outlineIds, pickOrigin, pickQuantity } from './emission.js';
import { validateNearby } from './options.js';
import { pickInside, pickMethod, picker } from './pick.js';

/** Keep the original grouped API. New renderers can import just the rules they use. */
export const markPicking = /* @__PURE__ */ Object.freeze({
  picker, bindRowKey, pickField, inside: pickInside, methodFor: pickMethod,
  emitPick, outlineIds, pickOrigin, quantity: pickQuantity, validateNearby,
});
