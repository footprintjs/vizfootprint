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
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { playRows } from './actPlaces/rows.js';
import { drawsNothing, ownStage, type DomStage } from './domStage.js';
import { animate, hostFrames, hostReducedMotion, TIMES, type Motion } from './motion.js';
import type { FrameSource, LandingStatus, Placement, PlayOptions, PlayResult, Pointer, PointerOptions, PointerStage, PointResult, Speed, Spot, WaitOptions, WaitResult } from './types.js';
import { whereOnPage } from './where.js';
import { said } from './words.js';

/** How far, in CSS pixels, a place may be from where the arrow was sent and still be the same place. */
export const SAME_PLACE = 2;

/** Every end of a play after which the act lands by default: all but `stopped` and `overtaken`, which never land. */
export const LANDS_ON: readonly LandingStatus[] = ['pressed', 'shown', 'no-place', 'not-seen', 'moved'];

const near = (a: ScreenPoint, b: ScreenPoint): boolean => Math.abs(a.x - b.x) <= SAME_PLACE && Math.abs(a.y - b.y) <= SAME_PLACE;

type Found = Extract<Spot, { readonly found: true }>;

/** The rectangle a drag has grown when the arrow is at `at`: from where it began to the arrow, and across the whole place on the axis it does not move along. */
function grown(spot: Found, at: ScreenPoint): ScreenBox {
  const { from, to, box } = spot;
  const [left, right] = from.x === to.x ? [box.left, box.left + box.width] : [Math.min(from.x, at.x), Math.max(from.x, at.x)];
  const [top, bottom] = from.y === to.y ? [box.top, box.top + box.height] : [Math.min(from.y, at.y), Math.max(from.y, at.y)];
  return { left, top, width: right - left, height: bottom - top };
}

/** The middle of the host's window, or `undefined` where it has none. */
function windowMiddle(): ScreenPoint | undefined {
  const { innerWidth, innerHeight } = globalThis as { innerWidth?: unknown; innerHeight?: unknown };
  return typeof innerWidth === 'number' && typeof innerHeight === 'number' ? { x: innerWidth / 2, y: innerHeight / 2 } : undefined;
}

/** One act's hold on the pointer: open while `end` is unset, then how it ended; `thrown` is the first error a host call made on its behalf. */
interface Hold {
  end?: 'stopped' | 'overtaken' | 'failed';
  thrown?: { readonly error: unknown };
  /** Told when the act ends: a wait that holds the pointer (`until`) stops waiting then. */
  wake?: () => void;
}

/** Run a host call whose throw is a second error: the first one wins, so this one is let go. */
const quietly = (call: () => void): void => {
  try {
    call();
  } catch {
    // the first error wins
  }
};

export function createPointer(options: PointerOptions = {}): Pointer {
  // the page's defaults are made at first use, so a pointer can be made where there is no page; a disposed pointer makes none
  let made: DomStage | undefined;
  let disposed = false;
  const stage = (): PointerStage => options.stage ?? (made ??= ownStage());
  let pageWhere: ReturnType<typeof whereOnPage> | undefined;
  let captionWords: string | undefined;
  const where = (placement: Placement, ask: 'first' | 'again'): Spot => {
    const owner = holding;
    const spot = (options.where ?? (pageWhere ??= whereOnPage()))(placement, ask);
    if (owner === holding && captionWords !== undefined && spot.found) stage().captionTarget?.(spot.box);
    return spot;
  };
  const frames = options.frames === undefined ? hostFrames() : options.frames;
  const reducedMotion = options.reducedMotion ?? hostReducedMotion;
  // while the stage shows a step caption, its status region is the step's one voice: the pointer adds no second message
  const announce = (text: string): void => { if (captionWords === undefined) options.announce?.(text); };
  let here: ScreenPoint | undefined = options.start;
  let holding: Hold | undefined;
  let moving: Motion | undefined;

  /**
   * End an act as `why`, and stop its motion at once. An act not yet ended is the one holding the pointer (a new act ends
   * the old one first; a finished act lets it go). True when it was still live (the caller clears the stage).
   */
  const end = (hold: Hold, why: 'stopped' | 'overtaken' | 'failed'): boolean => {
    if (hold.end !== undefined) return false;
    hold.end = why;
    holding = undefined;
    hold.wake?.();
    // taken first: the cancel is the host's, and a new act it begins keeps its own motion
    const motion = moving;
    moving = undefined;
    onBehalf(hold, () => motion?.cancel());
    return true;
  };
  /**
   * A host call made on behalf of an act that has already ended (its motion's cancel, the clear of its end): a throw is
   * kept as the act's answer (the first one wins). Every caller has ended the act first and clears the stage itself.
   */
  const onBehalf = (hold: Hold, call: () => void): void => {
    try {
      call();
    } catch (error) {
      hold.thrown ??= { error };
    }
  };
  /** An act's own host call threw: it ends with that error, the stage cleared if it still can be, and the error is its answer. */
  const failed = (hold: Hold, error: unknown): never => {
    hold.thrown ??= { error };
    if (end(hold, 'failed')) quietly(() => stage().clear());
    throw hold.thrown.error;
  };
  /** Each play, wait and point takes the pointer over: the act holding it ends `overtaken`, and the stage is cleared. */
  const begin = (hold: Hold): void => {
    if (holding !== undefined) end(holding, 'overtaken');
    holding = hold;
    stage().clear();
  };
  /** A finished act lets the pointer go: nothing ends it any more. */
  const release = (hold: Hold): void => {
    if (holding === hold) holding = undefined;
  };
  /** The frames to glide on for this act, or `null` when nothing glides. */
  const glideOn = (speed: Speed): FrameSource | null => (frames !== null && TIMES[speed].glide > 0 && !reducedMotion() ? frames : null);
  /** Words, drawn and then told to the live region, unless the drawing ended the act. */
  const show = (box: ScreenBox | null, text: string, live: () => boolean): void => {
    stage().highlight(box, text);
    if (live()) announce(text);
  };

  /** What a highlight says beside its place: the words it was given, the step's while its caption is up, or where it is. */
  const shownWords = ({ words, target }: Placement): string => words ?? captionWords ?? said.shownInPlay(target);

  /** Move the arrow to `to` over `ms`; for a drag, the band grows with it. The move stops when the act ends; the caller asks liveness once it settles. */
  async function move(source: FrameSource, to: ScreenPoint, ms: number, live: () => boolean, band?: (at: ScreenPoint) => ScreenBox): Promise<void> {
    const from = here ?? windowMiddle() ?? to;
    const motion = animate(
      source,
      ms,
      (share) => {
        here = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
        stage().arrow(here);
        // the arrow's own drawing may have ended the act: then the band is not drawn
        if (band !== undefined && live()) stage().band(band(here));
      },
      live,
    );
    // the first clock read or frame request is the host's and may have ended this act (and begun another, which now
    // has its own motion): only a live act's motion is the one a stop must cancel, and an ended act's has halted itself
    if (live()) moving = motion;
    await motion.done;
  }

  const caption: NonNullable<Pointer['caption']> = (data) => {
    if (disposed) return;
    const surface = stage();
    if (surface.caption) {
      try {
        surface.caption(data);
        captionWords = data?.words;
      } catch {
        // a host stage's caption is best effort: it never ends the pointer, nor the act it shows; one not shown is not the step's voice
        captionWords = undefined;
      }
    }
  };
  return {
    caption,
    async play(placement: Placement, land, playOptions: PlayOptions = {}): Promise<PlayResult> {
      const { target } = placement;
      if (disposed) return { status: 'stopped', says: said.disposed(target), landed: false };
      const hold: Hold = {};
      const { signal } = playOptions;
      const landOn = playOptions.landOn ?? LANDS_ON;
      // the stop is registered before any wait, so a stop at any moment is seen
      const onStop = (): void => {
        // a play another act took over draws nothing any more, so its stop leaves the newer act's drawing alone
        if (end(hold, 'stopped')) onBehalf(hold, () => stage().clear());
      };
      signal?.addEventListener('abort', onStop, { once: true });
      const unlisten = (): void => signal?.removeEventListener('abort', onStop);
      const live = (): boolean => hold.end === undefined;
      const ended = (): PlayResult => {
        if (hold.thrown !== undefined) throw hold.thrown.error;
        return hold.end === 'stopped' ? { status: 'stopped', says: said.stopped(target), landed: false } : { status: 'overtaken', says: said.overtaken(target), landed: false };
      };
      /**
       * Asked just before the act is drawn as done: whether it would no longer land where it was meant to. Stale:
       * nothing is drawn as done, the sentence is shown alone, and the act does not land, whatever `landOn` says.
       */
      const movedOn = (): PlayResult | undefined => {
        const stale = playOptions.stale?.() === true;
        if (!live()) return ended();
        if (!stale) return undefined;
        stage().clear();
        if (!live()) return ended();
        show(null, said.sessionMoved(target, placement.rowIds), live);
        if (!live()) return ended();
        return { status: 'moved', says: said.sessionMoved(target, placement.rowIds), landed: false };
      };
      const finish = async (status: LandingStatus, says: string): Promise<PlayResult> => {
        if (!live()) return ended();
        if (!landOn.includes(status)) return { status, says, landed: false };
        // from here the act lands: a stop cannot un-land it, so nothing listens for one any more
        unlisten();
        const answer = await land({ status, says });
        return { status, says, landed: true, answer };
      };
      try {
        begin(hold);
        // stopped before it began: the stage is already clear
        if (signal?.aborted === true) end(hold, 'stopped');
        if (!live()) return ended();
        const speed = options.speed?.() ?? 'normal';
        if (!live()) return ended();
        const source = glideOn(speed);
        if (!live()) return ended();
        const one = async <T>(placement: Placement, complete: (status: LandingStatus, says: string) => Promise<T>, speak = true): Promise<T | PlayResult> => {
          const { target } = placement;
          // a quiet visit (one row of a pick) draws, but tells the live region nothing: its act announces once
          const told = speak ? live : (): boolean => false;
          const first = where(placement, 'first');
          if (!live()) return ended();
          if (!first.found) {
            show(null, first.says, told);
            return await complete(first.status, first.says);
          }
          if (source === null) {
            const moved = movedOn();
            if (moved !== undefined) return moved;
            // no glide: a short highlight on the place, and the act lands
            show(first.box, shownWords(placement), told);
            return await complete('shown', said.shownInPlay(target));
          }
          if (placement.words !== undefined) {
            stage().label(placement.words);
            if (!live()) return ended();
            announce(placement.words);
          }
          if (!live()) return ended();
          const times = TIMES[speed];
          await move(source, first.from, times.glide, live);
          if (!live()) return ended();
          await (placement.gesture === 'drag' ? move(source, first.to, times.drag, live, (at) => grown(first, at)) : move(source, first.to, times.hold, live));
          if (!live()) return ended();
          // the place was asked before the glide; it is asked AGAIN here, at the press: the page may have moved under the glide
          const again = where(placement, 'again');
          if (!live()) return ended();
          if (!again.found || !near(again.from, first.from) || !near(again.to, first.to)) {
            stage().clear();
            if (!live()) return ended();
            show(null, said.moved(target), told);
            return await complete('moved', said.moved(target));
          }
          const moved = movedOn();
          if (moved !== undefined) return moved;
          if (placement.gesture === 'point') {
            show(first.box, shownWords(placement), told);
            return await complete('shown', said.shownInPlay(target));
          }
          stage().press(first.to);
          return await complete('pressed', said.pressed(target));
        };
        if (placement.rowIds !== undefined && target.on === 'chart') {
          return await playRows(target, placement.gesture, placement.rowIds, {
            where, stage: stage(), announce, finish, glides: source !== null,
            one: (row) => one(row, async (status) => ({ status }), false),
            interrupted: () => live() ? movedOn() : ended(),
          });
        }
        return await one(placement, finish);
      } catch (error) {
        return failed(hold, error);
      } finally {
        unlisten();
        release(hold);
      }
    },

    async wait(placement, words, waitOptions: WaitOptions = {}): Promise<WaitResult> {
      const target = placement?.target;
      if (disposed) return { status: 'stopped', says: target !== undefined ? said.disposed(target) : said.disposedWithNoPlace() };
      const hold: Hold = {};
      const { signal, until } = waitOptions;
      // as a play's: a wait another act took over draws nothing any more, so its stop leaves the newer act's drawing alone
      const onStop = (): void => {
        if (end(hold, 'stopped')) onBehalf(hold, () => stage().clear());
      };
      signal?.addEventListener('abort', onStop, { once: true });
      const live = (): boolean => hold.end === undefined;
      const ended = (): WaitResult => {
        if (hold.thrown !== undefined) throw hold.thrown.error;
        if (hold.end === 'stopped') return { status: 'stopped', says: target !== undefined ? said.waitStopped(target) : said.waitStoppedWithNoPlace() };
        return { status: 'overtaken', says: target !== undefined ? said.waitOvertaken(target) : said.waitOvertakenWithNoPlace() };
      };
      /**
       * With `until`, the pointer stays held where the wait ended up (at the place, at a place it could not find, or
       * with nothing drawn) until that settles: the act's end wakes it, and so does the promise settling either way.
       */
      const held = async (answer: WaitResult): Promise<WaitResult> => {
        if (until === undefined || (waitOptions.requireVisible && answer.status !== 'waiting')) return answer;
        // a call into the host as any other: a throw ends the act, and the call may have ended it
        const settling = Promise.resolve(until());
        if (!live()) return ended();
        await new Promise<void>((resolve) => {
          hold.wake = resolve;
          settling.then(() => resolve(), () => resolve());
        });
        if (!live()) return ended();
        return answer;
      };
      try {
        begin(hold);
        // stopped before it began: the stage is already clear
        if (signal?.aborted === true) end(hold, 'stopped');
        if (!live()) return ended();
        // no place to go to: nothing is drawn or told, and the pointer is held all the same
        if (placement === null) return await held({ status: 'no-place', says: said.waitingWithNoPlace() });
        const speed = options.speed?.() ?? 'normal';
        if (!live()) return ended();
        const source = glideOn(speed);
        if (!live()) return ended();
        const spot = where(placement, 'first');
        if (!live()) return ended();
        if (!spot.found) {
          show(null, spot.says, live);
          if (!live()) return ended();
          return await held({ status: spot.status, says: spot.says });
        }
        if (source !== null) await move(source, spot.from, TIMES[speed].glide, live);
        else {
          // with no glide the arrow is put at the place at once
          here = spot.from;
          stage().arrow(here);
        }
        if (!live()) return ended();
        stage().label(words);
        if (!live()) return ended();
        announce(words);
        if (!live()) return ended();
        return await held({ status: 'waiting', says: said.waiting(placement.target) });
      } catch (error) {
        return failed(hold, error);
      } finally {
        signal?.removeEventListener('abort', onStop);
        release(hold);
      }
    },

    point(placement, words): PointResult {
      const { target } = placement;
      if (disposed) return { status: 'stopped', says: said.disposed(target) };
      const hold: Hold = {};
      const live = (): boolean => hold.end === undefined;
      const ended = (): PointResult => {
        if (hold.thrown !== undefined) throw hold.thrown.error;
        return hold.end === 'stopped' ? { status: 'stopped', says: said.pointStopped(target) } : { status: 'overtaken', says: said.pointOvertaken(target) };
      };
      try {
        begin(hold);
        if (!live()) return ended();
        const spot = where(placement, 'first');
        if (!live()) return ended();
        if (!spot.found) {
          show(null, spot.says, live);
          if (!live()) return ended();
          return { status: spot.status, says: spot.says };
        }
        show(spot.box, words, live);
        if (!live()) return ended();
        return { status: 'shown', says: said.shown(target) };
      } catch (error) {
        return failed(hold, error);
      } finally {
        release(hold);
      }
    },

    clear(): void {
      if (disposed) return;
      if (captionWords !== undefined) caption(null);
      const hold = holding;
      // nothing is made only to be cleared
      const clearStage = (): void => (options.stage ?? made)?.clear();
      if (hold === undefined) return clearStage();
      end(hold, 'stopped');
      onBehalf(hold, clearStage);
    },

    dispose(): void {
      if (disposed) return;
      // marked first: nothing a host call below sets going can make a stage again
      if (captionWords !== undefined) caption(null);
      disposed = true;
      const hold = holding;
      // the stage the pointer made is taken off the page; a stage the host handed in is the host's, and is only cleared
      const own = made;
      // from here the pointer's own stage is one that draws nothing, so nothing can put a layer on the page again
      made = drawsNothing;
      const takeAway = (): void => (own !== undefined ? own.remove() : options.stage?.clear());
      if (hold === undefined) return takeAway();
      end(hold, 'stopped');
      onBehalf(hold, takeAway);
    },
  };
}
