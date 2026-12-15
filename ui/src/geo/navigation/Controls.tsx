import { fitCamera, moveCamera, sameCamera, type MapCamera } from '../frame/camera.js';

interface ControlProps {
  readonly current: MapCamera;
  readonly selection?: MapCamera;
  readonly commit: (next: MapCamera) => void;
}

export function Controls({ current, selection, commit }: ControlProps) {
  function button(label: string, text: string, value?: MapCamera) {
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={!value || sameCamera(current, value)}
        className="vzf-control"
        onClick={() => commit(value!)}
      >
        {text}
      </button>
    );
  }
  return (
    <div role="group" aria-label="Map navigation" className="vzf-geo-nav">
      {button('Zoom in', '+', moveCamera(current, 0, 0, 1.5))}
      {button('Zoom out', '−', moveCamera(current, 0, 0, 1 / 1.5))}
      <output aria-label="Magnification">{current.zoom.toFixed(1)}×</output>
      {button('Pan left', '←', moveCamera(current, 0.2, 0))}
      {button('Pan right', '→', moveCamera(current, -0.2, 0))}
      {button('Pan up', '↑', moveCamera(current, 0, 0.2))}
      {button('Pan down', '↓', moveCamera(current, 0, -0.2))}
      {button('Fit map', 'Fit', fitCamera)}
      {button('Zoom to selection', 'Zoom to selection', selection)}
    </div>
  );
}
