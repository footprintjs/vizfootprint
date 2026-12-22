import type { FrameLayer, ResolvedChannel, ChannelValues } from './types.js';
import type { ChannelResolution } from '../../def/types.js';
import { nameRecord, cellOf } from '../../data/rowRecord.js';
import { resolutionFor, axisNature, zeroPolicyFor, frameScaleOf } from './policy.js';
import { GROUP_CHANNEL, groupList, KIND_CHANNEL } from '../groupValues.js';
import { zeroAnchorsChannel } from './marks.js';
import type { ResolvedDomain } from '../domains.js';
import { temporal } from '../temporal.js';

// ── the fold ──────────────────────────────────────────────────────────────────

/**
 * THE DOMAINS OF ONE FRAME: per channel any layer binds, the resolution it was
 * declared under, and — where the channel is shared — the union of the layers'
 * values folded as one domain.
 *
 * - QUANTITATIVE: `[min, max]` over the finite numbers, then the zero policy.
 * - TEMPORAL: `[earliest, latest]` over the dates in the cells, compared as
 *   MOMENTS (`../../data/rangeEnd.ts` · `momentOf`, the one reader of a date cell
 *   a range and the charts read by) and answered in the cells' own spelling
 *   (`temporal`).
 * - THE `group` CHANNEL: always a LIST of its groups, whatever the column's
 *   type — a group is a value a mark gives a sub-slot and a colour, never a
 *   position — each distinct value once, sorted (`../groupValues.ts`, the one
 *   owner of what a group value is). Over the table by default, so a filter
 *   moves no group to another place or colour.
 * - THE `kind` CHANNEL OF A NETWORK'S EDGES (a layer that binds one of
 *   their ends, by its key or by its place): the same list, because a kind is
 *   a value a line takes its look from.
 * - CATEGORICAL: the union of the categories in FIRST-SEEN order, walking the
 *   layers in DECLARATION order — the same order they are painted in, so a
 *   legend reads in the order the eye met the marks.
 *
 * The SCALE KIND is the first binding layer's, in declaration order. A later
 * layer whose cells cannot be READ as that kind contributes nothing rather
 * than bending the scale: a string on a quantitative channel and a number on a
 * temporal one are skipped. A CATEGORICAL fold is the asymmetric one — it names
 * every cell it is given (`String(cell)`), so a number on a category channel
 * becomes the category `"7"` rather than being dropped. Which means the two
 * spellings of one disagreement answer differently: number-first folds a
 * quantitative domain and drops the string layer, string-first folds one
 * category list over both. The def validator refuses that disagreement at
 * declaration (law 10) wherever both columns declare a type; this is what the
 * fold does with one that got past it — a provider whose real types differ from
 * the declared ones, or a def that declared no column facts at all.
 */
export function frameDomains(layers: readonly FrameLayer[], frame?: Readonly<Record<string, ChannelResolution>>): Readonly<Record<string, ResolvedChannel>> {
  const out = nameRecord<ResolvedChannel>();
  for (const channel of channelsOfLayers(layers)) {
    const resolution = resolutionFor(channel, frame);
    // the transform and the zero guide are the AXIS's own nature, so they ride BOTH modes: an independent
    // channel folds no domain here, but each layer still builds a scale and draws its own furniture, and
    // both must be what the def asked for
    const nature = axisNature(resolution);
    if (resolution.mode === 'independent') {
      out[channel] = { mode: 'independent', guide: 'per-layer', ...nature };
      continue;
    }
    const binding = layers.filter((layer) => valuesOf(layer, channel) !== undefined);
    // THE GROUP CHANNEL FOLDS AS A LIST, whatever its column's type: a group is a value a mark gives a
    // sub-slot and a colour to, never a position, so a number or a date column folds its distinct values
    // (sorted, `groupList`, the one owner of a group value) and not a span. Over the table by default, so
    // the list does not move with a filter and every grouped layer keeps one group in one colour. The kinds of
    // a network's edges fold the same, from the layers of edges only: a line takes its look from its kind.
    const grouped = channel === GROUP_CHANNEL ? binding : channel === KIND_CHANNEL ? binding.filter(bindsEnd) : [];
    if (grouped.length > 0) {
      const groups = groupList(grouped.flatMap((layer) => valuesOf(layer, channel)!.values));
      if (groups.length > 0) out[channel] = { mode: 'shared', basis: resolution.basis, guide: resolution.guide, scale: 'categorical', domain: groups };
      continue;
    }
    const scale = firstScaleOf(binding, channel);
    const bounds = resolution.bounds !== undefined ? { bounds: resolution.bounds } : {};
    if (scale === undefined) {
      // nothing folds from `unknown` — no span, no claim about one. But a declared LOGARITHM or declared
      // BOUNDS say the column is a number (the definition door refuses both on anything else), so the
      // declaration still reaches the picture with that kind (`UnfoldedDomain`). A zero line alone says
      // nothing about the column, so with no type to read there is no entry for it.
      if (resolution.transform === 'log' || resolution.bounds !== undefined || resolution.target !== undefined) out[channel] = { mode: 'shared', basis: resolution.basis, guide: resolution.guide, ...nature, ...bounds, unfolded: true, scaleKind: 'quantitative' };
      continue;
    }
    // only the layers whose EXTENT is read on this channel may imply a zero (a histogram's bins are a position),
    // and a LOGARITHMIC axis has no zero at all — `zeroPolicyFor` is the one predicate asked, so nothing here decides it twice
    const zero = zeroPolicyFor(binding.filter((layer) => zeroAnchorsChannel(layer.chartKind, channel)).map((layer) => layer.chartKind), resolution.zero, resolution.transform);
    const domain = foldDomain(binding, channel, scale, zero, resolution.transform);
    if (domain === undefined) {
      // every cell was absent or unreadable — an invented domain would be a drawn lie, so none is. But a
      // DECLARATION must still reach the picture (`UnfoldedDomain`): the entry carries it, and no span.
      // Nothing declared: no entry, as it always was.
      if (Object.keys(nature).length > 0 || resolution.bounds !== undefined) out[channel] = { mode: 'shared', basis: resolution.basis, guide: resolution.guide, ...nature, ...bounds, unfolded: true, scaleKind: scale };
      continue;
    }
    // `zero` is applied to a number span above; on a category or a date it could not be, so it is echoed
    // (`ResolvedChannel.zero`) for a renderer to refuse in words
    const unapplied = resolution.zero !== undefined && scale !== 'quantitative' ? { zero: resolution.zero } : {};
    out[channel] = { mode: 'shared', basis: resolution.basis, guide: resolution.guide, ...nature, ...bounds, ...unapplied, ...domain };
  }
  return out;
}

/** Every channel any layer binds, in declaration order, first-seen wins — the frame answers about exactly these. */
/** What a layer binds on `channel`, read by the reading law: a layer that binds no channel named `constructor` has not bound `Object` to it. */
function valuesOf(layer: FrameLayer, channel: string): ChannelValues | undefined {
  return cellOf(layer.channels, channel) as ChannelValues | undefined;
}

function channelsOfLayers(layers: readonly FrameLayer[]): readonly string[] {
  const seen: string[] = [];
  for (const layer of layers) {
    for (const channel of Object.keys(layer.channels)) if (!seen.includes(channel)) seen.push(channel);
  }
  return seen;
}

/** Is this a layer of edges? Where the chart finds the places itself, its edges bind `source` and `target` and no position. */
const bindsEnd = (layer: FrameLayer): boolean => ['source', 'target', 'sourceX'].some((channel) => valuesOf(layer, channel) !== undefined);

/** The scale kind the frame folds this channel as: the first binding layer's, in declaration order. */
function firstScaleOf(binding: readonly FrameLayer[], channel: string): ResolvedDomain['scale'] | undefined {
  for (const layer of binding) {
    const scale = frameScaleOf(valuesOf(layer, channel)!.type);
    if (scale !== undefined) return scale;
  }
  return undefined;
}

/** The union, per scale kind. `undefined` = not one readable cell across the layers. */
function foldDomain(binding: readonly FrameLayer[], channel: string, scale: ResolvedDomain['scale'], zero: boolean, transform?: 'linear' | 'log'): ResolvedDomain | undefined {
  const cells = binding.flatMap((layer) => valuesOf(layer, channel)!.values);
  if (scale === 'quantitative') return quantitative(cells, zero, transform);
  if (scale === 'temporal') return temporal(cells);
  return categorical(cells);
}

/**
 * `[min, max]` over the finite numbers, extended to 0 under the zero policy. A
 * non-number cell is an absence, not a 0.
 *
 * ON A LOGARITHMIC AXIS the union is over the POSITIVE cells only — a logarithm
 * has no answer for 0 or a negative number — and the ones it could not place
 * are COUNTED on the domain (`excluded`), never silently dropped. Two
 * exclusions live side by side and are deliberately NOT summed: a SILENCE is
 * already gone before this fold sees a cell (the adapter drops it per column),
 * and this count is only the cells a logarithm cannot place. They are different
 * facts about the data, and a reader told "700 excluded" without knowing which
 * has learned nothing.
 *
 * When NOTHING is placeable there is no domain at all — the existing "nothing
 * folds" arm, because an invented domain is a drawn lie. The count has no
 * domain to ride on then, and the CHART is where a reader meets the number
 * (`excludedNote`, `ui/src/primitives/scales.ts`): it is the picture
 * the marks are missing from.
 */
function quantitative(cells: readonly unknown[], zero: boolean, transform?: 'linear' | 'log'): ResolvedDomain | undefined {
  let lo = Infinity;
  let hi = -Infinity;
  let excluded = 0;
  for (const cell of cells) {
    if (typeof cell !== 'number' || !Number.isFinite(cell)) continue;
    if (transform === 'log' && cell <= 0) {
      excluded += 1;
      continue;
    }
    if (cell < lo) lo = cell;
    if (cell > hi) hi = cell;
  }
  // not one readable cell: no domain. `zero: true` says where a domain must REACH, never that one exists
  if (lo === Infinity) return undefined;
  return { scale: 'quantitative', domain: zero ? [Math.min(lo, 0), Math.max(hi, 0)] : [lo, hi], ...(excluded > 0 ? { excluded } : {}) };
}

/** The union of the categories in first-seen order across the layers, in declaration order. */
function categorical(cells: readonly unknown[]): ResolvedDomain | undefined {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const cell of cells) {
    if (cell === null || cell === undefined) continue; // an absent category is not the category "null"
    const name = String(cell);
    if (seen.has(name)) continue;
    seen.add(name);
    order.push(name);
  }
  return order.length === 0 ? undefined : { scale: 'categorical', domain: order };
}
