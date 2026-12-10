/**
 * The OFFER: what this dashboard can be acted on with, and the one id that says
 * the cursor an offer was issued at.
 *
 * Two functions, and the interesting thing is the LINE BETWEEN them. The list
 * does not move with the cursor — a view's voice is declared, and declaring it
 * again on every act would be N copies of one fact churning as one. The
 * position moves constantly, so it rides ONCE, beside the list, as a stamp.
 * That split is why `offers` stopped being the largest churning item in a
 * served answer (see [`../agent/README.md`](../agent/README.md), clause 4), and
 * it is the reason these two live in one small module rather than being folded
 * back into the projection that serves them: keeping them adjacent is what
 * stops the stamp being pushed back down onto each row by someone who has not
 * read that clause.
 *
 * The JUDGE stays in the session, deliberately. `offerGuard` files a typed gap
 * and needs the ledger; these two only compute. So this module is what a guard
 * compares against, never the guard itself. The same holds for the third,
 * `movedWhileRunning`: the words of an act whose position moved while it ran,
 * never the judgement that it did.
 */
import type { LinkGraph } from '../links/index.js';
import { ENCODING_KIND } from '../links/index.js';
import type { Offer } from './types.js';

export { isEarlierOfferStamp } from '../earlier/index.js';

/**
 * Layer 4, the OFFER (ruling 8): every (view, emission kind) of this
 * dashboard that reads rows of its own — a view's voice is declared, it does
 * not move. A FRAME (`LinkView.frame`) is skipped: its own address reads
 * nothing and the door would refuse a dispatch there, so its layers offer its
 * voice instead, each under its own address. The tool list stays byte-stable:
 * the offer is data in the answer, never a new tool. The view's `does`
 * sentence rides once, on `views[]`, not per offer.
 *
 * This list does NOT move with the cursor. The POSITION rides once, beside
 * it, as {@link offerStampOf} — see the note there for why.
 */
export function offersOf(views: LinkGraph['views']): Offer[] {
  const out: Offer[] = [];
  for (const view of views) {
    // THE FRAME IS ITS LAYERS (../def/README.md "Layers" law 6a): a frame's OWN
    // address reads no rows, so the session refuses a dispatch there — an
    // offer at it would be a promise the door breaks. Its `voice` is not lost:
    // each layer carries the SAME voice under its own address (`../def/layers.ts`
    // · `layerLinkViewOf`), and that entry's own pass through this loop already
    // lists it — this is a skip, never a narrowing of what gets offered.
    if (view.frame !== undefined) continue;
    for (const kind of view.voice) {
      if (kind === ENCODING_KIND) continue; // a binding is followed through an edge, never acted on as an emission
      out.push({ viewId: view.viewId, kind });
    }
  }
  return out;
}

/** The empty position and session-minted commit IDs each have a short spelling.
 * Replay also accepts other record IDs. Give those a separate prefix and quote
 * their exact text, including control characters, so every cursor is distinct.
 */
export function offerStampOf(cursor: string | null): string {
  if (cursor === null) return 'o-root';
  return /^s[1-9][0-9]*$/.test(cursor) ? `o-${cursor}` : `o-id:${JSON.stringify(cursor)}`;
}

/**
 * The one sentence of an act the history moved under while it ran: the position
 * it read the session at, where the session stands now, and what did not land
 * (`nothing landed` for one act; a gesture of several acts names its rest). The
 * session judges the move (`InteractionSession` · `heldGuard`); this only words it.
 */
export function movedWhileRunning(readAt: string | null, now: string | null, what = 'nothing landed'): string {
  return `the history moved while this act ran: it read the session at ${offerStampOf(readAt)}, and the session now stands at ${offerStampOf(now)}, so ${what} — run it again`;
}
