import type { Overview } from 'vizfootprint/session';
import { layerAddress } from 'vizfootprint/def';
import type { SessionViewState } from '../model/state.js';
import type { ViewView, ViewEncoding } from '../model/charts.js';
import { parseLayout, type LayoutPreset } from '../model/layout.js';
import type { NotebookReader } from '../notebook.js';
import { notJudgedOf } from '../notJudged.js';
import type { SessionLike, RawPollState } from '../session/sources.js';
import { finalize } from './finalize.js';
import { mapViews } from './charts.js';
import { mapTables, mapJournal, mapColumns } from './tables.js';
import { isRecord } from './record.js';
import { mapNotes, mapDashboard } from './prose.js';
import { mapRules, mapEncodingMap, mapPolicy } from './encodings.js';
import { mapLinks } from './links.js';
import { mapCommits } from './commits.js';
import { mapSources, mapResources } from './versions.js';
import { mapCleared, mapSelections, mapSaved } from './selections.js';
import { mapReadiness, mapLedgerBase, mapGaps } from './analysis.js';
import { mapPaths, withArchived } from './paths.js';
import { mapCharts } from './layout.js';

/**
 * ADDRESS → channel→field, derived from the views when no top-level record
 * rides. A view under its id, and each of its LAYERS under `viewId~layerId`
 * with the map that layer declares — the same keys the library's own fold
 * uses, so a host on a thin wire reads a layer's axes exactly where a host on
 * a full one does.
 */
function encodingsFromViews(views: readonly ViewView[]): Record<string, ViewEncoding> {
  const out: Record<string, ViewEncoding> = {};
  for (const v of views) {
    if (Object.keys(v.encoding).length > 0) out[v.viewId] = v.encoding;
    for (const layer of v.layers ?? []) {
      if (layer.initial !== undefined && Object.keys(layer.initial).length > 0) out[layerAddress(v.viewId, layer.layerId)] = layer.initial;
    }
  }
  return out;
}

/** Map a live session's async projection into `SessionViewState`. */
export async function mapSession(session: SessionLike, defaultLayout: LayoutPreset | undefined, notebook: NotebookReader): Promise<{ state: SessionViewState; asOf: string }> {
  const overview: Overview = await Promise.resolve(session.overview());
  const rawCommits = mapCommits(session.commits('anywhere'));
  const views = mapViews(overview.views, (overview as { relations?: unknown }).relations);
  const state = finalize({
    notebook,
    defaultTable: overview.defaultTable,
    rawCommits,
    views,
    ...(overview.dashboard !== undefined ? { dashboard: mapDashboard(overview.dashboard) } : {}),
    ...(overview.notes !== undefined ? { notes: mapNotes(overview.notes) } : {}),
    ...(isRecord(overview.filters) ? { filters: overview.filters } : {}),
    ...(overview.tables !== undefined ? { tables: mapTables(overview.tables) } : {}),
    ...(overview.journal !== undefined ? { journal: mapJournal(overview.journal) } : {}),
    ...(typeof overview.journalTotal === 'number' ? { journalTotal: overview.journalTotal } : {}),
    encodings: overview.encodings ?? encodingsFromViews(views),
    columns: mapColumns(overview.columns),
    selections: mapSelections(overview.activeSelections),
    cleared: mapCleared(overview.clearedSelections),
    sources: mapSources(overview.sources),
    resources: mapResources(overview.resources),
    links: mapLinks((overview as { links?: unknown }).links),
    rules: mapRules((overview as { rules?: unknown }).rules),
    effectiveEncodings: mapEncodingMap((overview as { effectiveEncodings?: unknown }).effectiveEncodings),
    encodingPolicy: mapPolicy((overview as { encodingPolicy?: unknown }).encodingPolicy),
    branches: session.branches().map((b) => ({ tip: b.tip, length: b.length, actor: b.actor, active: b.active })),
    // TL-1: the overview's `paths` carries the VISIBLE rows; the archived ones
    // come from the session's own full listing (whats_here only reports their
    // COUNT, deliberately — a hidden path is hidden until asked for).
    paths: withArchived(mapPaths(overview.paths), session.paths({ includeArchived: true })),
    // `bookmarkViews()` IS the wire's view of the bookmarks (src/session/README.md) — Law 1: project it, never re-project it field by field
    bookmarks: session.bookmarkViews(),
    saved: mapSaved(overview.saved),
    cursor: overview.time.cursor,
    head: overview.time.head,
    viewingPast: overview.time.viewingPast,
    ...notJudgedOf(overview.time.notJudged),
    cursorTests: overview.time.cursorTests,
    ledgerBase: mapLedgerBase(overview.fdr),
    gaps: mapGaps(session.gaps()),
    readiness: mapReadiness(overview.analyses),
    charts: mapCharts(session.charts?.()),
    // LY-1: a pre-layout session (no `layouts` on its overview yet — duck-typed
    // sources) parses to the default flow arrangement, hence the `?.`.
    layout: parseLayout(overview.layouts?.['dashboard'], defaultLayout),
    ...(overview.layouts !== undefined ? { layouts: overview.layouts } : {}),
  });
  return { state, asOf: overview.asOf };
}

/** Map a raw `/api/state` payload into `SessionViewState`. */
export function mapPollState(raw: RawPollState, defaultLayout?: LayoutPreset): SessionViewState {
  return pollState(raw, defaultLayout);
}

/** `mapPollState`, reading the notebook through a view's remembered reader when it has one. */
export function pollState(raw: RawPollState, defaultLayout?: LayoutPreset, notebook?: NotebookReader): SessionViewState {
  const rawCommits = mapCommits(raw.records);
  const views = mapViews(raw.views, raw.relations);
  return finalize({
    ...(notebook !== undefined ? { notebook } : {}),
    defaultTable: raw.defaultTable ?? 'data',
    rawCommits,
    views,
    ...(raw.dashboard !== undefined ? { dashboard: mapDashboard(raw.dashboard) } : {}),
    ...(raw.notes !== undefined ? { notes: mapNotes(raw.notes) } : {}),
    ...(isRecord(raw.filters) ? { filters: raw.filters } : {}),
    ...(raw.tables !== undefined ? { tables: mapTables(raw.tables) } : {}),
    ...(raw.journal !== undefined ? { journal: mapJournal(raw.journal) } : {}),
    ...(typeof raw.journalTotal === 'number' ? { journalTotal: raw.journalTotal } : {}),
    encodings: raw.encodings ?? encodingsFromViews(views),
    columns: mapColumns(raw.columns),
    selections: mapSelections(raw.activeSelections),
    cleared: mapCleared(raw.clearedSelections),
    sources: mapSources(raw.sources),
    resources: mapResources(raw.resources),
    links: mapLinks(raw.links),
    rules: mapRules(raw.rules),
    effectiveEncodings: mapEncodingMap(raw.effectiveEncodings),
    encodingPolicy: mapPolicy(raw.encodingPolicy),
    branches: (raw.branches ?? []).map((b) => ({ tip: b.tip, length: b.length, actor: b.actor, active: b.active })),
    paths: mapPaths(raw.paths),
    // the CREATION stamp travels: `by` and `madeAt` are what `restoreBookmarks` needs, and a
    // consumer that had to stamp them itself would be inventing a provenance the store already held
    bookmarks: (raw.bookmarks ?? []).map((c) => ({ ...(c.id !== undefined ? { id: c.id } : {}), label: c.label, commitId: c.commitId, ...(c.at !== undefined ? { at: c.at } : {}), ts: c.ts, by: c.by, madeAt: c.madeAt })),
    saved: mapSaved(raw.saved),
    cursor: raw.cursor ?? null,
    head: raw.head ?? null,
    viewingPast: raw.viewingPast ?? false,
    ...notJudgedOf(raw.notJudged),
    cursorTests: raw.cursorTests ?? 0,
    ledgerBase: mapLedgerBase(raw.fdr),
    gaps: mapGaps(raw.gaps),
    readiness: mapReadiness(raw.analyses),
    charts: mapCharts(raw.charts),
    layout: parseLayout(raw.layouts?.['dashboard'], defaultLayout),
    ...(raw.layouts !== undefined ? { layouts: raw.layouts } : {}),
    mode: raw.mode,
  });
}
