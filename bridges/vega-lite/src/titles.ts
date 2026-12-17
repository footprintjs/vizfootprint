/**
 * THE WORDS ON THE SPEC'S AXES AND LEGENDS — what a person declared for a
 * field (`RenderState.fieldLabels`, protocol 2.3), printed the way every
 * built-in chart prints it. The rule is the library's one owner of a column's
 * title (`vizfootprint/def` · `columnTitle`: "label (unit)", words nobody can
 * see count as none, each part isolated so a right-to-left label cannot turn
 * its unit round); this file only finds the field's entry and carries the
 * answer into Vega-Lite. With nothing declared for a field, its words are the
 * spec's field string, exactly what Vega-Lite prints for it.
 *
 * ONE PARAM PER FIELD. The spec is compiled ONCE, at the factory, before any
 * state arrives. So each field a titled guide names gets one top-level param,
 * `vzf_title_<n>`, holding its words (first the field string, then whatever
 * `update(state)` sets), and each guide's title reads its param as a signal
 * (`axis.title` on x and y, `legend.title` on a legend channel). Every channel
 * on one field reads the same param, so the guide Vega-Lite merges from them
 * (a legend for `color` and `shape` on one field) gets one signal and one
 * title: Vega-Lite merges equal titles and joins different ones. No
 * recompile, and the view keeps every selection it holds. The field
 * definition's own `title` is left alone: Vega-Lite also writes it into each
 * mark's accessible description and the tooltip, where a signal would read
 * "[object Object]".
 *
 * A RANGED AXIS. Where Vega-Lite draws `x2` (or `y2`) with a field, the axis
 * title names both fields, joined by ", " as Vega-Lite joins them (`mass, end`),
 * the second only when it is another field. That title is a JOIN, so it has a
 * param of its own, set to each part put through the library's isolate
 * (`vizfootprint/def` · `isolate`) and then joined: a direction control or a
 * right-to-left word in one field's name or words cannot reach the other's.
 * A part with no right-to-left letter and no control is unchanged, so a plain
 * ranged title is what Vega-Lite prints, byte for byte. Vega-Lite draws the second channel
 * on the marks its `getSupportedMark` lists: always on area, bar, image, rect
 * and rule, and on circle, point, square, tick, line and trail only over a
 * binned primary; on any other mark it drops it, and so does this file.
 *
 * WHAT IS TITLED: the channels that draw a guide — the two axes and the legend
 * channels — whose definition names a field. A channel whose spec already
 * gives a title (`title` on it or on its drawn second channel, `axis.title`,
 * `legend.title`, `null` included) keeps it: the consumer chose those words,
 * as a caller's `xLabel` wins on a built-in chart. A channel whose guide the
 * spec turned off (`axis: null`, `legend: null`) draws no title, and none is
 * added.
 */
import { splitAccessPath } from '#viz-vega';
import { columnTitle, isolate, titleIsDeclared, type TitledColumn } from 'vizfootprint/def';
import { VEGA_LITE_TITLE_PARAM_PREFIX } from './specGate.js';

/** The encoding channels that draw a guide with a title: the axes, then the legends. */
export const TITLED_CHANNELS = ['x', 'y', 'color', 'fill', 'stroke', 'size', 'shape', 'strokeWidth', 'strokeDash', 'fillOpacity', 'strokeOpacity'] as const;

type TitledChannelName = (typeof TITLED_CHANNELS)[number];

/** The guide a channel draws: an axis for x and y, a legend for the rest. */
const guideOf = (channel: TitledChannelName): 'axis' | 'legend' => (channel === 'x' || channel === 'y' ? 'axis' : 'legend');

/** One guide the bridge titles: its channel, the spec's field strings it names (one, or two on a ranged axis), and the param its title reads as a signal. */
export interface TitledGuide {
  readonly channel: TitledChannelName;
  readonly guide: 'axis' | 'legend';
  readonly fields: readonly string[];
  readonly signal: string;
}

/** One param and the spec's field strings it holds the words of: one field, or the two of a ranged axis, joined. */
export interface TitleParam {
  readonly fields: readonly string[];
  readonly param: string;
}

/** What the bridge titles: the guides, and one param per field they name. */
export interface TitlePlan {
  readonly guides: readonly TitledGuide[];
  readonly params: readonly TitleParam[];
}

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The marks that always draw `x2` / `y2`, and those that draw it only over a binned primary (Vega-Lite's `getSupportedMark`). */
const RANGED_MARKS: ReadonlySet<string> = new Set(['area', 'bar', 'image', 'rect', 'rule']);
const BINNED_RANGED_MARKS: ReadonlySet<string> = new Set(['circle', 'point', 'square', 'tick', 'line', 'trail']);

const markType = (mark: unknown): unknown => (isRecord(mark) ? mark['type'] : mark);
const isBinned = (bin: unknown): boolean => bin === 'binned' || (isRecord(bin) && bin['binned'] === true);

/** The second channel of a ranged axis as Vega-Lite draws it — a definition that names a field on a mark that keeps it — or undefined. */
function drawnSecond(spec: Readonly<Record<string, unknown>>, encoding: Readonly<Record<string, unknown>>, channel: 'x' | 'y'): Readonly<Record<string, unknown>> | undefined {
  const second = encoding[channel === 'x' ? 'x2' : 'y2'];
  if (!isRecord(second) || typeof second['field'] !== 'string') return undefined;
  const mark = markType(spec['mark']);
  if (typeof mark !== 'string') return undefined;
  const primary = encoding[channel] as Readonly<Record<string, unknown>>;
  return RANGED_MARKS.has(mark) || (BINNED_RANGED_MARKS.has(mark) && isBinned(primary['bin'])) ? second : undefined;
}

/** True when the spec gives this channel's guide its own words (any `title`, `null` included) or draws no guide (`axis: null`). */
function titledBySpec(def: Readonly<Record<string, unknown>>, guide: 'axis' | 'legend'): boolean {
  if ('title' in def || def[guide] === null) return true;
  const own = def[guide];
  return isRecord(own) && 'title' in own;
}

/** The guides of `spec` the bridge titles, and their params — one per field, one per ranged axis — numbered in the order they are met. */
export function titlePlan(spec: Readonly<Record<string, unknown>>): TitlePlan {
  const encoding = spec['encoding'];
  if (!isRecord(encoding)) return { guides: [], params: [] };
  const guides: TitledGuide[] = [];
  const params: TitleParam[] = [];
  const paramOf = new Map<string, string>();
  for (const channel of TITLED_CHANNELS) {
    const def = encoding[channel];
    const guide = guideOf(channel);
    if (!isRecord(def) || typeof def['field'] !== 'string' || titledBySpec(def, guide)) continue;
    const fields = [def['field']];
    const second = guide === 'axis' ? drawnSecond(spec, encoding, channel as 'x' | 'y') : undefined;
    if (second !== undefined) {
      if ('title' in second) continue;
      if (second['field'] !== def['field']) fields.push(second['field'] as string);
    }
    // one param per field, shared by every guide on it; a ranged axis's join is a param of its own
    const key = JSON.stringify(fields);
    let param = paramOf.get(key);
    if (param === undefined) {
      param = `${VEGA_LITE_TITLE_PARAM_PREFIX}${String(params.length)}`;
      paramOf.set(key, param);
      params.push({ fields, param });
    }
    guides.push({ channel, guide, fields, signal: param });
  }
  return { guides, params };
}

/**
 * The column a spec's field string names, read by Vega's own access-path rule (`splitAccessPath`, which
 * Vega-Lite reads fields with): a backslash makes the next character literal, so `a\.b` names the column
 * `a.b`. An unescaped dot or bracket reaches INTO a value (`a.b` is `b` inside `a`), which names no
 * column, and a path that does not parse names none either: both are undefined.
 */
export function fieldNameOf(field: string): string | undefined {
  try {
    const path = splitAccessPath(field);
    return path.length === 1 ? path[0] : undefined;
  } catch {
    return undefined;
  }
}

/** The words for a spec's field string: its column's declared label and unit off `fieldLabels` (the library's `columnTitle`), else the field string, as Vega-Lite prints it. */
export function titleOf(field: string, fieldLabels: readonly TitledColumn[] | undefined): string {
  const name = fieldNameOf(field);
  const entry = name === undefined ? undefined : fieldLabels?.find((c) => c.field === name);
  return entry !== undefined && titleIsDeclared(entry) ? columnTitle(entry) : field;
}

/** A param's words: one field's title, or a ranged axis's titles, each isolated, joined by ", " as Vega-Lite joins them. */
export function paramWords(fields: readonly string[], fieldLabels: readonly TitledColumn[] | undefined): string {
  return fields.length === 1 ? titleOf(fields[0]!, fieldLabels) : fields.map((f) => isolate(titleOf(f, fieldLabels))).join(', ');
}

/** `spec` with each titled guide's title read off its signal, and the params declared (each holding its field string until a state says more). */
export function withTitleParams(spec: Readonly<Record<string, unknown>>, plan: TitlePlan): Record<string, unknown> {
  if (plan.guides.length === 0) return { ...spec };
  const encoding = { ...(spec['encoding'] as Record<string, unknown>) };
  for (const g of plan.guides) {
    const def = encoding[g.channel] as Record<string, unknown>;
    encoding[g.channel] = { ...def, [g.guide]: { ...(def[g.guide] as Record<string, unknown> | undefined), title: { signal: g.signal } } };
  }
  const params = Array.isArray(spec['params']) ? (spec['params'] as readonly unknown[]) : [];
  return { ...spec, encoding, params: [...params, ...plan.params.map((p) => ({ name: p.param, value: paramWords(p.fields, undefined) }))] };
}
