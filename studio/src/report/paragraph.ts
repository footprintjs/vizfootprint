import type { ReportParagraph } from './FindingReport.js';
import type { InlineFindingProps, ParagraphLayout } from './inlineEvidence.js';

/** A reused paragraph may carry stale reader props. Only presentation and
 * the approved chart inventory are local to an individual finding. */
export function paragraphProps(
  shared: Omit<InlineFindingProps, 'noteCommitId' | 'id'>,
  { id, noteCommitId, charts, layout, columns, stickyTop, repeat }: ReportParagraph,
): InlineFindingProps {
  return {
    id, noteCommitId, charts: charts ?? shared.charts,
    session: shared.session, access: shared.access, signal: shared.signal, agentName: shared.agentName,
    layout: layout ?? shared.layout, columns: columns ?? shared.columns,
    stickyTop: stickyTop ?? shared.stickyTop, repeat: repeat ?? shared.repeat,
  };
}

// Grid decisions follow the actual reading column, even in a narrow panel on a wide page.
export function grid(columns: number) {
  return {
    display: 'grid', gap: '1rem', alignItems: 'center',
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, max(19rem, (100% - ${columns - 1}rem) / ${columns})), 1fr))`,
  };
}

export function besideParagraph(count: number, layout: ParagraphLayout['layout']) {
  return layout === 'beside' || (layout !== 'below' && count === 1);
}
