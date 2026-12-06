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
            {key.names.map(name => {
              const pick = key.actions?.get(name);
              const ink = lineColor(name, key.colorOf, key.hue);
              const swatch = key.dashOf === undefined
                ? <span aria-hidden="true" style={{ backgroundColor: ink }} />
                : <svg className="vzf-key-stroke" aria-hidden="true" width={18} height={8}><line x1={0} y1={4} x2={18} y2={4} stroke={ink} strokeWidth={1.5} strokeDasharray={key.dashOf(name) || undefined} /></svg>;
              const entry = <>{swatch}{name}</>;
              return <li key={name}>{pick
                ? <button type="button" aria-label={pick.label} aria-pressed={pick.pressed} onClick={pick.activate}>{entry}</button>
                : entry}</li>;
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
