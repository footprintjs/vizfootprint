import type { JSX } from 'react';
import { useState } from 'react';
import { FigureCaption, FigurePhrase, useFigureEmphasis } from './FigureCaption.js';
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
  const key = JSON.stringify([pair.map(figure => figure && identity(figure)), props.relation]);
  const emphasis = useFigureEmphasis(key);
  const [left, right] = pair;
  if (pair.length !== 2 || !left || !right || JSON.stringify(left.citation) === JSON.stringify(right.citation)) {
    return unavailable;
  }
  return <Pair key={key} {...props} figures={[left, right]} emphasis={emphasis} />;
}

function Pair({ figures, resolve, relation, onSave, saving, emphasis }: PinnedComparisonProps & {
  emphasis: ReturnType<typeof useFigureEmphasis>;
  figures: readonly [WorkspaceFigure, WorkspaceFigure];
}) {
  const [failed, fail] = useState(false);
  const { active } = emphasis;
  const target = relation ? figures.map(figure => figure.label).join(' and ') : undefined;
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
            <FigureCaption figure={figure}>
              <FigurePhrase figure={figure} index={i} emphasis={emphasis} target={target} />
            </FigureCaption>
            {chart}
          </figure>;
        })}
      </div>
      {relation && <p data-vzf="comparison-relation">{relation}</p>}
      {onSave && <button type="button" disabled={saving} onClick={save}>Save comparison to Story</button>}
    </section>
  </FigureBoundary>;
}
