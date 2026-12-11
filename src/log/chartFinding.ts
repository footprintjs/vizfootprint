import type { CommitRecord } from './log.js';

export const ANNOTATION_VIEW_PREFIX = 'annotation:';

export type FindingValue = string | number | boolean;
export type ChartFinding =
  | { readonly kind: 'marks'; readonly rowIds: readonly string[]; readonly label: string }
  | { readonly kind: 'marks'; readonly field: string; readonly value: FindingValue; readonly label: string }
  | { readonly kind: 'line'; readonly axis: 'x' | 'y'; readonly field: string; readonly at: string | number; readonly label: string }
  | { readonly kind: 'band'; readonly axis: 'x' | 'y'; readonly field: string; readonly from: string | number; readonly to: string | number; readonly label: string };
export type FindingAct = ChartFinding | { readonly kind: 'remove'; readonly id: string };
export type RecordedFinding = ChartFinding & { readonly id: string; readonly actor: 'agent'; readonly layerId?: string };

const text = (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Copy the one declared shape. A note remains a string throughout its lifetime. */
export function readFinding(input: unknown): FindingAct | undefined {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const r = input as Record<string, unknown>;
  const { kind } = r;
  if (kind === 'remove') return text(r.id) ? { kind, id: r.id } : undefined;
  const { label, field } = r;
  if (!text(label) || label.length > 160 || [...label].length > 80) return undefined;
  if (kind === 'marks') {
    if ('rowIds' in r) {
      const ids = r.rowIds;
      if ('field' in r || 'value' in r || !Array.isArray(ids) || !ids.length) return undefined;
      const copy = Array.from(ids);
      return copy.every(text) ? { kind, label, rowIds: [...new Set(copy)] } : undefined;
    }
    const { value } = r;
    if (text(field) && (typeof value === 'string' || typeof value === 'boolean' || finite(value))) return { kind, label, field, value };
    return undefined;
  }
  const { axis } = r;
  if (!text(field) || (axis !== 'x' && axis !== 'y')) return undefined;
  if (kind === 'line' && (finite(r.at) || text(r.at))) return { kind, label, field, axis, at: r.at };
  if (kind === 'band' && ((finite(r.from) && finite(r.to) && r.from <= r.to) || (text(r.from) && text(r.to)))) return { kind, label, field, axis, from: r.from, to: r.to };
  return undefined;
}

export function storedFinding(value: unknown): FindingAct | undefined {
  if (value === null || typeof value !== 'object' || !Object.hasOwn(value, 'chartFinding')) return undefined;
  return readFinding((value as { chartFinding: unknown }).chartFinding);
}

/** Records are on the one path being read, root first. A remove addresses one add on its own view. */
export function findingsByView(path: readonly CommitRecord[]): Map<string, RecordedFinding[]> {
  const views = new Map<string, Map<string, RecordedFinding>>();
  for (const r of path) {
    if (r.viewId !== ANNOTATION_VIEW_PREFIX + r.cause.requestedBy) continue;
    const finding = storedFinding(r.value);
    if (!finding) continue;
    if (finding.kind === 'remove') {
      views.get(r.field)?.delete(finding.id);
    } else if (r.cause.requestedBy === 'agent') {
      let acts = views.get(r.field);
      if (!acts) views.set(r.field, acts = new Map());
      acts.set(r.id, { ...finding, id: r.id, actor: r.cause.requestedBy });
    }
  }
  const result = new Map<string, RecordedFinding[]>();
  for (const [view, byId] of views) if (byId.size) result.set(view, [...byId.values()]);
  return result;
}
