import type { JSX } from 'react';
import { besideParagraph, grid } from '../../report/paragraph.js';
import { phraseParts } from './phrases.js';
import { lazy, Suspense, useState } from 'react';
import { FigureCaption, FigurePhrase, useFigureEmphasis } from './FigureCaption.js';
import { draw, FigureBoundary } from './FigureBoundary.js';
import { comparison } from './compare.js';
import { useFigures } from './useFigures.js';
import type { ResolveFigure, WorkspaceSlide } from './citation.js';

export interface WorkspaceStoryProps {
  readonly slides: readonly WorkspaceSlide[];
  readonly index: number;
  readonly onIndexChange: (index: number) => void;
  /** Synchronous, read-only lookup under the current grant. Return undefined on denial. */
  readonly resolve: ResolveFigure;
}

const Slides = lazy(async () => ({ default: (await import('vizfootprint/ui/story/page')).StorySlides<WorkspaceSlide> }));

/** Reuses Studio's slide navigation. No reference to a live cursor or action port. */
export function WorkspaceStory({ slides, index, onIndexChange, resolve }: WorkspaceStoryProps): JSX.Element {
  return (
    <Suspense fallback={<p role="status">Opening slides…</p>}>
      <Slides steps={slides} index={index} onIndexChange={onIndexChange} stepLabel="Slide"
        empty="No saved findings yet." renderStep={slide => <Finding slide={slide} resolve={resolve} />} />
    </Suspense>
  );
}

export function Finding({ slide, resolve, inline = false }: { slide: WorkspaceSlide; resolve: ResolveFigure; inline?: boolean }) {
  // Read again on each emphasis change, even if the host has not rerendered.
  const figures = useFigures(slide.citations, resolve);
  const key = JSON.stringify(figures.map(figure => figure?.citation));
  const emphasis = useFigureEmphasis(key);
  return <Pictures key={key} inline={inline} text={slide.text} figures={figures} emphasis={emphasis} />;
}

function Pictures({ text, figures, emphasis, inline }: {
  inline: boolean;
  text: string;
  figures: ReturnType<typeof useFigures>;
  emphasis: ReturnType<typeof useFigureEmphasis>;
}) {
  const { active } = emphasis;
  const [failed, setFailed] = useState<readonly number[]>([]);
  const pictures = figures.map((figure, i) => figure && !failed.includes(i) ? draw(figure, i === active) : undefined);
  const difference = comparison(pictures.map(picture => picture?.figure));
  function link(index: number) {
    return <FigurePhrase key={index} index={index} figure={pictures[index]!.figure} emphasis={emphasis} />;
  }

  const complete = pictures.length > 0 && pictures.every(Boolean);
  const parts = phraseParts(text, inline && complete ? pictures.map(p => p!.figure.phrase) : []);
  const words = parts.map(part => part.index === undefined ? part.text : link(part.index));
  const beside = besideParagraph(pictures.length, inline ? 'auto' : 'below');
  return (
    <article data-vzf="workspace-finding" style={{ overflowWrap: 'anywhere', lineHeight: 1.5,
      ...(beside && grid(2)) }}>
      {complete ? <p>{words}</p> : <p role="status">The complete finding is unavailable.</p>}
      <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))' }}>
        {pictures.map((picture, i) => {
          if (!picture) return <p role="status" key={i}>Saved figure {i + 1} is unavailable.</p>;
          const { figure, chart } = picture;
          return (
            <FigureBoundary key={i} onFailure={() => setFailed(previous => [...previous, i])}>
              <figure style={{ margin: 0, minWidth: 0 }}>
                <FigureCaption figure={figure}>
                  {!parts.some(part => part.index === i) && link(i)}
                </FigureCaption>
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
