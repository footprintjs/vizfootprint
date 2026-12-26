import { withFacetBinding } from './facet.js';
import type { DashboardDef, ViewDecl } from './types.js';

/** The grain declared at each address. It is declared WHERE THE MARKS ARE: at a view's own id, or at a layer's (`./README.md`, law 6c). */
export function grainsByAddress(def: DashboardDef): ReadonlyMap<string, readonly string[]> {
  return new Map((def.grains ?? []).map(({ viewId, keys }) => [viewId, keys] as const));
}

/**
 * THE VIEWS A DEFINITION DECLARES, by id: every actor, with what the definition's other lists say of it (its capability,
 * grain, axes, layers and picture). A key is absent where nothing is said.
 *
 * The dashboard holds what this answers (`./build/assemble.ts`), and a saved session is read by it without a dashboard.
 */
export function declaredViews(def: DashboardDef): Map<string, ViewDecl> {
  const capabilities = new Map((def.capabilities ?? []).map((one) => [one.viewId, one] as const));
  const encodings = new Map((def.encodings ?? []).map((one) => [one.viewId, withFacetBinding(one, one.facet)] as const));
  const grains = grainsByAddress(def);
  // a picture view draws a declared resource, not rows (./pictures.ts): it carries its picture and has no voice
  const pictures = new Map((def.pictures ?? []).map((one) => [one.viewId, one] as const));
  return new Map(
    Object.entries(def.actors).map(([viewId, meta]) => {
      const [capability, grain, encoding, picture] = [capabilities.get(viewId), grains.get(viewId), encodings.get(viewId), pictures.get(viewId)];
      const view: ViewDecl = {
        viewId,
        meta,
        ...(capability === undefined ? {} : { capability }),
        ...(grain === undefined ? {} : { grain }),
        ...(encoding === undefined ? {} : { encoding }),
        // WHY: the def is deep-frozen at build, so the declared list IS the frozen resolved list; the key is absent on a view that declared none (byte-identical to a view built before layers existed)
        ...(encoding?.layers === undefined ? {} : { layers: encoding.layers }),
        ...(picture === undefined ? {} : { picture }),
      };
      return [viewId, view] as const;
    }),
  );
}
