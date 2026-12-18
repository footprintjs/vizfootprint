import { useEffect, useState, type ReactNode } from 'react';
import { amountText } from 'vizfootprint/def';
import { useEmphasis } from '../../report/emphasis.js';
import type { WorkspaceFigure } from './citation.js';

/** Subscribe at the resolver, so emphasis rechecks grants. Never transfer
 * a position to a different citation, order or newly authorized pair. */
export function useFigureEmphasis(key: string) {
  const emphasis = useEmphasis();
  const { dismiss } = emphasis;
  const [previous, remember] = useState(key);
  useEffect(() => {
    if (previous !== key) {
      dismiss();
      remember(key);
    }
  }, [previous, key, dismiss]);
  return { ...emphasis, active: previous === key ? emphasis.active : null };
}

export function FigurePhrase({ figure, index, emphasis, target = figure.label }: {
  figure: WorkspaceFigure;
  index: number;
  emphasis: ReturnType<typeof useFigureEmphasis>;
  target?: string;
}) {
  const { active, activeButton, enter, leave, dismiss } = emphasis;
  const current = index === active;
  const exit = () => leave('pointer', index);
  return <button type="button" className="vzf-phrase vzf-story-phrase" ref={current ? activeButton : undefined}
    data-vzf="inline-phrase" aria-description={`Highlights the cited marks in ${target}`}
    aria-pressed={current} data-hovered={current ? 'all' : undefined}
    onPointerEnter={() => enter('pointer', index)} onPointerLeave={exit} onPointerCancel={exit}
    onFocus={() => enter('focus', index)} onBlur={() => leave('focus', index)}
    onClick={event => event.currentTarget.focus()}
    onKeyDown={event => {
      if (event.key === 'Escape') { dismiss(); event.currentTarget.blur(); }
    }}>{figure.phrase}</button>;
}

export function FigureCaption({ figure, children }: { figure: WorkspaceFigure; children: ReactNode }) {
  return <figcaption>
    <strong>{figure.label}</strong>{' '}{children}
    <div>{figure.measure} · {amountText(figure.value, figure.unit)}</div>
    <small>{figure.period} · {figure.filters || 'Filters not recorded'}</small>
  </figcaption>;
}
