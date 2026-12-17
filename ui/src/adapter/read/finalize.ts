import { familyOf } from 'vizfootprint/branches';
import { movedSince, resourcesMovedSince } from '../commitVersions.js';
import type { ClearedSelectionView, SavedSelectionView } from '../model/saved.js';
import type { LinkGraphView } from '../model/links.js';
import { HONESTY_LINE, type SessionViewState } from '../model/state.js';
import type { CommitView } from '../model/commits.js';
import type { ViewView, ColumnView, ViewEncoding, RuleLineView } from '../model/charts.js';
import type { SelectionView, NotJudgedView } from '../model/selections.js';
import type { BranchView, PathsView, BookmarkView } from '../model/paths.js';
import type { LedgerView, GapView, ReadinessView } from '../model/analysis.js';
import type { ChartCellView, LayoutView } from '../model/layout.js';
import type { SourceInfoView, ResourceInfoView, TableView, RefreshRecordView } from '../model/tables.js';
import type { DashboardWordsView, NoteView } from '../model/prose.js';
import { citedNamesOf, nameCitedTargets } from '../proseRefs.js';
import { notebookOf, type NotebookReader } from '../notebook.js';
import { activePath, pathToRoot } from '../stepNav.js';
import { type RawCommit, commitLabel } from './commits.js';

interface StatePieces {
  defaultTable: string;
  /** How the notebook is read: a view's remembered reader (folded once per log change), else afresh. */
  notebook?: NotebookReader;
  rawCommits: RawCommit[];
  views: ViewView[];
  encodings: Record<string, ViewEncoding>;
  columns: Record<string, readonly ColumnView[]>;
  selections: SelectionView[];
  cleared: readonly ClearedSelectionView[];
  sources?: Readonly<Record<string, SourceInfoView>>;
  resources?: Readonly<Record<string, ResourceInfoView>>;
  dashboard?: DashboardWordsView;
  notes?: readonly NoteView[];
  filters?: Readonly<Record<string, unknown>>;
  tables?: readonly TableView[];
  journal?: readonly RefreshRecordView[];
  journalTotal?: number;
  branches: BranchView[];
  paths: PathsView;
  bookmarks: readonly BookmarkView[];
  saved: readonly SavedSelectionView[];
  cursor: string | null;
  head: string | null;
  viewingPast: boolean;
  notJudged?: readonly NotJudgedView[];
  notJudgedReports?: SessionViewState['notJudgedReports'];
  cursorTests: number;
  ledgerBase: Omit<LedgerView, 'cursorTests' | 'honesty'>;
  gaps: GapView[];
  readiness: ReadinessView[];
  charts: ChartCellView[];
  layout: LayoutView;
  layouts?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  mode?: string;
  readonly links?: LinkGraphView;
  /** The encoding plane's rules as sentences + policy, when the wire carries them. */
  rules?: readonly RuleLineView[];
  encodingPolicy?: SessionViewState['encodingPolicy'];
  effectiveEncodings?: Record<string, ViewEncoding>;
}

/** Turn extracted pieces into the finalized, derivation-stamped state. */
export function finalize(p: StatePieces): SessionViewState {
  const active = activePath(p.rawCommits, p.head);
  const commits: CommitView[] = p.rawCommits.map((c) => ({
    ...movedSince(c.data, p.sources, p.tables),
    ...resourcesMovedSince(c.resources, p.resources),
    id: c.id,
    parent: c.parent,
    viewId: c.viewId,
    kind: c.kind,
    field: c.field,
    value: c.value,
    fields: c.fields,
    ...(c.clears !== undefined ? { clears: c.clears } : {}),
    actor: c.actor,
    intent: c.intent,
    correlationId: c.correlationId,
    replayedFrom: c.replayedFrom,
    revertOf: c.revertOf,
    ...(c.data !== undefined ? { data: c.data } : {}),
    ...(c.resources !== undefined ? { resources: c.resources } : {}),
    conflicts: c.conflicts,
    label: commitLabel(c),
    family: familyOf({ viewId: c.viewId }),
    onBranch: active.has(c.id),
    isCursor: c.id === p.cursor,
    isHead: c.id === p.head,
  }));
  const activePathIds = pathToRoot(p.rawCommits, p.head).map((r) => r.id);
  // a cited bookmark or saved selection is named as this same read holds it (`./proseRefs.ts` · `nameCitedTargets`)
  const names = citedNamesOf(p.bookmarks, p.saved);
  const views = p.views.map((v) => (v.prose === undefined ? v : { ...v, prose: nameCitedTargets(v.prose, names) }));
  const dashboard = p.dashboard === undefined ? undefined : { ...p.dashboard, prose: nameCitedTargets(p.dashboard.prose, names) };
  const notes = p.notes?.map((n) => ({ ...n, prose: nameCitedTargets(n.prose, names) }));
  // every note on the head's lineage, whatever step is in view — the library's fold of the log (`./notebook.ts`)
  const notebook = (p.notebook ?? notebookOf)(p.rawCommits, p.head, p.cursor).map((n) => ({ ...n, words: nameCitedTargets(n.words, names) }));
  const ledger: LedgerView = { ...p.ledgerBase, cursorTests: p.cursorTests, honesty: HONESTY_LINE };
  return {
    defaultTable: p.defaultTable,
    ...(p.links !== undefined ? { links: p.links } : {}),
    ...(p.rules !== undefined ? { rules: p.rules } : {}),
    ...(p.effectiveEncodings !== undefined ? { effectiveEncodings: p.effectiveEncodings } : {}),
    ...(p.encodingPolicy !== undefined ? { encodingPolicy: p.encodingPolicy } : {}),
    views,
    encodings: p.encodings,
    columns: p.columns,
    selections: p.selections,
    cleared: p.cleared,
    ...(p.sources !== undefined ? { sources: p.sources } : {}),
    ...(p.resources !== undefined ? { resources: p.resources } : {}),
    ...(dashboard !== undefined ? { dashboard } : {}),
    ...(notes !== undefined ? { notes } : {}),
    notebook,
    ...(p.filters !== undefined ? { filters: p.filters } : {}),
    ...(p.tables !== undefined ? { tables: p.tables } : {}),
    ...(p.journal !== undefined ? { journal: p.journal } : {}),
    ...(p.journalTotal !== undefined ? { journalTotal: p.journalTotal } : {}),
    commits,
    saved: p.saved,
    branches: p.branches,
    paths: p.paths,
    bookmarks: p.bookmarks,
    cursor: p.cursor,
    head: p.head,
    activePathIds,
    viewingPast: p.viewingPast,
    ...(p.notJudged !== undefined ? { notJudged: p.notJudged } : {}),
    ...(p.notJudgedReports !== undefined && { notJudgedReports: p.notJudgedReports }),
    ledger,
    gaps: p.gaps,
    readiness: p.readiness,
    charts: p.charts,
    layout: p.layout,
    // every scope, not only the dashboard's: a sheet's arrangement is one of them
    ...(p.layouts !== undefined ? { layouts: p.layouts } : {}),
    mode: p.mode,
  };
}
