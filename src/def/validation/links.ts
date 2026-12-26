import { isObject } from '../record.js';
import { type EmissionKind, voiceOf, validateLinks } from '../../links/index.js';
import { ENCODINGS } from './actors.js';
import { picturedViews } from '../pictures.js';
import { wellFormedSurfaces } from './surfaces.js';
import { ownRowsOf, declaredLayerAddresses, layerLinkViewsOf } from '../layers.js';
import { validateGrains, wellFormedGrains } from './grains.js';
import type { Kinds } from '../builtinAnalyses.js';
import { tableReachOf } from '../tableReach.js';
import { validateRelations } from '../relations.js';

export function validateGraph(def: Record<string, unknown>, problems: string[], defaultTableName: string | undefined, kinds: Kinds): void {
  // ── links (optional) — layer 4: the edges between views, refused at declaration in sentences ──
  if (isObject(def.actors)) {
    const capabilityByView = new Map<string, { canProbe: boolean; encodings?: readonly EmissionKind[] }>();
    if (Array.isArray(def.capabilities)) {
      for (const cap of def.capabilities) {
        if (isObject(cap) && typeof cap.viewId === 'string' && typeof cap.canProbe === 'boolean') {
          const encodings = Array.isArray(cap.encodings) && cap.encodings.every((e) => ENCODINGS.has(e as string)) ? (cap.encodings as EmissionKind[]) : undefined;
          capabilityByView.set(cap.viewId, { canProbe: cap.canProbe, ...(encodings !== undefined ? { encodings } : {}) });
        }
      }
    }
    const actors = def.actors;
    // a picture view has no voice (../pictures.ts) — so no default edge leaves it and no declared link may start there
    const pictured = picturedViews(def.pictures);
    // a view's encoding surface gives it the `encoding` voice and tells an encoding edge which channels exist
    const surfaceByView = new Map(Array.isArray(def.encodings) ? wellFormedSurfaces(def.encodings).map((s) => [s.surface.viewId, s.surface] as const) : []);
    // the DECLARED layer list per view, as written — `ownRowsOf` reads it raw (a malformed layer is refused on its own line and is nobody's reader)
    const layersByView = new Map<string, unknown>();
    const encodingsRaw = Array.isArray(def.encodings) ? def.encodings : [];
    for (const enc of encodingsRaw) if (isObject(enc) && typeof enc.viewId === 'string') layersByView.set(enc.viewId, enc.layers);
    // the ROWS a view's own address reads — the default table, resolved by the ONE expression `defaultTableName` above,
    // so the door and the build door judge reach against the same rows; or NONE, when the frame is its layers
    // (`../layers.ts` · `readsOwnTable`, the ONE owner both twins ask through `ownRowsOf`). Asked ONCE per view, by the
    // grains door (which views DRAW) and by the node below (which rows an edge into it is judged against).
    const ownRowsAt = (viewId: string) => ownRowsOf(viewId, { layers: layersByView.get(viewId), initial: surfaceByView.get(viewId)?.initial }, defaultTableName);
    validateGrains(def.grains, actors, { layers: new Set(declaredLayerAddresses(encodingsRaw, (viewId) => viewId in actors)), frameOf: (viewId) => ownRowsAt(viewId).frame }, problems);
    // a grain is declared WHERE THE MARKS ARE, so `grains[]` is keyed by ADDRESS: a view's own id, or a layer's (law 6c)
    const grainAt = new Map(wellFormedGrains(def.grains).map((g) => [g.viewId, g.keys] as const));
    const linkViews = Object.keys(actors).map((viewId) => {
      const surface = surfaceByView.get(viewId);
      // …and a FRAME carries none: it draws no marks, so the door above refused any grain declared at its address
      const grain = grainAt.get(viewId);
      return { viewId, voice: voiceOf(capabilityByView.get(viewId), { hasEncodingSurface: surface !== undefined, picture: pictured.has(viewId) }), ...(pictured.has(viewId) ? { picture: true as const } : ownRowsAt(viewId)), ...(surface !== undefined ? { channels: surface.channels } : {}), ...(grain !== undefined ? { grain } : {}) };
    });
    // a layer is a node of the graph under its address, so a declared edge may name one — and the grain declared THERE rides it (src/def/layers.ts)
    const layerViews = layerLinkViewsOf(encodingsRaw, (viewId) => linkViews.find((v) => v.viewId === viewId)?.voice, (address) => grainAt.get(address));
    // the reach law's evidence, read off the def ONCE by the owner both doors share (../tableReach.ts)
    validateLinks(def.links, def.linkDefault, [...linkViews, ...layerViews], problems, tableReachOf(def, kinds));
  }

  // ── relations (optional) — the edges between TABLES: a column pointing at another table's key (src/def/relations.ts) ──
  // WHY: judged only against a well-formed, non-empty table map — a malformed or empty `data` was refused above, and every table sentence would otherwise name no tables
  if (isObject(def.data) && Object.keys(def.data).length > 0) validateRelations(def.relations, def.data, problems);
}
