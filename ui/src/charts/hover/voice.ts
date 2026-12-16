/**
 * THE OUTBOUND HALF of the contract's `hover`, for one chart: a mark says its
 * row ids when the pointer enters it or keyboard focus lands on it. The
 * convention is Vega-Lite's point selection on `pointerover` / cleared on
 * `pointerout`, and the WAI-ARIA rule that whatever a pointer reveals, focus on
 * the same control reveals too.
 *
 * ONE VOICE PER CHART, because a hover is the chart's state, not a mark's. The
 * chart holds what the pointer is over and what has focus, and says the first
 * of the two that is there — so the pointer leaving one mark while another
 * still has focus says the focused mark's ids, not `null`, and a blur under the
 * pointer says the pointed mark's. A mark is known across renders by the
 * chart's own name for it, so an update that changes the rows of the mark
 * under the pointer says its new ids. It remembers whether its last word was a
 * hover, so it never leaves one stuck: when the mark it named is no longer
 * drawn (a data update) or the chart unmounts (`MountedRenderer.unmount`), it
 * says what is left, or `null` once.
 *
 * A mark can be PENDING (`pending`): drawn, holding the pointer or the focus
 * it has, but with no rows known yet — a phrase whose rows are being read.
 * It says nothing: entering or focusing it never takes back the hover another
 * mark holds (the voice skips it and says the other held mark), and a hover
 * the mark itself said before it went pending is taken back. When a later
 * render draws it with rows while it still holds the pointer or the focus,
 * the voice says them: the reader who never moved is not left in the dark.
 *
 * A host whose moment ends (a story's section stops being the active beat)
 * may make the voice FORGET (`forget`) the pointer and focus it holds: a hover
 * still standing is taken back (unless the host says it is no longer the
 * voice's own), and a later render never re-lights those marks — only a fresh
 * enter or focus does.
 *
 * A CHART WHOSE MARKS ARE NOT ALL DRAWN BY EVERY RENDER (its marks are
 * memoised, or drawn slice by slice: `../markLayers`) cannot note each mark on
 * each render. It hands the voice a lookup instead (`DrawnMarks`): asked for a
 * held mark by name, it answers the ids the mark says now, or that the mark is
 * not drawn. The voice asks it only for the mark under the pointer and the
 * mark with focus, so it costs nothing per mark.
 *
 * A MARK WHOSE IDS ARE COSTLY TO LIST (a line's series of a million points)
 * is ASKED FOR (`pointerAsked`, `focusAsked`): the chart does not note it and
 * lists nothing while it draws; the voice asks the same lookup for its ids
 * when the pointer enters it or focus lands on it, and again after a render
 * while it is held.
 *
 * A TOUCH pointer says nothing, on enter, on leave or on the focus its tap
 * lands: on a touch screen the tap that enters a mark is the press that selects
 * it, so a hover there would only echo the selection. A mark that names no row
 * says nothing either: an id nobody holds is not a hover. Nothing is throttled
 * and nothing is recorded: the verb reaches the host, which owns what to show
 * (`RenderState.hover`), and the record never sees it.
 */
import { useEffect, useRef } from 'react';
import type { HoverPort, MarkHover } from './markHover.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

/** What a React pointer event is read for. */
interface PointerLike {
  readonly pointerType: string;
}

export interface PointerHover {
  readonly onPointerEnter?: (e: PointerLike) => void;
  readonly onPointerLeave?: (e: PointerLike) => void;
}

export interface FocusHover {
  /** Notes the pointer's type on a press inside the focusable element, so the focus a tap lands is known to be a tap's. */
  readonly onPointerDown?: (e: PointerLike) => void;
  /** A key pressed inside it (Tab included) is the keyboard's: the next focus speaks, whatever pointer came before. */
  readonly onKeyDownCapture?: () => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

/**
 * The handlers one chart hands its marks — each call also notes that the mark
 * is drawn this render, under `mark`: the chart's own stable name for it (a
 * bar's category, a point's id), which outlives a change of the mark's rows.
 */
export interface HoverVoice {
  /** For the element that takes the pointer. */
  readonly pointer: (h: MarkHover, mark: string) => PointerHover;
  /** For the element that takes focus, or one that holds it. */
  readonly focus: (h: MarkHover, mark: string) => FocusHover;
  /** Both, for a mark whose one element takes the pointer and the focus. */
  readonly both: (h: MarkHover, mark: string) => PointerHover & FocusHover;
  /** Both, for a mark drawn with no rows known yet: it keeps the pointer and focus it holds and says nothing, until it is drawn with rows. */
  readonly pending: (mark: string) => PointerHover & FocusHover;
  /**
   * For the element that takes the pointer, of a mark whose ids are costly to list: the mark is not
   * noted, and the chart's lookup (`DrawnMarks`) is asked for its ids when the pointer enters it. A
   * mark the lookup does not answer for (not drawn, pending, no row) says nothing and is not held.
   */
  readonly pointerAsked: (mark: string) => PointerHover;
  /** The same for the element that takes focus. */
  readonly focusAsked: (mark: string) => FocusHover;
  /**
   * Lets go of the pointer and focus the voice holds: a later render does not re-light them, only a
   * fresh enter or focus does. A hover it still has standing is taken back (`null`, once) — unless the
   * host says the hover is no longer its own (`takeBack: false`: someone else's hover replaced it
   * without the voice's knowing), when it says nothing.
   */
  readonly forget: (takeBack?: boolean) => void;
}

type Ids = readonly string[];

/**
 * A chart's own answer for a mark it did not note this render: the ids the
 * mark says now, `null` while it is pending, `undefined` when it is not drawn
 * (gone from the data, or not yet in the picture).
 */
export type DrawnMarks = (mark: string) => Ids | null | undefined;

/** A mark held by the pointer or the focus: its name, and the ids it says (`null`: pending, it says nothing yet). */
interface Held {
  readonly mark: string;
  readonly ids: Ids | null;
}

interface VoiceState {
  say: ((keys: Ids | null) => void) | undefined;
  /** The mark under the pointer, and the mark with focus. */
  pointed: Held | null;
  focused: Held | null;
  /** Whether the last word said was a hover (not `null`): the one thing that must be taken back. */
  spoken: boolean;
  /** The type of the last pointer pressed inside a focusable mark — the focus a touch tap lands is guarded by it. */
  lastPointer: string | null;
  /** The marks noted this render: each one's name → the ids it says now (`null`: pending). */
  drawn: Map<string, Ids | null>;
  /** The chart's answer for a mark it did not note this render (`DrawnMarks`). */
  lookup: DrawnMarks | undefined;
}

/** The same ids in the same order: by identity first, so a mark that kept its list is one comparison however long the list. */
function sameIds(a: Ids | null | undefined, b: Ids | null | undefined): boolean {
  if (a === b) return true;
  if (a == null || b == null || a.length !== b.length) return false;
  return a.every((id, at) => id === b[at]);
}

function speak(s: VoiceState, keys: Ids | null): void {
  s.say?.(keys);
  s.spoken = keys !== null;
}

/** What the chart's hover is: the pointed mark's ids, else the focused one's, else nothing — a pending mark is skipped, it says nothing yet. */
const voiceOf = (s: VoiceState): Ids | undefined => s.pointed?.ids ?? s.focused?.ids ?? undefined;

/** Say what is still there — the pointed mark, else the focused one — or take the last hover back. */
function settle(s: VoiceState): void {
  const voice = voiceOf(s);
  if (voice !== undefined) speak(s, voice);
  else if (s.spoken) speak(s, null);
}

/** A held mark as this render drew it: gone (`null`), or with the ids it says now. */
function reread(s: VoiceState, held: Held | null): Held | null {
  if (held === null) return null;
  // noted this render, else the chart's own answer for it
  const ids = s.drawn.has(held.mark) ? s.drawn.get(held.mark)! : s.lookup?.(held.mark);
  if (ids === undefined) return null;
  return sameIds(ids, held.ids) ? held : { mark: held.mark, ids };
}

/**
 * After a render: a held mark that was not drawn is gone, and one whose rows
 * changed says its new ids. The chart speaks only when its hover changed —
 * the new ids, or `null` once when nothing is held any more.
 */
function rereadDrawn(s: VoiceState): void {
  const before = voiceOf(s);
  s.pointed = reread(s, s.pointed);
  s.focused = reread(s, s.focused);
  if (!sameIds(voiceOf(s), before)) settle(s);
}

function pointerOf(s: VoiceState, ids: Ids | null, mark: string): PointerHover {
  return {
    onPointerEnter: (e) => {
      if (e.pointerType === 'touch') return;
      s.pointed = { mark, ids };
      // a live mark says its ids; a pending one is only held — it never takes back another mark's hover
      if (ids !== null) speak(s, ids);
    },
    onPointerLeave: (e) => {
      if (e.pointerType === 'touch') return;
      s.pointed = null;
      settle(s);
    },
  };
}

function focusOf(s: VoiceState, ids: Ids | null, mark: string): FocusHover {
  return {
    onPointerDown: (e) => {
      s.lastPointer = e.pointerType;
    },
    onKeyDownCapture: () => {
      s.lastPointer = null;
    },
    onFocus: () => {
      // a touch tap's focus arrives after its pointer has left (the compatibility mousedown comes last),
      // so it is known by the press that came before it: read once, then cleared
      if (s.lastPointer === 'touch') {
        s.lastPointer = null;
        return;
      }
      s.focused = { mark, ids };
      if (ids !== null) speak(s, ids);
    },
    onBlur: () => {
      if (s.focused === null) return;
      s.focused = null;
      settle(s);
    },
  };
}

/** The pointer's handlers of a mark that is asked for (`HoverVoice.pointerAsked`). */
function askedPointerOf(s: VoiceState, mark: string): PointerHover {
  return {
    onPointerEnter: (e) => {
      if (e.pointerType === 'touch') return;
      const ids = s.lookup?.(mark);
      if (ids == null) return;
      s.pointed = { mark, ids };
      speak(s, ids);
    },
    onPointerLeave: (e) => {
      // a mark that said nothing on enter holds nothing, and its leave takes nothing back
      if (e.pointerType === 'touch' || s.pointed?.mark !== mark) return;
      s.pointed = null;
      settle(s);
    },
  };
}

/** The focus handlers of a mark that is asked for (`HoverVoice.focusAsked`): the touch rule is `focusOf`'s. */
function askedFocusOf(s: VoiceState, mark: string): FocusHover {
  return {
    onPointerDown: (e) => {
      s.lastPointer = e.pointerType;
    },
    onKeyDownCapture: () => {
      s.lastPointer = null;
    },
    onFocus: () => {
      if (s.lastPointer === 'touch') {
        s.lastPointer = null;
        return;
      }
      const ids = s.lookup?.(mark);
      if (ids == null) return;
      s.focused = { mark, ids };
      speak(s, ids);
    },
    onBlur: () => {
      if (s.focused?.mark !== mark) return;
      s.focused = null;
      settle(s);
    },
  };
}

/**
 * The chart's one voice, from its port: call it once per render, before the marks are drawn.
 * `drawn` is for a chart whose marks are not all drawn by every render (`DrawnMarks`): the
 * voice asks it for a held mark this render did not note. A handler the voice gave out stays
 * good across renders, so such a chart may keep the handlers with its marks.
 */
export function useHoverVoice(port: HoverPort | undefined, drawn?: DrawnMarks): HoverVoice {
  const ref = useRef<VoiceState | null>(null);
  ref.current ??= { say: undefined, pointed: null, focused: null, spoken: false, lastPointer: null, drawn: new Map(), lookup: undefined };
  const s = ref.current;
  s.say = port?.say;
  s.drawn = new Map();
  s.lookup = drawn;
  // after every render: a pointed or focused mark that was not drawn is gone, and one whose rows changed says so
  useIsomorphicLayoutEffect(() => rereadDrawn(s));
  // unmount (`MountedRenderer.unmount`): take back a hover still standing
  useEffect(
    () => () => {
      if (s.spoken) speak(s, null);
    },
    [s],
  );
  const live = (h: MarkHover, mark: string): boolean => {
    if (s.say === undefined || h.ids.length === 0) return false;
    s.drawn.set(mark, h.ids);
    return true;
  };
  const waiting = (mark: string): boolean => {
    if (s.say === undefined) return false;
    s.drawn.set(mark, null);
    return true;
  };
  return {
    pointer: (h, mark) => (live(h, mark) ? pointerOf(s, h.ids, mark) : {}),
    focus: (h, mark) => (live(h, mark) ? focusOf(s, h.ids, mark) : {}),
    both: (h, mark) => (live(h, mark) ? { ...pointerOf(s, h.ids, mark), ...focusOf(s, h.ids, mark) } : {}),
    pending: (mark) => (waiting(mark) ? { ...pointerOf(s, null, mark), ...focusOf(s, null, mark) } : {}),
    pointerAsked: (mark) => (s.say === undefined ? {} : askedPointerOf(s, mark)),
    focusAsked: (mark) => (s.say === undefined ? {} : askedFocusOf(s, mark)),
    forget: (takeBack = true) => {
      s.pointed = null;
      s.focused = null;
      if (takeBack) settle(s);
      else s.spoken = false;
    },
  };
}
