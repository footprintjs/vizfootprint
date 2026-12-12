import { useState } from 'react';
import { createEmphasis, ReportEmphasis } from './emphasis.js';
import type { ReportTemplate } from './ReportTemplatePicker.js';
import { InlineFinding } from './InlineFinding.js';
import type { InlineFindingProps, InlineStoryOptions, ParagraphLayout } from './inlineEvidence.js';

export interface ReportParagraph extends ParagraphLayout {
  readonly id?: string;
  /** Commit writing the saved paragraph, in reading order. */
  readonly noteCommitId: string;
  /** Optional authorized figures specific to this paragraph. */
  readonly charts?: InlineStoryOptions['charts'];
}

export interface FindingReportProps extends Omit<InlineFindingProps, 'noteCommitId' | 'id'> {
  readonly template?: ReportTemplate;
  readonly paragraphs: readonly ReportParagraph[];
}

/** Each paragraph owns its own figure instances, even for the same native chart. */
export function FindingReport({ paragraphs, template, ...shared }: FindingReportProps): JSX.Element {
  const [emphasis] = useState(createEmphasis);
  // Templates only affect placement. Never replace the note, repeat policy or chart registry.
  const defaults = template === 'scroll' ? { layout: 'sticky' as const } : {};
  const placement = template === 'column' ? { layout: 'below' as const, columns: 1 as const }
    : template === 'compare' ? { layout: 'below' as const } : {};
  return (
    <ReportEmphasis.Provider value={emphasis}>
      <div data-vzf="inline-story" data-template={template}
        style={template === 'column' ? { maxWidth: '42rem', marginInline: 'auto' } : undefined}>
        {paragraphs.length === 0 && <p role="status">This story has no saved findings.</p>}
        {paragraphs.map(({ noteCommitId, charts, ...layout }, i) => (
          <InlineFinding key={JSON.stringify([noteCommitId, i])} {...defaults} {...shared} {...layout} {...placement}
            noteCommitId={noteCommitId} charts={charts ?? shared.charts} />
        ))}
      </div>
    </ReportEmphasis.Provider>
  );
}
