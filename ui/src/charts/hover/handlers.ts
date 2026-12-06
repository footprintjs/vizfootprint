/**
 * THE OUTBOUND HALF of the contract's `hover`: a mark says its row ids when the
 * pointer enters it or keyboard focus lands on it, and `null` when the pointer
 * leaves or focus moves away. The convention is Vega-Lite's point selection on
 * `pointerover` / cleared on `pointerout`, and the WAI-ARIA rule that whatever a
 * pointer reveals, focus on the same control reveals too.
 *
 * Nothing is throttled and nothing is recorded: the verb reaches the host,
 * which owns what to show (`RenderState.hover`), and the record never sees it.
 * A TOUCH pointer says nothing: on a touch screen the tap that enters a mark is
 * the press that selects it, so a hover there would only echo the selection.
 * A mark that names no row says nothing either: an id nobody holds is not a hover.
 */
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
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

/** The pointer handlers for one mark (spread on the element that holds the mark's parts), or none when the mark cannot speak. */
export function pointerHover(port: HoverPort | undefined, h: MarkHover): PointerHover {
  const say = port?.say;
  if (say === undefined || h.ids.length === 0) return {};
  return {
    onPointerEnter: (e) => {
      if (e.pointerType !== 'touch') say(h.ids);
    },
    onPointerLeave: (e) => {
      if (e.pointerType !== 'touch') say(null);
    },
  };
}

/** The focus handlers for one mark (spread on the element that takes focus, or one that holds it), or none when the mark cannot speak. */
export function focusHover(port: HoverPort | undefined, h: MarkHover): FocusHover {
  const say = port?.say;
  if (say === undefined || h.ids.length === 0) return {};
  return { onFocus: () => say(h.ids), onBlur: () => say(null) };
}

/** Both, for a mark whose one element takes the pointer and the focus. */
export function hoverHandlers(port: HoverPort | undefined, h: MarkHover): PointerHover & FocusHover {
  return { ...pointerHover(port, h), ...focusHover(port, h) };
}
