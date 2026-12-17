import type { StoryRefAt, StoryDroppedReason, StoryRef, StoryDroppedRef } from './types.js';
import type { ProseRefView } from '../../adapter/types.js';
import type { Spine, SlotRefs } from './spine.js';
import { bookmarkByRef } from '../../history/presentBookmark.js';
import type { ProseSlot } from 'vizfootprint/prose';

/** What a ref landed on: a place on the spine (absent for a saved picture, which stands at none), or the reason it could not be landed. */
type Landing = { readonly at?: StoryRefAt } | { readonly reason: StoryDroppedReason };

/**
 * Land ONE ref on the spine. A projection, never a second door: the session
 * judged this ref against the branch the words were written on when they were
 * described, and nothing here re-validates it — this only asks where, in a post
 * that tells one lineage, the thing it names now stands.
 */
function land(ref: ProseRefView, spine: Spine): Landing {
  if (ref.commit !== undefined) {
    const at = spine.spot.get(ref.commit);
    if (at !== undefined) return { at };
    if (spine.lineage.has(ref.commit)) return { reason: 'untold' }; // on the spine, past the last bookmark
    return { reason: spine.held.has(ref.commit) ? 'off-path' : 'not-held' };
  }
  if (ref.bookmark !== undefined) {
    const found = bookmarkByRef(spine.bookmarks, ref.bookmark); // the ONE ref→record lookup (id first, then label)
    if (found === undefined) return { reason: 'not-held' };
    const key = spine.section.get(found);
    return key === undefined ? { reason: 'off-path' } : { at: { section: key } };
  }
  // a saved picture — a ref carries exactly one target, so this one names a picture.
  // It is dashboard-wide LOGIC and stands at no moment on the spine: carried without a position, or dropped once it is gone.
  return spine.saved.has(ref.saved as string) ? {} : { reason: 'not-held' };
}

/** The refs of the words shown in `slots` (a section's, or a note's), landed: the ones the story can honour, and the ones it names as dropped. Both absent when empty. */
export function landAll(carried: SlotRefs, slots: readonly ProseSlot[], spine: Spine): { readonly refs?: readonly StoryRef[]; readonly dropped?: readonly StoryDroppedRef[] } {
  const refs: StoryRef[] = [];
  const dropped: StoryDroppedRef[] = [];
  for (const slot of slots) {
    for (const ref of carried[slot] ?? []) {
      const landing = land(ref, spine);
      if ('reason' in landing) dropped.push({ slot, ...ref, reason: landing.reason });
      else refs.push({ slot, ...ref, ...landing });
    }
  }
  return { ...(refs.length > 0 ? { refs } : {}), ...(dropped.length > 0 ? { dropped } : {}) };
}
