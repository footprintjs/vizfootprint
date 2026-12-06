/**
 * THE CHARTS — the four views of the loans dashboard, bound to one session.
 *
 * The same component draws both lenses of the page: the story lens (pinned
 * beside the words, read-only — the stage swallows every gesture on it) and the
 * explore lens (where a reader's gestures land, on a path of their own). It
 * derives nothing the session does not say: each chart's fields come from the
 * view's encoding at the cursor, and each chart's rows are the table filtered by
 * every OTHER view's clause (`selectionForView` + `keepPredicate`, the
 * crossfilter's own evaluator), counted here because a bar or a histogram never
 * counts — the host owns the aggregate.
 *
 * The `when` view is a frame with one point layer and the definition's notes,
 * drawn through the contract (`bindRenderer(layeredRenderer)`, see
 * `whenFrame.tsx`); the `sketch` view is the picture panel (`imageRenderer`).
 */
import { useMemo, type ReactNode } from 'react';
import { ChartFrame, VizBar, VizHistogram, keepPredicate, selectionForView, useSessionView } from 'vizfootprint-ui';
import type { BarDatum, HistogramBinDatum, SessionView, SessionViewState } from 'vizfootprint-ui';
import { equalWidthBins, recountBins, type Row } from 'vizfootprint/data';
import { groupList } from 'vizfootprint/def';
import { TABLE } from './def.mjs';
import { SketchPanel, type Sketch } from './sketchPanel.js';
import { WhenFrame, type FrameSession } from './whenFrame.js';

/** What the page hands the charts, once, from the payload it opened. */
export interface LoanDesk {
  /** Every loan, as the table holds them. */
  readonly rows: readonly Row[];
  /** The live session, for the frame door (`frameFor` reads the table at the cursor). */
  readonly session: FrameSession;
  readonly sketch: Sketch;
}

export interface LoanChartsProps {
  readonly view: SessionView;
  readonly desk: LoanDesk;
  /** `'story'` beside the words; `'explore'` in the cockpit, where gestures land. */
  readonly lens: 'story' | 'explore';
}

/** The days histogram's edges: every five days from 0 to 65, so the 14-day limit falls on an edge (15). */
const DAY_EDGES = equalWidthBins([0, 65], { buckets: 13 });

/** A cell as a bar's category, or `null` when it is no value. */
function cellText(value: unknown): string | null {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
}

/** The rows every view but `self` keeps (`null`: every view) — the crossfilter, through the library's own evaluator. */
function keptBy(state: SessionViewState, self: string | null, rows: readonly Row[]): readonly Row[] {
  const keep = keepPredicate(selectionForView(state.selections, self));
  return rows.filter((row) => keep(row));
}

/**
 * One count per bin, or per bin and group when the view binds `group` — the
 * same edges every time, so a filter moves the heights and never the bins.
 */
function dayBins(rows: readonly Row[], field: string, group: string | undefined, groups: readonly string[]): readonly HistogramBinDatum[] {
  const valuesOf = (subset: readonly Row[]): number[] => subset.map((r) => r[field]).filter((v): v is number => typeof v === 'number');
  if (group === undefined) return recountBins(DAY_EDGES, valuesOf(rows)).bins;
  return groups.flatMap((g) => recountBins(DAY_EDGES, valuesOf(rows.filter((r) => cellText(r[group]) === g))).bins.map((bin) => ({ ...bin, group: g })));
}

/** One count per category, or per category and group, in the table's own order of categories. */
function barCounts(rows: readonly Row[], field: string, categories: readonly string[], group: string | undefined, groups: readonly string[]): readonly BarDatum[] {
  const count = (category: string, g?: string): number => rows.filter((r) => cellText(r[field]) === category && (g === undefined || cellText(r[group!]) === g)).length;
  if (group === undefined) return categories.map((category) => ({ category, count: count(category) }));
  return categories.flatMap((category) => groups.map((g) => ({ category, group: g, count: count(category, g) })));
}

export function LoanCharts({ view, desk, lens }: LoanChartsProps): JSX.Element {
  const state = useSessionView(view);
  const columns = state.columns[TABLE] ?? [];
  const daysEnc = state.encodings['days'] ?? {};
  const toolsEnc = state.encodings['tools'] ?? {};
  const daysField = daysEnc['x'] ?? 'days';
  const barField = toolsEnc['x'] ?? 'tool';
  // the groups' order is the library's fold over the WHOLE table, so a filter never moves a group's place or hue
  const daysGroups = useMemo(() => (daysEnc['group'] === undefined ? [] : groupList(desk.rows.map((r) => r[daysEnc['group']!]))), [desk.rows, daysEnc]);
  const toolsGroups = useMemo(() => (toolsEnc['group'] === undefined ? [] : groupList(desk.rows.map((r) => r[toolsEnc['group']!]))), [desk.rows, toolsEnc]);
  const categories = useMemo(() => groupList(desk.rows.map((r) => r[barField])), [desk.rows, barField]);

  const days = dayBins(keptBy(state, 'days', desk.rows), daysField, daysEnc['group'], daysGroups);
  const tools = barCounts(keptBy(state, 'tools', desk.rows), barField, categories, toolsEnc['group'], toolsGroups);
  const kept = keptBy(state, null, desk.rows).length;
  const say = (viewId: 'days' | 'tools', intent: string) => (emission: Parameters<SessionView['emit']>[1]) => void view.emit(viewId, emission, intent);

  return (
    <div className={`story-charts story-charts-${lens}`} data-lens={lens}>
      <p className="story-charts-count" role="status">
        {kept} of {desk.rows.length} loans kept by every filter
      </p>
      <Panel title="Days each loan was kept" note={daysEnc['group'] === undefined ? 'every loan' : `one outline per ${daysEnc['group']}`}>
        {(size) => (
          <VizHistogram
            viewId="days"
            data={days}
            field={daysField}
            encoding={daysEnc}
            columns={columns}
            selection={selectionForView(state.selections, 'days')}
            countLabel="loans"
            {...(daysEnc['group'] === undefined ? {} : { groupField: daysEnc['group'], domain: { groups: daysGroups } })}
            width={size.width}
            height={size.height}
            onEmit={say('days', 'brush a run of days kept')}
            onReencode={(v, c, f) => void view.reencode(v, c, f)}
          />
        )}
      </Panel>
      <Panel title={`Loans per ${barField}`} note={toolsEnc['group'] === undefined ? 'press a bar to pick it' : `one bar per ${toolsEnc['group']}`}>
        {(size) => (
          <VizBar
            viewId="tools"
            data={tools}
            field={barField}
            encoding={toolsEnc}
            columns={columns}
            selection={selectionForView(state.selections, 'tools')}
            {...(toolsEnc['group'] === undefined ? {} : { groupField: toolsEnc['group'], domain: { groups: toolsGroups } })}
            width={size.width}
            height={size.height}
            onEmit={say('tools', `pick a ${barField}`)}
            onReencode={(v, c, f) => void view.reencode(v, c, f)}
          />
        )}
      </Panel>
      <Panel title="Every loan, by the day it went out" note="the notes are the chart's own">
        {(size) => <WhenFrame view={view} state={state} session={desk.session} rows={desk.rows} size={size} />}
      </Panel>
      <Panel title="The three branches" note="a picture: it makes no selection">
        {(size) => <SketchPanel sketch={desk.sketch} size={size} />}
      </Panel>
    </div>
  );
}

interface PanelProps {
  readonly title: string;
  readonly note: string;
  readonly children: (size: { readonly width: number; readonly height: number }) => ReactNode;
}

/** One cell of the grid: a heading the reader can scan, and the measured box the chart fills. */
function Panel({ title, note, children }: PanelProps): JSX.Element {
  return (
    <section className="story-panel">
      <h3 className="story-panel-title">
        {title} <span className="story-panel-note">· {note}</span>
      </h3>
      <ChartFrame className="story-panel-box">{children}</ChartFrame>
    </section>
  );
}
