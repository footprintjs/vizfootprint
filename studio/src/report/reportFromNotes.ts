import { foldStateAt, PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import { isNoteSubject, NOTE_PROSE_PREFIX } from 'vizfootprint/prose';
import { branchPathOf, currentNoteCitationGrant, type InteractionSession } from 'vizfootprint/session';
import type { ReportParagraph } from './FindingReport.js';
import type { InlineStoryOptions } from './inlineEvidence.js';

export interface ReportNoteOptions {
  /** Narrow held notes by logical ID (the ID returned by viz.note), after authorization. */
  readonly include?: (noteId: string) => boolean;
}

/**
 * Read the active head as authored, once per held note, in first-written order.
 * Keep the last slot edit even if it removed one half of a two-slot finding.
 * A reader cannot use this helper to copy a host definition or its data.
 */
export function reportFromNotes(
  session: InteractionSession, access: InlineStoryOptions['access'],
  { include }: ReportNoteOptions = {},
): readonly ReportParagraph[] {
  const grant = currentNoteCitationGrant(session, access);
  if (!grant) throw new Error('The report is unavailable for this reader.');
  const { revision, reader } = grant;
  const { head } = session;
  const cursor = session.cursor();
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
  const paragraphs: ReportParagraph[] = [];
  for (const [address, noteCommitId] of latest) {
    if (include) {
      const keep = include(address.slice(PROSE_VIEW_PREFIX.length + NOTE_PROSE_PREFIX.length));
      if (currentNoteCitationGrant(session, access) !== grant || grant.reader !== reader || grant.revision !== revision ||
          session.head !== head || session.cursor() !== cursor) {
        throw new Error('The report changed while it was being prepared.');
      }
      if (keep !== true) continue;
    }
    paragraphs.push({ noteCommitId });
  }
  return paragraphs;
}
