/** A labelled reference on a numeric y scale. Independent scales name their owning layer. */
export type YTarget = { readonly label: string; readonly layerId?: string } & (
  | { readonly value: number; readonly range?: never }
  | { readonly range: readonly [number, number]; readonly value?: never }
);

interface TargetLayer {
  readonly layerId: string;
  readonly chartKind: string;
  readonly bindsY: boolean;
}
const markKinds = new Set(['bar', 'line', 'scatter', 'point', 'histogram', 'boxplot']);
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The layer index that paints a valid target, or the reason the declaration cannot be drawn.
 * A shared target is painted once on the last bound layer, following the frame's paint order.
 * A directly composed frame with per-layer guides and no shared y span can use its sole bound
 * layer implicitly. With several local axes it must identify the intended one. */
export function yTargetOwner(raw: unknown, channel: string, mode: 'shared' | 'independent' | 'per-layer', layers: readonly TargetLayer[]): number | string {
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
  const bound = layers.filter(layer => layer.bindsY);
  if (mode === 'per-layer' && t.layerId === undefined && bound.length > 1) return 'Supply a shared y domain, or name the independent y scale with layerId.';
  const independent = mode === 'independent' || (mode === 'per-layer' && t.layerId !== undefined);
  if (independent && t.layerId === undefined) return 'name the independent y scale with layerId';
  if (!independent && t.layerId !== undefined) return 'omit layerId for a shared y scale';
  const owners = independent ? bound.filter(layer => layer.layerId === t.layerId) : bound;
  if (owners.length === 0) return independent ? `layerId "${String(t.layerId)}" must name a layer that binds y` : 'a y target needs a bound y channel';
  if (owners.some(owner => !markKinds.has(owner.chartKind))) return 'declare the target on a line, point, bar, histogram or box plot';
  return layers.indexOf(owners[independent ? 0 : owners.length - 1]!);
}

/** Adapt the definition's declared channel bindings to the same owner check used at render time. */
export function targetProblem(raw: unknown, channel: string, independent: boolean, layers: readonly {
  readonly name: string; readonly chartKind: string; readonly initial?: Readonly<Record<string, string>>;
}[]): string | undefined {
  const owner = yTargetOwner(raw, channel, independent ? 'independent' : 'shared', layers.map(layer => ({
    layerId: layer.name, chartKind: layer.chartKind, bindsY: layer.initial?.y !== undefined,
  })));
  return typeof owner === 'string' ? owner : undefined;
}
