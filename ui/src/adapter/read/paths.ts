import { emptyPaths, type PathView, type PathsView } from '../model/paths.js';
import type { RawPath, RawPollPaths } from '../session/sources.js';

/**
 * Normalize the named-paths slice — `overview().paths` live, or the identical
 * `/api/state` JSON. Defensive: a source that predates BR-1 simply has no
 * paths, and the UI renders the honest empty surface instead of crashing.
 */
function mapPath(p: RawPath): PathView {
  return {
    name: p.name,
    tip: p.tip,
    steps: p.steps,
    lastTs: p.lastTs,
    active: p.active,
    ...(p.archived === true ? { archived: true as const } : {}),
  };
}

export function mapPaths(raw: RawPollPaths | undefined): PathsView {
  if (!raw) return emptyPaths();
  return {
    current: raw.current ?? null,
    detachedAt: raw.detachedAt ?? null,
    list: (raw.list ?? []).map(mapPath),
    archivedList: archivedRows(raw.archivedList),
    events: [...(raw.events ?? [])],
  };
}

/**
 * TL-1 — keep ONLY the rows a source flagged `archived`. Both sources hand over
 * a FULL listing (visible rows included), so this filter is what makes hidden
 * actually hidden by default.
 */
function archivedRows(rows: readonly RawPath[] | undefined): PathView[] {
  return (rows ?? []).filter((p) => p.archived === true).map(mapPath);
}

/** Attach the archived rows to an already-mapped paths surface (the session source). */
export function withArchived(paths: PathsView, rows: readonly RawPath[]): PathsView {
  return { ...paths, archivedList: archivedRows(rows) };
}
