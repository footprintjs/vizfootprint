import type { JSX } from 'react';
import { amountText } from 'vizfootprint/def';
import { useState, useEffect } from 'react';
import { useEmphasis } from '../../report/emphasis.js';
import { draw, FigureBoundary } from './FigureBoundary.js';
import { verifyFigure, type ResolveFigure, type WorkspaceCitation, type WorkspaceFigure } from './citation.js';
import { useFigures } from './useFigures.js';

export type ComparisonPins = readonly [WorkspaceCitation, WorkspaceCitation];

export interface PinnedComparisonProps {
  readonly citations: ComparisonPins;
  readonly resolve: ResolveFigure;
  /** A host-verified relation between the two cited marks. Omit for independent emphasis. */
  readonly relation?: string;
  /** A user request. Reauthorize both pins together before persisting either snapshot. */
  readonly onSave?: (pins: ComparisonPins) => void;
  readonly saving?: boolean;
}

const unavailable = <p role="status">Comparison unavailable. Check both sources and try again.</p>;

function identity(figure: WorkspaceFigure) {
  const { citation, value, label, phrase, filters, measure, unit, period } = figure;
  return JSON.stringify([citation, value, label, phrase, filters, measure, unit, period]);
}

/** Read-only comparison of two detached charts. The host owns the underlying sessions. */
export function PinnedComparison(props: PinnedComparisonProps): JSX.Element {
  const pair = useFigures(props.citations, props.resolve);
  // Subscribe here, so pointer and keyboard changes also recheck both grants.
  const emphasis = useEmphasis();
  const key = JSON.stringify([pair.map(figure => figure && identity(figure)), props.relation]);
  const [previous, remember] = useState(key);
  const { dismiss } = emphasis;
  useEffect(() => {
    if (previous !== key) {
      dismiss();
      remember(key);
    }
  }, [previous, key, dismiss]);
  const [left, right] = pair;
  if (pair.length !== 2 || !left || !right || JSON.stringify(left.citation) === JSON.stringify(right.citation)) {
    return unavailable;
  }
  return <Pair key={key} {...props} figures={[left, right]}
    emphasis={{ ...emphasis, active: previous === key ? emphasis.active : null }} />;
}

function Pair({ figures, resolve, relation, onSave, saving, emphasis }: PinnedComparisonProps & {
  emphasis: ReturnType<typeof useEmphasis>;
  figures: readonly [WorkspaceFigure, WorkspaceFigure];
}) {
  const [failed, fail] = useState(false);
  const { active, activeButton, enter, leave, dismiss } = emphasis;
  const pictures = figures.map((figure, i) => draw(figure, active === i || (!!relation && active !== null)));
  if (failed || !pictures[0] || !pictures[1]) return unavailable;

  function save() {
    const pins: ComparisonPins = Object.freeze([figures[0].citation, figures[1].citation]);
    const checked = pins.map(pin => verifyFigure(pin, resolve));
    if (checked.some((figure, i) => !figure || figure.signal?.aborted || figures[i]!.signal?.aborted ||
      identity(figure) !== identity(figures[i]!))) {
      fail(true);
      return;
    }
    onSave!(pins);
  }

  return <FigureBoundary onFailure={() => fail(true)}>
    <section data-vzf="pinned-comparison" aria-label="Pinned charts">
      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))' }}>
        {pictures.map((picture, i) => {
          const { figure, chart } = picture!;
          return <figure key={i} style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>
            <figcaption>
              <strong>{figure.label}</strong>{' '}
              <button type="button" className="vzf-phrase" ref={active === i ? activeButton : undefined}
                data-hovered={active === i ? 'all' : undefined}
                onPointerEnter={() => enter('pointer', i)} onPointerLeave={() => leave('pointer', i)}
                onPointerCancel={() => leave('pointer', i)}
                onFocus={() => enter('focus', i)} onBlur={() => leave('focus', i)}
                onClick={event => event.currentTarget.focus()}
                onKeyDown={event => {
                  if (event.key === 'Escape') { dismiss(); event.currentTarget.blur(); }
                }}>{figure.phrase}</button>
              <div>{figure.measure} · {amountText(figure.value, figure.unit)}</div>
              <small>{figure.period} · {figure.filters || 'Filters not recorded'}</small>
            </figcaption>
            {chart}
          </figure>;
        })}
      </div>
      {relation && <p data-vzf="comparison-relation">{relation}</p>}
      {onSave && <button type="button" disabled={saving} onClick={save}>Save comparison to Story</button>}
    </section>
  </FigureBoundary>;
}
