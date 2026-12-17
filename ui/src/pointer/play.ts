/**
 * THE ORDER OF PLAY. The arrow glides to the place, performs the gesture
 * there, and the act lands at the press, so the picture and the record agree.
 * Nothing is drawn here (the stage draws) and nothing is read from the page
 * (the `Where` port reads it): this file only decides what happens when. Its
 * defaults are the page's (`ownStage`, `whereOnPage`), made at first use.
 *
 *  1. take the pointer over (an older play or wait ends `overtaken`);
 *  2. a stop is registered before any wait, so it is seen at any moment;
 *  3. ask the place (brought into view first): none, or not seen → said, landed with the sentence;
 *  4. no glide (reduced motion, `instant`, no frame source) → a short highlight on the place (`shown`), landed;
 *  5. glide to where the gesture begins; drag across the place, or rest on the spot;
 *  6. ask the place AGAIN: moved, gone or covered → nothing pressed, landed with the sentence;
 *  7. the press (`pressed`; a `point` is highlighted, `shown`), and `land` at that moment.
 *
 * A play handed `stale` asks it just before the act is drawn as done (the press, or a highlight with no
 * gesture, steps 4 and 7): true → nothing is drawn as done, it ends `moved` in its own sentence, and it does
 * not land. A wait handed `until` holds the pointer at the place until that settles.
 *
 * THE LAW OF LIVENESS. An act is live until it is stopped (its signal,
 * `clear()`, `dispose()`) or overtaken (another act begins). After every await,
 * and after every call into the host (its stage, its `Where`, its `announce`,
 * its speed and reduced-motion questions, its frame source's clock and
 * request), liveness is asked again before anything more is asked, drawn,
 * announced or landed. An act's end cancels its motion at once, and a
 * cancelled motion's frame returns at its top (`animate`), so no frame of an
 * ended act draws. A stopped or overtaken act never lands; every other end
 * lands unless the host says otherwise (`landOn`). The stop listener is
 * removed on every way out, and before `land` is awaited: a stop cannot
 * un-land an act.
 *
 * A HOST CALL THAT THROWS ENDS THE ACT (`failed`): nothing more is drawn or
 * landed, the stage is cleared if it can be (a throw from that clear is let
 * go: the first error wins), the listener and the motion's frame are let go,
 * and the act answers by throwing the port's own error.
 */
export { SAME_PLACE, LANDS_ON } from './play/targets.js';
export { createPointer } from './play/playback.js';
