import type { ConversationView } from 'vizfootprint/conversation';
import { equalWidthBins, type MatchValue } from 'vizfootprint/data';
import { ChartFrame, VizBar, VizHistogram, VizLine, VizScatter, type ChartSize, type RenderSelection, type VizBarProps } from 'vizfootprint/ui';
import type { ConversationDashboardProps } from './ConversationDashboard.js';
import { Matrix } from './Matrix.js';

export interface PlotProps extends Pick<VizBarProps, 'onEmit' | 'selection'> {
  readonly view: ConversationView;
  readonly markScreenFor?: ConversationDashboardProps['markScreenFor'];
}

/** Bar outlines compare labels. First project the committed point or set onto
 * the typed cells here, so an old 7 cannot select a new "7" or clear it. */
function boundSelection(view: ConversationView, selection: RenderSelection) {
  const field = view.channels.x!;
  const cells = view.chartKind === 'bar'
    ? new Map(view.rows.map(row => [String(row[field]), row[field]])) : undefined;
  const clauses = new Map(selection.clauses);
  for (const [id, clause] of clauses) {
    if (id !== selection.selfClauseId && clause.response !== 'mirror') continue;
    if (clause.narrowed || clause.field !== field) {
      clauses.delete(id);
      continue;
    }
    if (!cells) continue;
    // A selected value outside this slice must survive an additive press.
    // Drop only collisions with the spelling of a differently typed bar.
    function compatible(value: unknown) {
      const drawn = cells!.get(String(value));
      return drawn === undefined || drawn === value;
    }
    if (clause.kind === 'point' && !compatible(clause.value)) clauses.delete(id);
    if (clause.kind === 'match') {
      const match = clause.value as MatchValue;
      if (!match) continue;
      const values = match.values.filter(compatible);
      if (values.length) clauses.set(id, { ...clause, value: { ...match, values } });
      else clauses.delete(id);
    }
  }
  return { ...selection, clauses };
}

/** Admission verified one measured row per displayed key and typed, complete channels. */
export function ConversationPlot({ view, onEmit, selection, markScreenFor }: PlotProps) {
  if (view.chartKind === 'heatmap') return <Matrix view={view} onEmit={onEmit} selection={selection} />;

  const x = view.channels.x!;
  const y = view.channels.y!;
  const { rows, unit } = view;
  const screen = markScreenFor?.(view);
  // A host can reuse a clause address. Bar, bin and line outlines read the
  // self value without its field, so guard against a previous binding.
  if (selection && view.chartKind !== 'scatter') {
    selection = boundSelection(view, selection);
  }
  const common = { viewId: view.id, ariaLabel: view.title, onEmit, selection };

  function draw(size: ChartSize) {
    if (view.chartKind === 'histogram') {
      const { bins } = equalWidthBins(rows.map(row => row[x] as number));
      return <VizHistogram {...common} {...size} field={x} fieldLabels={[{ field: x, unit }]}
        countLabel="observations" data={bins} screen={screen} />;
    }
    const measure = { field: y, unit };
    if (view.chartKind === 'bar') {
      const bars = rows.map(row => ({
        category: String(row[x]), cell: row[x], count: row[y] as number, rowCount: 1,
      }));
      return <VizBar {...common} {...size} field={x} data={bars} measure={measure} markScreen={screen} />;
    }
    // Keep the source type through the brush. Dates snap to the original
    // strings and numeric epochs remain numeric bounds on the host field.
    const xUnit = view.intent === 'trend' && typeof rows[0]![x] === 'number' ? 'epoch ms' : view.xUnit;
    const fieldLabels = [{ field: x, unit: xUnit }, measure];
    if (view.chartKind === 'line') {
      const points = rows.map(row => {
        const time = row[x];
        const value = row[y] as number;
        return typeof time === 'number' ? { at: time, value } : { date: time as string, value };
      });
      return <VizLine {...common} {...size} dateField={x} valueField={y} fieldLabels={fieldLabels}
        data={points} screen={screen} />;
    }
    const pairs = rows.map((row, i) => ({ id: String(i), x: row[x] as number, y: row[y] as number, row }));
    return <VizScatter {...common} {...size} xField={x} yField={y} fieldLabels={fieldLabels}
      data={pairs} screen={screen} brushAxis="xy" />;
  }

  return <div style={{ display: 'flex', minWidth: 0, height: 260 }}>
    <ChartFrame>{draw}</ChartFrame>
  </div>;
}
