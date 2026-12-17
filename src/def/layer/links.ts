import type { LayerDecl } from '../types.js';
import { type LinkView, ENCODING_KIND } from '../../links/index.js';
import { layerAddress } from '../layerAddress.js';
import { isObject } from '../record.js';
import { wellFormedLayer, declaredLayers } from './surfaces.js';

// ── the layers as nodes of the link graph ─────────────────────────────────────

/**
 * A layer as the link graph sees it: its own node under its address, speaking
 * its VIEW's voice (the frame's capability is the layers' capability), over its
 * own table, with the GRAIN declared at its address when one is.
 *
 * A GRAIN IS DECLARED WHERE THE MARKS ARE (../README.md, law 6c): the marks are
 * the layer's, so the grain is too, and it arrives here the way every other
 * declared fact does — read off `grains[]` by ADDRESS and handed in. `grain` is
 * absent when nothing declares one, which is the same silence a view with no
 * grain keeps: `../../links/grain.ts` refuses on evidence, never on ignorance.
 *
 * WHY still no `channels`: an encoding edge follows a binding the `reencode`
 * fold holds per VIEW, and a layer's bindings are declared on the layer in this
 * version — so an encoding edge naming a layer is refused by the existing
 * "declares no encoding surface" sentences.
 */
export function layerLinkViewOf(viewId: string, layer: LayerDecl, voice: LinkView['voice'], grain?: readonly string[]): LinkView {
  // the layer's own TABLE rides the node: it is the rows every edge into this
  // address lands on, and the reach law (`../../links/reach.ts`) asks for it first
  return { viewId: layerAddress(viewId, layer.layerId), voice: voice.filter((k) => k !== ENCODING_KIND), table: layer.table, ...(grain !== undefined ? { grain } : {}) };
}

/**
 * THE FRAME IS ITS LAYERS — does this view read rows at its OWN address?
 *
 * The ONE owner of the question, asked by both twins that write a view's node
 * of the link graph (`../buildDashboard.ts` · `linkViews` and `../validate.ts`'s
 * `linkViews`, through `ownRowsOf`). A node of the link graph is a place that
 * reads rows. A view with no layers reads the default table at its own address
 * — byte-identical to a view built before layers existed. A layered view reads
 * it there ONLY when it binds something at its own level: a non-empty
 * view-level `initial` (law 5, ../README.md "Layers": "the view-level `initial`
 * is judged against the default table exactly as before"). Otherwise the frame
 * is its layers — each reads its own table under its own address, and the
 * view's own address draws nothing (the accepted ruling: "the frame is NOT a
 * layer — no voice of its own, only the domain commit"). Law 6a there.
 *
 * WHY it is judged from the declaration and never at read time: the map says
 * what a view is, once; `clausesFor`, `why()` and `narrowedFor` follow the map
 * and infer nothing. Both inputs are `unknown` so the raw door and the built
 * def ask in the same words: an absent or EMPTY layer list declares no layers
 * (`validateFrame`'s own reading of "declared"), and an absent or empty
 * `initial` binds nothing.
 */
export function readsOwnTable(view: { readonly layers?: unknown; readonly initial?: unknown }): boolean {
  const layered = Array.isArray(view.layers) && view.layers.length > 0;
  const binds = isObject(view.initial) && Object.keys(view.initial).length > 0;
  return !layered || binds;
}

/**
 * The ROWS half of a VIEW's own node of the link graph — `{ table }` when the
 * view reads the default table at its own address, `{ frame }` (the addresses
 * of its well-formed layers, in declaration order) when it reads only through
 * them, and never both. The default table is `undefined` only at the raw door
 * over a malformed table map, where a node's table was always left unstated.
 * ONE spelling for both twins, so the door and the build can never write a
 * different node for the same view.
 */
export function ownRowsOf(viewId: string, view: { readonly layers?: unknown; readonly initial?: unknown }, defaultTable: string | undefined): Pick<LinkView, 'table' | 'frame'> {
  if (readsOwnTable(view)) return defaultTable !== undefined ? { table: defaultTable } : {};
  // `readsOwnTable` is false only when `layers` is a non-empty array; a malformed layer was refused on its own line and is nobody's reader
  const readers = (view.layers as readonly unknown[]).flatMap((raw) => {
    const layer = wellFormedLayer(raw);
    return layer === undefined ? [] : [layerAddress(viewId, layer.layerId)];
  });
  return { frame: readers };
}

/** The link-graph nodes of every well-formed layer on `encodings` (the door's twin of `layerSurfacesOf`), each with its view's voice and the grain declared at its own address (none, for a caller that reads no grains). */
export function layerLinkViewsOf(encodings: readonly unknown[], voiceOfView: (viewId: string) => LinkView['voice'] | undefined, grainAt: (address: string) => readonly string[] | undefined = () => undefined): LinkView[] {
  const out: LinkView[] = [];
  for (const [viewId, layer] of declaredLayers(encodings)) {
    const voice = voiceOfView(viewId);
    if (voice === undefined) continue; // an undeclared view was refused by name; its layers are nobody's nodes
    out.push(layerLinkViewOf(viewId, layer, voice, grainAt(layerAddress(viewId, layer.layerId))));
  }
  return out;
}
