import { isObject } from '../record.js';
import { hasOwn } from './guards.js';

// ── the frame: who may share a scale ──────────────────────────────────────────

/** The keys a resolution may carry, per mode — anything else is refused by name (R12). An independent channel has no domain, no basis, no zero policy and no bounds: there is nothing folded to apply them to, and no ONE axis for one claim about the quantity; it keeps `transform` and `zeroGuide` because its own scale is still an AXIS. */
const SHARED_KEYS: readonly string[] = ['mode', 'domain', 'basis', 'guide', 'zero', 'transform', 'zeroGuide', 'bounds', 'target'];

const INDEPENDENT_KEYS: readonly string[] = ['mode', 'guide', 'transform', 'zeroGuide', 'target'];

/**
 * …and on a view with no LAYERS: the axis keys, without the one that resolves layers (`mode`, refused by name below).
 * Exported so the test that walks a plain view's declared keys from the definition to the picture reads the list from
 * its one owner: a key added here fails that test until it has a case.
 */
export const AXIS_KEYS: readonly string[] = Object.freeze(SHARED_KEYS.filter((key) => key !== 'mode'));

/** The two shapes a resolution entry may be, spelled once each — the layered one names the mode it requires, the layerless one the axis it is. */
const RESOLUTION_SHAPE = '{ mode: "shared" | "independent", domain?, basis?, guide?, zero?, transform?, zeroGuide?, bounds?, target? }';

const AXIS_SHAPE = '{ transform?: "linear" | "log", domain?, basis?, guide?, zero?, zeroGuide?, bounds?, target? }';

/** The one word a `transform` may be beyond the default — a logarithmic axis, base 10. */
export const LOG = 'log';

/**
 * Law 7: the shape — a mode from the two words, and only the keys that mode
 * has. On a view with NO LAYERS the mode is the one key that is refused
 * instead: `shared` versus `independent` is a question about layers, and there
 * are none, while every AXIS key (`transform`, `zero`, and the fold words) is
 * legal there. One type, two judgements.
 */
export function judgeResolution(at: string, decl: unknown, layerless: boolean, viewId: string, problems: string[]): void {
  if (!isObject(decl)) {
    problems.push(`${at} must be an object ${layerless ? AXIS_SHAPE : RESOLUTION_SHAPE}`);
    return;
  }
  if (layerless) {
    if (hasOwn(decl, 'mode')) problems.push(`${at}.mode: view "${viewId}" has no layers, so there is nothing to resolve — drop "mode" and keep the axis keys`);
    for (const key of Object.keys(decl)) if (key !== 'mode' && !AXIS_KEYS.includes(key)) problems.push(`${at}: unknown key "${key}" on an axis`);
    judgeAxisKeys(at, decl, problems);
    return;
  }
  if (decl.mode !== 'shared' && decl.mode !== 'independent') {
    problems.push(`${at}.mode must be "shared" or "independent"`);
    return;
  }
  const independent = decl.mode === 'independent';
  for (const key of Object.keys(decl)) {
    if (!(independent ? INDEPENDENT_KEYS : SHARED_KEYS).includes(key)) problems.push(`${at}: unknown key "${key}" on ${independent ? 'an independent' : 'a shared'} channel`);
  }
  if (independent) {
    if (decl.guide !== undefined && decl.guide !== 'per-layer') problems.push(`${at}.guide must be "per-layer" on an independent channel — there is no merged guide for scales that disagree`);
    judgeAxisNature(at, decl, problems);
    return;
  }
  judgeAxisKeys(at, decl, problems);
}

/** The keys that describe the AXIS rather than the layers — judged identically whether or not the view has any. */
function judgeAxisKeys(at: string, decl: Record<string, unknown>, problems: string[]): void {
  // WHY a word and not numbers: the fold owns every domain, so an axis can never disagree with the rows under it (R1)
  if (decl.domain !== undefined && decl.domain !== 'union') problems.push(`${at}.domain, if present, must be "union" — a frame declares a fold, never numbers`);
  if (decl.basis !== undefined && decl.basis !== 'table' && decl.basis !== 'rows') problems.push(`${at}.basis, if present, must be "table" or "rows"`);
  if (decl.guide !== undefined && decl.guide !== 'merged' && decl.guide !== 'per-layer') problems.push(`${at}.guide, if present, must be "merged" or "per-layer"`);
  if (decl.zero !== undefined && typeof decl.zero !== 'boolean') problems.push(`${at}.zero, if present, must be a boolean`);
  // Law 14: the ONE numeric pair a frame carries, and the one shape it may be. A reversed pair is a typo
  // and a flat one is not an extent, so neither is read as "what the quantity can be" — both are said here.
  if (decl.bounds !== undefined && !isBoundsPair(decl.bounds)) problems.push(`${at}.bounds, if present, must be a pair of finite numbers with the low one first — what the QUANTITY can be, e.g. [-180, 180] for a torsion angle`);
  judgeAxisNature(at, decl, problems);
}

/** The ONE shape a declared extent may be: two finite numbers, low first — asked by the door before any law reads the pair, so one malformed pair is one sentence. */
export function isBoundsPair(value: unknown): value is readonly [number, number] {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [lo, hi] = value as readonly unknown[];
  return typeof lo === 'number' && typeof hi === 'number' && Number.isFinite(lo) && Number.isFinite(hi) && lo < hi;
}

/**
 * The two keys that say what the axis IS rather than how it is resolved — its
 * CURVE (law 11a) and whether its ZERO is drawn (law 12) — judged for shape
 * identically on every arm, because an independent channel's per-layer scales
 * are axes too.
 */
function judgeAxisNature(at: string, decl: Record<string, unknown>, problems: string[]): void {
  // Law 11a: the transform is one of two words. An unknown one is a typo, and a typo that defaulted
  // silently would draw a linear axis the author believes is logarithmic.
  if (decl.transform !== undefined && decl.transform !== 'linear' && decl.transform !== LOG) problems.push(`${at}.transform, if present, must be "linear" or "log"`);
  // Law 12: the guide is declared or it is not — `"true"` or `1` is a typo, and a truthy read would draw
  // furniture the author never asked for in those words
  if (decl.zeroGuide !== undefined && typeof decl.zeroGuide !== 'boolean') problems.push(`${at}.zeroGuide, if present, must be a boolean`);
}
