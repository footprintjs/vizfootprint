/**
 * WHERE EVERY REGISTRY MEMBER BELONGS. Each name `registries.ts` reads out of the code is in
 * exactly one of three places here: under the row (or rows) of the table that measure it, in
 * `NOT_ACTS` with the reason it is not a gesture or an act, or in `NOT_MEASURED` with the reason
 * and the smallest change that would measure it. `loopTable.test.tsx` fails when the code has a
 * name this file does not, and when this file has a name the code lost.
 *
 * Every member is named in full. There is no wildcard: a name that stood for "every member
 * starting with this" would take in a value added to the code later without anyone placing it.
 */

const charts = (prop: string): string[] => ['VizBar', 'VizBoxPlot', 'VizHeatmap', 'VizHistogram', 'VizLine', 'VizScatter'].map((chart) => `prop.${chart}Props.${prop}`);

/** Row id → the registry members that row measures. */
export const DOORS: Readonly<Record<string, readonly string[]>> = {
  'select': [
    // The year control commits a normal point through useViewInteractions.select.
    'prop.DataTimeProps.onCommit',
    'store.emit', 'callback.emit', 'emission.point', 'act.select', 'viz.dispatch.verb.select', 'viz.dispatch.kind.point', 'session.dispatch', 'tool.viz.dispatch',
    ...charts('onEmit'), 'prop.VizMapProps.onEmit', 'prop.VizTableProps.onEmit', 'prop.ColumnFilterProps.onEmit', 'prop.SheetProps.onSelect', 'prop.SheetRowProps.onPick', 'prop.HorizontalBrushOptions.onTap', 'prop.HorizontalBrushOptions.onMarkTap',
    // a bar's press (plain or grouped, `ui/src/charts/barMarks.tsx`) and an overlaid histogram column's key press
    'prop.BarHitProps.onPress', 'prop.BarButtonProps.onPress', 'prop.GroupedBandProps.onPress', 'prop.OverlaidBinsProps.onPress',
  ],
  'table-sort': ['callback.onArrange', 'prop.VizTableProps.onSortChange'],
  // the view's sort as the session's own act (`navigate` with `sort`), from a host's store or the agent's tool
  'view-sort': ['store.setSort', 'viz.dispatch.sort.dir.desc', 'viz.dispatch.sort.absent.last'],
  // a press on a bar starts the drag-run a release over another bar lands as a match
  'select-many': ['emission.match', 'viz.dispatch.kind.match', 'prop.BarHitProps.onPointerDown', 'prop.BarButtonProps.onPointerDown', 'prop.GroupedBandProps.onPointerDown'],
  'exclude': ['store.setPolarity', 'prop.SelectionChipsProps.onSetPolarity'],
  'brush': [
    'emission.interval', 'act.filter', 'viz.dispatch.verb.filter', 'viz.dispatch.kind.interval', 'prop.HorizontalBrushOptions.onEmit',
    // the one brush under the public horizontal one and the scatter's (one axis, or both as a box)
    'prop.PlaneOptions.onEmit',
    'prop.BrushHandlers.onPointerDown', 'prop.BrushHandlers.onPointerMove', 'prop.BrushHandlers.onPointerUp', 'prop.BrushHandlers.onPointerCancel', 'prop.BrushHandlers.onContextMenu',
  ],
  'select-cell': ['emission.cell', 'viz.dispatch.kind.cell'],
  'select-neighbourhood': ['emission.neighbourhood', 'prop.VizNetworkProps.onEmit'],
  'clear': ['store.clear', 'act.clear', 'prop.SelectionChipsProps.onClear', 'prop.ColumnFilterProps.onClear', 'prop.CockpitChart.onClear'],
  'clear-all': ['store.clearAll', 'prop.SelectionChipsProps.onClearAll'],
  // the chart's own door to its window (the reset records `{}`), which the renderer wires to `callback.navigate`
  'zoom-pan': ['callback.navigate', 'prop.VizLineProps.onWindow', 'prop.VizScatterProps.onWindow', 'prop.WindowKeysProps.onKeyDown', 'prop.WindowNoteProps.onReset'],
  'zoom-pan-host': ['store.navigate', 'viz.dispatch.verb.navigate'],
  'hover': ['callback.hover'],
  'export-rows': ['prop.ExportRowsProps.onDeliver'],
  'sheet-sort': ['store.setSheetSort', 'act.navigate', 'prop.SheetProps.onSort', 'prop.HeaderCellProps.onToggle'],
  'sheet-arrange': ['store.setSheetArrangement', 'prop.SheetProps.onArrange'],
  'layout': ['store.setLayout', 'store.setLayoutNote', 'prop.VizCockpitProps.onLayoutChange'],
  'linked-filter': ['viz.dispatch.response.filter'],
  'linked-highlight': ['viz.dispatch.response.highlight'],
  'linked-navigate': ['viz.dispatch.response.navigate'],
  'linked-mirror': ['viz.dispatch.response.mirror'],
  'linked-none': ['viz.dispatch.response.none'],
  'linked-follow': ['viz.dispatch.kind.encoding', 'viz.dispatch.response.follow'],
  'reencode': [
    'store.reencode', 'act.reencode', 'viz.dispatch.verb.reencode', 'callback.reencodeRequest',
    ...charts('onReencode'), ...charts('onReencodeRequest'), 'prop.EncodingPickerProps.onReencode', 'prop.ChartEditorProps.onReencode',
  ],
  'reencode-several': ['store.reencodeSet'],
  'link-edit': ['store.link', 'act.link', 'viz.dispatch.verb.link', 'prop.LinkMatrixProps.onChange', 'prop.ChartEditorProps.onLink'],
  'describe': [
    'store.describe', 'act.describe', 'viz.dispatch.verb.describe', 'prop.ChartEditorProps.onDescribe', 'prop.SlotField.onDescribe',
    'viz.dispatch.slot.title', 'viz.dispatch.slot.caption', 'viz.dispatch.slot.altShort', 'viz.dispatch.slot.altLong', 'viz.dispatch.slot.howToRead',
  ],
  'propose-words': ['store.propose'],
  'accept-proposal': ['store.acceptProposal', 'prop.ChartEditorProps.onAccept', 'prop.ProposalRow.onAccept'],
  'decline-proposal': ['store.declineProposal', 'prop.ChartEditorProps.onDecline', 'prop.ProposalRow.onDecline'],
  'note': ['prop.NoteCellProps.onDescribe'],
  'phrase-seek': ['prop.NoteCellProps.onSeek', 'prop.ProseTextProps.onSeek', 'prop.PhraseLinkProps.onSeek'],
  'point-phrase': ['prop.NoteCellProps.onPoint', 'prop.ProseTextProps.onPoint'],
  'check-number': ['prop.NumberChecksProps.onToggle'],
  'annotate': ['act.annotate', 'viz.dispatch.verb.annotate'],
  'analyze': ['store.analyze', 'act.analyze', 'viz.dispatch.verb.analyze', 'session.declareAnalysis', 'tool.viz.declare_analysis', 'prop.ReadinessPanelProps.onAnalyze'],
  'add-column': ['store.addColumn', 'prop.AddColumnProps.onAdd'],
  'add-aggregate': ['store.addAggregate', 'prop.AddAggregateProps.onAdd'],
  'propose-chart': ['session.proposeChart', 'tool.viz.propose_chart', 'act.commit'],
  'go-back': [
    'store.seek', 'session.seek', 'act.seek', 'act.fork', 'tool.viz.fork',
    'prop.CommitLogProps.onSeek', 'prop.BranchMapProps.onSeek', 'prop.TimeTravelBarProps.onSeek', 'prop.TimeRailProps.onSeek',
    'prop.NoteCellProps.onBookmark', 'prop.ProseTextProps.onBookmark', 'prop.PhraseLinkProps.onBookmark',
  ],
  'step-back': ['store.stepBack', 'viz.dispatch.verb.fork', 'prop.TimeTravelBarProps.onStepBack'],
  'go-forward': ['store.stepForward', 'prop.TimeTravelBarProps.onStepForward'],
  'return-to-now': ['store.returnToNow', 'prop.TimeTravelBarProps.onReturnToNow'],
  'undo': ['store.undo', 'session.undo', 'prop.BranchMapProps.onUndo'],
  'bring-over': ['store.bringOver', 'session.bringOver', 'prop.BranchMapProps.onBringOver'],
  // The native reply-bearing method performs the same gesture (bookmark.test.tsx).
  'bookmark': ['store.bookmark', 'store.tryBookmark', 'session.bookmark', 'act.bookmark', 'tool.viz.bookmark', 'prop.BookmarkModalProps.onSave', 'prop.TimeTravelBarProps.onNameBookmark'],
  'bookmark-rename': ['session.renameBookmark'],
  'bookmark-describe': ['session.describeBookmark'],
  'bookmark-forget': ['session.forgetBookmark'],
  'new-path': ['store.newPathAt', 'session.newPathAt', 'act.new-path', 'viz.paths.action.new', 'tool.viz.paths', 'prop.PathsModalProps.onNewPath', 'prop.BranchMapProps.onNewPath'],
  'switch-path': ['store.switchPath', 'session.switchPath', 'act.switch-path', 'viz.paths.action.switch', 'prop.PathsModalProps.onSwitch'],
  'rename-path': ['store.renamePath', 'session.renamePath', 'act.rename-path', 'viz.paths.action.rename', 'prop.PathsModalProps.onRename'],
  'archive-path': ['store.archivePath', 'session.archivePath', 'act.archive', 'viz.paths.action.archive', 'prop.PathsModalProps.onArchive'],
  'restore-path': ['store.restorePath', 'session.restorePath', 'act.restore', 'viz.paths.action.restore', 'prop.PathsModalProps.onRestore'],
  'discard': ['store.discardFromHere', 'session.discardFromHere', 'act.discard', 'viz.paths.action.discard', 'prop.DiscardModalProps.onConfirm', 'prop.BranchMapProps.onDiscardFrom'],
  'adopt-path': ['store.adoptPath', 'session.adoptPath', 'viz.paths.action.adopt', 'prop.BranchMapProps.onAdoptPath'],
  'save-selection': ['store.saveSelection', 'session.saveSelection', 'prop.SelectionChipsProps.onSave'],
  'rename-saved': ['store.renameSaved', 'session.renameSaved'],
  'apply-saved': ['store.applySaved', 'session.applySaved', 'prop.SavedSelectionsProps.onApply', 'prop.NoteCellProps.onSaved', 'prop.ProseTextProps.onSaved', 'prop.PhraseLinkProps.onSaved'],
  'forget-saved': ['session.forgetSaved'],
};

export interface Aside {
  readonly why: string;
  readonly members: readonly string[];
}

/** Members that are not a gesture and not an act, each group with its reason. */
export const NOT_ACTS: readonly Aside[] = [
  {
    why: 'A hit reports which point or interval the person inspected. Selecting a point uses the separate onSelect callback',
    members: ['prop.XYPlotProps.onHit'],
  },
  {
    why: 'moving the map sketch updates a draft. The selection stays unchanged until the person chooses Apply filter and the host accepts the request',
    members: ['prop.SketchProps.onChange'],
  },
  {
    why: 'the slider reports a temporary period as the thumb moves, with no change to the session until confirmation',
    members: ['prop.DataTimeProps.onPreview'],
  },
  {
    why: 'a listener observes changes after an act. Subscribing leaves the session and its history unchanged',
    members: ['session.onSessionChange'],
  },
  {
    why: 'a read: it answers and changes nothing',
    members: [
      'store.getState', 'store.subscribe', 'store.refresh', 'store.compare', 'store.dispose',
      'session.log', 'session.id', 'session.revision', 'session.defaultTable', 'session.defaultActor', 'session.head', 'session.cursor', 'session.branches', 'session.paths',
      'session.compare', 'session.charts', 'session.hasAnalysis', 'session.analysisDeclaredBy', 'session.analysisIds', 'session.why', 'session.commits', 'session.gaps', 'session.gapLedger', 'session.ledger',
      'session.bookmarkViews', 'session.selectedRows', 'session.clausesFor', 'session.viewQuery', 'session.findInView', 'session.tablesAt', 'session.saved', 'session.savedRows', 'session.rowsAt', 'session.bookmarks',
      'session.viewEncodings', 'session.overview', 'session.countMark', 'session.countRows',
      'tool.viz.whats_here', 'tool.viz.why', 'tool.viz.compare', 'tool.viz.selection_changes', 'tool.viz.recent_acts',
      'viz.paths.action.list', 'viz.selection_changes.mode.changes', 'viz.selection_changes.mode.rebaseline',
      'prop.CompareModalProps.onCompare', 'prop.BranchMapProps.onCompare',
    ],
  },
  {
    why: "a host's set-up, made before anybody acts: restoring what was stored, declaring an analysis in code, telling the session a chart is on the screen",
    members: ['session.replay', 'session.restoreSaved', 'session.restoreBookmarks', 'session.registerAnalysis', 'session.mountView'],
  },
  {
    why: 'it opens, closes or folds a surface of the screen and touches neither the data, a selection, a chart nor the record',
    members: [
      'prop.AdoptToastProps.onDismiss', 'prop.BranchPillProps.onClick', 'prop.CompareModalProps.onClose', 'prop.DiscardModalProps.onClose', 'prop.ForkToastProps.onOpenPaths',
      'prop.PathsModalProps.onClose', 'prop.EncodingPickerProps.onClose', 'prop.EditorDrawerProps.onClose', 'prop.CockpitChart.onEdit', 'prop.CockpitMenuItem.onSelect',
      'prop.CockpitAside.onClose', 'prop.VizModalProps.onClose', 'prop.VizPanelProps.onToggle', 'prop.AxisLabelProps.onOpen', 'prop.HeaderCellProps.onMenu',
      'prop.BookmarkModalProps.onClose', 'prop.MenuItem.onPick',
    ],
  },
  {
    why: 'a mode of the screen the host keeps (presenting or not, read-only, a slide show and its place): the session moves only through the going back the host makes for it, which is the row go-back',
    members: [
      'prop.TimeTravelBarProps.onPresent', 'prop.TimeTravelBarProps.onStopPresenting',
      'prop.StorySlidesProps.onIndexChange',
      'prop.CockpitSlideshow.onPrev', 'prop.CockpitSlideshow.onNext', 'prop.CockpitSlideshow.onExit',
    ],
  },
  {
    why: 'nothing was landed: a new note cancelled before its first save, and a cell edit the sheet refuses',
    members: ['prop.NoteCellProps.onDiscard', 'prop.SheetRowProps.onRefuseEdit'],
  },
  {
    why: 'what the journal writes when an act is refused: a refusal is the absence of the act, and no row is about failing. A person\'s no on an agent\'s act is written with the same kind, and the row `decline-agent-act` measures it',
    members: ['act.refused'],
  },
];

/** Acts the table does not measure yet: the reason, and the smallest change that would measure each. */
export const NOT_MEASURED: readonly Aside[] = [
  {
    why: 'Composed marks request a record key or a clear. To measure a session change, bind the key to a fixture field and dispatch the accepted selection',
    members: ['prop.LayerProps.onSelect'],
  },
  {
    why: 'A dense plot reports record IDs and a snapshot version. To measure a session change, validate the version in a live fixture and dispatch a match on the accepted IDs',
    members: ['prop.VizDenseProps.onPick'],
  },
  {
    why: 'An infographic requests a record key or a clear. The host chooses whether to change a session. To measure that choice, map the record key to a field in the fixture and dispatch the accepted change',
    members: ['prop.ObservationProps.onSelect'],
  },
  {
    why: 'A candlestick asks its host to select or clear a period. The host decides whether to commit it. To measure a session change, bind the fixture to a period field and dispatch the accepted request',
    members: ['prop.VizCandlestickProps.onSelect', 'prop.CandleGlyphProps.onSelect'],
  },
  {
    why: 'Apply filter sends a spatial request to the host. To measure it, give the fixture an authorized map layer and a row that follows the request through spatialKeySelection and view.emit',
    members: ['prop.SpatialBrushProps.onApply'],
  },
  {
    why: 'refreshing the data is a door of the dashboard, not of a session or a tool, and the fixture holds fixed rows in memory, which a refresh reads back unchanged. To measure: a world whose table has a source that changes, and one row',
    members: ['prop.SourcesProps.onRefresh', 'prop.TableRow.onRefresh'],
  },
  {
    why: 'what a linked chart does when its source clears, and taking a link edit back, are settings of the row link-edit, which is measured once, setting a response. To measure: one row for each value',
    members: ['viz.dispatch.onClear.leave', 'viz.dispatch.onClear.showAll', 'viz.dispatch.onClear.excludeAll', 'viz.dispatch.response.null'],
  },
  {
    why: 'the other direction and the other place for missing values are settings of the row view-sort, which is measured once, sorting highest first with missing values last. To measure: one row for each value',
    members: ['viz.dispatch.sort.dir.asc', 'viz.dispatch.sort.absent.first'],
  },
  {
    why: "the generic door's bookmark verb is a second way to the act the row bookmark makes through viz.bookmark. To measure: a second agent call in that row",
    members: ['viz.dispatch.verb.bookmark'],
  },
];
