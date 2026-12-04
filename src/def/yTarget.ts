/** A labelled reference on a numeric y scale. Independent scales name their owning layer. */
export type YTarget = { readonly label: string; readonly layerId?: string } & (
  | { readonly value: number; readonly range?: never }
  | { readonly range: readonly [number, number]; readonly value?: never }
);

interface Binding {
  readonly name: string;
  readonly chartKind: string;
  readonly initial?: Readonly<Record<string, string>>;
}
const markKinds = new Set(['bar', 'line', 'scatter', 'point', 'histogram', 'boxplot']);
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Judge the declaration before a target can reach a picture. */
export function targetProblem(raw: unknown, channel: string, independent: boolean, layers: readonly Binding[]): string | undefined {
  if (channel !== 'y') return 'declare the target on y';
  if (!raw || typeof raw !== 'object') return 'expected a target object';
  const t = raw as Record<string, unknown>;
  const extra = Object.keys(t).find(key => !['label', 'layerId', 'range', 'value'].includes(key));
  if (extra !== undefined) return `unknown target key "${extra}"`;
  if (typeof t.label !== 'string' || !t.label.trim()) return 'supply a nonempty label';
  if (('value' in t) === ('range' in t)) return 'supply either value or range';
  if ('value' in t && !finite(t.value)) return 'value must be finite';
  if ('range' in t && !(Array.isArray(t.range) && t.range.length === 2 && finite(t.range[0]) && finite(t.range[1]) && t.range[0] < t.range[1])) return 'range must contain two finite numbers in increasing order';
  if (t.layerId !== undefined && (typeof t.layerId !== 'string' || !t.layerId.trim())) return 'layerId must be a nonempty string';
  if (independent && t.layerId === undefined) return 'name the independent y scale with layerId';
  if (!independent && t.layerId !== undefined) return 'omit layerId for a shared y scale';
  const owners = layers.filter(layer => layer.initial?.y !== undefined && (!independent || layer.name === t.layerId));
  if (owners.length === 0) return independent ? `layerId "${String(t.layerId)}" must name a layer that binds y` : 'a y target needs a bound y channel';
  if (owners.some(owner => !markKinds.has(owner.chartKind))) return 'declare the target on a line, point, bar, histogram or box plot';
  return undefined;
}
