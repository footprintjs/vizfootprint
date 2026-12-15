import type { LayoutNote, SessionViewState } from '../../adapter/types.js';
import { boundedCamera, fitCamera, sameCamera, type MapCamera } from '../frame/camera.js';

/** A layout note travels through the same permission, undo and history path as other navigation. */
export function mapCameraNote(viewId: string, revision: string, camera: MapCamera): LayoutNote {
  const { x, y, zoom } = boundedCamera(camera.x, camera.y, camera.zoom);
  return {
    scope: 'map:' + viewId,
    prop: 'camera',
    value: JSON.stringify([revision, x, y, zoom]),
    words: zoom === 1 ? 'Fit ' + viewId : 'Move ' + viewId + ' at ' + zoom.toFixed(2) + '×',
  };
}

export function readMapCamera(state: SessionViewState, viewId: string, revision: string): MapCamera | undefined {
  const wire = state.layouts?.['map:' + viewId]?.camera;
  if (wire === undefined) return fitCamera;
  try {
    const value = JSON.parse(wire);
    if (!Array.isArray(value) || value.length !== 4 || value[0] !== revision) return;
    const [, x, y, zoom] = value;
    const camera = boundedCamera(x, y, zoom);
    if (sameCamera(camera, { x, y, zoom })) return camera;
  } catch {
    return;
  }
}
