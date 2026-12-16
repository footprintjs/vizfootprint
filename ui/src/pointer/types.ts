/**
 * The pointer's shapes: what a host hands it (a placement and a `land`
 * callback), what it answers, and its three ports — where a placement is on
 * the page (`Where`), what draws (`PointerStage`) and when a frame comes
 * (`FrameSource`). The order of play lives in `play.ts`; see README.md.
 */
import type { LocatePort, LocateQuestion, ScreenBox, ScreenPoint } from '../contract/locate.js';

/**
 * Where an act happens. A chart's place is asked of its locate port; a desk
 * control (a step button, a chip's remove button) is found by its stable hook,
 * a CSS selector such as `[data-step="back"]`.
 */
export type PointerTarget =
  | {
      readonly on: 'chart';
      /** The port the chart answers on (`locate={port}`). */
      readonly locate: LocatePort;
      /** What to ask it. A value, a range or a category may name the `field` it is of: a chart that shows another field there has no place for it. */
      readonly question: LocateQuestion;
      /** The selector of the element the chart is drawn in: it is brought into view, and a place counts as seen only where a press would reach it. */
      readonly element: string;
    }
  | {
      readonly on: 'element';
      /** The control's stable hook, a CSS selector. */
      readonly selector: string;
      /** How the pointer's sentences name it (`the step back button`, `the axis title of "price"`). Every control the library places has one. Absent: by its selector, `the control "<selector>"`. */
      readonly name?: string;
      /** Only a control that is on will do: one that is off (`disabled`, or `aria-disabled="true"` on it or around it) has no place, and the sentence says so. Absent: off or on, it is pointed at where it is. */
      readonly enabled?: true;
    };

/** What the arrow does there: press the middle of the place, drag across it, or only point at it. */
export type Gesture = 'press' | 'drag' | 'point';

/** Plain data: where, what gesture, and words to show beside the arrow. */
export interface Placement {
  readonly target: PointerTarget;
  readonly gesture: Gesture;
  /** Words shown beside the arrow and offered to the host's live region. */
  readonly words?: string;
  /** Inclusive row-key pick. Its chart target names the first row for a waiting offer. */
  readonly rowIds?: readonly string[];
}

/**
 * Where a placement is on the page now, or why it has none. `box` is what a
 * highlight surrounds; the gesture runs from `from` to `to` (a press and a
 * point have one spot, `from` = `to`).
 */
export type Spot =
  | { readonly found: true; readonly box: ScreenBox; readonly from: ScreenPoint; readonly to: ScreenPoint }
  | { readonly found: false; readonly status: 'no-place' | 'not-seen'; readonly says: string };

/**
 * THE PORT "where is this placement on the page?". `first` is the ask before
 * the glide: the target is brought into view, then measured. `again` is the
 * ask at the press: measured where it is now, nothing scrolled.
 */
export type Where = (placement: Placement, ask: 'first' | 'again') => Spot;

/** How fast the arrow moves. */
export type Speed = 'slow' | 'normal' | 'fast' | 'instant';

/**
 * How a play ended. Each has one sentence (`says`), pinned in `words.ts`:
 * - `pressed` — the arrow performed the press or the drag at the place, found, seen and unmoved; `land` was called at that moment.
 * - `shown` — the place was highlighted with no gesture: nothing glides (reduced motion, `instant`, no frame source) or the gesture is `point`; `land` was called at the highlight.
 * - `no-place` — the target has no place on screen (the port's own reason, no element matches the hook, or there is no page).
 * - `not-seen` — it has a place, but after it was brought into view a press there would not reach it (outside the window, or covered).
 * - `moved` — it was there when the arrow set off and is not at the press (moved, gone, or covered); nothing is pressed.
 * - `stopped` — the host's signal, `clear()` or `dispose()` ended it; it never lands.
 * - `overtaken` — another play, wait or point began on the same pointer; it never lands.
 */
export type PlayStatus = 'pressed' | 'shown' | 'no-place' | 'not-seen' | 'moved' | 'stopped' | 'overtaken';

/** The ends after which an act may land: every end but `stopped` and `overtaken`, which never land. */
export type LandingStatus = Exclude<PlayStatus, 'stopped' | 'overtaken'>;

/** What `land` is told: how the play went, in a plain sentence. */
export interface Shown {
  readonly status: LandingStatus;
  readonly says: string;
}

/** A play's answer: how it ended, the sentence, whether `land` was called, and what `land` answered. */
export interface PlayResult {
  readonly status: PlayStatus;
  readonly says: string;
  readonly landed: boolean;
  /** What `land` answered (its promise's value), present exactly when `landed` is true. */
  readonly answer?: unknown;
}

/** How a waiting act ended: at its place, with no place, not seen there, stopped (`clear()`, `dispose()`, its signal) or overtaken by another act on the way or while it held the pointer (either way it drew nothing more). */
export interface WaitResult {
  readonly status: 'waiting' | 'no-place' | 'not-seen' | 'stopped' | 'overtaken';
  readonly says: string;
}

/** Whether a pointed place was shown; `stopped` once the pointer is disposed (or when the host's `Where` stopped it while it was asked), `overtaken` when another act began while it was asked. */
export interface PointResult {
  readonly status: 'shown' | 'no-place' | 'not-seen' | 'stopped' | 'overtaken';
  readonly says: string;
}

export interface PlayOptions {
  /** A stop at any moment ends the play; a stopped play never lands. */
  readonly signal?: AbortSignal;
  /** The ends after which the act still lands. Default: all of them (`LANDS_ON`). `stopped` and `overtaken` never land, whatever this says. A host whose act cannot be undone passes `['pressed']`. */
  readonly landOn?: readonly LandingStatus[];
  /**
   * Whether the act would no longer land where it was meant to: asked just before the act is drawn as done (the
   * press, the drag's end, or the highlight with no gesture). True: nothing is pressed or highlighted, the play
   * ends `moved` with its own sentence (`said.sessionMoved`), and the act does NOT land, whatever `landOn` says.
   * Absent: never asked.
   */
  readonly stale?: () => boolean;
}

export interface WaitOptions {
  /** Skip the wait callback when the target cannot be shown. */
  readonly requireVisible?: boolean;
  /** A stop on the way, or while the wait holds the pointer, ends it `stopped` and clears what it drew. */
  readonly signal?: AbortSignal;
  /**
   * Hold the pointer once the words are said (or once the wait found no place, or was given none), until the promise
   * this returns settles (called once, there; a throw from the call is a host call that throws, and ends the wait
   * with that error). Meanwhile another act beginning ends the wait `overtaken`, and `clear()`, `dispose()` or the
   * signal end it `stopped`. Settled first (answered or rejected): the wait answers as it would have with no `until`
   * (`waiting`, with the arrow and the words left drawn; or `no-place`, `not-seen`).
   */
  readonly until?: () => Promise<unknown>;
}

/**
 * THE STAGE PORT: what is drawn. The pointer decides what and when; a stage
 * only draws, on a layer that never takes the person's pointer and is hidden
 * from assistive technology. `domStage()` is the one built in.
 */
export interface PointerStage {
  /** Measured press target to leave visible while drawing a caption. */
  captionTarget?(box: ScreenBox): void;
  caption?(data: import('./captions.js').StepCaption | null): void;
  /** Show the arrow at a point (called on every frame of a glide), or take it away. */
  arrow(at: ScreenPoint | null): void;
  /** Words beside the arrow, or none. */
  label(text: string | null): void;
  /** The rectangle a drag grows, or none. */
  band(box: ScreenBox | null): void;
  /** The press, at the arrow's point. The stage takes the arrow away a moment later. */
  press(at: ScreenPoint): void;
  /** A short highlight round a box with its words (with no box: the words alone). The stage takes it away a moment later. */
  highlight(box: ScreenBox | null, text: string): void;
  /** Highlight visible members of one large row pick together. A custom stage may omit this capability. */
  highlightMany?(boxes: readonly ScreenBox[], text: string): void;
  /** Take everything away now. */
  clear(): void;
}

/**
 * When a frame comes, and the clock motion is timed by: the shape of the frame
 * scheduler's `FrameSource` (`vizfootprint-ui/scheduler`), so its
 * `animationFrame()` or `manual()` can be handed in as they are.
 */
export interface FrameSource {
  /** The clock, in milliseconds. */
  now(): number;
  /** Asks for the next frame. Returns the cancel for that request. */
  request(run: (deadline: number) => void): () => void;
}

export interface PointerOptions {
  /** What draws. Default: a `domStage()` the pointer makes at first use and removes on `dispose()` (where there is no document, one that draws nothing). A stage handed in is the host's: `dispose()` clears it and leaves it be. */
  readonly stage?: PointerStage;
  /** Where a placement is. Default: `whereOnPage()`, over the document. */
  readonly where?: Where;
  /** The frames motion runs on. Default: the host's animation frames; `null` (or a host with none) = no glide. */
  readonly frames?: FrameSource | null;
  /** How fast, asked at the start of each act. Default `normal`. */
  readonly speed?: () => Speed;
  /** Whether the person asked for reduced motion. Default: the `(prefers-reduced-motion: reduce)` media query. */
  readonly reducedMotion?: () => boolean;
  /** Told every text the pointer shows, for the host's live region (what is drawn is hidden from assistive technology). */
  readonly announce?: (text: string) => void;
  /** Where the arrow starts its first glide. Default: the middle of the window. */
  readonly start?: ScreenPoint;
}

export interface Pointer {
  /** Optional step display used by onScreen. */
  caption?(data: import('./captions.js').StepCaption | null): void;
  /** Show an act where it happens and call `land` at the press; what `land` answers comes back as `answer`. */
  play(placement: Placement, land: (shown: Shown) => unknown, options?: PlayOptions): Promise<PlayResult>;
  /**
   * Go to the place and say the words; never press. A wait overtaken on the way draws nothing. With `until`, it holds
   * the pointer there until that settles; at a place it could not find too. `null` is no place: nothing is drawn or
   * told, the wait answers `no-place`, and with `until` the pointer is held all the same, so a stop, `clear()`,
   * `dispose()` or another act still ends it.
   */
  wait(placement: Placement | null, words: string, options?: WaitOptions): Promise<WaitResult>;
  /** Highlight the place with the words: no glide, no press, nothing lands. */
  point(placement: Placement, words: string): PointResult;
  /** Take everything away; a play or wait still running ends `stopped`. */
  clear(): void;
  /** End what is playing (`stopped`) and remove the stage the pointer made itself. Afterwards every call answers `stopped` and draws nothing. */
  dispose(): void;
}
