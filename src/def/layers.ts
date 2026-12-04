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
import { targetProblem } from './yTarget.js';
import type { ColumnFacet } from '../data/types.js';
import type { ColumnDecl, EncodingSurface } from '../encoding/index.js';
import { MAGNITUDE_CHANNELS, POSITIONAL_CHANNELS, ZERO_ANCHORED_KINDS, drawsIntervalBrush, drawsZeroGuide, firstScaleTakenRefusal, frameScaleOf, intervalGestureRefusal, mayTakeFirstScale, noZeroOnALogAxis, resolveFacet, zeroAnchorsChannel, zeroGuideKindRefusal, logOnExtentRefusal, COUNT_MARKS, boundsFitACount, countBoundsRefusal, histogramCountLogRefusal, countOffAxisRefusal, needsANumberRefusal } from '../encoding/index.js';
import { ENCODING_KIND, type LinkView } from '../links/index.js';
import type { MintedTable } from './builtinAnalyses.js';
import { LAYER_MARKER, holdsLayerMarker, layerAddress } from './layerAddress.js';
import type { LayerDecl } from './types.js';

// ── the vocabulary ────────────────────────────────────────────────────────────

/** The keys a layer may carry — anything else is refused by name (R12). */
const LAYER_KEYS: readonly string[] = ['layerId', 'table', 'chartKind', 'channels', 'initial', 'label'];

/** The shape a layer must be, spelled once for the two shape sentences. */
const LAYER_SHAPE = '{ layerId, table, chartKind, channels, initial?, label? }';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const hasOwn = (record: Record<string, unknown>, key: string): boolean => Object.prototype.hasOwnProperty.call(record, key);

/** No declared analysis mints a table — the shared empty answer, so a caller with no def to read passes nothing. */
const NOTHING_MINTED: ReadonlyMap<string, MintedTable> = new Map();

/** The one sentence for a reserved marker in any id — the same voice at a viewId, a table name and a layerId. */
export function markerRefusal(what: string, id: string): string {
  return `${what} "${id}" may not contain "${LAYER_MARKER}" — it is the layer marker`;
}

// ── the door ──────────────────────────────────────────────────────────────────

/**
 * Judge `encodings[i].layers`, when present. `data` is the def's table map as
 * declared (a malformed map was refused on its own line and no table sentence
 * is raised against it); `viewId` is the enclosing view's id, for the repeat
 * sentence. Every problem is one sentence in `problems`.
 */
export function validateLayers(raw: unknown, where: string, viewId: string, data: unknown, problems: string[], minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): void {
  if (raw === undefined) return;
  if (!Array.isArray(raw)) {
    problems.push(`${where}.layers, if present, must be an array of { layerId, table, chartKind, channels }`);
    return;
  }
  const seen = new Set<string>();
  raw.forEach((layer, j) => {
    const at = `${where}.layers[${j}]`;
    if (!isObject(layer)) {
      problems.push(`${at} must be an object ${LAYER_SHAPE}`);
      return;
    }
    for (const key of Object.keys(layer)) if (!LAYER_KEYS.includes(key)) problems.push(`${at}: unknown key "${key}"`);
    judgeLayerId(at, layer.layerId, viewId, seen, problems);
    judgeTable(at, layer.table, data, minted, problems);
    judgeSurface(at, layer, problems);
  });
  judgeCountsOnTheAxis(raw, where, problems);
}

/**
 * A COUNT THAT BINDS NO y MAY NOT STAND BESIDE A LAYER THAT DOES. A bar or a
 * histogram with no `y` is scaled by its own ceiling and draws no axis; a
 * layer that binds `y` has a y axis drawn (an undeclared channel is shared and
 * merged by default, so the frame draws it). The count's lengths would be read
 * against an axis that is not theirs. The renderer refuses that stack, so the
 * door does, in the same sentence (`countOffAxisRefusal`, one owner).
 *
 * Judged on what each layer binds at the start (`initial`): a layer cannot be
 * re-encoded, so that is the stack the definition draws for good.
 *
 * STRICTER THAN THE RENDERER, on purpose, in one case: the renderer judges only
 * where a y axis is in fact drawn, and a host that folds a frame by hand can
 * leave y out. The adapter's own door always folds a channel a layer binds, so
 * for a definition drawn the library's way the two agree.
 */
function judgeCountsOnTheAxis(raw: readonly unknown[], where: string, problems: string[]): void {
  // only the layers that are well formed: a malformed one was refused on its own line and is judged no further
  const layers = raw.map((layer, j) => ({ j, layer: wellFormedLayer(layer) })).filter((entry): entry is { j: number; layer: LayerDecl } => entry.layer !== undefined);
  const bindsY = (layer: LayerDecl): boolean => layer.initial?.['y'] !== undefined;
  const reader = layers.find((entry) => bindsY(entry.layer));
  if (reader === undefined) return;
  for (const { j, layer } of layers) {
    if (bindsY(layer) || !COUNT_MARKS.includes(layer.chartKind)) continue;
    problems.push(`${where}.layers[${j}]: ${countOffAxisRefusal(`layer "${layer.layerId}"`, layer.chartKind, `layer "${reader.layer.layerId}"`)}`);
  }
}

/** Law 1: a layerId is a non-empty string, wears no marker, and is declared once within its view. */
function judgeLayerId(at: string, layerId: unknown, viewId: string, seen: Set<string>, problems: string[]): void {
  if (!nonEmpty(layerId)) {
    problems.push(`${at}.layerId must be a non-empty string`);
    return;
  }
  // WHY: the address `viewId~layerId` splits at the FIRST marker, so a layerId carrying one would name a different layer than it declares
  if (holdsLayerMarker(layerId)) problems.push(markerRefusal(`${at}.layerId`, layerId));
  if (seen.has(layerId)) problems.push(`${at}.layerId "${layerId}" repeats within view "${viewId}"`);
  seen.add(layerId);
}

/**
 * Law 2: the table is the point of a layer — required, and either DECLARED
 * under `data` or MINTED by a declared act.
 *
 * WHY both sets: a definition that declares an aggregate has already declared
 * the table it lands, under the act that owns it (`mintedTables`,
 * ./builtinAnalyses.ts). A layer drawing that table names something the
 * definition says exists; refusing it would be the door failing to read what
 * the definition already states. There is deliberately no `{computed: … }`
 * source in `data`: `DataSourceDef` is the CARRIERS, a minted table has no
 * carrier, and a table declared twice — once as a promise, once as the act
 * that keeps it — would have two owners. The act is the owner.
 *
 * WHEN it exists is a different question, and not one a definition can answer:
 * a minted table appears where its act landed, which is why the PROBE door
 * refuses per cursor and names the act (`../session/session.ts`).
 */
function judgeTable(at: string, table: unknown, data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  if (!nonEmpty(table)) {
    problems.push(`${at}.table must be a non-empty string — a layer exists to name its table`);
    return;
  }
  // WHY: a malformed or empty `data` was refused on its own line; naming no tables here would only repeat it
  if (!isObject(data) || Object.keys(data).length === 0) return;
  if (hasOwn(data, table) || minted.has(table)) return;
  problems.push(`${at}.table "${table}" ${notATable(data, minted)}`);
}

/**
 * The tail of law 2's refusal: it names BOTH sets, because either one would
 * have satisfied the law and a reader shown one of them cannot tell whether
 * the name was a typo or the wrong kind of table. The minted half spells the
 * empty set in words — "the acts mint" with nothing after it is noise, not
 * honesty.
 */
function notATable(data: Record<string, unknown>, minted: ReadonlyMap<string, MintedTable>): string {
  const tables = Object.keys(data).join(', ');
  const acts = [...minted.keys()].join(', ');
  return `is not a declared data table, and no declared analysis mints it — the tables are ${tables}; ${acts.length === 0 ? 'no act mints one' : `the acts mint ${acts}`}`;
}

/** Law 3: the same encoding surface a view declares, in the same sentences — the meaning is judged by the encoding rules at the build door. */
function judgeSurface(at: string, layer: Record<string, unknown>, problems: string[]): void {
  if (!nonEmpty(layer.chartKind)) problems.push(`${at}.chartKind must be a non-empty string`);
  if (!Array.isArray(layer.channels) || layer.channels.length === 0 || layer.channels.some((c) => !nonEmpty(c))) {
    problems.push(`${at}.channels must be a non-empty array of non-empty strings`);
  }
  if (layer.initial !== undefined && (!isObject(layer.initial) || Object.values(layer.initial).some((v) => typeof v !== 'string'))) {
    problems.push(`${at}.initial, if present, must be an object mapping channel -> field (strings)`);
  }
  if (layer.label !== undefined && typeof layer.label !== 'string') problems.push(`${at}.label, if present, must be a string`);
}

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
const LOG = 'log';

/** The Wickham default, stated where the validator needs it — the FOLD's copy is `zeroPolicyFor`/`resolutionFor` (`../encoding/frame.ts`), which is the one that produces numbers. */
const SHARED_BY_DEFAULT = { mode: 'shared' } as const;

/**
 * THE COLUMN FACTS TWO LAYERS MUST AGREE ON TO SHARE A SCALE, as data — each
 * with the words it says when they disagree. A pixel means one thing per
 * frame: if x is a number on one layer and a date on another, one axis cannot
 * be read for both, and the picture is a lie however carefully it is drawn.
 *
 * Every fact is skipped where either side did not DECLARE it — the def door
 * refuses on evidence, never on ignorance (which is also why a unit mismatch
 * is refused only when both columns name a unit).
 */
const FRAME_FACTS: readonly { readonly of: (facet: ColumnFacet) => string | undefined; readonly say: (value: string) => string }[] = [
  { of: (facet) => (facet.type === 'unknown' ? undefined : facet.type), say: (value) => `a ${value}` },
  { of: (facet) => facet.role, say: (value) => `a ${value}` },
  { of: (facet) => facet.scale, say: (value) => value },
  { of: (facet) => facet.unit, say: (value) => `in "${value}"` },
];

/**
 * Judge `encodings[i].frame`, when present — the frame's own laws, each one
 * sentence in `problems` (`./README.md`, "The frame", laws 7–10).
 *
 * `layersRaw` is the same declared list `validateLayers` judged (a malformed
 * layer was refused on its own line and is not judged again here); `data` is
 * the def's table map, which is where the COLUMN facts two sharing layers must
 * agree on are declared.
 */
export function validateFrame(raw: unknown, where: string, viewId: string, layersRaw: unknown, data: unknown, view: FrameView, problems: string[], minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): void {
  if (raw === undefined) return;
  // a view that declared layers is judged against THEM (even if every one was refused on its own line); a view
  // with none is judged against ITSELF — one implicit layer, which is what makes `transform` legal on a plain chart
  const declared = Array.isArray(layersRaw) && layersRaw.length > 0;
  const binders = bindersOf(viewId, layersRaw, view);
  const layerless = !declared;
  if (!isObject(raw)) {
    problems.push(`${where}.frame, if present, must be an object mapping channel -> ${layerless ? '{ transform?: "linear" | "log" }' : '{ mode: "shared" | "independent" }'}`);
    return;
  }
  const channels = channelsOfBinders(binders);
  for (const [channel, decl] of Object.entries(raw)) {
    const at = `${where}.frame.${channel}`;
    // a resolution for a channel nothing can bind resolves nothing — and naming the channels is how a typo gets found.
    // Skipped where NOTHING names a channel: every declared layer was malformed, or the binder's own `channels`
    // was refused on its own line. An empty list names nobody, so the sentence would end mid-air.
    if (channels.length > 0 && !channels.includes(channel)) problems.push(`${at}: unknown channel — the ${layerless ? 'view binds' : 'layers bind'} ${channels.join(', ')}`);
    judgeResolution(at, decl, layerless, viewId, problems);
  }
  // the laws hold for every channel the frame RESOLVES — the ones it names AND the ones it defaults
  for (const channel of channels) {
    const resolution = resolutionOf(raw, channel, layerless);
    if (resolution === undefined) continue; // refused on its own line above; not refused again through its laws
    judgeChannelLaws(`${where}.frame.${channel}`, channel, resolution, binders, data, minted, problems);
  }
}

/**
 * WHO A MARK LAW IS JUDGED AGAINST — the declared layers, or the view as its
 * own one implicit layer. ONE expression, asked by {@link validateFrame} and
 * by {@link validateDeclaredGestures}, so the frame's laws and the gesture law
 * can never disagree about which marks a view draws.
 */
function bindersOf(viewId: string, layersRaw: unknown, view: FrameView): readonly FrameBinder[] {
  return Array.isArray(layersRaw) && layersRaw.length > 0
    ? layersRaw.map(wellFormedLayer).filter((layer): layer is LayerDecl => layer !== undefined).map(binderOfLayer)
    : [binderOfView(viewId, view)];
}

/**
 * THE CHANNEL AN INTERVAL BRUSH RUNS ALONG. The brush this library draws is
 * HORIZONTAL (`useHorizontalBrush`, `vizfootprint-ui/primitives/brush.tsx`),
 * and every mark that draws one puts its x on `x` — a scatter's, a line's and
 * a histogram's bins alike. A bar's own axis may be declared under another
 * name, and a bar draws no brush, so there is nothing here that has to know
 * the second spelling.
 */
const BRUSH_CHANNEL = 'x';

/**
 * LAW 13: A BAND IS A RANGE TOO, AND A DECLARED GESTURE THE RENDERER WILL NOT
 * DRAW IS REFUSED AT THE DOOR — what the door can judge about a declared
 * `interval`, which is everything the DECLARATION settles.
 *
 * WHAT THIS DOOR CAN REFUSE: a view (or a layer) whose mark draws no interval
 * brush on the scale kind its own x column is DECLARED to have. Two ways to
 * fail one predicate (`drawsIntervalBrush`, the one owner, which the frame
 * that has to draw it asks too): a mark that draws no brush at all, and a
 * CATEGORICAL x — a band, whose drag is a run of slots and lands a `match`.
 *
 * WHAT THIS DOOR CANNOT REFUSE: whether the x column IS categorical, wherever
 * the def does not say so. A field is a band because of its DATA, and a
 * declared table's types are the PROVIDER's — so a column the def never typed
 * answers `unknown`, {@link frameScaleOf} answers nothing for it, and this
 * door declines. That is law 11b's own discipline (`judgeLogarithm`, the
 * `unit` precedent): refused on evidence, never on ignorance. The rest lives
 * where the evidence is — the CHART, which knows what it actually drew, and
 * which on a band delivers the gesture it can (`VizLine`'s band brush) rather
 * than a silence; and the session's probe guard, which meets the emitted kind
 * against the declared voice and says so in a sentence.
 *
 * A view that declares no capability, or one that cannot be probed at all, is
 * not judged: the first has the assumed voice (nothing was claimed in these
 * words) and the second emits nothing, so its `encodings` name no gesture.
 */
export function validateDeclaredGestures(
  viewId: string,
  layersRaw: unknown,
  data: unknown,
  view: FrameView,
  voice: DeclaredVoice | undefined,
  problems: string[],
  minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED,
): void {
  if (voice === undefined || !voice.canProbe || voice.encodings?.includes('interval') !== true) return;
  for (const binder of bindersOf(viewId, layersRaw, view)) {
    const field = binder.initial?.[BRUSH_CHANNEL];
    if (field === undefined) continue; // nothing bound to x: no column, no evidence
    const scale = frameScaleOf(declaredFacet(data, binder.table, field, minted).type);
    // the def typed nothing for it — the one thing this door cannot know (see the header)
    if (scale === undefined || drawsIntervalBrush(binder.chartKind, scale)) continue;
    problems.push(`${voice.at}: ${intervalGestureRefusal(binder.subject, binder.chartKind, scale, field)}`);
  }
}

/**
 * A VIEW'S DECLARED VOICE, with the address an author fixes it at. The
 * refusal's address is the `capabilities[]` entry and not the encoding
 * surface, because the declaration that is wrong is the capability's — the
 * marks and the bindings are a legitimate picture.
 */
export interface DeclaredVoice {
  /** `capabilities[i].encodings` — the key the refusal tells the author to change. */
  readonly at: string;
  readonly canProbe: boolean;
  /** The kinds as DECLARED, never the implied list: the refusal names the word the author wrote. */
  readonly encodings?: readonly string[];
}

/**
 * THE VIEW ITSELF, for a frame declared on a view with no layers — its mark,
 * its channels, its bindings and the table its columns are declared under
 * (the def's `defaultTable`, resolved by the caller so the rule lives in one
 * expression). Every field is `unknown`: a malformed one was refused on its own
 * line, and the frame's laws simply find nothing to judge.
 */
export interface FrameView {
  readonly chartKind: unknown;
  readonly channels: unknown;
  readonly initial: unknown;
  readonly table: string | undefined;
}

/**
 * WHAT ONE FRAME LAW IS JUDGED AGAINST: a layer, or — on a view with no layers
 * — the view as its own one implicit layer. The two differ only in how a
 * refusal NAMES them, which is why every sentence below reads the same for
 * both and no law is written twice.
 */
interface FrameBinder {
  /** How a sentence names it: `layer "edges"`, or `view "mass-radius"`. */
  readonly subject: string;
  /** Its bare id, for a sentence that quotes it beside another. */
  readonly name: string;
  readonly chartKind: string;
  readonly channels: readonly string[];
  readonly initial?: Readonly<Record<string, string>>;
  /** The table whose DECLARED columns judge its bindings — the layer's own, or the def's default table. */
  readonly table: string | undefined;
  /**
   * CAN ITS BINDINGS CHANGE AFTER THE BUILD? A layer's cannot: the session
   * refuses a re-encode of a layer, so what it binds is its `initial`. A
   * plain view's can: a `reencode` binds any channel it declares. A law about
   * what a mark binds is therefore judged by `initial` on a layer and by
   * `channels` on a view ({@link mayBind}).
   */
  readonly rebindable: boolean;
}

/** May this binder come to bind the channel, at the build or by an act after it? */
function mayBind(binder: FrameBinder, channel: string): boolean {
  return binder.rebindable ? binder.channels.includes(channel) : binder.initial?.[channel] !== undefined;
}

function binderOfLayer(layer: LayerDecl): FrameBinder {
  return { subject: `layer "${layer.layerId}"`, name: layer.layerId, chartKind: layer.chartKind, channels: layer.channels, ...(layer.initial !== undefined ? { initial: layer.initial } : {}), table: layer.table, rebindable: false };
}

function binderOfView(viewId: string, view: FrameView): FrameBinder {
  return {
    subject: `view "${viewId}"`,
    name: viewId,
    chartKind: nonEmpty(view.chartKind) ? view.chartKind : '',
    channels: Array.isArray(view.channels) ? view.channels.filter(nonEmpty) : [],
    ...(isObject(view.initial) ? { initial: view.initial as Record<string, string> } : {}),
    table: view.table,
    rebindable: true,
  };
}

/**
 * Law 7: the shape — a mode from the two words, and only the keys that mode
 * has. On a view with NO LAYERS the mode is the one key that is refused
 * instead: `shared` versus `independent` is a question about layers, and there
 * are none, while every AXIS key (`transform`, `zero`, and the fold words) is
 * legal there. One type, two judgements.
 */
function judgeResolution(at: string, decl: unknown, layerless: boolean, viewId: string, problems: string[]): void {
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
function isBoundsPair(value: unknown): value is readonly [number, number] {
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

/**
 * The resolution a channel is judged under: the declared one, the Wickham
 * default where none was declared, or `undefined` for one already refused as
 * malformed. On a LAYERLESS view every entry is read as shared — the mode was
 * refused by name, and judging its channel laws twice for one mistake would
 * say the same thing in two sentences.
 */
function resolutionOf(raw: Record<string, unknown>, channel: string, layerless: boolean): Record<string, unknown> | undefined {
  const decl = raw[channel];
  if (decl === undefined) return SHARED_BY_DEFAULT as unknown as Record<string, unknown>;
  if (!isObject(decl)) return undefined;
  if (layerless) return { ...decl, mode: 'shared' };
  if (decl.mode !== 'shared' && decl.mode !== 'independent') return undefined;
  return decl;
}

/** Laws 8–12 for one channel: who may take a scale of their own, who keeps one zero, which columns may share, what a logarithm may be asked to place, and who may be told to draw its zero. */
function judgeChannelLaws(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  if (MAGNITUDE_CHANNELS.has(channel)) judgeZeroAnchoredMarks(at, channel, resolution, binders, problems);
  if (resolution.transform === LOG) judgeLogarithm(at, channel, resolution, binders, data, minted, problems);
  if (resolution.target !== undefined) {
    const problem = targetProblem(resolution.target, channel, resolution.mode === 'independent', binders);
    if (problem !== undefined) problems.push(`${at}.target: ${problem}`);
    else judgeNumberColumns('target', at, channel, binders, data, minted, problems, (resolution.target as { layerId?: string }).layerId);
  }
  if (resolution.zeroGuide === true) judgeZeroGuide(at, channel, binders, problems);
  if (isBoundsPair(resolution.bounds)) judgeBounds(at, channel, resolution.bounds, resolution.transform, binders, data, minted, problems);
  if (typeof resolution.zero === 'boolean') judgeNumberColumns('zero', at, channel, binders, data, minted, problems);
  if (resolution.mode === 'shared') judgeSharedColumns(at, channel, binders, data, minted, problems);
}

/**
 * LAW 14: WHAT THE QUANTITY CAN BE — the two facts about a declared extent
 * that the door can only learn from the COLUMNS and the CURVE. The shape is
 * already known good ({@link isBoundsPair}, asked by the caller), so a
 * malformed pair is refused once and never judged again through its laws — the
 * arrangement every other law here keeps.
 *
 *   a. A NUMBER AXIS. Bounds ARE numbers, so the column has to be one: on a
 *      date or a category they would be read as nothing at all, and a declared
 *      fact that reaches no picture is the defect this law exists to close.
 *   b. A LOGARITHM CANNOT BE READ FROM A NON-POSITIVE BOUND. The chart's
 *      `scaleFor` lifts such a bound to keep its scale finite (`logDomain`, its
 *      one owner), so a declared `[0, 100]` on a log axis would draw an axis
 *      nobody asked for — refused here instead. Only the LOW bound can be the
 *      offender, because the shape already put the low one first.
 */
function judgeBounds(at: string, channel: string, bounds: readonly [number, number], transform: unknown, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  if (transform === LOG && bounds[0] <= 0) {
    problems.push(`${at}.bounds: a logarithmic axis cannot be read from ${bounds[0]}, so [${bounds[0]}, ${bounds[1]}] is not an extent it can draw — declare bounds a logarithm can take, or drop transform "log"`);
  }
  for (const binder of binders.filter((b) => b.channels.includes(channel))) {
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}.${needsANumberRefusal('bounds', binder.subject, channel, field, `a ${type}`)}`);
  }
  // c. A COUNT IS DRAWN FROM ZERO. Bounds that do not start at zero (or end below one) on the y a bar or a
  //    histogram binds would be drawn from zero anyway, the declared low end dropped: refused in the
  //    renderer's own sentence (`countBoundsRefusal`, one owner), so the two doors agree. Judged by what
  //    the mark MAY bind (`mayBind`): a plain view can be re-encoded onto y after the build. Beside a line
  //    or a point on the same y the sentence says whose y it is, as the renderer's does.
  if (channel !== 'y' || boundsFitACount(bounds)) return;
  const position = binders.find((b) => !COUNT_MARKS.includes(b.chartKind) && mayBind(b, 'y'));
  for (const binder of binders.filter((b) => COUNT_MARKS.includes(b.chartKind) && mayBind(b, 'y'))) {
    problems.push(`${at}.bounds: ${countBoundsRefusal(binder.subject, binder.chartKind, bounds, position?.subject)}`);
  }
}

/**
 * `zero` IS A STATEMENT ABOUT NUMBERS: whether the axis reaches zero. On a
 * column DECLARED as a category or a date there is no zero to reach, the fold
 * reads the key as nothing, and the declaration reached no picture with no
 * word. Refused in the sentence the logarithm and the bounds already use
 * (`needsANumberRefusal`, one owner). A column whose type is not declared is
 * not judged here: what it holds is the provider's to say, and the renderer's
 * second fence judges what the fold made of its cells for the keys it can see.
 */
function judgeNumberColumns(setting: string, at: string, channel: string, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[], owner?: string): void {
  for (const binder of binders.filter((b) => b.channels.includes(channel) && (owner === undefined || owner === b.name))) {
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}.${needsANumberRefusal(setting, binder.subject, channel, field, `a ${type}`)}`);
  }
}

/**
 * LAW 12: ZERO IS A PLACE ON THE AXIS, AND A CHART MAY BE TOLD TO DRAW IT —
 * what the door can judge about that telling, which is everything except the
 * numbers.
 *
 *   a. THE CHANNEL IS AN AXIS. A guide is a line drawn across a plot, so it
 *      needs an edge to be perpendicular to ({@link POSITIONAL_CHANNELS}). A
 *      `size` or a `color` carries a magnitude with no axis to cross, and a
 *      zero on a category list is nothing at all.
 *   b. THE MARK DRAWS ONE, on this channel. `drawsZeroGuide` is the one owner
 *      of that pair (a point on x and y, a line on y), and
 *      {@link zeroGuideKindRefusal} the one owner of the words — the frame that
 *      has to draw it refuses a hand-folded `RenderState.frame` in the SAME
 *      sentence, so a def the door accepts is never a frame the renderer
 *      refuses (the law 9 precedent).
 *
 * The one thing NOT judged here is whether zero lies inside the domain: no
 * domain is typed by hand, so at declaration time the door is ignorant of it,
 * and `refuse on evidence, never on ignorance` sends that refusal to the CHART,
 * which holds the numbers it drew on. The logarithm's arm is law 11a's, said in
 * the logarithm's own words ({@link noZeroOnALogAxis}).
 */
function judgeZeroGuide(at: string, channel: string, binders: readonly FrameBinder[], problems: string[]): void {
  if (!POSITIONAL_CHANNELS.has(channel)) {
    problems.push(`${at}: a zero guide is a line drawn across a plot, and "${channel}" is not a positional channel — declare it on x or y`);
    return; // a channel that is no axis has no mark to ask about: one mistake, one sentence
  }
  for (const binder of binders.filter((b) => b.channels.includes(channel) && !drawsZeroGuide(b.chartKind, channel))) {
    problems.push(`${at}: ${zeroGuideKindRefusal(binder.subject, binder.chartKind, channel)}`);
  }
}

/**
 * LAW 9, on a magnitude channel: the marks whose extent IS the quantity — read
 * against a second axis, or off a cut baseline, a bar overstates by whatever
 * was cut. Each of them gets at most ONE sentence here, which is why the arms
 * are a chain: the next thing a reader has to fix is the next thing they see.
 *
 * A BAR MAY TAKE THE FIRST SCALE ({@link mayTakeFirstScale}, the predicate
 * both twins of this law ask): bars of a count on the LEFT with a line of a
 * rate on the right is the figure, and the left edge is where an extent is
 * read from a baseline. Who is FIRST is the DECLARATION's answer, read here
 * off the declared channel list — the same list this law has always filtered
 * on, because a layer's BINDINGS may still be the host's to make and a layer
 * that says it draws a y will. The frame reads the same order off what each
 * layer bound, which is what it has to draw (`twoScalesRefusal` · `ownY`).
 *
 * The ZERO half stands whichever scale a bar takes: its own axis is anchored
 * at zero even where the line's on the right is not.
 */
function judgeZeroAnchoredMarks(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], problems: string[]): void {
  const owners = binders.filter((b) => b.channels.includes(channel));
  const shape = ownScaleShapeOf(resolution, binders.length);
  for (const binder of owners.filter((b) => ZERO_ANCHORED_KINDS.includes(b.chartKind))) {
    const refusal = shape === undefined ? undefined : refuseOwnScale(at, channel, binder, owners, shape);
    if (refusal !== undefined) problems.push(refusal);
    // …and the ZERO half only where the extent is read on a channel the layer BINDS: a histogram's bound
    // channel is the axis its bins sit on, and its count axis is counted, never bound (`zeroAnchorsChannel`,
    // the one owner — it is what the FOLD asks too, so a refusal here and a domain there cannot disagree)
    else if (resolution.zero === false && zeroAnchorsChannel(binder.chartKind, channel)) problems.push(`${at}.zero is false but ${binder.subject} is a ${binder.chartKind} — its ${channel} is read from zero`);
  }
}

/**
 * THE TWO SHAPES THAT GIVE A BINDING LAYER A SCALE OF ITS OWN on this channel,
 * or nothing where the frame keeps one merged scale for the stack — named by
 * the word each one's refusal uses.
 *
 * `independent` is one per layer by definition. `shared` with a `per-layer`
 * GUIDE is the same picture declared the other way round (`VizFrame`'s own
 * refusal, `contract/renderers.tsx` · `twoScalesRefusal`, law 2), and it is
 * gated on a SECOND layer: a lone bar under `guide: 'per-layer'` draws its own
 * ordinary axes (`VizFrame` · `layerGuides` special-cases a single layer), so
 * there is no second axis to refuse.
 */
function ownScaleShapeOf(resolution: Record<string, unknown>, layers: number): 'independent' | 'per-layer' | undefined {
  if (resolution.mode === 'independent') return 'independent';
  return resolution.mode === 'shared' && resolution.guide === 'per-layer' && layers > 1 ? 'per-layer' : undefined;
}

/**
 * What a zero-anchored layer is told when the frame would hand it a scale of
 * its own — or NOTHING where the law lets it keep one (a bar, first, on the
 * frame's y). Two refusals: the mark that takes NEITHER edge, in the words it
 * has always been told them in, and the bar that would take the SECOND one,
 * in the sentence both twins of this law say ({@link firstScaleTakenRefusal}).
 */
function refuseOwnScale(at: string, channel: string, binder: FrameBinder, owners: readonly FrameBinder[], shape: 'independent' | 'per-layer'): string | undefined {
  if (!mayTakeFirstScale(binder.chartKind, channel)) {
    return shape === 'independent'
      ? `${at}: ${binder.subject} is a ${binder.chartKind} — a ${binder.chartKind} cannot take an independent ${channel}, its extent is read against one baseline`
      : `${at}: ${binder.subject} is a ${binder.chartKind} — a ${binder.chartKind} cannot take a per-layer ${channel} on a frame of more than one layer either, its extent is read against one baseline`;
  }
  // `owners` holds this binder, so it holds a first one; `subject` is how each twin names a layer, and
  // the only binder that can be first here is a layer (a LAYERLESS view is one binder, and one binder is
  // never handed a scale of its own — `ownScaleShapeOf` answers nothing for it)
  const holder = owners[0]!;
  return holder === binder ? undefined : `${at}: ${firstScaleTakenRefusal(binder.subject, binder.chartKind, holder.subject)}`;
}

/**
 * LAW 11: WHAT A LOGARITHM MAY BE ASKED TO PLACE. Three refusals, all about
 * meaning rather than data — the CELLS a logarithm cannot place are data, and
 * the fold excludes and counts those (`../encoding/frame.ts`).
 *
 *   a. `zero: true` — a logarithmic axis has no zero to reach for — and
 *      `zeroGuide: true` for the same reason, in the SAME words
 *      (`noZeroOnALogAxis`, the one owner): a log axis has no zero at all, so
 *      that is the answer there rather than a new sentence about a domain.
 *   b. a bound column that is not a number — a logarithm of a date or a
 *      category is nothing at all. Judged only where the def DECLARES the
 *      column's type (the `unit` precedent: refused on evidence, never on
 *      ignorance).
 *   c. the MAGNITUDE channel of a bar, a histogram or a box — the interesting
 *      one: a bar's length IS its quantity. Read through `zeroAnchorsChannel`,
 *      the one owner of "is this mark's extent read on this channel", so this
 *      law and the zero law cannot drift — and so a histogram's BIN axis, which
 *      is a position and not an extent, stays legitimately logarithmic.
 */
function judgeLogarithm(at: string, channel: string, resolution: Record<string, unknown>, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  // ONE VOCABULARY FOR BOTH ZERO KEYS: `zero` asks a domain to REACH zero and `zeroGuide` asks for a line
  // where the axis crosses it, and a logarithmic axis has neither — the sentence is the logarithm's own
  // (`noZeroOnALogAxis`, its one owner, which the CHART says too), with the key each author has to drop
  if (resolution.zero === true) problems.push(`${at}: ${noZeroOnALogAxis('zero')}`);
  if (resolution.zeroGuide === true) problems.push(`${at}: ${noZeroOnALogAxis('zeroGuide')}`);
  for (const binder of binders.filter((b) => b.channels.includes(channel))) {
    if (zeroAnchorsChannel(binder.chartKind, channel)) {
      problems.push(`${at}: ${logOnExtentRefusal(binder.subject, binder.chartKind, channel)}`);
    }
    // d. A HISTOGRAM'S COUNT. Its bin axis (x) is a position and may be logarithmic (c above leaves it
    //    open); its y, where it binds one, is its count, which every chart draws as a linear length. The
    //    renderer refuses it, so this door does too, in the same sentence (`histogramCountLogRefusal`)
    //    Judged by what the mark MAY bind (`mayBind`): a plain view can be re-encoded onto y after the build.
    if (binder.chartKind === 'histogram' && channel === 'y' && mayBind(binder, 'y')) problems.push(`${at}: ${histogramCountLogRefusal(binder.subject)}`);
    const field = binder.initial?.[channel];
    if (field === undefined) continue;
    const type = declaredFacet(data, binder.table, field, minted).type;
    if (type !== 'unknown' && type !== 'number') problems.push(`${at}: ${needsANumberRefusal('transform "log"', binder.subject, channel, field, `a ${type}`)}`);
  }
}

/** Law 10: a shared channel means ONE scale, so every layer binding it must bind a column that agrees on {@link FRAME_FACTS}. */
function judgeSharedColumns(at: string, channel: string, binders: readonly FrameBinder[], data: unknown, minted: ReadonlyMap<string, MintedTable>, problems: string[]): void {
  const binding = binders.filter((binder) => binder.initial?.[channel] !== undefined);
  if (binding.length < 2) return; // one layer (or none) cannot disagree with anybody
  const first = binding[0]!;
  const reference = declaredFacet(data, first.table, first.initial![channel]!, minted);
  for (const binder of binding.slice(1)) {
    const facet = declaredFacet(data, binder.table, binder.initial![channel]!, minted);
    for (const fact of FRAME_FACTS) {
      const mine = fact.of(reference);
      const theirs = fact.of(facet);
      if (mine === undefined || theirs === undefined || mine === theirs) continue;
      problems.push(`${at}: ${binder.subject} shares ${channel} with ${first.subject} but ${channel} is ${fact.say(mine)} on "${first.name}" and ${fact.say(theirs)} on "${binder.name}"`);
    }
  }
}

/** Every channel anything on this frame can bind, in declaration order, first-seen wins — what a frame may name, and the list its refusal spells. */
function channelsOfBinders(binders: readonly FrameBinder[]): readonly string[] {
  const seen: string[] = [];
  for (const binder of binders) for (const channel of binder.channels) if (!seen.includes(channel)) seen.push(channel);
  return seen;
}

/**
 * One column as the DEF ALONE knows it. A DECLARED table's types are the
 * provider's, so a column the def says nothing about answers `unknown` for
 * every fact and is therefore never held to one — `dashboard.lint()` judges it
 * with the data. The absence vocabulary is left out on purpose: an absence
 * column on a magnitude channel is already refused by the absence law, and
 * repeating it here would say the same thing twice in different words.
 *
 * A MINTED table is the one place the def knows more than the provider has
 * said: its columns and their types are its act's declaration
 * (`./builtinAnalyses.ts` · `mintedTables`), so a logarithm asked to place a
 * minted string is refused HERE rather than when the act runs. It carries no
 * `ColumnDecl` — no role, no scale, no unit — because there is none to carry,
 * and a column the parent never typed still answers `unknown`.
 */
function declaredFacet(data: unknown, table: string | undefined, field: string, minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): ColumnFacet {
  const src = table !== undefined && isObject(data) && isObject(data[table]) ? (data[table] as Record<string, unknown>) : undefined;
  // a declared table wins the name, the same law `layerSurfacesOf` keeps below and for the same reason
  if (src === undefined && table !== undefined) {
    const lands = minted.get(table)?.columns.find((column) => column.name === field);
    if (lands !== undefined) return resolveFacet(lands, {});
  }
  const columns = src !== undefined && isObject(src.columns) && Object.values(src.columns).every(isObject) ? (src.columns as Readonly<Record<string, ColumnDecl>>) : undefined;
  return resolveFacet({ name: field, type: 'unknown' }, columns === undefined ? {} : { columns });
}

// ── the layers as nodes of the link graph ─────────────────────────────────────

/**
 * A layer as the link graph sees it: its own node under its address, speaking
 * its VIEW's voice (the frame's capability is the layers' capability), over its
 * own table, with the GRAIN declared at its address when one is.
 *
 * A GRAIN IS DECLARED WHERE THE MARKS ARE (./README.md, law 6c): the marks are
 * the layer's, so the grain is too, and it arrives here the way every other
 * declared fact does — read off `grains[]` by ADDRESS and handed in. `grain` is
 * absent when nothing declares one, which is the same silence a view with no
 * grain keeps: `../links/grain.ts` refuses on evidence, never on ignorance.
 *
 * WHY still no `channels`: an encoding edge follows a binding the `reencode`
 * fold holds per VIEW, and a layer's bindings are declared on the layer in this
 * version — so an encoding edge naming a layer is refused by the existing
 * "declares no encoding surface" sentences.
 */
export function layerLinkViewOf(viewId: string, layer: LayerDecl, voice: LinkView['voice'], grain?: readonly string[]): LinkView {
  // the layer's own TABLE rides the node: it is the rows every edge into this
  // address lands on, and the reach law (`../links/reach.ts`) asks for it first
  return { viewId: layerAddress(viewId, layer.layerId), voice: voice.filter((k) => k !== ENCODING_KIND), table: layer.table, ...(grain !== undefined ? { grain } : {}) };
}

/**
 * THE FRAME IS ITS LAYERS — does this view read rows at its OWN address?
 *
 * The ONE owner of the question, asked by both twins that write a view's node
 * of the link graph (`./buildDashboard.ts` · `linkViews` and `./validate.ts`'s
 * `linkViews`, through `ownRowsOf`). A node of the link graph is a place that
 * reads rows. A view with no layers reads the default table at its own address
 * — byte-identical to a view built before layers existed. A layered view reads
 * it there ONLY when it binds something at its own level: a non-empty
 * view-level `initial` (law 5, ./README.md "Layers": "the view-level `initial`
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

/**
 * EVERY DECLARED LAYER of a raw `encodings` list, as `[viewId, layer]` pairs in
 * declaration order — the ONE walk over that list, so the two readers that ask
 * which layers exist (the link-graph nodes above, and the addresses a grain may
 * name below) can never disagree about the answer. A malformed entry, an entry
 * with no viewId and a malformed layer are each refused on their own line and
 * are nobody's layer.
 */
function declaredLayers(encodings: readonly unknown[]): (readonly [string, LayerDecl])[] {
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
 * beside a plain viewId (./README.md, law 6c: a grain is declared where the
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
   * else. Those columns are TYPED off the declaration (`./builtinAnalyses.ts` ·
   * `mintedTables`), so a channel that needs a number is judged here and not
   * when the act runs. What a minted column still has no way to declare is
   * FACETS — no role, no scale, no unit — because it has no `ColumnDecl`.
   */
  readonly minted?: MintedTable;
}

/** A layer as declared, or undefined unless every required part is well-formed (a malformed layer is already a problem and is not judged). */
function wellFormedLayer(raw: unknown): LayerDecl | undefined {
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
 * OVER a declared table's name (`../session/session.ts`, the landing door's own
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
