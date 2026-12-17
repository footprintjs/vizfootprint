import { LAYER_MARKER, holdsLayerMarker } from '../layerAddress.js';
import type { MintedTable } from '../builtinAnalyses.js';
import { NOTHING_MINTED, nonEmpty, hasOwn } from './guards.js';
import { isObject } from '../record.js';
import { wellFormedLayer } from './surfaces.js';
import type { LayerDecl } from '../types.js';
import { COUNT_MARKS, countOffAxisRefusal } from '../../encoding/index.js';

// ── the vocabulary ────────────────────────────────────────────────────────────

/** The keys a layer may carry — anything else is refused by name (R12). */
const LAYER_KEYS: readonly string[] = ['layerId', 'table', 'chartKind', 'channels', 'initial', 'label'];

/** The shape a layer must be, spelled once for the two shape sentences. */
const LAYER_SHAPE = '{ layerId, table, chartKind, channels, initial?, label? }';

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
 * ../builtinAnalyses.ts). A layer drawing that table names something the
 * definition says exists; refusing it would be the door failing to read what
 * the definition already states. There is deliberately no `{computed: … }`
 * source in `data`: `DataSourceDef` is the CARRIERS, a minted table has no
 * carrier, and a table declared twice — once as a promise, once as the act
 * that keeps it — would have two owners. The act is the owner.
 *
 * WHEN it exists is a different question, and not one a definition can answer:
 * a minted table appears where its act landed, which is why the PROBE door
 * refuses per cursor and names the act (`../../session/session.ts`).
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
