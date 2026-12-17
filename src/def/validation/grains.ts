import { isObject } from '../record.js';

/** The exhaustive set of keys a `SeriesGrain` may carry (R12: stated facts only, nothing executable). */
const GRAIN_KEYS = new Set(['bucket', 'reducer', 'collapsedFrom', 'note']);

/** The grain's string-valued keys — each echoed verbatim, never parsed. */
const GRAIN_STRING_KEYS = ['bucket', 'reducer', 'note'] as const;

/** The well-formed grain declarations (a malformed entry is already a problem and is not judged). */
export function wellFormedGrains(raw: unknown): { viewId: string; keys: readonly string[] }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((g) => (isObject(g) && typeof g.viewId === 'string' && Array.isArray(g.keys) && g.keys.every((k) => typeof k === 'string' && k.length > 0) ? [{ viewId: g.viewId, keys: g.keys as string[] }] : []));
}

/**
 * WHERE a grain may be declared, as the two facts the door judges a
 * `grains[i].viewId` against: the ADDRESSES the def's layers declare
 * (`../layers.ts` · `declaredLayerAddresses`), and — for a declared view — the
 * layer addresses it reads through when it is a FRAME (undefined when it reads
 * rows at its own address, which is every view that declared a grain before
 * layers existed).
 */
interface GrainPlaces {
  readonly layers: ReadonlySet<string>;
  readonly frameOf: (viewId: string) => readonly string[] | undefined;
}

/** `grains[i]` — a place and the group keys the marks THERE stand for. */
export function validateGrains(raw: unknown, actors: unknown, places: GrainPlaces, problems: string[]): void {
  if (raw === undefined) return;
  if (!Array.isArray(raw)) {
    problems.push('grains, if present, must be an array of { viewId, keys }');
    return;
  }
  const seen = new Set<string>();
  raw.forEach((g, i) => {
    const where = `grains[${i}]`;
    if (!isObject(g)) {
      problems.push(`${where} must be an object { viewId, keys }`);
      return;
    }
    for (const key of Object.keys(g)) if (key !== 'viewId' && key !== 'keys') problems.push(`${where}.${key} is not a grain key`);
    judgeGrainPlace(where, g.viewId, actors, places, seen, problems);
    if (!Array.isArray(g.keys) || g.keys.some((k) => typeof k !== 'string' || k.length === 0)) problems.push(`${where}.keys must be an array of column names ([] = one mark per row)`);
    else if (new Set(g.keys).size !== g.keys.length) problems.push(`${where}.keys repeats a column`);
  });
}

/**
 * A GRAIN IS DECLARED WHERE THE MARKS ARE (../README.md, law 6c): the place a
 * grain names must be declared, must DRAW, and may be named once.
 *
 * An address is a viewId everywhere a viewId is accepted, so a layer's is
 * judged here beside a view's — and a FRAME is refused by that name with the
 * addresses of the layers that do draw, the remedy `../../links/validate.ts` ·
 * `judgeEnd` gives an edge that named one (law 6a's precedent). WHY a frame's
 * grain is refused rather than handed down to its layers: the network's
 * `['disease']` describes the circles, and the ties layer's marks are ties —
 * inheritance would invent a claim about the edges, and picking one layer to
 * give it to would be arbitrary. A view that binds at its own level draws marks
 * of its own, so its grain is unchanged.
 */
function judgeGrainPlace(where: string, address: unknown, actors: unknown, places: GrainPlaces, seen: Set<string>, problems: string[]): void {
  if (typeof address !== 'string' || address.length === 0) {
    problems.push(`${where}.viewId must be a non-empty string`);
    return;
  }
  const isView = isObject(actors) && address in actors;
  if (!isView && !places.layers.has(address)) {
    problems.push(`${where}.viewId "${address}" is not a declared view`);
    return;
  }
  const frame = isView ? places.frameOf(address) : undefined;
  if (frame !== undefined) {
    problems.push(`${where}.viewId "${address}" is a frame that draws no marks of its own — declare the grain where the marks are: ${frame.join(', ')}`);
    return;
  }
  if (seen.has(address)) problems.push(`${where} repeats the grain of "${address}" — one grain per address`);
  else seen.add(address);
}

/**
 * Validate a `SeriesGrain` — the STATED source metadata (never inferred). Pure
 * inert data: strings echoed verbatim, one non-negative count, nothing
 * executable and no unknown keys.
 */
export function validateGrain(grain: unknown, where: string, problems: string[]): void {
  if (!isObject(grain)) {
    problems.push(`${where}, if present, must be an object { bucket?, reducer?, collapsedFrom?, note? }`);
    return;
  }
  for (const key of Object.keys(grain)) {
    if (!GRAIN_KEYS.has(key)) problems.push(`${where}: unknown key "${key}"`);
  }
  for (const key of GRAIN_STRING_KEYS) {
    if (grain[key] !== undefined && typeof grain[key] !== 'string') {
      problems.push(`${where}.${key}, if present, must be a string`);
    }
  }
  const collapsed = grain.collapsedFrom;
  if (collapsed !== undefined && (typeof collapsed !== 'number' || !Number.isFinite(collapsed) || collapsed < 0)) {
    problems.push(`${where}.collapsedFrom, if present, must be a non-negative finite number`);
  }
}
