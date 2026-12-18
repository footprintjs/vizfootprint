import type { JSX } from 'react';
import { useState } from 'react';
import { createEmphasis, ReportEmphasis } from '../../report/emphasis.js';
import { Finding, type WorkspaceStoryProps } from './WorkspaceStory.js';

export type WorkspaceArticleProps = Pick<WorkspaceStoryProps, 'slides' | 'resolve'>;

/** Read the saved findings together. A paragraph has no handle to the live dashboard. */
export function WorkspaceArticle({ slides, resolve }: WorkspaceArticleProps): JSX.Element {
  const [emphasis] = useState(createEmphasis);
  return <ReportEmphasis.Provider value={emphasis}>
    <div data-vzf="workspace-article" style={{ display: 'grid', gap: '2rem', minWidth: 0 }}>
      {slides.length === 0 && <p role="status">No saved findings yet.</p>}
      {slides.map(slide => <Finding key={slide.id} slide={slide} resolve={resolve} inline />)}
    </div>
  </ReportEmphasis.Provider>;
}
