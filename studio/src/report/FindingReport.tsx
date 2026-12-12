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
  readonly paragraphs: readonly ReportParagraph[];
}

/** Each paragraph owns its own figure instances, even for the same native chart. */
export function FindingReport({ paragraphs, ...shared }: FindingReportProps): JSX.Element {
  return (
    <div data-vzf="inline-story">
      {paragraphs.length === 0 && <p role="status">This story has no saved findings.</p>}
      {paragraphs.map(({ noteCommitId, charts, ...layout }, i) => (
        <InlineFinding key={JSON.stringify([noteCommitId, i])} {...shared} {...layout}
          noteCommitId={noteCommitId} charts={charts ?? shared.charts} />
      ))}
    </div>
  );
}
