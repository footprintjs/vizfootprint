import { foldStateAt, PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import { isNoteSubject } from 'vizfootprint/prose';
import { branchPathOf, currentNoteCitationGrant, type InteractionSession } from 'vizfootprint/session';
import type { ReportParagraph } from './FindingReport.js';
import type { InlineStoryOptions } from './inlineEvidence.js';

/**
 * Read the active head as authored, once per held note, in first-written order.
 * Keep the last slot edit even if it removed one half of a two-slot finding.
 * A reader cannot use this helper to copy a host definition or its data.
 */
export function reportFromNotes(
  session: InteractionSession, access: InlineStoryOptions['access'],
): readonly ReportParagraph[] {
  const grant = currentNoteCitationGrant(session, access);
  if (!grant) throw new Error('The report is unavailable for this reader.');
  const head = session.head;
  const records = branchPathOf(session.commits('anywhere'), head);
  const held = new Set<string>();
  for (const entry of foldStateAt(records, head).values()) {
    if (entry.kind === 'prose' && isNoteSubject(entry.viewId)) held.add(PROSE_VIEW_PREFIX + entry.viewId);
  }
  const latest = new Map<string, string>();
  for (const step of records) {
    if (held.has(step.viewId) && (step.field === 'title' || step.field === 'caption')) {
      latest.set(step.viewId, step.id);
    }
  }
  return Array.from(latest.values(), noteCommitId => ({ noteCommitId }));
}
