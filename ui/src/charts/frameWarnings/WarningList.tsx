import { createContext, Fragment, useContext, type ReactNode } from 'react';
import { useMountedFrame, WarningLayer } from './markWarnings.js';
import { useWarningReports, warningsInOrder, type Publish } from './reports.js';

const FramePublisher = createContext<Publish | null>(null);

export function MarkWarningLayer({ layer, children }: { layer: string; children: ReactNode }) {
  const publish = useContext(FramePublisher);
  return <WarningLayer.Provider value={publish && { layer, publish }}>{children}</WarningLayer.Provider>;
}

interface FrameWarningsProps {
  layers: readonly { layerId: string }[];
  width: number;
  height: number;
  label: string;
  className?: string;
  afterPlot?: ReactNode;
  children: ReactNode;
}

/** Keep the plot's original dimensions and callbacks while the list changes. */
export function FrameWarnings({ layers, width, height, label, className, children, afterPlot }: FrameWarningsProps) {
  const active = useMountedFrame();
  const { reports, publish } = useWarningReports();
  const notes = warningsInOrder(layers, reports);
  return (
    <FramePublisher.Provider value={active ? publish : null}>
      <div className={`vzf-frame${className === undefined ? '' : ' ' + className}`}
        role="group" aria-label={label} data-vzf="frame"
        style={{ position: 'relative', width, height, ...(notes.length || afterPlot ? { overflow: 'auto' } : {}) }}>
        {notes.length > 0 && (
          <ul className="vzf-frame-warnings" aria-label="Chart warnings" tabIndex={0}>
            {notes.map(({ key, text, layers: ids }) => (
              <li key={key}>
                <strong>{[...ids].map((id, index) => (
                  <Fragment key={id}>{index > 0 && ', '}<span data-warning-layer={id}>{id}</span></Fragment>
                ))}</strong>
                {' — '}{text}
              </li>
            ))}
          </ul>
        )}
        <div className="vzf-frame-plot" style={{ position: 'relative', width, height }}>{children}</div>
        {afterPlot}
      </div>
    </FramePublisher.Provider>
  );
}
