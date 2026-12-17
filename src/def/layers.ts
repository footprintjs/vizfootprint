// Implementation and design notes in layer/README.md.
export { markerRefusal, validateLayers } from './layer/shape.js';
export { AXIS_KEYS } from './layer/resolution.js';
export { validateFrame } from './layer/frame.js';
export { validateDeclaredGestures } from './layer/gestures.js';
export type { DeclaredVoice } from './layer/gestures.js';
export type { FrameView } from './layer/binders.js';
export { layerLinkViewOf, readsOwnTable, ownRowsOf, layerLinkViewsOf } from './layer/links.js';
export { declaredLayerAddresses, layerSurfaceOf, layerSurfacesOf } from './layer/surfaces.js';
export type { LayerSurface } from './layer/surfaces.js';
