import { readDetails } from './details.js';
import type { ChartChannel, ChartDescription, ChartDescriptionInput, ChartSelection, DashboardContextOptions } from './types.js';

// Never read a getter, inherit a value, or use the host array's species or methods.
function data(object: object, key: PropertyKey): unknown {
  return Object.getOwnPropertyDescriptor(object, key)?.value;
}

function axisValue(item: unknown): item is string | number {
  return typeof item === 'string' ? item.length <= 160 : typeof item === 'number' && Number.isFinite(item);
}

function cell(item: unknown, depth = 0): unknown {
  if (item === null || typeof item === 'boolean' || axisValue(item)) return item;
  if (typeof item !== 'object') return undefined;
  if (Array.isArray(item)) {
    const n = data(item, 'length') as number;
    if (depth >= 2 || n > 12) return undefined;
    const copy = [];
    for (let i = 0; i < n; i++) {
      const entry = cell(data(item, i), depth + 1);
      if (entry === undefined) return undefined;
      copy.push(entry);
    }
    return copy;
  }
  const exclusive = data(item, 'exclusive');
  return axisValue(exclusive) ? { exclusive } : undefined;
}

function match(input: object) {
  const values = cell(data(input, 'values'));
  const exclude = 'exclude' in input ? data(input, 'exclude') : false;
  if (Array.isArray(values) && typeof exclude === 'boolean') return { values, exclude };
}

function selectionValue(raw: unknown, kind: string) {
  if (raw && typeof raw === 'object') {
    if (kind === 'match') return match(raw);
    if (kind === 'neighbourhood') {
      const ids = cell(data(raw, 'ids'));
      return Array.isArray(ids) ? { ids } : undefined;
    }
  }
  return cell(raw);
}

/** Bound each chart independently. Do not walk source rows, execute a predicate or serialize user objects. */
export function describe(input: ChartDescriptionInput, options: DashboardContextOptions, viewId = input.viewId): ChartDescription {
  return projectDescription(input, options, viewId, 'native');
}

/** Use the mounted address directly. Spreading a host object could evaluate a details getter. */
export function projectDescription(
  input: Omit<ChartDescriptionInput, 'viewId'>, options: DashboardContextOptions, viewId: string,
  source: 'native' | 'external',
): ChartDescription {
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
  function capture<T>(read: () => T | undefined): T | undefined {
    try {
      const result = read();
      if (result !== undefined) return result;
    } catch {
      // A revoked object cannot supply a value. Other chart facts still stand.
    }
    partial = true;
    return undefined;
  }
  const meta = Object.hasOwn(options.metadata ?? {}, viewId) ? options.metadata![viewId] : undefined;
  const channels: [string, ChartChannel][] = [];
  for (const [key, channel] of Object.entries(input.channels)) {
    if (!channel) continue;
    if (channels.length === 16) { partial = true; break; }
    const supplied = meta?.channels?.[key];
    const declared = channel.field && supplied?.field && supplied.field !== channel.field ? undefined : supplied;
    const field = channel.field ?? declared?.field;
    const column = input.fieldLabels?.find(c => c.field === field) ?? input.columns?.find(c => c.field === field);
    const domain = include && channel.domain ? capture(() => {
      const source = channel.domain!;
      const n = source.length;
      if (n > 12) partial = true;
      const copy = [];
      for (let i = 0; i < Math.min(n, 12); i++) {
        const entry = data(source, i);
        if (!axisValue(entry)) return undefined;
        copy.push(entry);
      }
      return copy;
    }) : undefined;
    channels.push([text(key), {
      field: words(field), label: words(declared?.label ?? channel.label),
      unit: source === 'native' && key === 'y' && input.unitlessY ? undefined : words(channel.unit ?? declared?.unit ?? column?.unit),
      scale: words(channel.scale), domain,
    }]);
  }
  const selections: ChartSelection[] = [];
  if (input.selection) for (const [source, clause] of input.selection.clauses) {
    if (selections.length === 8) { partial = true; break; }
    const effect = clause.narrowed ? 'not-applied' : source === input.selection.selfClauseId ? 'self' : clause.response ?? 'filter';
    const selected = include ? capture(() => selectionValue(data(clause, 'value'), clause.kind)) : undefined;
    selections.push({
      source: text(source), effect, kind: clause.kind, field: text(clause.field), value: selected,
      fields: clause.fields && [text(clause.fields[0]), text(clause.fields[1])],
    });
  }
  const hover = options.includeHover === false ? undefined : input.hover;
  const hovered = hover?.hovered;
  const hoveredKeys: string[] = [];
  if (include && options.hoverKeys && hovered) for (const key of hovered) {
    if (hoveredKeys.length === 12) { partial = true; break; }
    hoveredKeys.push(text(key));
  }
  const outline = include && input.outline ? capture(() => match(input.outline!)) : undefined;
  // A host adapter can attach arbitrary data even to a familiar chart kind.
  const details = !include && source === 'external' ? undefined :
    readDetails(input, include, text, () => { partial = true; });
  return {
    // The registry omits an overlong address. Shortening it could identify another view.
    viewId, kind: input.kind, title: words(meta?.title ?? input.title),
    channels: Object.fromEntries(channels), details, selections, resolve: input.selection?.resolve, outline,
    marks: input.unavailable ? undefined : input.marks, omitted: input.omitted, unavailable: !include && input.unavailable ? 'unavailable' : words(input.unavailable),
    actions: input.unavailable ? [] : input.actions && limited(input.actions).map(text),
    ...(options.includeHover !== false && {
      hovered: hovered?.size ?? 0, partlyHovered: hover?.partly?.size ?? 0, hoveredKeys: hoveredKeys.length ? hoveredKeys : undefined,
    }),
    ...(partial && { partial: true }),
  };
}
