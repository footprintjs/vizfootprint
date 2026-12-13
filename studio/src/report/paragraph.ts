import type { ReportParagraph } from './FindingReport.js';
import type { InlineFindingProps } from './inlineEvidence.js';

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
