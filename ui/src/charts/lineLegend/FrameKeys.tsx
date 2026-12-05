import type { FrameSeriesKey } from './frameKey.js';
import { lineColor } from './series.js';

type LayerKey = { layerId: string; seriesKey?: FrameSeriesKey };

export function frameKeys(layers: readonly LayerKey[], hues: readonly (string | undefined)[]) {
  const keys = layers.flatMap(({ layerId, seriesKey }, index) =>
    seriesKey?.names.length ? [{ layerId, ...seriesKey, hue: hues[index] }] : []);
  if (!keys.length) return null;
  return (
    <div className="vzf-frame-keys">
      {keys.map(key => (
        <div key={key.layerId}>
          <strong>{key.layerId}</strong>
          <ul aria-label={`Series for ${key.layerId}`}>
            {key.names.map(name => (
              <li key={name}><span aria-hidden="true" style={{ backgroundColor: lineColor(name, key.colorOf, key.hue) }} />{name}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
