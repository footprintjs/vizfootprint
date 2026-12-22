import type { Actor } from 'vizfootprint/cause';
import { type ChannelResolution, type NoteDecl, type RelationDecl, declaredEnds, isFacetDecl, AXIS_KEYS } from 'vizfootprint/def';
import type {
  ViewView,
  ViewSilenceView,
  LayerView,
  ViewEncoding,
  FitView,
  EffectiveEncodingView,
} from '../model/charts.js';
import { rowCountOf } from '../linkedView.js';
import { windowOf } from '../viewWindow.js';
import { sortOf } from '../viewSort.js';
import { mapProse, mapProposals } from './prose.js';

// sub-mappers reused by BOTH sources (overview.* and /api/state carry the same
// ViewInfo / SelectionInfo / AnalysisReadiness / FdrSummary shapes).
export function mapViews(views: readonly unknown[] | undefined, relations?: unknown): ViewView[] {
  return (views ?? []).map((v) => {
    const o = v as {
      viewId: string;
      actor: Actor;
      label?: string;
      /** UI-0 (fe6e5b5): the point/interval capability sense. */
      selectionKinds?: readonly ('point' | 'interval')[];
      /** UI-0: the channel→field visual-encoding fold. */
      encodings?: Readonly<Record<string, string>>;
      /** The encoding plane's verdicts per channel (`views[].fits` serialized). */
      fits?: unknown;
      /** Encoding links: `views[].effective` serialized. */
      effective?: unknown;
      /** The chart text layer: `views[].prose` serialized. */
      prose?: unknown;
      /** The chart text layer: `views[].proposals` serialized. */
      proposals?: unknown;
      /** Layers (1.2): `views[].layers` serialized — the key is absent on a plain view, and stays absent here. */
      layers?: unknown;
      /** The frame (1.5): `views[].frame` serialized — per channel, the declared resolution. Absent on a view that declares none. */
      frame?: unknown;
      facet?: unknown;
      /** The notes: `views[].notes` serialized — the def's list, carried as it is (the frame's notes layer judges it). Absent on a view that declares none. */
      notes?: unknown;
      canProbe?: boolean;
      /** Why no clause can be about this view (`views[].silent` serialized). Absent on a view with a voice, and on an older wire. */
      silent?: unknown;
      mounted?: boolean;
    };
    return {
      viewId: o.viewId,
      actor: o.actor,
      label: o.label,
      ...(o.layers !== undefined ? { layers: withEnds(mapLayers(o.layers), mapRelations(relations)) } : {}),
      ...(isFacetDecl(o.facet) ? { facet: o.facet } : {}),
      ...(o.frame !== undefined ? { frame: mapFrame(o.frame) } : {}),
      // carried AS IT IS: the frame judges notes with the def door's rule and says each refusal, so dropping a
      // malformed entry here would hide a word the author wrote; only a wire that is not a list carries none
      ...(Array.isArray(o.notes) ? { notes: o.notes as readonly NoteDecl[] } : {}),
      selectionKinds: o.selectionKinds ?? [],
      canProbe: o.canProbe ?? true,
      ...(mapSilence(o.silent) !== undefined ? { silent: mapSilence(o.silent)! } : {}),
      mounted: o.mounted ?? true,
      ...rowCountOf(o), // the rows this chart keeps under the filters that reach it (`./linkedView.ts`)
      ...windowOf(o), // the range of x / y it is asked to show, kept only as the session serves it (`./viewWindow.ts`)
      ...sortOf(o), // the order it is asked to show its rows in, kept only as the session serves it (`./viewSort.ts`)
      encoding: o.encodings ?? {},
      ...(o.fits !== undefined ? { fits: mapFits(o.fits) } : {}),
      ...(o.effective !== undefined ? { effective: mapEffective(o.effective) } : {}),
      ...(o.prose !== undefined ? { prose: mapProse(o.prose) } : {}),
      ...(o.proposals !== undefined ? { proposals: mapProposals(o.proposals) } : {}),
    };
  });
}

/**
 * WHY A VIEW IS OUTSIDE THE GRAMMAR, as the wire serves it — kept only with the
 * one fact it claims, and its words only when they are words.
 *
 * A malformed row is DROPPED rather than repaired: *no clause can be about this
 * view* is a statement a renderer will put on a screen beside a count, and a
 * half-read one would say it without the reason that makes it true.
 */
function mapSilence(raw: unknown): ViewSilenceView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const x = raw as { reason?: unknown; words?: unknown };
  if (x.reason !== 'declared' && x.reason !== 'picture') return undefined;
  return { reason: x.reason, ...(typeof x.words === 'string' && x.words.length > 0 ? { words: x.words } : {}) };
}

/** A view's layers as the wire serves them — a row is kept only with its four declared facts (id, table, kind, channels); anything malformed is dropped, never invented. */
function mapLayers(raw: unknown): readonly LayerView[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l) => {
    if (typeof l !== 'object' || l === null) return [];
    const x = l as { layerId?: unknown; table?: unknown; chartKind?: unknown; channels?: unknown; initial?: unknown; fits?: unknown; label?: unknown };
    if (typeof x.layerId !== 'string' || typeof x.table !== 'string' || typeof x.chartKind !== 'string' || !Array.isArray(x.channels)) return [];
    return [{
      layerId: x.layerId,
      table: x.table,
      chartKind: x.chartKind,
      channels: x.channels.filter((c): c is string => typeof c === 'string'),
      // the declared bindings and the plane's verdicts, each kept only when the wire
      // carries the shape it claims — a malformed one is dropped ALONE, so a layer
      // whose axes arrive garbled still names its table and its channels
      ...(mapInitial(x.initial) ?? {}),
      ...(typeof x.fits === 'object' && x.fits !== null ? { fits: mapFits(x.fits) } : {}),
      ...(typeof x.label === 'string' ? { label: x.label } : {}),
    }];
  });
}

/** The relations as the wire serves them. One with an end missing is no relation, and is dropped. */
function mapRelations(raw: unknown): readonly RelationDecl[] {
  if (!Array.isArray(raw)) return [];
  const isEnd = (end: unknown) => typeof (end as { table?: unknown } | null)?.table === 'string' && typeof (end as { column?: unknown }).column === 'string';
  return raw.filter((r: { from?: unknown; to?: unknown } | null) => isEnd(r?.from) && isEnd(r?.to));
}

/** The declared direction of a layer's edges (law 8 of the relations), read against the other layer that draws their nodes. */
function withEnds(layers: readonly LayerView[], relations: readonly RelationDecl[]): readonly LayerView[] {
  return layers.map((layer) => {
    const [ends] = layers.flatMap(({ table }) => declaredEnds(relations, layer.table, table) ?? []);
    return ends === undefined ? layer : { ...layer, ends };
  });
}

/** A layer's declared channel→field map off the wire, as the `initial` key to spread — or nothing at all when the wire carries no usable object there. */
function mapInitial(raw: unknown): { readonly initial: ViewEncoding } | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  return { initial: Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as ViewEncoding };
}

/**
 * The frame as the wire serves it — per channel, ONE of the two shapes the
 * declaration has, and nothing else.
 *
 *   1. A RESOLUTION, naming one of the two modes (`shared` / `independent`):
 *      how a channel's scale is resolved across the view's LAYERS.
 *   2. AN AXIS ALONE, with no mode at all and at least one
 *      {@link AXIS_KEYS}: what a LAYERLESS view declares, because the def
 *      door refuses `mode` by name where there are no layers to resolve
 *      (`src/def/layers.ts` · `judgeResolution`). `transform`, `zeroGuide` and
 *      `bounds` are legal there, and this is the arm that carries them.
 *
 * WHY THE SECOND ARM EXISTS, recorded because its absence was a defect for
 * three releases: keeping only the mode arm dropped EVERY layerless frame, so a
 * session serving `{"x":{"zeroGuide":true}}` handed the reader `{}` and the
 * consumer had to read its own def to learn what its own record already said —
 * "a prop the record never sees", which is the one thing this library refuses.
 *
 * WHY ANYTHING ELSE IS DROPPED AND NOT DEFAULTED: a channel with no entry
 * ALREADY means shared/union/table/merged, so dropping a malformed one lands on
 * the library's own default instead of inventing a second one here. An entry
 * with no mode and no axis key resolves nothing and declares nothing — it is
 * that same silence, spelled with an empty object.
 */
function mapFrame(raw: unknown): Readonly<Record<string, ChannelResolution>> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, ChannelResolution> = {};
  for (const [channel, decl] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof decl !== 'object' || decl === null) continue;
    const mode = (decl as { mode?: unknown }).mode;
    if (mode === 'shared' || mode === 'independent') {
      out[channel] = decl as ChannelResolution;
      continue;
    }
    // the axis alone: no mode, and something of the axis's own to say
    if (mode === undefined && AXIS_KEYS.some((key) => key in decl)) out[channel] = decl as ChannelResolution;
  }
  return out;
}

/** Per channel, the column verdicts src/encoding serves — anything malformed is dropped, never invented. */
function mapFits(raw: unknown): Readonly<Record<string, readonly FitView[]>> {
  const out: Record<string, readonly FitView[]> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [channel, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    out[channel] = list.flatMap((f) => {
      if (typeof f !== 'object' || f === null) return [];
      const x = f as { field?: unknown; ok?: unknown; because?: unknown };
      if (typeof x.field !== 'string' || typeof x.ok !== 'boolean') return [];
      return [{ field: x.field, ok: x.ok, ...(typeof x.because === 'string' ? { because: x.because } : {}) }];
    });
  }
  return out;
}

/** A view's effective encoding (encoding links), when the wire carries one with the session's shape. */
function mapEffective(raw: unknown): EffectiveEncodingView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const x = raw as { bindings?: unknown; followed?: unknown; refused?: unknown };
  const strings = (v: unknown): Record<string, string> =>
    typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, f]) => typeof f === 'string')) as Record<string, string> : {};
  const followed: Record<string, { edge: string; from: string; sourceChannel: string }> = {};
  for (const [ch, f] of Object.entries((typeof x.followed === 'object' && x.followed !== null ? x.followed : {}) as Record<string, unknown>)) {
    const y = f as { edge?: unknown; from?: unknown; sourceChannel?: unknown };
    if (typeof y?.edge === 'string' && typeof y.from === 'string' && typeof y.sourceChannel === 'string') followed[ch] = { edge: y.edge, from: y.from, sourceChannel: y.sourceChannel };
  }
  const refused: Record<string, { edge: string; field: string; sentence: string }> = {};
  for (const [ch, f] of Object.entries((typeof x.refused === 'object' && x.refused !== null ? x.refused : {}) as Record<string, unknown>)) {
    const y = f as { edge?: unknown; field?: unknown; sentence?: unknown };
    if (typeof y?.edge === 'string' && typeof y.field === 'string' && typeof y.sentence === 'string') refused[ch] = { edge: y.edge, field: y.field, sentence: y.sentence };
  }
  return { bindings: strings(x.bindings), followed, refused };
}
