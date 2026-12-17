import type { LayerDecl } from '../types.js';
import { isObject } from '../record.js';
import { nonEmpty, NOTHING_MINTED, hasOwn } from './guards.js';
import { layerAddress } from '../layerAddress.js';
import type { EncodingSurface } from '../../encoding/index.js';
import type { MintedTable } from '../builtinAnalyses.js';

/**
 * EVERY DECLARED LAYER of a raw `encodings` list, as `[viewId, layer]` pairs in
 * declaration order — the ONE walk over that list, so the two readers that ask
 * which layers exist (the link-graph nodes above, and the addresses a grain may
 * name below) can never disagree about the answer. A malformed entry, an entry
 * with no viewId and a malformed layer are each refused on their own line and
 * are nobody's layer.
 */
export function declaredLayers(encodings: readonly unknown[]): (readonly [string, LayerDecl])[] {
  const out: (readonly [string, LayerDecl])[] = [];
  for (const enc of encodings) {
    if (!isObject(enc) || !nonEmpty(enc.viewId) || !Array.isArray(enc.layers)) continue;
    for (const raw of enc.layers) {
      const layer = wellFormedLayer(raw);
      if (layer !== undefined) out.push([enc.viewId, layer] as const);
    }
  }
  return out;
}

/**
 * Their ADDRESSES, in the same order — the places a `grains[]` entry may name
 * beside a plain viewId (../README.md, law 6c: a grain is declared where the
 * marks are). The door asks this and nothing else about a layer: a grain names
 * a place, and the keys it declares are judged as any view's are.
 *
 * `isDeclaredView` is the same question `layerLinkViewsOf` asks through
 * `voiceOfView` — a layer of a view the def never declared is nobody's node,
 * so it is nobody's place to declare a grain at either, and the door says "is
 * not a declared view" about the whole address rather than inventing a second
 * sentence for a half-declared one.
 */
export function declaredLayerAddresses(encodings: readonly unknown[], isDeclaredView: (viewId: string) => boolean): readonly string[] {
  return declaredLayers(encodings).flatMap(([viewId, layer]) => (isDeclaredView(viewId) ? [layerAddress(viewId, layer.layerId)] : []));
}

// ── the surfaces the build door judges ────────────────────────────────────────

/** One layer as the encoding validator reads it: its surface under its ADDRESS, and the table whose columns judge it. */
export interface LayerSurface {
  /** Index of the enclosing entry in `def.encodings`. */
  readonly index: number;
  /** Index of the layer in `encodings[index].layers`. */
  readonly at: number;
  readonly table: string;
  readonly surface: EncodingSurface;
  /**
   * Present when the table is one an ACT lands rather than a declared source:
   * the caller judges this layer's fields against `minted.columns` and nothing
   * else. Those columns are TYPED off the declaration (`../builtinAnalyses.ts` ·
   * `mintedTables`), so a channel that needs a number is judged here and not
   * when the act runs. What a minted column still has no way to declare is
   * FACETS — no role, no scale, no unit — because it has no `ColumnDecl`.
   */
  readonly minted?: MintedTable;
}

/** A layer as declared, or undefined unless every required part is well-formed (a malformed layer is already a problem and is not judged). */
export function wellFormedLayer(raw: unknown): LayerDecl | undefined {
  if (!isObject(raw) || !nonEmpty(raw.layerId) || !nonEmpty(raw.table) || !nonEmpty(raw.chartKind)) return undefined;
  if (!Array.isArray(raw.channels) || raw.channels.length === 0 || !raw.channels.every(nonEmpty)) return undefined;
  if (raw.initial !== undefined && (!isObject(raw.initial) || Object.values(raw.initial).some((v) => typeof v !== 'string'))) return undefined;
  return {
    layerId: raw.layerId,
    table: raw.table,
    chartKind: raw.chartKind,
    channels: raw.channels as string[],
    ...(raw.initial !== undefined ? { initial: raw.initial as Record<string, string> } : {}),
  };
}

/** The surface one layer presents to the encoding validator — its bindings under the layer address. */
export function layerSurfaceOf(viewId: string, layer: LayerDecl): EncodingSurface {
  return {
    viewId: layerAddress(viewId, layer.layerId),
    chartKind: layer.chartKind,
    channels: layer.channels,
    ...(layer.initial !== undefined ? { initial: layer.initial } : {}),
  };
}

/**
 * Every well-formed layer of every well-formed encoding entry whose table law 2
 * accepted — the list the build door lints, one layer at a time against its own
 * table. A layer on a table neither declared nor minted was refused by name and
 * is skipped; a layer on a MINTED table carries the act's column list, which is
 * all the def can judge it against.
 *
 * WHY a declared table wins a name collision: the session never lets an act land
 * OVER a declared table's name (`../../session/session.ts`, the landing door's own
 * refusal) — a declared `cells` and a minted `cells` can both be named in one def,
 * but only the declared one is ever the real `cells` at any cursor. Judging such a
 * layer against the ACT's column list instead of the table's own would silently
 * trade a sound field check for a check of a different table's columns, purely
 * because an unrelated analysis happens to share the name — so `minted` is read
 * only when the table is NOT also declared.
 */
export function layerSurfacesOf(encodings: readonly unknown[], data: Record<string, unknown>, minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): LayerSurface[] {
  const out: LayerSurface[] = [];
  encodings.forEach((enc, index) => {
    if (!isObject(enc) || !nonEmpty(enc.viewId) || !Array.isArray(enc.layers)) return;
    enc.layers.forEach((raw, at) => {
      const layer = wellFormedLayer(raw);
      if (layer === undefined) return;
      const declared = hasOwn(data, layer.table);
      const lands = declared ? undefined : minted.get(layer.table);
      if (!declared && lands === undefined) return;
      out.push({ index, at, table: layer.table, surface: layerSurfaceOf(enc.viewId as string, layer), ...(lands !== undefined ? { minted: lands } : {}) });
    });
  });
  return out;
}
