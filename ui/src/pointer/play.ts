/**
 * THE ORDER OF PLAY. The arrow glides to the place, performs the gesture
 * there, and the act lands at the press, so the picture and the record agree.
 * Nothing is drawn here (the stage draws) and nothing is read from the page
 * (the `Where` port reads it): this file only decides what happens when.
 *
 *  1. take the pointer over (an older play, wait or point stops drawing);
 *  2. a stop is registered before any wait, so it is seen at any moment;
 *  3. ask the place (brought into view first): none, or not seen → said, landed with the sentence;
 *  4. no glide (reduced motion, `instant`, no frame source) → a short highlight on the place, landed;
 *  5. glide to where the gesture begins; drag across the place, or rest on the spot;
 *  6. ask the place AGAIN: moved, gone or covered → nothing pressed, landed with the sentence;
 *  7. the press, and `land` at that moment.
 *
 * A stopped play never lands; every other end lands unless the host says
 * otherwise (`landOn`).
 */
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import { domStage } from './domStage.js';
import { animate, hostFrames, hostReducedMotion, TIMES, type Motion } from './motion.js';
import type { FrameSource, Placement, PlayOptions, PlayResult, PlayStatus, Pointer, PointerOptions, PointResult, Speed, Spot, WaitResult } from './types.js';
import { whereOnPage } from './where.js';
import { said } from './words.js';

/** How far, in CSS pixels, a place may be from where the arrow was sent and still be the same place. */
export const SAME_PLACE = 2;

/** Every end of a play after which the act lands by default: all but `stopped`. */
export const LANDS_ON: readonly Exclude<PlayStatus, 'stopped'>[] = ['pressed', 'no-place', 'not-seen', 'moved'];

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

export function createPointer(options: PointerOptions = {}): Pointer {
  const stage = options.stage ?? domStage();
  const where = options.where ?? whereOnPage();
  const frames = options.frames === undefined ? hostFrames() : options.frames;
  const reducedMotion = options.reducedMotion ?? hostReducedMotion;
  const announce = (text: string): void => options.announce?.(text);
  let here: ScreenPoint | undefined = options.start;
  // each play, wait, point and clear takes the pointer over from the one before
  let turn = 0;
  let moving: Motion | undefined;

  const takeOver = (): number => {
    turn += 1;
    moving?.cancel();
    moving = undefined;
    stage.clear();
    return turn;
  };
  /** The frames to glide on for this act, or `null` when nothing glides. */
  const glideOn = (speed: Speed): FrameSource | null => (frames !== null && TIMES[speed].glide > 0 && !reducedMotion() ? frames : null);
  /** Words, drawn and told to the live region. */
  const show = (box: ScreenBox | null, text: string): void => {
    stage.highlight(box, text);
    announce(text);
  };

  /** Move the arrow to `to` over `ms`; for a drag, the band grows with it. False when it was stopped or taken over on the way. */
  async function move(source: FrameSource, to: ScreenPoint, ms: number, live: () => boolean, band?: (at: ScreenPoint) => ScreenBox): Promise<boolean> {
    const from = here ?? windowMiddle() ?? to;
    const motion = animate(source, ms, (share) => {
      here = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
      stage.arrow(here);
      if (band !== undefined) stage.band(band(here));
    });
    moving = motion;
    const arrived = await motion.done;
    return arrived && live();
  }

  return {
    async play(placement: Placement, land, playOptions: PlayOptions = {}): Promise<PlayResult> {
      const mine = takeOver();
      const { target } = placement;
      const { signal } = playOptions;
      const landOn = playOptions.landOn ?? LANDS_ON;
      // the stop is registered before any wait, so a stop at any moment is seen
      let stopped = signal?.aborted === true;
      const onStop = (): void => {
        stopped = true;
        // a play another act took over draws nothing any more, so its stop leaves the newer act's drawing alone
        if (mine === turn) takeOver();
      };
      signal?.addEventListener('abort', onStop, { once: true });
      const live = (): boolean => !stopped && mine === turn;
      const ended = (): PlayResult => ({ status: 'stopped', says: stopped ? said.stopped(target) : said.overtaken(target), landed: false });
      const finish = async (status: Exclude<PlayStatus, 'stopped'>, says: string): Promise<PlayResult> => {
        if (!landOn.includes(status)) return { status, says, landed: false };
        await land({ status, says });
        return { status, says, landed: true };
      };
      try {
        if (stopped) return ended();
        const speed = options.speed?.() ?? 'normal';
        const first = where(placement, 'first');
        if (!first.found) {
          show(null, first.says);
          return await finish(first.status, first.says);
        }
        const source = glideOn(speed);
        if (source === null) {
          // no glide: a short highlight on the place, and the act lands
          show(first.box, placement.words ?? said.pressed(target));
          return await finish('pressed', said.pressed(target));
        }
        if (placement.words !== undefined) {
          stage.label(placement.words);
          announce(placement.words);
        }
        const times = TIMES[speed];
        if (!(await move(source, first.from, times.glide, live))) return ended();
        const gesture = placement.gesture === 'drag' ? move(source, first.to, times.drag, live, (at) => grown(first, at)) : move(source, first.to, times.hold, live);
        if (!(await gesture)) return ended();
        // the place was asked before the glide; it is asked AGAIN here, at the press: the page may have moved under the glide
        const again = where(placement, 'again');
        if (!again.found || !near(again.from, first.from) || !near(again.to, first.to)) {
          stage.clear();
          show(null, said.moved(target));
          return await finish('moved', said.moved(target));
        }
        if (placement.gesture === 'point') show(first.box, placement.words ?? said.pressed(target));
        else stage.press(first.to);
        return await finish('pressed', said.pressed(target));
      } finally {
        signal?.removeEventListener('abort', onStop);
      }
    },

    async wait(placement, words): Promise<WaitResult> {
      const mine = takeOver();
      const { target } = placement;
      const spot = where(placement, 'first');
      if (!spot.found) {
        show(null, spot.says);
        return { status: spot.status, says: spot.says };
      }
      const speed = options.speed?.() ?? 'normal';
      const source = glideOn(speed);
      if (source !== null && !(await move(source, spot.from, TIMES[speed].glide, () => mine === turn))) return { status: 'overtaken', says: said.waitOvertaken(target) };
      // with no glide the arrow is put at the place at once
      if (source === null) {
        here = spot.from;
        stage.arrow(here);
      }
      stage.label(words);
      announce(words);
      return { status: 'waiting', says: said.waiting(target) };
    },

    point(placement, words): PointResult {
      takeOver();
      const spot = where(placement, 'first');
      if (!spot.found) {
        show(null, spot.says);
        return { status: spot.status, says: spot.says };
      }
      show(spot.box, words);
      return { status: 'shown', says: said.shown(placement.target) };
    },

    clear(): void {
      takeOver();
    },
  };
}
