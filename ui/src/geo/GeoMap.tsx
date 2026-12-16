import { useId, useMemo, type ReactNode } from 'react';
import { VizMap, type VizMapProps } from '../charts/VizMap.js';
import { plotOf } from '../charts/mapSpace.js';
import { useMapView } from './navigation/useMapView.js';
import type { SessionView } from '../adapter/sessionView.js';
import { type GeoFrame, prepareGeoFrame } from './frame/fit.js';
import { type Projection } from './frame/projection.js';
import { fitCamera, type MapCamera } from './frame/camera.js';
import { useGestures } from './navigation/useGestures.js';
import { Controls } from './navigation/Controls.js';
import { boundaryRoute, type BoundaryBudget, type BoundaryOverflow } from './budget/index.js';
import { SpatialBrush, type SpatialBrushProps } from './draw/index.js';
import { numberText } from '../primitives/amount.js';
import type { ChartDrag } from '../primitives/brush.js';

export interface MapScene extends Omit<VizMapProps, 'mapSpace' | 'overlay' | 'selection' | 'selected' | 'onEmit'> {
  readonly view: SessionView;
  readonly viewId: string;
  readonly projection?: Projection;
  readonly layers?: (frame: GeoFrame) => ReactNode;
  /** Advance this when the host's data or permissions change outside the session. */
  readonly sourceRevision?: string;
  readonly brush?: Pick<SpatialBrushProps, 'onApply' | 'layers' | 'predicate'>;
}

export interface GeoMapProps extends MapScene {
  readonly budget?: BoundaryBudget;
  /** Opt-in host rendering for large boundaries. The host owns its scene, grants and access. */
  readonly renderLarge?: (scene: MapScene, overflow: BoundaryOverflow) => ReactNode;
}

export function GeoMap({ budget, renderLarge, ...scene }: GeoMapProps) {
  const route = useMemo(() => {
    try {
      return boundaryRoute(scene.geo, budget, !!renderLarge);
    } catch {
      return { kind: 'invalid' } as const;
    }
  }, [scene.geo, budget, renderLarge]);
  if (route.kind === 'invalid') return <p role="status">Invalid boundary or rendering budget.</p>;
  if (route.kind === 'refuse')
    return (
      <p role="status">
        Map exceeds the SVG limit of {numberText(route.overflow.max)} {route.overflow.limit}. A large map renderer is required.
      </p>
    );
  if (route.kind === 'host') return <>{renderLarge!(scene, route.overflow)}</>;
  return <VectorScene {...scene} />;
}

/** The view supplies actor identity, selection links and history. Navigation never modifies the row set. */
function VectorScene({ view, viewId, layers, brush, projection, sourceRevision, ...props }: MapScene) {
  const { width = 420, height = 340, geo, nameProperty, coordinates = 'lonlat' } = props;
  const prepared = useMemo(() => {
    try {
      return prepareGeoFrame({ geo, nameProperty, coordinates, projection });
    } catch {
      return undefined;
    }
  }, [geo, nameProperty, coordinates, projection]);
  const { cursor, selection, onEmit, commit, selectedNames, camera, notice } = useMapView(
    view,
    viewId,
    prepared?.revision ?? '',
  );
  const overlay = useId();
  if (!prepared) return <p role="status">Check the map coordinates, boundaries and projection.</p>;
  const plot = plotOf(width, height);
  if (!(plot.w > 0 && plot.h > 0 && Number.isFinite(width + height)))
    return <p role="status">Map needs more room.</p>;
  const frame = prepared.frame(width, height, camera);
  const revision = JSON.stringify([viewId, frame.stamp, cursor, sourceRevision]);
  return (
    <div className="vzf-geo" style={{ width }}>
      <GestureSurface camera={frame.camera} width={width} height={height} revision={revision} commit={commit}>
        <VizMap
          {...props}
          viewId={viewId}
          selection={selection}
          mapSpace={frame}
          onEmit={onEmit}
          overlay={
            layers && (
              <>
                <defs>
                  <clipPath id={overlay}>
                    <rect x={plot.x} y={plot.y} width={plot.w} height={plot.h} />
                  </clipPath>
                </defs>
                <g clipPath={'url(#' + overlay + ')'}>{layers(frame)}</g>
              </>
            )
          }
        />
      </GestureSurface>
      {brush &&
        (frame.axisAligned && frame.invert ? (
          <SpatialBrush
            {...brush}
            invert={frame.invert}
            width={width}
            height={height}
            coordinates={coordinates}
            revision={revision}
          />
        ) : (
          <p role="status">Area filters require an invertible, axis-aligned projection.</p>
        ))}
      <Controls current={camera ?? fitCamera} selection={frame.fit(selectedNames)} commit={commit} />
      {!camera && (
        <span role="status">Saved map view is unavailable for this geometry. Showing the full map.</span>
      )}
      {notice && <span role="alert">{notice}</span>}
    </div>
  );
}

function GestureSurface({
  camera,
  width,
  height,
  revision,
  commit,
  children,
}: {
  camera: MapCamera;
  width: number;
  height: number;
  revision: string;
  commit: (value: MapCamera) => void;
  children: ReactNode;
}) {
  const gestures = useGestures(camera, width, height, revision, commit);
  // a map at its full view has nowhere to move, so one finger stays the page's (`ChartDrag`)
  const drag: ChartDrag = camera.zoom > 1 ? 'xy' : 'pinch';
  return (
    <div {...gestures} data-vzf-drag={drag} style={{ overflow: 'hidden' }}>
      {children}
    </div>
  );
}
