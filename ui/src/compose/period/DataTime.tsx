import { useId } from 'react';
import { periodScale, type DataTimeProps, type Period } from './model.js';
import { usePeriodInput } from './usePeriodInput.js';

/** A controlled observation period. No access to the session's history cursor. */
export function DataTime<P extends Period>(props: DataTimeProps<P>) {
  const scale = periodScale(props);
  if (!scale) return <span role="status">{props.label} · Period unavailable</span>;

  return <Control props={props} scale={scale} />;
}

function Control<P extends Period>({ props, scale }: {
  props: DataTimeProps<P>;
  scale: NonNullable<ReturnType<typeof periodScale>>;
}) {
  const hint = useId();
  const { key, ref, preview, events } = usePeriodInput(props, scale);
  const { at, names, locked } = scale;
  const index = preview ?? at;
  const text = preview === null ? names[at] : names[index] + ' (preview)';
  return (
    <div className="vzf-data-time">
      <label>{props.label} · {text}
        <input key={key} ref={ref} type="range" min={0} max={names.length - 1} step={1} value={index}
          aria-label={props.label} aria-valuetext={text} aria-describedby={locked ? undefined : hint} disabled={locked}
          style={{ display: 'block', touchAction: 'pan-y', accentColor: 'var(--vzf-brand)' }}
          {...events} />
      </label>
      <small id={hint} hidden={locked}>Drag and release to apply. Use arrows to preview, Enter to apply or Escape to cancel.</small>
    </div>
  );
}
