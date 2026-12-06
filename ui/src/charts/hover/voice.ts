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
 * pointer says the pointed mark's. It remembers whether its last word was a
 * hover, so it never leaves one stuck: when the mark it named is no longer
 * drawn (a data update) or the chart unmounts (`MountedRenderer.unmount`), it says what is
 * left, or `null` once.
 *
 * A TOUCH pointer says nothing, on enter, on leave or on the focus its tap
 * lands: on a touch screen the tap that enters a mark is the press that selects
 * it, so a hover there would only echo the selection. A mark that names no row
 * says nothing either: an id nobody holds is not a hover. Nothing is throttled
 * and nothing is recorded: the verb reaches the host, which owns what to show
 * (`RenderState.hover`), and the record never sees it.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { HoverPort, MarkHover } from './markHover.js';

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
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

/** The handlers one chart hands its marks — each call also notes that the mark is drawn this render. */
export interface HoverVoice {
  /** For the element that takes the pointer. */
  readonly pointer: (h: MarkHover) => PointerHover;
  /** For the element that takes focus, or one that holds it. */
  readonly focus: (h: MarkHover) => FocusHover;
  /** Both, for a mark whose one element takes the pointer and the focus. */
  readonly both: (h: MarkHover) => PointerHover & FocusHover;
}

type Ids = readonly string[];

interface VoiceState {
  say: ((keys: Ids | null) => void) | undefined;
  /** The ids of the mark under the pointer, and of the mark with focus. */
  pointed: Ids | null;
  focused: Ids | null;
  /** Whether the last word said was a hover (not `null`): the one thing that must be taken back. */
  spoken: boolean;
  /** The type of the last pointer pressed inside a focusable mark — the focus a touch tap lands is guarded by it. */
  lastPointer: string | null;
  /** The marks drawn this render, by their ids. */
  drawn: Set<string>;
}

const keyOf = (ids: Ids): string => JSON.stringify(ids);

function speak(s: VoiceState, keys: Ids | null): void {
  s.say?.(keys);
  s.spoken = keys !== null;
}

/** Say what is still there — the pointed mark, else the focused one — or take the last hover back. */
function settle(s: VoiceState): void {
  const voice = s.pointed ?? s.focused;
  if (voice !== null) speak(s, voice);
  else if (s.spoken) speak(s, null);
}

/** Forget a mark that is no longer drawn, and settle if one was forgotten. */
function forgetUndrawn(s: VoiceState): void {
  const gone = (ids: Ids | null): boolean => ids !== null && !s.drawn.has(keyOf(ids));
  const pointedGone = gone(s.pointed), focusedGone = gone(s.focused);
  if (pointedGone) s.pointed = null;
  if (focusedGone) s.focused = null;
  if (pointedGone || focusedGone) settle(s);
}

function pointerOf(s: VoiceState, h: MarkHover): PointerHover {
  return {
    onPointerEnter: (e) => {
      if (e.pointerType === 'touch') return;
      s.pointed = h.ids;
      speak(s, h.ids);
    },
    onPointerLeave: (e) => {
      if (e.pointerType === 'touch') return;
      s.pointed = null;
      settle(s);
    },
  };
}

function focusOf(s: VoiceState, h: MarkHover): FocusHover {
  return {
    onPointerDown: (e) => {
      s.lastPointer = e.pointerType;
    },
    onFocus: () => {
      // a touch tap's focus arrives after its pointer has left (the compatibility mousedown comes last),
      // so it is known by the press that came before it: read once, then cleared
      if (s.lastPointer === 'touch') {
        s.lastPointer = null;
        return;
      }
      s.focused = h.ids;
      speak(s, h.ids);
    },
    onBlur: () => {
      if (s.focused === null) return;
      s.focused = null;
      settle(s);
    },
  };
}

/** The chart's one voice, from its port: call it once per render, before the marks are drawn. */
export function useHoverVoice(port: HoverPort | undefined): HoverVoice {
  const ref = useRef<VoiceState | null>(null);
  ref.current ??= { say: undefined, pointed: null, focused: null, spoken: false, lastPointer: null, drawn: new Set() };
  const s = ref.current;
  s.say = port?.say;
  s.drawn = new Set();
  // after every render: a pointed or focused mark that was not drawn is gone, and so is its hover
  useLayoutEffect(() => forgetUndrawn(s));
  // unmount (`MountedRenderer.unmount`): take back a hover still standing
  useEffect(
    () => () => {
      if (s.spoken) speak(s, null);
    },
    [s],
  );
  const live = (h: MarkHover): boolean => {
    if (s.say === undefined || h.ids.length === 0) return false;
    s.drawn.add(keyOf(h.ids));
    return true;
  };
  return {
    pointer: (h) => (live(h) ? pointerOf(s, h) : {}),
    focus: (h) => (live(h) ? focusOf(s, h) : {}),
    both: (h) => (live(h) ? { ...pointerOf(s, h), ...focusOf(s, h) } : {}),
  };
}
