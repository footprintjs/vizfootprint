import { createContext, useContext, type ReactNode } from 'react';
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
 * A view drawn by itself: one mark, so one layer named by the view's ID. The box exists only while
 * there is something to show, so a view with nothing to say is the markup it always was. The chart
 * inside names itself, so the box has no role or name.
 */
export function ViewWarnings({ viewId, children, ...props }: Omit<CollectionProps, 'layers'> & { viewId: string }) {
  const { publish, notes } = useCollection([{ layerId: viewId }], []);
  const mark = <MarkWarningLayer layer={viewId}>{children}</MarkWarningLayer>;
  return (
    <FramePublisher.Provider value={publish}>
      {notes.length === 0 ? mark : <CollectionBox {...props} notes={notes} box={{ className: 'vzf-view', 'data-vzf': 'view' }}>{mark}</CollectionBox>}
    </FramePublisher.Provider>
  );
}
