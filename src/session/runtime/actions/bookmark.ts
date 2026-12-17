import type { Actor, Cause } from '../../../cause/index.js';
import { stampCause } from '../../stampCause.js';
import type { BookmarkView, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { reject } from '../changes/refusal.js';

export function doBookmark(session: LiveSession,
  label: string,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
): DispatchResult {
  // R12: the label is validated as inert data — a non-empty, length-capped
  // string, stored VERBATIM and never parsed or dispatched on.
  if (typeof label !== 'string' || label.trim().length === 0) {
    return reject(session, 'bookmark', intent, session.gapLedger.file('guard-failed', 'bookmark', 'bookmark label must be a non-empty string', ''), as);
  }
  if (label.length > 200) {
    return reject(session, 'bookmark', intent, session.gapLedger.file('guard-failed', 'bookmark', 'bookmark label too long (max 200 chars)', label.slice(0, 40)), as);
  }
  // A bookmark is a NAME ON THE MOMENT the cursor stands on. It lands NO
  // commit and starts no branch (before this it landed a `bookmark:` commit,
  // which put a step on the rail and forked the path when named from the
  // past). The cause still says who named it.
  const stamped = stampCause(cause, 'bookmark', as);
  const made = session.bookmark(label, undefined, stamped.requestedBy);
  if (!made.ok) return reject(session, 'bookmark', intent, session.gapLedger.file('guard-failed', 'bookmark', made.rejected, label.slice(0, 40)), as);
  const bookmark = session.bookmarkViews().find((c) => c.id === made.bookmark.id) as BookmarkView;
  return { ok: true, verb: 'bookmark', intent, bookmark };
}
