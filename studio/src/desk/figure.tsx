/**
 * THE FIGURE — the desk's cells, pinned, at the size a story column gives them.
 *
 * This is the SAME cell list the cockpit band mounts, bound to the same session,
 * so a beat moves these. That is the whole point of it living here rather than
 * in a host: a story whose figure was a second set of charts would be a story
 * about a dashboard nobody was looking at.
 *
 * A named cell this desk does not have is REFUSED IN A SENTENCE and the rest are
 * drawn. Not silently dropped: a figure that quietly showed three charts where a
 * story asked for four is a figure that has lied about what it is.
 */
import { useState, type ReactNode } from 'react';
import { ChartFrame, createDashboardHover, hoverPort, useSessionView, viewTableOf, type DashboardHover, type SessionView } from 'vizfootprint-ui';
import { useDeskProjection } from './projection.js';
import { deskTokenStyle, T, type DeskTokens } from './tokens.js';
import type { DeskChart, DeskCharts } from './types.js';

/** What a figure could draw, and what it was asked for and could not. */
export interface FigurePick {
  readonly cells: readonly DeskChart[];
  readonly missing: readonly string[];
}

/**
 * The cells a figure draws, in the order it named them. `show` omitted = every
 * cell the desk has, in the desk's own order.
 */
export function pickFigureCells(charts: readonly DeskChart[], show?: readonly string[]): FigurePick {
  if (show === undefined) return { cells: charts, missing: [] };
  const byId = new Map(charts.map((c) => [c.id, c]));
  const cells: DeskChart[] = [];
  const missing: string[] = [];
  for (const id of show) {
    const cell = byId.get(id);
    if (cell === undefined) missing.push(id);
    else cells.push(cell);
  }
  return { cells, missing };
}

/** The sentence a figure owes a reader when it was asked for a cell this desk has not got. */
export function figureRefusal(missing: readonly string[]): string | null {
  if (missing.length === 0) return null;
  const named = missing.map((id) => `"${id}"`).join(', ');
  return missing.length === 1
    ? `this figure names ${named}, which is not a cell on this desk — the rest are drawn`
    : `this figure names ${named}, which are not cells on this desk — the rest are drawn`;
}

interface FigureSize {
  /** How many across. Default 2 — a story column is half a screen wide. */
  readonly columns?: number;
  /** How tall each cell is drawn. Default 190. */
  readonly cellHeight?: number;
  /** Fix each cell to this width and draw immediately, including on a server.
   * Omit for responsive browser measurement. */
  readonly cellWidth?: number;
}

export interface FigureGridProps extends FigurePick, FigureSize {}

/**
 * The grid itself, over cells already picked — shared by {@link DeskFigure} and
 * the desk's own Story tab, so the pinned figure a reader scrolls and the one a
 * page carries are the same drawing.
 */
export function FigureGrid({ cells, missing, columns = 2, cellWidth, cellHeight = 190 }: FigureGridProps): ReactNode {
  if (cellWidth !== undefined && ![cellWidth, cellHeight].every(n => Number.isFinite(n) && n > 0)) {
    throw new RangeError('Fixed figure dimensions must be finite and positive.');
  }
  const track = cellWidth === undefined ? '1fr' : `${cellWidth}px`;
  const refusal = figureRefusal(missing);
  return (
    <>
      {refusal === null ? null : (
        <p role="note" style={{ margin: 0, padding: '6px 8px 0', fontSize: T.textSm, color: T.danger }}>
          {refusal}
        </p>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${String(columns)}, ${track})`, gap: T.gap, padding: T.gap }}>
        {cells.map((cell) => (
          // `display: flex` because `.vzf-chart-frame` is `flex: 1` — a block
          // parent gives it a zero height, ChartFrame measures nothing, and the
          // cell draws nothing at all
          <div key={cell.id} style={{ height: cellHeight, minWidth: 0, display: 'flex' }}>
            {cellWidth === undefined
              ? <ChartFrame>{cell.render}</ChartFrame>
              : cell.render({ width: cellWidth, height: cellHeight })}
          </div>
        ))}
      </div>
    </>
  );
}

export interface DeskFigureProps extends FigureSize {
  /** The same session the cockpit is bound to. The figure never creates one. */
  readonly view: SessionView;
  readonly charts: DeskCharts;
  /** Which cells, in order. Omitted = all of them. */
  readonly show?: readonly string[];
  readonly tokens?: DeskTokens;
  readonly className?: string;
  /** The dashboard's hover, shared with the words beside the figure (a story strip). Omitted = the figure holds its own. */
  readonly hover?: DashboardHover;
  /** Report-controlled marks at one exact address. Omit to restore the shared hover. */
  readonly highlighted?: { readonly viewId: string; readonly ids: readonly string[] };
}

/** A pinned figure has no drawer and no editor, so a cell that asks for one gets nothing — quietly, because there is nothing here that could honour it. */
const nowhere = (): void => undefined;

export function DeskFigure(props: DeskFigureProps): ReactNode {
  const { view, charts, show, columns, cellWidth, cellHeight, tokens, className } = props;
  const state = useSessionView(view);
  const [hover] = useState(() => props.hover ?? createDashboardHover());
  // A figure is pinned: it draws what the session holds and authors nothing, so
  // the two chrome acts a cell could ask for have nowhere to go here.
  const { desk } = useDeskProjection({ view, state, readOnly: true, acts: { openAside: nowhere, editChart: nowhere }, hover });
  // A cited row may have the same key in a sibling table. Keep the light local
  // to the cited address and never write a report gesture into live hover.
  const { highlighted } = props;
  const picked = pickFigureCells(charts(highlighted ? {
    ...desk, hover: null, setHover: nowhere,
    hoverPortOf: address => hoverPort(address === highlighted.viewId && viewTableOf(state, address) !== undefined
      ? highlighted.ids : null),
  } : desk), show);

  return (
    <div className={['vzfs', 'vzfs-figure', className].filter(Boolean).join(' ')} style={deskTokenStyle(tokens)}>
      <FigureGrid {...picked}
        {...(columns !== undefined ? { columns } : {})}
        {...(cellWidth !== undefined ? { cellWidth } : {})}
        {...(cellHeight !== undefined ? { cellHeight } : {})} />
    </div>
  );
}
