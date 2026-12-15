import { phraseRanges } from './phrases.js';
import { type ReactNode, lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { useEmphasis } from '../../report/emphasis.js';
import { draw, FigureBoundary } from './FigureBoundary.js';
import { comparison } from './compare.js';
import { verifyFigure, type ResolveFigure, type WorkspaceSlide } from './citation.js';

export interface WorkspaceStoryProps {
  readonly slides: readonly WorkspaceSlide[];
  readonly index: number;
  readonly onIndexChange: (index: number) => void;
  /** Synchronous, read-only lookup under the current grant. Return undefined on denial. */
  readonly resolve: ResolveFigure;
}

const Slides = lazy(async () => ({ default: (await import('vizfootprint-ui/story/page')).StorySlides<WorkspaceSlide> }));

/** Reuses Studio's slide navigation. No reference to a live cursor or action port. */
export function WorkspaceStory({ slides, index, onIndexChange, resolve }: WorkspaceStoryProps): JSX.Element {
  return (
    <Suspense fallback={<p role="status">Opening slides…</p>}>
      <Slides steps={slides} index={index} onIndexChange={onIndexChange} stepLabel="Slide"
        empty="No saved findings yet." renderStep={slide => <Finding slide={slide} resolve={resolve} />} />
    </Suspense>
  );
}

function useFigures(slide: WorkspaceSlide, resolve: ResolveFigure) {
  const held = slide.citations.map(pin => verifyFigure(pin, resolve));
  // An earlier figure can retire during a later lookup or before subscription.
  const grants = new Set(held.map(figure => figure?.signal));
  // Include refused slots too. Once a signal has aborted, a fresh lookup may
  // omit it entirely. In both cases that position must stay unavailable.
  const snapshot = () => held.map(figure => figure && !figure.signal?.aborted ? '1' : '0').join('');
  const visible = useSyncExternalStore(notify => {
    for (const signal of grants) signal?.addEventListener('abort', notify);
    return () => { for (const signal of grants) signal?.removeEventListener('abort', notify); };
  }, snapshot, snapshot);
  return held.map((figure, i) => visible[i] === '1' ? figure : undefined);
}

export function Finding({ slide, resolve, inline = false }: { slide: WorkspaceSlide; resolve: ResolveFigure; inline?: boolean }) {
  // Read again on each emphasis change, even if the host has not rerendered.
  const figures = useFigures(slide, resolve);
  const emphasis = useEmphasis();
  const { active: target, dismiss } = emphasis;
  // Never inherit a position from an earlier order or an older set of grants.
  const key = JSON.stringify(figures.map(figure => figure?.citation));
  const [shown, setShown] = useState(key);
  const active = shown === key ? target : null;
  useEffect(() => {
    if (key !== shown) {
      dismiss();
      setShown(key);
    }
  }, [key, shown, dismiss]);
  return <Pictures key={key} inline={inline} text={slide.text} figures={figures} emphasis={emphasis} active={active} />;
}

function Pictures({ text, figures, emphasis, active, inline }: {
  inline: boolean;
  text: string;
  figures: ReturnType<typeof useFigures>;
  emphasis: ReturnType<typeof useEmphasis>;
  active: number | null;
}) {
  const { activeButton, enter, leave, dismiss } = emphasis;
  const [failed, setFailed] = useState<readonly number[]>([]);
  const pictures = figures.map((figure, i) => figure && !failed.includes(i) ? draw(figure, i === active) : undefined);
  const difference = comparison(pictures.map(picture => picture?.figure));
  function link(i: number) {
    const { figure } = pictures[i]!;
    const exit = () => leave('pointer', i);
    return <button key={i} type="button" className="vzf-phrase vzf-story-phrase" ref={i === active ? activeButton : undefined}
      data-vzf="inline-phrase" aria-description={`Highlights the cited marks in ${figure.label}`}
      data-hovered={i === active ? 'all' : undefined}
      onPointerEnter={() => enter('pointer', i)} onPointerLeave={exit} onPointerCancel={exit}
      onFocus={() => enter('focus', i)} onBlur={() => leave('focus', i)}
      onClick={event => event.currentTarget.focus()}
      onKeyDown={event => {
        if (event.key === 'Escape') { dismiss(); event.currentTarget.blur(); }
      }}>{figure.phrase}</button>;
  }

  const complete = pictures.length > 0 && pictures.every(Boolean);
  const ranges = inline && complete ? phraseRanges(text, pictures.map(p => p!.figure.phrase)) : [];
  const words: ReactNode[] = [];
  let offset = 0;
  for (const { index, start, end } of ranges) {
    words.push(text.slice(offset, start), link(index));
    offset = end;
  }
  words.push(text.slice(offset));
  const beside = inline && pictures.length === 1;
  return (
    <article data-vzf="workspace-finding" style={{ overflowWrap: 'anywhere', lineHeight: 1.5,
      ...(beside && { display: 'grid', gap: '1rem', alignItems: 'center',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))' }) }}>
      {complete ? <p>{words}</p> : <p role="status">The complete finding is unavailable.</p>}
      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))' }}>
        {pictures.map((picture, i) => {
          if (!picture) return <p role="status" key={i}>Saved figure {i + 1} is unavailable.</p>;
          const { figure, chart } = picture;
          return (
            <FigureBoundary key={i} onFailure={() => setFailed(previous => [...previous, i])}>
              <figure style={{ margin: 0, minWidth: 0 }}>
                <figcaption>
                  <strong>{figure.label}</strong>{' '}
                  {!ranges.some(range => range.index === i) && link(i)}
                  <div>{figure.measure} · {figure.value} {figure.unit}</div>
                  <small>{figure.period} · {figure.filters || 'Filters not recorded'}</small>
                </figcaption>
                {chart}
              </figure>
            </FigureBoundary>
          );
        })}
      </div>
      {difference && <p>{difference}</p>}
    </article>
  );
}
