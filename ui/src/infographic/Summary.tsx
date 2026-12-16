import { useId, useMemo } from 'react';
import { useCustomChart } from '../chartContext/useCustomChart.js';
import { useMarkGrant } from '../chartContext/useMarkGrant.js';
import { observeRecord } from '../charts/recordRef.js';
import { filledWidths, reading, type Figure, type HeadlineProps, type IconArrayProps } from './model.js';

// One continuous unit of width. Clip the fill in local coordinates, without
// shared SVG IDs, extra data marks or a hit target for each decorative copy.
const paths = {
  tile: 'M0 2H20V22H0Z',
  person: 'M15 5a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM0 24V18Q0 12 6 12H14Q20 12 20 18V24Z',
};

function Icons({ icon, widths }: { icon: keyof typeof paths; widths: readonly number[] }) {
  const path = paths[icon];
  return <span aria-hidden="true" className="vzf-infographic-icons" style={{ display: 'flex', flexWrap: 'wrap' }}>
    {widths.map((width, index) =>
      <svg key={index} width="1.25em" height="1.5em" viewBox="-1 -1 22 26" focusable="false">
        <path d={path} fill="none" stroke="currentColor" strokeWidth={1.5}/>
        {width > 0 && <svg width={20 * width} height={24} overflow="hidden">
          <path d={path} fill="currentColor"/>
        </svg>}
      </svg>)}
  </span>;
}

function Summary(figure: Figure) {
  const { kind, props } = figure;
  const { id, label, field, unit, recordKey, selectedKey, onSelect, screen, recordRef, callout } = props;
  const plan = reading(figure);
  const selected = selectedKey === recordKey;
  const noteId = useId();
  const valid = typeof plan !== 'string';
  const value = valid ? plan.value : undefined;
  const refs = useCustomChart({
    viewId: id, title: label, kind: 'custom', channels: { value: { field, unit } },
    actions: valid && onSelect ? ['select'] : [], marks: valid ? 1 : 0, omitted: valid ? 0 : 1,
    unavailable: valid ? undefined : plan,
    // The numerator, comparison direction and note are not a second channel
    // for sharing the measured value. Only the visible scale belongs here.
    details: valid ? { glyph: kind, ...plan.array, selected } : undefined,
  }, useMarkGrant(screen, id));
  const read = useMemo(() => value === undefined ? undefined : refs?.mark({
    key: JSON.stringify(recordKey), label, measure: value, outline: selected ? 'selected' : 'none',
  }), [refs, recordKey, label, value, selected]);

  if (!valid) return <span>{label + '. ' + plan}</span>;
  const { amount, array, comparison } = plan;
  const words = label + '. ' + amount + '.' + (comparison ? ' ' + comparison : '');
  const name = {
    'aria-label': !onSelect && selected ? words + ' Selected.' : words,
    'aria-describedby': callout ? noteId : undefined,
    className: 'vzf-infographic-mark',
    style: { display: 'grid', overflowWrap: 'anywhere' } as const,
  };
  const body = <>
    <span className="vzf-display">{label}</span>
    <strong className="vzf-infographic-value">{amount}</strong>
    {array && <Icons icon={array.icon} widths={filledWidths(plan.value, array)}/>}
    {comparison && <span>{comparison}</span>}
    {selected && <span aria-hidden="true">Selected</span>}
  </>;
  return <div ref={refs?.root} className="vzf vzf-infographic" style={{ display: 'grid', justifyItems: 'start' }}>
    {observeRecord({ read, preview: recordRef?.(recordKey), value, draw: ref => onSelect
      ? <button type="button" ref={ref} {...name} aria-pressed={selected}
          onClick={() => onSelect(selected ? null : recordKey)}>{body}</button>
      : <span ref={ref} role="img" {...name}>{body}</span>
    })}
    {callout && <span id={noteId} aria-hidden="true" className="vzf-infographic-callout">{callout}</span>}
  </div>;
}

export function IconArray(props: IconArrayProps) {
  return <Summary kind="array" props={props}/>;
}

export function Headline(props: HeadlineProps) {
  return <Summary kind="headline" props={props}/>;
}
