/**
 * THE WORDS ON THE SPEC'S AXES AND LEGENDS — what a person declared for a
 * field (`RenderState.fieldLabels`, protocol 2.3), printed the way every
 * built-in chart prints it. The rule is the library's one owner of a column's
 * title (`vizfootprint/def` · `columnTitle`: "label (unit)", words nobody can
 * see count as none, each part isolated so a right-to-left label cannot turn
 * its unit round); this file only finds the field's entry, by
 * `entry.field === field`, and carries the answer into Vega-Lite.
 *
 * HOW IT GETS IN. The spec is compiled ONCE, at the factory, before any state
 * arrives. So each titled channel's GUIDE gets
 * `title: { signal: 'vzf_title_<channel>' }` (`axis.title` on x and y,
 * `legend.title` on a legend channel; Vega-Lite takes a signal there) and a
 * top-level param of that name holds the words: first the field's own name —
 * the title Vega-Lite prints for a plain field — then whatever
 * `update(state)` sets. No recompile, and the view keeps every selection it
 * holds. The field definition's own `title` is left alone: Vega-Lite also
 * writes it into each mark's accessible description and the tooltip, where a
 * signal would read "[object Object]".
 *
 * WHAT IS TITLED: the channels that draw a guide — the two axes and the legend
 * channels — whose definition names a field. A channel whose spec already
 * gives a title (`title`, `axis.title`, `legend.title`, `null` included) keeps
 * it: the consumer chose those words, as a caller's `xLabel` wins on a built-in
 * chart. A channel whose guide the spec turned off (`axis: null`,
 * `legend: null`) draws no title, and none is added.
 */
import { columnTitle, type TitledColumn } from 'vizfootprint/def';

/** The encoding channels that draw a guide with a title: the axes, then the legends. */
export const TITLED_CHANNELS = ['x', 'y', 'color', 'fill', 'stroke', 'size', 'shape', 'strokeWidth', 'strokeDash', 'fillOpacity', 'strokeOpacity'] as const;

/** The guide a channel draws: an axis for x and y, a legend for the rest. */
const guideOf = (channel: (typeof TITLED_CHANNELS)[number]): 'axis' | 'legend' => (channel === 'x' || channel === 'y' ? 'axis' : 'legend');

/** The prefix of the params the bridge declares for the titles, beside `vzf_rows`. */
export const VEGA_LITE_TITLE_PARAM_PREFIX = 'vzf_title_';

/** One channel the bridge titles: its field, and the param that holds the words. */
export interface TitledChannel {
  readonly channel: (typeof TITLED_CHANNELS)[number];
  readonly guide: 'axis' | 'legend';
  readonly field: string;
  readonly param: string;
}

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** True when the spec gives this channel's guide its own words (any `title`, `null` included) or draws no guide (`axis: null`). */
function titledBySpec(def: Readonly<Record<string, unknown>>, guide: 'axis' | 'legend'): boolean {
  if ('title' in def || def[guide] === null) return true;
  const own = def[guide];
  return isRecord(own) && 'title' in own;
}

/** The channels of `encoding` the bridge titles: a guide channel that names a field and has no title of the spec's own. */
export function titledChannels(encoding: unknown): readonly TitledChannel[] {
  if (!isRecord(encoding)) return [];
  const titled: TitledChannel[] = [];
  for (const channel of TITLED_CHANNELS) {
    const def = encoding[channel];
    const guide = guideOf(channel);
    if (!isRecord(def) || typeof def['field'] !== 'string' || titledBySpec(def, guide)) continue;
    titled.push({ channel, guide, field: def['field'], param: `${VEGA_LITE_TITLE_PARAM_PREFIX}${channel}` });
  }
  return titled;
}

/** The words for `field`: its declared label and unit off `fieldLabels` (the library's `columnTitle`), else the field's own name. */
export function titleOf(field: string, fieldLabels: readonly TitledColumn[] | undefined): string {
  return columnTitle(fieldLabels?.find((c) => c.field === field) ?? { field });
}

/** `spec` with each titled channel's guide title read off its param, and the params declared (holding the field's name until a state says more). */
export function withTitleParams(spec: Readonly<Record<string, unknown>>, titled: readonly TitledChannel[]): Record<string, unknown> {
  if (titled.length === 0) return { ...spec };
  const encoding = { ...(spec['encoding'] as Record<string, unknown>) };
  for (const t of titled) {
    const def = encoding[t.channel] as Record<string, unknown>;
    encoding[t.channel] = { ...def, [t.guide]: { ...(def[t.guide] as Record<string, unknown> | undefined), title: { signal: t.param } } };
  }
  const params = Array.isArray(spec['params']) ? (spec['params'] as readonly unknown[]) : [];
  return { ...spec, encoding, params: [...params, ...titled.map((t) => ({ name: t.param, value: titleOf(t.field, undefined) }))] };
}
