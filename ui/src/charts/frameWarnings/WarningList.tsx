import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useMountedFrame, WarningLayer } from './markWarnings.js';
import { useWarningReports, warningsInOrder, type Publish } from './reports.js';
import { WarningNotes, type PlotBox, type WarningPlacement } from './WarningNotes.js';

const FramePublisher = createContext<Publish | null>(null);

export function MarkWarningLayer({ layer, children }: { layer: string; children: ReactNode }) {
  const publish = useContext(FramePublisher);
  return <WarningLayer.Provider value={publish && { layer, publish }}>{children}</WarningLayer.Provider>;
}

interface CollectionProps {
  layers: readonly { layerId: string }[];
  width: number;
  height: number;
  /** The plot rectangle inside the box: a badge stands in its top-right corner, clear of every axis label. */
  plot: PlotBox;
  placement?: WarningPlacement;
  children: ReactNode;
}

interface Box { className: string; role?: 'group'; 'aria-label'?: string; 'data-vzf': string }

/** Gather the marks' reports below; `draw` lays the box out once the entries are known. */
function useCollection(layers: CollectionProps['layers'], own: readonly string[]) {
  const active = useMountedFrame();
  const { reports, publish } = useWarningReports();
  return { publish: active ? publish : null, notes: warningsInOrder(layers, reports, own) };
}

function CollectionBox({ box, width, height, plot, placement = 'list', notes, afterPlot, children }: Omit<CollectionProps, 'layers'> & {
  box: Box; notes: ReturnType<typeof warningsInOrder>; afterPlot?: ReactNode;
}) {
  // only a list takes room above the plot; a badge is laid over the plot's corner, so it never moves the drawing
  const scrolls = (placement === 'list' && notes.length > 0) || afterPlot;
  return (
    <div {...box} style={{ position: 'relative', width, height, ...(scrolls ? { overflow: 'auto' } : {}) }}>
      {notes.length > 0 && <WarningNotes notes={notes} placement={placement} plot={plot} />}
      <div className="vzf-frame-plot" style={{ position: 'relative', width, height }}>{children}</div>
      {afterPlot}
    </div>
  );
}

/** Keep the plot's original dimensions and callbacks while the list changes. `own` = the frame's own sentences. */
export function FrameWarnings({ layers, label, className, own = [], afterPlot, ...props }: CollectionProps & {
  label: string; className?: string; own?: readonly string[]; afterPlot?: ReactNode;
}) {
  const { publish, notes } = useCollection(layers, own);
  return (
    <FramePublisher.Provider value={publish}>
      <CollectionBox {...props} notes={notes} afterPlot={afterPlot}
        box={{ className: `vzf-frame${className === undefined ? '' : ' ' + className}`, role: 'group', 'aria-label': label, 'data-vzf': 'frame' }} />
    </FramePublisher.Provider>
  );
}

/**
 * A view drawn by itself: one mark, so one layer named by the view's ID. The chart keeps ONE place in
 * the tree in every state: it is always the second child here, and what the warnings add is a sibling
 * BEFORE it, never a parent around it. So a view gaining or losing its first warning re-renders its
 * chart and never remounts it (focus, a brush, an open picker survive), and a view with nothing to say
 * is the markup it always was. The chart inside names itself, so the sibling has no role or name.
 *
 * A view stays inside the size its host gave it: a list takes its room from the CHART, which is drawn
 * `height − the list's height` tall (`children` is asked with that height), never from the page. The
 * list's height is measured after it renders and the chart is drawn again before the browser paints.
 */
export function ViewWarnings({ viewId, children, width, height, plot, placement = 'list' }: Omit<CollectionProps, 'layers' | 'children'> & {
  viewId: string; children: (height: number) => ReactNode;
}) {
  const { publish, notes } = useCollection([{ layerId: viewId }], []);
  const list = useRef<HTMLDivElement>(null);
  const [taken, setTaken] = useState(0);
  useLayoutEffect(() => {
    // a badge is laid over the plot and takes no room; no list, no room
    const room = placement === 'badge' || list.current === null ? 0 : Math.ceil(list.current.getBoundingClientRect().height);
    if (room !== taken) setTaken(room);
  });
  return (
    <FramePublisher.Provider value={publish}>
      {notes.length > 0 && (
        // a list takes its own room above the chart, at most a third of the view (the frame's bound, in the
        // stylesheet, read off the view's height) and scrolling past it; a badge takes none: a zero-height
        // anchor the chart's top-left corner shares
        <div ref={list} className={placement === 'badge' ? 'vzf-view-warnings vzf-view-badge' : 'vzf-view-warnings'} data-vzf="view"
          style={{ width, ['--vzf-view-height' as string]: `${String(height)}px` }}>
          <WarningNotes notes={notes} placement={placement} plot={plot} />
        </div>
      )}
      <MarkWarningLayer layer={viewId}>{children(Math.max(0, height - taken))}</MarkWarningLayer>
    </FramePublisher.Provider>
  );
}
