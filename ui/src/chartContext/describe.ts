import type { ChartChannel, ChartDescription, ChartDescriptionInput, ChartSelection, DashboardContextOptions } from './types.js';

/** Bound each chart independently. Do not walk source rows, execute a predicate or serialize user objects. */
export function describe(input: ChartDescriptionInput, options: DashboardContextOptions): ChartDescription {
  let partial = input.partial === true;
  const include = options.includeValues !== false;
  function limited<T>(list: readonly T[]): readonly T[] {
    if (list.length > 12) partial = true;
    return list.slice(0, 12);
  }
  function text(value: string): string {
    if (value.length <= 160) return value;
    partial = true;
    return value.slice(0, 159) + '…';
  }
  const words = (v: string | undefined) => v === undefined ? undefined : text(v);
  // Values can be point, range, cell, match or walk. Keep only plain scalar
  // cells and their bounded lists. Never invoke a cell's stringifier.
  function value(v: unknown, depth = 0): unknown {
    if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) return v;
    if (typeof v === 'string' && v.length <= 160) return v;
    if (depth < 2 && Array.isArray(v) && v.length <= 12) {
      const entries = v.map(item => value(item, depth + 1));
      return entries.includes(undefined) ? undefined : entries;
    }
    if (v && typeof v === 'object' && 'exclusive' in v && (typeof v.exclusive === 'string' && v.exclusive.length <= 160 ||
        typeof v.exclusive === 'number' && Number.isFinite(v.exclusive))) return { exclusive: v.exclusive };
    partial = true;
    return undefined;
  }
  const meta = Object.hasOwn(options.metadata ?? {}, input.viewId) ? options.metadata![input.viewId] : undefined;
  const channels: [string, ChartChannel][] = [];
  for (const [key, channel] of Object.entries(input.channels)) {
    if (!channel) continue;
    if (channels.length === 16) { partial = true; break; }
    const supplied = meta?.channels?.[key];
    const declared = channel.field && supplied?.field && supplied.field !== channel.field ? undefined : supplied;
    const field = channel.field ?? declared?.field;
    const column = input.fieldLabels?.find(c => c.field === field) ?? input.columns?.find(c => c.field === field);
    let domain = include && channel.domain ? limited(channel.domain) : undefined;
    if (domain?.some(n => typeof n === 'string' ? n.length > 160 : !Number.isFinite(n))) {
      domain = undefined;
      partial = true;
    }
    channels.push([text(key), {
      field: words(field), label: words(declared?.label ?? channel.label), unit: words(channel.unit ?? declared?.unit ?? column?.unit),
      scale: words(channel.scale), domain,
    }]);
  }
  const selections: ChartSelection[] = [];
  if (input.selection) for (const [source, clause] of input.selection.clauses) {
    if (selections.length === 8) { partial = true; break; }
    const effect = clause.narrowed ? 'not-applied' : source === input.selection.selfClauseId ? 'self' : clause.response ?? 'filter';
    let selected: unknown;
    if (include) {
      const raw = clause.value;
      if (clause.kind === 'match' && raw && typeof raw === 'object' && 'values' in raw) {
        selected = { values: value(raw.values), exclude: 'exclude' in raw && raw.exclude === true };
      } else if (clause.kind === 'neighbourhood' && raw && typeof raw === 'object' && 'ids' in raw) {
        selected = { ids: value(raw.ids) };
      } else selected = value(raw);
    }
    selections.push({
      source: text(source), effect, kind: clause.kind, field: text(clause.field), value: selected,
      fields: clause.fields && [text(clause.fields[0]), text(clause.fields[1])],
    });
  }
  const hovered = input.hover?.hovered;
  const hoveredKeys: string[] = [];
  if (include && options.hoverKeys && hovered) for (const key of hovered) {
    if (hoveredKeys.length === 12) { partial = true; break; }
    hoveredKeys.push(text(key));
  }
  const outlined = include && input.outline && value(input.outline.values);
  const outline = Array.isArray(outlined) ? { values: outlined, exclude: input.outline!.exclude } : undefined;
  const details = input.details && Object.fromEntries(Object.entries(input.details).filter(([, v]) => v !== undefined)
    .map(([key, v]) => [key, typeof v === 'string' ? text(v) : v]));
  return {
    viewId: text(input.viewId), kind: input.kind, title: words(meta?.title ?? input.title),
    channels: Object.fromEntries(channels), details, selections, resolve: input.selection?.resolve, outline,
    marks: input.unavailable ? undefined : input.marks, omitted: input.omitted, unavailable: !include && input.unavailable ? 'unavailable' : words(input.unavailable),
    actions: input.unavailable ? [] : input.actions && limited(input.actions).map(text),
    hovered: hovered?.size ?? 0, partlyHovered: input.hover?.partly?.size ?? 0, hoveredKeys: hoveredKeys.length ? hoveredKeys : undefined,
    ...(partial && { partial: true }),
  };
}
