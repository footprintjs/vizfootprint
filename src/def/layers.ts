/**
 * LAYERS — A VIEW OVER MORE THAN ONE TABLE, REFUSED AT DECLARATION IN SENTENCES.
 *
 * A view has no table of its own: the session gates every act on its single
 * default table. A node-link is two layers on one frame — edges under nodes —
 * and each layer reads a DIFFERENT table. This file is the def door's half of
 * that: a `ViewEncodingDecl` may carry `layers`, each naming its table, and an
 * act on a layer lands under the address `viewId~layerId` (`./layerAddress.ts`
 * is the one owner of the marker). Six laws, each with an example, in
 * ./README.md ("Layers").
 *
 * What the door judges: the shape (unknown keys by name, the R12 way), the
 * layerId (non-empty, marker-free, unique within its view), the table (declared),
 * and the same encoding surface a view declares. A layer's `channels` and
 * `initial` are judged by the EXISTING encoding rules — `validate.ts` runs the
 * build door once per layer against the layer's own table, never the default
 * table; a view with no layers walks the door exactly as before.
 *
 * First customers: `validateDashboardDef` (the door), `buildDashboard` (freezes
 * the resolved layers onto `ViewDecl.layers` and lints each against its table's
 * real columns), the session's `tableFor` (reads the layer's table off the
 * address), the overview (projects them).
 */

export { markerRefusal, validateLayers } from './layer/shape.js';
export { AXIS_KEYS } from './layer/resolution.js';
export { validateFrame } from './layer/frame.js';
export { validateDeclaredGestures } from './layer/gestures.js';
export type { DeclaredVoice } from './layer/gestures.js';
export type { FrameView } from './layer/binders.js';
export { layerLinkViewOf, readsOwnTable, ownRowsOf, layerLinkViewsOf } from './layer/links.js';
export { declaredLayerAddresses, layerSurfaceOf, layerSurfacesOf } from './layer/surfaces.js';
export type { LayerSurface } from './layer/surfaces.js';
