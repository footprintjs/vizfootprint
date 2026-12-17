import { lazy, Suspense, type JSX, type ReactNode } from 'react';
import { FindingReport, type FindingReportProps, type ReportParagraph } from './FindingReport.js';

interface Navigation {
  /** Zero-based. The host accepts navigation by updating this prop. */
  readonly index: number;
  readonly onIndexChange: (index: number) => void;
  readonly actions?: ReactNode;
  readonly pageClassName?: string;
  readonly toolsClassName?: string;
  /** The noun used when announcing the current slide. Defaults to “Step”. */
  readonly stepLabel?: string;
}

export type ReportReaderProps = FindingReportProps & (
  | ({ readonly mode: 'slides' } & Navigation)
  | ({ readonly mode: 'read' } & Partial<Navigation>)
);

// Keep the page module out of the ordinary report's load path.
type Step = { id: string; paragraph: ReportParagraph };
const Slides = lazy(async () => ({ default: (await import('vizfootprint-ui/story/page')).StorySlides<Step> }));

/** A controlled presentation of the same findings, grants and chart registrations. */
export function ReportReader({
  mode, index, onIndexChange, actions, pageClassName, toolsClassName, stepLabel, ...report
}: ReportReaderProps): JSX.Element {
  if (mode === 'read') return <FindingReport {...report} />;

  // The same note can appear twice. A distinct slide remounts its evidence
  // and highlights without replacing the keyboard-focused slide viewport.
  const steps = report.paragraphs.map((paragraph, i) => ({
    id: JSON.stringify([paragraph.noteCommitId, paragraph.id ?? i]), paragraph,
  }));
  return (
    <Suspense fallback={<p role="status">Opening slides…</p>}>
      <Slides steps={steps} index={index} onIndexChange={onIndexChange} actions={actions}
        pageClassName={pageClassName} toolsClassName={toolsClassName} stepLabel={stepLabel}
        empty={<FindingReport {...report} />}
        renderStep={({ paragraph }) => <FindingReport {...report} paragraphs={[paragraph]} />} />
    </Suspense>
  );
}
