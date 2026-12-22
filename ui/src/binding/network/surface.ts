/**
 * THE POINTER, THE KEYBOARD AND THE WORDS OVER ANY DRAWING OF A NETWORK. It asks the picture what is under a point
 * and where a key goes, and hands over one gesture at a time. It draws nothing and records nothing.
 * The rules are in `./README.md`.
 */
import type { NetworkMark, NetworkPicture, PictureNode, Point } from 'vizfootprint/interaction';
import { pressTracker, type PickMode } from 'vizfootprint/selection';
import type { NetworkAnswer, NetworkGesture } from 'vizfootprint/session';
import type { LocatePort } from '../../contract/locate.js';
import { toHost } from '../../primitives/hostError.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import type { ContextSink } from '../types.js';
import { networkDescription } from './description.js';
import { boxesIn, sameKey, sameMark, type NameOf, type NetworkFrame } from './frame.js';
import { outlineOf } from './outline.js';
import { locateRow, onControl, toPicture, type SurfaceElement } from './place.js';
import type { Trail } from './trail.js';
import { answerWords, markWords, networkNotes, saidName, UNKNOWN_END } from './words.js';

/** Experimental. A draw, and how a person works on it. */
export interface NetworkSurfaceFrame extends NetworkFrame {
  /** What a drag does. `nearest`, the default, leaves it to the page. The others draw an area. */
  readonly mode?: PickMode | undefined;
  /** All a node says when it is spoken of by itself, from its key: its name and what stands beside it. Absent, its name. */
  readonly wordsOf?: NameOf | undefined;
}

/** Experimental. What the drawing may show and nobody records. */
export interface NetworkSurfaceState {
  /** The mark under the pointer. */
  readonly pointed: NetworkMark | undefined;
  /** The mark the keyboard is on. Only while the element has the focus and keys are in use. */
  readonly focused: NetworkMark | undefined;
  /** The corners of the area being drawn, in the picture's pixels: one closed line, also for a box or a circle. Empty when none is. */
  readonly area: readonly Point[];
}

/** Experimental. */
export interface NetworkSurfaceOptions {
  /** What a screen reader calls the drawing. */
  readonly label: string;
  /**
   * Takes each gesture and the picture it was made on, usually to `bindNetwork`. Return its answer, and what became of
   * it is said: a refusal in the session's words. `undefined` says that nobody knows, and then nothing is said. An error is said too, and handed on as an uncaught one is.
   */
  readonly act: (gesture: NetworkGesture, picture: NetworkPicture) => Promise<NetworkAnswer | undefined> | void;
  /** Takes the words for a live region (`role="status"`). */
  readonly say: (words: string) => void;
  /**
   * Where the words for the assistant go, from `bindChartContext`. `undefined` says that no assistant reads this drawing.
   * Bind a new one for each surface: `dispose` ends it.
   */
  readonly sink: ContextSink | undefined;
  /** Called when the pointer, the keyboard or an area moved, so the drawing can show it. */
  readonly onState?: (state: NetworkSurfaceState) => void;
  /** Answer where a node or an edge is on screen, by the text of its key. One port for each layer. */
  readonly locate?: { readonly nodes?: LocatePort; readonly edges?: LocatePort };
}

/** Experimental. */
export interface NetworkSurface {
  /** Call it after each completed draw, or with why there is none: `loading`, a refusal of `networkOf`. */
  show(frame: NetworkSurfaceFrame | { readonly unavailable: string }): void;
  /** Call it when the drawing goes away. It ends the `sink` too. After it, nothing is heard, shown or said. */
  dispose(): void;
}

const HELP = 'Arrow keys move along the edges and between the nodes. Enter selects, Shift and Enter adds, Alt and Enter walks from a node, Delete lets go.';
const NO_AREA: readonly Point[] = [];
const EVERYWHERE = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 };
const adds = ({ shiftKey, ctrlKey, metaKey }: MouseEvent | KeyboardEvent) => ((shiftKey || ctrlKey || metaKey) && { add: true as const });
const reachOf = ({ pointerType }: PointerEvent): number => (pointerType === 'touch' ? 14 : 6);

/** The same node or edge in another picture: by what it is, and an edge with no key by its ends and its turn among those. */
export function followed(mark: NetworkMark, from: NetworkPicture, to: NetworkPicture, same: Trail['same'] = (a, b) => sameKey(a.key, b.key)): NetworkMark | undefined {
  const nodeIn = ({ nodes }: NetworkPicture, node: number): PictureNode => nodes.find((n) => n.node === node)!;
  if ('node' in mark) {
    const old = nodeIn(from, mark.node);
    const node = to.nodes.find((n) => same(n, old));
    return node && { node: node.node };
  }
  const old = from.edges.find((e) => e.edge === mark.edge)!;
  const { key, source, target } = old;
  const between = (picture: NetworkPicture) => picture.edges.filter((e) => same(e, old) && same(nodeIn(picture, e.source), nodeIn(from, source)) && same(nodeIn(picture, e.target), nodeIn(from, target)));
  const edge = key == null ? between(to)[between(from).findIndex((e) => e.edge === mark.edge)] : to.edges.find((e) => sameKey(e.key, key));
  return edge && { ...mark, edge: edge.edge };
}

/**
 * Experimental. Put it once over the element that holds the drawing: an SVG, a canvas or a box around either.
 *
 * ```ts
 * const surface = networkSurface(svg, { label: 'Recipe', act: (gesture, picture) => act(gesture, picture, cause), say, sink, onState });
 * draw(picture);
 * surface.show({ network, picture, columns });
 * ```
 */
export function networkSurface(element: SurfaceElement, { label, act, say, sink, onState, locate }: NetworkSurfaceOptions): NetworkSurface {
  let frame: NetworkSurfaceFrame | undefined;
  let last: NetworkSurfaceFrame | undefined; // the last picture there was, also while the next one loads
  let press = pressTracker();
  let mark: NetworkMark | undefined; // where the keyboard stands in `last`, kept while the focus is elsewhere
  let pointed: NetworkMark | undefined;
  let area = NO_AREA;
  let byKeys = false;
  let introduced = false;
  let why = 'Nothing is drawn yet.';
  let kept: Trail | undefined; // through the maps, made with the first one that is drawn
  let trail: Trail | undefined; // the same, while a map is drawn
  const stop = new AbortController(), { signal } = stop;

  let told: NetworkSurfaceState = { pointed: undefined, focused: undefined, area };
  function tell() {
    const focused = byKeys && frame ? mark : undefined;
    if (sameMark(told.pointed, pointed) && sameMark(told.focused, focused) && told.area === area) return;
    told = { pointed, focused, area };
    onState?.(told);
  }
  const wordsOf = (at: NetworkMark) => markWords(frame!, at, saidName(frame!.nameOf), saidName(frame!.wordsOf ?? frame!.nameOf));

  async function send(gesture: NetworkGesture) {
    const { picture, nameOf } = frame!;
    // a walk is said by the name its node has now
    const began = gesture.kind === 'walk' && picture.nodes.find((node) => sameMark(node, gesture.mark));
    const from = began ? saidName(nameOf)(began.key) : undefined;
    const ended = trail?.sent(gesture);
    let words: string | undefined;
    try {
      const answer = await act(gesture, picture);
      words = ended ? ended(answer) : answer ? answerWords(gesture, answer, from) : undefined;
    } catch (error) {
      ended?.('failed');
      toHost(error);
      words = UNKNOWN_END;
    }
    if (words && !signal.aborted) say(words);
  }

  /** A new tracker for a new picture: a press on the old one is over. A touch that draws an area is not the page's. */
  function track(mode: PickMode) {
    element.style.touchAction = mode === 'nearest' ? ownTouch : 'none';
    press = pressTracker({ mode, plot: EVERYWHERE });
    const { preview } = press;
    preview.subscribe(() => {
      const { path, message } = preview.read();
      area = path.length ? outlineOf(mode, path) : NO_AREA;
      if (message) say(message);
      tell();
    });
    area = NO_AREA;
    pointed = undefined;
  }

  // ── the pointer ──────────────────────────────────────────────────────────
  const giveUp = () => { if (press.pointerId !== undefined) press.cancel(press.pointerId); };
  const own = ['tabindex', 'role', 'aria-label'].map((name) => [name, element.getAttribute(name)] as const);
  const ownTouch = element.style.touchAction;

  function down(e: PointerEvent) {
    if (!frame) return;
    byKeys = false;
    // a second finger makes it a pinch, which belongs to the page. The tracker looks for one only while it draws areas
    if (e.pointerType === 'touch' && !e.isPrimary) giveUp();
    else if (!onControl(element, e) && press.down(e.pointerId, toPicture(element, e), {
      held: heldByAnother(element, press.pointerId, e), touch: e.pointerType === 'touch', primary: e.isPrimary, button: e.button, draws: startsDrag(e) && !adds(e),
    }) === 'draw') {
      takeDrag({ pointerId: e.pointerId, currentTarget: element });
      element.setPointerCapture?.(e.pointerId);
      element.focus({ preventScroll: true }); // so Escape is heard
    }
    tell();
  }
  function move(e: PointerEvent) {
    if (!frame) return;
    const at = toPicture(element, e);
    press.move(e.pointerId, at);
    pointed = area !== NO_AREA ? undefined : frame.picture.markAt(at, reachOf(e));
    tell();
  }
  function up(e: PointerEvent) {
    if (!frame || press.pointerId !== e.pointerId) return; // it began elsewhere, or was given up
    const region = press.up(e.pointerId, toPicture(element, e));
    if (region) {
      press.preview.show();
      void send({ kind: 'area', region });
      return;
    }
    const at = press.takeTap();
    if (typeof at !== 'object' || trail?.twice()) return;
    const hit = frame.picture.markAt(at, reachOf(e));
    mark = hit ?? mark;
    void send(hit && e.altKey ? { kind: 'walk', mark: hit } : { kind: 'press', mark: hit, ...adds(e) });
  }
  function leave(e: PointerEvent) {
    // a press let go outside is never heard of, so it ends here. An area is captured, and goes on with nothing pointed at
    if (area === NO_AREA) cancel(e);
  }
  function cancel(e: PointerEvent) {
    press.cancel(e.pointerId, e.type === 'lostpointercapture');
    pointed = undefined;
    tell();
  }

  // ── the keyboard ─────────────────────────────────────────────────────────
  function key(e: KeyboardEvent) {
    if (!frame || e.target !== element || e.ctrlKey || e.metaKey) return;
    if (e.altKey && e.key !== 'Enter') {
      byKeys = trail?.key(e, frame, send, say) ?? byKeys;
      return tell();
    }
    const step = frame.picture.next(mark, e.key);
    const enters = e.key === 'Enter' || e.key === ' ', clears = e.key === 'Delete' || e.key === 'Backspace';
    const givesUp = e.key === 'Escape' && area !== NO_AREA;
    // the arrows, Home and End are this drawing's, also where they lead nowhere. Any other key is the page's
    if (!step && !enters && !clears && !givesUp && !/^(Arrow|Home$|End$)/.test(e.key)) return;
    e.preventDefault();
    byKeys = true;
    if (givesUp) {
      giveUp();
      say('Area given up. No change.');
    } else if (enters) {
      if (mark && !e.repeat) void send(e.altKey ? { kind: 'walk', mark } : { kind: 'press', mark, ...adds(e) });
    } else if (clears) {
      if (!e.repeat) void send({ kind: 'clear' });
    } else if (step) {
      mark = step;
      say(wordsOf(step));
    }
    tell();
  }
  /** Say where the keyboard is, and the first time what is drawn and which keys there are. */
  function introduce() {
    mark ??= frame!.picture.next(undefined, 'Home');
    if (!mark) return say(networkNotes(frame!).join(' '));
    say([...(introduced ? [] : [...networkNotes(frame!), trail?.help ?? HELP]), wordsOf(mark)].join(' '));
    introduced = true;
  }
  function focus() {
    // a press brings the focus too, and is not a key
    if (press.pointerId !== undefined || !element.matches(':focus-visible')) return;
    byKeys = true;
    if (frame) introduce();
    else say(why);
    tell();
  }
  function blur() {
    byKeys = false;
    tell();
  }

  const listeners = {
    pointerdown: down, pointermove: move, pointerup: up, pointerleave: leave, pointercancel: cancel, lostpointercapture: cancel,
    contextmenu: giveUp, keydown: key, focus, blur,
  };
  for (const [type, listen] of Object.entries(listeners)) element.addEventListener(type, listen as (event: Event) => void, { signal });
  element.setAttribute('tabindex', '0');
  element.setAttribute('role', 'application');
  element.setAttribute('aria-label', label);
  const detach = (['nodes', 'edges'] as const).map((layer) => locate?.[layer]?.attach((question) => locateRow(element, frame, layer, question)));

  return {
    show(next) {
      if (signal.aborted) return;
      const before = frame;
      const words = byKeys && before && mark && wordsOf(mark);
      if ('unavailable' in next) {
        frame = undefined;
        why = next.unavailable;
        track('nearest');
        sink?.commit({ kind: 'network', channels: {}, unavailable: why });
        if (byKeys) say(why);
        tell();
        return;
      }
      frame = next;
      const { picture, mode = 'nearest' } = next;
      if (picture !== before?.picture || mode !== (before.mode ?? 'nearest')) track(mode);
      const boxes = boxesIn(next);
      trail = boxes && (kept ??= boxes.trail(element, signal));
      const opened = trail?.drawn(next, last);
      if (opened?.arrived) mark = opened.arrived.mark;
      else if (last && mark && picture !== last.picture) mark = followed(mark, last.picture, picture, trail?.same);
      last = next;
      sink?.commit(networkDescription(next));
      // said also when the focus is elsewhere: what the person sees is another map
      if (opened) say(byKeys && mark ? `${opened.words} ${wordsOf(mark)}` : opened.words);
      // the focus was here before there was anything to be on
      else if (byKeys && (!before || (!before.picture.nodes.length && picture.nodes.length))) introduce();
      // what the keyboard is on may have been selected, renamed or taken away
      else if (words) {
        const now = mark ? wordsOf(mark) : 'It is no longer drawn.';
        if (now !== words) say(now);
      }
      tell();
    },
    dispose() {
      if (signal.aborted) return;
      stop.abort();
      sink?.dispose(); // first, so a host that fails below leaves no second claim on this drawing
      for (const [name, value] of own) if (value === null) element.removeAttribute(name); else element.setAttribute(name, value);
      for (const end of detach) end?.();
      track('nearest'); // an area being drawn is over
      blur();
    },
  };
}
