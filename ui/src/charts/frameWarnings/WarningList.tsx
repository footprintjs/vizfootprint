import { createContext, useContext, type ReactNode } from 'react';
import { useMountedFrame, WarningLayer } from './markWarnings.js';
import { useWarningReports, warningsInOrder, type Publish } from './reports.js';
import { WarningNotes, type WarningPlacement } from './WarningNotes.js';

const FramePublisher = createContext<Publish | null>(null);

export function MarkWarningLayer({ layer, children }: { layer: string; children: ReactNode }) {
  const publish = useContext(FramePublisher);
  return <WarningLayer.Provider value={publish && { layer, publish }}>{children}</WarningLayer.Provider>;
}

interface CollectionProps {
  layers: readonly { layerId: string }[];
  width: number;
  height: number;
  placement?: WarningPlacement;
  afterPlot?: ReactNode;
  children: ReactNode;
}

interface Box { className: string; role?: 'group'; 'aria-label'?: string; 'data-vzf': string }

/** The one collection: it gathers the marks' reports below it and shows them where the host chose. */
function WarningCollection({ layers, width, height, placement = 'list', afterPlot, children, box }: CollectionProps & { box: Box }) {
  const active = useMountedFrame();
  const { reports, publish } = useWarningReports();
  const notes = warningsInOrder(layers, reports);
  // only a list takes room above the plot; a badge is overlaid, so it never moves the drawing
  const scrolls = (placement === 'list' && notes.length > 0) || afterPlot;
  return (
    <FramePublisher.Provider value={active ? publish : null}>
      <div {...box} style={{ position: 'relative', width, height, ...(scrolls ? { overflow: 'auto' } : {}) }}>
        {notes.length > 0 && <WarningNotes notes={notes} placement={placement} />}
        <div className="vzf-frame-plot" style={{ position: 'relative', width, height }}>{children}</div>
        {afterPlot}
      </div>
    </FramePublisher.Provider>
  );
}

/** Keep the plot's original dimensions and callbacks while the list changes. */
export function FrameWarnings({ label, className, ...props }: CollectionProps & { label: string; className?: string }) {
  return <WarningCollection {...props} box={{ className: `vzf-frame${className === undefined ? '' : ' ' + className}`,
    role: 'group', 'aria-label': label, 'data-vzf': 'frame' }} />;
}

/** A view drawn by itself: one mark, so one layer named by the view's ID. The chart inside names itself. */
export function ViewWarnings({ viewId, children, ...props }: Omit<CollectionProps, 'layers' | 'afterPlot'> & { viewId: string }) {
  return (
    <WarningCollection {...props} layers={[{ layerId: viewId }]} box={{ className: 'vzf-view', 'data-vzf': 'view' }}>
      <MarkWarningLayer layer={viewId}>{children}</MarkWarningLayer>
    </WarningCollection>
  );
}
